import { beforeEach, describe, expect, it } from 'vitest';
import { reputationScore } from '../services/reputation';
import { computeLoss, recommendPrice } from '../services/lossCalculator';
import { mysteryPoints, isComplaintReview } from '../services/mysteryClient';
import { buildBackup, parseBackup } from '../services/backup';
import { addBlocked, isBlocked } from '../services/doNotContact';
import { fakeLead, useMemoryStorage } from './helpers';

beforeEach(() => useMemoryStorage());

describe('puntaje de reputación', () => {
  it('un negocio nuevo necesita más ayuda que uno consolidado', () => {
    const base = { nationalPhoneNumber: '3001112233', businessStatus: 'OPERATIONAL' } as const;
    const nuevo = reputationScore({ ...base, rating: 4, userRatingCount: 3 }).score;
    const fuerte = reputationScore({ ...base, rating: 4.9, userRatingCount: 300 }).score;
    expect(nuevo).toBeGreaterThan(fuerte);
  });
  it('un negocio cerrado no puntúa', () => {
    expect(reputationScore({ rating: 3, userRatingCount: 1, businessStatus: 'CLOSED_PERMANENTLY' }).score).toBe(0);
  });
  it('nunca pasa de 100', () => {
    expect(reputationScore({ rating: 2, userRatingCount: 0, nationalPhoneNumber: '1', businessStatus: 'OPERATIONAL' }).score).toBeLessThanOrEqual(100);
  });
});

describe('calculadora de pérdidas', () => {
  it('suma mensajes × 30 × sin contestar × reservan × valor', () => {
    const l = computeLoss({ messagesPerDay: 10, unansweredPct: 20, bookingPct: 50, valuePerClient: 100_000 });
    expect(l.lostClientsPerMonth).toBeCloseTo(30);
    expect(l.monthly).toBeCloseTo(3_000_000);
    expect(l.yearly).toBeCloseTo(36_000_000);
  });
  it('el primer año queda entre el 20 % y el 30 % de lo que pierde', () => {
    for (const size of ['pequeno', 'mediano', 'grande'] as const) {
      const plan = recommendPrice(36_000_000, size, 8, 100_000)!;
      const share = plan.firstYear / 36_000_000;
      expect(share).toBeGreaterThanOrEqual(0.19);
      expect(share).toBeLessThanOrEqual(0.31);
    }
  });
  it('sin pérdida no hay precio', () => {
    expect(recommendPrice(0, 'mediano', 8, 100)).toBeNull();
  });
});

describe('cliente misterioso', () => {
  const at = (h: number) => ({ message: 'x', startedAt: '2026-01-01T10:00:00Z', answeredAt: new Date(Date.parse('2026-01-01T10:00:00Z') + h * 3_600_000).toISOString() });
  it('tardar mucho sube la oportunidad y contestar rápido la baja', () => {
    expect(mysteryPoints(at(13))!.points).toBe(20);
    expect(mysteryPoints(at(3))!.points).toBe(12);
    expect(mysteryPoints(at(0.1))!.points).toBe(-10);
  });
  it('detecta quejas de atención', () => {
    expect(isComplaintReview('Nunca contestan el teléfono')).toBe(true);
    expect(isComplaintReview('Excelente servicio')).toBe(false);
  });
});

describe('lista de no contactar', () => {
  it('bloquea por id y por teléfono aunque cambie el id', () => {
    const list = addBlocked([], fakeLead());
    expect(isBlocked(list, fakeLead())).toBe(true);
    expect(isBlocked(list, fakeLead({ id: 'otro-id' }))).toBe(true);
    expect(isBlocked(list, fakeLead({ id: 'otro', nationalPhoneNumber: '300 999 8888' }))).toBe(false);
  });
});

describe('copia de seguridad', () => {
  const data = () => ({
    leads: [fakeLead()],
    tracked: [],
    searches: [],
    blocked: [],
    seller: { name: 'A', companyOrAgency: 'B', servicesOffered: [], valueProposition: '', defaultTone: 'cercano' as const },
    settings: {} as never,
    quota: { googleCloudApiKey: 'AIzaSecreta', monthlyPlacesCallsCount: 1, monthlyPlacesCallsLimit: 10, alertThreshold: 8, lastResetMonth: '2026-01' },
  });
  it('no incluye la clave de Google', () => {
    expect(JSON.stringify(buildBackup(data()))).not.toContain('AIzaSecreta');
  });
  it('se puede leer lo que se exporta', () => {
    const text = JSON.stringify(buildBackup(data()));
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
  });
  it('rechaza un archivo que no es una copia', () => {
    expect(parseBackup('{"hola":1}').ok).toBe(false);
  });
});
