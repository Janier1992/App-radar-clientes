export type ScreenType = 'buscar' | 'ficha' | 'radar' | 'leads' | 'historial' | 'ajustes';

export interface WebsiteType {
  type: 'own' | 'directory_or_social' | 'none';
  platform?: string; // ej. Facebook, Instagram, Linktree, Páginas Amarillas
}

export type PipelineStatus = 
  | 'nuevo'
  | 'analizado'
  | 'contactado'
  | 'respondio'
  | 'reunion'
  | 'cliente'
  | 'descartado';

export interface PageSpeedAudit {
  performance: number; // 0 - 100
  seo: number;
  accessibility: number;
  bestPractices: number;
  screenshotBase64?: string;
  analyzedAt: string;
}

export interface WebChecklist {
  hasHttps: boolean;
  mobileResponsive: boolean;
  whatsappButton: boolean;
  onlineBooking: boolean;
  contactForm: boolean;
  outdatedSignals: string[];
}

export interface GeminiAnalysis {
  summary: string; // 2 frases a qué se dedica
  checklist: WebChecklist;
  contactsFound: {
    emails: string[];
    socialLinks: string[];
  };
  plainProblems: string[]; // 3-5 problemas cotidianos
  recommendedService: 'web_nueva' | 'agente_whatsapp' | 'sistema_citas';
  recommendedServiceRationale: string;
}

export interface ProspectingDrafts {
  phoneScript: string; // 30 segundos
  whatsappMessage: string;
  emailSubject: string;
  emailBody: string;
  tone: 'cercano' | 'profesional' | 'directo';
  generatedAt: string;
}

/** Solución que se le ofrece a un negocio. */
export type SolutionId = 'reservasia' | 'tiendly' | 'reputacion';

/** Prueba de «cliente misterioso»: se escribe como un cliente y se mide cuánto tardan en contestar. */
export interface MysteryClient {
  message: string;
  startedAt?: string; // ISO: cuándo se abrió WhatsApp y empezó a contar
  answeredAt?: string; // ISO: cuándo contestaron
}

/** Una de las tres aplicaciones que propone la IA para construirle al negocio. */
export interface DemoAppIdea {
  name: string;
  whatItDoes: string;
  whyThem: string; // con el dato concreto del negocio que lo demuestra
  screens: string[];
}

export interface DemoAppsState {
  ideas: DemoAppIdea[];
  generatedAt: string;
  /** Prompt ya montado para la idea elegida (se guarda para no volver a gastar IA). */
  chosen?: { index: number; fictional: boolean; prompt: string; words: number; createdAt: string };
}

export interface PlaceReview {
  rating?: number;
  text: string;
  author?: string;
  when?: string;
}

/** Conclusión de haber leído la ficha de Google. El texto de las reseñas y el horario no se guardan (ver services/reputation.ts). */
export interface PlaceDetails {
  fetchedAt: string;
  /** Cuántas reseñas se leyeron (Google entrega como máximo 5). */
  reviewCount: number;
  /** Cuántas reseñas se quejan de que no contestan o cuesta pedir cita. */
  complaintCount: number;
}

export interface BusinessLead {
  id: string;
  /** Solución elegida para este negocio (si falta, se usa la elección general de la búsqueda). */
  solutionId?: SolutionId;
  name: string;
  primaryTypeDisplayName?: string;
  types?: string[];
  formattedAddress: string;
  location?: {
    latitude: number;
    longitude: number;
  };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  websiteClassification: WebsiteType;
  email?: string; // Correo público de contacto (encontrado con Gemini)
  emailSearched?: boolean; // Ya se intentó buscar el correo
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  businessStatus?: string;
  
  // Score de oportunidad 0 a 100
  opportunityScore: number;
  scoreBreakdown: {
    label: string;
    points: number;
    type: 'positive' | 'negative' | 'neutral';
  }[];
  isPreliminaryScore: boolean;

  // Embudo y CRM local
  pipelineStatus: PipelineStatus;
  notes?: string;
  nextActionDate?: string;
  savedAt?: string;
  updatedAt?: string;

  // Auditorías completas
  auditData?: PageSpeedAudit;
  auditError?: string; // Motivo por el que PageSpeed no pudo medir la web
  analysis?: GeminiAnalysis;
  drafts?: ProspectingDrafts;
  mystery?: MysteryClient;
  demoApps?: DemoAppsState;
  placeDetails?: PlaceDetails;
}

export interface SellerProfile {
  name: string;
  companyOrAgency: string;
  servicesOffered: string[];
  valueProposition: string;
  defaultTone: 'cercano' | 'profesional' | 'directo';
}

export interface AppQuotaSettings {
  googleCloudApiKey: string;
  monthlyPlacesCallsCount: number;
  monthlyPlacesCallsLimit: number;
  alertThreshold: number; // Por defecto 800 para alertar antes del límite
  lastResetMonth: string; // YYYY-MM
}

export interface SearchFilters {
  onlyWithoutWebsite: boolean;
  onlyWithPhone: boolean;
  minRating: number;
  minReviews: number;
  hideClosed: boolean;
}

export interface SearchErrorState {
  title: string;
  message: string;
  technicalDetails?: string;
  isApiKeyIssue?: boolean;
  isQuotaIssue?: boolean;
}

export const PREDEFINED_NICHES = [
  'talleres mecánicos',
  'clínicas dentales',
  'fisioterapeutas',
  'peluquerías',
  'centros de estética',
  'restaurantes',
  'gimnasios',
  'academias',
  'inmobiliarias',
  'reformas',
  'veterinarios',
  'autoescuelas',
  'ópticas',
  'gestorías',
  'ferreterías',
  'panaderías',
  'lavanderías',
  'tiendas de mascotas',
  'jardines infantiles',
  'tiendas de barrio',
  'minimercados',
  'misceláneas',
  'papelerías',
  'droguerías',
] as const;

export type PredefinedNiche = typeof PREDEFINED_NICHES[number];

export interface NicheStat {
  category: string;
  totalFound: number;
  percentWithoutOwnWeb: number; // e.g. 65 (%)
  avgRating: number; // e.g. 4.4
  avgReviews: number; // e.g. 38
  opportunityScore: number; // 0 - 100
  opportunityRank: number; // 1, 2, 3...
  recommendedService: string; // e.g. "Agente de IA por WhatsApp"
  serviceRationale: string;
  opportunityRationale: string;
  isEstimated?: boolean; // true si usa valores de referencia en vez de datos reales de Google Places
}

export interface RadarAnalysisResponse {
  zone: string;
  categories: NicheStat[];
  topRecommendations: {
    category: string;
    whyTop: string;
    serviceToSell: string;
  }[];
  executiveSummary: string;
  analyzedAt: string;
  placesCallsUsed?: number; // consultas reales a Google Places que se realizaron
}

export interface FavoriteSearch {
  id: string;
  zone: string;
  niche: string;
  savedAt: string;
}

// ---------- Historial y trazabilidad ----------
export type ActivityType =
  | 'ficha'
  | 'analisis'
  | 'guardado'
  | 'whatsapp'
  | 'llamada'
  | 'web'
  | 'maps'
  | 'correo'
  | 'acercamiento'
  | 'respondio' // el negocio contestó
  | 'no_contactar' // pidió no recibir más mensajes
  | 'etapa' // cambió de etapa en el embudo
  | 'demo_agendada' // se programó una demo
  | 'diagnostico' // se generó el diagnóstico de reputación en Google
  | 'propuesta' // se generó una propuesta comercial
  | 'cliente_misterioso'; // se hizo (o respondieron) la consulta de cliente misterioso

export type ApproachChannel = 'whatsapp' | 'llamada' | 'correo' | 'presencial' | 'otro';

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  at: string; // ISO
  channel?: ApproachChannel; // solo en 'acercamiento'
  note?: string;
  tone?: 'cercano' | 'profesional' | 'directo'; // tono del mensaje enviado (solo en 'acercamiento')
  step?: 'primer_contacto' | 'seguimiento_1' | 'seguimiento_2' | 'cierre'; // paso de la secuencia
  stage?: PipelineStatus; // etapa a la que pasó (solo en 'etapa')
  scheduledFor?: string; // fecha y hora de la demo (solo en 'demo_agendada')
}

export interface TrackedBusiness {
  id: string; // id del lugar en Google Places
  lead: BusinessLead; // última versión conocida del negocio (para reabrir su ficha)
  firstSeenAt: string;
  lastActivityAt: string;
  events: ActivityEvent[];
}

export interface SearchLogEntry {
  id: string;
  zone: string;
  niche: string;
  resultsCount: number;
  at: string;
}
