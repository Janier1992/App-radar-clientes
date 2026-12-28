import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const sources = walk('src').filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('__tests__'));

describe('reglas de arquitectura', () => {
  it('solo la capa de almacenamiento toca localStorage', () => {
    const offenders = sources.filter((f) => !f.endsWith('services/storage.ts') && /\blocalStorage\b|\bsessionStorage\b/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
    expect(offenders).toEqual([]);
  });

  it('las pantallas no leen ni escriben datos de negocio sin pasar por los repositorios', () => {
    const offenders = sources.filter((f) => /\bwriteJson\(STORAGE_KEYS\.(leads|tracked|searches|blocked|sellerProfile|quota|outreachSettings|events)/.test(readFileSync(f, 'utf8')) && !f.includes('repositories'));
    expect(offenders).toEqual([]);
  });
});

describe('datos reales', () => {
  it('la búsqueda nunca inventa negocios', () => {
    const search = readFileSync('src/components/search/SearchScreen.tsx', 'utf8');
    expect(search).not.toMatch(/generateMockResults|mockNicheDirectory|getMockResultsForNiche/);
    expect(sources.some((f) => f.includes('mockNicheDirectory'))).toBe(false);
  });
});
