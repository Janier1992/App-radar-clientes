import { BusinessLead, PlaceReview } from '../types';

export type ScoreItem = { label: string; points: number; type: 'positive' | 'negative' | 'neutral' };

/** Los negocios de demostración (sin clave de Google) usan ids «place-…»: nunca deben aparecer en un diagnóstico. */
export const isRealPlace = (id: string) => Boolean(id) && !id.startsWith('place-');

/** Enlace oficial de Google para dejar una reseña en la ficha de este negocio; '' si es un negocio de demostración. */
export const reviewLink = (placeId: string) =>
  isRealPlace(placeId) ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}` : '';

/**
 * Cuánto necesita este negocio mejorar su reputación en Google (0 a 100). Es independiente de la «oportunidad»
 * digital, que premia lo contrario: buena calificación y muchas reseñas.
 */
export function reputationScore(
  lead: Pick<BusinessLead, 'rating' | 'userRatingCount' | 'nationalPhoneNumber' | 'businessStatus' | 'placeDetails'>
): { score: number; breakdown: ScoreItem[] } {
  if (lead.businessStatus === 'CLOSED_PERMANENTLY') {
    return { score: 0, breakdown: [{ label: 'Negocio cerrado permanentemente', points: 0, type: 'neutral' }] };
  }
  const items: ScoreItem[] = [];
  const add = (label: string, points: number) =>
    items.push({ label: points > 0 ? `${label} (+${points})` : label, points, type: points > 0 ? 'positive' : 'neutral' });

  add('Base de prospección', 10);

  const count = lead.userRatingCount ?? 0;
  if (count === 0) add('Todavía no tiene reseñas en Google', 45);
  else if (count < 10) add(`Muy pocas reseñas: ${count}`, 35);
  else if (count < 30) add(`Pocas reseñas: ${count}`, 25);
  else if (count < 100) add(`Volumen medio de reseñas: ${count}`, 10);
  else add(`Buen volumen de reseñas: ${count}`, 0);

  // Con menos de 5 reseñas la calificación cambia con una sola opinión: no se usa como señal.
  if (typeof lead.rating === 'number' && count >= 5) {
    const r = lead.rating;
    if (r < 3.5) add(`Calificación baja: ${r.toFixed(1)}`, 35);
    else if (r < 4) add(`Calificación mejorable: ${r.toFixed(1)}`, 28);
    else if (r < 4.3) add(`Calificación aceptable: ${r.toFixed(1)}`, 18);
    else if (r < 4.6) add(`Calificación buena, con margen: ${r.toFixed(1)}`, 8);
    else add(`Calificación excelente: ${r.toFixed(1)}`, 0);
  } else if (count > 0) {
    add('Calificación poco representativa (menos de 5 reseñas)', 0);
  }

  const complaints = lead.placeDetails?.complaintCount ?? 0;
  if (complaints > 0) add(`Reseñas que se quejan de la atención: ${complaints}`, Math.min(15, 10 + (complaints - 1) * 5));

  if (lead.nationalPhoneNumber) add('Teléfono disponible para contactarlo', 10);

  return { score: Math.min(100, items.reduce((sum, i) => sum + i.points, 0)), breakdown: items };
}

// ---- Reseñas de Google: solo en memoria ----
// Las condiciones de Google Places no permiten guardar su contenido (salvo el id del lugar). El texto de las reseñas
// y el horario viven mientras la app está abierta; en el negocio solo queda nuestra conclusión (cuántas quejas hay).

export interface SessionReviews {
  reviews: PlaceReview[];
  weekdayDescriptions?: string[];
}

const session = new Map<string, SessionReviews>();
export const getSessionReviews = (id: string) => session.get(id);
export const setSessionReviews = (id: string, data: SessionReviews) => {
  session.set(id, data);
};

/** Quita del negocio el texto de reseñas y el horario que versiones anteriores guardaban en el navegador. */
export function withoutGoogleContent(lead: BusinessLead): BusinessLead {
  const d = lead.placeDetails as (BusinessLead['placeDetails'] & Partial<SessionReviews>) | undefined;
  if (!d || (d.reviews === undefined && d.weekdayDescriptions === undefined)) return lead;
  return {
    ...lead,
    placeDetails: { fetchedAt: d.fetchedAt, complaintCount: d.complaintCount ?? 0, reviewCount: d.reviewCount ?? d.reviews?.length ?? 0 },
  };
}
