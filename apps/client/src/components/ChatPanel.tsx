import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import type { Channel, ChatMessage, ServerDetails } from '@nexusvoice/shared';
import { Hash, Paperclip } from 'lucide-react';
import type { MarkdownContext } from '../lib/markdown';
import { loadChannelMessages } from '../services/socket';
import { useAppStore } from '../store/useAppStore';
import { Composer, type ComposerHandle } from './chat/Composer';
import { MessageItem } from './chat/MessageItem';

const EMPTY_MESSAGES: ChatMessage[] = [];
const GROUP_WINDOW_MS = 7 * 60 * 1000;

function dayKey(iso: string): string {
  return new Date(iso).toDateString();
}

function formatDay(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Hoje';
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function TypingIndicator({ channelId, myId }: { channelId: string; myId: string }) {
  const typing = useAppStore((s) => s.typingByChannel[channelId]);
  const names = Object.entries(typing ?? {})
    .filter(([userId, entry]) => userId !== myId && entry.until > Date.now())
    .map(([, entry]) => entry.nickname);

  let text = '';
  if (names.length === 1) text = `${names[0]} está digitando...`;
  else if (names.length === 2) text = `${names[0]} e ${names[1]} estão digitando...`;
  else if (names.length > 2) text = 'Várias pessoas estão digitando...';

  return (
    <div className="flex h-[22px] items-center gap-1.5 px-5 text-[11px] text-fg-muted">
      {text && (
        <>
          <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
            <i className="h-1 w-1 animate-pulse rounded-full bg-fg-muted" />
            <i className="h-1 w-1 animate-pulse rounded-full bg-fg-muted [animation-delay:200ms]" />
            <i className="h-1 w-1 animate-pulse rounded-full bg-fg-muted [animation-delay:400ms]" />
          </span>
          <span className="truncate">{text}</span>
        </>
      )}
    </div>
  );
}

interface ChatPanelProps {
  channel: Channel;
  server: ServerDetails;
}

export function ChatPanel({ channel, server }: ChatPanelProps) {
  const me = useAppStore((s) => s.me);
  const messages = useAppStore((s) => s.messagesByChannel[channel.id] ?? EMPTY_MESSAGES);
  const hasMore = useAppStore((s) => s.hasMoreByChannel[channel.id] ?? false);
  const isLoaded = useAppStore((s) => s.loadedChannels[channel.id] ?? false);
  const isLoadingHistory = useAppStore((s) => s.loadingHistoryChannelId === channel.id);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const markChannelRead = useAppStore((s) => s.markChannelRead);

  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<ComposerHandle | null>(null);
  const stickToBottomRef = useRef(true);
  const prevScrollHeightRef = useRef<number | null>(null);

  const myId = me?.id ?? '';
  const isOwner = server.ownerId === myId;
  const membersById = useMemo(
    () => new Map(server.members.map((m) => [m.id, m])),
    [server.members],
  );

  const markdown = useMemo<MarkdownContext>(() => {
    const byUsername = new Map(server.members.map((m) => [m.username.toLowerCase(), m]));
    return {
      resolveMention: (username) => {
        const member = byUsername.get(username.toLowerCase());
        return member ? { displayName: member.displayName, isMe: member.id === myId } : null;
      },
    };
  }, [server.members, myId]);

  // Carrega as mensagens mais recentes ao abrir um canal ainda não carregado (ou depois de reconectar).
  useEffect(() => {
    setReplyTo(null);
    setEditingId(null);
    stickToBottomRef.current = true;
    prevScrollHeightRef.current = null;
    if (!isLoaded && connectionStatus === 'connected') {
      void loadChannelMessages(channel.id);
    }
  }, [channel.id, isLoaded, connectionStatus]);

  const windowFocused = useAppStore((s) => s.windowFocused);
  useEffect(() => {
    if (windowFocused) markChannelRead(channel.id);
  }, [channel.id, messages.length, windowFocused, markChannelRead]);

  const keepBottom = useCallback(() => {
    const container = listRef.current;
    if (container && stickToBottomRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  // Ajusta o scroll após atualizar a lista (mantém posição ao carregar antigas ou desce nas novas).
  useLayoutEffect(() => {
    const container = listRef.current;
    if (!container) return;
    if (prevScrollHeightRef.current !== null) {
      container.scrollTop += container.scrollHeight - prevScrollHeightRef.current;
      prevScrollHeightRef.current = null;
      return;
    }
    keepBottom();
  }, [messages, channel.id, keepBottom]);

  async function handleLoadOlder(): Promise<void> {
    if (isLoadingHistory || !hasMore || messages.length === 0) return;
    const oldest = messages[0];
    if (!oldest) return;
    const container = listRef.current;
    if (container) prevScrollHeightRef.current = container.scrollHeight;
    stickToBottomRef.current = false;
    await loadChannelMessages(channel.id, oldest.id);
  }

  function handleScroll(): void {
    const container = listRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
    if (container.scrollTop <= 32 && hasMore && !isLoadingHistory) {
      void handleLoadOlder();
    }
  }

  const jumpTo = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-1', 'ring-nexus-400/70', 'bg-nexus-500/10');
    setTimeout(() => el.classList.remove('ring-1', 'ring-nexus-400/70', 'bg-nexus-500/10'), 1600);
  }, []);

  const handleReply = useCallback((message: ChatMessage) => {
    setEditingId(null);
    setReplyTo(message);
  }, []);

  const handleStartEdit = useCallback((messageId: string | null) => {
    setEditingId(messageId);
    if (!messageId) composerRef.current?.focus();
  }, []);

  function editLastOwnMessage(): void {
    const last = [...messages].reverse().find((m) => m.authorId === myId);
    if (last) setEditingId(last.id);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) composerRef.current?.addFiles(files);
  }

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="chat-message-list flex-1 overflow-y-auto pt-4 pb-2"
      >
        {hasMore && (
          <div className="flex justify-center pb-3">
            <button
              type="button"
              disabled={isLoadingHistory}
              onClick={() => void handleLoadOlder()}
              className="cursor-pointer rounded-full border border-line bg-ink-750 px-3.5 py-1.5 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:border-line-strong hover:bg-ink-700 hover:text-fg disabled:opacity-50"
            >
              {isLoadingHistory
                ? 'Carregando mensagens antigas...'
                : 'Carregar mensagens mais antigas'}
            </button>
          </div>
        )}

        {!hasMore && isLoaded && (
          <div className="mx-5 mb-3 border-b border-line pb-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-nexus-400/20 bg-linear-to-br from-nexus-500/20 via-ink-750 to-aqua-400/10 text-nexus-300 shadow-panel">
              <Hash size={28} aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-fg">
              Bem-vindo a #{channel.name}!
            </h2>
            <p className="mt-1 text-sm text-fg-muted">Este é o começo do canal.</p>
          </div>
        )}

        {!isLoaded && (
          <div className="py-8 text-center text-xs text-fg-muted">Carregando mensagens...</div>
        )}

        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
          const compact =
            !newDay &&
            !message.replyTo &&
            previous?.authorId === message.authorId &&
            new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() <
              GROUP_WINDOW_MS;
          const replyAuthor =
            message.replyTo && !('deleted' in message.replyTo)
              ? membersById.get(message.replyTo.authorId)
              : undefined;

          return (
            <div key={message.id}>
              {newDay && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-full border border-line bg-ink-750 px-3 py-0.5 text-[11px] font-bold text-fg-muted">
                    {formatDay(message.createdAt)}
                  </span>
                </div>
              )}
              <MessageItem
                message={message}
                compact={compact}
                author={membersById.get(message.authorId)}
                replyAuthor={replyAuthor}
                myId={myId}
                canDelete={message.authorId === myId || isOwner}
                isEditing={editingId === message.id}
                serverId={server.id}
                markdown={markdown}
                onReply={handleReply}
                onStartEdit={handleStartEdit}
                onJumpTo={jumpTo}
                onMediaLoad={keepBottom}
              />
            </div>
          );
        })}
      </div>

      <Composer
        ref={composerRef}
        channel={channel}
        members={server.members}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSent={() => {
          stickToBottomRef.current = true;
          keepBottom();
        }}
        onEditLast={editLastOwnMessage}
      />
      <TypingIndicator channelId={channel.id} myId={myId} />

      {dragging && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-nexus-400 bg-nexus-500/10 text-sm font-semibold text-nexus-300 backdrop-blur-[2px]">
          <Paperclip size={18} aria-hidden="true" />
          <span>Solte para anexar em #{channel.name}</span>
        </div>
      )}
    </div>
  );
}
