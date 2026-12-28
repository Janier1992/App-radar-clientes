import { describe, expect, it } from 'vitest';
import { eventFromActivity } from '../domain/events';

describe('eventos del dominio', () => {
  it('traduce las acciones del historial', () => {
    expect(eventFromActivity('guardado', 'a')?.type).toBe('lead.guardado');
    expect(eventFromActivity('acercamiento', 'a', { channel: 'llamada' })?.payload).toEqual({ channel: 'llamada' });
    expect(eventFromActivity('etapa', 'a', { stage: 'reunion' })?.payload).toEqual({ stage: 'reunion' });
    expect(eventFromActivity('no_contactar', 'a')?.type).toBe('lead.bloqueado');
  });

  it('abrir un enlace no es un hecho: no genera evento', () => {
    for (const t of ['whatsapp', 'llamada', 'correo', 'web', 'maps'] as const) expect(eventFromActivity(t, 'a')).toBeNull();
  });

  it('no guarda notas libres en el evento (pueden llevar datos personales)', () => {
    expect(eventFromActivity('acercamiento', 'a', { note: 'dato privado' })?.payload).toEqual({});
  });
});
