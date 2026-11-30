import { relaunch } from '@tauri-apps/plugin-process';
import { check } from '@tauri-apps/plugin-updater';
import { isDesktop } from '../lib/desktop';
import { useAppStore } from '../store/useAppStore';

let activeUpdateCheck: Promise<string | null> | null = null;
let waitingForCallEnd = false;

/**
 * Procura uma versão assinada nova e instala. O instalador fecha e reabre o app,
 * então, se a pessoa estiver numa chamada, a instalação espera ela sair.
 * Na verificação automática, uma falha (sem internet, GitHub fora do ar) não
 * mostra aviso; o app tenta de novo na próxima vez.
 */
export function checkForUpdates(options: { manual?: boolean } = {}): Promise<string | null> {
  if (!isDesktop) return Promise.resolve(null);
  if (activeUpdateCheck) return activeUpdateCheck;

  activeUpdateCheck = downloadAndInstallUpdate(options.manual ?? false).finally(() => {
    activeUpdateCheck = null;
  });
  return activeUpdateCheck;
}

function isInCall(): boolean {
  return useAppStore.getState().voiceStatus !== 'idle';
}

/** Quando a chamada acabar, verifica de novo e instala. */
function installAfterCall(): void {
  if (waitingForCallEnd) return;
  waitingForCallEnd = true;
  const unsubscribe = useAppStore.subscribe((state) => {
    if (state.voiceStatus !== 'idle') return;
    unsubscribe();
    waitingForCallEnd = false;
    void checkForUpdates();
  });
}

async function downloadAndInstallUpdate(manual: boolean): Promise<string | null> {
  try {
    const update = await check();
    if (!update) {
      useAppStore.getState().setUpdateStatus(null);
      return null;
    }

    if (isInCall()) {
      useAppStore.getState().setUpdateStatus({ phase: 'waiting', version: update.version });
      installAfterCall();
      return null;
    }

    useAppStore.getState().setUpdateStatus({ phase: 'downloading', version: update.version });
    await update.downloadAndInstall();
    useAppStore.getState().setUpdateStatus({ phase: 'installing', version: update.version });
    await relaunch();
    return update.version;
  } catch (error) {
    console.error('Falha ao verificar ou instalar a atualização do NexusVoice:', error);
    useAppStore.getState().setUpdateStatus(
      manual
        ? {
            phase: 'error',
            message: 'A atualização falhou. Verifique sua conexão e tente novamente.',
          }
        : null,
    );
    return null;
  }
}
