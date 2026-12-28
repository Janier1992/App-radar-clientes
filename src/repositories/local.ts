import { AppQuotaSettings, BusinessLead, SearchLogEntry, SellerProfile, TrackedBusiness } from '../types';
import type { BlockedEntry } from '../services/doNotContact';
import { DEFAULT_OUTREACH_SETTINGS, OutreachSettings } from '../services/outreachSettings';
import { withoutGoogleContent } from '../services/reputation';
import { STORAGE_KEYS } from '../services/storageKeys';
import { readJson, writeJson } from '../services/storage';
import { emitChange } from './changeBus';
import { Collection, EventQuery, EventRepository, Repositories, SnapshotRepository } from './types';
import { DomainEvent } from '../domain/events';

/** Tope de eventos guardados en el navegador (los más recientes). El backend no tendrá este límite. */
export const MAX_LOCAL_EVENTS = 5000;

/** El valor por defecto es una función para no leer otros módulos al cargar este (evita ciclos de importación). */
function snapshot<T>(collection: Collection, key: string, fallback: () => T, normalize: (v: T) => T = (v) => v): SnapshotRepository<T> {
  return {
    load: () => {
      const base = fallback();
      const value = readJson<T>(key, base);
      // Guardado dañado (por ejemplo un objeto donde va una lista): se usa el valor por defecto.
      if (Array.isArray(base) !== Array.isArray(value)) return base;
      return normalize(value);
    },
    save: (value) => {
      writeJson(key, value);
      emitChange(collection);
    },
  };
}

const localEvents: EventRepository = {
  append(event) {
    const all = readJson<DomainEvent[]>(STORAGE_KEYS.events, []);
    if (!Array.isArray(all) || all.some((e) => e.id === event.id)) return;
    all.push(event);
    writeJson(STORAGE_KEYS.events, all.length > MAX_LOCAL_EVENTS ? all.slice(all.length - MAX_LOCAL_EVENTS) : all);
    emitChange('events');
  },
  list(query: EventQuery = {}) {
    const all = readJson<DomainEvent[]>(STORAGE_KEYS.events, []);
    if (!Array.isArray(all)) return [];
    return all.filter(
      (e) => (!query.leadId || e.leadId === query.leadId) && (!query.type || e.type === query.type) && (!query.since || e.at >= query.since)
    );
  },
  count: () => {
    const all = readJson<DomainEvent[]>(STORAGE_KEYS.events, []);
    return Array.isArray(all) ? all.length : 0;
  },
};

/** Implementación actual: todo en el navegador. */
export const localRepositories: Repositories = {
  // Los leads guardados antes de cumplir las condiciones de Google Places pueden traer texto de reseñas: se limpia al leer.
  leads: snapshot<BusinessLead[]>('leads', STORAGE_KEYS.leads, () => [], (list) => list.map(withoutGoogleContent)),
  tracked: snapshot<TrackedBusiness[]>('tracked', STORAGE_KEYS.tracked, () => [], (list) => list.map((t) => (t?.lead ? { ...t, lead: withoutGoogleContent(t.lead) } : t))),
  searches: snapshot<SearchLogEntry[]>('searches', STORAGE_KEYS.searches, () => []),
  blocked: snapshot<BlockedEntry[]>('blocked', STORAGE_KEYS.blocked, () => []),
  sellerProfile: snapshot<SellerProfile | null>('sellerProfile', STORAGE_KEYS.sellerProfile, () => null),
  quota: snapshot<AppQuotaSettings | null>('quota', STORAGE_KEYS.quota, () => null),
  outreachSettings: snapshot<OutreachSettings>('outreachSettings', STORAGE_KEYS.outreachSettings, () => DEFAULT_OUTREACH_SETTINGS, (s) => ({ ...DEFAULT_OUTREACH_SETTINGS, ...s })),
  events: localEvents,
};
