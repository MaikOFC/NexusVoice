import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { createServer, joinServerByInvite } from '../services/socket';

interface ServerModalProps {
  initialMode?: 'create' | 'join';
  onClose: () => void;
}

export function ServerModal({ initialMode = 'create', onClose }: ServerModalProps) {
  const [mode, setMode] = useState<'create' | 'join'>(initialMode);
  const [serverName, setServerName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const result =
      mode === 'create' ? await createServer(serverName) : await joinServerByInvite(inviteCode);

    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível concluir a ação.');
      return;
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 px-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-line-strong bg-ink-850 p-5 shadow-pop"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-[-0.01em] text-fg">
            {mode === 'create' ? 'Criar servidor' : 'Entrar com convite'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            title="Fechar"
            aria-label="Fechar"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-900 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition duration-150 ease-out ${
              mode === 'create' ? 'bg-brand text-white shadow-brand' : 'text-fg-muted hover:text-fg'
            }`}
          >
            Criar novo
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition duration-150 ease-out ${
              mode === 'join' ? 'bg-brand text-white shadow-brand' : 'text-fg-muted hover:text-fg'
            }`}
          >
            Usar convite
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'create' ? (
            <div>
              <label
                htmlFor="server-name"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase"
              >
                Nome do servidor
              </label>
              <input
                id="server-name"
                type="text"
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
                placeholder="Ex: Sala dos Amigos"
                minLength={2}
                maxLength={50}
                required
                autoFocus
                className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-sm text-fg placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
              />
              <p className="mt-1.5 text-xs text-fg-muted">
                Você será o dono e poderá criar e apagar canais.
              </p>
            </div>
          ) : (
            <div>
              <label
                htmlFor="invite-code"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase"
              >
                Código do convite
              </label>
              <input
                id="invite-code"
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Ex: A3K9P2"
                required
                autoFocus
                className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 font-mono text-sm tracking-wider text-fg uppercase placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[10px] border border-line bg-ink-700 px-3.5 py-2 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-600 hover:text-fg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="cursor-pointer rounded-[10px] bg-brand px-4 py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? 'Aguarde...' : mode === 'create' ? 'Criar servidor' : 'Entrar no servidor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
