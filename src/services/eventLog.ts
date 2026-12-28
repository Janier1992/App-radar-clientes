import { ActivityType, ApproachChannel } from '../types';
import { eventFromActivity, makeEvent } from '../domain/events';
import { repos } from '../repositories';

/** Registra en el log de eventos lo que pasó con un negocio. Si la acción no es un hecho (abrir un enlace), no hace nada. */
export function recordActivityEvent(
  type: ActivityType,
  leadId: string,
  detail: { channel?: ApproachChannel; stage?: string; note?: string } = {}
) {
  const event = eventFromActivity(type, leadId, detail);
  if (event) repos().events.append(event);
}

/** Una búsqueda hecha: zona, nicho y cuántos negocios devolvió (sin datos de Google). */
export function recordSearchEvent(zone: string, niche: string, resultsCount: number) {
  repos().events.append(makeEvent('busqueda.realizada', '', { zone, niche, resultsCount }));
}
