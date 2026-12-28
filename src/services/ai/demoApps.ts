import { BusinessLead, DemoAppIdea, DemoAppsState } from '../../types';
import { SECTOR_BENEFITS, detectSector, firstZone } from '../outreachMessage';
import { AiError, aiJson } from './aiClient';

/** Reglas de lo que NO se puede proponer: la comprobación es código, no confianza en la IA. */
const FORBIDDEN_IDEA = /(p[aá]gina web|sitio web|landing|preguntas frecuentes|\bfaq\b|calculadora|cuestionario|chat suelto|chatbot (de )?preguntas)/i;

const str = (v: unknown, field: string, min = 3): string => {
  if (typeof v !== 'string' || v.trim().length < min) throw new Error(`falta «${field}»`);
  return v.trim();
};
const list = (v: unknown, field: string, min: number): string[] => {
  if (!Array.isArray(v)) throw new Error(`«${field}» debe ser una lista`);
  const out = v.map((x) => String(x ?? '').trim()).filter(Boolean);
  if (out.length < min) throw new Error(`«${field}» necesita al menos ${min} elementos`);
  return out;
};

/** Datos reales del negocio que se le pasan a la IA. Lo que no esté aquí, no se puede afirmar. */
export function leadFacts(lead: BusinessLead): string {
  const f: string[] = [`Nombre: ${lead.name}`, `Tipo: ${lead.primaryTypeDisplayName || 'sin dato'}`, `Zona: ${firstZone(lead) || lead.formattedAddress}`];
  if (typeof lead.rating === 'number') f.push(`Valoración en Google: ${lead.rating.toFixed(1)} con ${lead.userRatingCount ?? 0} reseñas`);
  f.push(lead.websiteClassification.type === 'own' ? `Web propia: ${lead.websiteUri}` : lead.websiteClassification.type === 'directory_or_social' ? `Solo tiene redes (${lead.websiteClassification.platform || 'redes sociales'}), sin web propia` : 'No tiene web registrada');
  f.push(`WhatsApp/teléfono: ${lead.nationalPhoneNumber || lead.internationalPhoneNumber ? 'sí tiene teléfono' : 'sin teléfono'}`);
  if (lead.analysis?.plainProblems?.length) f.push(`Problemas detectados: ${lead.analysis.plainProblems.slice(0, 4).join('; ')}`);
  if (lead.placeDetails?.complaintCount) f.push(`${lead.placeDetails.complaintCount} reseñas se quejan de la atención (no contestan o cuesta pedir cita)`);
  if (lead.mystery?.answeredAt && lead.mystery.startedAt) {
    const min = Math.round((new Date(lead.mystery.answeredAt).getTime() - new Date(lead.mystery.startedAt).getTime()) / 60000);
    f.push(`Cliente misterioso: tardaron ${min} minutos en contestar`);
  }
  return f.join('\n');
}

const STYLE = `Trato de tú, frases cortas y naturales, español de Colombia. Nada de «revolucionar», «potenciar», «llevar al siguiente nivel», exclamaciones ni emojis. Te apoyas solo en los datos reales que te paso: si algo no se puede saber, no lo afirmas.`;

/** «¿Qué app le construyo?»: tres propuestas, cada una con un problema visible en los datos del negocio. */
export async function proposeApps(lead: BusinessLead): Promise<DemoAppsState> {
  const hasTrouble = Boolean(lead.placeDetails?.complaintCount) || (lead.mystery?.answeredAt ? true : false);
  const ideas = await aiJson<DemoAppIdea[]>({
    system: `Eres consultor de producto para negocios locales. ${STYLE}`,
    user: `Propón las 3 aplicaciones que más ayudarían a este negocio. La primera es la que más le conviene${hasTrouble ? ' y, como le cuesta atender o dar citas, lleva un asistente que atiende por WhatsApp, apunta la cita y la deja en un panel' : ''}.
Cada una debe: resolver un problema que se vea en sus datos, tener varias pantallas, usarla al menos dos tipos de persona, tener algo que se crea y se gestiona y un momento vistoso.
PROHIBIDO proponer una página web sin más, preguntas frecuentes, un chat suelto, una calculadora o un cuestionario.

Datos reales del negocio:
${leadFacts(lead)}
Pista de su rubro: ${SECTOR_BENEFITS[detectSector(lead)]}

Responde SOLO con JSON: {"apps":[{"name":"...","whatItDoes":"una frase","whyThem":"por qué a ellos, con el dato concreto que lo demuestra","screens":["pantalla: qué se ve y qué se pulsa", "... (4 a 6)"]}]}`,
    maxTokens: 3000,
    validate: (raw) => {
      const apps = (raw as { apps?: unknown[] })?.apps;
      if (!Array.isArray(apps) || apps.length !== 3) throw new Error('deben ser exactamente 3 aplicaciones');
      return apps.map((a, i) => {
        const o = a as Record<string, unknown>;
        const idea: DemoAppIdea = { name: str(o.name, 'name'), whatItDoes: str(o.whatItDoes, 'whatItDoes', 10), whyThem: str(o.whyThem, 'whyThem', 10), screens: list(o.screens, 'screens', 3) };
        if (FORBIDDEN_IDEA.test(`${idea.name} ${idea.whatItDoes}`)) throw new Error(`la propuesta ${i + 1} es una de las cosas prohibidas (web, preguntas frecuentes, calculadora…)`);
        return idea;
      });
    },
  });
  return { ideas, generatedAt: new Date().toISOString() };
}

interface AppDesign {
  assistantName: string;
  tone: string;
  knows: string[];
  does: string[];
  neverDoes: string[];
  exampleConversation: { who: 'cliente' | 'asistente'; text: string }[];
  sampleServices: { name: string; minutes: number }[];
  sampleStaff: string[];
  visualDirection: string;
  images: string[];
  moments: string[];
}

async function designApp(name: string, sector: string, idea: DemoAppIdea): Promise<AppDesign> {
  return aiJson<AppDesign>({
    system: `Eres diseñador de producto. ${STYLE}`,
    user: `Piensa la aplicación entera para una demo de un negocio de tipo «${sector}» llamado «${name}».
App elegida: ${idea.name}. ${idea.whatItDoes}
Pantallas previstas: ${idea.screens.join(' | ')}

Responde SOLO con JSON:
{"assistantName":"nombre corto del asistente","tone":"cómo habla, una frase","knows":["lo que sabe (3-5)"],"does":["lo que hace (3-5)"],"neverDoes":["lo que no hace nunca (3-4)"],
"exampleConversation":[{"who":"cliente|asistente","text":"..."}] (6 a 8 turnos que acaben con una cita o gestión apuntada),
"sampleServices":[{"name":"servicio genérico del rubro","minutes":30}] (4 a 6, INVENTADOS para la demo),
"sampleStaff":["nombres de pila inventados (2 a 3)"],
"visualDirection":"cómo tiene que verse, 2 frases","images":["imágenes a generar con IA (2 a 4)"],
"moments":["los 3 momentos de 20 segundos que se enseñarán en la reunión"]}`,
    maxTokens: 6000,
    validate: (raw) => {
      const o = raw as Record<string, unknown>;
      const conv = Array.isArray(o.exampleConversation) ? o.exampleConversation : [];
      if (conv.length < 4) throw new Error('la conversación de ejemplo es muy corta');
      const services = Array.isArray(o.sampleServices) ? o.sampleServices : [];
      if (services.length < 3) throw new Error('faltan servicios de ejemplo');
      return {
        assistantName: str(o.assistantName, 'assistantName', 2),
        tone: str(o.tone, 'tone'),
        knows: list(o.knows, 'knows', 2),
        does: list(o.does, 'does', 2),
        neverDoes: list(o.neverDoes, 'neverDoes', 2),
        exampleConversation: conv.map((t) => ({ who: (t as { who?: string }).who === 'cliente' ? 'cliente' : 'asistente', text: str((t as { text?: unknown }).text, 'text', 2) })),
        sampleServices: services.map((s) => ({ name: str((s as { name?: unknown }).name, 'service'), minutes: Number((s as { minutes?: unknown }).minutes) || 30 })),
        sampleStaff: list(o.sampleStaff, 'sampleStaff', 1),
        visualDirection: str(o.visualDirection, 'visualDirection'),
        images: list(o.images, 'images', 1),
        moments: list(o.moments, 'moments', 3).slice(0, 3),
      };
    },
  });
}

const WHATSAPP_SECTION = `Pantalla de WhatsApp con el estado de la conexión, el código QR (que se renueva solo), el número conectado y un botón para desconectar.
- Librería: paquete oficial «@whiskeysockets/baileys» (última versión estable) y «qrcode» para dibujar el QR.
- Una sola conexión, en un proceso que no se apaga, con la sesión guardada en una carpeta.
- Justo después de escanear, WhatsApp cierra a propósito (código 515): hay que volver a abrir la conexión.
- Si la sesión se cierra desde el móvil (código 401), se borra la sesión y se ofrece otro código QR.
- Sin chats antiguos (syncFullHistory: false) y sin aparecer en línea (markOnlineOnConnect: false).
- Solo mensajes nuevos de chats de una persona. Se contesta a la misma dirección que escribió (remoteJid, que puede acabar en @lid).
- Si llegan varios mensajes seguidos, se esperan unos 6 segundos y se contesta a todos a la vez.
- Siempre en modo pruebas: solo atiende a quien escriba primero la palabra «demo»; lo de los demás ni se guarda ni se ve.
- Bien visible en pantalla: «Conexión para pruebas. Para un cliente de verdad se usa la API oficial de WhatsApp (Meta)».`;

export interface DemoFacts {
  name: string;
  type: string;
  address: string;
  phone: string;
  web: string;
  rating: string;
  hours: string;
  instagram?: string;
}

/** Datos del negocio para el prompt: salen de la ficha (o inventados si se pide), nunca de la IA. */
export function factsFor(lead: BusinessLead, fictional: boolean): DemoFacts {
  const type = lead.primaryTypeDisplayName || 'negocio local';
  if (fictional) {
    return { name: `${type} Demo`, type, address: 'Calle 00 # 00-00, Ciudad Demo', phone: '300 000 00 01', web: '', rating: '', hours: '(por confirmar)' };
  }
  return {
    name: lead.name,
    type,
    address: lead.formattedAddress || '(por confirmar)',
    phone: lead.nationalPhoneNumber || lead.internationalPhoneNumber || '(por confirmar)',
    web: lead.websiteClassification.type === 'own' ? lead.websiteUri || '' : '',
    rating: typeof lead.rating === 'number' ? `${lead.rating.toFixed(1)} de 5 con ${lead.userRatingCount ?? 0} reseñas en Google` : '',
    hours: '(por confirmar)', // el horario de Google no se guarda (condiciones de uso de Places)
  };
}

/** Monta el prompt completo (listo para pegar en Antigravity). Los datos del negocio los pone el código, no la IA. */
export function assemblePrompt(facts: DemoFacts, idea: DemoAppIdea, d: AppDesign, problem: string): string {
  const bullets = (a: string[]) => a.map((x) => `- ${x}`).join('\n');
  const conv = d.exampleConversation.map((t) => `${t.who === 'cliente' ? 'Cliente' : d.assistantName}: ${t.text}`).join('\n');
  return `Quiero que construyas, desde cero y entera, la aplicación «${idea.name}» para un negocio local. Funciona en mi ordenador y se usa desde el navegador. Tiene que funcionar de verdad: nada de maquetas ni botones que no hagan nada. Todo en español.

1. EL NEGOCIO (datos reales; lo que ponga «(por confirmar)» se deja marcado así, sin inventarlo)
- Nombre: ${facts.name}
- Tipo: ${facts.type}
- Dirección: ${facts.address}
- Teléfono: ${facts.phone}
- Web: ${facts.web || '(sin web propia)'}
${facts.rating ? `- Valoración: ${facts.rating}\n` : ''}- Horario: ${facts.hours}
- Servicios, precios y equipo: (por confirmar). Para la demo se usan los datos de ejemplo del punto 6, que NO son del negocio.

2. EL PROBLEMA QUE TIENE QUE RESOLVER
${problem}

${idea.whatItDoes}

3. QUIÉN LA USA
Al menos dos tipos de persona: el cliente final (desde WhatsApp o un enlace) y el equipo del negocio (desde un panel).

4. LAS PANTALLAS
${bullets(idea.screens)}

5. EL ASISTENTE DE IA
- Nombre: ${d.assistantName}
- Tono: ${d.tone}
- Qué sabe:
${bullets(d.knows)}
- Qué hace:
${bullets(d.does)}
- Qué no hace nunca:
${bullets(d.neverDoes)}
- Conversación de ejemplo:
${conv}
- En los Ajustes de la demo se elige entre Google Gemini y OpenRouter (cada clave y cada modelo se guardan por separado). Sin clave, funciona con un guion. Se puede parar el asistente y contestar a mano. Las citas las apunta con llamada a herramientas y las valida la aplicación.

6. DATOS DE EJEMPLO (inventados para la demo; la aplicación tiene que venir llena con ellos)
- Servicios: ${d.sampleServices.map((s) => `${s.name} (${s.minutes} min)`).join(', ')}
- Equipo: ${d.sampleStaff.join(', ')}
- Teléfonos de ejemplo: 300 000 00 01, 300 000 00 02… (nunca teléfonos reales)

7. CÓMO TIENE QUE VERSE
${d.visualDirection}
Imágenes que hay que generar con IA:
${bullets(d.images)}

8. LOS TRES MOMENTOS QUE VOY A ENSEÑAR
${d.moments.map((m, i) => `${i + 1}. ${m}`).join('\n')}

9. WHATSAPP POR CÓDIGO QR
${WHATSAPP_SECTION}

10. CÓMO SE CONSTRUYE
Con un servidor pequeño en Node.js, en mi ordenador, sin cuentas ni pagos. Datos en archivos JSON, sin base de datos. Se abre en http://localhost:5178 y el servidor solo escucha en 127.0.0.1. Las claves se pegan en la pantalla de Ajustes de la demo y nunca llegan al navegador. Deja un archivo LEEME con cómo abrirla.`;
}

const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Elige una de las tres ideas y construye su prompt completo. */
export async function buildDemoPrompt(lead: BusinessLead, state: DemoAppsState, index: number, fictional: boolean): Promise<DemoAppsState> {
  const idea = state.ideas[index];
  if (!idea) throw new AiError('Esa propuesta ya no existe. Genera las tres de nuevo.', 'respuesta');
  const facts = factsFor(lead, fictional);
  const design = await designApp(facts.name, facts.type, idea);
  const problem = fictional ? 'Un negocio local pierde clientes porque no atiende a tiempo y las citas se apuntan a mano.' : idea.whyThem;
  const prompt = assemblePrompt(facts, idea, design, problem);
  return { ...state, chosen: { index, fictional, prompt, words: wordCount(prompt), createdAt: new Date().toISOString() } };
}
