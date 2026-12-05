import { useState } from 'react';
import type { ChannelType } from '@nexusvoice/shared';
import { Hash, Users, Volume2, WifiOff, X } from 'lucide-react';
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

  const activeServer = servers.find((s) => s.id === activeServerId) ?? null;
  const activeChannel = activeServer?.channels.find((c) => c.id === activeChannelId) ?? null;
  const isOwner = Boolean(activeServer && me && activeServer.ownerId === me.id);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-app-glow text-fg">
      <TopBanners />
      <div className="flex min-h-0 flex-1 gap-2 p-2">
        <ServerRail
          onAddServer={() => {
            setDirectMessagesOpen(false);
            setServerModalMode('create');
          }}
          onDiscoverServers={() => {
            setDirectMessagesOpen(false);
            setServerDiscoveryOpen(true);
          }}
          onOpenDirectMessages={() => setDirectMessagesOpen(true)}
          onSelectServer={() => setDirectMessagesOpen(false)}
          directMessagesActive={directMessagesOpen}
        />
        {!directMessagesOpen && (
          <ChannelSidebar server={activeServer} onCreateChannel={setChannelModalType} />
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-ink-800 shadow-panel">
          {directMessagesOpen ? (
            <DirectMessages />
          ) : activeServer ? (
            <>
              <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line px-4">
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

        {activeServer && !directMessagesOpen && <MemberList server={activeServer} />}
      </div>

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
