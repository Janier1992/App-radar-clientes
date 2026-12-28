import React, { useState } from 'react';
import { Check, Copy, Hammer, Loader2, Lightbulb } from 'lucide-react';
import { BusinessLead } from '../../types';
import { isAiConfigured } from '../../services/ai/aiSettings';
import { buildDemoPrompt, proposeApps } from '../../services/ai/demoApps';

/**
 * Paso «Demo»: la IA propone tres aplicaciones para el negocio y, al elegir una, monta el prompt completo
 * para construirla. Todo se guarda en el negocio para no volver a gastar IA.
 */
export const DemoAppsCard: React.FC<{ lead: BusinessLead; onUpdateLead: (lead: BusinessLead) => void; onOpenSettings?: () => void }> = ({ lead, onUpdateLead, onOpenSettings }) => {
  const [busy, setBusy] = useState<null | 'ideas' | number>(null);
  const [error, setError] = useState('');
  const [fictional, setFictional] = useState(lead.demoApps?.chosen?.fictional ?? false);
  const [copied, setCopied] = useState(false);
  const state = lead.demoApps;
  const ready = isAiConfigured();

  const save = (demoApps: BusinessLead['demoApps']) => onUpdateLead({ ...lead, demoApps, updatedAt: new Date().toISOString() });

  const run = async (kind: 'ideas' | number, job: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    try {
      await job();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar. Inténtalo de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  const ideas = () => run('ideas', async () => save(await proposeApps(lead)));
  const build = (i: number) => run(i, async () => save(await buildDemoPrompt(lead, state!, i, fictional)));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(state!.chosen!.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin permiso de portapapeles */
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" /> ¿Qué app le construyo?
          </h4>
          <p className="text-[11px] text-slate-500">La IA propone tres aplicaciones a partir de los datos reales del negocio y, al elegir una, te deja el prompt listo para pegar en Antigravity.</p>
        </div>
        <button type="button" onClick={ideas} disabled={busy !== null || !ready} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer">
          {busy === 'ideas' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {state ? 'Proponer otras tres' : '¿Qué app le construyo?'}
        </button>
      </div>
      {!ready && (
        <p className="text-[11px] text-amber-300">
          Falta la clave de IA.{' '}
          {onOpenSettings && <button type="button" onClick={onOpenSettings} className="underline cursor-pointer">Pégala en Ajustes</button>}
        </p>
      )}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}

      {state && (
        <>
          <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input type="checkbox" checked={fictional} onChange={(e) => setFictional(e.target.checked)} className="mt-0.5" />
            <span>Con un negocio inventado (para grabarlo o enseñarlo): cambia su nombre, dirección y teléfono y quita su web.</span>
          </label>
          <ol className="space-y-2">
            {state.ideas.map((idea, i) => {
              const chosen = state.chosen?.index === i;
              return (
                <li key={i} className={`rounded-lg border p-3 space-y-1.5 ${chosen ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-slate-800 bg-slate-900'}`}>
                  <p className="text-sm font-semibold text-slate-100">
                    {idea.name} {i === 0 && <span className="ml-1 text-[10px] uppercase tracking-wider text-emerald-300">La que más le conviene</span>}
                  </p>
                  <p className="text-xs text-slate-300">{idea.whatItDoes}</p>
                  <p className="text-xs text-slate-400"><strong className="text-slate-300">Por qué a ellos:</strong> {idea.whyThem}</p>
                  <p className="text-[11px] text-slate-500">Pantallas: {idea.screens.join(' · ')}</p>
                  <button type="button" onClick={() => build(i)} disabled={busy !== null} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer">
                    {busy === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Hammer className="w-3.5 h-3.5" />}
                    {busy === i ? 'Montando el prompt…' : chosen ? 'Volver a construir' : 'Construir esta'}
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {state?.chosen && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">Prompt de «{state.ideas[state.chosen.index]?.name}» · {state.chosen.words.toLocaleString('es-CO')} palabras{state.chosen.fictional ? ' · negocio inventado' : ''}</p>
            <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar el prompt'}
            </button>
          </div>
          <textarea readOnly rows={12} value={state.chosen.prompt} aria-label="Prompt para construir la demo" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-[11px] font-mono text-slate-200" />
        </div>
      )}
    </div>
  );
};
