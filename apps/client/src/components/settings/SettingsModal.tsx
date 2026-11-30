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
    <div className="fixed inset-0 z-50 flex bg-ink-900 text-fg">
      <nav
        aria-label="Configurações"
        className="flex w-60 shrink-0 flex-col gap-1 border-r border-line bg-ink-850 p-3 pt-10"
      >
        <div className="mb-2 px-2.5 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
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
              className={`relative flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm font-medium transition duration-150 ease-out ${
                active ? 'bg-ink-700 text-fg' : 'text-fg-muted hover:bg-ink-750 hover:text-fg-soft'
              }`}
            >
              {active && (
                <span className="pointer-events-none absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-brand" />
              )}
              <Icon
                size={16}
                className={`shrink-0 ${active ? 'text-nexus-300' : 'text-fg-faint'}`}
              />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[680px] px-6 pt-10 pb-16 sm:px-8">
          <div className="mb-6 flex items-center justify-between gap-4">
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
              <span className="text-fg-faint">Esc</span>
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
