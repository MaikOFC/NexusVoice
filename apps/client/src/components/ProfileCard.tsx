import { useEffect, useRef, useState } from 'react';
import type { PublicUser, ServerMember } from '@nexusvoice/shared';
import {
  Check,
  Crown,
  Gamepad2,
  MessageCircle,
  Mic,
  MicOff,
  ShieldCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { api } from '../lib/api';
import { respondToFriendRequest, sendFriendRequest } from '../services/socket';
import { useAppStore } from '../store/useAppStore';
import { Avatar, ProfileBanner } from './Avatar';

const CARD_WIDTH = 300;

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Cartão de perfil que abre ao clicar no nome ou avatar de alguém. */
export function ProfileCard({ onOpenDirectMessages }: { onOpenDirectMessages: () => void }) {
  const target = useAppStore((s) => s.profileCard);
  const close = useAppStore((s) => s.openProfileCard);
  const servers = useAppStore((s) => s.servers);
  const friends = useAppStore((s) => s.friends);
  const friendRequests = useAppStore((s) => s.friendRequests);
  const me = useAppStore((s) => s.me);
  const myActivity = useAppStore((s) => s.gameActivity);
  const selectDirectConversation = useAppStore((s) => s.selectDirectConversation);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const upsertServer = useAppStore((s) => s.upsertServer);
  const voicePresence = useAppStore((s) =>
    target?.serverId ? s.voicePresenceByServer[target.serverId] : undefined,
  );
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pendingAction, setPendingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmKick, setConfirmKick] = useState(false);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close(null);
    };
    const onClick = (e: MouseEvent): void => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) close(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [target, close]);

  useEffect(() => {
    setPendingAction(false);
    setActionError(null);
    setConfirmKick(false);
  }, [target?.userId]);

  if (!target) return null;

  const server = servers.find((s) => s.id === target.serverId);
  let member: (PublicUser & Partial<ServerMember>) | undefined = server?.members.find(
    (m) => m.id === target.userId,
  );
  if (!member) {
    for (const s of servers) {
      member = s.members.find((m) => m.id === target.userId);
      if (member) break;
    }
  }
  const isMe = me?.id === target.userId;
  if (!member && isMe && me) member = me;
  if (!member) return null;
  const profileTarget = target;
  const profileMember = member;

  const serverMember = Boolean(server?.members.some((m) => m.id === target.userId));
  const isOwner = Boolean(server && server.ownerId === member.id);
  const callerMember = server?.members.find((m) => m.id === me?.id);
  const canModerateMembers = Boolean(
    server && me && (server.ownerId === me.id || callerMember?.isAdmin),
  );
  const canModerateTarget = Boolean(
    canModerateMembers &&
    !isMe &&
    !isOwner &&
    (server?.ownerId === me?.id || !profileMember.isAdmin),
  );
  const voiceMember = voicePresence?.find((person) => person.userId === target.userId);
  const friend = friends.find((item) => item.id === target.userId);
  const request = friendRequests.find((item) => item.user.id === target.userId);
  const activity = isMe ? myActivity : (member.activity ?? null);
  const canManageRole = Boolean(server && me && server.ownerId === me.id && serverMember && !isMe);
  const left = Math.max(8, Math.min(target.x, window.innerWidth - CARD_WIDTH - 8));
  // 400: altura aproximada do cartão com banner (5:2 em 300 px = 120 px), bio e rodapé.
  const top = Math.max(8, Math.min(target.y, window.innerHeight - 500));

  async function addFriend(): Promise<void> {
    setPendingAction(true);
    setActionError(null);
    const result = await sendFriendRequest(profileMember.username);
    setPendingAction(false);
    if (!result.ok) setActionError(result.error ?? 'Não foi possível enviar o pedido.');
  }

  async function acceptFriendRequest(): Promise<void> {
    setPendingAction(true);
    setActionError(null);
    const result = await respondToFriendRequest(profileTarget.userId, true);
    setPendingAction(false);
    if (!result.ok) setActionError(result.error ?? 'Não foi possível aceitar o pedido.');
  }

  async function toggleAdminRole(): Promise<void> {
    if (!server) return;
    setPendingAction(true);
    setActionError(null);
    const result = await api.updateServerMemberAdmin(
      server.id,
      profileTarget.userId,
      !profileMember.isAdmin,
    );
    setPendingAction(false);
    if (!result.ok || !result.data) {
      setActionError(result.error ?? 'Não foi possível atualizar o cargo.');
      return;
    }
    upsertServer(result.data);
  }

  async function toggleVoiceMute(): Promise<void> {
    if (!server || !voiceMember) return;
    setPendingAction(true);
    setActionError(null);
    const result = await api.setVoiceMemberMuted(
      server.id,
      profileTarget.userId,
      !voiceMember.isModeratedMuted,
    );
    setPendingAction(false);
    if (!result.ok) setActionError(result.error ?? 'Não foi possível alterar o microfone.');
  }

  async function kickMember(): Promise<void> {
    if (!server) return;
    setPendingAction(true);
    setActionError(null);
    const result = await api.kickServerMember(server.id, profileTarget.userId);
    setPendingAction(false);
    if (!result.ok) {
      setActionError(result.error ?? 'Não foi possível expulsar o membro.');
      return;
    }
    close(null);
  }

  function openMessage(): void {
    if (!friend) return;
    selectDirectConversation(friend.conversationId);
    close(null);
    onOpenDirectMessages();
  }

  return (
    <div
      ref={cardRef}
      className="fixed z-[60] overflow-hidden rounded-2xl border border-line-strong bg-ink-850 shadow-pop"
      style={{ left, top, width: CARD_WIDTH }}
    >
      <ProfileBanner url={member.bannerUrl} name={member.displayName} />
      <div className="px-4 pb-4">
        <div className="-mt-10 mb-2">
          <div className="inline-block rounded-full border-4 border-ink-850 bg-ink-850">
            <Avatar
              url={member.avatarUrl}
              name={member.displayName}
              size={76}
              animate
              status={
                member.online === undefined ? null : member.online || isMe ? 'online' : 'offline'
              }
            />
          </div>
        </div>

        <div className="px-0.5">
          <div className="flex items-center gap-1.5">
            <div className="truncate text-base leading-tight font-bold text-fg">
              {member.displayName}
            </div>
            {isOwner && (
              <span title="Dono do servidor" className="inline-flex shrink-0 text-warn">
                <Crown size={14} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-fg-muted">@{member.username}</div>
        </div>

        {activity && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-aqua-400/20 bg-aqua-400/10 px-2.5 py-1.5 text-xs text-aqua-400">
            <Gamepad2 size={14} className="shrink-0" aria-hidden="true" />
            <span className="truncate">
              Jogando <span className="font-semibold text-fg">{activity}</span>
            </span>
          </div>
        )}

        {member.bio && (
          <div className="mt-3 rounded-xl border border-line bg-ink-900 p-3">
            <div className="text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
              Sobre mim
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-fg-soft">
              {member.bio}
            </p>
          </div>
        )}

        {member.joinedAt && (
          <div className="mt-3 border-t border-line pt-2.5 text-[11px] text-fg-muted">
            Membro desde {formatDate(member.joinedAt)}
            {isOwner ? ' · dono do servidor' : ''}
          </div>
        )}

        {!isMe && serverMember && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {friend ? (
                <span className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-live/10 py-2 text-xs font-semibold text-live">
                  <Check size={14} aria-hidden="true" />
                  Amigos
                </span>
              ) : request?.direction === 'incoming' ? (
                <button
                  type="button"
                  disabled={pendingAction}
                  onClick={() => void acceptFriendRequest()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-brand py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Check size={14} aria-hidden="true" />
                  Aceitar pedido
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pendingAction || request?.direction === 'outgoing'}
                  onClick={() => void addFriend()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-brand py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <UserPlus size={14} aria-hidden="true" />
                  {request?.direction === 'outgoing' ? 'Pedido enviado' : 'Adicionar amigo'}
                </button>
              )}
              <button
                type="button"
                disabled={!friend}
                title={friend ? 'Enviar mensagem' : 'Adicione como amigo para enviar mensagens.'}
                onClick={openMessage}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-line bg-ink-700 py-2 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:bg-ink-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MessageCircle size={14} aria-hidden="true" />
                Mensagem
              </button>
            </div>
            {actionError && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {actionError}
              </p>
            )}
          </>
        )}

        {canManageRole && (
          <button
            type="button"
            disabled={pendingAction}
            onClick={() => void toggleAdminRole()}
            className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-line bg-ink-700 py-2 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:bg-ink-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ShieldCheck size={14} aria-hidden="true" />
            {member.isAdmin ? 'Remover cargo de administrador' : 'Tornar administrador'}
          </button>
        )}

        {canModerateTarget && serverMember && (
          <div className={`mt-2 grid gap-2 ${voiceMember ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {voiceMember && (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => void toggleVoiceMute()}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-line bg-ink-700 py-2 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:bg-ink-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {voiceMember.isModeratedMuted ? (
                  <Mic size={14} aria-hidden="true" />
                ) : (
                  <MicOff size={14} aria-hidden="true" />
                )}
                {voiceMember.isModeratedMuted ? 'Permitir microfone' : 'Silenciar na chamada'}
              </button>
            )}
            <button
              type="button"
              disabled={pendingAction}
              onClick={() => {
                setActionError(null);
                setConfirmKick((current) => !current);
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-danger/30 bg-danger/10 py-2 text-xs font-semibold text-danger transition duration-150 ease-out hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UserMinus size={14} aria-hidden="true" />
              Expulsar do servidor
            </button>
          </div>
        )}

        {confirmKick && canModerateTarget && (
          <div className="mt-2 space-y-2 rounded-xl border border-danger/30 bg-danger/10 p-2.5">
            <p className="text-xs text-fg">
              Expulsar <strong>{profileMember.displayName}</strong> do servidor? A pessoa poderá
              entrar novamente com um convite.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => void kickMember()}
                className="cursor-pointer rounded-lg bg-danger py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
              >
                Confirmar expulsão
              </button>
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => setConfirmKick(false)}
                className="cursor-pointer rounded-lg bg-ink-700 py-1.5 text-xs font-medium text-fg-soft hover:bg-ink-600 disabled:opacity-60"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {isMe && (
          <button
            type="button"
            onClick={() => {
              close(null);
              setSettingsOpen(true);
            }}
            className="mt-3 w-full cursor-pointer rounded-[10px] bg-brand py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98]"
          >
            Editar perfil
          </button>
        )}
      </div>
    </div>
  );
}

/** Abre o cartão de perfil na posição do clique. */
export function openProfileAt(
  userId: string,
  serverId: string | null,
  event: { clientX: number; clientY: number },
): void {
  useAppStore
    .getState()
    .openProfileCard({ userId, serverId, x: event.clientX + 12, y: event.clientY - 40 });
}
