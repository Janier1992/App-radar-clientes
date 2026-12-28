/** Qué enlaces se comparten: el de la aplicación y el del video (`ambos`), solo la aplicación o solo el video. */
export type ShareLinks = 'ambos' | 'app' | 'video';

/** Ajustes editables de los mensajes (se guardan en el navegador y se aplican a todos los textos que genera la app). */
export interface OutreachSettings {
  greeting: string; // reemplaza «¡Hola! 👋» al inicio del primer mensaje en tono cercano
  contactLine: string; // dato de contacto que se agrega al final (teléfono, web…)
  signature: string; // firma final
  demoMinutes: number; // duración de la demo que se propone
  reservasUrl: string; // enlace de ReservasIA que se envía en los mensajes (si queda vacío se usa el oficial)
  tiendlyUrl: string; // enlace de Tiendly que se envía (si queda vacío se usa el oficial)
  shareLinks: ShareLinks; // qué enlaces llevan los mensajes de ReservasIA y Tiendly: la app, el video o ambos
  reservasVideoUrl: string; // enlace del video de ReservasIA (si queda vacío se usa la página de video de esta misma app)
  tiendlyVideoUrl: string; // enlace del video de Tiendly (si queda vacío se usa la página de video de esta misma app)
  tiendlyOffer: string; // condición comercial de Tiendly que se menciona en los mensajes (opcional)
  offerLanding: boolean; // ofrecer landing page a negocios sin web propia
  // Tarjeta digital (ver digitalCard.ts): datos que se codifican dentro del enlace
  cardRole: string; // frase o cargo
  cardPhone: string; // WhatsApp / teléfono
  cardEmail: string;
  cardWeb: string;
  includeCardLink: boolean; // agregar el enlace de la tarjeta al final de los mensajes
  // Propuesta comercial: textos libres para poder escribir rangos («Desde $900.000 COP»)
  priceLanding: string; // landing page (pago único)
  priceReservasSetup: string; // implementación de ReservasIA (pago único)
  priceReservasMonthly: string; // ReservasIA (mensualidad)
  priceReputationSetup: string; // puesta al día de la ficha de Google (pago único)
  priceReputationMonthly: string; // gestión de reputación (mensualidad)
  proposalValidityDays: number; // vigencia de la propuesta
  proposalTerms: string; // condiciones, una por línea (forma de pago, tiempos…)
  founderOffer: string; // condición especial para clientes fundadores (opcional)
  goalSaved: number; // objetivo semanal: negocios guardados en la lista
  goalContacted: number; // objetivo semanal: negocios contactados
  goalInterested: number; // objetivo semanal: negocios interesados (respondieron o pasaron a reunión)
  notificationsEnabled: boolean; // avisos del navegador con demos y seguimientos pendientes
  whatsappTarget: 'auto' | 'web' | 'app'; // dónde se abre el chat: automático (web en computador, app en celular), WhatsApp Web o la app
  useEmojis: boolean; // quitar los emojis de los mensajes si el dispositivo los muestra como cuadros con «?»
}

export const TIENDLY_APP_URL = 'https://app-barrio.vercel.app/';

export const DEFAULT_OUTREACH_SETTINGS: OutreachSettings = {
  greeting: '',
  contactLine: '',
  signature: '',
  demoMinutes: 10,
  reservasUrl: '',
  tiendlyUrl: '',
  shareLinks: 'ambos',
  reservasVideoUrl: '',
  tiendlyVideoUrl: '',
  tiendlyOffer: 'Tiendly Barrio: $29.900/mes, con 7 días gratis para probarlo',
  offerLanding: true,
  cardRole: '',
  cardPhone: '',
  cardEmail: '',
  cardWeb: '',
  includeCardLink: false,
  priceLanding: '',
  priceReservasSetup: '',
  priceReservasMonthly: '',
  priceReputationSetup: '',
  priceReputationMonthly: '',
  proposalValidityDays: 15,
  proposalTerms: '',
  founderOffer: '',
  goalSaved: 20,
  goalContacted: 10,
  goalInterested: 3,
  notificationsEnabled: false,
  whatsappTarget: 'auto',
  useEmojis: true,
};

const KEY = 'radar_outreach_settings';

export function loadOutreachSettings(): OutreachSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULT_OUTREACH_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  } catch {
    return DEFAULT_OUTREACH_SETTINGS;
  }
}

export function saveOutreachSettings(settings: OutreachSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch (e) {
    console.warn('No se pudieron guardar los ajustes de mensajes:', e);
  }
}

// Copia activa que leen los generadores de mensajes; App la actualiza cada vez que cambian los ajustes.
let active: OutreachSettings = DEFAULT_OUTREACH_SETTINGS;
let activeCardUrl = '';
export const getOutreachSettings = () => active;
export const setActiveOutreachSettings = (settings: OutreachSettings, cardUrl = '') => {
  active = settings;
  activeCardUrl = cardUrl;
};

/**
 * Quita los emojis (y sus modificadores) cuando están desactivados en Ajustes, dejando el texto limpio.
 * Sirve para dispositivos o versiones de WhatsApp que los muestran como cuadros con «?».
 */
export function applyEmojiPolicy(text: string): string {
  if (active.useEmojis) return text;
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Aplica los ajustes al texto final: duración de la demo, saludo, dato de contacto, firma y emojis. */
export function applyOutreachSettings(text: string, options: { signature?: boolean } = {}): string {
  const s = active;
  let out = text;
  const minutes = Math.min(60, Math.max(5, Math.round(s.demoMinutes) || 10));
  if (minutes !== 10) out = out.replace(/\b10 minutos\b/g, `${minutes} minutos`);
  if (s.greeting.trim() && out.startsWith('¡Hola! 👋')) out = s.greeting.trim() + out.slice('¡Hola! 👋'.length);
  if (options.signature !== false) {
    const card = s.includeCardLink && activeCardUrl ? `💼 Mi tarjeta: ${activeCardUrl}` : '';
    const tail = [s.contactLine.trim(), card, s.signature.trim()].filter(Boolean);
    if (tail.length > 0) out = `${out}\n\n${tail.join('\n')}`;
  }
  return applyEmojiPolicy(out);
}

/** Enlace de Tiendly vigente: el de Ajustes o, si está vacío, el oficial. */
export const getTiendlyUrl = () => getOutreachSettings().tiendlyUrl.trim() || TIENDLY_APP_URL;

/** Página pública de video de esta misma app (/?video=<solución>), o '' si no corre en un navegador. */
const ownVideoPage = (id: 'tiendly' | 'reservasia') =>
  typeof window !== 'undefined' && window.location?.origin?.startsWith('http') ? `${window.location.origin}/?video=${id}` : '';

/** Página con el video de Tiendly: la de Ajustes o, si está vacía, la que sirve esta misma app. */
export const getTiendlyVideoUrl = () => getOutreachSettings().tiendlyVideoUrl.trim() || ownVideoPage('tiendly');

/** Página con el video de ReservasIA: la de Ajustes o, si está vacía, la que sirve esta misma app. */
export const getReservasVideoUrl = () => getOutreachSettings().reservasVideoUrl.trim() || ownVideoPage('reservasia');

/** Enlaces que realmente se incluyen según la opción elegida en Ajustes (si falta el del video, se usa el de la app). */
export function pickLinks(appUrl: string, videoUrl: string): { app: string; video: string } {
  const mode = getOutreachSettings().shareLinks;
  if (!videoUrl) return { app: appUrl, video: '' };
  if (mode === 'app') return { app: appUrl, video: '' };
  if (mode === 'video') return { app: '', video: videoUrl };
  return { app: appUrl, video: videoUrl };
}

/**
 * Bloque de enlaces para WhatsApp. Con ambos, primero la app (WhatsApp arma la vista previa con el PRIMER enlace) y luego el video.
 * Devuelve '' si no hay ningún enlace.
 */
export function linkBlock(appIntro: string, videoOnlyIntro: string, appUrl: string, videoUrl: string): string {
  const { app, video } = pickLinks(appUrl, videoUrl);
  if (app && video) return `🔗 ${appIntro}\n${app}\n\n🎥 Y si prefieren verlo primero en un video:\n${video}`;
  if (app) return `🔗 ${appIntro}\n${app}`;
  if (video) return `🎥 ${videoOnlyIntro}\n${video}`;
  return '';
}

/** Líneas de enlaces para un correo (texto plano). */
export function emailLinkLines(appLabel: string, appUrl: string, videoUrl: string): string[] {
  const { app, video } = pickLinks(appUrl, videoUrl);
  return [...(app ? ['', `${appLabel} ${app}`] : []), ...(video ? ['', `Video de cómo funciona: ${video}`] : [])];
}
