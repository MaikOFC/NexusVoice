import { useEffect, useState } from 'react';
import { mediaUrl } from '../lib/config';
import { useSettings } from '../store/useSettings';

function hashHue(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || '?';
}

/** GIF e WEBP podem ser animados; os outros formatos sempre ficam parados. */
function mayBeAnimated(url: string): boolean {
  return /\.(gif|webp)(?:[?#].*)?$/i.test(url);
}

async function decodeFirstFrame(src: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(src, { signal });
  if (!response.ok) throw new Error(`Falha ao carregar imagem: ${response.status}`);

  const blob = await response.blob();
  const type = blob.type || (/\.(gif)(?:[?#].*)?$/i.test(src) ? 'image/gif' : 'image/webp');
  let frame: VideoFrame | ImageBitmap;

  if (typeof ImageDecoder !== 'undefined' && (await ImageDecoder.isTypeSupported(type))) {
    const decoder = new ImageDecoder({
      data: await blob.arrayBuffer(),
      type,
      preferAnimation: true,
    });
    try {
      await decoder.completed;
      frame = (await decoder.decode({ frameIndex: 0 })).image;
    } finally {
      decoder.close();
    }
  } else {
    frame = await createImageBitmap(blob);
  }

  try {
    const canvas = document.createElement('canvas');
    const width = 'displayWidth' in frame ? frame.displayWidth : frame.width;
    const height = 'displayHeight' in frame ? frame.displayHeight : frame.height;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D indisponível');
    context.drawImage(frame, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    frame.close();
  }
}

/**
 * Mostra o primeiro quadro parado e só usa o arquivo animado quando solicitado.
 */
function StillOrAnimatedImage({
  src,
  animate,
  className,
  alt,
}: {
  src: string;
  animate: boolean;
  className: string;
  alt: string;
}) {
  const animated = mayBeAnimated(src);
  const [staticFrame, setStaticFrame] = useState<{ src: string; dataUrl: string } | null>(null);
  const frameReady = staticFrame?.src === src;

  useEffect(() => {
    if (!animated) return;
    const controller = new AbortController();
    void decodeFirstFrame(src, controller.signal)
      .then((dataUrl) => {
        if (!controller.signal.aborted) setStaticFrame({ src, dataUrl });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.warn('Não foi possível extrair o primeiro quadro da imagem animada.', error);
        setStaticFrame(null);
      });
    return () => {
      controller.abort();
    };
  }, [src, animated]);

  if (!animated || animate) {
    return <img src={src} alt={alt} className={className} draggable={false} />;
  }
  return (
    <img
      src={frameReady ? staticFrame.dataUrl : src}
      alt={alt}
      className={className}
      draggable={false}
    />
  );
}

interface AvatarProps {
  url: string | null | undefined;
  name: string;
  size?: number;
  /** Força animar (por exemplo, ao passar o mouse sobre a mensagem inteira). */
  animate?: boolean;
  speaking?: boolean;
  status?: 'online' | 'offline' | null;
  className?: string;
}

export function Avatar({
  url,
  name,
  size = 32,
  animate = false,
  speaking = false,
  status = null,
  className = '',
}: AvatarProps) {
  const [hovered, setHovered] = useState(false);
  const alwaysAnimate = useSettings((s) => s.animateAvatars === 'always');
  const fullUrl = mediaUrl(url);
  const shouldAnimate = alwaysAnimate || animate || hovered;
  const dot = Math.max(8, Math.round(size * 0.3));
  const hue = hashHue(name);

  return (
    <span
      className={`relative inline-flex shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {fullUrl ? (
        <StillOrAnimatedImage
          src={fullUrl}
          animate={shouldAnimate}
          alt={name}
          className={`h-full w-full rounded-full object-cover ${speaking ? 'speaking-glow' : ''}`}
        />
      ) : (
        <span
          className={`flex h-full w-full items-center justify-center rounded-full font-bold text-white ${
            speaking ? 'speaking-glow' : ''
          }`}
          style={{
            backgroundImage: `linear-gradient(135deg, hsl(${hue} 58% 48%), hsl(${(hue + 28) % 360} 52% 38%))`,
            fontSize: Math.max(10, Math.round(size * 0.38)),
          }}
        >
          {getInitials(name)}
        </span>
      )}
      {status && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 rounded-full border-2 border-ink-850 ${
            status === 'online' ? 'bg-live' : 'bg-fg-faint'
          }`}
          style={{ width: dot, height: dot }}
        />
      )}
    </span>
  );
}

/** Proporção do banner (5:2). 960 x 384 aparece inteiro, sem corte. */
const BANNER_ASPECT_RATIO = '5 / 2';

export function ProfileBanner({
  url,
  name,
  height,
  animate = true,
}: {
  url: string | null | undefined;
  name: string;
  height?: number;
  animate?: boolean;
}) {
  const fullUrl = mediaUrl(url);
  // Sem altura fixa, o banner usa a mesma proporção em todo lugar (cartão de
  // perfil e prévia em "Minha conta"): quem escolhe vê o mesmo corte que os outros.
  const size = height ? { height } : { aspectRatio: BANNER_ASPECT_RATIO };
  if (!fullUrl) {
    return (
      <div
        className="w-full"
        style={{
          ...size,
          background: `linear-gradient(135deg, hsl(${hashHue(name)} 55% 36%), var(--color-ink-900))`,
        }}
      />
    );
  }
  return (
    <div className="w-full overflow-hidden bg-ink-900" style={size}>
      <StillOrAnimatedImage
        src={fullUrl}
        animate={animate}
        alt=""
        className="h-full w-full object-cover"
      />
    </div>
  );
}
