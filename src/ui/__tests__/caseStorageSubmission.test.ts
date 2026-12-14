/**
 * S144, S147 and D140: the stored case remembers whether the mission on screen was received — by
 * link or file — and the submission of the student. Both are written only on top of a mission and
 * only when they say something, so every stored case of before reads back as an own case.
 */
import { describe, expect, it } from 'vitest';
import type { CaseMeta } from '../../domain/case';
import { levelsIn } from '../../domain/levels';
import type { Mission } from '../../domain/mission';
import { deviceNames } from '../../i18n';
import { CASE_STORAGE_KEY, loadCase, parseCase, saveCase, serializeCase, type StoredCase } from '../caseStorage';

class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();
  get length(): number {
    return this.entries.size;
  }
  clear(): void {
    this.entries.clear();
  }
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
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

const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'wifi-sin-enganchar');
if (level === undefined) throw new Error('there is no level 3');
const lab = level.startLab;
const laptopId = lab.devices.find((device) => device.name === 'Portátil-1')?.id ?? '';

const meta: CaseMeta = { titulo: 'Red del aula', consigna: 'Conecta el portátil', autor: 'Profa. Ruiz' };
const mission: Mission = { goals: [{ kind: 'online', deviceId: laptopId }], designGoals: [], lockedIds: [] };
const startingIds = lab.devices.map((device) => device.id);

const own: StoredCase = { meta, mission, startingIds };
const received: StoredCase = { ...own, origin: 'received' };
const submitted: StoredCase = { ...received, submission: { student: 'Juan' } };

const raw = (value: StoredCase) => JSON.parse(serializeCase(value)) as Record<string, unknown>;

describe('caseStorage: origin and submission (D140)', () => {
  it('writes an own case exactly as before: no origen, no entrega', () => {
    expect(Object.keys(raw(own))).toEqual(['version', 'caso', 'mision', 'equipos']);
    expect(serializeCase({ ...own, origin: 'own', submission: null })).toBe(serializeCase(own));
  });

  it('writes a received mission with origen "recibido" and reads it back', () => {
    expect(raw(received).origen).toBe('recibido');
    expect(parseCase(serializeCase(received), lab)).toEqual(received);
  });

  it('writes the submission as entrega and reads it back', () => {
    expect(raw(submitted).entrega).toEqual({ alumno: 'Juan' });
    expect(Object.keys(raw(submitted))).toEqual(['version', 'caso', 'mision', 'equipos', 'origen', 'entrega']);
    expect(parseCase(serializeCase(submitted), lab)).toEqual(submitted);
  });

  it('reads a stored case of before as an own case with no submission', () => {
    const parsed = parseCase(serializeCase(own), lab);
    expect(parsed).toEqual(own);
    expect(parsed?.origin).toBeUndefined();
    expect(parsed?.submission).toBeUndefined();
  });

  it('writes no entrega for an own case that carries a submission (R2-001)', () => {
    const ownSubmitted: StoredCase = { ...own, submission: { student: 'Juan' } };
    expect(raw(ownSubmitted).entrega).toBeUndefined();
    expect(Object.keys(raw(ownSubmitted))).toEqual(['version', 'caso', 'mision', 'equipos']);
    // The submission is not a thing an own case has, so it is not there when it reads back either.
    expect(parseCase(serializeCase(ownSubmitted), lab)).toEqual(own);
  });

  it('drops a stored entrega with no origen "recibido", and the case still loads (R2-001)', () => {
    const impossible = JSON.stringify({ ...raw(own), entrega: { alumno: 'Juan' } });
    const parsed = parseCase(impossible, lab);
    expect(parsed?.submission).toBeUndefined();
    expect(parsed?.origin).toBeUndefined();
    expect(parsed).toEqual(own);
  });

  it('drops an unreadable entrega and keeps the rest of the case', () => {
    const broken = JSON.stringify({ ...raw(submitted), entrega: { alumno: '' } });
    expect(parseCase(broken, lab)).toEqual(received);
  });

  it('ignores an unknown origen and reads the case as own', () => {
    const odd = JSON.stringify({ ...raw(own), origen: 'otro' });
    expect(parseCase(odd, lab)).toEqual(own);
  });

  it('writes neither origen nor entrega for a case with no mission', () => {
    const noMission: StoredCase = { meta, mission: null, startingIds: [], origin: 'received' };
    expect(serializeCase(noMission)).toBe(JSON.stringify({ version: 1, caso: meta }));
  });

  it('does not write a submission the reader would drop', () => {
    const blank: StoredCase = { ...received, submission: { student: '   ' } };
    expect(raw(blank).entrega).toBeUndefined();
    expect(parseCase(serializeCase(blank), lab)).toEqual(received);
  });

  it('survives a round trip through storage', () => {
    const storage = new MemoryStorage();
    saveCase(submitted, storage);
    expect(JSON.parse(storage.getItem(CASE_STORAGE_KEY) ?? '{}')).toMatchObject({ origen: 'recibido' });
    expect(loadCase(lab, storage)).toEqual(submitted);
  });
});
