import { localRepositories } from './local';
import { Repositories } from './types';

export * from './types';
export { onChange } from './changeBus';
export { localRepositories, MAX_LOCAL_EVENTS } from './local';

let active: Repositories = localRepositories;

/** Todo el acceso a datos pasa por aquí. */
export const repos = (): Repositories => active;

/** Cambia la implementación (backend en la Fase 1, o una en memoria para pruebas). */
export const setRepositories = (next: Repositories) => {
  active = next;
};
