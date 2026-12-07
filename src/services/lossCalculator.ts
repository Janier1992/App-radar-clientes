/**
 * Calculadora de lo que el negocio pierde hoy por no atender a tiempo y precio recomendado de ReservasIA.
 * Es una ESTIMACIÓN con números de ejemplo: los buenos son los que cuente el negocio en la reunión.
 */

export interface LossInputs {
  messagesPerDay: number; // mensajes y llamadas de clientes al día
  unansweredPct: number; // % que se queda sin contestar a tiempo
  bookingPct: number; // % de esos que acabarían reservando
  valuePerClient: number; // lo que deja cada cliente
}

export const DEFAULT_LOSS_INPUTS: LossInputs = { messagesPerDay: 15, unansweredPct: 20, bookingPct: 40, valuePerClient: 80_000 };

export type BusinessSize = 'pequeno' | 'mediano' | 'grande';
export const SIZE_LABELS: Record<BusinessSize, string> = { pequeno: 'Pequeño', mediano: 'Mediano', grande: 'Grande' };
/** Porcentaje de lo que pierde al año que representa el primer año de servicio (nunca menos de 20 % ni más de 30 %). */
export const SIZE_PCT: Record<BusinessSize, number> = { pequeno: 20, mediano: 25, grande: 30 };
export const MIN_PCT = 20;
export const MAX_PCT = 30;
export const SETUP_MONTHS_RANGE = { min: 6, max: 12 };

const num = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function computeLoss(i: LossInputs) {
  const lostClientsPerMonth = num(i.messagesPerDay) * 30 * (num(i.unansweredPct) / 100) * (num(i.bookingPct) / 100);
  const monthly = lostClientsPerMonth * num(i.valuePerClient);
  return { lostClientsPerMonth, monthly, yearly: monthly * 12 };
}

export interface PricePlan {
  pct: number;
  setupMonths: number;
  monthly: number; // cuota mensual
  setup: number; // implantación (pago único) = setupMonths cuotas
  firstYear: number; // implantación + 12 cuotas
  /** Clientes al mes que le tienen que volver para que el primer año le salga a cuenta. */
  breakEvenClientsPerMonth: number;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** El porcentaje lo propone el tamaño del negocio y la cuenta la hace la app, siempre entre 20 % y 30 %. */
export function recommendPrice(yearlyLoss: number, size: BusinessSize, setupMonths: number, valuePerClient: number): PricePlan | null {
  if (yearlyLoss <= 0) return null;
  const pct = Math.min(MAX_PCT, Math.max(MIN_PCT, SIZE_PCT[size]));
  const months = Math.min(SETUP_MONTHS_RANGE.max, Math.max(SETUP_MONTHS_RANGE.min, Math.round(setupMonths)));
  const target = (yearlyLoss * pct) / 100;
  const monthly = Math.max(1000, roundTo(target / (12 + months), 1000));
  const setup = months * monthly;
  const firstYear = setup + 12 * monthly;
  return {
    pct,
    setupMonths: months,
    monthly,
    setup,
    firstYear,
    breakEvenClientsPerMonth: num(valuePerClient) > 0 ? firstYear / 12 / valuePerClient : 0,
  };
}

export const formatMoney = (n: number, currency = 'COP') =>
  `$ ${Math.round(n).toLocaleString('es-CO')} ${currency}`;
