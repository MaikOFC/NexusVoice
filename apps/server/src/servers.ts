import { randomBytes, randomUUID } from 'node:crypto';
import {
  LIMITS,
  type ActionResult,
  type Channel,
  type ChannelType,
  type DiscoverableServer,
  type ServerDetails,
  type ServerMember,
} from '@nexusvoice/shared';
import { mediaUrl } from './auth.js';
import { db } from './db.js';
import { collectAttachmentFiles, deleteStoredFile } from './uploads.js';

interface ServerRow {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  created_at: string;
  icon_file: string | null;
  cover_file: string | null;
}

interface ChannelRow {
  id: string;
  server_id: string;
  name: string;
  type: ChannelType;
  created_at: string;
  last_message_at: string | null;
  is_private: number;
  max_participants: number | null;
}

interface MemberRow {
  user_id: string;
  joined_at: string;
  username: string;
  display_name: string;
  avatar_file: string | null;
  banner_file: string | null;
  bio: string;
  is_admin: number;
}

/** Diz se alguém está online agora e o que está jogando. Vem da memória do index.ts. */
export type MemberStatusLookup = (userId: string) => {
  online: boolean;
  activity: string | null;
};

function generateInviteCode(): string {
  // Alfabeto sem caracteres ambíguos (0/O, 1/I) para facilitar digitar/ler o convite.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (const b of bytes) {
    code += alphabet[b % alphabet.length];
  }
  return code;
}

function createUniqueInviteCode(): string {
  const checkStmt = db.prepare('SELECT 1 FROM servers WHERE invite_code = ?');
  for (let i = 0; i < 10; i++) {
    const candidate = generateInviteCode();
    if (!checkStmt.get(candidate)) {
      return candidate;
    }
  }
  return randomUUID().slice(0, 8).toUpperCase();
}

export function getServerDetails(
  serverId: string,
  status: MemberStatusLookup,
): ServerDetails | null {
  const server = db
    .prepare(
      'SELECT id, name, invite_code, owner_id, created_at, icon_file, cover_file FROM servers WHERE id = ?',
    )
    .get(serverId) as ServerRow | undefined;

  if (!server) {
    return null;
  }

  const channelRows = db
    .prepare(
      `SELECT c.id, c.server_id, c.name, c.type, c.created_at, c.is_private, c.max_participants,
              (SELECT MAX(m.created_at) FROM messages m WHERE m.channel_id = c.id) AS last_message_at
       FROM channels c
       WHERE c.server_id = ?
       ORDER BY c.type ASC, c.position ASC, c.created_at ASC`,
    )
    .all(serverId) as ChannelRow[];

  // JOIN com users: membros antigos (IDs de aba, de antes das contas) não aparecem mais.
  const memberRows = db
    .prepare(
      `SELECT m.user_id, m.joined_at, m.is_admin, u.username, u.display_name, u.avatar_file, u.banner_file, u.bio
       FROM server_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.server_id = ?
       ORDER BY m.joined_at ASC`,
    )
    .all(serverId) as MemberRow[];

  const channels: Channel[] = channelRows.map((c) => ({
    id: c.id,
    serverId: c.server_id,
    name: c.name,
    type: c.type,
    createdAt: c.created_at,
    lastMessageAt: c.type === 'text' ? c.last_message_at : null,
    isPrivate: c.is_private === 1,
    maxParticipants: c.max_participants,
  }));

  const members: ServerMember[] = memberRows.map((m) => {
    const current = status(m.user_id);
    return {
      id: m.user_id,
      username: m.username,
      displayName: m.display_name,
      nickname: m.display_name,
      avatarUrl: mediaUrl(m.avatar_file),
      bannerUrl: mediaUrl(m.banner_file),
      bio: m.bio,
      joinedAt: m.joined_at,
      online: current.online,
      activity: current.online ? current.activity : null,
      isAdmin: m.is_admin === 1,
    };
  });

  return {
    id: server.id,
    name: server.name,
    inviteCode: server.invite_code,
    ownerId: server.owner_id,
    createdAt: server.created_at,
    iconUrl: mediaUrl(server.icon_file),
    coverUrl: mediaUrl(server.cover_file),
    channels,
    members,
  };
}

export function getUserServerIds(userId: string): string[] {
  const rows = db
    .prepare('SELECT server_id FROM server_members WHERE user_id = ?')
    .all(userId) as Array<{ server_id: string }>;
  return rows.map((r) => r.server_id);
}

export function getServersForUser(userId: string, status: MemberStatusLookup): ServerDetails[] {
  const result: ServerDetails[] = [];
  for (const id of getUserServerIds(userId)) {
    const details = getServerDetails(id, status);
    if (details) {
      result.push(details);
    }
  }
  return result;
}

export function getDiscoverableServers(userId: string, rawQuery = ''): DiscoverableServer[] {
  const query = rawQuery.trim().slice(0, LIMITS.serverNameMax);
  const pattern = `%${query.replace(/[!%_]/g, '!$&')}%`;
  const rows = db
    .prepare(
      `SELECT s.id, s.name, s.icon_file, s.cover_file, COUNT(m.user_id) AS memberCount
       FROM servers s
       JOIN server_members m ON m.server_id = s.id
       JOIN users u ON u.id = m.user_id
       WHERE NOT EXISTS (
         SELECT 1 FROM server_members mine
         WHERE mine.server_id = s.id AND mine.user_id = ?
       )
       AND (? = '' OR s.name LIKE ? ESCAPE '!')
       GROUP BY s.id
       ORDER BY memberCount DESC, s.name COLLATE NOCASE ASC
       LIMIT 30`,
    )
    .all(userId, query, pattern) as Array<{
    id: string;
    name: string;
    icon_file: string | null;
    cover_file: string | null;
    memberCount: number;
  }>;
  return rows.map((server) => ({
    id: server.id,
    name: server.name,
    memberCount: server.memberCount,
    iconUrl: mediaUrl(server.icon_file),
    coverUrl: mediaUrl(server.cover_file),
  }));
}

export function isServerMember(serverId: string, userId: string): boolean {
  return Boolean(
    db
      .prepare('SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?')
      .get(serverId, userId),
  );
}

/** Mantém a coluna antiga `nickname` igual ao nome de exibição da conta. */
export function syncMemberNickname(userId: string, nickname: string): void {
  db.prepare('UPDATE server_members SET nickname = ? WHERE user_id = ?').run(nickname, userId);
}

export function createServer(
  rawName: string,
  ownerId: string,
  ownerNickname: string,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  const name = rawName.trim();
  if (name.length < LIMITS.serverNameMin || name.length > LIMITS.serverNameMax) {
    return {
      ok: false,
      error: `O nome do servidor deve ter entre ${LIMITS.serverNameMin} e ${LIMITS.serverNameMax} caracteres.`,
    };
  }

  const serverId = randomUUID();
  const inviteCode = createUniqueInviteCode();
  const now = new Date().toISOString();

  const insertTransaction = db.transaction(() => {
    db.prepare(
      `INSERT INTO servers (id, name, invite_code, owner_id, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(serverId, name, inviteCode, ownerId, now);

    db.prepare(
      `INSERT INTO server_members (server_id, user_id, nickname, joined_at)
       VALUES (?, ?, ?, ?)`,
    ).run(serverId, ownerId, ownerNickname, now);

    // Todo servidor novo começa com um canal de texto e um de voz prontos.
    const insertChannel = db.prepare(
      `INSERT INTO channels (id, server_id, name, type, position, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    insertChannel.run(randomUUID(), serverId, 'geral', 'text', 0, now);
    insertChannel.run(randomUUID(), serverId, 'Geral', 'voice', 1, now);
  });

  insertTransaction();

  const details = getServerDetails(serverId, status);
  if (!details) {
    return { ok: false, error: 'Erro ao carregar o servidor criado.' };
  }

  return { ok: true, data: details };
}

export function renameServer(
  serverId: string,
  requesterId: string,
  rawName: string,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;
  if (!server) return { ok: false, error: 'Servidor não encontrado.' };
  if (server.owner_id !== requesterId) {
    return { ok: false, error: 'Apenas o dono pode alterar este servidor.' };
  }

  const name = rawName.trim();
  if (name.length < LIMITS.serverNameMin || name.length > LIMITS.serverNameMax) {
    return {
      ok: false,
      error: `O nome do servidor deve ter entre ${LIMITS.serverNameMin} e ${LIMITS.serverNameMax} caracteres.`,
    };
  }
  db.prepare('UPDATE servers SET name = ? WHERE id = ?').run(name, serverId);
  const details = getServerDetails(serverId, status);
  if (!details) return { ok: false, error: 'Erro ao carregar o servidor atualizado.' };
  return { ok: true, data: details };
}

export function updateServerCover(
  serverId: string,
  requesterId: string,
  coverFile: string | null,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  return updateServerImage(serverId, requesterId, coverFile, status, 'cover');
}

export function updateServerIcon(
  serverId: string,
  requesterId: string,
  iconFile: string | null,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  return updateServerImage(serverId, requesterId, iconFile, status, 'icon');
}

function updateServerImage(
  serverId: string,
  requesterId: string,
  imageFile: string | null,
  status: MemberStatusLookup,
  kind: 'cover' | 'icon',
): ActionResult<ServerDetails> {
  const column = kind === 'cover' ? 'cover_file' : 'icon_file';
  const server = db
    .prepare(`SELECT owner_id, ${column} AS image_file FROM servers WHERE id = ?`)
    .get(serverId) as { owner_id: string; image_file: string | null } | undefined;
  if (!server) return { ok: false, error: 'Servidor não encontrado.' };
  if (server.owner_id !== requesterId) {
    return { ok: false, error: 'Apenas o dono pode alterar este servidor.' };
  }

  db.prepare(`UPDATE servers SET ${column} = ? WHERE id = ?`).run(imageFile, serverId);
  if (server.image_file !== imageFile) void deleteStoredFile(server.image_file);
  const details = getServerDetails(serverId, status);
  if (!details) return { ok: false, error: 'Erro ao carregar o servidor atualizado.' };
  return { ok: true, data: details };
}

export function updateServerMemberAdmin(
  serverId: string,
  requesterId: string,
  targetUserId: string,
  isAdmin: boolean,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;
  if (!server) return { ok: false, error: 'Servidor não encontrado.' };
  if (server.owner_id !== requesterId) {
    return { ok: false, error: 'Apenas o dono pode gerenciar cargos.' };
  }
  if (targetUserId === server.owner_id) {
    return { ok: false, error: 'O dono do servidor já tem todas as permissões.' };
  }
  const membership = db
    .prepare('SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?')
    .get(serverId, targetUserId);
  if (!membership) return { ok: false, error: 'Esse usuário não é membro deste servidor.' };

  db.prepare('UPDATE server_members SET is_admin = ? WHERE server_id = ? AND user_id = ?').run(
    isAdmin ? 1 : 0,
    serverId,
    targetUserId,
  );
  const details = getServerDetails(serverId, status);
  if (!details) return { ok: false, error: 'Erro ao carregar o servidor atualizado.' };
  return { ok: true, data: details };
}

export function canManageServer(serverId: string, userId: string): boolean {
  const membership = db
    .prepare(
      `SELECT s.owner_id, m.is_admin FROM servers s
       JOIN server_members m ON m.server_id = s.id
       WHERE s.id = ? AND m.user_id = ?`,
    )
    .get(serverId, userId) as { owner_id: string; is_admin: number } | undefined;
  return Boolean(membership && (membership.owner_id === userId || membership.is_admin === 1));
}

export function canModerateServerMember(
  serverId: string,
  requesterId: string,
  targetUserId: string,
): ActionResult {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;
  if (!server) return { ok: false, error: 'Servidor não encontrado.' };
  if (requesterId === targetUserId) {
    return { ok: false, error: 'Você não pode moderar a si mesmo.' };
  }
  if (targetUserId === server.owner_id) {
    return { ok: false, error: 'O dono do servidor não pode ser moderado.' };
  }

  const memberships = db
    .prepare(
      `SELECT user_id, is_admin FROM server_members
       WHERE server_id = ? AND user_id IN (?, ?)`,
    )
    .all(serverId, requesterId, targetUserId) as Array<{ user_id: string; is_admin: number }>;
  const requester = memberships.find((member) => member.user_id === requesterId);
  const target = memberships.find((member) => member.user_id === targetUserId);
  if (!requester || !target) {
    return { ok: false, error: 'O administrador ou membro não pertence a este servidor.' };
  }
  if (server.owner_id !== requesterId && requester.is_admin !== 1) {
    return { ok: false, error: 'Apenas administradores podem moderar membros.' };
  }
  if (server.owner_id !== requesterId && target.is_admin === 1) {
    return { ok: false, error: 'Administradores não podem moderar outros administradores.' };
  }
  return { ok: true };
}

export function removeServerMember(serverId: string, userId: string): ActionResult {
  const info = db
    .prepare('DELETE FROM server_members WHERE server_id = ? AND user_id = ?')
    .run(serverId, userId);
  return info.changes > 0
    ? { ok: true }
    : { ok: false, error: 'Esse usuário não é membro deste servidor.' };
}

export function canAccessPrivateVoiceChannel(serverId: string, userId: string): boolean {
  const membership = db
    .prepare(
      `SELECT s.owner_id, m.is_admin FROM servers s
       JOIN server_members m ON m.server_id = s.id
       WHERE s.id = ? AND m.user_id = ?`,
    )
    .get(serverId, userId) as { owner_id: string; is_admin: number } | undefined;
  return Boolean(membership && (membership.owner_id === userId || membership.is_admin === 1));
}

export function joinServerByInvite(
  rawInviteCode: string,
  userId: string,
  nickname: string,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  const inviteCode = rawInviteCode.trim().toUpperCase();
  if (!inviteCode) {
    return { ok: false, error: 'Digite um código de convite válido.' };
  }

  const server = db.prepare('SELECT id FROM servers WHERE invite_code = ?').get(inviteCode) as
    { id: string } | undefined;

  if (!server) {
    return {
      ok: false,
      error: 'Código de convite inválido ou servidor não encontrado.',
    };
  }

  return joinServerById(server.id, userId, nickname, status);
}

export function joinServerById(
  serverId: string,
  userId: string,
  nickname: string,
  status: MemberStatusLookup,
): ActionResult<ServerDetails> {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(serverId) as
    { id: string } | undefined;
  if (!server) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO server_members (server_id, user_id, nickname, joined_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(server_id, user_id) DO UPDATE SET nickname = excluded.nickname`,
  ).run(serverId, userId, nickname, now);

  const details = getServerDetails(serverId, status);
  if (!details) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }

  return { ok: true, data: details };
}

export function leaveServer(serverId: string, userId: string): ActionResult {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;

  if (!server) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }
  if (server.owner_id === userId) {
    return {
      ok: false,
      error: 'O dono não pode sair do próprio servidor. Se quiser, apague o servidor.',
    };
  }

  const info = db
    .prepare('DELETE FROM server_members WHERE server_id = ? AND user_id = ?')
    .run(serverId, userId);
  if (info.changes === 0) {
    return { ok: false, error: 'Você não é membro deste servidor.' };
  }
  return { ok: true };
}

export function deleteServer(serverId: string, requesterId: string): ActionResult {
  const server = db
    .prepare('SELECT owner_id, cover_file, icon_file FROM servers WHERE id = ?')
    .get(serverId) as
    { owner_id: string; cover_file: string | null; icon_file: string | null } | undefined;

  if (!server) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }

  if (server.owner_id !== requesterId) {
    return {
      ok: false,
      error: 'Apenas o dono pode apagar este servidor.',
    };
  }

  const files = collectAttachmentFiles('server', serverId);
  db.prepare('DELETE FROM servers WHERE id = ?').run(serverId);
  void deleteStoredFile(server.cover_file);
  void deleteStoredFile(server.icon_file);
  for (const file of files) {
    void deleteStoredFile(file);
  }
  return { ok: true };
}

export function createChannel(
  serverId: string,
  rawName: string,
  type: ChannelType,
  requesterId: string,
  options: { isPrivate?: boolean; maxParticipants?: number | null } = {},
): ActionResult<Channel> {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;

  if (!server) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }

  if (!canManageServer(serverId, requesterId)) {
    return {
      ok: false,
      error: 'Apenas administradores podem criar canais.',
    };
  }

  const name = rawName.trim();
  if (name.length < LIMITS.channelNameMin || name.length > LIMITS.channelNameMax) {
    return {
      ok: false,
      error: `O nome do canal deve ter entre ${LIMITS.channelNameMin} e ${LIMITS.channelNameMax} caracteres.`,
    };
  }

  const isPrivate = options.isPrivate === true;
  const maxParticipants = options.maxParticipants ?? null;
  if (type === 'text' && (isPrivate || maxParticipants !== null)) {
    return { ok: false, error: 'Privacidade e limite de participantes só valem para voz.' };
  }
  if (
    maxParticipants !== null &&
    (!Number.isInteger(maxParticipants) ||
      maxParticipants < 1 ||
      maxParticipants > LIMITS.voiceChannelMaxParticipants)
  ) {
    return {
      ok: false,
      error: `O limite deve ficar entre 1 e ${LIMITS.voiceChannelMaxParticipants} pessoas.`,
    };
  }

  const countRow = db
    .prepare('SELECT COUNT(*) AS total FROM channels WHERE server_id = ?')
    .get(serverId) as { total: number };

  const channel: Channel = {
    id: randomUUID(),
    serverId,
    name,
    type,
    createdAt: new Date().toISOString(),
    lastMessageAt: null,
    isPrivate,
    maxParticipants,
  };

  db.prepare(
    `INSERT INTO channels (id, server_id, name, type, position, created_at, is_private, max_participants)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    channel.id,
    channel.serverId,
    channel.name,
    channel.type,
    countRow.total,
    channel.createdAt,
    channel.isPrivate ? 1 : 0,
    channel.maxParticipants,
  );

  return { ok: true, data: channel };
}

export function deleteChannel(
  serverId: string,
  channelId: string,
  requesterId: string,
): ActionResult {
  const server = db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(serverId) as
    { owner_id: string } | undefined;

  if (!server) {
    return { ok: false, error: 'Servidor não encontrado.' };
  }

  if (server.owner_id !== requesterId) {
    return {
      ok: false,
      error: 'Apenas o dono do servidor pode apagar canais.',
    };
  }

  const files = collectAttachmentFiles('channel', channelId);
  const info = db
    .prepare('DELETE FROM channels WHERE id = ? AND server_id = ?')
    .run(channelId, serverId);

  if (info.changes === 0) {
    return { ok: false, error: 'Canal não encontrado.' };
  }

  for (const file of files) {
    void deleteStoredFile(file);
  }
  return { ok: true };
}
