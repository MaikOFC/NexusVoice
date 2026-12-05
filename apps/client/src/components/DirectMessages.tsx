import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  LIMITS,
  type ChatMessage,
  type FriendContact,
  type MessageAttachment,
  type PublicUser,
} from '@nexusvoice/shared';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  MessageCircle,
  Search,
  SendHorizontal,
  UserPlus,
  X,
} from 'lucide-react';
import { uploadAttachment } from '../lib/api';
import { renderMarkdown } from '../lib/markdown';
import {
  loadDirectMessages,
  respondToFriendRequest,
  searchUsers,
  sendDirectMessage,
  sendFriendRequest,
} from '../services/socket';
import { useAppStore } from '../store/useAppStore';
import { Avatar } from './Avatar';
import { AttachmentList, InlineImages, inlineImageUrls, formatBytes } from './chat/MessageMedia';

interface PendingUpload {
  id: string;
  file: File;
  progress: number;
  attachment: MessageAttachment | null;
  error: string | null;
  cancel: () => void;
}

const EMPTY_MESSAGES: ChatMessage[] = [];

function DirectMessageComposer({ conversationId }: { conversationId: string }) {
  const [content, setContent] = useState('');
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;

  useEffect(
    () => () => {
      uploadsRef.current.forEach((upload) => upload.cancel());
    },
    [conversationId],
  );

  function addFiles(files: File[]): void {
    setError(null);
    const room = LIMITS.attachmentsPerMessage - uploads.length;
    if (room <= 0) {
      setError(`Máximo de ${LIMITS.attachmentsPerMessage} arquivos por mensagem.`);
      return;
    }
    for (const file of files.slice(0, room)) {
      if (file.size > LIMITS.attachmentMaxBytes) {
        setError(`"${file.name}" passa do limite de ${formatBytes(LIMITS.attachmentMaxBytes)}.`);
        continue;
      }
      const id = crypto.randomUUID();
      const { promise, cancel } = uploadAttachment(file, (progress) =>
        setUploads((current) =>
          current.map((upload) => (upload.id === id ? { ...upload, progress } : upload)),
        ),
      );
      setUploads((current) => [
        ...current,
        { id, file, progress: 0, attachment: null, error: null, cancel },
      ]);
      void promise.then((result) =>
        setUploads((current) =>
          current.map((upload) =>
            upload.id === id
              ? {
                  ...upload,
                  progress: 1,
                  attachment: result.data ?? null,
                  error: result.ok ? null : (result.error ?? 'Não foi possível enviar o arquivo.'),
                }
              : upload,
          ),
        ),
      );
    }
  }

  const uploading = uploads.some((upload) => !upload.attachment && !upload.error);
  const attachments = uploads.flatMap((upload) => (upload.attachment ? [upload.attachment] : []));

  async function submit(): Promise<void> {
    const text = content.trim();
    if (sending || uploading || (!text && attachments.length === 0)) return;
    if (text.length > LIMITS.messageMax) {
      setError(`A mensagem passa de ${LIMITS.messageMax} caracteres.`);
      return;
    }
    setSending(true);
    const result = await sendDirectMessage(
      conversationId,
      content,
      attachments.map((attachment) => attachment.id),
    );
    setSending(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível enviar a mensagem.');
      return;
    }
    setContent('');
    setUploads([]);
    setError(null);
    textareaRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <div className="shrink-0 px-3 pb-3 sm:px-4 sm:pb-4">
      {error && (
        <div
          role="alert"
          className="mb-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      )}
      {uploads.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {uploads.map((upload) => (
            <div
              key={upload.id}
              className="relative w-36 rounded-lg border border-line bg-ink-850 p-2 pr-7 text-[11px]"
            >
              <div className="truncate font-semibold text-fg">{upload.file.name}</div>
              <div className="text-fg-faint">{formatBytes(upload.file.size)}</div>
              {upload.error ? (
                <div className="mt-1 text-danger">{upload.error}</div>
              ) : (
                <div className="mt-1 h-1 overflow-hidden rounded bg-ink-700">
                  <div
                    className="h-full bg-brand"
                    style={{ width: `${Math.round(upload.progress * 100)}%` }}
                  />
                </div>
              )}
              <button
                type="button"
                aria-label={`Remover ${upload.file.name}`}
                title="Remover"
                onClick={() => {
                  upload.cancel();
                  setUploads((current) => current.filter((entry) => entry.id !== upload.id));
                }}
                className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded text-fg-muted hover:bg-ink-700 hover:text-fg"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2 rounded-[14px] border border-line bg-ink-750 p-2 focus-within:border-nexus-400/50">
        <button
          type="button"
          title="Anexar imagem ou GIF"
          aria-label="Anexar imagem ou GIF"
          onClick={() => inputRef.current?.click()}
          className="mb-0.5 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-soft hover:bg-ink-700 hover:text-fg sm:h-8 sm:w-8"
        >
          <ImagePlus size={18} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,.gif"
          className="hidden"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={onKeyDown}
          rows={Math.min(6, Math.max(1, content.split('\n').length))}
          maxLength={LIMITS.messageMax}
          placeholder="Envie uma mensagem..."
          className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-1 py-1.5 text-base text-fg outline-none placeholder-fg-faint sm:min-h-[34px] sm:text-sm"
        />
        <button
          type="button"
          title="Enviar mensagem"
          aria-label="Enviar mensagem"
          disabled={sending || uploading || (!content.trim() && attachments.length === 0)}
          onClick={() => void submit()}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-brand text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:h-[34px] sm:w-[34px]"
        >
          <SendHorizontal size={17} aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 px-2 text-[10px] text-fg-faint">
        Enter para enviar · Shift + Enter para nova linha
      </p>
    </div>
  );
}

function Conversation({
  friend,
  messages,
  isLoaded,
  onBackToList,
}: {
  friend: FriendContact;
  messages: ChatMessage[];
  isLoaded: boolean;
  onBackToList: () => void;
}) {
  const me = useAppStore((state) => state.me);
  const hasMore = useAppStore((state) => state.hasMoreByChannel[friend.conversationId] ?? false);
  const isLoading = useAppStore((state) => state.loadingHistoryChannelId === friend.conversationId);
  const markChannelRead = useAppStore((state) => state.markChannelRead);
  const listRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const oldHeight = useRef<number | null>(null);

  useEffect(() => {
    if (!isLoaded) void loadDirectMessages(friend.conversationId);
  }, [friend.conversationId, isLoaded]);

  useEffect(() => {
    markChannelRead(friend.conversationId);
  }, [friend.conversationId, messages.length, markChannelRead]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    if (oldHeight.current !== null) {
      container.scrollTop += container.scrollHeight - oldHeight.current;
      oldHeight.current = null;
    } else if (stickToBottom.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  async function loadOlder(): Promise<void> {
    if (!hasMore || isLoading || messages.length === 0) return;
    const container = listRef.current;
    if (container) oldHeight.current = container.scrollHeight;
    stickToBottom.current = false;
    await loadDirectMessages(friend.conversationId, messages[0]?.id);
  }

  function onScroll(): void {
    const container = listRef.current;
    if (!container) return;
    stickToBottom.current =
      container.scrollHeight - container.scrollTop - container.clientHeight < 80;
    if (container.scrollTop < 24 && hasMore && !isLoading) void loadOlder();
  }

  return (
    <>
      <header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-line px-2.5 sm:gap-3 sm:px-5">
        <button
          type="button"
          onClick={onBackToList}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-fg-soft hover:bg-ink-700 hover:text-fg md:hidden"
          aria-label="Voltar à lista de conversas"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <Avatar url={friend.avatarUrl} name={friend.displayName} size={34} />
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-fg">{friend.displayName}</div>
          <div className="truncate text-xs text-fg-muted">@{friend.username}</div>
        </div>
      </header>
      <div
        ref={listRef}
        onScroll={onScroll}
        className="chat-message-list min-h-0 flex-1 overflow-y-auto py-4"
      >
        {hasMore && (
          <div className="mb-3 text-center">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadOlder()}
              className="cursor-pointer rounded-full border border-line bg-ink-750 px-3 py-1.5 text-xs text-fg-soft hover:bg-ink-700 disabled:opacity-50"
            >
              {isLoading ? 'Carregando...' : 'Carregar mensagens antigas'}
            </button>
          </div>
        )}
        {!isLoaded && (
          <div className="py-8 text-center text-xs text-fg-muted">Carregando mensagens...</div>
        )}
        {isLoaded && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <Avatar url={friend.avatarUrl} name={friend.displayName} size={68} />
            <h2 className="mt-4 text-xl font-bold text-fg">{friend.displayName}</h2>
            <p className="mt-1 text-sm text-fg-muted">Esta é sua conversa pessoal. Diga oi!</p>
          </div>
        )}
        {messages.map((message) => {
          const mine = message.authorId === me?.id;
          return (
            <article
              key={message.id}
              className={`flex gap-2 px-3 py-2 sm:gap-3 sm:px-5 ${mine ? 'flex-row-reverse' : ''}`}
            >
              <Avatar
                url={mine ? me?.avatarUrl : friend.avatarUrl}
                name={message.authorNickname}
                size={32}
              />
              <div className={`min-w-0 max-w-[78%] ${mine ? 'text-right' : ''}`}>
                <div className={`mb-1 flex items-baseline gap-2 ${mine ? 'justify-end' : ''}`}>
                  <span className="text-xs font-semibold text-fg-soft">
                    {mine ? 'Você' : friend.displayName}
                  </span>
                  <time className="text-[10px] text-fg-faint">
                    {new Date(message.createdAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
                <div className="break-words whitespace-pre-wrap text-left text-sm leading-relaxed text-fg-soft">
                  {renderMarkdown(message.content, { resolveMention: () => null })}
                </div>
                <div className={mine ? 'text-left' : ''}>
                  <AttachmentList attachments={message.attachments} />
                  <InlineImages urls={inlineImageUrls(message.content)} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <DirectMessageComposer key={friend.conversationId} conversationId={friend.conversationId} />
    </>
  );
}

export function DirectMessages() {
  const friends = useAppStore((state) => state.friends);
  const friendRequests = useAppStore((state) => state.friendRequests);
  const activeDmId = useAppStore((state) => state.activeDmId);
  const messages = useAppStore((state) =>
    activeDmId ? (state.messagesByChannel[activeDmId] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES,
  );
  const loaded = useAppStore((state) =>
    activeDmId ? (state.loadedChannels[activeDmId] ?? false) : false,
  );
  const unread = useAppStore((state) => state.unreadChannels);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const selectConversation = useAppStore((state) => state.selectDirectConversation);

  const selectedFriend = useMemo(
    () => friends.find((friend) => friend.conversationId === activeDmId) ?? null,
    [friends, activeDmId],
  );
  const incomingRequests = friendRequests.filter((request) => request.direction === 'incoming');
  const outgoingIds = new Set(
    friendRequests
      .filter((request) => request.direction === 'outgoing')
      .map((request) => request.user.id),
  );

  async function handleSearch(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSearching(true);
    setHasSearched(true);
    setActionError(null);
    const result = await searchUsers(query);
    setSearching(false);
    if (!result.ok) {
      setActionError(result.error ?? 'Não foi possível pesquisar usuários.');
      setResults([]);
      return;
    }
    setResults(result.data ?? []);
  }

  async function handleRequest(user: PublicUser): Promise<void> {
    setPendingUserId(user.id);
    setActionError(null);
    const result = await sendFriendRequest(user.username);
    setPendingUserId(null);
    if (!result.ok) setActionError(result.error ?? 'Não foi possível enviar o pedido.');
    else {
      setQuery('');
      setResults([]);
      setHasSearched(false);
    }
  }

  async function handleResponse(userId: string, accept: boolean): Promise<void> {
    setPendingUserId(userId);
    setActionError(null);
    const result = await respondToFriendRequest(userId, accept);
    setPendingUserId(null);
    if (!result.ok) setActionError(result.error ?? 'Não foi possível responder ao pedido.');
  }

  const friendById = useMemo(
    () => new Map(friends.map((friend) => [friend.id, friend])),
    [friends],
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <aside
        className={`${
          selectedFriend ? 'hidden md:flex' : 'flex'
        } w-full min-w-0 shrink-0 flex-col border-r border-line bg-ink-850/55 md:w-[290px]`}
      >
        <div className="border-b border-line px-4 py-4">
          <h1 className="flex items-center gap-2 text-base font-bold text-fg">
            <MessageCircle size={18} className="text-nexus-300" aria-hidden="true" />
            Mensagens
          </h1>
          <form onSubmit={(event) => void handleSearch(event)} className="mt-3 flex gap-2">
            <label className="relative min-w-0 flex-1">
              <Search
                size={14}
                className="absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-faint"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setResults([]);
                  setHasSearched(false);
                }}
                placeholder="Buscar por usuário"
                maxLength={LIMITS.usernameMax}
                className="h-11 w-full rounded-lg border border-line bg-ink-900 pr-2 pl-8 text-xs text-fg outline-none placeholder-fg-faint focus:border-nexus-400/60 sm:h-9"
              />
            </label>
            <button
              type="submit"
              disabled={searching || query.trim().length < 2}
              title="Buscar usuários"
              aria-label="Buscar usuários"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-ink-700 text-fg-soft hover:bg-ink-600 disabled:opacity-50 sm:h-9 sm:w-9"
            >
              <UserPlus size={16} aria-hidden="true" />
            </button>
          </form>
          {actionError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {actionError}
            </p>
          )}
          {results.length > 0 && (
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-line bg-ink-900 p-1">
              {results.map((user) => {
                const requested = outgoingIds.has(user.id);
                return (
                  <div key={user.id} className="flex items-center gap-2 rounded-md p-1.5">
                    <Avatar url={user.avatarUrl} name={user.displayName} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-fg">
                        {user.displayName}
                      </div>
                      <div className="truncate text-[10px] text-fg-muted">@{user.username}</div>
                    </div>
                    <button
                      type="button"
                      disabled={requested || pendingUserId === user.id}
                      onClick={() => void handleRequest(user)}
                      className="cursor-pointer rounded-md bg-brand/15 px-2 py-1 text-[10px] font-semibold text-nexus-300 hover:bg-brand/25 disabled:cursor-default disabled:opacity-60"
                    >
                      {requested ? 'Enviado' : 'Adicionar'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {searching && <p className="mt-2 text-[11px] text-fg-muted">Pesquisando...</p>}
          {!searching && hasSearched && results.length === 0 && !actionError && (
            <p className="mt-2 text-[11px] text-fg-muted">Nenhum usuário disponível.</p>
          )}
        </div>

        {incomingRequests.length > 0 && (
          <section className="border-b border-line px-3 py-3">
            <h2 className="mb-2 text-[10px] font-bold tracking-wider text-fg-faint uppercase">
              Pedidos recebidos · {incomingRequests.length}
            </h2>
            <div className="space-y-1">
              {incomingRequests.map(({ user }) => (
                <div
                  key={user.id}
                  className="flex items-center gap-2 rounded-lg bg-ink-800 px-2 py-2"
                >
                  <Avatar url={user.avatarUrl} name={user.displayName} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-fg">{user.displayName}</div>
                    <div className="truncate text-[10px] text-fg-muted">@{user.username}</div>
                  </div>
                  <button
                    type="button"
                    title="Aceitar pedido"
                    aria-label={`Aceitar pedido de ${user.displayName}`}
                    disabled={pendingUserId === user.id}
                    onClick={() => void handleResponse(user.id, true)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-live hover:bg-live/10 disabled:opacity-50"
                  >
                    <Check size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Recusar pedido"
                    aria-label={`Recusar pedido de ${user.displayName}`}
                    disabled={pendingUserId === user.id}
                    onClick={() => void handleResponse(user.id, false)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-danger hover:bg-danger/10 disabled:opacity-50"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
          <h2 className="px-2 pb-2 text-[10px] font-bold tracking-wider text-fg-faint uppercase">
            Amigos · {friends.length}
          </h2>
          {friends.length === 0 ? (
            <p className="px-2 py-3 text-xs leading-relaxed text-fg-muted">
              Pesquise pelo nome de usuário acima para adicionar amigos.
            </p>
          ) : (
            friends.map((friend) => (
              <FriendButton
                key={friend.id}
                friend={friend}
                selected={friend.conversationId === activeDmId}
                unread={Boolean(unread[friend.conversationId])}
                onClick={() => selectConversation(friend.conversationId)}
              />
            ))
          )}
          {friendRequests.some((request) => request.direction === 'outgoing') && (
            <div className="mt-4 border-t border-line pt-3">
              <h2 className="px-2 pb-2 text-[10px] font-bold tracking-wider text-fg-faint uppercase">
                Pedidos enviados
              </h2>
              {friendRequests
                .filter((request) => request.direction === 'outgoing')
                .map(({ user }) => (
                  <div
                    key={user.id}
                    className="flex items-center gap-2 px-2 py-2 text-xs text-fg-muted"
                  >
                    <Avatar url={user.avatarUrl} name={user.displayName} size={26} />
                    <span className="min-w-0 flex-1 truncate">{user.displayName}</span>
                    <span className="text-[10px]">Pendente</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </aside>

      <main className={`${selectedFriend ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {selectedFriend ? (
          <Conversation
            friend={selectedFriend}
            messages={messages}
            isLoaded={loaded}
            onBackToList={() => selectConversation(null)}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-nexus-400/20 bg-nexus-500/10 text-nexus-300">
              <MessageCircle size={30} aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-fg">Converse em particular</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-fg-muted">
              Adicione amigos e envie mensagens, imagens e GIFs sem precisar entrar em um servidor.
            </p>
            {friendById.size > 0 && (
              <p className="mt-3 text-xs text-fg-faint">
                Selecione um amigo na lista para abrir a conversa.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function FriendButton({
  friend,
  selected,
  unread,
  onClick,
}: {
  friend: FriendContact;
  selected: boolean;
  unread: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left transition ${
        selected ? 'bg-nexus-500/15 text-fg' : 'text-fg-soft hover:bg-ink-750 hover:text-fg'
      }`}
    >
      <Avatar url={friend.avatarUrl} name={friend.displayName} size={34} />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-xs ${unread ? 'font-bold text-fg' : 'font-semibold'}`}>
          {friend.displayName}
        </div>
        <div className="truncate text-[10px] text-fg-muted">@{friend.username}</div>
      </div>
      {unread && <span className="h-2 w-2 rounded-full bg-nexus-300" aria-label="Não lida" />}
    </button>
  );
}
