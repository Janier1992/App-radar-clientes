import React, { useState } from 'react';
import { AlertTriangle, Loader2, MessageSquareQuote } from 'lucide-react';
import { BusinessLead } from '../../types';
import { getSessionReviews, setSessionReviews } from '../../services/reputation';
import { fetchPlaceDetails } from '../../services/googlePlacesClient';
import { COMPLAINT_LABEL, complaintPoints, isComplaintReview, withScoreItem } from '../../services/mysteryClient';

/** Hoy en el orden de Google (lunes primero) para resaltar su línea del horario. */
const todayIndex = () => (new Date().getDay() + 6) % 7;

/**
 * Reseñas y horario de Google para UN negocio, a pedido (cada consulta tiene costo, por eso nunca se hace sola).
 * Las reseñas que se quejan de que no contestan o cuesta pedir cita suben su oportunidad.
 */
export const PlaceReviewsCard: React.FC<{
  lead: BusinessLead;
  apiKey?: string;
  onUpdateLead: (lead: BusinessLead) => void;
  onPlacesCall?: () => void;
}> = ({ lead, apiKey, onUpdateLead, onPlacesCall }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const summary = lead.placeDetails;
  // El texto solo existe mientras la app está abierta; al volver otro día queda la conclusión.
  const details = getSessionReviews(lead.id);

  const load = async () => {
    setBusy(true);
    setError('');
    try {
      onPlacesCall?.();
      const fetched = await fetchPlaceDetails(lead.id, apiKey || '');
      setSessionReviews(lead.id, fetched);
      const complaintCount = fetched.reviews.filter((r) => isComplaintReview(r.text)).length;
      const updated = withScoreItem(
        { ...lead, placeDetails: { fetchedAt: new Date().toISOString(), complaintCount, reviewCount: fetched.reviews.length } },
        COMPLAINT_LABEL,
        complaintPoints(complaintCount)
      );
      onUpdateLead({ ...updated, updatedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron leer las reseñas. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <MessageSquareQuote className="w-3.5 h-3.5 text-sky-300" /> Reseñas y horario de Google
          </h4>
          <p className="text-[11px] text-slate-500">
            Detecta si los clientes se quejan de que no contestan o cuesta pedir cita. Es una consulta a Google con costo: solo se hace cuando tú lo pides. Google entrega hasta 5 reseñas y no permite guardarlas, así que el texto se borra al cerrar la app.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={busy || !apiKey}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {summary ? 'Volver a consultar' : 'Leer reseñas de Google'}
        </button>
      </div>
      {!apiKey && <p className="text-[11px] text-amber-300">Falta la clave de Google Maps en Ajustes.</p>}
      {error && (
        <p role="alert" className="text-xs text-rose-300 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {summary && (
        <p className={`text-xs ${summary.complaintCount > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
          {summary.reviewCount === 0
            ? 'Google no entregó reseñas con texto para este negocio.'
            : summary.complaintCount > 0
            ? `${summary.complaintCount} de ${summary.reviewCount} reseñas se quejan de la atención (no contestan o cuesta pedir cita).`
            : `Ninguna de las ${summary.reviewCount} reseñas leídas se queja de la atención.`}
          {` Consultado el ${new Date(summary.fetchedAt).toLocaleDateString('es-CO')}.`}
        </p>
      )}
      {details && (
        <div className="space-y-3">
          {details.weekdayDescriptions && details.weekdayDescriptions.length > 0 && (
            <ul className="text-[11px] text-slate-400 space-y-0.5">
              {details.weekdayDescriptions.map((d, i) => (
                <li key={i} className={i === todayIndex() ? 'text-emerald-300 font-semibold' : ''}>{d}</li>
              ))}
            </ul>
          )}
          <ul className="space-y-2">
            {details.reviews.map((r, i) => {
              const complaint = isComplaintReview(r.text);
              return (
                <li key={i} className={`rounded-lg border p-2.5 text-xs ${complaint ? 'border-amber-500/40 bg-amber-500/10' : 'border-slate-800 bg-slate-900'}`}>
                  <p className="text-[11px] text-slate-500 mb-1">
                    {typeof r.rating === 'number' ? `${'★'.repeat(Math.round(r.rating))} ` : ''}
                    {r.author}{r.when ? ` · ${r.when}` : ''}
                    {complaint && <span className="text-amber-300 font-semibold"> · se queja de la atención</span>}
                  </p>
                  <p className="text-slate-200 whitespace-pre-line break-words">{r.text}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
