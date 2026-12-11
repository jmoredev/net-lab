/**
 * D130 and S141: the stored case keeps the mission of the case.
 *
 * The envelope `net-lab:caso:v1` gains one optional block, `mision`, written in the vocabulary of
 * the payload but naming each device by id, plus the ids of the devices the case handed over
 * (`equipos`), which is what the stars of the mission count material against (D129, D132). A case
 * with no mission is written exactly as it was before this change, byte for byte, and read back the
 * same way.
 */
import { describe, expect, it } from 'vitest';
import { MAX_CASE_TITLE, type CaseMeta } from '../../domain/case';
import { levelsIn } from '../../domain/levels';
import type { Mission } from '../../domain/mission';
import { deviceNames } from '../../i18n';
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
  titulo: 'Red del aula 2.ºB',
  consigna: 'Conecta todos los equipos',
  autor: 'Profa. Ruiz',
};

/** The lab of level 3 in Spanish: a router on the Internet and a laptop that is not joined. */
function missionLab() {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'wifi-sin-enganchar');
  if (level === undefined) throw new Error('there is no level 3');
  return level.startLab;
}

const lab = missionLab();
const laptopId = lab.devices.find((device) => device.name === 'Portátil-1')?.id ?? '';
const routerId = lab.devices.find((device) => device.name === 'Router')?.id ?? '';

const onlyMeta: StoredCase = { meta, mission: null, startingIds: [] };

const mission: Mission = {
  goals: [
    { kind: 'online', deviceId: laptopId },
    { kind: 'device-named', deviceId: laptopId, name: 'Portátil-Clase' },
  ],
  designGoals: [{ kind: 'wired-online', deviceId: laptopId }],
  materialLimit: { switch: 0, repeater: 1 },
  lockedIds: [routerId],
};

const missionCase: StoredCase = {
  meta,
  mission,
  startingIds: lab.devices.map((device) => device.id),
};

const parseJson = (value: unknown, from = lab): StoredCase | null =>
  parseCase(JSON.stringify(value), from);

describe('caseStorage: a case with no mission is the case of today (S141, D130)', () => {
  it('writes exactly the payload of before, byte for byte', () => {
    const today = JSON.stringify({ version: 1, caso: meta });

    expect(serializeCase(onlyMeta)).toBe(today);
    expect(Object.keys(JSON.parse(serializeCase(onlyMeta)) as Record<string, unknown>)).toEqual([
      'version',
      'caso',
    ]);
  });

  it('reads a stored case of before as a case with no mission and no devices', () => {
    expect(parseJson({ version: 1, caso: meta })).toEqual(onlyMeta);
  });

  it('stores and reads under its own key, and clears it', () => {
    const storage = new MemoryStorage();
    saveCase(onlyMeta, storage);

    expect(storage.getItem(CASE_STORAGE_KEY)).toBe(JSON.stringify({ version: 1, caso: meta }));
    expect(loadCase(lab, storage)).toEqual(onlyMeta);

    clearCase(storage);
    expect(storage.getItem(CASE_STORAGE_KEY)).toBeNull();
    expect(loadCase(lab, storage)).toBeNull();
  });

  it('removes the key when there is neither a brief nor a mission to keep', () => {
    const storage = new MemoryStorage();
    saveCase(onlyMeta, storage);
    saveCase({ meta: null, mission: null, startingIds: [] }, storage);

    expect(storage.getItem(CASE_STORAGE_KEY)).toBeNull();
  });
});

describe('caseStorage: the mission travels with the case (D130)', () => {
  it('writes the block with the field names of the payload and the ids of the devices', () => {
    const stored = JSON.parse(serializeCase(missionCase)) as Record<string, unknown>;

    expect(stored).toEqual({
      version: 1,
      caso: meta,
      mision: {
        objetivos: [
          { k: 'online', d: laptopId },
          { k: 'device-named', d: laptopId, n: 'Portátil-Clase' },
        ],
        diseno: [{ k: 'wired-online', d: laptopId }],
        material: { switch: 0, repetidor: 1 },
        fijos: [routerId],
      },
      equipos: lab.devices.map((device) => device.id),
    });
    // The ids and not the indexes: `d2` is the laptop, whatever order the lab is read in.
    expect(laptopId).toBe('d2');
  });

  it('reads the mission, its design goals, its material and its fixed devices back', () => {
    expect(parseCase(serializeCase(missionCase), lab)).toEqual(missionCase);
  });

  it('keeps the brief when the mission cannot be read, and drops the mission', () => {
    const stored = {
      version: 1,
      caso: meta,
      mision: { objetivos: [] },
      equipos: ['d1', 'd2'],
    };

    expect(parseJson(stored)).toEqual({ meta, mission: null, startingIds: [] });
  });

  it('keeps the brief when the mission is not a block at all', () => {
    expect(parseJson({ version: 1, caso: meta, mision: 'no' })).toEqual({
      meta,
      mission: null,
      startingIds: [],
    });
  });

  it('drops a mission naming a device that admits no such goal (D131)', () => {
    const stored = {
      version: 1,
      caso: meta,
      mision: { objetivos: [{ k: 'online', d: routerId }] },
    };

    expect(parseJson(stored)?.mission).toBeNull();
  });

  it('keeps the mission when a device a goal names is gone (D130)', () => {
    const stored = JSON.parse(serializeCase(missionCase)) as unknown;
    // The student deleted the laptop, which is no fixed device, and comes back to the lab.
    const withoutLaptop = { ...lab, devices: lab.devices.filter((device) => device.id !== laptopId) };

    expect(parseJson(stored, withoutLaptop)?.mission).toEqual(mission);
  });

  it('reads a case with no meta but with a mission, and writes the brief only when there is one', () => {
    expect(parseJson({ version: 1, mision: { objetivos: [{ k: 'online', d: laptopId }] } })).toEqual({
      meta: null,
      mission: { goals: [{ kind: 'online', deviceId: laptopId }], designGoals: [], lockedIds: [] },
      startingIds: [],
    });

    const stored = JSON.parse(
      serializeCase({ meta: null, mission, startingIds: ['d1', 'd2'] }),
    ) as Record<string, unknown>;
    expect('caso' in stored).toBe(false);
  });

  it('discards a payload that keeps neither a brief nor a mission', () => {
    expect(parseJson({ version: 1 })).toBeNull();
    expect(parseJson({ version: 1, caso: null })).toBeNull();
    expect(parseJson({ version: 1, mision: null })).toBeNull();
  });

  it('discards a brief of the wrong shape, as before, and another version', () => {
    expect(parseJson({ version: 1, caso: { ...meta, titulo: 7 } })).toBeNull();
    expect(parseJson({ version: 1, caso: { ...meta, titulo: 'x'.repeat(MAX_CASE_TITLE + 1) } })).toBeNull();
    expect(parseJson({ version: 2, caso: meta })).toBeNull();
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
    expect(() => saveCase(missionCase, throwing)).not.toThrow();
    expect(() => clearCase(throwing)).not.toThrow();
  });
});
