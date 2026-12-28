import { BusinessLead, SellerProfile } from '../types';
import type { OutreachStep, OutreachTone } from './outreachMessage';
import { getOutreachSettings } from './outreachSettings';

/**
 * Textos para ofrecer «Reputación Google» (gestión de la ficha y las reseñas). No prometen subir la calificación
 * ni proponen incentivos a cambio de reseñas, que Google prohíbe.
 */

export const REPUTATION_INCLUDES = [
  'Respuesta a todas las reseñas, con textos aprobados por el dueño.',
  'Código QR y enlace para pedir la reseña a todos los clientes, sin descuentos ni regalos a cambio.',
  'Ficha de Google al día: horario, servicios, fotos y enlaces.',
  'Informe mensual sencillo: reseñas nuevas, calificación y temas que se repiten.',
];

const WHAT = 'nos encargamos de la ficha de Google: respondemos las reseñas, la mantenemos al día y les dejamos un código QR para que cada cliente pueda opinar fácilmente.';
const OFFER = 'un diagnóstico gratis, de una página, que compara su ficha con negocios similares de la zona';

const senderOf = (seller: SellerProfile) => {
  const name = (seller.name || 'Synflow').trim();
  const agency = (seller.companyOrAgency || '').trim();
  return agency && !agency.toLowerCase().includes(name.toLowerCase()) ? `*${name}* de *${agency}*` : `*${name}*`;
};

/** Lo que se ve en su ficha, dicho con respeto: el número de reseñas, nunca una crítica a la calificación. */
function seen(lead: BusinessLead): string {
  const n = lead.userRatingCount ?? 0;
  if (n === 0) return 'y todavía no tiene reseñas';
  return `y ya tiene ${n} ${n === 1 ? 'reseña' : 'reseñas'}`;
}

export function reputationPrices(): string {
  const s = getOutreachSettings();
  return [
    s.priceReputationSetup.trim() && `puesta al día de la ficha: ${s.priceReputationSetup.trim()}`,
    s.priceReputationMonthly.trim() && `gestión mensual: ${s.priceReputationMonthly.trim()}`,
  ]
    .filter(Boolean)
    .join('; ');
}

export function composeReputationMessage(lead: BusinessLead, seller: SellerProfile, tone: OutreachTone, step: OutreachStep, zone: string): string {
  const sender = senderOf(seller);
  const name = lead.name;
  const where = zone ? ` en ${zone}` : '';

  if (step === 'primer_contacto') {
    const why = 'Muchas personas miran las reseñas antes de decidir a dónde ir.';
    if (tone === 'directo')
      return [`Buen día, le habla ${sender}.`, '', `Vi la ficha de ${name} en Google Maps ${seen(lead)}. ${why}`, '', `En pocas palabras: ${WHAT}`, '', `¿Le envío ${OFFER}?`].join('\n');
    if (tone === 'profesional')
      return [`Buenos días, le saluda ${sender}.`, '', `Revisamos la ficha de ${name}${where} en Google Maps ${seen(lead)}. ${why}`, '', `Ayudamos a negocios locales con su reputación en Google: ${WHAT}`, '', `Con gusto le compartimos ${OFFER}. ¿A quién se lo podemos enviar?`].join('\n');
    return [`¡Hola! 👋 Soy ${sender}.`, '', `Estuve viendo la ficha de *${name}*${where} en Google Maps ${seen(lead)}. ${why} ⭐`, '', `Les cuento qué hacemos: ${WHAT}`, '', `¿Les gustaría que les envíe ${OFFER}? Sin compromiso 🙌`].join('\n');
  }

  if (step === 'seguimiento_1') {
    if (tone === 'directo') return [`Hola, le habla ${sender}. Le escribí hace unos días sobre la ficha de Google de *${name}*.`, '', `Le ofrecí ${OFFER}. ¿Se lo envío por aquí?`].join('\n');
    if (tone === 'profesional') return [`Buenos días, le saluda nuevamente ${sender}.`, '', `Hace unos días le escribí sobre la ficha de Google de *${name}*. Sigue disponible ${OFFER}.`, '', 'Si le interesa, se lo comparto por este medio. Quedo atento.'].join('\n');
    return [`¡Hola de nuevo! 👋 Soy ${sender}. Les escribí hace unos días sobre la ficha de Google de *${name}*.`, '', `Les ofrecí ${OFFER}. ¿Se lo envío por aquí?`].join('\n');
  }

  if (step === 'seguimiento_2') {
    const idea = 'poner un código QR en el mostrador que abra directamente la página para dejar una reseña, y pedírsela a todos los clientes por igual.';
    if (tone === 'directo') return [`${sender}, una idea concreta para *${name}*:`, '', `${idea.charAt(0).toUpperCase()}${idea.slice(1)}`, '', 'Le muestro cómo quedaría en 10 minutos, sin costo. ¿Esta semana o la próxima?'].join('\n');
    if (tone === 'profesional') return [`Buenos días, le saluda ${sender}.`, '', `Una recomendación práctica para *${name}*: ${idea}`, '', 'Podemos mostrarle cómo quedaría en 10 minutos, sin costo ni compromiso. ¿Le queda mejor esta semana o la próxima?'].join('\n');
    return [`¡Hola! 😊 Soy ${sender} otra vez. Les comparto una idea para *${name}*:`, '', `✨ ${idea.charAt(0).toUpperCase()}${idea.slice(1)}`, '', 'Si les sirve, les muestro cómo quedaría en 10 minutos, sin costo ni compromiso.', '', '¿Qué día les queda mejor: esta semana o la próxima?'].join('\n');
  }

  // cierre
  if (tone === 'directo') return [`${sender}: no insistiré más por ahora.`, '', `Si más adelante quieren trabajar la ficha y las reseñas de *${name}*, aquí estaré.`, '', 'Si prefieren que no les escriba, díganmelo y lo respeto.'].join('\n');
  if (tone === 'profesional') return [`Buenos días, le saluda ${sender}.`, '', 'Para no ser insistente, este será mi último mensaje por ahora.', '', `Si en el futuro *${name}* desea trabajar su ficha y sus reseñas de Google, con gusto le ayudamos.`, '', 'Si prefiere que no volvamos a escribirle, lo respetamos. Le deseo muchos éxitos.'].join('\n');
  return [`Hola, soy ${sender}. Para no ser insistente, este será mi último mensaje por ahora 🙂`, '', `Si más adelante quieren trabajar la ficha y las reseñas de *${name}*, aquí estaré.`, '', 'Si prefieren que no les escriba más, solo díganmelo y lo respeto. ¡Muchos éxitos! 🌟'].join('\n');
}

/** Correo (texto plano) con los mismos pasos. */
export function composeReputationEmail(lead: BusinessLead, step: OutreachStep, greeting: string): { subject: string; lines: string[] } {
  const name = lead.name;
  switch (step) {
    case 'primer_contacto':
      return { subject: `La ficha de Google de ${name}`, lines: [greeting, '', `Vi la ficha de ${name} en Google Maps ${seen(lead)}. Muchas personas miran las reseñas antes de decidir a dónde ir.`, '', 'Así ayudamos a los negocios con su reputación en Google:', ...REPUTATION_INCLUDES.map((i) => `• ${i}`), '', `¿Les gustaría recibir ${OFFER}? Sin compromiso.`] };
    case 'seguimiento_1':
      return { subject: `Seguimiento: diagnóstico de Google para ${name}`, lines: [greeting, '', `Hace unos días les escribí sobre la ficha de Google de ${name}. Les ofrecí ${OFFER}.`, '', '¿Se lo envío por este medio?'] };
    case 'seguimiento_2':
      return { subject: `Una idea concreta para ${name}`, lines: [greeting, '', 'Una idea práctica: poner un código QR en el mostrador que abra directamente la página para dejar una reseña, y pedírsela a todos los clientes por igual.', '', 'Si les sirve, les muestro cómo quedaría en 10 minutos, sin costo ni compromiso. ¿Esta semana o la próxima?'] };
    default:
      return { subject: `Cierro el seguimiento con ${name}`, lines: [greeting, '', 'Para no ser insistente, este será mi último mensaje por ahora.', '', `Si más adelante quieren trabajar la ficha y las reseñas de ${name}, aquí estaré.`, '', 'Si prefieren que no les escriba más, solo díganmelo y lo respeto. ¡Muchos éxitos!'] };
  }
}

/** Respuestas rápidas propias de Reputación Google (las demás son comunes). */
export function reputationQuickReply(id: string, lead: BusinessLead): string | null {
  const name = lead.name;
  const prices = reputationPrices();
  switch (id) {
    case 'agendar_demo':
      return ['¡Genial, gracias por responder! 🙌', '', `Preparo el diagnóstico de la ficha de *${name}* y se los explico en 10 minutos, por llamada o videollamada.`, '', '¿Qué día y a qué hora les queda mejor esta semana?'].join('\n');
    case 'precio':
      return ['¡Claro que sí! 😊', '', prices ? `Para *${name}* sería: ${prices}.` : `El valor depende del estado de la ficha de *${name}* y de cuántas reseñas reciben al mes; prefiero darles un número exacto y no uno al aire.`, 'El diagnóstico inicial es gratis.', '', 'Si les parece, se los muestro en 10 minutos. ¿Les queda mejor hoy o mañana?'].join('\n');
    case 'consultar':
      return ['¡Por supuesto, tómense el tiempo que necesiten! 🙂', '', 'Si les ayuda, les envío el diagnóstico de su ficha para que lo revisen juntos.', '', '¿Les escribo en un par de días para saber cómo les fue?'].join('\n');
    case 'ya_tengo_web':
      return ['¡Perfecto, gracias por contarme! 👏', '', 'Esto es distinto a la web: trabajamos la ficha de Google Maps y las reseñas, que es lo que muchas personas ven primero cuando los buscan.', '', `¿Les muestro en 10 minutos cómo está hoy la ficha de *${name}*?`].join('\n');
    case 'mas_info':
      return ['¡Con gusto! Esto incluye el servicio:', '', ...REPUTATION_INCLUDES.map((i) => `✅ ${i}`), '', `Para empezar, les puedo enviar ${OFFER}. ¿Se lo preparo?`].join('\n');
    case 'no_ahora':
      return ['Gracias por responderme, lo entiendo perfectamente. No hay ningún afán 🙂', '', '¿Les parece si les escribo de nuevo dentro de un mes? Si prefieren que no, me lo dicen y listo.'].join('\n');
    default:
      return null;
  }
}
