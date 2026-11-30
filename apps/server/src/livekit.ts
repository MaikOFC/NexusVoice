import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import type { ActionResult, ChannelType, VoiceTokenPayload } from '@nexusvoice/shared';
import { getPublicUser } from './auth.js';
import { db } from './db.js';
import { canAccessPrivateVoiceChannel, isServerMember } from './servers.js';

interface ChannelRow {
  id: string;
  server_id: string;
  name: string;
  type: ChannelType;
  is_private: number;
  max_participants: number | null;
}

export interface CreateVoiceTokenResult {
  statusCode: number;
  body: ActionResult<VoiceTokenPayload>;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Descobre o endereço do LiveKit que o cliente deve usar.
 *
 * Se o .env aponta para localhost mas a pessoa chegou por outro endereço
 * (o IP do Radmin, por exemplo), troca só o host. Assim o mesmo .env serve
 * para quem está no PC do servidor e para quem entra pela rede.
 */
export function resolveLivekitUrl(configured: string | undefined, requestHost: string): string {
  const fallback = `ws://localhost:${process.env.LIVEKIT_PORT ?? '7880'}`;
  const raw = configured && configured !== 'auto' ? configured : fallback;
  try {
    const url = new URL(raw);
    const clientHost = requestHost.replace(/:\d+$/, '');
    if (LOCAL_HOSTS.has(url.hostname) && clientHost && !LOCAL_HOSTS.has(clientHost)) {
      url.hostname = clientHost;
    }
    return url.toString().replace(/\/$/, '');
  } catch {
    return raw;
  }
}

function getLivekitApiUrl(): string {
  const configured = process.env.LIVEKIT_URL?.trim();
  const raw =
    configured && configured !== 'auto'
      ? configured
      : `http://localhost:${process.env.LIVEKIT_PORT ?? '7880'}`;
  const url = new URL(raw);
  if (url.protocol === 'ws:') url.protocol = 'http:';
  if (url.protocol === 'wss:') url.protocol = 'https:';
  return url.toString().replace(/\/$/, '');
}

async function ensureVoiceRoom(
  channel: ChannelRow,
  apiKey: string,
  apiSecret: string,
): Promise<void> {
  if (channel.max_participants === null) return;
  const roomService = new RoomServiceClient(getLivekitApiUrl(), apiKey, apiSecret);
  const existing = await roomService.listRooms([channel.id]);
  if (existing.length > 0) return;

  try {
    await roomService.createRoom({
      name: channel.id,
      maxParticipants: channel.max_participants,
    });
  } catch (error) {
    const concurrentCreation = await roomService.listRooms([channel.id]);
    if (concurrentCreation.length === 0) throw error;
  }
}

export async function evictFromPrivateVoiceChannels(
  serverId: string,
  userId: string,
): Promise<string[]> {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  if (!apiKey || !apiSecret) return [];

  const channelIds = (
    db
      .prepare('SELECT id FROM channels WHERE server_id = ? AND type = ? AND is_private = 1')
      .all(serverId, 'voice') as Array<{ id: string }>
  ).map((channel) => channel.id);
  if (channelIds.length === 0) return [];

  const roomService = new RoomServiceClient(getLivekitApiUrl(), apiKey, apiSecret);
  const rooms = await roomService.listRooms(channelIds);
  const removedFrom: string[] = [];
  for (const room of rooms) {
    const participants = await roomService.listParticipants(room.name);
    if (!participants.some((participant) => participant.identity === userId)) continue;
    await roomService.removeParticipant(room.name, userId, {
      revokeTokenTs: BigInt(Math.floor(Date.now() / 1000)),
    });
    removedFrom.push(room.name);
  }
  return removedFrom;
}

/**
 * Gera um token do LiveKit somente depois de confirmar no SQLite que a conta
 * realmente é membro do servidor dono daquele canal de voz.
 */
export async function createVoiceTokenForMember(
  channelId: string,
  userId: string,
  requestHost: string,
): Promise<CreateVoiceTokenResult> {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();

  if (!apiKey || !apiSecret) {
    return {
      statusCode: 500,
      body: {
        ok: false,
        error: 'Configuração do LiveKit ausente no arquivo .env do servidor.',
      },
    };
  }

  const channel = db
    .prepare(
      'SELECT id, server_id, name, type, is_private, max_participants FROM channels WHERE id = ?',
    )
    .get(channelId) as ChannelRow | undefined;

  if (!channel) {
    return {
      statusCode: 404,
      body: { ok: false, error: 'Canal de voz não encontrado.' },
    };
  }

  if (channel.type !== 'voice') {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Este canal não é um canal de voz.' },
    };
  }

  const user = getPublicUser(userId);
  if (!user || !isServerMember(channel.server_id, userId)) {
    return {
      statusCode: 403,
      body: {
        ok: false,
        error: 'Acesso negado: você não é membro deste servidor.',
      },
    };
  }
  if (channel.is_private === 1 && !canAccessPrivateVoiceChannel(channel.server_id, userId)) {
    return {
      statusCode: 403,
      body: { ok: false, error: 'Apenas administradores podem entrar neste canal privado.' },
    };
  }

  await ensureVoiceRoom(channel, apiKey, apiSecret);

  const token = new AccessToken(apiKey, apiSecret, {
    identity: userId,
    name: user.displayName,
    ttl: '6h',
  });

  token.addGrant({
    roomJoin: true,
    room: channel.id,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return {
    statusCode: 200,
    body: {
      ok: true,
      data: {
        token: await token.toJwt(),
        url: resolveLivekitUrl(process.env.LIVEKIT_URL?.trim(), requestHost),
        roomName: channel.id,
        channelName: channel.name,
        serverId: channel.server_id,
      },
    },
  };
}
