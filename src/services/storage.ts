/**
 * Capa de almacenamiento. Hoy guarda en localStorage del navegador; mañana puede apuntar a un backend
 * cambiando solo el adaptador (ver docs/arquitectura-backend.md, Fase 0). Los módulos nuevos guardan
 * SIEMPRE por aquí y nunca tocan localStorage directamente.
 * Nunca lanza: si el almacenamiento no está disponible (modo privado, cuota llena) lee el valor por defecto.
 */
export interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const localAdapter: StorageAdapter = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      console.warn(`No se pudo guardar «${key}»:`, err);
    }
  },
  remove: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* sin almacenamiento */
    }
  },
};

let adapter: StorageAdapter = localAdapter;

/** Punto de enganche para el futuro backend (o para pruebas con un adaptador en memoria). */
export const setStorageAdapter = (next: StorageAdapter) => {
  adapter = next;
};

export function readJson<T>(key: string, fallback: T): T {
  const raw = adapter.get(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(fallback) ? ({ ...fallback, ...parsed } as T) : (parsed as T);
  } catch {
    return fallback;
  }
}

export const writeJson = (key: string, value: unknown) => adapter.set(key, JSON.stringify(value));
export const removeKey = (key: string) => adapter.remove(key);

/** Texto suelto (banderas, firmas). Mismas garantías: nunca lanza. */
export const readString = (key: string): string | null => adapter.get(key);
export const writeString = (key: string, value: string) => adapter.set(key, value);
