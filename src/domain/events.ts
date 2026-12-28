import { ActivityType, ApproachChannel } from '../types';

/**
 * Esquema de eventos (Fase 0). Cada acción que importa queda como un evento inmutable: es la base de la trazabilidad,
 * de las métricas de campaña y de la auditoría. Hoy se guarda en el navegador; en la Fase 1 se sube a `lead_events`
 * sin cambiar este formato.
 */
export type DomainEventType =
  | 'lead.guardado'
  | 'lead.ficha_abierta'
  | 'lead.analizado'
  | 'lead.etapa_cambiada'
  | 'lead.bloqueado'
  | 'contacto.registrado'
  | 'contacto.respondio'
  | 'propuesta.generada'
  | 'diagnostico.generado'
  | 'cliente_misterioso.registrado'
  | 'demo.agendada'
  | 'busqueda.realizada';

export interface DomainEvent {
  /** Único: sirve para no duplicar al sincronizar con el backend. */
  id: string;
  type: DomainEventType;
  /** Fecha y hora ISO del suceso. */
  at: string;
  /** Id del lugar en Google Places; vacío en eventos que no son de un negocio (p. ej. una búsqueda). */
  leadId: string;
  /** Organización (tenant). Hoy siempre null; en el SaaS la rellena el servidor. */
  tenantId: string | null;
  /** Quién lo hizo. Hoy siempre null; en el SaaS, el usuario autenticado. */
  actorId: string | null;
  /** Datos propios del evento: canal, etapa, zona… Solo datos propios, nunca contenido de Google. */
  payload: Record<string, string | number | boolean | null>;
}

/** Cómo se traduce cada acción del historial actual a un evento del dominio. */
const TYPE_BY_ACTIVITY: Record<ActivityType, DomainEventType | null> = {
  ficha: 'lead.ficha_abierta',
  guardado: 'lead.guardado',
  analisis: 'lead.analizado',
  etapa: 'lead.etapa_cambiada',
  acercamiento: 'contacto.registrado',
  respondio: 'contacto.respondio',
  no_contactar: 'lead.bloqueado',
  propuesta: 'propuesta.generada',
  diagnostico: 'diagnostico.generado',
  cliente_misterioso: 'cliente_misterioso.registrado',
  demo_agendada: 'demo.agendada',
  // Aperturas de enlaces: no son hechos del negocio, se quedan en el historial pero no generan evento.
  llamada: null,
  whatsapp: null,
  correo: null,
  web: null,
  maps: null,
};

const newEventId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function makeEvent(type: DomainEventType, leadId: string, payload: DomainEvent['payload'] = {}, at: Date = new Date()): DomainEvent {
  return { id: newEventId(), type, at: at.toISOString(), leadId, tenantId: null, actorId: null, payload };
}

/** Evento que corresponde a una acción del historial, o null si esa acción no es un hecho que haya que registrar. */
export function eventFromActivity(
  activity: ActivityType,
  leadId: string,
  detail: { channel?: ApproachChannel; stage?: string; note?: string } = {},
  at: Date = new Date()
): DomainEvent | null {
  const type = TYPE_BY_ACTIVITY[activity];
  if (!type) return null;
  const payload: DomainEvent['payload'] = {};
  if (detail.channel) payload.channel = detail.channel;
  if (detail.stage) payload.stage = detail.stage;
  return makeEvent(type, leadId, payload, at);
}
