/**
 * D144: the plan is stored with the lab and dropped when it is not a house of «Proyectos». A lab
 * saved before the field existed reads back exactly as it was written.
 */
import { describe, expect, it } from 'vitest';
import { levelsIn } from '../../domain/levels';
import { createLab } from '../../domain/lab';
import { loadLab, parseLab, saveLab, serialize } from '../storage';

class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();

  get length(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }

  getItem(key: string): string | null {
    return this.entries.has(key) ? (this.entries.get(key) as string) : null;
  }

  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.entries.delete(key);
  }

  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }
}

describe('the stored plan of the lab (D144)', () => {
  it('round-trips the plan of a house through localStorage', () => {
    const level = levelsIn().find((candidate) => candidate.id === 'el-piso-de-estudiantes');
    if (level === undefined) throw new Error('there is no house 18');
    const storage = new MemoryStorage();

    saveLab(level.startLab, storage);

    expect(loadLab(storage)?.plan).toBe('el-piso-de-estudiantes');
    expect(parseLab(serialize(level.startLab))).toEqual(level.startLab);
  });

  it('drops an unknown plan when reading a stored lab and keeps the rest of it', () => {
    const base = createLab();
    const stored = JSON.stringify({ version: 1, lab: { ...base, plan: 'no-existe' } });

    const read = parseLab(stored);

    expect(read).toEqual(base);
    expect(read !== null && 'plan' in read).toBe(false);
  });

  it('leaves a lab without a plan byte for byte as it was written', () => {
    const base = createLab();
    expect(serialize(base)).toBe(JSON.stringify({ version: 1, lab: base }));
    expect(parseLab(serialize(base))).toEqual(base);
  });
});
