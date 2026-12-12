import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { VoicePresenceUser } from '@nexusvoice/shared';
import {
  HandHelping,
  HeadphoneOff,
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Volume2,
} from 'lucide-react';
import {
  attachCameraTrack,
  attachScreenTrack,
  setParticipantVolume,
  setScreenSubscriptions,
  setScreenAudioVolume,
} from '../services/voice';
import { useAppStore, type VoiceParticipantInfo } from '../store/useAppStore';
import { Avatar } from './Avatar';

const EMPTY_PRESENCE: VoicePresenceUser[] = [];

function VolumeSlider({
  label,
  value,
  onChange,
  title,
  icon,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  title: string;
  icon: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-fg-muted" title={title}>
      <span className="flex shrink-0 items-center text-fg-muted" aria-hidden="true">
        {icon}
      </span>
      <span className="whitespace-nowrap">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-label={title}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-[120px] cursor-pointer accent-nexus-400"
      />
      <span className="w-9 text-right text-[11px] font-medium text-fg-soft tabular-nums">
        {value}%
      </span>
    </label>
  );
}

function screenTitle(sharer: VoiceParticipantInfo): string {
  return sharer.isLocal ? 'Sua tela' : `Tela de ${sharer.nickname}`;
}

interface ScreenStageProps {
  sharer: VoiceParticipantInfo;
  voiceVolume: number;
  screenVolume: number;
  /** Abas para trocar de tela (só no modo uma por vez). Ficam no cabeçalho, inclusive em tela cheia. */
  tabs?: ReactNode;
  /** Botões extras no cabeçalho, como "Ver todas". */
  actions?: ReactNode;
  onStopWatching?: () => void;
  /** No modo todas lado a lado, o vídeo fica mais baixo. */
  compact?: boolean;
}

function ScreenStage({
  sharer,
  voiceVolume,
  screenVolume,
  tabs,
  actions,
  onStopWatching,
  compact,
}: ScreenStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  useEffect(() => {
    const el = screenVideoRef.current;
    if (!el) return;
    return attachScreenTrack(sharer.userId, el);
  }, [sharer.userId, sharer.isScreenSharing]);

  useEffect(() => {
    const updateFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);

  const scheduleControlsHide = useCallback(() => {
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    if (document.fullscreenElement !== stageRef.current) return;
    controlsTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
      controlsTimerRef.current = null;
    }, 3200);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleControlsHide();
  }, [scheduleControlsHide]);

  useEffect(() => {
    if (!isFullscreen) {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
      setControlsVisible(true);
      return;
    }

    setControlsVisible(true);
    scheduleControlsHide();
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    };
  }, [isFullscreen, scheduleControlsHide]);

  async function toggleFullscreen() {
    const stage = stageRef.current;
    if (!stage) return;

    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else {
        await stage.requestFullscreen();
      }
      setFullscreenError(null);
    } catch {
      setFullscreenError('Não foi possível alternar para tela cheia.');
    }
  }

  const videoHeight = compact ? 'max-h-[40vh]' : 'max-h-[56vh]';

  return (
    <div
      ref={stageRef}
      data-screen-stage={sharer.userId}
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      className={
        isFullscreen
          ? 'relative flex h-screen w-screen flex-col overflow-hidden bg-ink-950'
          : 'overflow-hidden rounded-2xl border border-line-strong bg-ink-900 shadow-[0_0_0_1px_rgb(143_125_255/0.12),0_14px_40px_rgb(0_0_0/0.45)]'
      }
    >
      <div
        className={
          isFullscreen
            ? `absolute inset-x-0 bottom-0 z-10 space-y-2 border-t border-white/10 bg-ink-950/55 px-4 py-3 text-xs shadow-[0_-8px_32px_rgb(0_0_0/0.28)] backdrop-blur-md transition-all duration-300 ${
                controlsVisible
                  ? 'translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-2 opacity-0'
              }`
            : 'space-y-2 border-b border-line bg-ink-850 px-3 py-2.5 text-xs'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tabs ?? (
            <div className="flex items-center gap-2">
              <span className="h-[7px] w-[7px] rounded-full bg-live shadow-[0_0_0_3px_rgb(61_220_151/0.18)]" />
              <span className="font-bold text-fg">{screenTitle(sharer)}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            {fullscreenError && <span className="text-danger">{fullscreenError}</span>}
            {!sharer.isLocal && onStopWatching && (
              <button
                type="button"
                onClick={onStopWatching}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[9px] border border-line bg-ink-750 px-2.5 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:border-line-strong hover:bg-ink-700 hover:text-fg"
              >
                <MonitorUp size={14} aria-hidden="true" />
                <span>Sair da transmissão</span>
              </button>
            )}
            {actions}
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-pressed={isFullscreen}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[9px] border border-line bg-ink-750 px-2.5 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:border-line-strong hover:bg-ink-700 hover:text-fg"
            >
              {isFullscreen ? (
                <Minimize2 size={14} aria-hidden="true" />
              ) : (
                <Maximize2 size={14} aria-hidden="true" />
              )}
              <span>{isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}</span>
            </button>
          </div>
        </div>

        {!sharer.isLocal && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {sharer.hasScreenAudio ? (
              <VolumeSlider
                label="Som da tela"
                value={screenVolume}
                onChange={(v) => setScreenAudioVolume(sharer.userId, v)}
                title={`Volume do som da tela de ${sharer.nickname}`}
                icon={<Volume2 size={14} />}
              />
            ) : (
              <span
                className="text-[11px] text-fg-faint"
                title="No Windows, o som só vai junto ao compartilhar a tela inteira ou uma aba do navegador."
              >
                Esta transmissão está sem som
              </span>
            )}
            <VolumeSlider
              label={`Voz de ${sharer.nickname}`}
              value={voiceVolume}
              onChange={(v) => setParticipantVolume(sharer.userId, v)}
              title={`Volume da voz de ${sharer.nickname}`}
              icon={<Mic size={14} />}
            />
          </div>
        )}
      </div>

      <div
        className={
          isFullscreen
            ? 'relative flex min-h-0 flex-1 items-center justify-center bg-ink-950'
            : `relative flex ${videoHeight} items-center justify-center bg-ink-950`
        }
      >
        <video
          ref={screenVideoRef}
          autoPlay
          playsInline
          muted
          className={
            isFullscreen
              ? 'h-full max-h-full min-h-0 w-full object-contain'
              : `${videoHeight} w-full object-contain`
          }
        />
        {!isFullscreen && (
          <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-ink-950/65 px-2.5 py-1 text-xs font-semibold text-fg backdrop-blur-md">
            <span className="h-[7px] w-[7px] rounded-full bg-live shadow-[0_0_0_3px_rgb(61_220_151/0.18)]" />
            {screenTitle(sharer)}
          </span>
        )}
      </div>
    </div>
  );
}

/** Abas com cada tela no ar. A sua aparece por último, como "Sua tela". */
function ScreenTabs({
  sharers,
  focusedId,
  onSelect,
}: {
  sharers: VoiceParticipantInfo[];
  focusedId: string;
  onSelect: (userId: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="tablist"
      aria-label="Telas compartilhadas"
    >
      <span className="mr-1 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
        Telas
      </span>
      {sharers.map((item) => {
        const active = item.userId === focusedId;
        return (
          <button
            key={item.userId}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.userId)}
            className={`flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition duration-150 ease-out ${
              active
                ? 'border-transparent bg-brand text-white shadow-brand'
                : 'border-line bg-ink-750 text-fg-soft hover:border-line-strong hover:bg-ink-700 hover:text-fg'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : 'bg-live'}`}
              aria-hidden="true"
            />
            {item.isLocal ? 'Sua tela' : item.nickname}
          </button>
        );
      })}
    </div>
  );
}

function LayoutButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[9px] border border-line bg-ink-750 px-2.5 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:border-line-strong hover:bg-ink-700 hover:text-fg"
    >
      <LayoutGrid size={14} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

interface ParticipantTileProps {
  participant: VoiceParticipantInfo;
  avatarUrl: string | null;
  isSpeaking: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  volume: number;
  compact?: boolean;
  isViewingScreen: boolean;
  /** Põe a tela desta pessoa em destaque. */
  onWatchScreen: () => void;
  canRequestAssistance: boolean;
  onRequestAssistance: () => void;
}

function ParticipantTile({
  participant,
  avatarUrl,
  isSpeaking,
  isMuted,
  isDeafened,
  volume,
  compact = false,
  isViewingScreen,
  onWatchScreen,
  canRequestAssistance,
  onRequestAssistance,
}: ParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!participant.isCameraOn || !el) {
      return;
    }
    return attachCameraTrack(participant.userId, el);
  }, [participant.userId, participant.isCameraOn]);

  return (
    <div
      className={`relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl border transition duration-150 ease-out ${
        participant.isCameraOn ? 'bg-ink-900' : 'bg-tile-radial'
      } ${
        isSpeaking
          ? 'border-live/60 shadow-[0_0_0_1px_rgb(61_220_151/0.4),0_0_24px_rgb(61_220_151/0.18)]'
          : 'border-line'
      }`}
    >
      {participant.isCameraOn ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${participant.isLocal ? '-scale-x-100' : ''}`}
        />
      ) : (
        <Avatar
          url={avatarUrl}
          name={participant.nickname}
          size={compact ? 44 : 72}
          speaking={isSpeaking}
          animate={isSpeaking}
        />
      )}

      {(participant.isScreenSharing || isDeafened || isMuted || canRequestAssistance) && (
        <div className="absolute top-2 right-2 flex flex-wrap justify-end gap-1">
          {canRequestAssistance && (
            <button
              type="button"
              onClick={onRequestAssistance}
              title={`Pedir permissão para assistir à tela de ${participant.nickname}`}
              className="inline-flex h-[22px] cursor-pointer items-center gap-1 rounded-[7px] border border-nexus-400/30 bg-ink-950/65 px-2 text-[11px] font-semibold text-nexus-300 backdrop-blur-md transition duration-150 ease-out hover:bg-nexus-500/30 hover:text-white"
            >
              <HandHelping size={12} aria-hidden="true" />
              <span>Pedir ajuda</span>
            </button>
          )}
          {participant.isScreenSharing && !participant.isLocal && (
            <button
              type="button"
              onClick={onWatchScreen}
              title={isViewingScreen ? 'Sair desta transmissão' : 'Assistir a esta transmissão'}
              className="inline-flex h-[22px] cursor-pointer items-center gap-1 rounded-[7px] border border-nexus-400/30 bg-ink-950/65 px-2 text-[11px] font-semibold text-nexus-300 backdrop-blur-md transition duration-150 ease-out hover:bg-nexus-500/30 hover:text-white"
            >
              <MonitorUp size={12} aria-hidden="true" />
              <span>{isViewingScreen ? 'Sair' : 'Assistir tela'}</span>
            </button>
          )}
          {isDeafened && (
            <span className="inline-flex h-[22px] items-center gap-1 rounded-[7px] border border-danger/25 bg-ink-950/65 px-2 text-[11px] font-semibold text-danger backdrop-blur-md">
              <HeadphoneOff size={12} aria-hidden="true" />
              <span>Surdo</span>
            </span>
          )}
          {isMuted && (
            <span className="inline-flex h-[22px] items-center gap-1 rounded-[7px] border border-danger/25 bg-ink-950/65 px-2 text-[11px] font-semibold text-danger backdrop-blur-md">
              <MicOff size={12} aria-hidden="true" />
              <span>Mutado</span>
            </span>
          )}
        </div>
      )}

      <span className="pointer-events-none absolute bottom-2 left-2 flex max-w-[52%] items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/60 px-2 py-1 text-xs font-semibold text-fg backdrop-blur-md">
        {isSpeaking && <Mic size={12} className="shrink-0 text-live" aria-hidden="true" />}
        <span className="truncate">
          {participant.nickname}
          {participant.isLocal ? ' (você)' : ''}
        </span>
      </span>

      {!participant.isLocal && (
        <label
          className="absolute right-2 bottom-2 flex items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/65 px-2 py-1 backdrop-blur-md"
          title={`Volume da voz de ${participant.nickname}`}
        >
          <Volume2 size={12} className="shrink-0 text-fg-muted" aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-label={`Volume da voz de ${participant.nickname}`}
            onChange={(e) => setParticipantVolume(participant.userId, Number(e.target.value))}
            className="h-1 w-16 cursor-pointer accent-nexus-400"
          />
          <span className="w-7 text-right text-[10px] font-medium text-fg-soft tabular-nums">
            {volume}%
          </span>
        </label>
      )}
    </div>
  );
}

interface VideoGridProps {
  serverId: string;
  assistanceRequestPending: boolean;
  onRequestAssistance: (userId: string, nickname: string) => void;
}

export function VideoGrid({
  serverId,
  assistanceRequestPending,
  onRequestAssistance,
}: VideoGridProps) {
  const voiceParticipants = useAppStore((state) => state.voiceParticipants);
  const speakingUserIds = useAppStore((state) => state.speakingUserIds);
  const participantVolumes = useAppStore((state) => state.participantVolumes);
  const screenAudioVolumes = useAppStore((state) => state.screenAudioVolumes);
  const isDeafened = useAppStore((state) => state.isDeafened);
  const focusedScreenUserId = useAppStore((state) => state.focusedScreenUserId);
  const setFocusedScreenUserId = useAppStore((state) => state.setFocusedScreenUserId);
  const viewingScreenUserIds = useAppStore((state) => state.viewingScreenUserIds);
  const screenLayout = useAppStore((state) => state.screenLayout);
  const setScreenLayout = useAppStore((state) => state.setScreenLayout);
  const serverPresence = useAppStore(
    (state) => state.voicePresenceByServer[serverId] ?? EMPTY_PRESENCE,
  );

  // A tela dos outros vem antes da sua.
  const activeSharers = voiceParticipants
    .filter((p) => p.isScreenSharing)
    .sort((a, b) => Number(a.isLocal) - Number(b.isLocal));
  const viewingIds = new Set(viewingScreenUserIds);
  const visibleSharers = activeSharers.filter((p) => p.isLocal || viewingIds.has(p.userId));
  const focusedSharer =
    visibleSharers.find((p) => p.userId === focusedScreenUserId) ??
    visibleSharers.find((p) => p.isLocal) ??
    visibleSharers[0] ??
    null;
  const showAll = screenLayout === 'all' && visibleSharers.length > 1;
  const watchScreen = (userId: string) => {
    setScreenSubscriptions([userId]);
    setFocusedScreenUserId(userId, true);
  };
  const stopWatchingScreen = (userId: string) => {
    const nextIds =
      screenLayout === 'all' ? viewingScreenUserIds.filter((viewedId) => viewedId !== userId) : [];
    setScreenSubscriptions(nextIds);
    const nextFocus = activeSharers.find((sharer) => sharer.isLocal)?.userId ?? nextIds[0] ?? null;
    setFocusedScreenUserId(nextFocus);
  };
  const watchAllScreens = () => {
    setScreenLayout('all');
    setScreenSubscriptions(activeSharers.filter((sharer) => !sharer.isLocal).map((p) => p.userId));
    setFocusedScreenUserId(activeSharers[0]?.userId ?? null);
  };
  const watchSingleScreen = () => {
    setScreenLayout('single');
    setScreenSubscriptions(focusedSharer && !focusedSharer.isLocal ? [focusedSharer.userId] : []);
  };

  // No modo uma por vez a chave é fixa: trocar de aba não desmonta o palco e a
  // tela cheia continua ligada.
  const stageFor = (
    sharer: VoiceParticipantInfo,
    key: string,
    extra: Partial<ScreenStageProps> = {},
  ) => (
    <ScreenStage
      key={key}
      sharer={sharer}
      voiceVolume={participantVolumes[sharer.userId] ?? 100}
      screenVolume={screenAudioVolumes[sharer.userId] ?? 100}
      {...extra}
    />
  );

  const gridColsClass =
    voiceParticipants.length <= 1
      ? 'max-w-xl mx-auto grid-cols-1'
      : voiceParticipants.length === 2
        ? 'grid-cols-1 @2xl:grid-cols-2'
        : 'grid-cols-1 @2xl:grid-cols-2 @4xl:grid-cols-3';

  return (
    <div className="flex w-full flex-col gap-3">
      {showAll ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase tabular-nums">
              {visibleSharers.length} telas assistidas
            </span>
            <LayoutButton label="Ver uma por vez" onClick={watchSingleScreen} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {visibleSharers.map((sharer) =>
              stageFor(sharer, sharer.userId, {
                compact: true,
                onStopWatching: () => stopWatchingScreen(sharer.userId),
              }),
            )}
          </div>
        </div>
      ) : (
        focusedSharer &&
        stageFor(focusedSharer, 'destaque', {
          onStopWatching: focusedSharer.isLocal
            ? undefined
            : () => stopWatchingScreen(focusedSharer.userId),
          tabs:
            activeSharers.length > 1 ? (
              <ScreenTabs
                sharers={activeSharers}
                focusedId={focusedSharer.userId}
                onSelect={watchScreen}
              />
            ) : undefined,
          actions:
            activeSharers.length > 1 ? (
              <LayoutButton label="Ver todas" onClick={watchAllScreens} />
            ) : undefined,
        })
      )}

      <div className={`grid w-full gap-3 ${gridColsClass}`}>
        {voiceParticipants.map((participant) => {
          const isSpeaking = speakingUserIds.includes(participant.userId);
          const volume = participantVolumes[participant.userId] ?? 100;
          const presenceInfo = serverPresence.find((u) => u.userId === participant.userId);
          const personDeafened = participant.isLocal
            ? isDeafened
            : Boolean(presenceInfo?.isDeafened);
          // A presença diz se a pessoa se mutou. No push-to-talk o microfone fecha
          // entre uma fala e outra, mas isso não é estar mutado.
          const personMuted = participant.isLocal
            ? participant.isMuted
            : (presenceInfo?.isMuted ?? participant.isMuted);

          return (
            <ParticipantTile
              key={participant.userId}
              participant={participant}
              avatarUrl={presenceInfo?.avatarUrl ?? null}
              isSpeaking={isSpeaking}
              isMuted={personMuted}
              isDeafened={personDeafened}
              volume={volume}
              compact={Boolean(focusedSharer)}
              isViewingScreen={viewingIds.has(participant.userId)}
              canRequestAssistance={
                !participant.isLocal && !participant.isScreenSharing && !assistanceRequestPending
              }
              onRequestAssistance={() =>
                onRequestAssistance(participant.userId, participant.nickname)
              }
              onWatchScreen={() => {
                if (viewingIds.has(participant.userId)) {
                  stopWatchingScreen(participant.userId);
                } else {
                  setScreenLayout('single');
                  watchScreen(participant.userId);
                }
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
