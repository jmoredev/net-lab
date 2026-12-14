import {
  readCaseMeta,
  readStoredMission,
  readSubmission,
  writeStoredMission,
  type CaseMeta,
  type Submission,
} from '../domain/case';
import type { Lab } from '../domain/lab';
import type { Mission } from '../domain/mission';

/**
 * The case of the lab on screen, under its own key. Emptying the lab never takes the brief
 * with it, the same way emptying it never reset the language (D32, D23).
 */
export const CASE_STORAGE_KEY = 'net-lab:caso:v1';

const VERSION = 1;

/**
 * What the stored case holds: the brief of the case of the teacher, and — since D130 — its mission
 * and the devices the case handed over.
 *
 * `startingIds` is the third piece because the stars of a mission count the material the student
 * brought against the cap of the case (D92, D129), and the only record of that lab once the case is
 * stored is what the case keeps: the lab of `net-lab:lab:v1` is the student's lab and changes with
 * every edit. Without it, a teacher's own switches would become material of the student's after a
 * reload.
 */
export interface StoredCase {
  meta: CaseMeta | null;
  mission: Mission | null;
  startingIds: string[];
  /**
   * Where the mission on screen came from (S144, D140): `received` when it was opened from a link
   * or a file, which turns «Compartir caso» into «Entregar solución». Absent means `own`, which is
   * every case stored before this field existed and every case exported from the editor.
   */
  origin?: CaseOrigin;
  /** The student who handed the mission in (S147, D140); absent when nobody did. */
  submission?: Submission | null;
}

export type CaseOrigin = 'own' | 'received';

/** Whether the stored case is a mission the student received, so sharing it hands it in (D141). */
export function isReceivedMission(value: StoredCase): boolean {
  return value.mission !== null && value.origin === 'received';
}

/** A stored case with nothing in it: the free editor, or a level being played (D132). */
export const EMPTY_STORED_CASE: StoredCase = { meta: null, mission: null, startingIds: [] };

/**
 * `{ version: 1, caso }` is the whole stored payload of a case with no mission, exactly as before
 * D130 and byte for byte the same string (S141). A case with a mission adds one optional block,
 * `mision`, in the vocabulary of the payload and with the ids of the devices the lab on screen
 * keeps, and `equipos`, the ids of the devices the case handed over.
 */
export function serializeCase(value: StoredCase): string {
  const mission = value.mission;
  if (mission === null) return JSON.stringify({ version: VERSION, caso: value.meta });

  // D140: the origin and the submission only travel on top of a mission — the early return above
  // keeps them out of a case with none — and only when they say something. A submission is only a
  // thing a received mission has (R2-001): an own case that carries one writes no `entrega`, so a
  // stored case can never say a student handed in the case of the teacher. A submission the reader
  // would drop (a blank name, one over the cap) is not written either.
  const received = value.origin === 'received';
  const submission =
    received && value.submission ? readSubmission({ alumno: value.submission.student }) : null;

  return JSON.stringify({
    version: VERSION,
    ...(value.meta === null ? {} : { caso: value.meta }),
    mision: writeStoredMission(mission),
    ...(value.startingIds.length === 0 ? {} : { equipos: value.startingIds }),
    ...(received ? { origen: 'recibido' } : {}),
    ...(submission === null ? {} : { entrega: { alumno: submission.student } }),
  });
}

/**
 * Reads the stored case and returns `null` on any doubt about the envelope: invalid JSON, a
 * different version, or a `caso` block the case reader refuses. The rules are the ones a payload
 * uses — `readCaseMeta` — so a stored case and an imported one can never disagree (S60).
 *
 * The mission is optional and is read against the lab it travels with (D130): a `mision` that does
 * not validate is dropped — with its `equipos` — and the brief of the case still loads, because a
 * mission that cannot be read must never take the case with it.
 */
export function parseCase(raw: string | null | undefined, lab: Lab): StoredCase | null {
  if (typeof raw !== 'string' || raw === '') return null;

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(payload)) return null;
  if (payload.version !== VERSION) return null;

  const meta = readCaseMeta(payload.caso);
  // A `caso` that is there and cannot be read is corrupt, as it always was; an absent one is the
  // case of a mission with no title, which is a case too (D130).
  if (meta === null && payload.caso !== undefined && payload.caso !== null) return null;

  const mission = readStoredMission(payload.mision, lab);
  if (meta === null && mission === null) return null;

  const stored: StoredCase = { meta, mission, startingIds: readStartingIds(payload.equipos, mission) };
  if (mission === null) return stored;

  // D140 and R2-001: the origin and the submission only exist on top of a mission, and a submission
  // only on a received one — a stored `entrega` with no `origen: "recibido"` is dropped. Anything
  // unreadable is dropped too, and the case still loads, like a mission that cannot be read.
  const received = payload.origen === 'recibido';
  if (received) stored.origin = 'received';
  const submission = received ? readSubmission(payload.entrega) : null;
  if (submission !== null) stored.submission = submission;
  return stored;
}

export function loadCase(lab: Lab, storage?: Storage): StoredCase | null {
  const target = resolveStorage(storage);
  if (target === null) return null;
  try {
    return parseCase(target.getItem(CASE_STORAGE_KEY), lab);
  } catch {
    return null;
  }
}

/** Stores the case, or removes the key when there is nothing left to keep (D32, D130). */
export function saveCase(value: StoredCase, storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    if (value.meta === null && value.mission === null) target.removeItem(CASE_STORAGE_KEY);
    else target.setItem(CASE_STORAGE_KEY, serializeCase(value));
  } catch {
    // A browser with storage disabled must never break the lab (S31).
  }
}

export function clearCase(storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    target.removeItem(CASE_STORAGE_KEY);
  } catch {
    // Same as above: losing the delete is harmless, throwing is not.
  }
}

/**
 * The devices the case handed over, as the ids it wrote. Only a case with a mission has them, and
 * only the ids of devices are worth keeping: a lab read with no such list counts every switch and
 * repeater on screen as material the student brought.
 */
function readStartingIds(value: unknown, mission: Mission | null): string[] {
  if (mission === null) return [];
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === 'string' && id !== '');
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
