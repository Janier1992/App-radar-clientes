import { describe, expect, it } from 'vitest';
import { readJson, readString, removeKey, setStorageAdapter, writeJson, writeString } from '../services/storage';
import { STORAGE_KEYS } from '../services/storageKeys';
import { useMemoryStorage } from './helpers';

describe('capa de almacenamiento', () => {
  it('guarda y lee JSON', () => {
    useMemoryStorage();
    writeJson('k', { a: 1 });
    expect(readJson('k', { a: 0 })).toEqual({ a: 1 });
  });

  it('devuelve el valor por defecto si no hay nada o el guardado está dañado', () => {
    useMemoryStorage({ roto: '{no es json' });
    expect(readJson('nada', { x: 1 })).toEqual({ x: 1 });
    expect(readJson('roto', [] as number[])).toEqual([]);
  });

  it('completa los campos que faltan en objetos guardados con una versión anterior', () => {
    useMemoryStorage({ v1: JSON.stringify({ a: 1 }) });
    expect(readJson('v1', { a: 0, b: 'nuevo' })).toEqual({ a: 1, b: 'nuevo' });
  });

  it('nunca lanza aunque el almacenamiento falle', () => {
    setStorageAdapter({ get: () => null, set: () => undefined, remove: () => undefined });
    expect(() => {
      writeString('k', 'v');
      removeKey('k');
    }).not.toThrow();
    expect(readString('k')).toBeNull();
  });

  it('las claves guardadas no se repiten', () => {
    const values = Object.values(STORAGE_KEYS);
    expect(new Set(values).size).toBe(values.length);
  });
});
