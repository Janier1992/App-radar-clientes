import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FileText, Loader2, X } from 'lucide-react';
import { BusinessLead } from '../../types';
import { useOutreach } from '../../services/outreachContext';
import { webSituation } from '../../services/outreachMessage';
import { hasPrices } from '../../services/proposalPdf';
import {
  BusinessSize,
  DEFAULT_LOSS_INPUTS,
  LossInputs,
  SIZE_LABELS,
  SIZE_PCT,
  SETUP_MONTHS_RANGE,
  computeLoss,
  formatMoney,
  recommendPrice,
} from '../../services/lossCalculator';

/** Elige qué incluye la propuesta y genera el PDF con los precios configurados en Ajustes. */
export const ProposalModal: React.FC<{ lead: BusinessLead; onClose: () => void; onOpenSettings?: () => void }> = ({ lead: leadProp, onClose, onOpenSettings }) => {
  const { seller, settings, cardUrl, actions, withSolution } = useOutreach();
  const lead = withSolution(leadProp);
  const tiendly = lead.solutionId === 'tiendly';
  const reputation = lead.solutionId === 'reputacion';
  const web = webSituation(lead);
  const recommended = lead.analysis?.recommendedService;
  const [landing, setLanding] = useState(!reputation && (web !== 'own' || recommended === 'web_nueva'));
  // En Reputación Google, ReservasIA es un complemento: se sugiere si las reseñas se quejan de la atención.
  const [reservas, setReservas] = useState(!reputation || (lead.placeDetails?.complaintCount ?? 0) > 0);
  const [note, setNote] = useState('');
  const [useCalc, setUseCalc] = useState(false);
  const [inputs, setInputs] = useState<LossInputs>(DEFAULT_LOSS_INPUTS);
  const [size, setSize] = useState<BusinessSize>('pequeno');
  const [setupMonths, setSetupMonths] = useState(8);
  const [monthlyOverride, setMonthlyOverride] = useState('');
  const loss = useMemo(() => computeLoss(inputs), [inputs]);
  const basePlan = useMemo(() => recommendPrice(loss.yearly, size, setupMonths, inputs.valuePerClient), [loss.yearly, size, setupMonths, inputs.valuePerClient]);
  // El precio de este negocio se puede ajustar a mano; la implantación sigue siendo N cuotas.
  const plan = useMemo(() => {
    if (!basePlan) return null;
    const m = Number(monthlyOverride.replace(/\D/g, ''));
    if (!m) return basePlan;
    const setup = m * basePlan.setupMonths;
    const firstYear = setup + 12 * m;
    return { ...basePlan, monthly: m, setup, firstYear, breakEvenClientsPerMonth: inputs.valuePerClient > 0 ? firstYear / 12 / inputs.valuePerClient : 0 };
  }, [basePlan, monthlyOverride, inputs.valuePerClient]);
  const setNum = (k: keyof LossInputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInputs((prev) => ({ ...prev, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const priced = tiendly ? Boolean(settings.tiendlyOffer.trim()) : reputation ? Boolean(settings.priceReputationSetup.trim() || settings.priceReputationMonthly.trim()) : hasPrices(settings);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const generate = async () => {
    if (!tiendly && !reputation && !landing && !reservas) return setError('Elige al menos un servicio para la propuesta.');
    setBusy(true);
    setError('');
    try {
      const { exportProposalPdf } = await import('../../services/proposalPdf');
      await exportProposalPdf({ lead, seller, settings, cardUrl, options: { landing, reservas: !tiendly && reservas, note, calc: !tiendly && reservas && useCalc && plan ? { inputs, lostMonthly: loss.monthly, lostYearly: loss.yearly, lostClientsPerMonth: loss.lostClientsPerMonth, plan } : undefined } });
      actions.logProposal(lead, tiendly ? 'Tiendly' : [reputation && 'Reputación Google', landing && 'Landing page', reservas && 'ReservasIA'].filter(Boolean).join(' + '));
      onClose();
    } catch (err) {
      console.warn('No se pudo generar la propuesta:', err);
      setError('No se pudo generar el PDF. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-xs p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Propuesta comercial para ${lead.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400 shrink-0" /> Propuesta comercial
            </h3>
            <p className="text-xs text-slate-400 truncate">{lead.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!priced && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" />
            <p>
              Todavía no has escrito tus precios, así que el PDF dirá «el valor se define en la demo».{' '}
              {onOpenSettings && (
                <button type="button" onClick={() => { onClose(); onOpenSettings(); }} className="underline font-semibold cursor-pointer">
                  Configurar precios en Ajustes
                </button>
              )}
            </p>
          </div>
        )}

        {tiendly ? (
          <p className="text-xs text-slate-300 rounded-lg border border-slate-800 bg-slate-950 p-3">
            Propuesta de <strong>Tiendly</strong>: describe la app (ventas, inventario, fiados, tareas y asistente de IA) y usa la condición comercial que escribiste en Ajustes.
          </p>
        ) : (
        <fieldset className="space-y-2">
          <legend className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Servicios incluidos</legend>
          {reputation && <p className="text-sm text-slate-200">Reputación Google: ficha y reseñas</p>}
          <label className="flex items-start gap-2 text-sm text-slate-200 cursor-pointer">
            <input type="checkbox" checked={landing} onChange={(e) => setLanding(e.target.checked)} className="mt-1" />
            <span>Landing page profesional{web === 'own' ? <span className="text-slate-500"> (ya tiene web propia)</span> : ''}</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-200 cursor-pointer">
            <input type="checkbox" checked={reservas} onChange={(e) => setReservas(e.target.checked)} className="mt-1" />
            <span>ReservasIA: asistente de reservas por WhatsApp</span>
          </label>
        </fieldset>
        )}


        {!tiendly && reservas && (
          <fieldset className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Calculadora de pérdidas</legend>
            <p className="text-[11px] text-slate-500">
              Estima lo que pierde hoy por no atender a tiempo y propone un precio. Usa los números que te cuente el dueño; los de ejemplo son solo una guía.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['messagesPerDay', 'Mensajes al día'],
                ['unansweredPct', '% sin contestar a tiempo'],
                ['bookingPct', '% que reservaría'],
                ['valuePerClient', 'Lo que deja cada cliente ($)'],
              ] as [keyof LossInputs, string][]).map(([k, label]) => (
                <label key={k} className="space-y-1">
                  <span className="text-[10px] text-slate-400">{label}</span>
                  <input
                    inputMode="numeric"
                    value={inputs[k] ? String(inputs[k]) : ''}
                    onChange={setNum(k)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-hidden"
                  />
                </label>
              ))}
            </div>
            <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-xs text-slate-200 space-y-0.5">
              <p>Clientes que pierde al mes: <strong>{loss.lostClientsPerMonth.toFixed(1)}</strong></p>
              <p>Pierde al mes: <strong className="text-rose-300">{formatMoney(loss.monthly)}</strong></p>
              <p>Pierde al año: <strong className="text-rose-300">{formatMoney(loss.yearly)}</strong></p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Tamaño del negocio</span>
                <select value={size} onChange={(e) => setSize(e.target.value as BusinessSize)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100">
                  {(Object.keys(SIZE_LABELS) as BusinessSize[]).map((k) => (
                    <option key={k} value={k}>{SIZE_LABELS[k]} ({SIZE_PCT[k]} %)</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Implantación = cuotas ({SETUP_MONTHS_RANGE.min}–{SETUP_MONTHS_RANGE.max})</span>
                <input
                  type="number"
                  min={SETUP_MONTHS_RANGE.min}
                  max={SETUP_MONTHS_RANGE.max}
                  value={setupMonths}
                  onChange={(e) => setSetupMonths(Number(e.target.value) || SETUP_MONTHS_RANGE.min)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                />
              </label>
            </div>
            {plan ? (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-slate-200 space-y-1">
                <p>Precio recomendado ({plan.pct} % de lo que pierde al año):</p>
                <p>Mensualidad: <strong className="text-emerald-300">{formatMoney(plan.monthly)}</strong></p>
                <p>Implantación ({plan.setupMonths} cuotas): <strong className="text-emerald-300">{formatMoney(plan.setup)}</strong></p>
                <p>Primer año: {formatMoney(plan.firstYear)} · se paga con ~{plan.breakEvenClientsPerMonth.toFixed(1)} clientes recuperados al mes.</p>
                <label className="block pt-1 space-y-1">
                  <span className="text-[10px] text-slate-400">Ajustar la mensualidad para este negocio (opcional)</span>
                  <input
                    inputMode="numeric"
                    value={monthlyOverride}
                    onChange={(e) => setMonthlyOverride(e.target.value)}
                    placeholder={String(basePlan?.monthly ?? '')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-hidden"
                  />
                </label>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">Completa los números para ver el precio recomendado.</p>
            )}
            <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
              <input type="checkbox" checked={useCalc} disabled={!plan} onChange={(e) => setUseCalc(e.target.checked)} className="mt-0.5" />
              <span>Incluir en el PDF lo que pierde hoy y usar este precio (en vez de los de Ajustes). Se marca como estimación.</span>
            </label>
          </fieldset>
        )}

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Nota para este negocio (opcional)</span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej. Incluye la carga inicial de su lista de precios."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-hidden"
          />
        </label>

        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {busy ? 'Generando…' : 'Generar PDF'}
          </button>
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};
