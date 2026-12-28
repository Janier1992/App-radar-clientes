import { setStorageAdapter, StorageAdapter } from '../services/storage';
import { BusinessLead } from '../types';

/** Almacenamiento en memoria para las pruebas (sin navegador). */
export function useMemoryStorage(initial: Record<string, string> = {}) {
  const mem: Record<string, string> = { ...initial };
  const adapter: StorageAdapter = {
    get: (k) => (k in mem ? mem[k] : null),
    set: (k, v) => {
      mem[k] = v;
    },
    remove: (k) => {
      delete mem[k];
    },
  };
  setStorageAdapter(adapter);
  return mem;
}

export function fakeLead(over: Partial<BusinessLead> = {}): BusinessLead {
  return {
    id: 'ChIJtest1',
    name: 'Peluquería Prueba',
    formattedAddress: 'Calle 1 # 2-3, Laureles, Medellín',
    primaryTypeDisplayName: 'Peluquería',
    rating: 4.5,
    userRatingCount: 120,
    nationalPhoneNumber: '300 111 2233',
    websiteClassification: { type: 'none' },
    opportunityScore: 50,
    scoreBreakdown: [],
    pipelineStatus: 'nuevo',
    ...over,
  } as BusinessLead;
}
