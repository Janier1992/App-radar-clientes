import React, { useEffect, useState } from 'react';
import { Check, Clock3, MessageCircle, RotateCcw } from 'lucide-react';
import { ActivityType, BusinessLead } from '../../types';
import { useOutreach } from '../../services/outreachContext';
import { buildWhatsAppDirectUrl } from '../../services/phoneUtils';
import {
  MYSTERY_LABEL,
  applyMysteryScore,
  defaultMysteryMessage,
  formatElapsed,
  mysteryElapsedMs,
  mysteryPoints,
  mysteryState,
  withScoreItem,
} from '../../services/mysteryClient';

/**
 * Cliente misterioso: se le escribe al negocio como un cliente cualquiera y se mide cuánto tardan en contestar.
 * El cronómetro sigue corriendo aunque se cierre la app (se guarda la hora de inicio, no el tiempo transcurrido).
 * El dato mueve la oportunidad del negocio.
 */
export const MysteryClientCard: React.FC<{
  lead: BusinessLead;
  onUpdateLead: (lead: BusinessLead) => void;
  onTrack?: (lead: BusinessLead, type: ActivityType) => void;
}> = ({ lead, onUpdateLead, onTrack }) => {
  const { isBlockedLead } = useOutreach();
  const state = mysteryState(lead.mystery);
  const [message, setMessage] = useState(lead.mystery?.message || defaultMysteryMessage(lead));
  const [now, setNow] = useState(() => Date.now());
  const phone = lead.nationalPhoneNumber || lead.internationalPhoneNumber;
  const blocked = isBlockedLead(lead);

  // Mientras se espera, el reloj avanza cada segundo.
  useEffect(() => {
    if (state !== 'esperando') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state]);

  // Si pasan más de 12 horas sin respuesta, eso también cuenta como oportunidad (se guarda una sola vez).
  useEffect(() => {
    if (state !== 'esperando') return;
    const pts = mysteryPoints(lead.mystery, now);
    const hasItem = lead.scoreBreakdown.some((b) => b.label.startsWith(MYSTERY_LABEL));
    if (pts && !hasItem) onUpdateLead(applyMysteryScore(lead, now));
  }, [state, now, lead, onUpdateLead]);

  const start = () => {
    const url = buildWhatsAppDirectUrl(phone, message);
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
    onUpdateLead({ ...lead, mystery: { message, startedAt: new Date().toISOString() }, updatedAt: new Date().toISOString() });
    onTrack?.(lead, 'cliente_misterioso');
  };

  const answered = () => {
    const mystery = { ...lead.mystery!, answeredAt: new Date().toISOString() };
    onUpdateLead({ ...applyMysteryScore({ ...lead, mystery }), updatedAt: new Date().toISOString() });
    onTrack?.(lead, 'cliente_misterioso');
  };

  const reset = () => {
    onUpdateLead({ ...withScoreItem({ ...lead, mystery: undefined }, MYSTERY_LABEL, null), mystery: undefined, updatedAt: new Date().toISOString() });
  };

  const elapsed = mysteryElapsedMs(lead.mystery, now);
  const pts = state === 'contestado' ? mysteryPoints(lead.mystery) : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div>
        <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
          <Clock3 className="w-3.5 h-3.5 text-amber-300" /> Cliente misterioso
        </h4>
        <p className="text-[11px] text-slate-500">
          Escríbele como un cliente cualquiera y mide cuánto tardan en contestar: si tardan, hay una oportunidad clara para ReservasIA.
        </p>
      </div>

      {state === 'sin_empezar' && (
        <>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-hidden"
            aria-label="Mensaje del cliente misterioso"
          />
          <button
            type="button"
            onClick={start}
            disabled={!phone || blocked || !message.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Abrir WhatsApp y empezar a contar
          </button>
          {!phone && <p className="text-[11px] text-amber-300">Este negocio no tiene teléfono registrado.</p>}
          {blocked && <p className="text-[11px] text-amber-300">Este negocio pidió no ser contactado.</p>}
        </>
      )}

      {state === 'esperando' && elapsed !== null && (
        <>
          <p className="text-2xl font-bold text-amber-300 tabular-nums" aria-live="off">{formatElapsed(elapsed)}</p>
          <p className="text-[11px] text-slate-500">Esperando respuesta… el cronómetro sigue aunque cierres la app.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={answered} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
              <Check className="w-3.5 h-3.5" /> Me han contestado
            </button>
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" /> Cancelar
            </button>
          </div>
        </>
      )}

      {state === 'contestado' && elapsed !== null && (
        <>
          <p className="text-sm text-slate-200">
            Tardaron <strong className="text-emerald-300">{formatElapsed(elapsed)}</strong> en contestar.
            {pts && pts.points !== 0 && (
              <span className={pts.points > 0 ? 'text-emerald-300' : 'text-slate-400'}> Esto {pts.points > 0 ? 'sube' : 'baja'} su oportunidad ({pts.points > 0 ? '+' : ''}{pts.points}).</span>
            )}
          </p>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" /> Repetir la prueba
          </button>
        </>
      )}
    </div>
  );
};
