import type { Lab } from '../domain/lab';
import { validateLab } from '../domain/labSchema';
import { upgradeHousePlan } from '../domain/planUpgrade';
import { upgradeLegacyExample } from './labComparison';

export const STORAGE_KEY = 'net-lab:lab:v1';

const VERSION = 1;

/** `{ version: 1, lab }` is the whole stored payload; the version guards future changes. */
export function serialize(lab: Lab): string {
  return JSON.stringify({ version: VERSION, lab });
}

/**
 * Reads a stored lab and returns `null` on any doubt: invalid JSON, a different version, or
 * a lab the shared validator rejects (S31, D30). The rules live in `src/domain/labSchema.ts`
 * and are the same ones the case import uses, so the two cannot drift. A lab is restored
 * whole or not at all, and this function never throws.
 */
export function parseLab(raw: string | null | undefined): Lab | null {
  if (typeof raw !== 'string' || raw === '') return null;

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(payload)) return null;
  if (payload.version !== VERSION) return null;

  const result = validateLab(payload.lab);
  return result.ok ? result.lab : null;
}

export function loadLab(storage?: Storage): Lab | null {
  const target = resolveStorage(storage);
  return target === null ? null : readStoredLab(target);
}

/**
 * The one read of the stored payload: the shared validator (S31, D30) and, on top of it, the
 * example of an earlier version opened as the current one (S98, R3-001). It never throws.
 */
function readStoredLab(target: Storage): Lab | null {
  try {
    const lab = parseLab(target.getItem(STORAGE_KEY));
    // The example of an earlier version opens as the current one (S98, R3-001).
    return lab === null ? null : upgradeLegacyExample(lab);
  } catch {
    return null;
  }
}

/** The stored lab as the app opens it, with the one thing the load had to change (S135, D127). */
export interface StartupLab {
  lab: Lab;
  /** How many cables the upgrade removed; 0 when it removed none, which is no notice. */
  removedCables: number;
}

/**
 * The lab the app opens at startup (S31, S135).
 *
 * It is `loadLab` plus the upgrade of a house saved before the sockets (D127): when the stored lab
 * carries no rooms and no sockets and its walls are the ones of a house of «Proyectos», it opens
 * with the rooms and the sockets of that house and without the cables the rule refuses. The
 * upgraded lab is written back here and nowhere else, so the change happens once — the next load
 * finds a lab that is already a house and writes nothing — and the count it answers is the one the
 * banner of the canvas says (S135).
 *
 * A lab that is not a house of the old format, and a payload it cannot read, are returned and left
 * exactly as they were: the same `Lab`, or `null`, and not one write.
 */
export function loadStartupLab(storage?: Storage): StartupLab | null {
  const target = resolveStorage(storage);
  if (target === null) return null;

  // Never throws, and never loses the lab it read: `readStoredLab` and `saveLab` swallow what the
  // browser throws, and the upgrade is pure. A browser that refuses the write-back still opens
  // the upgraded house; its stored text simply stays the old one until the next save (R1-001).
  const opened = readStoredLab(target);
  if (opened === null) return null;

  // The example of an earlier version is never a house of the old format: it has no walls, so the
  // upgrade of a house never has anything to say about it.
  const upgraded = upgradeHousePlan(opened);
  if (upgraded === null) return { lab: opened, removedCables: 0 };

  saveLab(upgraded.lab, target);
  return { lab: upgraded.lab, removedCables: upgraded.removedCables };
}

export function saveLab(lab: Lab, storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    target.setItem(STORAGE_KEY, serialize(lab));
  } catch {
    // A browser with storage disabled must never break the lab (S31).
  }
}

export function clearLab(storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    target.removeItem(STORAGE_KEY);
  } catch {
    // Same as above: losing the delete is harmless, throwing is not.
  }
}

function resolveStorage(storage: Storage | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
