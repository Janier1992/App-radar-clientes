import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiJson, parseJsonLoose } from '../services/ai/aiClient';
import { activeAi, loadAiSettings, maskKey, saveAiSettings } from '../services/ai/aiSettings';
import { proposeApps, buildDemoPrompt } from '../services/ai/demoApps';
import { fakeLead, useMemoryStorage } from './helpers';

const reply = (content: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => (status === 200 ? { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } : content),
});

beforeEach(() => {
  useMemoryStorage();
  saveAiSettings({ ...loadAiSettings(), provider: 'gemini', geminiKey: 'g-key-1234', openrouterKey: '' });
});
afterEach(() => vi.unstubAllGlobals());

describe('ajustes de IA', () => {
  it('de una clave solo se ven los cuatro últimos caracteres', () => {
    expect(maskKey('sk-or-abcdef1234')).toBe('••••1234');
  });
  it('sin clave elegida usa la del otro proveedor', () => {
    saveAiSettings({ ...loadAiSettings(), provider: 'gemini', geminiKey: '', openrouterKey: 'or-key' });
    expect(activeAi()?.provider).toBe('openrouter');
  });
  it('sin ninguna clave no hay IA', () => {
    saveAiSettings({ ...loadAiSettings(), geminiKey: '', openrouterKey: '' });
    expect(activeAi()).toBeNull();
  });
});

describe('cliente de IA', () => {
  it('saca el JSON aunque venga envuelto', () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Claro: {"a":2} listo')).toEqual({ a: 2 });
  });
  it('si la respuesta viene mal, la pide otra vez una sola vez', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply('esto no es json')).mockResolvedValueOnce(reply({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const out = await aiJson({ system: 's', user: 'u', validate: (r) => r as { ok: boolean } });
    expect(out.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('si sigue mal, avisa en vez de romperse', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('basura')));
    await expect(aiJson({ system: 's', user: 'u', validate: (r) => r })).rejects.toThrow(/Inténtalo de nuevo/);
  });
  it('con clave inválida lo dice con palabras normales', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply({ error: { message: 'x' } }, 401)));
    await expect(aiJson({ system: 's', user: 'u', validate: (r) => r })).rejects.toThrow(/clave/i);
  });
  it('sin clave pide pegarla en Ajustes', async () => {
    saveAiSettings({ ...loadAiSettings(), geminiKey: '', openrouterKey: '' });
    await expect(aiJson({ system: 's', user: 'u', validate: (r) => r })).rejects.toThrow(/Ajustes/);
  });
});

describe('propuesta de apps para la demo', () => {
  const app = (name: string) => ({ name, whatItDoes: 'Hace algo útil para el negocio', whyThem: 'Tienen 120 reseñas y no contestan a tiempo', screens: ['Agenda', 'Panel', 'Cliente'] });
  it('rechaza una web o unas preguntas frecuentes disfrazadas de app', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply({ apps: [{ ...app('Página web bonita'), whatItDoes: 'una página web con info' }, app('App Dos'), app('App Tres')] })));
    await expect(proposeApps(fakeLead())).rejects.toThrow();
  });
  it('exige exactamente tres', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply({ apps: [app('App Uno'), app('App Dos')] })));
    await expect(proposeApps(fakeLead())).rejects.toThrow();
  });
  it('el prompt lleva los datos reales del negocio y marca lo que no se sabe; con negocio inventado no filtra los reales', async () => {
    const design = { assistantName: 'Lola', tone: 'cercana', knows: ['a', 'bb'], does: ['c', 'dd'], neverDoes: ['e', 'ff'], exampleConversation: [1, 2, 3, 4].map((i) => ({ who: i % 2 ? 'cliente' : 'asistente', text: `mensaje ${i}` })), sampleServices: [{ name: 'Corte', minutes: 30 }, { name: 'Tinte', minutes: 60 }, { name: 'Peinado', minutes: 45 }], sampleStaff: ['Ana'], visualDirection: 'Cálido y limpio', images: ['Fachada'], moments: ['uno', 'dos', 'tres'] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reply({ apps: [app('App Uno'), app('App Dos'), app('App Tres')] })).mockResolvedValue(reply(design)));
    const lead = fakeLead();
    const state = await proposeApps(lead);
    const real = await buildDemoPrompt(lead, state, 0, false);
    expect(real.chosen!.prompt).toContain('Peluquería Prueba');
    expect(real.chosen!.prompt).toContain('(por confirmar)');
    const fake = await buildDemoPrompt(lead, state, 0, true);
    expect(fake.chosen!.prompt).not.toContain('Peluquería Prueba');
    expect(fake.chosen!.prompt).toContain('300 000 00 01');
  });
});
