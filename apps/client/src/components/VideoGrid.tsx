import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { VoicePresenceUser } from '@nexusvoice/shared';
import {
  attachCameraTrack,
  attachScreenTrack,
  setParticipantVolume,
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
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  title: string;
}) {
  return (
    <label className="flex items-center gap-1.5" title={title}>
      <span className="text-[11px] text-zinc-400">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-label={title}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-20 cursor-pointer accent-emerald-500"
      />
      <span className="w-8 text-right font-mono text-[10px] text-zinc-300">{value}%</span>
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
  /** No modo todas lado a lado, o vídeo fica mais baixo. */
  compact?: boolean;
}

function ScreenStage({
  sharer,
  voiceVolume,
  screenVolume,
  tabs,
  actions,
  compact,
}: ScreenStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
      className={
        isFullscreen
          ? 'flex h-screen w-screen flex-col overflow-hidden bg-[#1e1f22]'
          : 'overflow-hidden rounded-xl border border-emerald-500/40 bg-[#1e1f22] shadow-xl'
      }
    >
      <div className="space-y-2 border-b border-zinc-800 bg-[#232428] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tabs ?? (
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-semibold text-white">{screenTitle(sharer)}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            {fullscreenError && <span className="text-red-300">{fullscreenError}</span>}
            {actions}
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-pressed={isFullscreen}
              className="cursor-pointer rounded bg-zinc-700 px-2 py-1 font-medium text-white transition hover:bg-zinc-600"
            >
              {isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            </button>
          </div>
        </div>

        {!sharer.isLocal && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {sharer.hasScreenAudio ? (
              <VolumeSlider
                label="Som da tela"
                value={screenVolume}
                onChange={(v) => setScreenAudioVolume(sharer.userId, v)}
                title={`Volume do som da tela de ${sharer.nickname}`}
              />
            ) : (
              <span
                className="text-[11px] text-zinc-500"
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
            />
          </div>
        )}
      </div>

      <div
        className={
          isFullscreen
            ? 'flex min-h-0 flex-1 items-center justify-center bg-black'
            : `flex ${videoHeight} items-center justify-center bg-black`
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
      className="flex flex-wrap items-center gap-1"
      role="tablist"
      aria-label="Telas compartilhadas"
    >
      <span className="mr-1 text-[11px] font-semibold text-zinc-400">Telas:</span>
      {sharers.map((item) => {
        const active = item.userId === focusedId;
        return (
          <button
            key={item.userId}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.userId)}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              active ? 'bg-emerald-600 text-white' : 'bg-zinc-700 text-zinc-200 hover:bg-zinc-600'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : 'bg-emerald-400'}`}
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
      className="cursor-pointer rounded bg-zinc-700 px-2 py-1 font-medium text-white transition hover:bg-zinc-600"
    >
      {label}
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
  /** Põe a tela desta pessoa em destaque. */
  onWatchScreen: () => void;
}

function ParticipantTile({
  participant,
  avatarUrl,
  isSpeaking,
  isMuted,
  isDeafened,
  volume,
  compact = false,
  onWatchScreen,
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
      className={`relative flex aspect-video flex-col overflow-hidden rounded-xl border bg-[#1e1f22] transition ${
        isSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/35' : 'border-zinc-800'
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
        <div className="flex flex-1 items-center justify-center">
          <Avatar
            url={avatarUrl}
            name={participant.nickname}
            size={compact ? 44 : 72}
            speaking={isSpeaking}
            animate={isSpeaking}
          />
        </div>
      )}

      {/* Barra inferior do cartão com nome, status e volume individual */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 bg-[#232428]/95 px-2.5 py-1.5 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              isSpeaking ? 'bg-emerald-400' : 'bg-zinc-600'
            }`}
          />
          <span className="truncate font-semibold text-zinc-100">
            {participant.nickname}
            {participant.isLocal ? ' (você)' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!participant.isLocal && (
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-zinc-400" title="Volume da voz">
                Voz
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => setParticipantVolume(participant.userId, Number(e.target.value))}
                className="h-1 w-14 cursor-pointer accent-emerald-500"
              />
              <span className="w-7 text-right font-mono text-[10px] text-zinc-300">{volume}%</span>
            </div>
          )}

          {participant.isScreenSharing && (
            <button
              type="button"
              onClick={onWatchScreen}
              title="Ver esta tela em destaque"
              className="cursor-pointer rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/35"
            >
              Ver tela
            </button>
          )}
          {isDeafened && (
            <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
              Surdo
            </span>
          )}
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              isMuted ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {isMuted ? 'Mutado' : 'Mic'}
          </span>
        </div>
      </div>
    </div>
  );
}

interface VideoGridProps {
  serverId: string;
}

export function VideoGrid({ serverId }: VideoGridProps) {
  const voiceParticipants = useAppStore((state) => state.voiceParticipants);
  const speakingUserIds = useAppStore((state) => state.speakingUserIds);
  const participantVolumes = useAppStore((state) => state.participantVolumes);
  const screenAudioVolumes = useAppStore((state) => state.screenAudioVolumes);
  const isDeafened = useAppStore((state) => state.isDeafened);
  const focusedScreenUserId = useAppStore((state) => state.focusedScreenUserId);
  const setFocusedScreenUserId = useAppStore((state) => state.setFocusedScreenUserId);
  const screenLayout = useAppStore((state) => state.screenLayout);
  const setScreenLayout = useAppStore((state) => state.setScreenLayout);
  const serverPresence = useAppStore(
    (state) => state.voicePresenceByServer[serverId] ?? EMPTY_PRESENCE,
  );

  // A tela dos outros vem antes da sua.
  const activeSharers = voiceParticipants
    .filter((p) => p.isScreenSharing)
    .sort((a, b) => Number(a.isLocal) - Number(b.isLocal));
  const focusedSharer =
    activeSharers.find((p) => p.userId === focusedScreenUserId) ?? activeSharers[0] ?? null;
  const showAll = screenLayout === 'all' && activeSharers.length > 1;
  const watchScreen = (userId: string) => setFocusedScreenUserId(userId, true);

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

  const gridColsClass = focusedSharer
    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
    : voiceParticipants.length <= 1
      ? 'max-w-xl mx-auto grid-cols-1'
      : voiceParticipants.length <= 4
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';

  return (
    <div className="flex w-full flex-col gap-3">
      {showAll ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-300">
              {activeSharers.length} telas compartilhadas
            </span>
            <LayoutButton label="Ver uma por vez" onClick={() => setScreenLayout('single')} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {activeSharers.map((sharer) => stageFor(sharer, sharer.userId, { compact: true }))}
          </div>
        </div>
      ) : (
        focusedSharer &&
        stageFor(focusedSharer, 'destaque', {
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
              <LayoutButton label="Ver todas" onClick={() => setScreenLayout('all')} />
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
              onWatchScreen={() => {
                watchScreen(participant.userId);
                setScreenLayout('single');
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
