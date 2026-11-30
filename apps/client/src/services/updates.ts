import { relaunch } from '@tauri-apps/plugin-process';
import { check } from '@tauri-apps/plugin-updater';
import { isDesktop } from '../lib/desktop';
import { useAppStore } from '../store/useAppStore';

let activeUpdateCheck: Promise<string | null> | null = null;

export function checkForUpdates(): Promise<string | null> {
  if (!isDesktop) return Promise.resolve(null);
  if (activeUpdateCheck) return activeUpdateCheck;

  activeUpdateCheck = downloadAndInstallUpdate().finally(() => {
    activeUpdateCheck = null;
  });
  return activeUpdateCheck;
}

async function downloadAndInstallUpdate(): Promise<string | null> {
  try {
    const update = await check();
    if (!update) {
      useAppStore.getState().setUpdateStatus(null);
      return null;
    }

    useAppStore.getState().setUpdateStatus({ phase: 'downloading', version: update.version });
    await update.downloadAndInstall();
    useAppStore.getState().setUpdateStatus({ phase: 'installing', version: update.version });
    await relaunch();
    return update.version;
  } catch (error) {
    console.error('Falha ao verificar ou instalar a atualização do NexusVoice:', error);
    useAppStore.getState().setUpdateStatus({
      phase: 'error',
      message: 'A atualização automática falhou. Verifique sua conexão e tente novamente.',
    });
    return null;
  }
}
