import { useEffect, useState } from 'react';
import { HandHelping, MonitorUp, ShieldCheck, X } from 'lucide-react';
import { respondToAssistance } from '../services/socket';
import { useAppStore } from '../store/useAppStore';

const buttonClass =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-60';

export function AssistanceRequestDialog() {
  const request = useAppStore((state) => state.incomingAssistanceRequest);
  const [approvedNotice, setApprovedNotice] = useState<{
    requesterNickname: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (request) {
      setApprovedNotice(null);
      setError(null);
    }
  }, [request]);

  async function respond(approved: boolean): Promise<void> {
    if (!request || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await respondToAssistance(request.requestId, approved);
      if (!result.ok) {
        setError(result.error ?? 'Não foi possível responder ao pedido.');
        return;
      }
      if (approved) {
        setApprovedNotice({
          requesterNickname: request.requesterNickname,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const isApproved = request === null && approvedNotice !== null;
  if (!request && !approvedNotice) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistance-title"
        className="w-full max-w-md rounded-2xl border border-line-strong bg-ink-850 p-5 shadow-pop"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-nexus-500/15 text-nexus-300">
            {isApproved ? (
              <ShieldCheck size={21} aria-hidden="true" />
            ) : (
              <HandHelping size={21} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="assistance-title" className="text-base font-bold text-fg">
              {isApproved ? 'Permissão concedida' : 'Pedido de assistência'}
            </h2>
            <p className="mt-1 text-sm leading-6 text-fg-soft">
              {isApproved
                ? `Você aprovou o pedido de ${approvedNotice?.requesterNickname}. Se compartilhar a tela, todos os participantes desta chamada poderão assisti-la.`
                : `${request?.requesterNickname} quer ver sua tela para prestar assistência.`}
            </p>
          </div>
          {isApproved && (
            <button
              type="button"
              onClick={() => setApprovedNotice(null)}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-ink-700 hover:text-fg"
              aria-label="Fechar aviso"
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-line bg-ink-900/70 p-3 text-xs leading-5 text-fg-muted">
          <div className="flex gap-2">
            <MonitorUp size={15} className="mt-0.5 shrink-0 text-nexus-300" aria-hidden="true" />
            <p>
              A aprovação não inicia a transmissão. Você ainda escolhe o que compartilhar no seletor
              do sistema; todos na chamada poderão assistir, sem controlar mouse ou teclado. Você
              pode parar de compartilhar a qualquer momento.
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-danger">
            {error}
          </p>
        )}

        {request && (
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void respond(false)}
              className={`${buttonClass} border border-line bg-ink-700 text-fg-soft hover:bg-ink-600 hover:text-fg`}
            >
              Recusar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void respond(true)}
              className={`${buttonClass} bg-brand text-white shadow-brand hover:brightness-110`}
            >
              {busy ? 'Enviando...' : 'Permitir compartilhamento'}
            </button>
          </div>
        )}

        {isApproved && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setApprovedNotice(null)}
              className={`${buttonClass} bg-brand text-white shadow-brand hover:brightness-110`}
            >
              Entendi
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
