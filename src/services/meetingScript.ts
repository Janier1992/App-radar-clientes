import { BusinessLead, SolutionId } from '../types';
import { Sector, detectSector } from './outreachMessage';
import { resolveSolution } from './solutions';

export interface MeetingScript {
  call: string[];
  visit: string[];
  questions: string[];
  objections: { objection: string; answer: string }[];
}

const SECTOR_ASK: Record<Sector, string> = {
  salud: '¿Cuántas citas se les caen al mes y cómo las recuerdan hoy a los pacientes?',
  vehiculos: '¿Cómo se enteran hoy de los carros que llegan y en qué etapa va cada uno?',
  gastronomia: '¿Qué pasa con los pedidos y reservas que llegan cuando están a tope de trabajo?',
  formacion: '¿Cómo controlan hoy los cupos y las clases de prueba?',
  belleza: '¿Cuántas citas se les cruzan o se les caen en una semana normal?',
  general: '¿Cuántos mensajes de clientes quedan sin contestar en una semana normal?',
};

/** Guion de una reunión (llamada o visita): solo preguntas y respuestas, sin cifras inventadas. */
export function buildMeetingScript(lead: BusinessLead, solution: SolutionId = resolveSolution(lead)): MeetingScript {
  const name = lead.name;
  const sector = detectSector(lead);
  const isTiendly = solution === 'tiendly';
  const isReputation = solution === 'reputacion';
  const product = isTiendly ? 'Tiendly' : isReputation ? 'este servicio' : 'ReservasIA';
  const what = isReputation
    ? 'la ficha de Google de los negocios: respondo las reseñas, ayudo a conseguir nuevas y la mantengo al día'
    : isTiendly
    ? 'una app para llevar ventas, inventario, fiados y tareas de la tienda desde el celular'
    : 'un asistente que atiende por WhatsApp, agenda y confirma citas, y envía recordatorios';

  return {
    call: [
      `«Buen día, ¿hablo con el encargado de ${name}? Soy [tu nombre]. Le escribí hace poco por WhatsApp y quería preguntarle algo breve.»`,
      `«Vi ${name} en Google Maps y me llamó la atención. ${isReputation ? 'Trabajo' : 'Trabajo con'} ${what}. ¿Tiene 2 minutos?»`,
      '«No le voy a vender nada por teléfono: solo quiero entender cómo trabajan hoy y, si le sirve, mostrarle en 10 minutos cómo quedaría para ustedes.»',
      '«¿Le queda mejor mañana o pasado mañana en la tarde?»',
    ],
    visit: [
      `«Buenas, ¿se encuentra el encargado o el dueño de ${name}? Soy [tu nombre], paso un minuto, no le quito tiempo.»`,
      `«Estuve viendo el negocio en Google y quería conocerlo. ${isReputation ? 'Trabajo' : 'Hago'} ${what}.»`,
      `«Le pregunto antes de mostrarle nada: ${isReputation ? '¿quién responde hoy las reseñas de Google?' : SECTOR_ASK[sector]}»`,
      '«Si le interesa, le dejo la tarjeta y le muestro en el celular cómo se ve. Son 3 minutos.»',
    ],
    questions: isReputation
      ? [
          '¿Quién responde hoy las reseñas de Google y cada cuánto?',
          '¿Le piden a los clientes que dejen su reseña? ¿Cómo lo hacen?',
          '¿Quién tiene acceso a la ficha del negocio en Google?',
          '¿De qué se quejan más los clientes y qué han hecho al respecto?',
        ]
      : isTiendly
      ? [
          '¿Cómo llevan hoy las ventas y el inventario: cuaderno, Excel o de memoria?',
          '¿Cómo controlan los fiados y a quién le están prestando?',
          '¿Se les agota mercancía sin darse cuenta a tiempo?',
          '¿Quién más ayuda en la tienda y cómo se reparten las tareas?',
        ]
      : [
          SECTOR_ASK[sector],
          '¿Por dónde les escriben más los clientes: WhatsApp, llamadas, Instagram?',
          '¿Qué pasa con los mensajes que llegan fuera de horario o cuando están atendiendo?',
          '¿Quién contesta hoy y cuánto tiempo le toma al día?',
        ],
    objections: [
      {
        objection: '«Es muy caro.»',
        answer: `«Entiendo. Lo que importa es compararlo con lo que hoy se les va. ¿Le parece si en la demo hacemos la cuenta con sus números reales y usted decide?»`,
      },
      {
        objection: '«Ya tengo quien me ayude / lo manejo yo mismo.»',
        answer: `«Perfecto, ${product} no reemplaza a su equipo: ${isTiendly ? 'le quita el trabajo de llevar cuentas a mano' : isReputation ? 'se encarga de las respuestas y usted las aprueba' : 'contesta cuando ustedes no pueden'}. Se lo muestro en 10 minutos y usted ve si le sirve.»`,
      },
      {
        objection: '«No sé de tecnología.»',
        answer: `«No tiene que saber. ${isTiendly ? 'Se usa desde el celular, como WhatsApp.' : isReputation ? 'Nosotros manejamos la ficha y usted aprueba los textos.' : 'Yo lo dejo configurado con los datos de su negocio.'} Le muestro cómo se ve y le explico paso a paso.»`,
      },
      {
        objection: '«Lo tengo que consultar / pensarlo.»',
        answer: `«Claro, tómese el tiempo. ${isReputation ? 'Le dejo el diagnóstico' : 'Le dejo el enlace'} para que lo vea con calma y le escribo en un par de días para resolver dudas. ¿Le parece?»`,
      },
      {
        objection: '«Ahora no es buen momento.»',
        answer: `«Sin problema. ¿Le escribo de nuevo dentro de un mes? Mientras tanto ${isReputation ? 'le dejo el diagnóstico' : 'le dejo el enlace'} por si quiere mirarlo.»`,
      },
    ],
  };
}

/** Texto plano del guion, para copiarlo. */
export function meetingScriptText(script: MeetingScript, name: string): string {
  const list = (items: string[]) => items.map((i) => `• ${i}`).join('\n');
  return [
    `GUION DE REUNIÓN · ${name}`,
    '',
    'SI LLAMO',
    list(script.call),
    '',
    'SI VOY EN PERSONA',
    list(script.visit),
    '',
    'CUATRO PREGUNTAS ANTES DE ENSEÑAR NADA',
    script.questions.map((q, i) => `${i + 1}. ${q}`).join('\n'),
    '',
    'SI PONE OBJECIONES',
    script.objections.map((o) => `${o.objection}\n  → ${o.answer}`).join('\n'),
  ].join('\n');
}
