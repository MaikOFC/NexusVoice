import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Channel, ServerDetails } from '@nexusvoice/shared';
import {
  HeadphoneOff,
  Headphones,
  LockKeyhole,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import {
  applyVoiceSettings,
  getCallMicLevelDb,
  joinVoiceChannel,
  leaveVoiceChannel,
  setScreenShareQuality,
  startLocalMicrophoneMonitor,
  stopLocalMicrophoneMonitor,
  toggleCamera,
  toggleDeafen,
  toggleMicrophoneMute,
  toggleScreenShare,
} from '../../services/voice';
import { cancelAssistance, requestAssistance } from '../../services/socket';
import { useAppStore, type ScreenFps, type ScreenResolution } from '../../store/useAppStore';
import { useSettings, type NoiseSuppressionMode } from '../../store/useSettings';
import { Avatar } from '../Avatar';
import { VideoGrid } from '../VideoGrid';

const NOISE_SUPPRESSION_MODES: NoiseSuppressionMode[] = [
  'off',
  'browser',
  'rnnoise',
  'deepfilternet',
];

const NOISE_SUPPRESSION_LABELS: Record<NoiseSuppressionMode, string> = {
  off: 'Sem filtro',
  browser: 'Navegador',
  rnnoise: 'RNNoise',
  deepfilternet: 'DeepFilterNet',
};

function DockButton({
  label,
  onClick,
  tone,
  wide = false,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  tone: 'neutral' | 'on' | 'off' | 'danger';
  wide?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  const styles = {
    neutral: 'bg-ink-700 text-fg hover:bg-ink-600',
    on: 'bg-brand text-white shadow-[0_6px_18px_rgb(117_89_255/0.4)] hover:brightness-110',
    off: 'bg-danger/15 text-danger hover:bg-danger/25',
    danger: 'bg-danger text-white hover:brightness-110',
  };
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] transition duration-150 ease-out active:scale-[0.96] ${
        wide ? 'w-14' : 'w-11'
      } ${styles[tone]}`}
    >
      {children}
    </button>
  );
}

const selectClass =
  'h-11 cursor-pointer rounded-[14px] border border-line bg-ink-750 px-3 py-3 text-xs leading-[18px] font-semibold text-fg-soft outline-none transition duration-150 ease-out hover:border-line-strong hover:text-fg focus:border-nexus-400 disabled:cursor-not-allowed disabled:opacity-50';

/** Resolução e FPS da tela compartilhada. Aparecem na barra ou no topo, conforme a largura. */
function QualitySelects({
  resolution,
  fps,
  disabled,
  hint,
  className,
}: {
  resolution: ScreenResolution;
  fps: ScreenFps;
  disabled: boolean;
  hint: string;
  className: string;
}) {
  return (
    <div className={`items-center gap-2 ${className}`}>
      <select
        value={resolution}
        disabled={disabled}
        title={hint}
        aria-label="Resolução da tela"
        onChange={(e) => setScreenShareQuality(e.target.value as ScreenResolution, fps)}
        className={selectClass}
      >
        <option value="720p" className="bg-ink-900 text-fg">
          720p (mais leve)
        </option>
        <option value="1080p" className="bg-ink-900 text-fg">
          1080p (Full HD)
        </option>
      </select>

      <select
        value={fps}
        disabled={disabled}
        title={hint}
        aria-label="FPS da tela"
        onChange={(e) => setScreenShareQuality(resolution, Number(e.target.value) as ScreenFps)}
        className={selectClass}
      >
        <option value={30} className="bg-ink-900 text-fg">
          30 FPS
        </option>
        <option value={60} className="bg-ink-900 text-fg">
          60 FPS
        </option>
      </select>
    </div>
  );
}

export function VoiceStage({ server, channel }: { server: ServerDetails; channel: Channel }) {
  const [audioTestActive, setAudioTestActive] = useState(false);
  const [audioTestError, setAudioTestError] = useState<string | null>(null);
  const [audioTestLevel, setAudioTestLevel] = useState(-100);
  const audioTestRef = useRef<HTMLAudioElement | null>(null);
  const voiceStatus = useAppStore((s) => s.voiceStatus);
  const voiceChannelId = useAppStore((s) => s.voiceChannelId);
  const isMicMuted = useAppStore((s) => s.isMicMuted);
  const isDeafened = useAppStore((s) => s.isDeafened);
  const isCameraOn = useAppStore((s) => s.isCameraOn);
  const isScreenSharing = useAppStore((s) => s.isScreenSharing);
  const screenResolution = useAppStore((s) => s.screenResolution);
  const screenFps = useAppStore((s) => s.screenFps);
  const voiceError = useAppStore((s) => s.voiceError);
  const voiceParticipants = useAppStore((s) => s.voiceParticipants);
  const outgoingAssistanceRequest = useAppStore((s) => s.outgoingAssistanceRequest);
  const clearOutgoingAssistanceRequest = useAppStore((s) => s.clearOutgoingAssistanceRequest);
  const me = useAppStore((s) => s.me);
  const presence = useAppStore((s) => s.voicePresenceByServer[server.id]);
  const noiseSuppression = useSettings((s) => s.noiseSuppression);

  useEffect(() => {
    if (voiceStatus !== 'connected' && audioTestActive) {
      stopLocalMicrophoneMonitor();
      setAudioTestActive(false);
    }
  }, [audioTestActive, voiceStatus]);

  useEffect(() => () => stopLocalMicrophoneMonitor(), []);

  useEffect(() => {
    if (!audioTestActive) {
      setAudioTestLevel(-100);
      return;
    }
    const timer = setInterval(() => setAudioTestLevel(getCallMicLevelDb() ?? -100), 60);
    return () => clearInterval(timer);
  }, [audioTestActive]);

  const inThisCall = voiceStatus !== 'idle' && voiceChannelId === channel.id;
  const peopleHere = (presence ?? []).filter((p) => p.channelId === channel.id);
  const canEnter =
    !channel.isPrivate ||
    server.ownerId === me?.id ||
    Boolean(server.members.find((member) => member.id === me?.id)?.isAdmin);

  if (!inThisCall || voiceStatus === 'connecting') {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-line bg-linear-to-b from-nexus-500/[0.07] via-ink-850 to-ink-850 p-7 text-center shadow-panel">
          <div className="text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
            Canal de voz
          </div>
          <h3 className="mt-1.5 flex items-center justify-center gap-2 text-xl font-bold tracking-[-0.01em] text-fg">
            {channel.isPrivate ? (
              <LockKeyhole size={20} className="shrink-0 text-nexus-300" aria-hidden="true" />
            ) : (
              <Volume2 size={20} className="shrink-0 text-nexus-300" aria-hidden="true" />
            )}
            <span className="truncate">{channel.name}</span>
          </h3>
          {channel.maxParticipants !== null && (
            <p className="mt-1 text-xs text-fg-muted">
              {peopleHere.length} de {channel.maxParticipants} participantes
            </p>
          )}
          {peopleHere.length > 0 ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {peopleHere.map((p) => (
                <div
                  key={p.userId}
                  className="flex items-center gap-2 rounded-full border border-line bg-ink-750 py-1 pr-3 pl-1 text-xs font-medium text-fg-soft"
                >
                  <Avatar url={p.avatarUrl} name={p.nickname} size={22} />
                  <span>{p.nickname}</span>
                  {p.isMuted && (
                    <span
                      aria-label={`${p.nickname} está com o microfone mutado`}
                      role="img"
                      title={`${p.nickname} está com o microfone mutado`}
                    >
                      <MicOff size={13} className="shrink-0 text-danger" aria-hidden="true" />
                    </span>
                  )}
                  {p.isDeafened && (
                    <span
                      aria-label={`${p.nickname} está sem áudio`}
                      role="img"
                      title={`${p.nickname} está sem áudio`}
                    >
                      <HeadphoneOff size={13} className="shrink-0 text-danger" aria-hidden="true" />
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-fg-muted">Ninguém por aqui ainda.</p>
          )}
          <button
            type="button"
            disabled={voiceStatus === 'connecting' || !canEnter}
            onClick={() => void joinVoiceChannel(server.id, channel.id, channel.name)}
            className="mt-6 cursor-pointer rounded-[10px] bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {!canEnter
              ? 'Apenas administradores podem entrar'
              : voiceStatus === 'connecting' && voiceChannelId === channel.id
                ? 'Conectando...'
                : 'Entrar no canal de voz'}
          </button>
          {voiceError && (
            <div className="mt-4 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
              {voiceError}
            </div>
          )}
        </div>
      </div>
    );
  }

  const screenShareBitrate =
    screenResolution === '1080p' ? (screenFps === 60 ? '8' : '5') : screenFps === 60 ? '3,5' : '2';
  const qualityHint = isScreenSharing
    ? 'Pare e compartilhe de novo para mudar a qualidade.'
    : `${screenResolution} a ${screenFps} FPS usa até ${screenShareBitrate} Mbps de envio; a rede pode reduzir a qualidade se não houver banda suficiente. No Windows, o áudio do sistema só vai junto ao compartilhar a tela inteira.`;
  const noiseSuppressionIndex = NOISE_SUPPRESSION_MODES.indexOf(noiseSuppression);
  const noiseSuppressionLabel = NOISE_SUPPRESSION_LABELS[noiseSuppression];

  function cycleNoiseSuppression(): void {
    const nextMode =
      NOISE_SUPPRESSION_MODES[(noiseSuppressionIndex + 1) % NOISE_SUPPRESSION_MODES.length]!;
    useSettings.getState().update({ noiseSuppression: nextMode });
    void applyVoiceSettings({ rebuildProcessor: true });
  }

  async function toggleAudioTest(): Promise<void> {
    if (audioTestActive) {
      stopLocalMicrophoneMonitor();
      setAudioTestActive(false);
      setAudioTestError(null);
      return;
    }

    if (isMicMuted) {
      setAudioTestError('Desmuteie o microfone para testar o áudio enviado.');
      return;
    }

    if (!audioTestRef.current) return;
    try {
      await startLocalMicrophoneMonitor(audioTestRef.current);
      setAudioTestActive(true);
      setAudioTestError(null);
    } catch {
      setAudioTestError(
        'Não foi possível iniciar o teste. Verifique se o microfone está ativo e use fones.',
      );
    }
  }

  const currentAssistanceRequest =
    outgoingAssistanceRequest?.serverId === server.id &&
    outgoingAssistanceRequest.channelId === channel.id
      ? outgoingAssistanceRequest
      : null;

  async function askForAssistance(userId: string, nickname: string): Promise<void> {
    const result = await requestAssistance(userId, nickname, server.id, channel.id);
    if (!result.ok) {
      useAppStore.getState().setVoiceError(result.error ?? 'Não foi possível pedir assistência.');
    } else {
      useAppStore.getState().setVoiceError(null);
    }
  }

  async function stopAssistanceRequest(): Promise<void> {
    if (!currentAssistanceRequest) return;
    if (currentAssistanceRequest.status !== 'pending') {
      clearOutgoingAssistanceRequest(currentAssistanceRequest.requestId);
      return;
    }
    const result = await cancelAssistance(currentAssistanceRequest.requestId);
    if (!result.ok) {
      useAppStore.getState().setVoiceError(result.error ?? 'Não foi possível cancelar o pedido.');
    }
  }

  return (
    // @container: o tamanho da barra depende da largura do painel, não da janela
    // (com a lista de membros aberta, o painel fica estreito mesmo em janela grande).
    <div className="@container relative flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pt-3 pb-3 sm:px-4 sm:pt-4 md:px-6">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3.5 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  voiceStatus === 'reconnecting'
                    ? 'bg-warn'
                    : 'bg-live shadow-[0_0_0_3px_rgb(61_220_151/0.18)]'
                }`}
                aria-hidden="true"
              />
              <span
                className={`text-[11px] font-bold tracking-[0.08em] uppercase tabular-nums ${
                  voiceStatus === 'reconnecting' ? 'text-warn' : 'text-live'
                }`}
              >
                {voiceStatus === 'reconnecting'
                  ? 'Reconectando...'
                  : `Chamada ativa (${voiceParticipants.length})`}
              </span>
            </div>
            <h3 className="mt-0.5 flex items-center gap-2 text-lg font-bold tracking-[-0.01em] text-fg">
              <Volume2 size={18} className="shrink-0 text-fg-muted" aria-hidden="true" />
              <span className="truncate">{channel.name}</span>
            </h3>
          </div>
          {/* Painel estreito: a qualidade da tela fica aqui, e a barra cabe numa linha só. */}
          <QualitySelects
            resolution={screenResolution}
            fps={screenFps}
            disabled={isScreenSharing}
            hint={qualityHint}
            className="hidden @2xl:hidden sm:flex"
          />
        </div>

        {voiceError && (
          <div className="rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
            {voiceError}
          </div>
        )}

        {currentAssistanceRequest && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-nexus-400/25 bg-nexus-500/10 px-3 py-2.5 text-xs text-fg-soft"
          >
            <span>
              {currentAssistanceRequest.status === 'pending'
                ? `Pedido enviado para ${currentAssistanceRequest.targetNickname}. Aguardando resposta...`
                : currentAssistanceRequest.status === 'approved'
                  ? `${currentAssistanceRequest.targetNickname} aprovou. Você poderá assistir quando a tela for compartilhada na chamada; todos os participantes poderão vê-la.`
                  : currentAssistanceRequest.status === 'declined'
                    ? `${currentAssistanceRequest.targetNickname} recusou o pedido.`
                    : currentAssistanceRequest.status === 'expired'
                      ? 'O pedido de assistência expirou.'
                      : 'O pedido de assistência foi cancelado.'}
            </span>
            <button
              type="button"
              onClick={() => void stopAssistanceRequest()}
              className="cursor-pointer rounded-lg border border-line bg-ink-750 px-2.5 py-1.5 font-semibold text-fg-soft hover:bg-ink-700 hover:text-fg"
            >
              {currentAssistanceRequest.status === 'pending' ? 'Cancelar pedido' : 'Fechar'}
            </button>
          </div>
        )}

        <div className="flex flex-1 items-center">
          <VideoGrid
            serverId={server.id}
            assistanceRequestPending={currentAssistanceRequest?.status === 'pending'}
            onRequestAssistance={(userId, nickname) => void askForAssistance(userId, nickname)}
          />
        </div>
      </div>

      <div className="pointer-events-none sticky bottom-3 z-10 mt-auto flex flex-col items-center gap-1.5 pt-2">
        <div
          role="toolbar"
          aria-label="Controles da chamada"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-line-strong bg-ink-850/85 p-2 shadow-pop backdrop-blur-md"
        >
          <DockButton
            label={isMicMuted ? 'Desmutar' : 'Mutar'}
            tone={isMicMuted ? 'off' : 'neutral'}
            onClick={() => void toggleMicrophoneMute()}
          >
            {isMicMuted ? (
              <MicOff size={20} aria-hidden="true" />
            ) : (
              <Mic size={20} aria-hidden="true" />
            )}
          </DockButton>

          <DockButton
            label={isDeafened ? 'Voltar a ouvir' : 'Ensurdecer'}
            tone={isDeafened ? 'off' : 'neutral'}
            onClick={() => void toggleDeafen()}
          >
            {isDeafened ? (
              <HeadphoneOff size={20} aria-hidden="true" />
            ) : (
              <Headphones size={20} aria-hidden="true" />
            )}
          </DockButton>

          <DockButton
            label={isCameraOn ? 'Desligar câmera' : 'Ligar câmera'}
            tone={isCameraOn ? 'on' : 'neutral'}
            onClick={() => void toggleCamera()}
          >
            {isCameraOn ? (
              <Video size={20} aria-hidden="true" />
            ) : (
              <VideoOff size={20} aria-hidden="true" />
            )}
          </DockButton>

          <DockButton
            label={isScreenSharing ? 'Parar tela' : 'Compartilhar tela'}
            tone={isScreenSharing ? 'on' : 'neutral'}
            onClick={() => void toggleScreenShare()}
          >
            <MonitorUp size={20} aria-hidden="true" />
          </DockButton>

          <QualitySelects
            resolution={screenResolution}
            fps={screenFps}
            disabled={isScreenSharing}
            hint={qualityHint}
            className="hidden @2xl:flex"
          />

          <span
            className="mx-0.5 hidden h-[26px] w-px bg-line-strong sm:block"
            aria-hidden="true"
          />

          <div className="hidden sm:block">
            <DockButton
              label={audioTestActive ? 'Parar teste de áudio' : 'Testar áudio enviado'}
              tone={audioTestActive ? 'on' : 'neutral'}
              wide
              pressed={audioTestActive}
              onClick={() => void toggleAudioTest()}
            >
              <Volume2 size={18} aria-hidden="true" />
            </DockButton>
          </div>

          <button
            type="button"
            title={`Supressão de ruído atual: ${noiseSuppressionLabel}. Clique para trocar.`}
            aria-label={`Supressão de ruído atual: ${noiseSuppressionLabel}. Clique para trocar.`}
            onClick={cycleNoiseSuppression}
            className="hidden h-11 max-w-[150px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-line bg-ink-700 px-2.5 text-xs font-semibold text-fg-soft transition duration-150 ease-out hover:bg-ink-600 hover:text-fg sm:flex"
          >
            <Mic size={17} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{noiseSuppressionLabel}</span>
          </button>

          <DockButton
            label="Desconectar"
            tone="danger"
            wide
            onClick={() => void leaveVoiceChannel()}
          >
            <PhoneOff size={20} aria-hidden="true" />
          </DockButton>
        </div>

        <span className="pointer-events-auto rounded-full bg-ink-950/65 px-2.5 py-0.5 text-center text-[11px] text-fg-faint backdrop-blur-sm">
          {qualityHint}
        </span>
        {audioTestActive && (
          <>
            <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-ink-950/65 px-3 py-1.5 text-[11px] text-fg-soft backdrop-blur-sm">
              <span>Nível do microfone</span>
              <div
                role="meter"
                aria-label="Nível do microfone"
                aria-valuemin={-70}
                aria-valuemax={0}
                aria-valuenow={Math.max(-70, Math.min(0, audioTestLevel))}
                className="h-2 w-24 overflow-hidden rounded-full bg-ink-700"
              >
                <div
                  className="h-full bg-live transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, ((audioTestLevel + 70) / 70) * 100))}%`,
                  }}
                />
              </div>
              <span className="w-9 text-right tabular-nums">{Math.round(audioTestLevel)} dB</span>
            </div>
            <span className="pointer-events-auto rounded-full bg-ink-950/65 px-2.5 py-0.5 text-center text-[11px] text-warn backdrop-blur-sm">
              Teste de áudio ativo. Use fones para evitar microfonia.
            </span>
          </>
        )}
        {audioTestError && (
          <span
            role="alert"
            className="pointer-events-auto rounded-full bg-danger/15 px-2.5 py-0.5 text-center text-[11px] text-danger backdrop-blur-sm"
          >
            {audioTestError}
          </span>
        )}
        <audio ref={audioTestRef} autoPlay className="hidden" />
      </div>
    </div>
  );
}
