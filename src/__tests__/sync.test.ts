import { beforeEach, describe, expect, it } from 'vitest';
import { mergeBlocked, mergeLeads, mergeTracked } from '../backend/merge';
import { createSyncEngine } from '../backend/sync';
import type { RemoteLead, RemoteSnapshot, RemoteStore, SnapshotName } from '../backend/types';
import type { DomainEvent } from '../domain/events';
import { makeEvent } from '../domain/events';
import { localRepositories } from '../repositories';
import { STORAGE_KEYS } from '../services/storageKeys';
import { fakeLead, useMemoryStorage } from './helpers';

const rl = (id: string, updatedAt: string, deleted = false, name = id): RemoteLead => ({ id, data: fakeLead({ id, name, updatedAt }), updatedAt, deleted });

describe('fusión de negocios entre dispositivos', () => {
  const now = '2026-06-01T00:00:00Z';
  it('sube lo nuevo y trae lo que falta', () => {
    const r = mergeLeads([fakeLead({ id: 'a', savedAt: '2026-01-01' })], [rl('b', '2026-01-02')], new Set(), now);
    expect(r.leads.map((l) => l.id).sort()).toEqual(['a', 'b']);
    expect(r.toPush.map((p) => p.id)).toEqual(['a']);
  });
  it('gana el cambio más reciente', () => {
    const local = fakeLead({ id: 'a', name: 'local', updatedAt: '2026-03-01' });
    expect(mergeLeads([local], [rl('a', '2026-02-01', false, 'remoto')], new Set(['a']), now).leads[0].name).toBe('local');
    expect(mergeLeads([local], [rl('a', '2026-04-01', false, 'remoto')], new Set(['a']), now).leads[0].name).toBe('remoto');
  });
  it('quitar un negocio aquí lo quita en el servidor; quitarlo allá lo quita aquí', () => {
    const removedHere = mergeLeads([], [rl('a', '2026-01-01')], new Set(['a']), now);
    expect(removedHere.leads).toEqual([]);
    expect(removedHere.toPush[0]).toMatchObject({ id: 'a', deleted: true, updatedAt: now });
    const removedThere = mergeLeads([fakeLead({ id: 'a', savedAt: '2026-01-01' })], [rl('a', '2026-02-01', true)], new Set(['a']), now);
    expect(removedThere.leads).toEqual([]);
  });
  it('un negocio vuelto a guardar después de quitarse en otro dispositivo se conserva', () => {
    const r = mergeLeads([fakeLead({ id: 'a', savedAt: '2026-03-01' })], [rl('a', '2026-02-01', true)], new Set(['a']), now);
    expect(r.leads).toHaveLength(1);
  });
  it('lo que llega del servidor no trae texto de Google', () => {
    const dirty = { id: 'a', updatedAt: '2026-02-01', deleted: false, data: fakeLead({ id: 'a', placeDetails: { fetchedAt: 'x', complaintCount: 1, reviews: [{ text: 'contenido de Google' }] } as never }) };
    expect(JSON.stringify(mergeLeads([], [dirty], new Set(), now).leads)).not.toContain('contenido de Google');
  });
  it('nunca se pierde un bloqueo de «no contactar»', () => {
    const b = (id: string) => ({ id, name: id, phone: '1', at: 'x' });
    expect(mergeBlocked([b('a')], [b('b')]).map((x) => x.id).sort()).toEqual(['a', 'b']);
  });
  it('el historial de un negocio junta los eventos de ambos dispositivos', () => {
    const ev = (id: string, at: string) => ({ id, type: 'ficha' as const, at });
    const t = (events: ReturnType<typeof ev>[], last: string) => ({ id: 'a', lead: fakeLead(), firstSeenAt: '2026-01-01', lastActivityAt: last, events });
    const m = mergeTracked([t([ev('1', '2026-02-01')], '2026-02-01')], [t([ev('2', '2026-03-01')], '2026-03-01')]);
    expect(m[0].events.map((e) => e.id)).toEqual(['2', '1']);
  });
});

/** Servidor en memoria. */
function fakeServer() {
  const leads = new Map<string, RemoteLead>();
  const snaps: Partial<Record<SnapshotName, RemoteSnapshot>> = {};
  const events = new Map<string, DomainEvent>();
  const store: RemoteStore = {
    pullLeads: async () => [...leads.values()],
    pushLeads: async (rows) => rows.forEach((r) => leads.set(r.id, r)),
    pullSnapshots: async () => ({ ...snaps }),
    pushSnapshot: async (n, data, updatedAt) => void (snaps[n] = { data, updatedAt }),
    pullEvents: async () => [...events.values()],
    pushEvents: async (es) => es.forEach((e) => events.set(e.id, e)),
  };
  return { store, leads, snaps, events };
}

describe('motor de sincronización', () => {
  let server: ReturnType<typeof fakeServer>;
  beforeEach(() => {
    server = fakeServer();
  });
  it('lo guardado en un dispositivo aparece en el otro', async () => {
    useMemoryStorage();
    localRepositories.leads.save([fakeLead({ id: 'x', savedAt: '2026-01-01' })]);
    localRepositories.events.append(makeEvent('lead.guardado', 'x'));
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(server.leads.get('x')?.deleted).toBe(false);
    expect(server.events.size).toBe(1);

    useMemoryStorage(); // dispositivo B, vacío
    let applied = 0;
    await createSyncEngine(server.store, 'org1', { onRemoteApplied: () => applied++ }).syncNow();
    expect(localRepositories.leads.load().map((l) => l.id)).toEqual(['x']);
    expect(localRepositories.events.count()).toBe(1);
    expect(applied).toBe(1);
  });

  it('quitar un negocio en B lo quita en A en la siguiente sincronización', async () => {
    const a = useMemoryStorage();
    localRepositories.leads.save([fakeLead({ id: 'x', savedAt: '2026-01-01' })]);
    await createSyncEngine(server.store, 'org1').syncNow();
    const snapshotA = { ...a };

    useMemoryStorage(); // dispositivo B
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(localRepositories.leads.load()).toHaveLength(1);
    localRepositories.leads.save([]);
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(server.leads.get('x')?.deleted).toBe(true);

    useMemoryStorage(snapshotA); // vuelve el dispositivo A
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(localRepositories.leads.load()).toEqual([]);
  });

  it('el perfil más reciente gana y volver a guardar lo mismo no cuenta como cambio', async () => {
    useMemoryStorage();
    const profile = { name: 'A', companyOrAgency: 'A', servicesOffered: [], valueProposition: '', defaultTone: 'cercano' as const };
    localRepositories.sellerProfile.save(profile);
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(server.snaps.sellerProfile?.data).toMatchObject({ name: 'A' });

    // Dispositivo B con un perfil por defecto que la app guarda al abrir, sin que nadie lo edite
    useMemoryStorage();
    const engineB = createSyncEngine(server.store, 'org1');
    await engineB.start();
    expect(localRepositories.sellerProfile.load()).toMatchObject({ name: 'A' });
    engineB.stop();
  });

  it('la clave de Google nunca se sube', async () => {
    useMemoryStorage();
    localRepositories.quota.save({ googleCloudApiKey: 'AIzaSecreta', monthlyPlacesCallsCount: 0, monthlyPlacesCallsLimit: 1, alertThreshold: 1, lastResetMonth: 'x' } as never);
    localRepositories.leads.save([fakeLead({ id: 'x', savedAt: '2026-01-01' })]);
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(JSON.stringify([...server.leads.values(), server.snaps, [...server.events.values()]])).not.toContain('AIzaSecreta');
  });

  it('si el servidor falla, los datos locales no se tocan y avisa', async () => {
    useMemoryStorage();
    localRepositories.leads.save([fakeLead({ id: 'x', savedAt: '2026-01-01' })]);
    const broken: RemoteStore = { ...server.store, pullLeads: async () => { throw new Error('sin red'); } };
    const statuses: string[] = [];
    await createSyncEngine(broken, 'org1', { onStatus: (s) => statuses.push(s) }).syncNow();
    expect(statuses.at(-1)).toBe('error');
    expect(localRepositories.leads.load()).toHaveLength(1);
  });

  it('otra cuenta en el mismo navegador empieza de cero (no mezcla organizaciones)', async () => {
    const mem = useMemoryStorage();
    localRepositories.leads.save([fakeLead({ id: 'x', savedAt: '2026-01-01' })]);
    await createSyncEngine(server.store, 'org1').syncNow();
    expect(JSON.parse(mem[STORAGE_KEYS.syncState]).orgId).toBe('org1');
    await createSyncEngine(server.store, 'org2').syncNow();
    expect(JSON.parse(mem[STORAGE_KEYS.syncState]).orgId).toBe('org2');
  });
});
