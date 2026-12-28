import { BusinessLead } from '../types';
import { isRealPlace } from './reputation';

export const MAX_COMPETITORS = 3;

/** Lo que la persona revisa a mano en Google Maps: la API no dice si el dueño respondió ni si las fotos son recientes. */
export interface ManualChecks {
  /** De las últimas 10 reseñas, cuántas no tienen respuesta. undefined = no se revisó y no se menciona. */
  unanswered?: number;
  /** Cuántas reseñas se miraron (10, o menos si el negocio tiene menos). */
  reviewed: number;
  oldPhotos: boolean;
  incompleteInfo: boolean;
}

export interface Diagnosis {
  findings: { text: string; good: boolean }[];
  actions: string[];
  /** Las reseñas muestran un problema de atención: el paso natural es ReservasIA. */
  suggestReservas: boolean;
}

/** Zona para buscar competidores: barrio y ciudad de la dirección, sin la calle ni el país. */
export function zoneOf(lead: Pick<BusinessLead, 'formattedAddress'>): string {
  const parts = (lead.formattedAddress || '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/\d/.test(p) && !/^colombia$/i.test(p));
  return [...new Set(parts)].slice(0, 2).join(', ');
}

/** Negocios comparables: reales, abiertos, con calificación y distintos del propio (los de más reseñas primero). */
export function comparableBusinesses(lead: BusinessLead, results: BusinessLead[]): BusinessLead[] {
  const seen = new Set([lead.id]);
  return results
    .filter((r) => {
      if (seen.has(r.id) || !isRealPlace(r.id)) return false;
      seen.add(r.id);
      return (!r.businessStatus || r.businessStatus === 'OPERATIONAL') && typeof r.rating === 'number' && (r.userRatingCount ?? 0) > 0;
    })
    .sort((a, b) => (b.userRatingCount ?? 0) - (a.userRatingCount ?? 0));
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Hallazgos y acciones: solo con datos consultados o revisados a mano, sin prometer resultados. */
export function buildDiagnosis(lead: BusinessLead, competitors: BusinessLead[], checks: ManualChecks): Diagnosis {
  const findings: Diagnosis['findings'] = [];
  const count = lead.userRatingCount ?? 0;
  const top = competitors.reduce((max, c) => Math.max(max, c.userRatingCount ?? 0), 0);

  if (count === 0) {
    findings.push({ good: false, text: `Tu ficha todavía no tiene reseñas.${top ? ` El negocio comparado que más tiene suma ${top}.` : ''}` });
  } else if (competitors.length > 0) {
    findings.push(
      count >= top
        ? { good: true, text: `Tienes ${plural(count, 'reseña', 'reseñas')}, igual o más que los negocios comparados.` }
        : { good: false, text: `Tienes ${plural(count, 'reseña', 'reseñas')}; el negocio comparado que más tiene suma ${top}.` }
    );
  }

  if (typeof lead.rating === 'number' && count > 0 && competitors.length > 0) {
    const avg = competitors.reduce((sum, c) => sum + (c.rating ?? 0), 0) / competitors.length;
    const mine = Number(lead.rating.toFixed(1));
    const theirs = Number(avg.toFixed(1));
    const base = `Tu calificación es ${mine.toFixed(1)} y el promedio de los negocios comparados es ${theirs.toFixed(1)}.`;
    findings.push({ good: mine >= theirs, text: count < 5 ? `${base} Con tan pocas reseñas, una sola opinión la cambia mucho.` : base });
  }

  if (checks.unanswered !== undefined && checks.reviewed > 0) {
    const n = Math.min(checks.unanswered, checks.reviewed);
    findings.push(
      n > 0
        ? {
            good: false,
            text: checks.reviewed === 1 ? 'Tu única reseña no tiene respuesta.' : `De tus últimas ${checks.reviewed} reseñas, ${n} ${n === 1 ? 'no tiene' : 'no tienen'} respuesta.`,
          }
        : { good: true, text: `Respondiste ${checks.reviewed === 1 ? 'tu única reseña' : `tus últimas ${checks.reviewed} reseñas`}.` }
    );
  }
  const complaints = lead.placeDetails?.complaintCount ?? 0;
  if (complaints > 0) {
    findings.push({
      good: false,
      text: `${complaints} de las ${lead.placeDetails?.reviewCount || complaints} reseñas que leímos ${complaints === 1 ? 'menciona' : 'mencionan'} que no contestan o que cuesta pedir cita.`,
    });
  }
  if (checks.oldPhotos) findings.push({ good: false, text: 'Las fotos de la ficha están desactualizadas o son muy pocas.' });
  if (checks.incompleteInfo) findings.push({ good: false, text: 'A la ficha le falta información: horario, servicios, enlace o descripción.' });

  const actions = [
    checks.unanswered === 0
      ? 'Mantener al día las respuestas a cada reseña, buena o mala.'
      : 'Responder todas las reseñas, también las negativas, con un tono cordial y aprobado por ti.',
    'Pedir la reseña a todos los clientes por igual, con un código QR en el local y un enlace por WhatsApp.',
  ];
  if (checks.oldPhotos || checks.incompleteInfo) actions.push('Completar la ficha: fotos recientes, horario, servicios y enlaces.');
  actions.push('No ofrecer descuentos ni regalos a cambio de reseñas: Google lo prohíbe y puede retirarlas.');

  return { findings, actions, suggestReservas: complaints > 0 };
}
