import type { SupabaseClient } from '@supabase/supabase-js';
import type { DomainEvent, DomainEventType } from '../domain/events';
import type { RemoteLead, RemoteSnapshot, RemoteStore, SnapshotName } from './types';

const url = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined;

/** ¿Está configurado el servidor? Sin las dos variables, la app sigue 100 % local. */
export const isBackendConfigured = Boolean(url && anonKey);

let client: Promise<SupabaseClient> | null = null;

/** Se carga bajo demanda: quien no usa cuenta no descarga nada de Supabase. */
export function getSupabase(): Promise<SupabaseClient> {
  if (!isBackendConfigured) return Promise.reject(new Error('El servidor no está configurado.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true } })
  );
  return client;
}

const fail = (what: string, error: { message: string } | null) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};
const CHUNK = 200;
const chunks = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

/** Organización del usuario conectado (se crea sola al registrarse). */
export async function fetchOrgId(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.from('memberships').select('org_id').limit(1).maybeSingle();
  fail('No se pudo leer tu organización', error);
  if (!data?.org_id) throw new Error('Tu cuenta aún no tiene organización. Cierra sesión y vuelve a entrar.');
  return data.org_id as string;
}

export function supabaseStore(sb: SupabaseClient, orgId: string, actorId: string | null): RemoteStore {
  return {
    async pullLeads() {
      const { data, error } = await sb.from('leads').select('id,data,updated_at,deleted').eq('org_id', orgId);
      fail('No se pudieron traer los negocios', error);
      return (data ?? []).map((r): RemoteLead => ({ id: r.id, data: r.data, updatedAt: r.updated_at, deleted: r.deleted }));
    },
    async pushLeads(rows) {
      for (const part of chunks(rows)) {
        const { error } = await sb.from('leads').upsert(part.map((r) => ({ org_id: orgId, id: r.id, data: r.data, updated_at: r.updatedAt, deleted: r.deleted })));
        fail('No se pudieron subir los negocios', error);
      }
    },
    async pullSnapshots() {
      const { data, error } = await sb.from('snapshots').select('collection,data,updated_at').eq('org_id', orgId);
      fail('No se pudieron traer tus listas', error);
      const out: Partial<Record<SnapshotName, RemoteSnapshot>> = {};
      for (const r of data ?? []) out[r.collection as SnapshotName] = { data: r.data, updatedAt: r.updated_at };
      return out;
    },
    async pushSnapshot(name, data, updatedAt) {
      const { error } = await sb.from('snapshots').upsert({ org_id: orgId, collection: name, data, updated_at: updatedAt });
      fail('No se pudo subir una lista', error);
    },
    async pullEvents(since) {
      let q = sb.from('lead_events').select('id,type,at,lead_id,actor_id,payload').eq('org_id', orgId).order('at', { ascending: false }).limit(5000);
      if (since) q = q.gte('at', since);
      const { data, error } = await q;
      fail('No se pudo traer el registro de eventos', error);
      return (data ?? []).map((r): DomainEvent => ({ id: r.id, type: r.type as DomainEventType, at: r.at, leadId: r.lead_id, tenantId: orgId, actorId: r.actor_id, payload: r.payload ?? {} }));
    },
    async pushEvents(events) {
      for (const part of chunks(events)) {
        const rows = part.map((e) => ({ org_id: orgId, id: e.id, type: e.type, at: e.at, lead_id: e.leadId, actor_id: actorId, payload: e.payload }));
        // Si el evento ya está en el servidor, se ignora (nunca se edita).
        const { error } = await sb.from('lead_events').upsert(rows, { onConflict: 'org_id,id', ignoreDuplicates: true });
        fail('No se pudieron subir los eventos', error);
      }
    },
  };
}
