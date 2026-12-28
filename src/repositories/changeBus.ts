import type { Collection } from './types';

export interface ChangeEvent {
  collection: Collection;
  at: string;
}

type Listener = (e: ChangeEvent) => void;
const listeners = new Set<Listener>();

/** Punto de enganche para la sincronización con el backend: avisa cada vez que se guarda una colección. */
export function onChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitChange(collection: Collection) {
  const e: ChangeEvent = { collection, at: new Date().toISOString() };
  listeners.forEach((l) => {
    try {
      l(e);
    } catch (err) {
      console.warn('Un oyente de cambios falló:', err);
    }
  });
}
