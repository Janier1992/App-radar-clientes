import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { AiProvider, PROVIDER_LABELS, activeAi, keyOf, loadAiSettings, maskKey, modelOf, saveAiSettings } from '../../services/ai/aiSettings';
import { AiModelOption, listModels, testConnection } from '../../services/ai/aiModels';

const LINKS: Record<AiProvider, { url: string; label: string }> = {
  gemini: { url: 'https://aistudio.google.com/apikey', label: 'aistudio.google.com/apikey' },
  openrouter: { url: 'https://openrouter.ai/settings/keys', label: 'openrouter.ai/settings/keys' },
};

/**
 * Elegir con qué IA se trabaja (Gemini u OpenRouter). Cada clave y cada modelo se guardan por separado.
 * Se guarda al momento (no depende del botón «Guardar todos los ajustes»).
 */
export const AiProviderCard: React.FC = () => {
  const [settings, setSettings] = useState(loadAiSettings);
  const [tab, setTab] = useState<AiProvider>(settings.provider);
  const [draftKey, setDraftKey] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<AiModelOption[] | null>(null);
  const [filter, setFilter] = useState('');

  const update = (next: typeof settings) => {
    setSettings(next);
    saveAiSettings(next);
  };
  const active = activeAi(settings);
  const savedKey = keyOf(settings, tab);

  // Al cambiar de pestaña se limpia lo que dependía de la anterior.
  useEffect(() => {
    setDraftKey('');
    setStatus(null);
    setModels(null);
    setFilter('');
  }, [tab]);

  const chooseProvider = (p: AiProvider) => {
    setTab(p);
    update({ ...settings, provider: p });
  };

  const saveKey = () => {
    const key = draftKey.trim();
    if (!key) return;
    update({ ...settings, [tab === 'gemini' ? 'geminiKey' : 'openrouterKey']: key });
    setDraftKey('');
    setStatus({ ok: true, text: 'Clave guardada en este navegador.' });
  };

  const removeKey = () => {
    update({ ...settings, [tab === 'gemini' ? 'geminiKey' : 'openrouterKey']: '' });
    setStatus(null);
    setModels(null);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setStatus(null);
    try {
      await fn();
    } catch (err) {
      setStatus({ ok: false, text: err instanceof Error ? err.message : 'No se pudo probar la conexión.' });
    } finally {
      setBusy(false);
    }
  };

  const test = () => run(async () => setStatus({ ok: true, text: await testConnection(tab, draftKey.trim() || savedKey) }));
  const load = () => run(async () => setModels(await listModels(tab, draftKey.trim() || savedKey)));

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (models ?? []).filter((m) => !q || m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)).slice(0, 80);
  }, [models, filter]);
  const model = modelOf(settings, tab);
  const field = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-hidden';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 sm:p-6 shadow-xl space-y-4">
      <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800">
        <div className="p-2 rounded-lg bg-violet-500/10 border border-violet-500/30 text-violet-300">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-100">Inteligencia artificial</h2>
          <p className="text-xs text-slate-400">
            {active ? <>Trabajando con <strong className="text-slate-200">{PROVIDER_LABELS[active.provider]}</strong> ({active.model}).</> : 'Sin clave de IA: las funciones de IA avisarán en vez de romperse. Solo hace falta una.'}
          </p>
        </div>
      </div>

      <div role="tablist" className="grid grid-cols-2 gap-2">
        {(['gemini', 'openrouter'] as AiProvider[]).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={tab === p}
            onClick={() => chooseProvider(p)}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer text-left ${tab === p ? 'border-emerald-500 bg-emerald-500/10 text-emerald-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'}`}
          >
            {PROVIDER_LABELS[p]}
            <span className="block text-[10px] font-normal text-slate-500">{keyOf(settings, p) ? `Clave guardada ${maskKey(keyOf(settings, p))}` : 'Sin clave'}</span>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 block" htmlFor="ai-key">
          Clave de {PROVIDER_LABELS[tab]} <span className="font-normal text-slate-500">· créala en <a className="underline" href={LINKS[tab].url} target="_blank" rel="noreferrer">{LINKS[tab].label}</a></span>
        </label>
        <div className="flex gap-2">
          <input id="ai-key" type="password" autoComplete="off" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} placeholder={savedKey ? `Guardada ${maskKey(savedKey)} — pega otra para cambiarla` : 'Pega aquí tu clave'} className={field} />
          <button type="button" onClick={saveKey} disabled={!draftKey.trim()} className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer">Guardar</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={test} disabled={busy || !(draftKey.trim() || savedKey)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Probar conexión
          </button>
          <button type="button" onClick={load} disabled={busy || !(draftKey.trim() || savedKey)} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer">Ver modelos</button>
          {savedKey && <button type="button" onClick={removeKey} className="px-3 py-1.5 rounded-lg text-rose-300 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer">Quitar clave</button>}
        </div>
        {status && (
          <p role="status" className={`text-xs flex items-start gap-1.5 ${status.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
            {status.ok ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />} {status.text}
          </p>
        )}
        <p className="text-[11px] text-slate-500">La clave se guarda solo en este navegador. De una clave guardada solo se muestran los cuatro últimos caracteres.</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 block" htmlFor="ai-model">Modelo</label>
        <input id="ai-model" value={model} onChange={(e) => update({ ...settings, [tab === 'gemini' ? 'geminiModel' : 'openrouterModel']: e.target.value })} className={field} />
        {models && (
          <div className="space-y-1.5">
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar modelo…" className={field} aria-label="Buscar modelo" />
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800">
              {shown.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => update({ ...settings, [tab === 'gemini' ? 'geminiModel' : 'openrouterModel']: m.id })} className={`w-full text-left px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-800 ${m.id === model ? 'bg-emerald-500/10 text-emerald-200' : 'text-slate-300'}`}>
                    {m.recommended && <span className="text-emerald-300 font-semibold">Recomendado · </span>}
                    {m.label}
                    {m.note && <span className="text-slate-500"> · {m.note}</span>}
                  </button>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Ningún modelo coincide.</li>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
