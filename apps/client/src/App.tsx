import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Logo } from './components/Logo';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { useAppIntegration } from './hooks/useAppIntegration';
import { getServerUrl } from './lib/config';
import { cancelConnection, resumeSession } from './services/socket';
import { useAppStore } from './store/useAppStore';
import { DEFAULT_SETTINGS, useSettings } from './store/useSettings';

interface ErrorBoundaryState {
  errorMessage: string | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { errorMessage: error.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro capturado na interface:', error, info);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-app-glow p-6 text-fg">
          <div className="w-full max-w-md rounded-2xl border border-danger/35 bg-ink-850 p-6 text-center shadow-pop">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-danger/15 text-danger">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-fg">Algo deu errado na tela</h1>
            <p className="mt-2 text-xs text-danger">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-[10px] bg-brand px-4 py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98]"
            >
              Recarregar NexusVoice
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Tela de espera enquanto o app abre já logado e conecta no servidor. */
function ConnectingScreen() {
  const errorMessage = useAppStore((s) => s.errorMessage);
  return (
    <div className="flex min-h-screen items-center justify-center bg-app-glow px-4">
      <div className="max-w-sm text-center">
        <div className="mx-auto inline-flex animate-pulse">
          <Logo size={52} />
        </div>
        <p className="mt-5 text-sm text-fg-muted">
          Conectando em <span className="font-mono text-fg-soft">{getServerUrl()}</span>...
        </p>
        {errorMessage && <p className="mt-2 text-xs text-warn">{errorMessage}</p>}
        <button
          type="button"
          onClick={cancelConnection}
          className="mt-5 cursor-pointer rounded-[10px] border border-line bg-ink-700 px-3.5 py-2 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-600 hover:text-fg"
        >
          Usar outra conta ou servidor
        </button>
      </div>
    </div>
  );
}

function AppContent() {
  useAppIntegration();
  const me = useAppStore((s) => s.me);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const accentColor = useSettings((s) => s.accentColor);
  const chatFont = useSettings((s) => s.chatFont);
  const chatBackground = useSettings((s) => s.chatBackground);
  const chatBackgroundOpacity = useSettings((s) => s.chatBackgroundOpacity);

  useEffect(() => {
    const root = document.documentElement;
    const accent = /^#[\da-f]{6}$/i.test(accentColor) ? accentColor : DEFAULT_SETTINGS.accentColor;
    const fontFamilies = {
      inter: "'Inter Variable', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
      system: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      arial: 'Arial, Helvetica, sans-serif',
      georgia: "Georgia, 'Times New Roman', serif",
    };
    const font = fontFamilies[chatFont] ?? fontFamilies.inter;
    const opacity = Number.isFinite(chatBackgroundOpacity)
      ? Math.max(0, Math.min(50, chatBackgroundOpacity))
      : DEFAULT_SETTINGS.chatBackgroundOpacity;
    const safeBackground =
      typeof chatBackground === 'string' &&
      /^data:image\/webp;base64,[\da-z+/]+=*$/i.test(chatBackground)
        ? chatBackground
        : null;

    root.style.setProperty('--color-nexus-300', `color-mix(in srgb, ${accent} 70%, white)`);
    root.style.setProperty('--color-nexus-400', accent);
    root.style.setProperty('--color-nexus-500', `color-mix(in srgb, ${accent} 82%, black)`);
    root.style.setProperty('--color-nexus-600', `color-mix(in srgb, ${accent} 65%, black)`);
    root.style.setProperty(
      '--shadow-brand',
      `0 6px 20px color-mix(in srgb, ${accent} 32%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.18)`,
    );
    root.style.setProperty('--font-sans', font);
    root.style.setProperty(
      '--chat-background-image',
      safeBackground ? `url("${safeBackground}")` : 'none',
    );
    root.style.setProperty(
      '--chat-background-overlay',
      safeBackground ? String(1 - opacity / 100) : '0',
    );
  }, [accentColor, chatBackground, chatBackgroundOpacity, chatFont]);

  useEffect(() => {
    resumeSession();
  }, []);

  if (me) return <WorkspaceLayout />;
  if (connectionStatus === 'connecting') return <ConnectingScreen />;
  return <AuthScreen />;
}

export function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
