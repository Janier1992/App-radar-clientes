import { activeAi } from './aiSettings';

const URLS = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

export class AiError extends Error {
  constructor(message: string, readonly kind: 'sin_clave' | 'limite_dia' | 'clave' | 'respuesta' | 'red' = 'red') {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mensaje en cristiano a partir de un error de cualquiera de los dos proveedores. */
function explain(status: number, body: unknown): { message: string; kind: AiError['kind']; retryMs?: number } {
  const first = Array.isArray(body) ? body[0] : body;
  const err = (first as { error?: { message?: string; details?: { retryDelay?: string }[] } } | undefined)?.error;
  const retry = err?.details?.find((d) => d?.retryDelay)?.retryDelay;
  const retryMs = retry ? Number.parseFloat(retry) * 1000 : undefined;
  if (status === 401 || status === 403) return { message: 'La clave de IA no es válida o no tiene permiso. Revísala en Ajustes.', kind: 'clave' };
  if (status === 429) {
    if (retryMs !== undefined && retryMs < 30_000) return { message: 'Límite por minuto de la IA.', kind: 'red', retryMs };
    return { message: 'Se agotó el límite del día de esta IA. Cambia de proveedor en Ajustes (Gemini u OpenRouter) o espera.', kind: 'limite_dia' };
  }
  if (status === 503) return { message: 'La IA está saturada ahora mismo.', kind: 'red', retryMs: 3000 };
  return { message: err?.message || `La IA respondió con un error (${status}).`, kind: 'red' };
}

async function callOnce(system: string, user: string, maxTokens: number): Promise<string> {
  const ai = activeAi();
  if (!ai) throw new AiError('Falta la clave de IA. Pégala en Ajustes.', 'sin_clave');
  const body: Record<string, unknown> =
    ai.provider === 'gemini'
      ? { model: ai.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], reasoning_effort: 'low' } // en Gemini el razonamiento cuenta como respuesta: sin tope
      : { model: ai.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, response_format: { type: 'json_object' }, reasoning: { effort: 'low' } };
  for (let attempt = 0; ; attempt += 1) {
    let res: Response;
    try {
      res = await fetch(URLS[ai.provider], { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.key}` }, body: JSON.stringify(body) });
    } catch {
      throw new AiError('No se pudo conectar con la IA. Revisa tu conexión.');
    }
    if (res.ok) {
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw new AiError('La IA devolvió una respuesta vacía. Inténtalo de nuevo.', 'respuesta');
      return text;
    }
    const info = explain(res.status, await res.json().catch(() => null));
    if (info.retryMs !== undefined && attempt < 2) {
      await sleep(info.retryMs);
      continue;
    }
    throw new AiError(info.message, info.kind);
  }
}

/** Saca el JSON aunque el modelo lo envuelva en ``` o añada texto alrededor. */
export function parseJsonLoose(text: string): unknown {
  const clean = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const a = clean.indexOf('{');
    const b = clean.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(clean.slice(a, b + 1));
    throw new Error('JSON inválido');
  }
}

/**
 * Pide una respuesta JSON y la comprueba con `validate` (que devuelve el objeto limpio o lanza un error con el motivo).
 * Si viene mal, la pide otra vez una vez, diciéndole qué falló; si sigue mal, avisa para que se intente de nuevo.
 */
export async function aiJson<T>(opts: { system: string; user: string; maxTokens?: number; validate: (raw: unknown) => T }): Promise<T> {
  let lastProblem = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const user = attempt === 0 ? opts.user : `${opts.user}\n\nTu respuesta anterior no sirvió (${lastProblem}). Responde de nuevo solo con el JSON pedido.`;
    const text = await callOnce(opts.system, user, opts.maxTokens ?? 3000);
    try {
      return opts.validate(parseJsonLoose(text));
    } catch (err) {
      lastProblem = err instanceof Error ? err.message : 'formato incorrecto';
    }
  }
  throw new AiError('La IA no devolvió una respuesta utilizable. Inténtalo de nuevo.', 'respuesta');
}
