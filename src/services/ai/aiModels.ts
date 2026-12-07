import { AiProvider, DEFAULT_MODELS, RECOMMENDED_MODELS } from './aiSettings';

export interface AiModelOption {
  id: string;
  label: string;
  note?: string; // «Gratis con límites», «De pago», coste por negocio…
  recommended?: boolean;
}

/** Calcula 5.000 tokens de entrada y 1.500 de salida por negocio. */
const perBusinessNote = (promptUsdPerToken: number, completionUsdPerToken: number) => {
  const cost = 5000 * promptUsdPerToken + 1500 * completionUsdPerToken;
  if (!(cost > 0)) return 'Gratis';
  return `con 1 $ analizas unos ${Math.max(1, Math.floor(1 / cost)).toLocaleString('es-CO')} negocios`;
};

const FREE_GEMINI = new Set(['gemini-2.5-flash', 'gemini-4-hydrogen']);
const PAID_GEMINI = new Set(['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon']);

export async function listModels(provider: AiProvider, key: string): Promise<AiModelOption[]> {
  const recommended = new Set(RECOMMENDED_MODELS[provider]);
  let list: AiModelOption[];
  if (provider === 'gemini') {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': key } });
    if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'La clave de Gemini no es válida.' : `Gemini respondió con un error (${res.status}).`);
    const data = await res.json();
    list = ((data.models ?? []) as { name: string; displayName?: string; supportedGenerationMethods?: string[] }[])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .filter((m) => !/image|tts|audio|embed|imagen|veo|live|aqa/i.test(m.name))
      .map((m) => {
        const id = m.name.replace(/^models\//, '');
        return { id, label: m.displayName || id, note: FREE_GEMINI.has(id) ? 'Gratis con límites' : PAID_GEMINI.has(id) ? 'De pago' : undefined, recommended: recommended.has(id) };
      });
  } else {
    const res = await fetch('https://openrouter.ai/api/v1/models');
    if (!res.ok) throw new Error(`OpenRouter respondió con un error (${res.status}).`);
    const data = await res.json();
    list = ((data.data ?? []) as { id: string; name?: string; pricing?: { prompt?: string; completion?: string } }[]).map((m) => ({
      id: m.id,
      label: m.name || m.id,
      note: m.pricing ? perBusinessNote(Number(m.pricing.prompt), Number(m.pricing.completion)) : undefined,
      recommended: recommended.has(m.id),
    }));
  }
  return list.sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.label.localeCompare(b.label));
}

/** Prueba la clave de forma barata: pide la lista de modelos (Gemini) o consulta /key (OpenRouter). */
export async function testConnection(provider: AiProvider, key: string): Promise<string> {
  if (!key.trim()) throw new Error('Pega primero la clave.');
  if (provider === 'gemini') {
    const models = await listModels('gemini', key);
    return `Funciona: Gemini ofrece ${models.length} modelos.`;
  }
  const res = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` } });
  if (res.status === 401 || res.status === 403) throw new Error('La clave de OpenRouter no es válida.');
  if (!res.ok) throw new Error(`OpenRouter respondió con un error (${res.status}).`);
  return 'Funciona: OpenRouter aceptó la clave.';
}

export { DEFAULT_MODELS };
