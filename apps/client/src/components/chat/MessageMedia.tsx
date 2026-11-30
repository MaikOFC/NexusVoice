import { useEffect, useState } from 'react';
import type { LinkPreview, MessageAttachment } from '@nexusvoice/shared';
import { Download, ExternalLink as ExternalLinkIcon, FileText, Play, X } from 'lucide-react';
import { mediaUrl } from '../../lib/config';
import { isDesktop, openExternal } from '../../lib/desktop';
import { ExternalLink, youtubeId } from '../../lib/markdown';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink-950/90 p-6 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-label="Imagem ampliada"
    >
      <button
        type="button"
        onClick={onClose}
        title="Fechar"
        aria-label="Fechar"
        className="absolute top-5 right-5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-ink-850/90 text-fg-soft shadow-pop transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
      >
        <X size={18} aria-hidden="true" />
      </button>
      <img
        src={src}
        alt=""
        className="max-h-full max-w-full rounded-xl border border-line-strong object-contain shadow-pop"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void openExternal(src);
        }}
        className="absolute bottom-6 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-ink-850/90 px-3.5 py-1.5 text-xs font-medium text-fg-soft shadow-pop transition duration-150 ease-out hover:bg-ink-750 hover:text-fg"
      >
        <ExternalLinkIcon size={13} aria-hidden="true" />
        Abrir no navegador
      </button>
    </div>
  );
}

function ZoomableImage({ src, onLoad }: { src: string; onLoad?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block cursor-zoom-in">
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={onLoad}
          className="max-h-72 max-w-full rounded-xl border border-line object-contain transition duration-150 ease-out hover:border-line-strong sm:max-w-sm"
        />
      </button>
      {open && <Lightbox src={src} onClose={() => setOpen(false)} />}
    </>
  );
}

function FileCard({ attachment, url }: { attachment: MessageAttachment; url: string }) {
  return (
    <div className="flex max-w-sm items-center gap-3 rounded-xl border border-line bg-ink-750 px-3 py-2.5">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-nexus-500/15 text-nexus-300"
        aria-hidden="true"
      >
        <FileText size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-fg">{attachment.fileName}</div>
        <div className="text-[11px] text-fg-muted tabular-nums">{formatBytes(attachment.size)}</div>
      </div>
      {isDesktop ? (
        <button
          type="button"
          onClick={() => void openExternal(url)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-ink-700 px-2.5 py-1.5 text-[11px] font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
        >
          <Download size={12} aria-hidden="true" />
          Baixar
        </button>
      ) : (
        <a
          href={url}
          download={attachment.fileName}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-ink-700 px-2.5 py-1.5 text-[11px] font-semibold text-fg transition duration-150 ease-out hover:bg-ink-600"
        >
          <Download size={12} aria-hidden="true" />
          Baixar
        </a>
      )}
    </div>
  );
}

export function AttachmentList({
  attachments,
  onMediaLoad,
}: {
  attachments: MessageAttachment[];
  onMediaLoad?: () => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      {attachments.map((attachment) => {
        const url = mediaUrl(attachment.url) ?? '';
        if (attachment.mimeType.startsWith('image/')) {
          return <ZoomableImage key={attachment.id} src={url} onLoad={onMediaLoad} />;
        }
        if (attachment.mimeType.startsWith('video/')) {
          return (
            <video
              key={attachment.id}
              src={url}
              controls
              preload="metadata"
              onLoadedMetadata={onMediaLoad}
              className="max-h-80 max-w-full rounded-xl border border-line bg-ink-950 sm:max-w-md"
            />
          );
        }
        if (attachment.mimeType.startsWith('audio/')) {
          return (
            <div
              key={attachment.id}
              className="max-w-sm rounded-xl border border-line bg-ink-750 p-2.5"
            >
              <div className="mb-1.5 truncate text-xs font-medium text-fg-soft">
                {attachment.fileName}
              </div>
              <audio src={url} controls preload="metadata" className="w-full" />
            </div>
          );
        }
        return <FileCard key={attachment.id} attachment={attachment} url={url} />;
      })}
    </div>
  );
}

const IMAGE_URL = /^https:\/\/[^\s]+\.(?:png|jpe?g|gif|webp)(?:\?[^\s]*)?$/i;
const INTERNAL_HOST =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|26\.|169\.254\.)/;

/** Links diretos para imagem ou GIF (Tenor, Giphy, Imgur...) aparecem como imagem. */
export function inlineImageUrls(content: string): string[] {
  const found = content.match(/https:\/\/[^\s<>"'`]+/gi) ?? [];
  const result: string[] = [];
  for (const raw of found) {
    const url = raw.replace(/[.,;:!?)\]]+$/, '');
    try {
      if (IMAGE_URL.test(url) && !INTERNAL_HOST.test(new URL(url).hostname)) result.push(url);
    } catch {
      // URL quebrada: ignora.
    }
    if (result.length >= 2) break;
  }
  return result;
}

export function InlineImages({ urls, onMediaLoad }: { urls: string[]; onMediaLoad?: () => void }) {
  if (urls.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      {urls.map((url) => (
        <ZoomableImage key={url} src={url} onLoad={onMediaLoad} />
      ))}
    </div>
  );
}

export function LinkPreviewList({
  previews,
  skipUrls,
}: {
  previews: LinkPreview[];
  skipUrls: string[];
}) {
  const visible = previews.filter((p) => !skipUrls.includes(p.url));
  if (visible.length === 0) return null;
  return (
    <div className="mt-2 flex flex-col gap-2">
      {visible.map((preview) => {
        const isVideo = youtubeId(preview.url) !== null;
        const sideThumb = Boolean(preview.imageUrl && !isVideo);
        return (
          <div
            key={preview.url}
            className="max-w-md overflow-hidden rounded-xl border border-line bg-ink-750 p-3 shadow-[inset_3px_0_0_var(--color-nexus-400)]"
          >
            <div className={sideThumb ? 'grid grid-cols-[1fr_88px] items-start gap-3' : ''}>
              <div className="min-w-0">
                {preview.siteName && (
                  <div className="text-[11px] font-medium text-fg-faint">{preview.siteName}</div>
                )}
                <div className="mt-0.5 text-[13px] font-bold [&>a]:text-nexus-300">
                  <ExternalLink href={preview.url}>{preview.title}</ExternalLink>
                </div>
                {preview.description && (
                  <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-fg-muted">
                    {preview.description}
                  </p>
                )}
              </div>
              {sideThumb && preview.imageUrl && (
                <button
                  type="button"
                  onClick={() => void openExternal(preview.url)}
                  className="block cursor-pointer overflow-hidden rounded-lg border border-line"
                >
                  <img
                    src={preview.imageUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-[72px] w-[88px] object-cover"
                  />
                </button>
              )}
            </div>
            {isVideo && preview.imageUrl && (
              <button
                type="button"
                onClick={() => void openExternal(preview.url)}
                className="group/thumb relative mt-2.5 block w-full cursor-pointer overflow-hidden rounded-lg border border-line"
              >
                <img
                  src={preview.imageUrl}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="max-h-56 w-full object-cover transition duration-150 ease-out group-hover/thumb:brightness-90"
                />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-ink-950/75 text-white shadow-pop backdrop-blur-md transition duration-150 ease-out group-hover/thumb:scale-105 group-hover/thumb:bg-brand">
                    <Play size={20} className="translate-x-0.5 fill-current" aria-hidden="true" />
                  </span>
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
