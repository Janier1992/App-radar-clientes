import { BusinessLead, MysteryClient } from '../types';
import { Sector, detectSector } from './outreachMessage';

/** Prefijo de los puntos que aporta el cliente misterioso en el desglose de la oportunidad. */
export const MYSTERY_LABEL = 'Cliente misterioso';
/** Prefijo de los puntos que aportan las quejas de atención en las reseñas. */
export const COMPLAINT_LABEL = 'Reseñas que se quejan de la atención';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Consulta de un cliente real, adaptada al tipo de negocio. Se puede editar antes de enviarla. */
export function defaultMysteryMessage(lead: BusinessLead): string {
  const sector: Sector = detectSector(lead);
  const ask: Record<Sector, string> = {
    salud: 'Hola, buenas. ¿Tienen cita disponible esta semana? Quisiera saber cuánto cuesta la primera consulta. Gracias.',
    vehiculos: 'Hola, buenas. ¿Tienen espacio esta semana para una revisión de mi carro? Quisiera saber cuánto cuesta. Gracias.',
    gastronomia: 'Hola, buenas. ¿Tienen mesa disponible para este fin de semana? ¿Hasta qué hora atienden? Gracias.',
    formacion: 'Hola, buenas. ¿Tienen cupos disponibles y una clase de prueba esta semana? ¿Cuánto cuesta? Gracias.',
    belleza: 'Hola, buenas. ¿Tienen cita disponible esta semana? Quisiera saber cuánto cuesta el servicio. Gracias.',
    general: 'Hola, buenas. ¿Atienden hoy? Quisiera saber disponibilidad y precios. Gracias.',
  };
  return ask[sector];
}

export const mysteryState = (m?: MysteryClient): 'sin_empezar' | 'esperando' | 'contestado' =>
  !m?.startedAt ? 'sin_empezar' : m.answeredAt ? 'contestado' : 'esperando';

/** Milisegundos que lleva esperando (o que tardaron en contestar). */
export function mysteryElapsedMs(m: MysteryClient | undefined, now: number = Date.now()): number | null {
  if (!m?.startedAt) return null;
  const end = m.answeredAt ? new Date(m.answeredAt).getTime() : now;
  return Math.max(0, end - new Date(m.startedAt).getTime());
}

/** «2 h 15 min», «8 min», «45 s». */
export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  if (h > 0) return `${h} h ${min} min`;
  if (min > 0) return `${min} min`;
  return `${sec} s`;
}

/** Puntos de oportunidad según lo que tardaron en contestar (o si llevan mucho sin hacerlo). */
export function mysteryPoints(m: MysteryClient | undefined, now: number = Date.now()): { points: number; label: string } | null {
  const ms = mysteryElapsedMs(m, now);
  if (ms === null) return null;
  if (m!.answeredAt) {
    const t = formatElapsed(ms);
    if (ms > 12 * HOUR) return { points: 20, label: `${MYSTERY_LABEL}: tardaron ${t} en contestar (+20)` };
    if (ms > 2 * HOUR) return { points: 12, label: `${MYSTERY_LABEL}: tardaron ${t} en contestar (+12)` };
    if (ms <= 15 * MINUTE) return { points: -10, label: `${MYSTERY_LABEL}: contestaron rápido, en ${t} (-10)` };
    return { points: 0, label: `${MYSTERY_LABEL}: tardaron ${t} en contestar (0)` };
  }
  if (ms > 12 * HOUR) return { points: 22, label: `${MYSTERY_LABEL}: llevan más de 12 h sin contestar (+22)` };
  return null;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** Reemplaza en el desglose los puntos de un origen (por prefijo de etiqueta) y recalcula la oportunidad. */
export function withScoreItem(
  lead: BusinessLead,
  prefix: string,
  item: { points: number; label: string } | null
): BusinessLead {
  const previous = lead.scoreBreakdown.filter((b) => b.label.startsWith(prefix));
  const rest = lead.scoreBreakdown.filter((b) => !b.label.startsWith(prefix));
  const delta = (item?.points ?? 0) - previous.reduce((acc, b) => acc + b.points, 0);
  const next = item
    ? [...rest, { label: item.label, points: item.points, type: (item.points > 0 ? 'positive' : item.points < 0 ? 'negative' : 'neutral') as 'positive' | 'negative' | 'neutral' }]
    : rest;
  return { ...lead, scoreBreakdown: next, opportunityScore: clamp(lead.opportunityScore + delta) };
}

/** Aplica el resultado actual del cliente misterioso a la oportunidad del negocio. */
export const applyMysteryScore = (lead: BusinessLead, now: number = Date.now()): BusinessLead =>
  withScoreItem(lead, MYSTERY_LABEL, mysteryPoints(lead.mystery, now));

// ---- Quejas de atención en reseñas ----

const COMPLAINT_PATTERN =
  /(no (me )?(contestan|contest[oó]|responden|respondi[oó]|respondieron|atienden|atendieron|cogen|contesta|responde)|nunca (contestan|responden|atienden|contesta|responde)|no contestan (el )?(tel[eé]fono|whatsapp|mensajes?|llamadas?)|dif[ií]cil (agendar|conseguir|pedir|comunicarse|contactar)|imposible (agendar|comunicarse|contactar|conseguir)|no (hay|dan) respuesta|sin respuesta|no (se )?(logra|pude|puedo) (comunicar|contactar|agendar)|cuesta (pedir|agendar|conseguir) (una )?cita|nadie (contesta|responde|atiende))/i;

export const isComplaintReview = (text: string) => COMPLAINT_PATTERN.test(text);

/** +25 con la primera queja y +5 por cada una más, hasta +35. */
export function complaintPoints(count: number): { points: number; label: string } | null {
  if (count <= 0) return null;
  const points = Math.min(35, 25 + (count - 1) * 5);
  return { points, label: `${COMPLAINT_LABEL} (${count}) (+${points})` };
}
