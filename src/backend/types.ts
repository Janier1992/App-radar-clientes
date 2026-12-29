import type { DomainEvent } from '../domain/events';

/** Una fila de negocio guardado en el servidor. `deleted` es una «lápida»: avisa a los demás dispositivos que se quitó. */
export interface RemoteLead {
  id: string;
  data: unknown;
  updatedAt: string;
  deleted: boolean;
}

export type SnapshotName = 'tracked' | 'searches' | 'blocked' | 'sellerProfile' | 'outreachSettings';

export interface RemoteSnapshot {
  data: unknown;
  updatedAt: string;
}

/** Lo único que el motor de sincronización necesita del servidor. Hoy lo cumple Supabase; en las pruebas, uno en memoria. */
export interface RemoteStore {
  pullLeads(): Promise<RemoteLead[]>;
  pushLeads(rows: RemoteLead[]): Promise<void>;
  pullSnapshots(): Promise<Partial<Record<SnapshotName, RemoteSnapshot>>>;
  pushSnapshot(name: SnapshotName, data: unknown, updatedAt: string): Promise<void>;
  pullEvents(since?: string): Promise<DomainEvent[]>;
  pushEvents(events: DomainEvent[]): Promise<void>;
}
