import { useState, type FormEvent } from 'react';
import { LIMITS } from '@nexusvoice/shared';
import { Server } from 'lucide-react';
import { checkServer } from '../lib/api';
import { getServerUrl, normalizeServerUrl } from '../lib/config';
import { isDesktop } from '../lib/desktop';
import { signIn } from '../services/socket';
import { useAppStore } from '../store/useAppStore';
import { Logo } from './Logo';

const inputClass =
  'w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-sm text-fg placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20';
const labelClass = 'mb-1.5 block text-[11px] font-bold tracking-[0.08em] uppercase text-fg-faint';

export function AuthScreen() {
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const storeError = useAppStore((s) => s.errorMessage);
  const setStoreError = useAppStore((s) => s.setError);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [editingServer, setEditingServer] = useState(false);
  const [serverStatus, setServerStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shownError = error ?? storeError;
  const isConnecting = busy || connectionStatus === 'connecting';

  async function handleTestServer(): Promise<void> {
    const url = normalizeServerUrl(serverInput);
    if (!url) {
      setServerStatus({ ok: false, text: 'Endereço inválido.' });
      return;
    }
    setServerInput(url);
    setServerStatus({ ok: true, text: 'Testando...' });
    const result = await checkServer(url);
    setServerStatus(
      result.ok
        ? { ok: true, text: 'Servidor encontrado!' }
        : { ok: false, text: result.error ?? 'Falhou.' },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setStoreError(null);

    const serverUrl = normalizeServerUrl(serverInput);
    if (!serverUrl) {
      setError('O endereço do servidor é inválido.');
      setEditingServer(true);
      return;
    }
    if (mode === 'register' && password !== passwordAgain) {
      setError('As duas senhas não são iguais.');
      return;
    }

    setBusy(true);
    const health = await checkServer(serverUrl);
    if (!health.ok) {
      setBusy(false);
      setError(health.error ?? 'Servidor não encontrado.');
      setEditingServer(true);
      return;
    }
    const result = await signIn(serverUrl, mode, username, password, displayName || username);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível entrar.');
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-app-glow px-4 py-5">
      <div className="w-full max-w-md rounded-2xl border border-line-strong bg-ink-850/80 p-5 shadow-pop backdrop-blur-md sm:p-6">
        <div className="mb-4 flex items-center gap-3.5">
          <Logo size={42} />
          <div>
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-fg">NexusVoice</h1>
            <p className="text-sm text-fg-muted">
              {mode === 'login' ? 'Entre na sua conta.' : 'Crie sua conta neste servidor.'}
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-900 p-1">
          {(['login', 'register'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item);
                setError(null);
              }}
              className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition duration-150 ease-out ${
                mode === item ? 'bg-brand text-white shadow-brand' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {item === 'login' ? 'Entrar' : 'Criar conta'}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label htmlFor="username" className={labelClass}>
              Nome de usuário
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ex: maik_ofc"
              minLength={mode === 'register' ? LIMITS.usernameMin : 1}
              maxLength={LIMITS.usernameMax}
              autoComplete="username"
              required
              autoFocus
              className={inputClass}
            />
            {mode === 'register' && (
              <p className="mt-1.5 text-xs text-fg-muted">
                Letras sem acento, números, ponto e sublinhado. É o que os outros usam para te
                marcar com @.
              </p>
            )}
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="display-name" className={labelClass}>
                Nome de exibição
              </label>
              <input
                id="display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Como você aparece para os outros"
                maxLength={LIMITS.displayNameMax}
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="password" className={labelClass}>
              Senha
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === 'register' ? LIMITS.passwordMin : 1}
              maxLength={LIMITS.passwordMax}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              className={inputClass}
            />
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="password-again" className={labelClass}>
                Repita a senha
              </label>
              <input
                id="password-again"
                type="password"
                value={passwordAgain}
                onChange={(e) => setPasswordAgain(e.target.value)}
                minLength={LIMITS.passwordMin}
                maxLength={LIMITS.passwordMax}
                autoComplete="new-password"
                required
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-fg-muted">
                Pelo menos {LIMITS.passwordMin} caracteres.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-line bg-ink-900 p-3">
            {!editingServer ? (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 text-fg-muted">
                  <Server size={14} className="shrink-0 text-fg-faint" aria-hidden="true" />
                  <span className="truncate">
                    Servidor: <span className="font-mono text-fg-soft">{serverInput}</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingServer(true)}
                  className="shrink-0 cursor-pointer rounded-lg border border-line bg-ink-700 px-2.5 py-1 text-[11px] font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
                >
                  Trocar
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label htmlFor="server-url" className={labelClass}>
                  Endereço do servidor
                </label>
                <div className="flex gap-2">
                  <input
                    id="server-url"
                    type="text"
                    value={serverInput}
                    onChange={(e) => {
                      setServerInput(e.target.value);
                      setServerStatus(null);
                    }}
                    placeholder="ex: nexusvoice.duckdns.org"
                    className={`${inputClass} font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleTestServer()}
                    className="shrink-0 cursor-pointer rounded-lg border border-line bg-ink-700 px-3 text-xs font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
                  >
                    Testar
                  </button>
                </div>
                {serverStatus && (
                  <p
                    className={`text-xs font-medium ${
                      serverStatus.ok ? 'text-live' : 'text-danger'
                    }`}
                  >
                    {serverStatus.text}
                  </p>
                )}
                <p className="text-xs text-fg-faint">
                  Use o domínio do servidor na nuvem ou o IP do Radmin de quem hospeda (a porta 3001
                  entra sozinha). No PC do servidor, use localhost.
                </p>
              </div>
            )}
          </div>

          {shownError && (
            <div className="rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
              {shownError}
            </div>
          )}

          <button
            type="submit"
            disabled={isConnecting}
            className="h-10 w-full cursor-pointer rounded-[10px] bg-brand px-4 text-sm font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isConnecting ? 'Conectando...' : mode === 'login' ? 'Entrar' : 'Criar conta e entrar'}
          </button>
        </form>

        {!isDesktop && (
          <p className="mt-4 text-center text-[11px] leading-relaxed text-fg-faint">
            Pelo navegador, microfone e câmera só funcionam em localhost ou HTTPS. Para usar pela
            rede, prefira o app do NexusVoice.
          </p>
        )}
      </div>
    </div>
  );
}
