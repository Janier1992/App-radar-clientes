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
