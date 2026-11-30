import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LIMITS, type ServerDetails } from '@nexusvoice/shared';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/config';
import { renameServer } from '../services/socket';
import { useAppStore } from '../store/useAppStore';

interface ServerSettingsModalProps {
  server: ServerDetails;
  onClose: () => void;
}

export function ServerSettingsModal({ server, onClose }: ServerSettingsModalProps) {
  const [name, setName] = useState(server.name);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const iconInput = useRef<HTMLInputElement | null>(null);
  const coverInput = useRef<HTMLInputElement | null>(null);
  const upsertServer = useAppStore((state) => state.upsertServer);

  useEffect(() => {
    setName(server.name);
  }, [server.id, server.name]);

  useEffect(() => {
    if (!iconFile) {
      setIconPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(iconFile);
    setIconPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [iconFile]);

  useEffect(() => {
    if (!coverFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  async function saveSettings(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setStatus(null);
    const nextName = name.trim();
    if (nextName.length < LIMITS.serverNameMin || nextName.length > LIMITS.serverNameMax) {
      setStatus({
        ok: false,
        text: `O nome deve ter entre ${LIMITS.serverNameMin} e ${LIMITS.serverNameMax} caracteres.`,
      });
      return;
    }
    if (iconFile && iconFile.size > LIMITS.serverIconMaxBytes) {
      setStatus({ ok: false, text: 'O ícone do servidor não pode passar de 8 MB.' });
      return;
    }
    if (coverFile && coverFile.size > LIMITS.serverCoverMaxBytes) {
      setStatus({ ok: false, text: 'A imagem da capa não pode passar de 10 MB.' });
      return;
    }

    setBusy(true);
    let nameChanged = false;
    let savedChanges = false;
    if (nextName !== server.name) {
      const result = await renameServer(server.id, nextName);
      if (!result.ok || !result.data) {
        setBusy(false);
        setStatus({ ok: false, text: result.error ?? 'Não foi possível alterar o nome.' });
        return;
      }
      nameChanged = true;
      savedChanges = true;
    }

    if (coverFile) {
      const result = await api.uploadServerCover(server.id, coverFile);
      if (!result.ok || !result.data) {
        setBusy(false);
        setStatus({
          ok: false,
          text: nameChanged
            ? `O nome foi salvo, mas a capa não: ${result.error ?? 'erro ao enviar a imagem.'}`
            : (result.error ?? 'Não foi possível enviar a capa.'),
        });
        return;
      }
      upsertServer(result.data);
      setCoverFile(null);
      savedChanges = true;
    }

    if (iconFile) {
      const result = await api.uploadServerIcon(server.id, iconFile);
      if (!result.ok || !result.data) {
        setBusy(false);
        setStatus({
          ok: false,
          text: savedChanges
            ? `As alterações anteriores foram salvas, mas o ícone não: ${result.error ?? 'erro ao enviar a imagem.'}`
            : (result.error ?? 'Não foi possível enviar o ícone.'),
        });
        return;
      }
      upsertServer(result.data);
      setIconFile(null);
    }

    setBusy(false);
    setStatus({ ok: true, text: 'Servidor atualizado.' });
  }

  async function removeCover(): Promise<void> {
    setBusy(true);
    setStatus(null);
    const result = await api.removeServerCover(server.id);
    setBusy(false);
    if (!result.ok || !result.data) {
      setStatus({ ok: false, text: result.error ?? 'Não foi possível remover a capa.' });
      return;
    }
    upsertServer(result.data);
    setCoverFile(null);
    setStatus({ ok: true, text: 'Capa removida.' });
  }

  async function removeIcon(): Promise<void> {
    setBusy(true);
    setStatus(null);
    const result = await api.removeServerIcon(server.id);
    setBusy(false);
    if (!result.ok || !result.data) {
      setStatus({ ok: false, text: result.error ?? 'Não foi possível remover o ícone.' });
      return;
    }
    upsertServer(result.data);
    setIconFile(null);
    setStatus({ ok: true, text: 'Ícone removido.' });
  }

  const currentIcon = iconPreviewUrl ?? mediaUrl(server.iconUrl);
  const currentCover = previewUrl ?? mediaUrl(server.coverUrl);
  const hasChanges = name.trim() !== server.name || iconFile !== null || coverFile !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/75 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="server-settings-title"
        className="w-full max-w-lg rounded-2xl border border-line-strong bg-ink-850 p-5 shadow-pop sm:p-6"
      >
        <h2 id="server-settings-title" className="text-lg font-bold text-fg">
          Editar servidor
        </h2>
        <p className="mt-1 text-xs text-fg-muted">
          Atualize o nome, o ícone e a imagem de capa do servidor.
        </p>

        <form onSubmit={(event) => void saveSettings(event)} className="mt-5 space-y-4">
          <label className="block text-xs font-medium text-fg-muted">
            Nome do servidor
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={LIMITS.serverNameMin}
              maxLength={LIMITS.serverNameMax}
              required
              className="mt-1.5 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
            />
          </label>

          <div>
            <span className="block text-xs font-medium text-fg-muted">Ícone do servidor</span>
            <div className="mt-1.5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-line bg-ink-900 text-lg font-bold text-nexus-300">
              {currentIcon ? (
                <img
                  src={currentIcon}
                  alt="Prévia do ícone do servidor"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{name.trim().slice(0, 2).toUpperCase() || '?'}</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => iconInput.current?.click()}
                className="cursor-pointer rounded-lg border border-line bg-ink-700 px-3 py-2 text-xs font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Escolher ícone
              </button>
              {server.iconUrl && !iconFile && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeIcon()}
                  className="cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold text-danger transition duration-150 ease-out hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Remover ícone
                </button>
              )}
              {iconFile && (
                <span className="max-w-full truncate text-xs text-fg-muted">{iconFile.name}</span>
              )}
              <input
                ref={iconInput}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={(event) => {
                  setIconFile(event.target.files?.[0] ?? null);
                  event.target.value = '';
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-fg-faint">
              PNG, JPG, GIF ou WEBP; máximo de 8 MB.
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-fg-muted">Foto de capa</span>
            <div className="mt-1.5 flex aspect-[3/1] items-center justify-center overflow-hidden rounded-xl border border-line bg-ink-900">
              {currentCover ? (
                <img
                  src={currentCover}
                  alt="Prévia da capa do servidor"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs text-fg-faint">Nenhuma capa selecionada</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => coverInput.current?.click()}
                className="cursor-pointer rounded-lg border border-line bg-ink-700 px-3 py-2 text-xs font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Escolher imagem
              </button>
              {server.coverUrl && !coverFile && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeCover()}
                  className="cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold text-danger transition duration-150 ease-out hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Remover capa
                </button>
              )}
              {coverFile && (
                <span className="max-w-full truncate text-xs text-fg-muted">{coverFile.name}</span>
              )}
              <input
                ref={coverInput}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={(event) => {
                  setCoverFile(event.target.files?.[0] ?? null);
                  event.target.value = '';
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-fg-faint">
              PNG, JPG, GIF ou WEBP; máximo de 10 MB.
            </p>
          </div>

          {status && (
            <p
              role={status.ok ? 'status' : 'alert'}
              className={`rounded-lg px-3 py-2 text-xs ${
                status.ok ? 'bg-live/10 text-live' : 'bg-danger/10 text-danger'
              }`}
            >
              {status.text}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-line bg-ink-700 px-3.5 py-2 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-600"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={busy || !hasChanges}
              className="cursor-pointer rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
