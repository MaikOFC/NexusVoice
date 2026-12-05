import { useEffect, useState, type ComponentType } from 'react';
import { AudioLines, Bell, Keyboard, Monitor, User, X } from 'lucide-react';
import { isCapturingKey, isDesktop } from '../../lib/desktop';
import { useAppStore } from '../../store/useAppStore';
import { AccountSettings } from './AccountSettings';
import { AppSettings, GeneralSettings, KeySettings } from './OtherSettings';
import { VoiceSettings } from './VoiceSettings';

type Tab = 'account' | 'voice' | 'keys' | 'general' | 'app';

const TABS: Array<{
  id: Tab;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  desktopOnly?: boolean;
}> = [
  { id: 'account', label: 'Minha conta', icon: User },
  { id: 'voice', label: 'Voz e áudio', icon: AudioLines },
  { id: 'keys', label: 'Atalhos', icon: Keyboard },
  { id: 'general', label: 'Notificações e aparência', icon: Bell },
  { id: 'app', label: 'Programa', icon: Monitor, desktopOnly: true },
];

export function SettingsModal() {
  const open = useAppStore((s) => s.settingsOpen);
  const setOpen = useAppStore((s) => s.setSettingsOpen);
  const [tab, setTab] = useState<Tab>('account');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !isCapturingKey()) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink-900 text-fg md:flex-row">
      <nav
        aria-label="Configurações"
        className="flex w-full shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-ink-850 p-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] md:w-60 md:flex-col md:items-stretch md:gap-1 md:border-r md:border-b-0 md:p-3 md:pt-10"
      >
        <div className="mb-2 hidden px-2.5 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase md:block">
          Configurações
        </div>
        {TABS.filter((t) => !t.desktopOnly || isDesktop).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-label={t.label}
              title={t.label}
              className={`relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm font-medium transition duration-150 ease-out md:justify-start ${
                active
                  ? 'shrink-0 bg-ink-700 text-fg'
                  : 'shrink-0 text-fg-muted hover:bg-ink-750 hover:text-fg-soft'
              }`}
            >
              {active && (
                <span className="pointer-events-none absolute top-2 bottom-2 left-0 hidden w-[3px] rounded-r-full bg-brand md:block md:-left-3" />
              )}
              <Icon
                size={16}
                className={`shrink-0 ${active ? 'text-nexus-300' : 'text-fg-faint'}`}
              />
              <span className="hidden truncate md:block">{t.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[680px] px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+3rem)] sm:px-8 md:pt-10 md:pb-16">
          <div className="sticky top-0 z-10 mb-4 flex items-center justify-between gap-4 bg-ink-900/95 py-2 backdrop-blur md:mb-6">
            <h2 className="text-xl font-bold tracking-[-0.01em] text-fg">
              {TABS.find((t) => t.id === tab)?.label}
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-ink-850 px-3 py-1.5 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
              title="Fechar (Esc)"
              aria-label="Fechar (Esc)"
            >
              <X size={14} aria-hidden="true" />
              <span className="hidden text-fg-faint sm:inline">Esc</span>
            </button>
          </div>
          {tab === 'account' && <AccountSettings />}
          {tab === 'voice' && <VoiceSettings />}
          {tab === 'keys' && <KeySettings />}
          {tab === 'general' && <GeneralSettings />}
          {tab === 'app' && <AppSettings />}
        </div>
      </div>
    </div>
  );
}
