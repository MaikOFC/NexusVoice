import { create } from 'zustand';
import type {
  AssistanceRequest,
  ChatMessage,
  FriendContact,
  FriendRequest,
  PublicUser,
  ServerDetails,
  VoicePresenceUser,
} from '@nexusvoice/shared';
import { readStoredJson, writeStoredJson } from '../lib/config';

export type ConnectionStatus = 'signedOut' | 'connecting' | 'connected' | 'reconnecting';

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';
export type ScreenResolution = '720p' | '1080p';
export type ScreenFps = 30 | 60;
/** Uma tela compartilhada por vez, com abas para trocar, ou todas lado a lado. */
export type ScreenLayout = 'single' | 'all';
export type AssistanceStatus = 'pending' | 'approved' | 'declined' | 'expired' | 'cancelled';

export interface OutgoingAssistanceRequest {
  requestId: string;
  targetUserId: string;
  targetNickname: string;
  serverId: string;
  channelId: string;
  status: AssistanceStatus;
}

export interface VoiceParticipantInfo {
  userId: string;
  nickname: string;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  /** A transmissão de tela tem som (no Windows, só ao compartilhar a tela inteira ou uma aba). */
  hasScreenAudio: boolean;
  isLocal: boolean;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface TypingEntry {
  nickname: string;
  until: number;
}

const AUDIO_INPUT_STORAGE_KEY = 'nexusvoice:audioInputId';
const AUDIO_OUTPUT_STORAGE_KEY = 'nexusvoice:audioOutputId';
const LAST_READ_KEY = 'nexusvoice:lastRead';
const LAST_SELECTION_KEY = 'nexusvoice:lastSelection';
const VOICE_VOLUMES_KEY = 'nexusvoice:voiceVolumes';
const SCREEN_VOLUMES_KEY = 'nexusvoice:screenVolumes';
const SCREEN_LAYOUT_KEY = 'nexusvoice:screenLayout';

function readString(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignora.
  }
}

export const getSavedAudioInputId = (): string => readString(AUDIO_INPUT_STORAGE_KEY);
export const saveAudioInputId = (id: string): void => writeString(AUDIO_INPUT_STORAGE_KEY, id);
export const getSavedAudioOutputId = (): string => readString(AUDIO_OUTPUT_STORAGE_KEY);
export const saveAudioOutputId = (id: string): void => writeString(AUDIO_OUTPUT_STORAGE_KEY, id);

/** Data da última vez que a pessoa viu cada canal (para o aviso de não lido). */
const lastReadByChannel: Record<string, string> = readStoredJson(LAST_READ_KEY, {});

function markChannelReadStorage(channelId: string, at = new Date().toISOString()): void {
  lastReadByChannel[channelId] = at;
  writeStoredJson(LAST_READ_KEY, lastReadByChannel);
}

/**
 * Marca como lido tudo o que já existia num servidor. Usado na primeira vez que o
 * aparelho entra e ao entrar num servidor novo, para não acender todos os canais.
 */
function markServersReadStorage(servers: ServerDetails[]): void {
  for (const server of servers) {
    for (const channel of server.channels) {
      if (channel.type === 'text' && channel.lastMessageAt) {
        lastReadByChannel[channel.id] = channel.lastMessageAt;
      }
    }
  }
  writeStoredJson(LAST_READ_KEY, lastReadByChannel);
}

function computeUnread(
  servers: ServerDetails[],
  activeChannelId: string | null,
): Record<string, boolean> {
  if (Object.keys(lastReadByChannel).length === 0) {
    markServersReadStorage(servers);
    return {};
  }
  const unread: Record<string, boolean> = {};
  for (const server of servers) {
    for (const channel of server.channels) {
      if (channel.type !== 'text' || !channel.lastMessageAt || channel.id === activeChannelId)
        continue;
      const lastRead = lastReadByChannel[channel.id];
      if (!lastRead || channel.lastMessageAt > lastRead) {
        unread[channel.id] = true;
      }
    }
  }
  return unread;
}

function resolveSelection(
  servers: ServerDetails[],
  currentServerId: string | null,
  currentChannelId: string | null,
): { activeServerId: string | null; activeChannelId: string | null } {
  const activeServer = servers.find((s) => s.id === currentServerId) ?? servers[0] ?? null;
  if (!activeServer) {
    return { activeServerId: null, activeChannelId: null };
  }

  const channelStillExists = activeServer.channels.some((c) => c.id === currentChannelId);
  const firstText = activeServer.channels.find((c) => c.type === 'text');
  const activeChannelId = channelStillExists
    ? currentChannelId
    : (firstText?.id ?? activeServer.channels[0]?.id ?? null);

  writeStoredJson(LAST_SELECTION_KEY, { serverId: activeServer.id, channelId: activeChannelId });
  return { activeServerId: activeServer.id, activeChannelId };
}

function mergeUniqueMessages(older: ChatMessage[], newer: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  const merged: ChatMessage[] = [];
  for (const msg of [...older, ...newer]) {
    if (!seen.has(msg.id)) {
      seen.add(msg.id);
      merged.push(msg);
    }
  }
  return merged;
}

function groupPresenceByServer(users: VoicePresenceUser[]): Record<string, VoicePresenceUser[]> {
  const grouped: Record<string, VoicePresenceUser[]> = {};
  for (const user of users) {
    const list = grouped[user.serverId] ?? [];
    list.push(user);
    grouped[user.serverId] = list;
  }
  return grouped;
}

export interface ProfileCardTarget {
  userId: string;
  serverId: string | null;
  x: number;
  y: number;
}

export type UpdateStatus =
  | { phase: 'waiting'; version: string }
  | { phase: 'downloading'; version: string }
  | { phase: 'installing'; version: string }
  | { phase: 'error'; message: string };

interface AppState {
  me: PublicUser | null;
  connectionStatus: ConnectionStatus;
  errorMessage: string | null;
  servers: ServerDetails[];
  activeServerId: string | null;
  activeChannelId: string | null;
  activeDmId: string | null;
  friends: FriendContact[];
  friendRequests: FriendRequest[];
  messagesByChannel: Record<string, ChatMessage[]>;
  hasMoreByChannel: Record<string, boolean>;
  loadedChannels: Record<string, boolean>;
  loadingHistoryChannelId: string | null;
  unreadChannels: Record<string, boolean>;
  mentionCounts: Record<string, number>;
  typingByChannel: Record<string, Record<string, TypingEntry>>;
  windowFocused: boolean;

  voiceStatus: VoiceStatus;
  voiceServerId: string | null;
  voiceChannelId: string | null;
  voiceChannelName: string | null;
  isMicMuted: boolean;
  isDeafened: boolean;
  isPttPressed: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  viewingScreenUserIds: string[];
  screenResolution: ScreenResolution;
  screenFps: ScreenFps;
  focusedScreenUserId: string | null;
  /** A pessoa escolheu essa tela na mão: o app não troca sozinho para outra. */
  screenFocusManual: boolean;
  screenLayout: ScreenLayout;
  voiceError: string | null;
  voiceParticipants: VoiceParticipantInfo[];
  speakingUserIds: string[];
  /** Volume da voz de cada pessoa (0 a 100), guardado entre uma chamada e outra. */
  participantVolumes: Record<string, number>;
  /** Volume do som da tela que cada pessoa compartilha (0 a 100). */
  screenAudioVolumes: Record<string, number>;
  audioInputDevices: AudioDeviceOption[];
  audioOutputDevices: AudioDeviceOption[];
  selectedAudioInputId: string;
  selectedAudioOutputId: string;
  voicePresenceByServer: Record<string, VoicePresenceUser[]>;
  incomingAssistanceRequest: AssistanceRequest | null;
  outgoingAssistanceRequest: OutgoingAssistanceRequest | null;

  gameActivity: string | null;
  updateStatus: UpdateStatus | null;
  profileCard: ProfileCardTarget | null;
  settingsOpen: boolean;

  setConnecting: () => void;
  setReconnecting: () => void;
  setSessionReady: (
    user: PublicUser,
    servers: ServerDetails[],
    voicePresence: VoicePresenceUser[],
    friends: FriendContact[],
    friendRequests: FriendRequest[],
    isReconnect: boolean,
  ) => void;
  setFriends: (friends: FriendContact[], friendRequests: FriendRequest[]) => void;
  selectDirectConversation: (conversationId: string | null) => void;
  setMe: (user: PublicUser) => void;
  setSignedOut: (message?: string | null) => void;
  upsertServer: (server: ServerDetails, select?: boolean) => void;
  removeServer: (serverId: string) => void;
  selectServer: (serverId: string) => void;
  selectChannel: (channelId: string) => void;
  markChannelRead: (channelId: string) => void;
  setLoadingHistory: (channelId: string | null) => void;
  setChannelHistory: (
    channelId: string,
    messages: ChatMessage[],
    hasMore: boolean,
    prepend: boolean,
  ) => void;
  addMessage: (message: ChatMessage) => void;
  updateMessage: (message: ChatMessage) => void;
  removeMessage: (channelId: string, messageId: string) => void;
  setTyping: (channelId: string, userId: string, nickname: string) => void;
  clearTyping: (channelId: string, userId: string) => void;
  pruneTyping: () => void;
  setWindowFocused: (focused: boolean) => void;

  setVoiceConnecting: (serverId: string, channelId: string, channelName: string) => void;
  setVoiceReconnecting: (reconnecting: boolean) => void;
  setVoiceConnected: (
    serverId: string,
    channelId: string,
    channelName: string,
    isMicMuted: boolean,
    isDeafened: boolean,
  ) => void;
  setVoiceParticipants: (participants: VoiceParticipantInfo[]) => void;
  setMicMuted: (muted: boolean) => void;
  setDeafened: (deafened: boolean) => void;
  setPttPressed: (pressed: boolean) => void;
  setCameraOn: (enabled: boolean) => void;
  setScreenSharing: (enabled: boolean) => void;
  setViewingScreenUserIds: (userIds: string[]) => void;
  setScreenQuality: (resolution: ScreenResolution, fps: ScreenFps) => void;
  setFocusedScreenUserId: (userId: string | null, manual?: boolean) => void;
  setScreenLayout: (layout: ScreenLayout) => void;
  setSpeakingUserIds: (userIds: string[]) => void;
  setParticipantVolume: (userId: string, volume: number) => void;
  setScreenAudioVolume: (userId: string, volume: number) => void;
  setAudioDevices: (inputs: AudioDeviceOption[], outputs: AudioDeviceOption[]) => void;
  setSelectedAudioInputId: (deviceId: string) => void;
  setSelectedAudioOutputId: (deviceId: string) => void;
  setServerVoicePresence: (serverId: string, users: VoicePresenceUser[]) => void;
  setIncomingAssistanceRequest: (request: AssistanceRequest | null) => void;
  clearIncomingAssistanceRequest: (requestId?: string) => void;
  setOutgoingAssistanceRequest: (request: OutgoingAssistanceRequest | null) => void;
  setOutgoingAssistanceStatus: (requestId: string, status: AssistanceStatus) => void;
  clearOutgoingAssistanceRequest: (requestId?: string) => void;
  resetAssistance: () => void;
  setVoiceError: (message: string | null) => void;
  resetVoiceState: (errorMessage?: string | null) => void;

  setGameActivity: (activity: string | null) => void;
  setUpdateStatus: (status: UpdateStatus | null) => void;
  openProfileCard: (target: ProfileCardTarget | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setError: (message: string | null) => void;
}

const savedSelection = readStoredJson<{ serverId: string | null; channelId: string | null }>(
  LAST_SELECTION_KEY,
  { serverId: null, channelId: null },
);

const emptyChatState = {
  servers: [] as ServerDetails[],
  messagesByChannel: {},
  hasMoreByChannel: {},
  loadedChannels: {},
  loadingHistoryChannelId: null,
  unreadChannels: {},
  mentionCounts: {},
  typingByChannel: {},
};

const emptyVoiceState = {
  voiceStatus: 'idle' as VoiceStatus,
  voiceServerId: null,
  voiceChannelId: null,
  voiceChannelName: null,
  isMicMuted: false,
  isDeafened: false,
  isPttPressed: false,
  isCameraOn: false,
  isScreenSharing: false,
  viewingScreenUserIds: [],
  focusedScreenUserId: null,
  screenFocusManual: false,
  voiceParticipants: [],
  speakingUserIds: [],
};

function readScreenLayout(): ScreenLayout {
  try {
    return localStorage.getItem(SCREEN_LAYOUT_KEY) === 'all' ? 'all' : 'single';
  } catch {
    return 'single';
  }
}

export const useAppStore = create<AppState>((set) => ({
  me: null,
  connectionStatus: 'signedOut',
  errorMessage: null,
  activeServerId: savedSelection.serverId,
  activeChannelId: savedSelection.channelId,
  activeDmId: null,
  friends: [],
  friendRequests: [],
  ...emptyChatState,
  windowFocused: typeof document === 'undefined' ? true : document.hasFocus(),

  ...emptyVoiceState,
  screenResolution: '1080p',
  screenFps: 60,
  screenLayout: readScreenLayout(),
  voiceError: null,
  participantVolumes: readStoredJson<Record<string, number>>(VOICE_VOLUMES_KEY, {}),
  screenAudioVolumes: readStoredJson<Record<string, number>>(SCREEN_VOLUMES_KEY, {}),
  audioInputDevices: [],
  audioOutputDevices: [],
  selectedAudioInputId: getSavedAudioInputId(),
  selectedAudioOutputId: getSavedAudioOutputId(),
  voicePresenceByServer: {},
  incomingAssistanceRequest: null,
  outgoingAssistanceRequest: null,

  gameActivity: null,
  updateStatus: null,
  profileCard: null,
  settingsOpen: false,

  setConnecting: () => set({ connectionStatus: 'connecting', errorMessage: null }),
  setReconnecting: () =>
    set((state) =>
      state.me ? { connectionStatus: 'reconnecting' } : { connectionStatus: 'connecting' },
    ),
  setSessionReady: (user, servers, voicePresence, friends, friendRequests, isReconnect) =>
    set((state) => {
      const selection = resolveSelection(servers, state.activeServerId, state.activeChannelId);
      return {
        me: user,
        connectionStatus: 'connected',
        errorMessage: null,
        servers,
        voicePresenceByServer: groupPresenceByServer(voicePresence),
        friends,
        friendRequests,
        unreadChannels: computeUnread(servers, selection.activeChannelId),
        // Depois de uma queda, o histórico em memória pode ter buracos: recarrega ao abrir.
        ...(isReconnect ? { messagesByChannel: {}, hasMoreByChannel: {}, loadedChannels: {} } : {}),
        ...selection,
      };
    }),
  setMe: (user) => set({ me: user }),
  setFriends: (friends, friendRequests) =>
    set((state) => ({
      friends,
      friendRequests,
      ...(state.activeDmId && !friends.some((friend) => friend.conversationId === state.activeDmId)
        ? { activeDmId: null }
        : {}),
    })),
  selectDirectConversation: (conversationId) =>
    set((state) => {
      if (conversationId) markChannelReadStorage(conversationId);
      const unreadChannels = { ...state.unreadChannels };
      delete unreadChannels[conversationId ?? ''];
      return { activeDmId: conversationId, unreadChannels };
    }),
  setSignedOut: (message = null) =>
    set({
      me: null,
      connectionStatus: 'signedOut',
      errorMessage: message,
      ...emptyChatState,
      activeDmId: null,
      friends: [],
      friendRequests: [],
      ...emptyVoiceState,
      voicePresenceByServer: {},
      incomingAssistanceRequest: null,
      outgoingAssistanceRequest: null,
      profileCard: null,
      settingsOpen: false,
    }),
  upsertServer: (server, select = false) =>
    set((state) => {
      const exists = state.servers.some((s) => s.id === server.id);
      // Servidor que acabou de entrar pelo convite: o histórico antigo não conta como não lido.
      if (!exists) markServersReadStorage([server]);
      const nextServers = exists
        ? state.servers.map((s) => (s.id === server.id ? server : s))
        : [...state.servers, server];
      const selection = resolveSelection(
        nextServers,
        select ? server.id : state.activeServerId,
        select ? null : state.activeChannelId,
      );
      return { servers: nextServers, ...selection };
    }),
  removeServer: (serverId) =>
    set((state) => {
      const nextServers = state.servers.filter((s) => s.id !== serverId);
      const selection = resolveSelection(
        nextServers,
        state.activeServerId === serverId ? null : state.activeServerId,
        state.activeServerId === serverId ? null : state.activeChannelId,
      );
      const nextPresence = { ...state.voicePresenceByServer };
      delete nextPresence[serverId];
      return { servers: nextServers, voicePresenceByServer: nextPresence, ...selection };
    }),
  selectServer: (serverId) =>
    set((state) => ({
      ...resolveSelection(state.servers, serverId, null),
      activeDmId: null,
    })),
  selectChannel: (channelId) =>
    set((state) => {
      const selection = resolveSelection(state.servers, state.activeServerId, channelId);
      markChannelReadStorage(channelId);
      const unreadChannels = { ...state.unreadChannels };
      const mentionCounts = { ...state.mentionCounts };
      delete unreadChannels[channelId];
      delete mentionCounts[channelId];
      return { ...selection, unreadChannels, mentionCounts };
    }),
  markChannelRead: (channelId) =>
    set((state) => {
      markChannelReadStorage(channelId);
      if (!state.unreadChannels[channelId] && !state.mentionCounts[channelId]) return state;
      const unreadChannels = { ...state.unreadChannels };
      const mentionCounts = { ...state.mentionCounts };
      delete unreadChannels[channelId];
      delete mentionCounts[channelId];
      return { unreadChannels, mentionCounts };
    }),
  setLoadingHistory: (channelId) => set({ loadingHistoryChannelId: channelId }),
  setChannelHistory: (channelId, messages, hasMore, prepend) =>
    set((state) => {
      const existing = state.messagesByChannel[channelId] ?? [];
      const nextMessages = prepend
        ? mergeUniqueMessages(messages, existing)
        : mergeUniqueMessages(messages, []);
      return {
        messagesByChannel: { ...state.messagesByChannel, [channelId]: nextMessages },
        hasMoreByChannel: { ...state.hasMoreByChannel, [channelId]: hasMore },
        loadedChannels: { ...state.loadedChannels, [channelId]: true },
        loadingHistoryChannelId:
          state.loadingHistoryChannelId === channelId ? null : state.loadingHistoryChannelId,
      };
    }),
  addMessage: (message) =>
    set((state) => {
      const existing = state.messagesByChannel[message.channelId];
      const isMine = message.authorId === state.me?.id;
      const isViewing =
        (state.activeChannelId === message.channelId || state.activeDmId === message.channelId) &&
        state.windowFocused;
      const patch: Partial<AppState> = {};

      // Só junta na lista se o canal já foi carregado; senão o histórico completo vem ao abrir.
      if (existing) {
        if (existing.some((m) => m.id === message.id)) return state;
        patch.messagesByChannel = {
          ...state.messagesByChannel,
          [message.channelId]: [...existing, message],
        };
      }

      if (isMine || isViewing) {
        markChannelReadStorage(message.channelId, message.createdAt);
      } else {
        patch.unreadChannels = { ...state.unreadChannels, [message.channelId]: true };
        if (state.me && message.mentions.includes(state.me.id)) {
          patch.mentionCounts = {
            ...state.mentionCounts,
            [message.channelId]: (state.mentionCounts[message.channelId] ?? 0) + 1,
          };
        }
      }

      // Quem mandou mensagem parou de digitar.
      const typing = state.typingByChannel[message.channelId];
      if (typing?.[message.authorId]) {
        const nextTyping = { ...typing };
        delete nextTyping[message.authorId];
        patch.typingByChannel = { ...state.typingByChannel, [message.channelId]: nextTyping };
      }

      // Atualiza a data da última mensagem do canal.
      patch.servers = state.servers.map((server) =>
        server.id !== message.serverId
          ? server
          : {
              ...server,
              channels: server.channels.map((c) =>
                c.id === message.channelId ? { ...c, lastMessageAt: message.createdAt } : c,
              ),
            },
      );
      return patch;
    }),
  updateMessage: (message) =>
    set((state) => {
      const existing = state.messagesByChannel[message.channelId];
      if (!existing) return state;
      return {
        messagesByChannel: {
          ...state.messagesByChannel,
          [message.channelId]: existing.map((m) => (m.id === message.id ? message : m)),
        },
      };
    }),
  removeMessage: (channelId, messageId) =>
    set((state) => {
      const existing = state.messagesByChannel[channelId];
      if (!existing) return state;
      return {
        messagesByChannel: {
          ...state.messagesByChannel,
          [channelId]: existing
            .filter((m) => m.id !== messageId)
            .map((m) =>
              m.replyTo && 'authorId' in m.replyTo && m.replyTo.id === messageId
                ? { ...m, replyTo: { id: messageId, deleted: true as const } }
                : m,
            ),
        },
      };
    }),
  setTyping: (channelId, userId, nickname) =>
    set((state) => ({
      typingByChannel: {
        ...state.typingByChannel,
        [channelId]: {
          ...(state.typingByChannel[channelId] ?? {}),
          [userId]: { nickname, until: Date.now() + 6000 },
        },
      },
    })),
  clearTyping: (channelId, userId) =>
    set((state) => {
      const current = state.typingByChannel[channelId];
      if (!current?.[userId]) return state;
      const next = { ...current };
      delete next[userId];
      return { typingByChannel: { ...state.typingByChannel, [channelId]: next } };
    }),
  pruneTyping: () =>
    set((state) => {
      const now = Date.now();
      let changed = false;
      const next: Record<string, Record<string, TypingEntry>> = {};
      for (const [channelId, users] of Object.entries(state.typingByChannel)) {
        const kept: Record<string, TypingEntry> = {};
        for (const [userId, entry] of Object.entries(users)) {
          if (entry.until > now) kept[userId] = entry;
          else changed = true;
        }
        next[channelId] = kept;
      }
      return changed ? { typingByChannel: next } : state;
    }),
  setWindowFocused: (focused) =>
    set((state) => {
      if (focused && state.activeChannelId) {
        markChannelReadStorage(state.activeChannelId);
        const unreadChannels = { ...state.unreadChannels };
        const mentionCounts = { ...state.mentionCounts };
        delete unreadChannels[state.activeChannelId];
        delete mentionCounts[state.activeChannelId];
        return { windowFocused: true, unreadChannels, mentionCounts };
      }
      return { windowFocused: focused };
    }),

  setVoiceConnecting: (serverId, channelId, channelName) =>
    set({
      voiceStatus: 'connecting',
      voiceServerId: serverId,
      voiceChannelId: channelId,
      voiceChannelName: channelName,
      voiceError: null,
    }),
  setVoiceReconnecting: (reconnecting) =>
    set((state) =>
      state.voiceStatus === 'idle'
        ? state
        : { voiceStatus: reconnecting ? 'reconnecting' : 'connected' },
    ),
  setVoiceConnected: (serverId, channelId, channelName, isMicMuted, isDeafened) =>
    set({
      voiceStatus: 'connected',
      voiceServerId: serverId,
      voiceChannelId: channelId,
      voiceChannelName: channelName,
      isMicMuted,
      isDeafened,
    }),
  setVoiceParticipants: (participants) => set({ voiceParticipants: participants }),
  setMicMuted: (muted) => set({ isMicMuted: muted }),
  setDeafened: (deafened) => set({ isDeafened: deafened }),
  setPttPressed: (pressed) => set({ isPttPressed: pressed }),
  setCameraOn: (enabled) => set({ isCameraOn: enabled }),
  setScreenSharing: (enabled) => set({ isScreenSharing: enabled }),
  setViewingScreenUserIds: (viewingScreenUserIds) => set({ viewingScreenUserIds }),
  setScreenQuality: (screenResolution, screenFps) => set({ screenResolution, screenFps }),
  setFocusedScreenUserId: (focusedScreenUserId, manual = false) =>
    set({ focusedScreenUserId, screenFocusManual: focusedScreenUserId !== null && manual }),
  setScreenLayout: (screenLayout) => {
    try {
      localStorage.setItem(SCREEN_LAYOUT_KEY, screenLayout);
    } catch {
      // Ignora: vale só nesta sessão.
    }
    set({ screenLayout });
  },
  setSpeakingUserIds: (userIds) => set({ speakingUserIds: userIds }),
  setParticipantVolume: (userId, volume) =>
    set((state) => {
      const participantVolumes = { ...state.participantVolumes, [userId]: volume };
      writeStoredJson(VOICE_VOLUMES_KEY, participantVolumes);
      return { participantVolumes };
    }),
  setScreenAudioVolume: (userId, volume) =>
    set((state) => {
      const screenAudioVolumes = { ...state.screenAudioVolumes, [userId]: volume };
      writeStoredJson(SCREEN_VOLUMES_KEY, screenAudioVolumes);
      return { screenAudioVolumes };
    }),
  setAudioDevices: (inputs, outputs) =>
    set({ audioInputDevices: inputs, audioOutputDevices: outputs }),
  setSelectedAudioInputId: (deviceId) => set({ selectedAudioInputId: deviceId }),
  setSelectedAudioOutputId: (deviceId) => set({ selectedAudioOutputId: deviceId }),
  setServerVoicePresence: (serverId, users) =>
    set((state) => ({
      voicePresenceByServer: { ...state.voicePresenceByServer, [serverId]: users },
    })),
  setIncomingAssistanceRequest: (incomingAssistanceRequest) => set({ incomingAssistanceRequest }),
  clearIncomingAssistanceRequest: (requestId) =>
    set((state) =>
      !requestId || state.incomingAssistanceRequest?.requestId === requestId
        ? { incomingAssistanceRequest: null }
        : state,
    ),
  setOutgoingAssistanceRequest: (outgoingAssistanceRequest) => set({ outgoingAssistanceRequest }),
  setOutgoingAssistanceStatus: (requestId, status) =>
    set((state) =>
      state.outgoingAssistanceRequest?.requestId === requestId
        ? { outgoingAssistanceRequest: { ...state.outgoingAssistanceRequest, status } }
        : state,
    ),
  clearOutgoingAssistanceRequest: (requestId) =>
    set((state) =>
      !requestId || state.outgoingAssistanceRequest?.requestId === requestId
        ? { outgoingAssistanceRequest: null }
        : state,
    ),
  resetAssistance: () => set({ incomingAssistanceRequest: null, outgoingAssistanceRequest: null }),
  setVoiceError: (message) => set({ voiceError: message }),
  resetVoiceState: (errorMessage = null) => set({ ...emptyVoiceState, voiceError: errorMessage }),

  setGameActivity: (gameActivity) => set({ gameActivity }),
  setUpdateStatus: (updateStatus) => set({ updateStatus }),
  openProfileCard: (profileCard) => set({ profileCard }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setError: (errorMessage) => set({ errorMessage }),
}));
