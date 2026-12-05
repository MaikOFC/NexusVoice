import { useState, type ReactNode } from 'react';
import type { Channel, ChannelType, ServerDetails } from '@nexusvoice/shared';
import {
  Check,
  ChevronDown,
  Copy,
  Gamepad2,
  Hash,
  HeadphoneOff,
  Headphones,
  LockKeyhole,
  Mic,
  MicOff,
  MonitorUp,
  Pencil,
  PhoneOff,
  Plus,
  Settings,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { deleteChannel, deleteServer, leaveServer } from '../../services/socket';
import {
  joinVoiceChannel,
  leaveVoiceChannel,
  toggleCamera,
  toggleDeafen,
  toggleMicrophoneMute,
  toggleScreenShare,
} from '../../services/voice';
import { useAppStore } from '../../store/useAppStore';
import { useSettings } from '../../store/useSettings';
import { mediaUrl } from '../../lib/config';
import { Avatar } from '../Avatar';
import { openProfileAt } from '../ProfileCard';
import { ServerSettingsModal } from '../ServerSettingsModal';

function IconButton({
  title,
  onClick,
  active = false,
  danger = false,
  children,
}: {
  title: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[9px] transition duration-150 ease-out ${
        danger
          ? 'text-danger hover:bg-danger/15'
          : active
            ? 'bg-danger/15 text-danger hover:bg-danger/25'
            : 'text-fg-soft hover:bg-ink-700 hover:text-fg'
      }`}
    >
      {children}
    </button>
  );
}

function ServerHeader({ server, isOwner }: { server: ServerDetails; isOwner: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  async function copyInvite(): Promise<void> {
    try {
      await navigator.clipboard.writeText(server.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function runConfirm(): Promise<void> {
    const result =
      confirm === 'delete' ? await deleteServer(server.id) : await leaveServer(server.id);
    setConfirm(null);
    setMenuOpen(false);
    if (!result.ok) setError(result.error ?? 'Não deu certo.');
  }

  return (
    <div className="relative shrink-0 border-b border-line">
      <button
        type="button"
        onClick={() => {
          setMenuOpen((v) => !v);
          setConfirm(null);
          setError(null);
        }}
        className="relative flex h-[52px] w-full cursor-pointer items-center justify-between gap-2 overflow-hidden px-3.5 text-left transition duration-150 ease-out hover:bg-ink-750/60"
      >
        {server.coverUrl && (
          <>
            <img
              src={mediaUrl(server.coverUrl) ?? undefined}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink-850/90 to-ink-850/45" />
          </>
        )}
        <span className="relative z-10 flex min-w-0 items-center gap-2">
          {server.iconUrl ? (
            <img
              src={mediaUrl(server.iconUrl) ?? undefined}
              alt=""
              className="h-7 w-7 shrink-0 rounded-lg object-cover"
            />
          ) : null}
          <span className="truncate text-[15px] font-bold tracking-[-0.01em] text-fg">
            {server.name}
          </span>
        </span>
        {menuOpen ? (
          <X size={16} className="relative z-10 shrink-0 text-fg-muted" aria-hidden="true" />
        ) : (
          <ChevronDown
            size={16}
            className="relative z-10 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
        )}
      </button>

      {menuOpen && (
        <div className="absolute top-[56px] right-2 left-2 z-30 space-y-1.5 rounded-xl border border-line-strong bg-ink-900 p-2 text-xs shadow-pop">
          <div className="flex items-center justify-between gap-2 rounded-[10px] border border-line bg-ink-850 px-2.5 py-2">
            <span className="min-w-0 truncate text-fg-muted">
              Convite:{' '}
              <code className="font-mono font-bold tracking-wider text-nexus-300">
                {server.inviteCode}
              </code>
            </span>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-ink-700 px-2 py-1 text-[11px] font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
            >
              {copied ? (
                <Check size={12} className="text-live" aria-hidden="true" />
              ) : (
                <Copy size={12} aria-hidden="true" />
              )}
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <div className="px-2 py-0.5 text-[11px] text-fg-faint">
            {isOwner ? 'Você é o dono deste servidor.' : 'Você é membro.'}
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setSettingsOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
            >
              <Pencil size={13} aria-hidden="true" />
              Editar servidor
            </button>
          )}
          {!confirm ? (
            <button
              type="button"
              onClick={() => setConfirm(isOwner ? 'delete' : 'leave')}
              className="w-full cursor-pointer rounded-lg px-2 py-1.5 text-left font-medium text-danger transition duration-150 ease-out hover:bg-danger/15"
            >
              {isOwner ? 'Apagar servidor' : 'Sair do servidor'}
            </button>
          ) : (
            <div className="space-y-2 rounded-[10px] border border-danger/35 bg-danger/10 p-2.5">
              <p className="text-fg">
                {confirm === 'delete'
                  ? `Apagar "${server.name}" para todo mundo? Isso não tem volta.`
                  : `Sair de "${server.name}"? Para voltar você precisa do convite.`}
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void runConfirm()}
                  className="flex-1 cursor-pointer rounded-lg bg-danger py-1.5 font-semibold text-white transition duration-150 ease-out hover:brightness-110"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  className="flex-1 cursor-pointer rounded-lg bg-ink-700 py-1.5 font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-600 hover:text-fg"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {error && <p className="px-2 text-danger">{error}</p>}
        </div>
      )}
      {settingsOpen && (
        <ServerSettingsModal server={server} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

function VoicePanel() {
  const voiceStatus = useAppStore((s) => s.voiceStatus);
  const voiceChannelName = useAppStore((s) => s.voiceChannelName);
  const voiceServerId = useAppStore((s) => s.voiceServerId);
  const voiceChannelId = useAppStore((s) => s.voiceChannelId);
  const servers = useAppStore((s) => s.servers);
  const isCameraOn = useAppStore((s) => s.isCameraOn);
  const isScreenSharing = useAppStore((s) => s.isScreenSharing);
  const isPttPressed = useAppStore((s) => s.isPttPressed);
  const voiceError = useAppStore((s) => s.voiceError);
  const selectServer = useAppStore((s) => s.selectServer);
  const selectChannel = useAppStore((s) => s.selectChannel);
  const voiceMode = useSettings((s) => s.voiceMode);
  const pttKey = useSettings((s) => s.pttKey);

  if (voiceStatus === 'idle' && !voiceError) return null;
  const serverName = servers.find((s) => s.id === voiceServerId)?.name;
  const isConnected = voiceStatus === 'connected';

  return (
    <div
      className={`mx-2 mb-2 rounded-xl border border-line p-2.5 text-xs ${
        isConnected
          ? 'bg-linear-to-b from-live/[0.06] to-ink-800'
          : 'bg-linear-to-b from-warn/[0.06] to-ink-800'
      }`}
    >
      {voiceStatus !== 'idle' && (
        <>
          <div className="flex items-center gap-2">
            <span className="flex h-3.5 shrink-0 items-end gap-[2px]" aria-hidden="true">
              <i
                className={`h-[5px] w-[3px] rounded-full ${isConnected ? 'bg-live' : 'bg-warn'}`}
              />
              <i
                className={`h-[9px] w-[3px] rounded-full ${isConnected ? 'bg-live' : 'bg-warn/70'}`}
              />
              <i
                className={`h-[14px] w-[3px] rounded-full ${isConnected ? 'bg-live' : 'bg-warn/40'}`}
              />
            </span>
            <button
              type="button"
              onClick={() => {
                if (voiceServerId) selectServer(voiceServerId);
                if (voiceChannelId) selectChannel(voiceChannelId);
              }}
              className="min-w-0 flex-1 cursor-pointer text-left"
            >
              <div className={`text-xs font-bold ${isConnected ? 'text-live' : 'text-warn'}`}>
                {isConnected
                  ? 'Voz conectada'
                  : voiceStatus === 'reconnecting'
                    ? 'Reconectando à voz...'
                    : 'Conectando à voz...'}
              </div>
              <div className="truncate text-[11px] text-fg-muted hover:text-fg-soft hover:underline">
                {voiceChannelName}
                {serverName ? ` / ${serverName}` : ''}
              </div>
            </button>
            <IconButton title="Desconectar da voz" onClick={() => void leaveVoiceChannel()} danger>
              <PhoneOff size={16} aria-hidden="true" />
            </IconButton>
          </div>
          {isConnected && (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void toggleCamera()}
                className={`flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-xs font-semibold transition duration-150 ease-out ${
                  isCameraOn
                    ? 'bg-brand text-white shadow-brand hover:brightness-110'
                    : 'bg-ink-700 text-fg-soft hover:bg-ink-600 hover:text-fg'
                }`}
              >
                <Video size={14} aria-hidden="true" />
                <span className="truncate">{isCameraOn ? 'Câmera ligada' : 'Câmera'}</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleScreenShare()}
                className={`flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-xs font-semibold transition duration-150 ease-out ${
                  isScreenSharing
                    ? 'bg-brand text-white shadow-brand hover:brightness-110'
                    : 'bg-ink-700 text-fg-soft hover:bg-ink-600 hover:text-fg'
                }`}
              >
                <MonitorUp size={14} aria-hidden="true" />
                <span className="truncate">{isScreenSharing ? 'Tela ligada' : 'Tela'}</span>
              </button>
            </div>
          )}
          {isConnected && voiceMode === 'ptt' && (
            <div
              className={`mt-2 rounded-lg border px-2 py-1 text-center text-[10px] font-medium transition duration-150 ease-out ${
                isPttPressed
                  ? 'border-live/30 bg-live/15 text-live'
                  : 'border-line bg-ink-900/70 text-fg-muted'
              }`}
            >
              {isPttPressed
                ? 'Transmitindo'
                : pttKey
                  ? `Segure ${pttKey.name} para falar`
                  : 'Escolha a tecla do push-to-talk nas configurações'}
            </div>
          )}
        </>
      )}
      {voiceError && <p className="mt-2 px-1 text-[11px] text-danger">{voiceError}</p>}
    </div>
  );
}

function UserPanel() {
  const me = useAppStore((s) => s.me);
  const isMicMuted = useAppStore((s) => s.isMicMuted);
  const isDeafened = useAppStore((s) => s.isDeafened);
  const voiceStatus = useAppStore((s) => s.voiceStatus);
  const gameActivity = useAppStore((s) => s.gameActivity);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const activeServerId = useAppStore((s) => s.activeServerId);
  if (!me) return null;
  const inCall = voiceStatus === 'connected';

  return (
    <div className="mx-2 mb-2 flex items-center gap-0.5 rounded-xl border border-line bg-ink-900 p-1.5">
      <button
        type="button"
        onClick={(e) => openProfileAt(me.id, activeServerId, e)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-1 py-0.5 text-left transition duration-150 ease-out hover:bg-ink-800"
      >
        <Avatar url={me.avatarUrl} name={me.displayName} size={32} status="online" />
        <div className="min-w-0">
          <div className="truncate text-[13px] leading-tight font-semibold text-fg">
            {me.displayName}
          </div>
          <div className="flex items-center gap-1 truncate text-[11px] text-fg-muted">
            {gameActivity ? (
              <>
                <Gamepad2 size={12} className="shrink-0 text-aqua-400" aria-hidden="true" />
                <span className="truncate">Jogando {gameActivity}</span>
              </>
            ) : (
              <span className="truncate">@{me.username}</span>
            )}
          </div>
        </div>
      </button>
      {inCall && (
        <>
          <IconButton
            title={isMicMuted ? 'Desmutar' : 'Mutar'}
            onClick={() => void toggleMicrophoneMute()}
            active={isMicMuted}
          >
            {isMicMuted ? (
              <MicOff size={18} aria-hidden="true" />
            ) : (
              <Mic size={18} aria-hidden="true" />
            )}
          </IconButton>
          <IconButton
            title={isDeafened ? 'Voltar a ouvir' : 'Ensurdecer'}
            onClick={() => void toggleDeafen()}
            active={isDeafened}
          >
            {isDeafened ? (
              <HeadphoneOff size={18} aria-hidden="true" />
            ) : (
              <Headphones size={18} aria-hidden="true" />
            )}
          </IconButton>
        </>
      )}
      <IconButton title="Configurações" onClick={() => setSettingsOpen(true)}>
        <Settings size={18} aria-hidden="true" />
      </IconButton>
    </div>
  );
}

interface ChannelSidebarProps {
  server: ServerDetails | null;
  onCreateChannel: (type: ChannelType) => void;
  className?: string;
  onSelectChannel?: () => void;
}

export function ChannelSidebar({
  server,
  onCreateChannel,
  className,
  onSelectChannel,
}: ChannelSidebarProps) {
  const me = useAppStore((s) => s.me);
  const activeChannelId = useAppStore((s) => s.activeChannelId);
  const selectChannel = useAppStore((s) => s.selectChannel);
  const unread = useAppStore((s) => s.unreadChannels);
  const mentions = useAppStore((s) => s.mentionCounts);
  const voiceStatus = useAppStore((s) => s.voiceStatus);
  const voiceChannelId = useAppStore((s) => s.voiceChannelId);
  const speakingUserIds = useAppStore((s) => s.speakingUserIds);
  const presence = useAppStore((s) => (server ? s.voicePresenceByServer[server.id] : undefined));
  const [error, setError] = useState<string | null>(null);

  const isOwner = Boolean(server && me && server.ownerId === me.id);
  const isServerAdmin = Boolean(server?.members.find((member) => member.id === me?.id)?.isAdmin);
  const textChannels = server?.channels.filter((c) => c.type === 'text') ?? [];
  const voiceChannels = server?.channels.filter((c) => c.type === 'voice') ?? [];

  async function handleDeleteChannel(channel: Channel): Promise<void> {
    if (!server) return;
    setError(null);
    const result = await deleteChannel(server.id, channel.id);
    if (!result.ok) setError(result.error ?? 'Não foi possível apagar o canal.');
  }

  function CategoryHeader({ label, type }: { label: string; type: ChannelType }) {
    const title = `Criar ${type === 'text' ? 'canal de texto' : 'canal de voz'}`;
    return (
      <div className="mb-1 flex items-center justify-between px-2 pt-2 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
        <span>{label}</span>
        {(isOwner || isServerAdmin) && (
          <button
            type="button"
            title={title}
            aria-label={title}
            onClick={() => onCreateChannel(type)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-fg-muted transition duration-150 ease-out hover:bg-ink-750 hover:text-fg md:h-[22px] md:w-[22px]"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <aside
      className={
        className ??
        'flex w-[248px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-ink-850 shadow-panel'
      }
    >
      {server ? (
        <>
          <ServerHeader server={server} isOwner={isOwner} />
          <div className="flex-1 space-y-3 overflow-y-auto px-2 py-2">
            <div>
              <CategoryHeader label="Canais de texto" type="text" />
              <ul className="space-y-0.5">
                {textChannels.map((channel) => {
                  const isSelected = channel.id === activeChannelId;
                  const isUnread = Boolean(unread[channel.id]) && !isSelected;
                  const mentionCount = mentions[channel.id] ?? 0;
                  return (
                    <li
                      key={channel.id}
                      className={`group relative flex h-11 items-center rounded-[10px] px-2.5 text-sm transition duration-150 ease-out md:h-[34px] ${
                        isSelected
                          ? 'bg-ink-700 font-medium text-fg'
                          : isUnread
                            ? 'font-semibold text-fg hover:bg-ink-750'
                            : 'font-medium text-fg-muted hover:bg-ink-750 hover:text-fg-soft'
                      }`}
                    >
                      {isSelected && (
                        <span className="pointer-events-none absolute top-2 bottom-2 -left-2 w-[3px] rounded-r-full bg-brand" />
                      )}
                      {isUnread && (
                        <span className="pointer-events-none absolute top-1/2 -left-2 h-2 w-1 -translate-y-1/2 rounded-r-full bg-fg" />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          selectChannel(channel.id);
                          onSelectChannel?.();
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <Hash
                          size={14}
                          className={`shrink-0 ${isSelected ? 'text-nexus-300' : 'text-fg-faint'}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{channel.name}</span>
                      </button>
                      {mentionCount > 0 && (
                        <span className="ml-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-extrabold text-white tabular-nums">
                          {mentionCount}
                        </span>
                      )}
                      {isOwner && (
                        <button
                          type="button"
                          title="Apagar canal"
                          aria-label="Apagar canal"
                          onClick={() => void handleDeleteChannel(channel)}
                          className="ml-1 hidden h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-faint transition duration-150 ease-out hover:bg-danger/15 hover:text-danger group-hover:flex"
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <CategoryHeader label="Canais de voz" type="voice" />
              <ul className="space-y-0.5">
                {voiceChannels.map((channel) => {
                  const isSelected = channel.id === activeChannelId;
                  const people = (presence ?? []).filter((u) => u.channelId === channel.id);
                  const connectedHere = voiceStatus !== 'idle' && voiceChannelId === channel.id;
                  return (
                    <li key={channel.id}>
                      <div
                        className={`group relative flex h-11 items-center rounded-[10px] px-2.5 text-sm transition duration-150 ease-out md:h-[34px] ${
                          isSelected
                            ? 'bg-ink-700 font-medium text-fg'
                            : 'font-medium text-fg-muted hover:bg-ink-750 hover:text-fg-soft'
                        }`}
                      >
                        {isSelected && (
                          <span className="pointer-events-none absolute top-2 bottom-2 -left-2 w-[3px] rounded-r-full bg-brand" />
                        )}
                        <button
                          type="button"
                          disabled={channel.isPrivate && !isOwner && !isServerAdmin}
                          title={
                            channel.isPrivate && !isOwner && !isServerAdmin
                              ? 'Somente administradores podem entrar neste canal.'
                              : undefined
                          }
                          onClick={() => {
                            selectChannel(channel.id);
                            onSelectChannel?.();
                            void joinVoiceChannel(server.id, channel.id, channel.name);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {channel.isPrivate ? (
                            <LockKeyhole
                              size={14}
                              className={`shrink-0 ${
                                connectedHere
                                  ? 'text-live'
                                  : isSelected
                                    ? 'text-nexus-300'
                                    : 'text-fg-faint'
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <Volume2
                              size={14}
                              className={`shrink-0 ${
                                connectedHere
                                  ? 'text-live'
                                  : isSelected
                                    ? 'text-nexus-300'
                                    : 'text-fg-faint'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{channel.name}</span>
                          {channel.maxParticipants !== null && (
                            <span className="ml-auto shrink-0 text-[10px] text-fg-faint tabular-nums">
                              {people.length}/{channel.maxParticipants}
                            </span>
                          )}
                          {connectedHere ? (
                            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-live tabular-nums">
                              <span className="h-[7px] w-[7px] rounded-full bg-live shadow-[0_0_0_3px_rgb(61_220_151/0.18)]" />
                              {people.length > 0 && <span>{people.length}</span>}
                            </span>
                          ) : (
                            people.length > 0 && (
                              <span className="ml-auto shrink-0 text-[11px] font-semibold text-fg-faint tabular-nums">
                                {people.length}
                              </span>
                            )
                          )}
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            title="Apagar canal"
                            aria-label="Apagar canal"
                            onClick={() => void handleDeleteChannel(channel)}
                            className="ml-1 hidden h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-faint transition duration-150 ease-out hover:bg-danger/15 hover:text-danger group-hover:flex"
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {people.length > 0 && (
                        <ul className="mt-1 mb-1.5 space-y-0.5 pl-7">
                          {people.map((person) => {
                            const speaking = speakingUserIds.includes(person.userId);
                            return (
                              <li key={person.userId}>
                                <button
                                  type="button"
                                  onClick={(e) => openProfileAt(person.userId, server.id, e)}
                                  className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[13px] transition duration-150 ease-out hover:bg-ink-750"
                                >
                                  <Avatar
                                    url={person.avatarUrl}
                                    name={person.nickname}
                                    size={22}
                                    speaking={speaking}
                                  />
                                  <span
                                    className={`min-w-0 flex-1 truncate ${
                                      speaking ? 'font-medium text-fg' : 'text-fg-soft'
                                    }`}
                                  >
                                    {person.nickname}
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    {person.isScreenSharing && (
                                      <MonitorUp
                                        size={12}
                                        className="text-nexus-300"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {person.isCameraOn && (
                                      <Video size={12} className="text-live" aria-hidden="true" />
                                    )}
                                    {person.isDeafened && (
                                      <span
                                        aria-label={`${person.nickname} está sem áudio`}
                                        role="img"
                                        title={`${person.nickname} está sem áudio`}
                                      >
                                        <HeadphoneOff
                                          size={12}
                                          className="text-danger"
                                          aria-hidden="true"
                                        />
                                      </span>
                                    )}
                                    {person.isMuted && (
                                      <span
                                        aria-label={`${person.nickname} está com o microfone mutado`}
                                        role="img"
                                        title={`${person.nickname} está com o microfone mutado`}
                                      >
                                        <MicOff
                                          size={12}
                                          className="text-danger"
                                          aria-hidden="true"
                                        />
                                      </span>
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {error && <p className="px-2 text-[11px] text-danger">{error}</p>}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-center px-5 text-center text-xs leading-relaxed text-fg-muted">
          Nenhum servidor ainda. Crie um ou entre com um código de convite!
        </div>
      )}

      <VoicePanel />
      <UserPanel />
    </aside>
  );
}
