import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localRepositories, MAX_LOCAL_EVENTS, onChange, repos, setRepositories } from '../repositories';
import { makeEvent } from '../domain/events';
import { STORAGE_KEYS } from '../services/storageKeys';
import { fakeLead, useMemoryStorage } from './helpers';

let mem: Record<string, string>;
beforeEach(() => {
  mem = useMemoryStorage();
  setRepositories(localRepositories);
});

describe('repositorio de leads', () => {
  it('guarda y recupera', () => {
    repos().leads.save([fakeLead()]);
    expect(repos().leads.load().map((l) => l.id)).toEqual(['ChIJtest1']);
  });

  it('un guardado dañado no rompe la app', () => {
    mem[STORAGE_KEYS.leads] = JSON.stringify({ no: 'es una lista' });
    expect(repos().leads.load()).toEqual([]);
  });

  it('al leer limpia el texto de reseñas de Google que versiones anteriores guardaban', () => {
    const old = fakeLead({ placeDetails: { fetchedAt: 'x', complaintCount: 2, reviews: [{ text: 'contenido de Google' }], weekdayDescriptions: ['lunes'] } as never });
    mem[STORAGE_KEYS.leads] = JSON.stringify([old]);
    const [lead] = repos().leads.load();
    expect(JSON.stringify(lead)).not.toContain('contenido de Google');
    expect(lead.placeDetails?.complaintCount).toBe(2);
  });
});

describe('repositorio de perfil y cuota', () => {
  it('sin nada guardado devuelve null para que la app ponga el suyo', () => {
    expect(repos().sellerProfile.load()).toBeNull();
    expect(repos().quota.load()).toBeNull();
  });
});

describe('repositorio de ajustes de mensajes', () => {
  it('completa con los valores por defecto lo que falte', () => {
    mem[STORAGE_KEYS.outreachSettings] = JSON.stringify({ useEmojis: false });
    const s = repos().outreachSettings.load();
    expect(s.useEmojis).toBe(false);
    expect(typeof s.whatsappTarget).toBe('string');
  });
});

describe('registro de eventos', () => {
  it('agrega, filtra y cuenta', () => {
    repos().events.append(makeEvent('lead.guardado', 'a'));
    repos().events.append(makeEvent('contacto.registrado', 'a', { channel: 'whatsapp' }));
    repos().events.append(makeEvent('lead.guardado', 'b'));
    expect(repos().events.count()).toBe(3);
    expect(repos().events.list({ leadId: 'a' })).toHaveLength(2);
    expect(repos().events.list({ type: 'lead.guardado' })).toHaveLength(2);
  });

  it('no duplica un evento con el mismo id (sincronizar dos veces no repite)', () => {
    const e = makeEvent('lead.guardado', 'a');
    repos().events.append(e);
    repos().events.append(e);
    expect(repos().events.count()).toBe(1);
  });

  it('guarda solo los más recientes', () => {
    const base = Array.from({ length: MAX_LOCAL_EVENTS }, (_, i) => ({ ...makeEvent('lead.guardado', 'x'), id: `old-${i}` }));
    mem[STORAGE_KEYS.events] = JSON.stringify(base);
    repos().events.append(makeEvent('lead.guardado', 'nuevo'));
    expect(repos().events.count()).toBe(MAX_LOCAL_EVENTS);
    expect(repos().events.list({ leadId: 'nuevo' })).toHaveLength(1);
    expect(repos().events.list().some((e) => e.id === 'old-0')).toBe(false);
  });

  it('los eventos nacen sin organización ni usuario (los pondrá el servidor)', () => {
    const e = makeEvent('lead.guardado', 'a');
    expect(e.tenantId).toBeNull();
    expect(e.actorId).toBeNull();
  });
});

describe('aviso de cambios (enganche para el backend)', () => {
  it('avisa cuando se guarda una colección', () => {
    const fn = vi.fn();
    const off = onChange(fn);
    repos().leads.save([]);
    repos().events.append(makeEvent('lead.guardado', 'a'));
    off();
    repos().leads.save([]);
    expect(fn.mock.calls.map(([e]) => e.collection)).toEqual(['leads', 'events']);
  });

  it('un oyente que falla no impide guardar', () => {
    const off = onChange(() => {
      throw new Error('falla');
    });
    expect(() => repos().leads.save([fakeLead()])).not.toThrow();
    off();
    expect(repos().leads.load()).toHaveLength(1);
  });
});
