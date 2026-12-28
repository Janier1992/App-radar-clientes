import { readJson, writeJson } from '../storage';
import { STORAGE_KEYS } from '../storageKeys';

export type AiProvider = 'gemini' | 'openrouter';

/** Claves y modelos de cada proveedor, guardados por separado: cambiar de uno a otro no pierde nada. */
export interface AiSettings {
  provider: AiProvider;
  geminiKey: string;
  openrouterKey: string;
  geminiModel: string;
  openrouterModel: string;
}

export const PROVIDER_LABELS: Record<AiProvider, string> = { gemini: 'Google Gemini', openrouter: 'OpenRouter' };
export const DEFAULT_MODELS: Record<AiProvider, string> = { gemini: 'gemini-2.5-flash', openrouter: 'anthropic/claude-haiku-5.5' };
/** Modelos que la app recomienda y marca en la lista (si el proveedor los ofrece). */
export const RECOMMENDED_MODELS: Record<AiProvider, string[]> = {
  gemini: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
  openrouter: ['anthropic/claude-haiku-5.5'],
};

const KEY = STORAGE_KEYS.aiSettings;
const DEFAULTS: AiSettings = { provider: 'gemini', geminiKey: '', openrouterKey: '', geminiModel: DEFAULT_MODELS.gemini, openrouterModel: DEFAULT_MODELS.openrouter };

/** La clave de Gemini del archivo .env (build) sigue valiendo si no se ha pegado ninguna en Ajustes. */
const envGeminiKey = () => (typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : '') || '';

export const loadAiSettings = (): AiSettings => readJson<AiSettings>(KEY, DEFAULTS);
export const saveAiSettings = (s: AiSettings) => writeJson(KEY, s);

export const keyOf = (s: AiSettings, p: AiProvider) => ((p === 'gemini' ? s.geminiKey || envGeminiKey() : s.openrouterKey) || '').trim();
export const modelOf = (s: AiSettings, p: AiProvider) => ((p === 'gemini' ? s.geminiModel : s.openrouterModel) || DEFAULT_MODELS[p]).trim();

/** De una clave guardada solo se enseñan los cuatro últimos caracteres. */
export const maskKey = (key: string) => (key ? `••••${key.slice(-4)}` : '');

/**
 * Con qué proveedor se trabaja: el elegido si tiene clave; si no la tiene y el otro sí, el otro.
 * Mirar una pestaña de Ajustes nunca deja sin IA.
 */
export function activeAi(s: AiSettings = loadAiSettings()): { provider: AiProvider; key: string; model: string } | null {
  const other: AiProvider = s.provider === 'gemini' ? 'openrouter' : 'gemini';
  for (const p of [s.provider, other]) {
    const key = keyOf(s, p);
    if (key) return { provider: p, key, model: modelOf(s, p) };
  }
  return null;
}

export const isAiConfigured = () => activeAi() !== null;
