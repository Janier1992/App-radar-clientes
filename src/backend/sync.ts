import { localRepositories, onChange } from '../repositories';
import type { Collection } from '../repositories/types';
import { readJson, writeJson } from '../services/storage';
import { STORAGE_KEYS } from '../services/storageKeys';
import { mergeBlocked, mergeLeads, mergeSearches, mergeTracked } from './merge';
import type { RemoteStore, SnapshotName } from './types';

interface SyncState {
  orgId: string;
  knownLeadIds: string[];
  /** Fecha del último cambio local de perfil/ajustes (gana el más reciente). */
  localStamp: Partial<Record<LwwName, string>>;
  /** Contenido de perfil/ajustes la última vez que se sincronizó: si no cambió, volver a guardarlo no cuenta como edición. */
  localHash: Partial<Record<LwwName, string>>;
  eventsPushedUpTo: string;
  lastSyncAt: string | null;
}

type LwwName = 'sellerProfile' | 'outreachSettings';
export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error';

const freshState = (orgId: string): SyncState => ({ orgId, knownLeadIds: [], localStamp: {}, localHash: {}, eventsPushedUpTo: '', lastSyncAt: null });

/**
 * Sincronización local-first: la app sigue leyendo y escribiendo en el navegador; este motor sube los cambios
 * (con una pequeña espera para agruparlos) y trae los de otros dispositivos. Si algo falla, no se pierde nada local.
 */
export function createSyncEngine(store: RemoteStore, orgId: string, opts: { debounceMs?: number; onStatus?: (s: SyncStatus, detail?: string) => void; onRemoteApplied?: () => void } = {}) {
  const debounceMs = opts.debounceMs ?? 1500;
  const load = (): SyncState => {
    const s = readJson<SyncState | null>(STORAGE_KEYS.syncState, null);
    // Otra cuenta en este navegador: se empieza de cero para no mezclar datos de organizaciones distintas.
    return s && s.orgId === orgId ? { ...freshState(orgId), ...s } : freshState(orgId);
  };
  const save = (s: SyncState) => writeJson(STORAGE_KEYS.syncState, s);
  const setStatus = (s: SyncStatus, detail?: string) => opts.onStatus?.(s, detail);

  let applying = false; // true mientras se escribe lo que llegó del servidor (no hay que volver a subirlo)
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let again = false;
  let off: (() => void) | null = null;

  let changedLocally = false;
  const apply = (fn: () => void) => {
    changedLocally = true;
    applying = true;
    try {
      fn();
    } finally {
      applying = false;
    }
  };

  async function runOnce() {
    const state = load();
    const now = new Date().toISOString();
    changedLocally = false;
    setStatus('syncing');

    // 1. Negocios guardados
    const remoteLeads = await store.pullLeads();
    const merged = mergeLeads(localRepositories.leads.load(), remoteLeads, new Set(state.knownLeadIds), now);
    apply(() => localRepositories.leads.save(merged.leads));
    if (merged.toPush.length) await store.pushLeads(merged.toPush);
    state.knownLeadIds = merged.leads.map((l) => l.id);

    // 2. Listas que se unen sin perder nada
    const snaps = await store.pullSnapshots();
    const union = async <T>(name: SnapshotName, local: T[], remote: T[], merge: (l: T[], r: T[]) => T[], write: (v: T[]) => void) => {
      const result = merge(local, remote);
      apply(() => write(result));
      if (JSON.stringify(result) !== JSON.stringify(remote)) await store.pushSnapshot(name, result, now);
    };
    await union('blocked', localRepositories.blocked.load(), (snaps.blocked?.data as never[]) ?? [], mergeBlocked, (v) => localRepositories.blocked.save(v));
    await union('tracked', localRepositories.tracked.load(), (snaps.tracked?.data as never[]) ?? [], mergeTracked, (v) => localRepositories.tracked.save(v));
    await union('searches', localRepositories.searches.load(), (snaps.searches?.data as never[]) ?? [], mergeSearches, (v) => localRepositories.searches.save(v));

    // 3. Perfil y ajustes: gana el cambio más reciente
    const lww = async (name: LwwName, hasLocal: boolean, readLocal: () => unknown, writeLocal: (v: never) => void) => {
      const remote = snaps[name];
      const localStamp = state.localStamp[name] ?? '';
      if (remote && remote.updatedAt > localStamp) {
        apply(() => writeLocal(remote.data as never));
        state.localStamp[name] = remote.updatedAt;
        state.localHash[name] = JSON.stringify(readLocal());
      } else if (hasLocal && (!remote || localStamp > remote.updatedAt)) {
        const stamp = localStamp || now;
        await store.pushSnapshot(name, readLocal(), stamp);
        state.localStamp[name] = stamp;
        state.localHash[name] = JSON.stringify(readLocal());
      }
    };
    await lww('sellerProfile', localRepositories.sellerProfile.load() !== null, () => localRepositories.sellerProfile.load(), (v) => localRepositories.sellerProfile.save(v));
    await lww('outreachSettings', Boolean(state.localStamp.outreachSettings), () => localRepositories.outreachSettings.load(), (v) => localRepositories.outreachSettings.save(v));

    // 4. Eventos: se suben los nuevos y se traen los de otros dispositivos
    const localEvents = localRepositories.events.list();
    const fresh = localEvents.filter((e) => e.at > state.eventsPushedUpTo);
    if (fresh.length) {
      await store.pushEvents(fresh);
      state.eventsPushedUpTo = fresh.reduce((m, e) => (e.at > m ? e.at : m), state.eventsPushedUpTo);
    }
    const known = new Set(localEvents.map((e) => e.id));
    const incoming = (await store.pullEvents()).filter((e) => !known.has(e.id));
    apply(() => incoming.forEach((e) => localRepositories.events.append(e)));

    state.lastSyncAt = now;
    save(state);
    setStatus('ok');
    if (changedLocally) opts.onRemoteApplied?.();
  }

  /** Sincroniza ahora. Si ya hay una en curso, pide otra al terminar (no se pisan). */
  function syncNow(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          await runOnce();
        } while (again);
      } catch (e) {
        console.warn('Sincronización fallida:', e);
        setStatus('error', e instanceof Error ? e.message : String(e));
      } finally {
        running = null;
      }
    })();
    return running;
  }

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), debounceMs);
  };

  return {
    /** Empieza a escuchar los cambios locales y hace la primera sincronización. */
    start(): Promise<void> {
      off = onChange((e: { collection: Collection }) => {
        if (applying) return;
        if (e.collection === 'sellerProfile' || e.collection === 'outreachSettings') {
          const s = load();
          const now = JSON.stringify(e.collection === 'sellerProfile' ? localRepositories.sellerProfile.load() : localRepositories.outreachSettings.load());
          if (s.localHash[e.collection] !== now) {
            s.localHash[e.collection] = now;
            s.localStamp[e.collection] = new Date().toISOString();
            save(s);
          }
        }
        if (e.collection !== 'quota') schedule(); // la clave de Google nunca se sube
      });
      return syncNow();
    },
    stop() {
      off?.();
      off = null;
      if (timer) clearTimeout(timer);
    },
    syncNow,
    lastSyncAt: () => load().lastSyncAt,
  };
}
