import { isLevelId, isProjectLevelId, type LevelId, type Stars } from '../domain/levels';

/**
 * The progress of the «Desafíos» levels, under its own key (S66). It belongs to the
 * browser and to nobody else: changing machine or clearing storage starts from zero,
 * and that is the point — no account, no server.
 */
export const LEVEL_PROGRESS_STORAGE_KEY = 'net-lab:niveles:v1';

const VERSION = 1;

/** Level ids completed at least once, the last level opened (S66) and the best marks (D94). */
export interface LevelProgress {
  superados: string[];
  ultimo: string | null;
  /**
   * D94: the best rating of each project level, from one to three stars. Optional on purpose — a
   * progress stored before this change has no such field and still loads — and only the projects
   * appear here: a classic challenge has no stars (D89), so a mark for one is not progress.
   */
  mejores?: Partial<Record<LevelId, Stars>>;
}

/** Where a student who has never opened a level starts: nothing done, nothing marked. */
export function emptyLevelProgress(): LevelProgress {
  return { superados: [], ultimo: null };
}

/** `{ version: 1, progreso }` is the whole stored payload; the version guards future changes. */
export function serializeLevelProgress(progress: LevelProgress): string {
  const mejores = progress.mejores ?? {};
  return JSON.stringify({
    version: VERSION,
    progreso: {
      superados: progress.superados,
      ultimo: progress.ultimo,
      // The field only travels once there is a mark to keep, so a student who has not played a
      // project stores exactly the payload of before D94.
      ...(Object.keys(mejores).length === 0 ? {} : { mejores }),
    },
  });
}

/**
 * Reads the stored progress and returns `null` on any doubt: invalid JSON, a different
 * version, or a payload that is not `{ superados: string[], ultimo: string | null }` — plus, since
 * D94, the optional record of best marks, which has to be a record when it is there.
 * Corrupt progress is thrown away whole, exactly like the lab storage, and this never
 * throws (S66).
 */
export function parseLevelProgress(raw: string | null | undefined): LevelProgress | null {
  if (typeof raw !== 'string' || raw === '') return null;

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(payload)) return null;
  if (payload.version !== VERSION) return null;

  return readLevelProgress(payload.progreso);
}

/** Anything stored is read back as the empty start rather than as an error (S66). */
export function loadLevelProgress(storage?: Storage): LevelProgress {
  const target = resolveStorage(storage);
  if (target === null) return emptyLevelProgress();
  try {
    return parseLevelProgress(target.getItem(LEVEL_PROGRESS_STORAGE_KEY)) ?? emptyLevelProgress();
  } catch {
    return emptyLevelProgress();
  }
}

export function saveLevelProgress(progress: LevelProgress, storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    target.setItem(LEVEL_PROGRESS_STORAGE_KEY, serializeLevelProgress(progress));
  } catch {
    // A browser with storage disabled must never break the level (S66).
  }
}

/** Marks a level as completed, once: the same id twice is still one entry. Pure. */
export function withLevelCompleted(progress: LevelProgress, levelId: string): LevelProgress {
  const next = copyOf(progress);
  if (!next.superados.includes(levelId)) next.superados.push(levelId);
  return next;
}

/** Marks where to «seguir por acá». Pure, like the one above. */
export function withLastLevel(progress: LevelProgress, levelId: string): LevelProgress {
  const next = copyOf(progress);
  next.ultimo = levelId;
  return next;
}

/**
 * Keeps the best rating a project has ever earned (S112, D94). Pure, and never lowering: a mark of
 * zero says nothing — the project has not been solved yet — and a mark worse than the stored one
 * is not a record. Only the projects carry stars (D89), so an id of the walk returns the progress
 * untouched.
 *
 * A call that changes nothing answers with the very same progress it was given (R3-003): the panel
 * reports only when the lab on screen beats the stored mark, and the parent must not receive a
 * fresh object for a no-op, or the panel and the stored progress would disagree on every render.
 */
export function withBestStars(progress: LevelProgress, levelId: string, stars: Stars): LevelProgress {
  if (stars === 0 || !isProjectLevelId(levelId)) return progress;
  if (stars <= (progress.mejores?.[levelId] ?? 0)) return progress;

  const next = copyOf(progress);
  next.mejores = { ...(next.mejores ?? {}), [levelId]: stars };
  return next;
}

/** The best rating stored for a project, or `null` while it has none (D94). */
export function bestStarsOf(progress: LevelProgress, levelId: string): Stars | null {
  if (!isProjectLevelId(levelId)) return null;
  return progress.mejores?.[levelId] ?? null;
}

/**
 * A copy of the progress that owns its own array and its own record, so the helpers above are pure
 * and a frozen progress is never touched (S66). The best marks travel even when they are absent.
 */
function copyOf(progress: LevelProgress): LevelProgress {
  return {
    superados: [...progress.superados],
    ultimo: progress.ultimo,
    ...(progress.mejores === undefined ? {} : { mejores: { ...progress.mejores } }),
  };
}

/** `superados` is a list of level ids and `ultimo` an id or nothing: anything else is corrupt. */
function readLevelProgress(value: unknown): LevelProgress | null {
  if (!isRecord(value)) return null;

  const superados = value.superados;
  if (!Array.isArray(superados)) return null;
  if (!superados.every((id): id is string => typeof id === 'string' && id !== '')) return null;

  const ultimo = value.ultimo;
  if (ultimo !== null && (typeof ultimo !== 'string' || ultimo === '')) return null;

  // D94: the record of best marks is optional — a progress written before it still loads — but,
  // when it is there, it has to be a record. Anything else is corrupt, like the fields above.
  const mejores = readBestStars(value.mejores);
  if (mejores === null) return null;

  // The order does not matter, the uniqueness does: a repeated id is one completed level. An
  // id that is not a level of `LEVELS` is not progress either, so it is dropped instead of
  // persisted, and an unknown «último» becomes nothing rather than marking a ghost card. A
  // payload with nothing real left is the empty start of S66, never an error (R3-003).
  return {
    superados: [...new Set(superados)].filter((id) => isLevelId(id)),
    ultimo: ultimo !== null && isLevelId(ultimo) ? ultimo : null,
    ...(mejores === undefined || Object.keys(mejores).length === 0 ? {} : { mejores }),
  };
}

/**
 * The best marks a stored payload carries, entry by entry (S112, D94): a mark of a level nobody
 * defines, of a classic challenge or of anything that is not one, two or three stars is dropped,
 * exactly as an unknown id already was, and the rest of the record survives. `undefined` means the
 * field was not there; `null` means it was there with a shape that is not a record at all.
 */
function readBestStars(value: unknown): Partial<Record<LevelId, Stars>> | undefined | null {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;

  const mejores: Partial<Record<LevelId, Stars>> = {};
  for (const [levelId, stars] of Object.entries(value)) {
    if (!isProjectLevelId(levelId)) continue;
    if (stars !== 1 && stars !== 2 && stars !== 3) continue;
    mejores[levelId] = stars;
  }
  return mejores;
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
