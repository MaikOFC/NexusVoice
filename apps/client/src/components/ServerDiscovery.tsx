import { useEffect, useState } from 'react';
import { Compass, LoaderCircle, Search, Users, X } from 'lucide-react';
import type { DiscoverableServer } from '@nexusvoice/shared';
import { mediaUrl } from '../lib/config';
import { discoverServers, joinPublicServer } from '../services/socket';
import { getInitials } from './Avatar';

interface ServerDiscoveryProps {
  onCreateServer: () => void;
  onClose?: () => void;
  onJoined?: () => void;
}

export function ServerDiscovery({ onCreateServer, onClose, onJoined }: ServerDiscoveryProps) {
  const [tab, setTab] = useState<'recommended' | 'search'>('recommended');
  const [query, setQuery] = useState('');
  const [servers, setServers] = useState<DiscoverableServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningServerId, setJoiningServerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        setError(null);
        void discoverServers(tab === 'search' ? query : '').then((result) => {
          if (cancelled) return;
          if (!result.ok || !result.data) {
            setServers([]);
            setError(result.error ?? 'Não foi possível carregar os servidores.');
          } else {
            setServers(result.data);
          }
          setLoading(false);
        });
      },
      tab === 'search' ? 250 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tab, query, retry]);

  async function handleJoin(serverId: string): Promise<void> {
    setJoiningServerId(serverId);
    setError(null);
    const result = await joinPublicServer(serverId);
    setJoiningServerId(null);
    if (!result.ok || !result.data) {
      setError(result.error ?? 'Não foi possível entrar no servidor.');
      return;
    }
    onJoined?.();
  }

  const content = (
    <section
      aria-label="Descobrir servidores"
      className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-3xl flex-col rounded-2xl border border-line-strong bg-ink-850 p-4 shadow-pop sm:max-h-[90vh] sm:p-7"
    >
      <header className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-nexus-300">
            <Compass size={18} aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase">
              Comunidade NexusVoice
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-[-0.01em] text-fg">Descubra servidores</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Encontre uma comunidade para participar ou pesquise pelo nome.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Fechar"
            aria-label="Fechar descoberta de servidores"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </header>

      <div
        role="tablist"
        aria-label="Servidores para explorar"
        className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-900 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'recommended'}
          onClick={() => setTab('recommended')}
          className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition duration-150 ease-out ${
            tab === 'recommended'
              ? 'bg-brand text-white shadow-brand'
              : 'text-fg-muted hover:text-fg'
          }`}
        >
          Recomendados
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search'}
          onClick={() => setTab('search')}
          className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition duration-150 ease-out ${
            tab === 'search' ? 'bg-brand text-white shadow-brand' : 'text-fg-muted hover:text-fg'
          }`}
        >
          Pesquisar
        </button>
      </div>

      {tab === 'search' && (
        <label className="relative mb-4 block">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-faint"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pesquisar servidor por nome"
            aria-label="Pesquisar servidor por nome"
            maxLength={50}
            className="w-full rounded-lg border border-line bg-ink-900 py-2.5 pr-3 pl-9 text-sm text-fg placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
          />
        </label>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 py-10 text-sm text-fg-muted"
          >
            <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            Carregando servidores...
          </div>
        ) : error ? (
          <div role="alert" className="py-8 text-center">
            <p className="text-sm text-danger">{error}</p>
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
              className="mt-3 cursor-pointer rounded-lg border border-line bg-ink-700 px-3 py-1.5 text-xs font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
            >
              Tentar novamente
            </button>
          </div>
        ) : servers.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-fg-soft">
              {tab === 'search' && query.trim()
                ? 'Nenhum servidor encontrado com esse nome.'
                : 'Ainda não há servidores para recomendar.'}
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              Você também pode criar um servidor e convidar seus amigos.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {servers.map((server, index) => (
              <li
                key={server.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-ink-800 p-3 transition duration-150 ease-out hover:border-line-strong"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-ink-700 text-sm font-bold text-nexus-300">
                  {server.iconUrl || server.coverUrl ? (
                    <img
                      src={mediaUrl(server.iconUrl ?? server.coverUrl) ?? undefined}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(server.name)
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate text-sm font-semibold text-fg">{server.name}</h2>
                    {tab === 'recommended' && index < 3 && (
                      <span className="shrink-0 rounded-full bg-nexus-500/15 px-2 py-0.5 text-[10px] font-semibold text-nexus-300">
                        Popular
                      </span>
                    )}
                  </div>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs text-fg-muted">
                    <Users size={13} aria-hidden="true" />
                    {server.memberCount} {server.memberCount === 1 ? 'membro' : 'membros'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={joiningServerId !== null}
                  onClick={() => void handleJoin(server.id)}
                  className="shrink-0 cursor-pointer rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {joiningServerId === server.id ? 'Entrando...' : 'Entrar'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-fg-muted">Os servidores mais cheios aparecem primeiro.</p>
        <button
          type="button"
          onClick={onCreateServer}
          className="cursor-pointer rounded-lg border border-line bg-ink-700 px-3 py-2 text-xs font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
        >
          Criar servidor
        </button>
      </footer>
    </section>
  );

  if (onClose) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink-950/75 p-4 backdrop-blur-sm">
        {content}
      </div>
    );
  }
  return <div className="flex min-h-0 flex-1 items-center justify-center">{content}</div>;
}
