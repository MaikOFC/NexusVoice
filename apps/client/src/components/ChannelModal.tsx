import { useState, type FormEvent } from 'react';
import { LIMITS, type ChannelType } from '@nexusvoice/shared';
import { Hash, LockKeyhole, Users, Volume2, X } from 'lucide-react';
import { createChannel } from '../services/socket';

interface ChannelModalProps {
  serverId: string;
  initialType: ChannelType;
  onClose: () => void;
}

export function ChannelModal({ serverId, initialType, onClose }: ChannelModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<ChannelType>(initialType);
  const [isPrivate, setIsPrivate] = useState(false);
  const [limitEnabled, setLimitEnabled] = useState(false);
  const [maxParticipants, setMaxParticipants] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const result = await createChannel(serverId, name, type, {
      isPrivate: type === 'voice' && isPrivate,
      maxParticipants: type === 'voice' && limitEnabled ? maxParticipants : null,
    });

    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível criar o canal.');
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
          <h2 className="text-lg font-bold tracking-[-0.01em] text-fg">Criar canal</h2>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-900 p-1">
            <button
              type="button"
              onClick={() => {
                setType('text');
                setIsPrivate(false);
                setLimitEnabled(false);
              }}
              className={`cursor-pointer rounded-lg px-3 py-2 text-left text-xs transition duration-150 ease-out ${
                type === 'text'
                  ? 'bg-brand text-white shadow-brand'
                  : 'text-fg-muted hover:bg-ink-800 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <Hash size={14} aria-hidden="true" />
                <span>Texto</span>
              </div>
              <div
                className={`mt-0.5 text-[11px] ${
                  type === 'text' ? 'text-white/80' : 'text-fg-faint'
                }`}
              >
                Mensagens e histórico
              </div>
            </button>
            <button
              type="button"
              onClick={() => setType('voice')}
              className={`cursor-pointer rounded-lg px-3 py-2 text-left text-xs transition duration-150 ease-out ${
                type === 'voice'
                  ? 'bg-brand text-white shadow-brand'
                  : 'text-fg-muted hover:bg-ink-800 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <Volume2 size={14} aria-hidden="true" />
                <span>Voz</span>
              </div>
              <div
                className={`mt-0.5 text-[11px] ${
                  type === 'voice' ? 'text-white/80' : 'text-fg-faint'
                }`}
              >
                Áudio, câmera e tela
              </div>
            </button>
          </div>

          {type === 'voice' && (
            <div className="space-y-3 rounded-xl border border-line bg-ink-900 p-3">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(event) => setIsPrivate(event.target.checked)}
                  className="mt-0.5 accent-[var(--color-brand)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <LockKeyhole size={14} aria-hidden="true" />
                    Canal privado
                  </span>
                  <span className="mt-0.5 block text-[11px] text-fg-muted">
                    Somente o dono e membros com cargo de administrador poderão entrar.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={limitEnabled}
                  onChange={(event) => setLimitEnabled(event.target.checked)}
                  className="mt-0.5 accent-[var(--color-brand)]"
                />
                <span className="flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <Users size={14} aria-hidden="true" />
                    Limitar participantes
                  </span>
                  <span className="mt-0.5 block text-[11px] text-fg-muted">
                    Sem limite, o canal aceita quantas pessoas quiserem entrar.
                  </span>
                  {limitEnabled && (
                    <input
                      type="number"
                      min={1}
                      max={LIMITS.voiceChannelMaxParticipants}
                      step={1}
                      value={maxParticipants}
                      onChange={(event) => setMaxParticipants(Number(event.target.value))}
                      aria-label="Limite de participantes"
                      className="mt-2 w-24 rounded-lg border border-line bg-ink-800 px-2.5 py-1.5 text-xs text-fg outline-none focus:border-nexus-400"
                    />
                  )}
                </span>
              </label>
            </div>
          )}

          <div>
            <label
              htmlFor="channel-name"
              className="mb-1.5 block text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase"
            >
              Nome do canal
            </label>
            <input
              id="channel-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === 'text' ? 'Ex: avisos' : 'Ex: Jogatina'}
              minLength={1}
              maxLength={32}
              required
              autoFocus
              className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-sm text-fg placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
            />
          </div>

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
              {loading ? 'Criando...' : 'Criar canal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
