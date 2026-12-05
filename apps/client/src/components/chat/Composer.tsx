import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  LIMITS,
  type Channel,
  type ChatMessage,
  type MessageAttachment,
  type ServerMember,
} from '@nexusvoice/shared';
import { FileText, Paperclip, SendHorizontal, X } from 'lucide-react';
import { uploadAttachment } from '../../lib/api';
import { emitTyping, sendTextMessage } from '../../services/socket';
import { Avatar } from '../Avatar';
import { formatBytes } from './MessageMedia';

interface PendingUpload {
  localId: string;
  file: File;
  progress: number;
  result: MessageAttachment | null;
  error: string | null;
  cancel: () => void;
}

/** Rascunhos por canal: trocar de canal não apaga o que a pessoa estava escrevendo. */
const drafts = new Map<string, string>();

const TYPING_EMIT_EVERY_MS = 2500;

export interface ComposerHandle {
  addFiles: (files: File[]) => void;
  focus: () => void;
}

interface ComposerProps {
  channel: Channel;
  members: ServerMember[];
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  onSent: () => void;
  onEditLast: () => void;
}

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { channel, members, replyTo, onCancelReply, onSent, onEditLast },
  ref,
) {
  const [draft, setDraft] = useState(drafts.get(channel.id) ?? '');
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTypingRef = useRef(0);

  useEffect(() => {
    setDraft(drafts.get(channel.id) ?? '');
    setUploads((current) => {
      current.forEach((u) => u.cancel());
      return [];
    });
    setError(null);
    setMentionQuery(null);
    textareaRef.current?.focus();
  }, [channel.id]);

  useEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo]);

  const mentionOptions =
    mentionQuery === null
      ? []
      : members
          .filter((m) => {
            const q = mentionQuery.toLowerCase();
            return (
              m.username.toLowerCase().startsWith(q) || m.displayName.toLowerCase().includes(q)
            );
          })
          .slice(0, 8);

  function updateDraft(value: string): void {
    setDraft(value);
    drafts.set(channel.id, value);
    if (error) setError(null);
    const now = Date.now();
    if (value.trim() && now - lastTypingRef.current > TYPING_EMIT_EVERY_MS) {
      lastTypingRef.current = now;
      emitTyping(channel.id);
    }
  }

  function detectMention(value: string, caret: number): void {
    const before = value.slice(0, caret);
    const match = /(^|\s)@([a-zA-Z0-9_.]{0,20})$/.exec(before);
    setMentionQuery(match ? (match[2] ?? '') : null);
    setMentionIndex(0);
  }

  function insertMention(member: ServerMember): void {
    const el = textareaRef.current;
    const caret = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@([a-zA-Z0-9_.]{0,20})$/, `@${member.username} `);
    const next = before + draft.slice(caret);
    updateDraft(next);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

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
      const localId = crypto.randomUUID();
      const { promise, cancel } = uploadAttachment(file, (progress) =>
        setUploads((list) => list.map((u) => (u.localId === localId ? { ...u, progress } : u))),
      );
      setUploads((list) => [
        ...list,
        { localId, file, progress: 0, result: null, error: null, cancel },
      ]);
      void promise.then((result) =>
        setUploads((list) =>
          list.map((u) =>
            u.localId === localId
              ? {
                  ...u,
                  progress: 1,
                  result: result.data ?? null,
                  error: result.ok ? null : (result.error ?? 'Falhou.'),
                }
              : u,
          ),
        ),
      );
    }
  }

  useImperativeHandle(ref, () => ({ addFiles, focus: () => textareaRef.current?.focus() }));

  const uploading = uploads.some((u) => !u.result && !u.error);
  const readyAttachments = uploads.filter((u) => u.result).map((u) => u.result!);
  const trimmedLength = draft.trim().length;
  const sendLabel = uploading ? 'Enviando arquivo...' : 'Enviar';

  async function submit(): Promise<void> {
    if (sending || uploading) return;
    if (trimmedLength === 0 && readyAttachments.length === 0) return;
    if (trimmedLength > LIMITS.messageMax) {
      setError(`A mensagem passa de ${LIMITS.messageMax} caracteres.`);
      return;
    }
    setSending(true);
    const result = await sendTextMessage(
      channel.id,
      draft,
      replyTo?.id,
      readyAttachments.map((a) => a.id),
    );
    setSending(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível enviar a mensagem.');
      return;
    }
    updateDraft('');
    drafts.delete(channel.id);
    setUploads([]);
    onCancelReply();
    onSent();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (mentionOptions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionOptions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setMentionIndex((i) => (i - 1 + mentionOptions.length) % mentionOptions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const option = mentionOptions[mentionIndex];
        if (option) insertMention(option);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if (event.key === 'Escape' && replyTo) {
      event.preventDefault();
      onCancelReply();
      return;
    }
    if (event.key === 'ArrowUp' && draft.length === 0) {
      event.preventDefault();
      onEditLast();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    updateDraft(event.target.value);
    detectMention(event.target.value, event.target.selectionStart);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>): void {
    const files = Array.from(event.clipboardData.files);
    if (files.length > 0) {
      event.preventDefault();
      addFiles(files);
    }
  }

  return (
    <div className="shrink-0 px-2 pt-1 pb-1 sm:px-4">
      {error && (
        <div className="mb-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="relative rounded-[14px] border border-line bg-ink-750 transition duration-150 ease-out focus-within:border-nexus-400/50 focus-within:shadow-[0_0_0_3px_rgb(143_125_255/0.15)]">
        {mentionOptions.length > 0 && (
          <div className="absolute right-0 bottom-full left-0 mb-2 overflow-hidden rounded-xl border border-line-strong bg-ink-850 p-1 shadow-pop">
            <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
              Membros
            </div>
            {mentionOptions.map((member, index) => (
              <button
                key={member.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(member);
                }}
                className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition duration-150 ease-out ${
                  index === mentionIndex
                    ? 'bg-ink-700 text-fg'
                    : 'text-fg-soft hover:bg-ink-750 hover:text-fg'
                }`}
              >
                <Avatar url={member.avatarUrl} name={member.displayName} size={22} />
                <span className="font-semibold">{member.displayName}</span>
                <span className="text-xs text-fg-faint">@{member.username}</span>
              </button>
            ))}
          </div>
        )}

        {replyTo && (
          <div className="flex items-center justify-between gap-2 rounded-t-[13px] border-b border-line bg-ink-850 px-3 py-2 text-xs text-fg-muted">
            <span className="truncate">
              Respondendo a{' '}
              <span className="font-semibold text-nexus-300">{replyTo.authorNickname}</span>
            </span>
            <button
              type="button"
              onClick={onCancelReply}
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-muted transition duration-150 ease-out hover:bg-ink-700 hover:text-fg"
              title="Cancelar resposta (Esc)"
              aria-label="Cancelar resposta (Esc)"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {uploads.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-line bg-ink-850/60 p-2.5">
            {uploads.map((upload) => (
              <div
                key={upload.localId}
                className={`relative w-40 rounded-xl border bg-ink-850 p-2.5 pr-7 text-[11px] shadow-panel ${
                  upload.error ? 'border-danger/50' : 'border-line-strong'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <FileText size={13} className="shrink-0 text-nexus-300" aria-hidden="true" />
                  <div className="truncate font-semibold text-fg">{upload.file.name}</div>
                </div>
                <div className="mt-0.5 text-fg-faint tabular-nums">
                  {formatBytes(upload.file.size)}
                </div>
                {upload.error ? (
                  <div className="mt-1 text-danger">{upload.error}</div>
                ) : (
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-150"
                      style={{ width: `${Math.round(upload.progress * 100)}%` }}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    upload.cancel();
                    setUploads((list) => list.filter((u) => u.localId !== upload.localId));
                  }}
                  className="absolute top-1.5 right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-fg-muted transition duration-150 ease-out hover:bg-ink-700 hover:text-fg"
                  title="Remover"
                  aria-label="Remover"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5 p-1.5">
          <button
            type="button"
            title="Anexar arquivo"
            aria-label="Anexar arquivo"
            onClick={() => fileInputRef.current?.click()}
            className="mb-0.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[9px] text-fg-soft transition duration-150 ease-out hover:bg-ink-700 hover:text-fg sm:h-8 sm:w-8"
          >
            <Paperclip size={18} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onClick={(e) => detectMention(draft, e.currentTarget.selectionStart)}
            rows={Math.min(8, Math.max(1, draft.split('\n').length))}
            placeholder={`Conversar em #${channel.name}`}
            className="max-h-48 min-h-11 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-base text-fg placeholder-fg-faint outline-none sm:min-h-[34px] sm:text-sm"
          />
          <div className="flex shrink-0 items-center gap-2">
            {trimmedLength > LIMITS.messageMax - 200 && (
              <span
                className={`text-[11px] tabular-nums ${
                  trimmedLength > LIMITS.messageMax ? 'font-semibold text-danger' : 'text-fg-faint'
                }`}
              >
                {trimmedLength}/{LIMITS.messageMax}
              </span>
            )}
            <button
              type="button"
              title={sendLabel}
              aria-label={sendLabel}
              onClick={() => void submit()}
              disabled={
                sending || uploading || (trimmedLength === 0 && readyAttachments.length === 0)
              }
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-brand text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none sm:h-[34px] sm:w-[34px]"
            >
              <SendHorizontal size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
