import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Presentation, X } from 'lucide-react';
import { BusinessLead } from '../../types';
import { useOutreach } from '../../services/outreachContext';
import { buildMeetingScript, meetingScriptText } from '../../services/meetingScript';

const Block: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-1.5">
    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</h4>
    {children}
  </section>
);

/** Guion para la llamada o la visita: qué decir, qué preguntar antes de enseñar nada y cómo responder a las objeciones. */
export const MeetingScriptModal: React.FC<{ lead: BusinessLead; onClose: () => void }> = ({ lead: leadProp, onClose }) => {
  const { withSolution } = useOutreach();
  const lead = withSolution(leadProp);
  const script = useMemo(() => buildMeetingScript(lead), [lead]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(meetingScriptText(script, lead.name));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin permiso de portapapeles */
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-xs p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Guion de reunión con ${lead.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Presentation className="w-4 h-4 text-emerald-400 shrink-0" /> Guion de reunión
            </h3>
            <p className="text-xs text-slate-400 truncate">{lead.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <Block title="Si llamo">
          <ul className="space-y-1.5 text-sm text-slate-200">{script.call.map((l, i) => <li key={i}>• {l}</li>)}</ul>
        </Block>
        <Block title="Si voy en persona">
          <ul className="space-y-1.5 text-sm text-slate-200">{script.visit.map((l, i) => <li key={i}>• {l}</li>)}</ul>
        </Block>
        <Block title="Cuatro preguntas antes de enseñar nada">
          <ol className="space-y-1.5 text-sm text-slate-200 list-decimal list-inside">{script.questions.map((q, i) => <li key={i}>{q}</li>)}</ol>
        </Block>
        <Block title="Si pone objeciones">
          <ul className="space-y-2.5">
            {script.objections.map((o, i) => (
              <li key={i} className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm">
                <p className="font-semibold text-slate-100">{o.objection}</p>
                <p className="text-slate-300 mt-1">{o.answer}</p>
              </li>
            ))}
          </ul>
        </Block>

        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copiado' : 'Copiar el guion'}
        </button>
      </div>
    </div>
  );
};
