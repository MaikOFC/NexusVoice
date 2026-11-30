import { MessageCircle, Plus, Search } from 'lucide-react';
import { mediaUrl } from '../../lib/config';
import { useAppStore } from '../../store/useAppStore';
import { getInitials } from '../Avatar';
import { Logo } from '../Logo';

export function ServerRail({
  onAddServer,
  onDiscoverServers,
  onOpenDirectMessages,
  onSelectServer,
  directMessagesActive,
}: {
  onAddServer: () => void;
  onDiscoverServers: () => void;
  onOpenDirectMessages: () => void;
  onSelectServer: () => void;
  directMessagesActive: boolean;
}) {
  const servers = useAppStore((s) => s.servers);
  const activeServerId = useAppStore((s) => s.activeServerId);
  const selectServer = useAppStore((s) => s.selectServer);
  const unread = useAppStore((s) => s.unreadChannels);
  const mentions = useAppStore((s) => s.mentionCounts);
  const friends = useAppStore((s) => s.friends);
  const friendRequests = useAppStore((s) => s.friendRequests);
  const hasDirectUnread = friends.some((friend) => unread[friend.conversationId]);
  const incomingRequests = friendRequests.filter(
    (request) => request.direction === 'incoming',
  ).length;

  return (
    <aside
      aria-label="Servidores"
      className="flex w-16 shrink-0 flex-col items-center gap-2.5 overflow-y-auto py-1"
    >
      <div title="NexusVoice" className="shrink-0">
        <Logo size={40} />
      </div>

      <div className="h-0.5 w-7 shrink-0 rounded-full bg-line-strong" />

      <button
        type="button"
        title="Mensagens diretas"
        aria-label="Mensagens diretas"
        onClick={onOpenDirectMessages}
        className={`relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] border transition duration-150 ease-out ${
          directMessagesActive
            ? 'border-transparent bg-ink-750 text-white shadow-[0_0_0_2px_var(--color-nexus-400),0_0_18px_rgb(143_125_255/0.35)]'
            : 'border-line bg-ink-800 text-fg-soft hover:border-line-strong hover:bg-ink-700 hover:text-fg'
        }`}
      >
        <MessageCircle size={18} aria-hidden="true" />
        {(hasDirectUnread || incomingRequests > 0) && (
          <span className="absolute -right-1.5 -bottom-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[3px] border-ink-950 bg-danger px-1 text-[10px] font-extrabold leading-none text-white">
            {incomingRequests > 0 ? Math.min(incomingRequests, 9) : '•'}
          </span>
        )}
      </button>

      <div className="h-0.5 w-7 shrink-0 rounded-full bg-line-strong" />

      <button
        type="button"
        title="Descobrir servidores"
        aria-label="Descobrir servidores"
        onClick={onDiscoverServers}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] border border-line bg-ink-800 text-fg-soft transition duration-150 ease-out hover:border-line-strong hover:bg-ink-700 hover:text-fg active:scale-[0.96]"
      >
        <Search size={18} aria-hidden="true" />
      </button>

      <div className="h-0.5 w-7 shrink-0 rounded-full bg-line-strong" />

      {servers.map((server) => {
        const isActive = !directMessagesActive && server.id === activeServerId;
        const channelIds = server.channels.map((c) => c.id);
        const hasUnread = channelIds.some((id) => unread[id]);
        const mentionTotal = channelIds.reduce((sum, id) => sum + (mentions[id] ?? 0), 0);
        return (
          <div key={server.id} className="relative flex w-full shrink-0 justify-center">
            <span
              className={`pointer-events-none absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full transition-all duration-150 ease-out ${
                isActive ? 'h-7 bg-brand' : hasUnread ? 'h-2 bg-fg' : 'h-0 opacity-0'
              }`}
            />
            <button
              type="button"
              title={server.name}
              onClick={() => {
                selectServer(server.id);
                onSelectServer();
              }}
              className={`relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] border text-[13px] font-bold transition duration-150 ease-out active:scale-[0.96] ${
                isActive
                  ? 'border-transparent bg-ink-750 text-white shadow-[0_0_0_2px_var(--color-nexus-400),0_0_18px_rgb(143_125_255/0.35)]'
                  : 'border-line bg-ink-800 text-fg-soft hover:border-line-strong hover:bg-ink-700 hover:text-fg'
              }`}
            >
              {server.iconUrl ? (
                <img
                  src={mediaUrl(server.iconUrl) ?? undefined}
                  alt=""
                  className="h-full w-full rounded-[14px] object-cover"
                />
              ) : (
                getInitials(server.name)
              )}
              {mentionTotal > 0 && (
                <span className="absolute -right-1.5 -bottom-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[3px] border-ink-950 bg-danger px-1 text-center text-[10px] leading-none font-extrabold text-white tabular-nums">
                  {mentionTotal > 99 ? '99+' : mentionTotal}
                </span>
              )}
            </button>
          </div>
        );
      })}

      <button
        type="button"
        title="Criar servidor ou entrar com convite"
        aria-label="Criar servidor ou entrar com convite"
        onClick={onAddServer}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] border border-dashed border-ink-600 bg-transparent text-nexus-300 transition duration-150 ease-out hover:border-nexus-400/70 hover:bg-nexus-500/10 hover:text-white active:scale-[0.96]"
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
