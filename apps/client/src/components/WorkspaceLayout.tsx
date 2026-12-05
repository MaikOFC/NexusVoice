import { useEffect, useState } from 'react';
import type { ChannelType } from '@nexusvoice/shared';
import { Hash, Menu, MessageCircle, Users, Volume2, WifiOff, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { AssistanceRequestDialog } from './AssistanceRequestDialog';
import { ChannelModal } from './ChannelModal';
import { ChatPanel } from './ChatPanel';
import { DirectMessages } from './DirectMessages';
import { ChannelSidebar } from './layout/ChannelSidebar';
import { MemberList } from './layout/MemberList';
import { ServerRail } from './layout/ServerRail';
import { VoiceStage } from './layout/VoiceStage';
import { ProfileCard } from './ProfileCard';
import { ServerModal } from './ServerModal';
import { ServerDiscovery } from './ServerDiscovery';
import { SettingsModal } from './settings/SettingsModal';

function TopBanners() {
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);

  return (
    <>
      {connectionStatus === 'reconnecting' && (
        <div className="flex items-center justify-center gap-2 bg-warn px-4 py-1.5 text-center text-xs font-semibold text-ink-950">
          <WifiOff size={14} aria-hidden="true" />
          <span>Conexão com o servidor perdida. Tentando reconectar...</span>
        </div>
      )}
      {updateStatus && (
        <div
          role={updateStatus.phase === 'error' ? 'alert' : 'status'}
          aria-live={updateStatus.phase === 'error' ? 'assertive' : 'polite'}
          className={`flex items-center justify-center gap-3 px-4 py-1.5 text-xs font-medium text-white ${
            updateStatus.phase === 'error' ? 'bg-danger' : 'bg-nexus-600'
          }`}
        >
          <span>
            {updateStatus.phase === 'waiting'
              ? `A versão ${updateStatus.version} será instalada quando você sair da chamada.`
              : updateStatus.phase === 'downloading'
                ? `Baixando atualização ${updateStatus.version}...`
                : updateStatus.phase === 'installing'
                  ? `Instalando atualização ${updateStatus.version}...`
                  : updateStatus.message}
          </span>
          {updateStatus.phase === 'error' && (
            <button
              type="button"
              onClick={() => setUpdateStatus(null)}
              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-white/80 transition duration-150 ease-out hover:bg-white/15 hover:text-white"
              title="Fechar"
              aria-label="Fechar"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function WorkspaceLayout() {
  const me = useAppStore((s) => s.me);
  const servers = useAppStore((s) => s.servers);
  const activeServerId = useAppStore((s) => s.activeServerId);
  const activeChannelId = useAppStore((s) => s.activeChannelId);

  const [serverModalMode, setServerModalMode] = useState<'create' | 'join' | null>(null);
  const [serverDiscoveryOpen, setServerDiscoveryOpen] = useState(false);
  const [channelModalType, setChannelModalType] = useState<ChannelType | null>(null);
  const [directMessagesOpen, setDirectMessagesOpen] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);

  const activeServer = servers.find((s) => s.id === activeServerId) ?? null;
  const activeChannel = activeServer?.channels.find((c) => c.id === activeChannelId) ?? null;
  const isOwner = Boolean(activeServer && me && activeServer.ownerId === me.id);

  useEffect(() => {
    setMobileNavigationOpen(false);
  }, [activeServerId, activeChannelId, directMessagesOpen]);

  useEffect(() => {
    if (!mobileNavigationOpen && !mobileMembersOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavigationOpen(false);
        setMobileMembersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMembersOpen, mobileNavigationOpen]);

  function openDirectMessages(): void {
    setDirectMessagesOpen(true);
    setMobileNavigationOpen(false);
  }

  function selectServer(): void {
    setDirectMessagesOpen(false);
    setMobileNavigationOpen(false);
  }

  function openServerDiscovery(): void {
    setDirectMessagesOpen(false);
    setMobileNavigationOpen(false);
    setServerDiscoveryOpen(true);
  }

  function openCreateServer(): void {
    setDirectMessagesOpen(false);
    setMobileNavigationOpen(false);
    setServerModalMode('create');
  }

  return (
    <div className="app-viewport flex flex-col overflow-hidden bg-app-glow text-fg">
      <TopBanners />
      <div className="flex min-h-0 flex-1 gap-2 p-0 md:p-2">
        <div className="hidden min-h-0 md:flex">
          <ServerRail
            onAddServer={openCreateServer}
            onDiscoverServers={openServerDiscovery}
            onOpenDirectMessages={openDirectMessages}
            onSelectServer={selectServer}
            directMessagesActive={directMessagesOpen}
          />
        </div>
        {!directMessagesOpen && (
          <div className="hidden min-h-0 md:flex">
            <ChannelSidebar
              server={activeServer}
              onCreateChannel={(type) => {
                setMobileNavigationOpen(false);
                setChannelModalType(type);
              }}
            />
          </div>
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-none border-0 bg-ink-800 shadow-none md:rounded-2xl md:border md:border-line md:shadow-panel">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-ink-850 px-2.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileNavigationOpen(true)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-fg-soft hover:bg-ink-700 hover:text-fg"
              aria-label="Abrir navegação"
            >
              <Menu size={21} aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-fg">
                {directMessagesOpen
                  ? 'Mensagens diretas'
                  : (activeChannel?.name ?? activeServer?.name ?? 'NexusVoice')}
              </div>
              <div className="truncate text-[11px] text-fg-muted">
                {directMessagesOpen
                  ? 'Conversas e amigos'
                  : (activeServer?.name ?? 'Comunidades e chamadas')}
              </div>
            </div>
            {activeServer && !directMessagesOpen && (
              <button
                type="button"
                onClick={() => setMobileMembersOpen(true)}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-fg-soft hover:bg-ink-700 hover:text-fg"
                aria-label="Ver membros do servidor"
                title="Membros"
              >
                <Users size={19} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDirectMessagesOpen((open) => !open)}
              className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl ${
                directMessagesOpen
                  ? 'bg-brand text-white'
                  : 'text-fg-soft hover:bg-ink-700 hover:text-fg'
              }`}
              aria-label={directMessagesOpen ? 'Voltar ao servidor' : 'Abrir mensagens diretas'}
              title={directMessagesOpen ? 'Voltar ao servidor' : 'Mensagens diretas'}
            >
              <MessageCircle size={19} aria-hidden="true" />
            </button>
          </header>
          {directMessagesOpen ? (
            <DirectMessages />
          ) : activeServer ? (
            <>
              <header className="hidden h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line px-4 md:flex">
                <div className="flex min-w-0 items-center gap-2 text-[15px] font-bold tracking-[-0.01em] text-fg">
                  {activeChannel ? (
                    <>
                      {activeChannel.type === 'text' ? (
                        <Hash size={18} className="shrink-0 text-fg-muted" aria-hidden="true" />
                      ) : (
                        <Volume2 size={18} className="shrink-0 text-fg-muted" aria-hidden="true" />
                      )}
                      <span className="truncate">{activeChannel.name}</span>
                    </>
                  ) : (
                    <span className="text-fg-muted">Selecione um canal</span>
                  )}
                </div>
                <span className="inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-ink-750 px-2.5 text-xs font-medium text-fg-soft tabular-nums">
                  <Users size={14} className="text-fg-muted" aria-hidden="true" />
                  {activeServer.members.length}{' '}
                  {activeServer.members.length === 1 ? 'membro' : 'membros'}
                </span>
              </header>

              {activeChannel?.type === 'text' ? (
                <ChatPanel channel={activeChannel} server={activeServer} />
              ) : activeChannel?.type === 'voice' ? (
                <VoiceStage server={activeServer} channel={activeChannel} />
              ) : (
                <div className="flex flex-1 items-center justify-center p-6">
                  <p className="text-sm text-fg-muted">
                    Este servidor ainda não tem canais.
                    {isOwner ? ' Crie um canal no menu à esquerda.' : ''}
                  </p>
                </div>
              )}
            </>
          ) : (
            <ServerDiscovery onCreateServer={() => setServerModalMode('create')} />
          )}
        </main>

        {activeServer && !directMessagesOpen && (
          <div className="hidden min-h-0 lg:flex">
            <MemberList server={activeServer} />
          </div>
        )}
      </div>

      {mobileNavigationOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Fechar navegação"
            onClick={() => setMobileNavigationOpen(false)}
            className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navegação do NexusVoice"
            className={`relative flex h-full ${
              !directMessagesOpen && activeServer ? 'w-[min(100vw,360px)]' : 'w-20'
            } gap-2 bg-ink-950 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-pop`}
          >
            <div className="flex min-h-0 w-16 shrink-0 flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => setMobileNavigationOpen(false)}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-fg-soft hover:bg-ink-700 hover:text-fg"
                aria-label="Fechar navegação"
              >
                <X size={20} aria-hidden="true" />
              </button>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <ServerRail
                  onAddServer={openCreateServer}
                  onDiscoverServers={openServerDiscovery}
                  onOpenDirectMessages={openDirectMessages}
                  onSelectServer={selectServer}
                  directMessagesActive={directMessagesOpen}
                />
              </div>
            </div>
            {!directMessagesOpen && activeServer && (
              <ChannelSidebar
                server={activeServer}
                onCreateChannel={(type) => {
                  setMobileNavigationOpen(false);
                  setChannelModalType(type);
                }}
                onSelectChannel={() => setMobileNavigationOpen(false)}
                className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-ink-850 shadow-panel"
              />
            )}
          </div>
        </div>
      )}

      {mobileMembersOpen && activeServer && (
        <div className="fixed inset-0 z-40 flex justify-end md:hidden">
          <button
            type="button"
            aria-label="Fechar lista de membros"
            onClick={() => setMobileMembersOpen(false)}
            className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Membros do servidor"
            className="relative flex h-full w-[min(86vw,340px)] flex-col border-l border-line bg-ink-850 p-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pr-[calc(env(safe-area-inset-right)+0.5rem)] shadow-pop"
          >
            <div className="flex h-11 shrink-0 items-center justify-between px-2">
              <span className="text-sm font-bold text-fg">Membros</span>
              <button
                type="button"
                onClick={() => setMobileMembersOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-ink-700 hover:text-fg"
                aria-label="Fechar lista de membros"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <MemberList
              server={activeServer}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2"
            />
          </div>
        </div>
      )}

      {serverModalMode && (
        <ServerModal initialMode={serverModalMode} onClose={() => setServerModalMode(null)} />
      )}
      {serverDiscoveryOpen && (
        <ServerDiscovery
          onCreateServer={() => {
            setServerDiscoveryOpen(false);
            setServerModalMode('create');
          }}
          onClose={() => setServerDiscoveryOpen(false)}
          onJoined={() => setServerDiscoveryOpen(false)}
        />
      )}
      {channelModalType && activeServer && (
        <ChannelModal
          serverId={activeServer.id}
          initialType={channelModalType}
          onClose={() => setChannelModalType(null)}
        />
      )}
      <ProfileCard onOpenDirectMessages={() => setDirectMessagesOpen(true)} />
      <SettingsModal />
      <AssistanceRequestDialog />
    </div>
  );
}
