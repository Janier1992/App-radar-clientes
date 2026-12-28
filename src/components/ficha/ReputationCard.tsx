import React, { useState } from 'react';
import { Check, Copy, FileText, Star } from 'lucide-react';
import { BusinessLead } from '../../types';
import { isRealPlace, reputationScore, reviewLink } from '../../services/reputation';
import { ReputationDiagnosisModal } from './ReputationDiagnosisModal';

/** Puntaje de reputación del negocio, su enlace para pedir reseñas y el diagnóstico en PDF. */
export const ReputationCard: React.FC<{
  lead: BusinessLead;
  apiKey?: string;
  onPlacesCall?: () => void;
  onDiagnosis?: () => void;
  onOfferReservas?: () => void;
}> = ({ lead, apiKey, onPlacesCall, onDiagnosis, onOfferReservas }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null);
  const { score, breakdown } = reputationScore(lead);
  const link = reviewLink(lead.id);
  const real = isRealPlace(lead.id);
  const complaints = lead.placeDetails?.complaintCount ?? 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('ok');
    } catch {
      setCopied('error');
    }
    setTimeout(() => setCopied(null), 2500);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-300" /> Reputación en Google
          </h4>
          <p className="text-[11px] text-slate-500">Cuánto le serviría trabajar sus reseñas. Es independiente de la puntuación de oportunidad.</p>
        </div>
        <span className="text-sm font-extrabold font-mono px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">{score}/100</span>
      </div>
      <ul className="text-[11px] text-slate-400 space-y-0.5">
        {breakdown.map((b) => (
          <li key={b.label}>{b.label}</li>
        ))}
      </ul>
      {complaints > 0 && lead.solutionId !== 'reservasia' && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-slate-200 space-y-1.5">
          <p>Sus clientes se quejan de que no contestan o cuesta pedir cita: ReservasIA ataca justo esa causa.</p>
          {onOfferReservas && (
            <button type="button" onClick={onOfferReservas} className="font-semibold text-emerald-300 hover:underline cursor-pointer">
              Ofrecer ReservasIA a este negocio
            </button>
          )}
        </div>
      )}
      {real ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Preparar diagnóstico (PDF)
          </button>
          <button
            type="button"
            onClick={copy}
            title="Enlace directo de Google para que sus clientes dejen una reseña"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            {copied === 'ok' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied === 'ok' ? 'Enlace copiado' : copied === 'error' ? 'No se pudo copiar' : 'Copiar enlace para pedir reseñas'}
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-amber-300">Este es un negocio de demostración: el diagnóstico solo funciona con negocios reales de Google.</p>
      )}
      {open && (
        <ReputationDiagnosisModal lead={lead} apiKey={apiKey} onPlacesCall={onPlacesCall} onGenerated={onDiagnosis} onClose={() => setOpen(false)} />
      )}
    </div>
  );
};
