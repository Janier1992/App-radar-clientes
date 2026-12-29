import type { BusinessLead, SearchLogEntry, TrackedBusiness } from '../types';
import type { BlockedEntry } from '../services/doNotContact';
import { withoutGoogleContent } from '../services/reputation';
import type { RemoteLead } from './types';

/** Fecha que dice qué tan reciente es un negocio guardado. */
export const leadStamp = (l: BusinessLead): string => l.updatedAt ?? l.savedAt ?? '';

export interface LeadMerge {
  leads: BusinessLead[];
  /** Filas que el servidor aún no tiene (o tiene más viejas). */
  toPush: RemoteLead[];
}

/**
 * Fusiona los negocios de este dispositivo con los del servidor, uno por uno: gana el más reciente.
 * `knownIds` = negocios que ya habían sido sincronizados; si ya no están aquí, se quitaron en este dispositivo.
 */
export function mergeLeads(local: BusinessLead[], remote: RemoteLead[], knownIds: ReadonlySet<string>, nowIso: string): LeadMerge {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const out: BusinessLead[] = [];
  const toPush: RemoteLead[] = [];
  const localIds = new Set<string>();

  for (const lead of local) {
    localIds.add(lead.id);
    const r = remoteById.get(lead.id);
    const stamp = leadStamp(lead) || nowIso;
    if (!r) {
      out.push(lead);
      toPush.push({ id: lead.id, data: lead, updatedAt: stamp, deleted: false });
    } else if (r.deleted) {
      // Quitado en otro dispositivo: solo se conserva si aquí se volvió a guardar después.
      if (stamp > r.updatedAt) {
        out.push(lead);
        toPush.push({ id: lead.id, data: lead, updatedAt: stamp, deleted: false });
      }
    } else if (stamp > r.updatedAt) {
      out.push(lead);
      toPush.push({ id: lead.id, data: lead, updatedAt: stamp, deleted: false });
    } else if (stamp < r.updatedAt) {
      out.push(withoutGoogleContent(r.data as BusinessLead));
    } else {
      out.push(lead);
    }
  }

  for (const r of remote) {
    if (localIds.has(r.id) || r.deleted) continue;
    if (knownIds.has(r.id)) {
      // Estaba sincronizado y aquí ya no está: se quitó en este dispositivo.
      toPush.push({ id: r.id, data: r.data, updatedAt: nowIso, deleted: true });
    } else {
      out.push(withoutGoogleContent(r.data as BusinessLead));
    }
  }
  return { leads: out, toPush };
}

/** Une dos listas por id sin perder nada; si un id está en ambas, `pick` decide cuál queda. */
export function unionById<T extends { id: string }>(local: T[], remote: T[], pick: (a: T, b: T) => T): T[] {
  const map = new Map<string, T>();
  for (const item of [...remote, ...local]) {
    const prev = map.get(item.id);
    map.set(item.id, prev ? pick(prev, item) : item);
  }
  return [...map.values()];
}

export const mergeBlocked = (local: BlockedEntry[], remote: BlockedEntry[]): BlockedEntry[] =>
  // Nunca se pierde un bloqueo: es una protección legal. Quitarlo se hace desde Ajustes en cada dispositivo.
  unionById(local, remote, (a) => a);

export const mergeSearches = (local: SearchLogEntry[], remote: SearchLogEntry[], max = 200): SearchLogEntry[] =>
  unionById(local, remote, (a) => a)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, max);

export function mergeTracked(local: TrackedBusiness[], remote: TrackedBusiness[]): TrackedBusiness[] {
  return unionById(local, remote, (a, b) => {
    const [newer, older] = a.lastActivityAt >= b.lastActivityAt ? [a, b] : [b, a];
    const seen = new Set(newer.events.map((e) => e.id));
    const events = [...newer.events, ...older.events.filter((e) => !seen.has(e.id))].sort((x, y) => y.at.localeCompare(x.at));
    return { ...newer, firstSeenAt: a.firstSeenAt < b.firstSeenAt ? a.firstSeenAt : b.firstSeenAt, events };
  });
}
