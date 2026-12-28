import { BusinessLead } from '../types';
import { cleanColombianPhoneNumber } from './phoneUtils';
import { repos } from '../repositories';

/** Negocios que pidieron no recibir más mensajes. Se guarda en el navegador, como el resto de los datos. */
export interface BlockedEntry {
  id: string; // id del lugar en Google Places
  name: string;
  phone: string; // teléfono normalizado (57XXXXXXXXXX) para reconocerlo aunque aparezca con otro id
  at: string; // ISO
  reason?: string;
}

export const loadBlocked = (): BlockedEntry[] => repos().blocked.load();
export const saveBlocked = (list: BlockedEntry[]) => repos().blocked.save(list);

export const normalizePhone = (raw?: string) => cleanColombianPhoneNumber(raw) || '';

export function addBlocked(list: BlockedEntry[], lead: BusinessLead, reason?: string): BlockedEntry[] {
  if (list.some((b) => b.id === lead.id)) return list;
  return [
    { id: lead.id, name: lead.name, phone: normalizePhone(lead.nationalPhoneNumber), at: new Date().toISOString(), reason },
    ...list,
  ];
}

export const removeBlocked = (list: BlockedEntry[], id: string) => list.filter((b) => b.id !== id);

/** Un negocio está bloqueado por su id o por su teléfono (por si Google lo devuelve con otro id). */
export function isBlocked(list: BlockedEntry[], lead: BusinessLead): boolean {
  if (list.length === 0) return false;
  const phone = normalizePhone(lead.nationalPhoneNumber);
  return list.some((b) => b.id === lead.id || (phone !== '' && b.phone === phone));
}
