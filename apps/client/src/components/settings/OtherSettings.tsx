import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  cancelKeyCapture,
  captureGlobalKey,
  getAppVersion,
  getAutostart,
  getCurrentGame,
  isDesktop,
  setAutostart,
  showNotification,
} from '../../lib/desktop';
import { checkForUpdates } from '../../services/updates';
import { useAppStore } from '../../store/useAppStore';
import {
  DEFAULT_SETTINGS,
  useSettings,
  type CustomGame,
  type HotkeyBinding,
} from '../../store/useSettings';
import {
  RadioGroup,
  Section,
  Slider,
  Toggle,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from './SettingsControls';

function KeyBinder({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: HotkeyBinding | null;
  onChange: (value: HotkeyBinding | null) => void;
}) {
  const [capturing, setCapturing] = useState(false);

  useEffect(() => () => cancelKeyCapture(), []);

  async function capture(): Promise<void> {
    setCapturing(true);
    const binding = await captureGlobalKey();
    setCapturing(false);
    if (binding) onChange(binding);
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-800 px-3.5 py-2.5">
      <div>
        <div className="text-sm font-medium text-fg">{label}</div>
        <div className="mt-0.5 text-xs text-fg-muted">{description}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => void capture()}
          className={`inline-flex h-8 min-w-28 cursor-pointer items-center justify-center rounded-lg border px-3 font-mono text-xs leading-normal transition duration-150 ease-out ${
            capturing
              ? 'animate-pulse border-nexus-400 bg-nexus-500/15 text-nexus-300'
              : 'border-line-strong bg-ink-900 text-fg hover:border-nexus-400/50'
          }`}
        >
          {capturing ? 'Aperte a tecla...' : (value?.name ?? 'Nenhum')}
        </button>
        {value && !capturing && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line bg-ink-700 text-fg-muted transition duration-150 ease-out hover:bg-danger/15 hover:text-danger"
            title="Tirar atalho"
            aria-label="Tirar atalho"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function KeySettings() {
  const settings = useSettings();
  return (
    <div>
      <Section
        title="Atalhos"
        hint={
          isDesktop
            ? 'No app, os atalhos funcionam mesmo com um jogo em foco. Vale tecla do teclado ou os botões laterais do mouse. Esc cancela a escolha.'
            : 'No navegador, os atalhos só funcionam com a aba do NexusVoice em foco. No app de desktop eles funcionam em qualquer programa.'
        }
      >
        <KeyBinder
          label="Apertar para falar"
          description={
            settings.voiceMode === 'ptt'
              ? 'Segure para transmitir.'
              : 'Só vale com o modo push-to-talk ligado (aba Voz e áudio).'
          }
          value={settings.pttKey}
          onChange={(v) => settings.update({ pttKey: v })}
        />
        <KeyBinder
          label="Mutar ou desmutar"
          description="Liga e desliga o microfone."
          value={settings.muteKey}
          onChange={(v) => settings.update({ muteKey: v })}
        />
        <KeyBinder
          label="Ensurdecer"
          description="Para de ouvir e de falar."
          value={settings.deafenKey}
          onChange={(v) => settings.update({ deafenKey: v })}
        />
      </Section>
    </div>
  );
}

export function GeneralSettings() {
  const settings = useSettings();
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [savingBackground, setSavingBackground] = useState(false);

  async function saveChatBackground(file: File | undefined): Promise<void> {
    if (!file) return;
    setBackgroundError(null);
    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
      setBackgroundError('Use uma imagem PNG, JPG, GIF ou WEBP.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setBackgroundError('A imagem deve ter no máximo 12 MB.');
      return;
    }

    setSavingBackground(true);
    try {
      const bitmap = await createImageBitmap(file);
      let blob: Blob;
      try {
        const scale = Math.min(1, 1920 / bitmap.width, 1080 / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Não foi possível processar a imagem.');
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (result) =>
              result
                ? resolve(result)
                : reject(new Error('Não foi possível converter a imagem para WEBP.')),
            'image/webp',
            0.82,
          );
        });
      } finally {
        bitmap.close();
      }

      if (blob.size > 2 * 1024 * 1024) {
        throw new Error('A imagem otimizada ainda está muito grande. Escolha outra imagem.');
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível ler a imagem processada.'));
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Formato inválido para a imagem processada.'));
        };
        reader.readAsDataURL(blob);
      });
      settings.update({ chatBackground: dataUrl });
    } catch (error) {
      setBackgroundError(
        error instanceof Error ? error.message : 'Não foi possível carregar a imagem.',
      );
    } finally {
      setSavingBackground(false);
    }
  }

  return (
    <div>
      <Section title="Notificações" hint="Aparecem quando o NexusVoice não está em foco.">
        <RadioGroup
          value={settings.notifications}
          onChange={(v) => settings.update({ notifications: v })}
          options={[
            { value: 'mentions', label: 'Só quando me marcarem com @' },
            { value: 'all', label: 'Todas as mensagens' },
            { value: 'off', label: 'Nenhuma' },
          ]}
        />
        <button
          type="button"
          onClick={() => void showNotification('NexusVoice', 'As notificações estão funcionando!')}
          className={secondaryButtonClass}
        >
          Mandar notificação de teste
        </button>
      </Section>

      <Section title="Aparência">
        <RadioGroup
          value={settings.animateAvatars}
          onChange={(v) => settings.update({ animateAvatars: v })}
          options={[
            {
              value: 'hover',
              label: 'Animar avatares ao passar o mouse',
              description: 'Economiza processamento quando tem muita gente com GIF.',
            },
            { value: 'always', label: 'Sempre animar avatares' },
          ]}
        />
        <div className="space-y-3 rounded-xl border border-line bg-ink-800 p-3.5">
          <label className="flex items-center justify-between gap-3 text-sm font-medium text-fg">
            <span>Cor de destaque</span>
            <input
              type="color"
              value={settings.accentColor}
              onChange={(event) => settings.update({ accentColor: event.target.value })}
              aria-label="Cor de destaque"
              className="h-9 w-14 cursor-pointer rounded-lg border border-line bg-ink-900 p-1"
            />
          </label>

          <label className="block text-sm font-medium text-fg">
            Fonte do aplicativo
            <select
              value={settings.chatFont}
              onChange={(event) => {
                const font = event.target.value;
                settings.update({
                  chatFont:
                    font === 'system' || font === 'arial' || font === 'georgia' ? font : 'inter',
                });
              }}
              className={`${inputClass} mt-1.5`}
            >
              <option value="inter">Inter (padrão)</option>
              <option value="system">Fonte do sistema</option>
              <option value="arial">Arial</option>
              <option value="georgia">Georgia</option>
            </select>
          </label>
        </div>

        <div className="space-y-3 rounded-xl border border-line bg-ink-800 p-3.5">
          <div>
            <div className="text-sm font-medium text-fg">Imagem de fundo das conversas</div>
            <p className="mt-0.5 text-xs text-fg-muted">
              A imagem fica salva neste dispositivo e é escurecida para facilitar a leitura.
            </p>
          </div>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="Escolher imagem de fundo para as conversas"
            disabled={savingBackground}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              void saveChatBackground(file);
            }}
            className={`${inputClass} file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-ink-700 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-fg`}
          />
          {settings.chatBackground && (
            <div className="relative h-24 overflow-hidden rounded-lg border border-line">
              <img
                src={settings.chatBackground}
                alt="Prévia do fundo das conversas"
                className="h-full w-full object-cover"
              />
              <span
                className="absolute inset-0 bg-ink-950"
                style={{ opacity: 1 - settings.chatBackgroundOpacity / 100 }}
              />
            </div>
          )}
          {savingBackground && <p className="text-xs text-fg-muted">Processando imagem...</p>}
          {settings.chatBackground && (
            <button
              type="button"
              onClick={() => settings.update({ chatBackground: null })}
              className={secondaryButtonClass}
            >
              Remover imagem
            </button>
          )}
          {settings.chatBackground && (
            <Slider
              label="Opacidade da imagem"
              value={settings.chatBackgroundOpacity}
              min={0}
              max={50}
              suffix="%"
              onChange={(value) => settings.update({ chatBackgroundOpacity: value })}
            />
          )}
          {backgroundError && (
            <p role="alert" className="text-xs text-danger">
              {backgroundError}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            settings.update({
              accentColor: DEFAULT_SETTINGS.accentColor,
              chatFont: DEFAULT_SETTINGS.chatFont,
              chatBackground: DEFAULT_SETTINGS.chatBackground,
              chatBackgroundOpacity: DEFAULT_SETTINGS.chatBackgroundOpacity,
            })
          }
          className={secondaryButtonClass}
        >
          Restaurar aparência padrão
        </button>
      </Section>
    </div>
  );
}

function CustomGamesEditor() {
  const games = useSettings((s) => s.customGames);
  const update = useSettings((s) => s.update);
  const [exe, setExe] = useState('');
  const [name, setName] = useState('');

  function add(): void {
    const cleanExe = exe.trim().toLowerCase();
    const cleanName = name.trim();
    if (!cleanExe || !cleanName) return;
    const next: CustomGame[] = [
      ...games.filter((g) => g.exe !== cleanExe),
      { exe: cleanExe.endsWith('.exe') ? cleanExe : `${cleanExe}.exe`, name: cleanName },
    ];
    update({ customGames: next.slice(0, 50) });
    setExe('');
    setName('');
  }

  return (
    <div className="rounded-xl border border-line bg-ink-800 p-3.5">
      <div className="mb-2 text-sm font-medium text-fg">Jogos que eu adicionei</div>
      {games.length === 0 && <p className="mb-2 text-xs text-fg-faint">Nenhum ainda.</p>}
      <ul className="mb-2.5 space-y-1">
        {games.map((game) => (
          <li key={game.exe} className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-fg-soft">
              {game.name} <span className="font-mono text-fg-faint">({game.exe})</span>
            </span>
            <button
              type="button"
              onClick={() => update({ customGames: games.filter((g) => g.exe !== game.exe) })}
              className="cursor-pointer text-fg-muted transition duration-150 ease-out hover:text-danger"
            >
              Remover
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <input
          value={exe}
          onChange={(e) => setExe(e.target.value)}
          placeholder="Executável (ex: jogo.exe)"
          className={`${inputClass} flex-1 font-mono`}
        />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome que aparece"
          className={`${inputClass} flex-1`}
        />
        <button type="button" onClick={add} className={buttonClass}>
          Adicionar
        </button>
      </div>
      <p className="mt-2 text-[11px] text-fg-faint">
        O nome do executável aparece no Gerenciador de Tarefas, aba Detalhes.
      </p>
    </div>
  );
}

export function AppSettings() {
  const settings = useSettings();
  const gameActivity = useAppStore((s) => s.gameActivity);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const [autostart, setAutostartState] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<string | null>(null);
  const [detected, setDetected] = useState<string | null>(null);

  useEffect(() => {
    void getAutostart().then(setAutostartState);
    void getAppVersion().then(setVersion);
    void getCurrentGame().then(setDetected);
  }, []);

  if (!isDesktop) {
    return (
      <p className="text-sm text-fg-muted">
        Estas opções só existem no app de desktop do NexusVoice (ícone na bandeja, iniciar com o
        Windows, detecção de jogos e atualizações).
      </p>
    );
  }

  async function handleCheck(): Promise<void> {
    setChecking(true);
    setCheckResult(null);
    const versionFound = await checkForUpdates({ manual: true });
    const status = useAppStore.getState().updateStatus;
    setCheckResult(
      status?.phase === 'error'
        ? status.message
        : status?.phase === 'waiting'
          ? `A versão ${status.version} será instalada quando você sair da chamada.`
          : versionFound
            ? `Atualização ${versionFound} instalada.`
            : 'Você já está na versão mais nova.',
    );
    setChecking(false);
  }

  return (
    <div>
      <Section title="Janela">
        <Toggle
          label="Fechar para a bandeja"
          description="O X esconde o app perto do relógio e a chamada continua. Para sair de vez, use o ícone da bandeja."
          checked={settings.closeToTray}
          onChange={(v) => settings.update({ closeToTray: v })}
        />
        <Toggle
          label="Iniciar com o Windows"
          description="Abre escondido na bandeja quando o computador liga."
          checked={autostart}
          onChange={(v) => {
            setAutostartState(v);
            void setAutostart(v);
          }}
        />
      </Section>

      <Section
        title="Jogos"
        hint="Mostra para os outros o jogo que você está jogando. Só o nome do jogo sai do seu PC."
      >
        <Toggle
          label="Mostrar o jogo que estou jogando"
          checked={settings.gameDetection}
          onChange={(v) => settings.update({ gameDetection: v })}
        />
        {settings.gameDetection && (
          <p className="text-xs text-fg-muted">
            Agora:{' '}
            <span className="text-fg-soft">
              {gameActivity ?? detected ?? 'nenhum jogo detectado'}
            </span>
          </p>
        )}
        <CustomGamesEditor />
      </Section>

      <Section title="Atualizações">
        <Toggle
          label="Instalar atualizações automaticamente"
          description="O app verifica ao abrir e periodicamente. Ao encontrar uma versão, baixa e instala; no Windows, ele será reiniciado. Durante uma chamada, a instalação espera você sair."
          checked={settings.checkUpdates}
          onChange={(v) => settings.update({ checkUpdates: v })}
        />
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-fg-muted">
          <span className="tabular-nums">Versão instalada: {version ?? '?'}</span>
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className={secondaryButtonClass}
          >
            {checking ? 'Verificando...' : 'Verificar e instalar'}
          </button>
          {checkResult && <span className="text-fg-soft">{checkResult}</span>}
          {updateStatus?.phase === 'waiting' && !checkResult && (
            <span className="text-fg-soft">
              A versão {updateStatus.version} será instalada quando você sair da chamada.
            </span>
          )}
          {updateStatus?.phase === 'downloading' && (
            <span className="text-fg-soft">Baixando a versão {updateStatus.version}...</span>
          )}
          {updateStatus?.phase === 'installing' && (
            <span className="text-fg-soft">Instalando a versão {updateStatus.version}...</span>
          )}
          {updateStatus?.phase === 'error' && (
            <span className="text-danger">{updateStatus.message}</span>
          )}
        </div>
      </Section>
    </div>
  );
}
