import { AppQuotaSettings, BusinessLead, SearchLogEntry, SellerProfile, TrackedBusiness } from '../types';
import { BlockedEntry } from '../services/doNotContact';
import { OutreachSettings } from '../services/outreachSettings';
import { DomainEvent, DomainEventType } from '../domain/events';

/**
 * Contratos de acceso a datos (Fase 0). La app habla SOLO con estas interfaces; hoy las cumple el navegador
 * (`localRepositories`) y en la Fase 1 las cumplirá el backend sin tocar pantallas ni lógica.
 * Son síncronas a propósito: la app es local-first. El backend se conectará escuchando `onChange` y subiendo
 * los cambios en segundo plano (o con una implementación que guarde localmente y sincronice después).
 */
export interface SnapshotRepository<T> {
  /** Lo guardado, o el valor por defecto si no hay nada o está dañado. */
  load(): T;
  save(value: T): void;
}

export interface EventQuery {
  leadId?: string;
  type?: DomainEventType;
  /** Solo eventos desde esta fecha ISO. */
  since?: string;
}

/** Registro inmutable de hechos: solo se agrega, nunca se edita. */
export interface EventRepository {
  append(event: DomainEvent): void;
  list(query?: EventQuery): DomainEvent[];
  count(): number;
}

export type Collection = 'leads' | 'tracked' | 'searches' | 'blocked' | 'sellerProfile' | 'quota' | 'outreachSettings' | 'events';

export interface Repositories {
  leads: SnapshotRepository<BusinessLead[]>;
  tracked: SnapshotRepository<TrackedBusiness[]>;
  searches: SnapshotRepository<SearchLogEntry[]>;
  blocked: SnapshotRepository<BlockedEntry[]>;
  /** null = todavía no hay perfil guardado (la app pone el suyo por defecto). */
  sellerProfile: SnapshotRepository<SellerProfile | null>;
  quota: SnapshotRepository<AppQuotaSettings | null>;
  outreachSettings: SnapshotRepository<OutreachSettings>;
  events: EventRepository;
}
