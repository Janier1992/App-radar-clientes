import { BusinessLead, SellerProfile } from '../types';
import { applyOutreachSettings, getOutreachSettings, getReservasVideoUrl, linkBlock } from './outreachSettings';
import { composeTiendlyMessage } from './tiendlyMessage';
import { composeReputationMessage } from './reputationMessage';

export type OutreachTone = 'cercano' | 'profesional' | 'directo';

/** Secuencia de acercamiento: primer mensaje y tres seguimientos escalonados. */
export type OutreachStep = 'primer_contacto' | 'seguimiento_1' | 'seguimiento_2' | 'cierre';

export const OUTREACH_STEPS: OutreachStep[] = ['primer_contacto', 'seguimiento_1', 'seguimiento_2', 'cierre'];

export const STEP_LABELS: Record<OutreachStep, string> = {
  primer_contacto: 'Primer contacto',
  seguimiento_1: 'Seguimiento 1',
  seguimiento_2: 'Seguimiento 2',
  cierre: 'Cierre amable',
};

/** Días de espera tras enviar cada paso antes de sugerir el siguiente. */
export const STEP_WAIT_DAYS: Record<OutreachStep, number> = {
  primer_contacto: 2,
  seguimiento_1: 3,
  seguimiento_2: 4,
  cierre: 0,
};

/** Paso que toca según cuántos acercamientos ya se registraron (null = secuencia completa). */
export function nextStepForCount(approachCount: number): OutreachStep | null {
  return OUTREACH_STEPS[approachCount] ?? null;
}

/** Aplicación de ReservasIA: es el enlace que se envía a los negocios para que conozcan el servicio. */
export const RESERVASIA_APP_URL = 'https://reservas-ia-app.vercel.app/';

/** Presentación comercial en PDF (opcional: solo se usa en «Enviar con el PDF adjunto»), publicada junto a la app. */
export const RESERVASIA_PDF_PATH = '/docs/ReservasIA-Presentacion-Comercial.pdf';
export const RESERVASIA_PDF_NAME = 'ReservasIA-Presentacion-Comercial.pdf';

/** Enlace de ReservasIA para los mensajes: el configurado en Ajustes o, si está vacío, el oficial. */
export const getReservasIaUrl = () => getOutreachSettings().reservasUrl.trim() || RESERVASIA_APP_URL;

const DEFAULT_SELLER: SellerProfile = {
  name: 'Synflow',
  companyOrAgency: 'SynflowIA SaaS',
  servicesOffered: [],
  valueProposition: '',
  defaultTone: 'cercano',
};

/** Lee el perfil guardado en Ajustes para que los botones de las listas no necesiten recibirlo por props. */
export function loadSellerProfile(): SellerProfile {
  try {
    const stored = localStorage.getItem('radar_seller_profile');
    if (stored) return { ...DEFAULT_SELLER, ...JSON.parse(stored) };
  } catch {
    /* sin perfil guardado: se usan los valores por defecto */
  }
  return DEFAULT_SELLER;
}

export type Sector = 'salud' | 'vehiculos' | 'gastronomia' | 'formacion' | 'belleza' | 'general';

/** Frase de ReservasIA adaptada al rubro (según los casos de uso de la presentación comercial). */
export const SECTOR_LINES: Record<Sector, string> = {
  salud: 'Está pensado para clínicas y consultorios: cuida la privacidad de los pacientes (Ley 1581) y deriva las urgencias a una persona.',
  vehiculos: 'Para talleres y lavaderos incluye ficha del vehículo (placa, modelo) y un tablero por etapas, para que nadie se pierda con las manos ocupadas.',
  gastronomia: 'Para restaurantes y cafés incluye menú con QR en la mesa, fila por número de comensales y aviso cuando el pedido está listo.',
  formacion: 'Para academias, gimnasios y jardines controla los cupos grupales y las clases de prueba, y guarda la ficha de cada alumno.',
  belleza: 'Para peluquerías y centros de estética guarda el historial de cada cliente (fórmulas, preferencias) y lo avisa antes de su cita.',
  general: 'Se adapta al horario, los precios y las reglas de su negocio, y atiende con la misma calidez que su equipo.',
};

/** Un beneficio concreto por rubro para el segundo seguimiento (según la presentación comercial). */
export const SECTOR_BENEFITS: Record<Sector, string> = {
  salud: 'recordatorios automáticos que ayudan a reducir las citas perdidas y una agenda sin cruces, cuidando la privacidad de los pacientes.',
  vehiculos: 'la ficha de cada vehículo (placa, modelo) y un tablero por etapas —en fila, lavando, listo—, para saber siempre qué sigue.',
  gastronomia: 'un menú con QR en la mesa y un aviso por WhatsApp cuando el pedido está listo.',
  formacion: 'control de cupos y de clases de prueba, con recordatorios automáticos para cada alumno.',
  belleza: 'el historial de cada cliente y recordatorios antes de cada cita.',
  general: 'una agenda sin dobles reservas y recordatorios automáticos para que no se pierda ningún cliente.',
};

export function detectSector(lead: BusinessLead): Sector {
  const text = `${lead.primaryTypeDisplayName || ''} ${(lead.types || []).join(' ')} ${lead.name}`.toLowerCase();
  if (/(dent|cl[ií]nica|m[eé]dic|salud|fisio|terap|veterin|odont|psic|optic|hospital|doctor)/.test(text)) return 'salud';
  if (/(taller|mec[aá]nic|lavader|car_wash|auto|moto|llanta|repair|vehic)/.test(text)) return 'vehiculos';
  if (/(restaur|caf[eé]|panader|bar\b|comida|pizz|hamburg|bakery|food)/.test(text)) return 'gastronomia';
  if (/(gimnas|gym|academ|jard[ií]n infantil|colegio|escuela|instituto|yoga|baile|danza|school)/.test(text)) return 'formacion';
  if (/(peluquer|barber|est[eé]tic|spa\b|u[ñn]as|belleza|salon|salón|beauty|hair)/.test(text)) return 'belleza';
  return 'general';
}

/** Barrio o sector: primera parte de la dirección que no sea la calle (sin números). */
export const firstZone = (lead: BusinessLead) =>
  (lead.formattedAddress || '')
    .split(',')
    .map((part) => part.trim())
    .find((part) => part && !/\d/.test(part) && !/^colombia$/i.test(part)) || '';

function senderLine(seller: SellerProfile) {
  const name = (seller.name || DEFAULT_SELLER.name).trim();
  const agency = (seller.companyOrAgency || '').trim();
  if (agency && !agency.toLowerCase().includes(name.toLowerCase())) return `*${name}* de *${agency}*`;
  return `*${name}*`;
}

/** Cuánta presencia web tiene el negocio, para ofrecer landing solo cuando hace falta. */
export function webSituation(lead: BusinessLead): 'none' | 'social' | 'own' {
  const type = lead.websiteClassification?.type;
  if (type === 'own') return 'own';
  if (type === 'directory_or_social') return 'social';
  return 'none';
}

/**
 * Mensaje de primer contacto por WhatsApp: personalizado con datos reales del negocio (nombre, zona,
 * valoración y presencia web), con la oferta de landing page (si no tiene web propia) y del agente
 * ReservasIA, y con el enlace a ReservasIA. No inventa datos: solo menciona lo que existe.
 */
export function buildOutreachMessage(
  lead: BusinessLead,
  seller: SellerProfile = loadSellerProfile(),
  tone: OutreachTone = seller.defaultTone || 'cercano',
  appUrl: string = getReservasIaUrl(),
  step: OutreachStep = 'primer_contacto'
): string {
  return applyOutreachSettings(composeOutreachMessage(lead, seller, tone, appUrl, step));
}

function composeOutreachMessage(
  lead: BusinessLead,
  seller: SellerProfile = loadSellerProfile(),
  tone: OutreachTone = seller.defaultTone || 'cercano',
  appUrl: string = getReservasIaUrl(),
  step: OutreachStep = 'primer_contacto'
): string {
  if (lead.solutionId === 'tiendly') return composeTiendlyMessage(lead, seller, tone, step, firstZone(lead));
  if (lead.solutionId === 'reputacion') return composeReputationMessage(lead, seller, tone, step, firstZone(lead));
  if (step !== 'primer_contacto') return buildFollowUpMessage(lead, seller, tone, appUrl, step);
  const web = webSituation(lead);
  const sector = detectSector(lead);
  const zone = firstZone(lead);
  const sender = senderLine(seller);
  const hasRating = typeof lead.rating === 'number' && typeof lead.userRatingCount === 'number' && lead.userRatingCount >= 10;
  const rating = hasRating ? `⭐ ${lead.rating!.toFixed(1)} con ${lead.userRatingCount} reseñas en Google` : '';
  const platform = lead.websiteClassification?.platform;

  // El gancho depende de lo que de verdad vimos: reseñas y presencia web. Todo gira alrededor de ReservasIA.
  const pain =
    web === 'own'
      ? 'Tienen web, pero un cliente que escribe fuera de horario, o mientras están atendiendo, rara vez recibe respuesta a tiempo.'
      : 'Hoy el cliente busca en Google, les escribe por WhatsApp y se va con quien le responde primero.';
  const benefits = [
    '✅ *Atiende por WhatsApp 24/7*: responde dudas, muestra horarios reales, agenda y confirma la cita solo.',
    '✅ *Recordatorios automáticos*: menos ausencias y una agenda más llena.',
    '✅ *Cero dobles reservas*: el calendario siempre ordenado, sin cruces.',
    '✅ *Más tiempo para atender y vender*: su equipo se dedica a los clientes, no a contestar el chat.',
  ];
  // La landing page queda como última opción, solo para negocios que no tienen web propia.
  const landingPs =
    web === 'own' || !getOutreachSettings().offerLanding
      ? ''
      : 'Y si por ahora no necesitan un sistema de reservas, también creamos *páginas web profesionales* para que más clientes los encuentren en Google y en redes.';
  const pdfLine = linkBlock('Conozcan ReservasIA y vean cómo funciona aquí:', 'Vean en un video cómo funciona ReservasIA:', appUrl, getReservasVideoUrl());
  const ps = landingPs ? ['', `P.D. ${landingPs}`] : [];
  const psFormal = landingPs ? ['', landingPs] : [];

  if (tone === 'directo') {
    return [
      `Buen día, le habla ${sender}.`,
      '',
      `${lead.name}${rating ? ` tiene ${rating}` : ' tiene clientes que los buscan'}, pero cada mensaje sin responder es una cita o una venta que se va a la competencia.`,
      '',
      '*ReservasIA* digitaliza la atención de su negocio:',
      ...benefits,
      '',
      SECTOR_LINES[sector],
      '',
      pdfLine,
      '',
      `¿Le muestro en 10 minutos cómo quedaría para ${lead.name}? Sin compromiso.`,
      ...ps,
    ].join('\n');
  }

  if (tone === 'profesional') {
    return [
      `Buenos días, le saluda ${sender}.`,
      '',
      `Conocimos ${lead.name}${zone ? ` en ${zone}` : ''}${rating ? `, destacado por su calificación (${rating})` : ''}. ${pain}`,
      '',
      'Desarrollamos *ReservasIA*, un asistente que digitaliza la atención al cliente de su negocio para que pueda crecer en servicios y en ventas:',
      ...benefits,
      '',
      SECTOR_LINES[sector],
      '',
      pdfLine,
      '',
      `Con gusto agendamos una reunión breve para mostrarle cómo se implementaría en ${lead.name}. Quedo atento.`,
      ...psFormal,
    ].join('\n');
  }

  return [
    `¡Hola! 👋 Soy ${sender}.`,
    '',
    `Estuve viendo *${lead.name}*${zone ? ` por ${zone}` : ''} en Google Maps${rating ? ` y me encantó su calificación: ${rating}` : ''}. ¡Se nota que sus clientes los quieren! 👏`,
    '',
    `${pain} Cada mensaje sin responder es una cita o una venta que se va. 😬`,
    '',
    'Por eso creamos *ReservasIA* 🤖, el asistente que digitaliza la atención de su negocio para que atienda más clientes y venda más, sin trabajar más horas:',
    ...benefits,
    '',
    SECTOR_LINES[sector],
    '',
    pdfLine,
    '',
    `¿Les parece si les muestro en 10 minutos cómo quedaría para *${lead.name}*? Sin compromiso 🙌`,
    ...ps,
  ].join('\n');
}

/** Seguimientos: breves, sin presionar, y cada uno aporta algo distinto al anterior. */
function buildFollowUpMessage(
  lead: BusinessLead,
  seller: SellerProfile,
  tone: OutreachTone,
  appUrl: string,
  step: Exclude<OutreachStep, 'primer_contacto'>
): string {
  const sender = senderLine(seller);
  const web = webSituation(lead);
  const benefit = SECTOR_BENEFITS[detectSector(lead)];
  const value = 'un asistente por WhatsApp que atiende, agenda y confirma citas 24/7, para que no se les pierda ningún cliente y su negocio venda más.';
  const pdf = linkBlock('Por si se les pasó, aquí pueden ver cómo funciona ReservasIA:', 'Por si se les pasó, aquí pueden ver cómo funciona ReservasIA:', appUrl, getReservasVideoUrl());

  if (step === 'seguimiento_1') {
    if (tone === 'directo') {
      return [`Hola, le habla ${sender}. Le escribí hace unos días sobre *${lead.name}*.`, '', `Le resumo: ${value}`, '', pdf, '', '¿Alcanzó a revisarlo? Puedo explicárselo en 10 minutos.'].join('\n');
    }
    if (tone === 'profesional') {
      return [`Buenos días, le saluda nuevamente ${sender}.`, '', `Hace unos días le escribí sobre *${lead.name}*. Le comparto de forma breve lo esencial: ${value}`, '', pdf, '', 'Quedo atento para resolver cualquier duda o coordinar una reunión corta.'].join('\n');
    }
    return [`¡Hola de nuevo! 👋 Soy ${sender}. Les escribí hace unos días sobre *${lead.name}*.`, '', `Sé que el día a día no da tregua, así que se lo dejo cortito: ${value}`, '', pdf, '', '¿Alcanzaron a revisarlo? Si prefieren, se lo explico en una llamada de 10 minutos 🙌'].join('\n');
  }

  if (step === 'seguimiento_2') {
    if (tone === 'directo') {
      return [`${sender}, una última idea concreta para *${lead.name}*:`, '', `Con ReservasIA tendrían ${benefit}`, '', 'Les armo una demo corta con los datos de su negocio, sin costo. ¿Esta semana o la próxima?'].join('\n');
    }
    if (tone === 'profesional') {
      return [`Buenos días, le saluda ${sender}.`, '', `Para *${lead.name}*, ReservasIA ofrece ${benefit}`, '', 'Podemos preparar una demostración breve con los datos de su negocio, sin costo ni compromiso. ¿Le queda mejor esta semana o la próxima?'].join('\n');
    }
    return [`¡Hola! 😊 Soy ${sender} otra vez. Quería compartirles algo concreto para *${lead.name}*:`, '', `✨ Con ReservasIA tendrían ${benefit}`, '', 'Si les sirve, les preparo una demo corta con los datos de su negocio, sin costo ni compromiso.', '', '¿Qué día les queda mejor para verla: esta semana o la próxima?'].join('\n');
  }

  // cierre
  if (tone === 'directo') {
    return [`${sender}: no insistiré más por ahora.`, '', `Si más adelante quieren que *${lead.name}* atienda y agende clientes automáticamente, aquí tienen ReservasIA para cuando quieran verlo:`, appUrl, '', 'Si prefieren que no les escriba, díganmelo y lo respeto.'].join('\n');
  }
  if (tone === 'profesional') {
    return [`Buenos días, le saluda ${sender}.`, '', 'Para no ser insistente, este será mi último mensaje por ahora.', '', `Si en el futuro *${lead.name}* desea automatizar su atención y sus reservas, ReservasIA sigue disponible aquí:`, appUrl, '', 'Si prefiere que no volvamos a escribirle, con gusto lo respetamos. Quedo atento y le deseo muchos éxitos.'].join('\n');
  }
  return [`Hola, soy ${sender}. Para no ser insistente, este será mi último mensaje por ahora 🙂`, '', `Si más adelante quieren que *${lead.name}* atienda y agende clientes de forma automática, aquí estaré; y ReservasIA sigue disponible aquí:`, appUrl, '', 'Si prefieren que no les escriba más, solo díganmelo y lo respeto. ¡Muchos éxitos! 🌟'].join('\n');
}

/** Tono con el que se arman los mensajes de este negocio: el del borrador elegido o, si no hay, el del perfil. */
export const toneForLead = (lead: BusinessLead, seller: SellerProfile): OutreachTone =>
  lead.drafts?.tone || seller.defaultTone || 'cercano';

/** ¿Este navegador puede compartir un archivo (hoja de compartir del celular)? */
export function canShareFiles(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File([''], RESERVASIA_PDF_NAME, { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

/**
 * Abre la hoja de compartir del celular con el PDF adjunto y el mensaje. WhatsApp no permite adjuntar
 * archivos desde un enlace wa.me, así que aquí la persona elige WhatsApp y el chat del negocio.
 */
export async function shareOutreachWithPdf(message: string): Promise<'shared' | 'cancelled'> {
  const res = await fetch(RESERVASIA_PDF_PATH);
  if (!res.ok) throw new Error('No se pudo cargar la presentación en PDF');
  const file = new File([await res.blob()], RESERVASIA_PDF_NAME, { type: 'application/pdf' });
  try {
    await navigator.share({ files: [file], text: message, title: 'ReservasIA · Presentación comercial' });
    return 'shared';
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
    throw err;
  }
}
