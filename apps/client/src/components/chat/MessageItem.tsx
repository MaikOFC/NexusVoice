import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { LIMITS, type ChatMessage, type ServerMember } from '@nexusvoice/shared';
import { Pencil, Reply, Trash2 } from 'lucide-react';
import { renderMarkdown, type MarkdownContext } from '../../lib/markdown';
import { deleteTextMessage, editTextMessage } from '../../services/socket';
import { Avatar } from '../Avatar';
import { openProfileAt } from '../ProfileCard';
import { AttachmentList, InlineImages, LinkPreviewList, inlineImageUrls } from './MessageMedia';

function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatFullDate(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('pt-BR');
}

interface MessageItemProps {
  message: ChatMessage;
  compact: boolean;
  author: ServerMember | undefined;
  replyAuthor?: ServerMember | undefined;
  myId: string;
  canDelete: boolean;
  isEditing: boolean;
  serverId: string;
  markdown: MarkdownContext;
  onReply: (message: ChatMessage) => void;
  onStartEdit: (messageId: string | null) => void;
  onJumpTo: (messageId: string) => void;
  onMediaLoad: () => void;
}

function MessageItemBase({
  message,
  compact,
  author,
  replyAuthor,
  myId,
  canDelete,
  isEditing,
  serverId,
  markdown,
  onReply,
  onStartEdit,
  onJumpTo,
  onMediaLoad,
}: MessageItemProps) {
  const [hovered, setHovered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);
  const [editError, setEditError] = useState<string | null>(null);
  const editRef = useRef<HTMLTextAreaElement | null>(null);

  const isMine = message.authorId === myId;
  const mentionsMe = message.mentions.includes(myId);
  const name = author?.displayName ?? message.authorNickname;
  const imageUrls = inlineImageUrls(message.content);

  useEffect(() => {
    if (isEditing) {
      setEditDraft(message.content);
      setEditError(null);
    }
  }, [isEditing, message.content]);

  // Foco imediato (sem esperar o próximo quadro) para a primeira tecla já cair na edição.
  useLayoutEffect(() => {
    const el = editRef.current;
    if (isEditing && el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [isEditing]);

  async function saveEdit(): Promise<void> {
    const result = await editTextMessage(message.id, editDraft);
    if (!result.ok) {
      setEditError(result.error ?? 'Não foi possível editar.');
      return;
    }
    onStartEdit(null);
  }

  function handleEditKey(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      onStartEdit(null);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void saveEdit();
    }
  }

  async function handleDelete(skipConfirm: boolean): Promise<void> {
    if (!skipConfirm && !confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setConfirmDelete(false);
    await deleteTextMessage(message);
  }

  const openProfile = (event: MouseEvent): void => openProfileAt(message.authorId, serverId, event);

  return (
    <div
      id={`msg-${message.id}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setConfirmDelete(false);
      }}
      className={`group relative px-5 transition duration-150 ease-out ${
        compact ? 'py-0.5' : 'mt-2.5 pt-1.5 pb-1'
      } ${
        mentionsMe
          ? 'bg-warn/[0.06] shadow-[inset_3px_0_0_var(--color-warn)] hover:bg-warn/[0.09]'
          : 'hover:bg-white/[0.025]'
      }`}
    >
      {message.replyTo && (
        <button
          type="button"
          onClick={() => message.replyTo && onJumpTo(message.replyTo.id)}
          className="mb-1 flex max-w-full cursor-pointer items-center gap-1.5 pl-[18px] text-left text-xs text-fg-muted transition duration-150 ease-out hover:text-fg-soft"
        >
          <span
            aria-hidden="true"
            className="mt-1.5 h-[10px] w-[26px] shrink-0 rounded-tl-md border-t-2 border-l-2 border-ink-600"
          />
          {'deleted' in message.replyTo ? (
            <span className="italic">Mensagem original apagada</span>
          ) : (
            <>
              <Avatar
                url={replyAuthor?.avatarUrl}
                name={message.replyTo.authorNickname}
                size={16}
              />
              <span className="shrink-0 font-semibold text-fg-soft">
                {message.replyTo.authorNickname}
              </span>
              <span className="truncate">{message.replyTo.content || 'Anexo'}</span>
            </>
          )}
        </button>
      )}

      <div className="flex gap-3">
        <div className="w-10 shrink-0">
          {!compact ? (
            <button type="button" onClick={openProfile} className="cursor-pointer rounded-full">
              <Avatar url={author?.avatarUrl} name={name} size={40} animate={hovered} />
            </button>
          ) : (
            <span className="invisible block pt-1 text-right text-[10px] text-fg-faint tabular-nums group-hover:visible">
              {formatTime(message.createdAt)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {!compact && (
            <div className="flex items-baseline gap-2">
              <button
                type="button"
                onClick={openProfile}
                className={`cursor-pointer text-sm font-bold hover:underline ${
                  isMine ? 'text-nexus-300' : 'text-fg'
                }`}
              >
                {name}
              </button>
              <span
                className="text-[11px] text-fg-faint tabular-nums"
                title={formatFullDate(message.createdAt)}
              >
                {formatTime(message.createdAt)}
              </span>
            </div>
          )}

          {isEditing ? (
            <div className="mt-1">
              <textarea
                ref={editRef}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={handleEditKey}
                maxLength={LIMITS.messageMax}
                rows={Math.min(8, Math.max(1, editDraft.split('\n').length))}
                className="w-full resize-none rounded-lg border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20"
              />
              <div className="mt-1 text-[11px] text-fg-muted">
                Esc para cancelar · Enter para salvar
                {editError && <span className="ml-2 text-danger">{editError}</span>}
              </div>
            </div>
          ) : (
            message.content && (
              <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-soft">
                {renderMarkdown(message.content, markdown)}
                {message.editedAt && (
                  <span
                    className="ml-1.5 text-[10px] text-fg-faint"
                    title={formatFullDate(message.editedAt)}
                  >
                    (editado)
                  </span>
                )}
              </div>
            )
          )}

          <AttachmentList attachments={message.attachments} onMediaLoad={onMediaLoad} />
          <InlineImages urls={imageUrls} onMediaLoad={onMediaLoad} />
          <LinkPreviewList previews={message.linkPreviews} skipUrls={imageUrls} />
        </div>
      </div>

      {hovered && !isEditing && (
        <div className="absolute -top-3.5 right-4 flex items-center gap-0.5 rounded-[10px] border border-line-strong bg-ink-850 p-0.5 shadow-pop">
          <button
            type="button"
            title="Responder"
            aria-label="Responder"
            onClick={() => onReply(message)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-fg-soft transition duration-150 ease-out hover:bg-ink-700 hover:text-fg"
          >
            <Reply size={14} aria-hidden="true" />
          </button>
          {isMine && (
            <button
              type="button"
              title="Editar"
              aria-label="Editar"
              onClick={() => onStartEdit(message.id)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-fg-soft transition duration-150 ease-out hover:bg-ink-700 hover:text-fg"
            >
              <Pencil size={14} aria-hidden="true" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              title="Apagar (Shift + clique apaga sem perguntar)"
              aria-label={confirmDelete ? 'Apagar mesmo?' : 'Apagar'}
              onClick={(e) => void handleDelete(e.shiftKey)}
              className={`flex cursor-pointer items-center justify-center rounded-lg transition duration-150 ease-out ${
                confirmDelete
                  ? 'h-7 bg-danger px-2 text-xs font-semibold text-white hover:brightness-110'
                  : 'h-7 w-7 text-danger hover:bg-danger/15'
              }`}
            >
              {confirmDelete ? 'Apagar mesmo?' : <Trash2 size={14} aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const MessageItem = memo(MessageItemBase);
