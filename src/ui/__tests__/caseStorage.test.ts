import { describe, expect, it } from 'vitest';
import { MAX_CASE_TITLE, type CaseMeta } from '../../domain/case';
import { createLab } from '../../domain/lab';
import {
  CASE_STORAGE_KEY,
  clearCase,
  loadCase,
  parseCase,
  saveCase,
  serializeCase,
  type StoredCase,
} from '../caseStorage';

/** Small in-memory stand-in for the browser `Storage` of `localStorage`. */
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

const meta: CaseMeta = {
  titulo: 'La red no reparte direcciones',
  consigna: 'El portátil de Ana no llega a internet. Averigua por qué y arréglalo.',
  autor: 'Pareja 7 — Ana y Luis',
};

/** The lab the stored case travels with: no devices, which is enough for a case with no mission. */
const lab = createLab();

/** A stored case with a brief and no mission, which is the case of today (D130). */
const stored: StoredCase = { meta, mission: null, startingIds: [] };

const parseJson = (value: unknown): StoredCase | null => parseCase(JSON.stringify(value), lab);

describe('caseStorage: round trip (D32)', () => {
  it('keeps the three fields, accents included', () => {
    expect(parseCase(serializeCase(stored), lab)).toEqual(stored);
    expect(parseCase(serializeCase({ ...stored, meta: { ...meta, autor: 'Portátil de Nuño' } }), lab)?.meta?.autor).toBe(
      'Portátil de Nuño',
    );
  });

  it('stores under its own key and reads it back', () => {
    const storage = new MemoryStorage();
    saveCase(stored, storage);

    expect(storage.getItem(CASE_STORAGE_KEY)).toBe(serializeCase(stored));
    expect(loadCase(lab, storage)).toEqual(stored);
  });

  it('clears the stored case', () => {
    const storage = new MemoryStorage();
    saveCase(stored, storage);

    clearCase(storage);
    expect(storage.getItem(CASE_STORAGE_KEY)).toBeNull();
    expect(loadCase(lab, storage)).toBeNull();
  });
});

describe('caseStorage: discarded data (D32, S60)', () => {
  it('discards broken JSON, an empty value and a missing payload', () => {
    expect(parseCase('{ not json', lab)).toBeNull();
    expect(parseCase('', lab)).toBeNull();
    expect(parseCase(null, lab)).toBeNull();
    expect(parseCase(undefined, lab)).toBeNull();
    expect(parseJson([1, 2])).toBeNull();
  });

  it('discards a payload with another version', () => {
    expect(parseJson({ version: 2, caso: meta })).toBeNull();
    expect(parseJson({ caso: meta })).toBeNull();
  });

  it('discards a case with no block at all', () => {
    expect(parseJson({ version: 1 })).toBeNull();
    expect(parseJson({ version: 1, caso: null })).toBeNull();
  });

  it('discards a field of the wrong type or over its limit', () => {
    expect(parseJson({ version: 1, caso: { ...meta, titulo: 7 } })).toBeNull();
    expect(parseJson({ version: 1, caso: { ...meta, titulo: 'x'.repeat(MAX_CASE_TITLE + 1) } })).toBeNull();
    expect(parseJson({ version: 1, caso: { ...meta, autor: ['Pareja 7'] } })).toBeNull();
  });

  it('accepts a case with empty fields: the three are optional (S51)', () => {
    expect(parseJson({ version: 1, caso: { titulo: '', consigna: '', autor: '' } })).toEqual({
      meta: { titulo: '', consigna: '', autor: '' },
      mission: null,
      startingIds: [],
    });
  });
});

describe('caseStorage: a browser with storage disabled never breaks the app', () => {
  const throwing = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('SecurityError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
    clear: () => undefined,
    key: () => null,
    length: 0,
  } as Storage;

  it('loads null and ignores a write that throws', () => {
    expect(loadCase(lab, throwing)).toBeNull();
    expect(() => saveCase(stored, throwing)).not.toThrow();
    expect(() => clearCase(throwing)).not.toThrow();
  });
});
