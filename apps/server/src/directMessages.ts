import { randomUUID } from 'node:crypto';
import {
  LIMITS,
  type ActionResult,
  type ChatMessage,
  type FriendContact,
  type FriendRequest,
  type MessageHistoryResult,
  type MessageAttachment,
  type PublicUser,
} from '@nexusvoice/shared';
import { db } from './db.js';
import { countClaimableAttachments } from './uploads.js';

const RATE_LIMIT_MAX_MESSAGES = 5;
const RATE_LIMIT_WINDOW_MS = 5000;
const MAX_PAGE_LIMIT = 50;

const messageTimestampsBySocket = new Map<string, number[]>();

interface PublicUserRow {
  id: string;
  username: string;
  display_name: string;
  avatar_file: string | null;
  banner_file: string | null;
  bio: string;
}

interface DirectMessageRow {
  id: string;
  conversation_id: string;
  author_id: string;
  author_nickname: string;
  current_nickname: string | null;
  content: string;
  created_at: string;
}

interface AttachmentRow {
  id: string;
  stored_name: string;
  file_name: string;
  mime_type: string;
  size: number;
}

function toPublicUser(row: PublicUserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_file ? `/uploads/${row.avatar_file}` : null,
    bannerUrl: row.banner_file ? `/uploads/${row.banner_file}` : null,
    bio: row.bio,
  };
}

function publicUserSelect(alias: string): string {
  return `${alias}.id, ${alias}.username, ${alias}.display_name, ${alias}.avatar_file,
          ${alias}.banner_file, ${alias}.bio`;
}

function pair(userA: string, userB: string): [string, string] {
  return userA < userB ? [userA, userB] : [userB, userA];
}

export function getFriends(userId: string): FriendContact[] {
  const rows = db
    .prepare(
      `SELECT c.id AS conversation_id, ${publicUserSelect('u')}
       FROM friendships f
       JOIN direct_conversations c ON c.user_low = f.user_low AND c.user_high = f.user_high
       JOIN users u ON u.id = CASE WHEN f.user_low = ? THEN f.user_high ELSE f.user_low END
       WHERE (f.user_low = ? OR f.user_high = ?) AND f.status = 'accepted'
       ORDER BY u.display_name COLLATE NOCASE`,
    )
    .all(userId, userId, userId) as Array<PublicUserRow & { conversation_id: string }>;

  return rows.map((row) => ({ ...toPublicUser(row), conversationId: row.conversation_id }));
}

export function getFriendRequests(userId: string): FriendRequest[] {
  const rows = db
    .prepare(
      `SELECT f.requested_by,
              CASE WHEN f.requested_by = ? THEN 'outgoing' ELSE 'incoming' END AS direction,
              ${publicUserSelect('u')}
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.requested_by = ? THEN
         CASE WHEN f.user_low = ? THEN f.user_high ELSE f.user_low END
         ELSE f.requested_by END
       WHERE (f.user_low = ? OR f.user_high = ?) AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
    )
    .all(userId, userId, userId, userId, userId) as Array<
    PublicUserRow & { direction: FriendRequest['direction'] }
  >;

  return rows.map((row) => ({ user: toPublicUser(row), direction: row.direction }));
}

export function getFriendState(userId: string): {
  friends: FriendContact[];
  requests: FriendRequest[];
} {
  return { friends: getFriends(userId), requests: getFriendRequests(userId) };
}

export function searchUsers(userId: string, rawQuery: string): ActionResult<PublicUser[]> {
  const query = rawQuery.trim();
  if (query.length < 2 || query.length > LIMITS.usernameMax) {
    return { ok: false, error: 'Digite pelo menos 2 caracteres para pesquisar.' };
  }
  const rows = db
    .prepare(
      `SELECT ${publicUserSelect('u')}
       FROM users u
       WHERE u.id != ? AND substr(u.username, 1, length(?)) = ? COLLATE NOCASE
         AND NOT EXISTS (
           SELECT 1 FROM friendships f
           WHERE (f.user_low = ? AND f.user_high = u.id)
              OR (f.user_high = ? AND f.user_low = u.id)
         )
       ORDER BY u.username COLLATE NOCASE
       LIMIT 10`,
    )
    .all(userId, query, query, userId, userId) as PublicUserRow[];
  return { ok: true, data: rows.map(toPublicUser) };
}

export function requestFriend(userId: string, username: string): ActionResult {
  const target = db
    .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
    .get(username.trim()) as { id: string } | undefined;
  if (!target) return { ok: false, error: 'Não encontramos esse nome de usuário.' };
  if (target.id === userId) return { ok: false, error: 'Você não pode se adicionar como amigo.' };

  const [userLow, userHigh] = pair(userId, target.id);
  const existing = db
    .prepare('SELECT status, requested_by FROM friendships WHERE user_low = ? AND user_high = ?')
    .get(userLow, userHigh) as { status: string; requested_by: string } | undefined;
  if (existing) {
    return {
      ok: false,
      error:
        existing.status === 'accepted'
          ? 'Vocês já são amigos.'
          : 'Já existe um pedido de amizade entre vocês.',
    };
  }

  db.prepare(
    `INSERT INTO friendships (user_low, user_high, requested_by, status, created_at)
     VALUES (?, ?, ?, 'pending', ?)`,
  ).run(userLow, userHigh, userId, new Date().toISOString());
  return { ok: true };
}

export function respondFriendRequest(
  userId: string,
  requesterId: string,
  accept: boolean,
): ActionResult {
  const [userLow, userHigh] = pair(userId, requesterId);
  const request = db
    .prepare(
      `SELECT requested_by FROM friendships
       WHERE user_low = ? AND user_high = ? AND status = 'pending'`,
    )
    .get(userLow, userHigh) as { requested_by: string } | undefined;
  if (!request || request.requested_by === userId) {
    return { ok: false, error: 'Esse pedido de amizade não está mais disponível.' };
  }

  if (!accept) {
    db.prepare('DELETE FROM friendships WHERE user_low = ? AND user_high = ?').run(
      userLow,
      userHigh,
    );
    return { ok: true };
  }

  const transaction = db.transaction(() => {
    db.prepare(
      `UPDATE friendships SET status = 'accepted'
       WHERE user_low = ? AND user_high = ? AND status = 'pending'`,
    ).run(userLow, userHigh);
    db.prepare(
      `INSERT OR IGNORE INTO direct_conversations (id, user_low, user_high, created_at)
       VALUES (?, ?, ?, ?)`,
    ).run(randomUUID(), userLow, userHigh, new Date().toISOString());
  });
  transaction();
  return { ok: true };
}

function authorizedConversation(conversationId: string, userId: string): boolean {
  return Boolean(
    db
      .prepare(
        `SELECT 1 FROM direct_conversations c
         JOIN friendships f ON f.user_low = c.user_low AND f.user_high = c.user_high
         WHERE c.id = ? AND f.status = 'accepted' AND (c.user_low = ? OR c.user_high = ?)`,
      )
      .get(conversationId, userId, userId),
  );
}

function getDirectAttachments(messageIds: string[]): Map<string, MessageAttachment[]> {
  const result = new Map<string, MessageAttachment[]>();
  if (messageIds.length === 0) return result;
  const placeholders = messageIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT id, direct_message_id, stored_name, file_name, mime_type, size
       FROM attachments WHERE direct_message_id IN (${placeholders}) ORDER BY created_at`,
    )
    .all(...messageIds) as Array<AttachmentRow & { direct_message_id: string }>;
  for (const row of rows) {
    const attachments = result.get(row.direct_message_id) ?? [];
    attachments.push({
      id: row.id,
      url: `/uploads/${row.stored_name}`,
      fileName: row.file_name,
      mimeType: row.mime_type,
      size: row.size,
    });
    result.set(row.direct_message_id, attachments);
  }
  return result;
}

function hydrateDirectMessages(rows: DirectMessageRow[]): ChatMessage[] {
  const attachments = getDirectAttachments(rows.map((row) => row.id));
  return rows.map((row) => ({
    id: row.id,
    channelId: row.conversation_id,
    serverId: row.conversation_id,
    authorId: row.author_id,
    authorNickname: row.current_nickname ?? row.author_nickname,
    content: row.content,
    createdAt: row.created_at,
    editedAt: null,
    replyTo: null,
    attachments: attachments.get(row.id) ?? [],
    mentions: [],
    linkPreviews: [],
  }));
}

const DIRECT_MESSAGE_SELECT = `
  SELECT m.id, m.conversation_id, m.author_id, m.author_nickname,
         u.display_name AS current_nickname, m.content, m.created_at
  FROM direct_messages m LEFT JOIN users u ON u.id = m.author_id`;

export function listDirectMessages(
  conversationId: string,
  userId: string,
  beforeMessageId?: string,
  requestedLimit?: number,
): ActionResult<MessageHistoryResult> {
  if (!authorizedConversation(conversationId, userId)) {
    return { ok: false, error: 'Essa conversa não está disponível.' };
  }
  const limit = Math.min(50, Math.max(1, Math.floor(requestedLimit ?? 30)));
  let rows: DirectMessageRow[];
  if (beforeMessageId) {
    const anchor = db
      .prepare('SELECT rowid FROM direct_messages WHERE id = ? AND conversation_id = ?')
      .get(beforeMessageId, conversationId) as { rowid: number } | undefined;
    if (!anchor) return { ok: true, data: { messages: [], hasMore: false } };
    rows = db
      .prepare(
        `${DIRECT_MESSAGE_SELECT}
         WHERE m.conversation_id = ? AND m.rowid < ? ORDER BY m.rowid DESC LIMIT ?`,
      )
      .all(conversationId, anchor.rowid, limit + 1) as DirectMessageRow[];
  } else {
    rows = db
      .prepare(
        `${DIRECT_MESSAGE_SELECT}
         WHERE m.conversation_id = ? ORDER BY m.rowid DESC LIMIT ?`,
      )
      .all(conversationId, limit + 1) as DirectMessageRow[];
  }
  const hasMore = rows.length > limit;
  return {
    ok: true,
    data: { messages: hydrateDirectMessages(rows.slice(0, limit).reverse()), hasMore },
  };
}

export function createDirectMessage(
  socketId: string,
  conversationId: string,
  content: string,
  attachmentIds: string[],
  authorId: string,
  authorNickname: string,
): ActionResult<ChatMessage> {
  if (!authorizedConversation(conversationId, authorId)) {
    return { ok: false, error: 'Essa conversa não está disponível.' };
  }
  const body = content.trim();
  const files = Array.from(new Set(attachmentIds));
  if (files.length > LIMITS.attachmentsPerMessage) {
    return {
      ok: false,
      error: `Mande no máximo ${LIMITS.attachmentsPerMessage} arquivos por mensagem.`,
    };
  }
  if (body.length === 0 && files.length === 0) {
    return { ok: false, error: 'A mensagem não pode estar vazia.' };
  }
  if (body.length > LIMITS.messageMax) {
    return { ok: false, error: `A mensagem não pode passar de ${LIMITS.messageMax} caracteres.` };
  }
  if (countClaimableAttachments(authorId, files) !== files.length) {
    return { ok: false, error: 'Um dos arquivos não foi encontrado. Tente anexar de novo.' };
  }

  const now = Date.now();
  const recent = (messageTimestampsBySocket.get(socketId) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= RATE_LIMIT_MAX_MESSAGES) {
    messageTimestampsBySocket.set(socketId, recent);
    return { ok: false, error: 'Calma! Você atingiu o limite de 5 mensagens a cada 5 segundos.' };
  }
  recent.push(now);
  messageTimestampsBySocket.set(socketId, recent);

  const id = randomUUID();
  const transaction = db.transaction(() => {
    db.prepare(
      `INSERT INTO direct_messages (id, conversation_id, author_id, author_nickname, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, conversationId, authorId, authorNickname, body, new Date().toISOString());
    const claim = db.prepare(
      `UPDATE attachments SET direct_message_id = ?
       WHERE id = ? AND uploader_id = ? AND message_id IS NULL AND direct_message_id IS NULL`,
    );
    for (const attachmentId of files) claim.run(id, attachmentId, authorId);
  });
  transaction();
  const result = listDirectMessages(conversationId, authorId, undefined, 1);
  const message = result.ok ? result.data?.messages[0] : undefined;
  return message ? { ok: true, data: message } : { ok: false, error: 'Erro ao salvar a mensagem.' };
}

export function clearDirectRateLimitForSocket(socketId: string): void {
  messageTimestampsBySocket.delete(socketId);
}
