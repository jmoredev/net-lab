import { describe, expect, it } from 'vitest';
import { levelsIn } from '../../domain/levels';

/** The seventeen levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();
import {
  LEVEL_PROGRESS_STORAGE_KEY,
  emptyLevelProgress,
  loadLevelProgress,
  parseLevelProgress,
  saveLevelProgress,
  serializeLevelProgress,
  withBestStars,
  withLastLevel,
  withLevelCompleted,
  type LevelProgress,
} from '../levelProgress';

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

const empty: LevelProgress = { superados: [], ultimo: null };

/** Parses whatever the stored JSON says, whatever shape it has. */
const parseJson = (value: unknown): LevelProgress | null => parseLevelProgress(JSON.stringify(value));

/** A progress nobody can mutate without throwing, so a frozen call proves purity. */
function frozen(progress: LevelProgress): LevelProgress {
  Object.freeze(progress.superados);
  return Object.freeze(progress);
}

describe('levelProgress: starting from zero (S66)', () => {
  it('starts empty when nothing is stored', () => {
    expect(loadLevelProgress(new MemoryStorage())).toEqual(empty);
    expect(emptyLevelProgress()).toEqual(empty);
    expect(emptyLevelProgress()).not.toBe(emptyLevelProgress());
  });

  it('stores under its own key and reads it back', () => {
    const storage = new MemoryStorage();
    const progress: LevelProgress = { superados: ['enchufa-portatil', 'falta-cable-internet'], ultimo: 'falta-cable-internet' };

    saveLevelProgress(progress, storage);
    expect(storage.getItem(LEVEL_PROGRESS_STORAGE_KEY)).toBe(serializeLevelProgress(progress));
    expect(loadLevelProgress(storage)).toEqual(progress);
  });

  it('discards broken JSON and every non-progress shape, without throwing', () => {
    expect(parseLevelProgress('{ not json')).toBeNull();
    expect(parseLevelProgress('')).toBeNull();
    expect(parseLevelProgress(null)).toBeNull();
    expect(parseLevelProgress(undefined)).toBeNull();

    expect(parseJson('un texto')).toBeNull();
    expect(parseJson([1, 2])).toBeNull();
    expect(parseJson(null)).toBeNull();
    expect(parseJson({ version: 2, progreso: empty })).toBeNull();
    expect(parseJson({ progreso: empty })).toBeNull();
    expect(parseJson({ version: 1 })).toBeNull();
    expect(parseJson({ version: 1, progreso: null })).toBeNull();
    expect(parseJson({ version: 1, progreso: 'superados' })).toBeNull();
    expect(parseJson({ version: 1, progreso: { superados: 'enchufa-portatil', ultimo: null } })).toBeNull();
    expect(parseJson({ version: 1, progreso: { superados: [1, 2], ultimo: null } })).toBeNull();
    expect(parseJson({ version: 1, progreso: { superados: [], ultimo: 7 } })).toBeNull();
  });

  it('starts from zero, not from an error, when the stored value is corrupt', () => {
    const storage = new MemoryStorage();
    storage.setItem(LEVEL_PROGRESS_STORAGE_KEY, '{ "version": 1, "progreso": { "superados": "todo" } }');

    expect(() => loadLevelProgress(storage)).not.toThrow();
    expect(loadLevelProgress(storage)).toEqual(empty);
  });

  it('keeps the ids it is given unique and intact', () => {
    const progress: LevelProgress = { superados: ['switch-del-aula', 'lio-de-cables'], ultimo: 'lio-de-cables' };
    expect(parseLevelProgress(serializeLevelProgress(progress))).toEqual(progress);
    expect(parseLevelProgress(serializeLevelProgress({ superados: ['switch-del-aula', 'switch-del-aula'], ultimo: null }))).toEqual({
      superados: ['switch-del-aula'],
      ultimo: null,
    });
  });
});

/**
 * An id that is not one of the seventeen levels of `LEVELS` is not progress: it is dropped, and
 * an unknown «último» becomes nothing (S66, R3-003). Nothing of the payload is healed by hand: the
 * stored value goes through the same door the app reads on every mount.
 */
describe('levelProgress: an id that is not a level is not progress (S66, R3-003)', () => {
  it('drops the unknown ids and keeps the real ones, in the order they were stored', () => {
    const parsed = parseJson({
      version: 1,
      progreso: { superados: ['enchufa-portatil', 'nivel-inventado', 'el-aula-rotulada'], ultimo: 'enchufa-portatil' },
    });

    expect(parsed).toEqual({ superados: ['enchufa-portatil', 'el-aula-rotulada'], ultimo: 'enchufa-portatil' });
  });

  it('starts empty when every stored id is unknown', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      LEVEL_PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 1, progreso: { superados: ['nivel-inventado', 'otro-mas'], ultimo: 'nivel-inventado' } }),
    );

    expect(() => loadLevelProgress(storage)).not.toThrow();
    expect(loadLevelProgress(storage)).toEqual(empty);
  });

  it('forgets an unknown last level instead of marking a ghost card', () => {
    expect(parseJson({ version: 1, progreso: { superados: [], ultimo: 'nivel-inventado' } })).toEqual(empty);
  });

  it('keeps a stored progress of real ids exactly as it was written', () => {
    const progress: LevelProgress = { superados: ['enchufa-portatil', 'el-aula-rotulada'], ultimo: 'el-aula-rotulada' };

    expect(parseLevelProgress(serializeLevelProgress(progress))).toEqual(progress);
    expect(LEVELS.some((level) => level.id === progress.ultimo)).toBe(true);
  });
});

describe('levelProgress: a browser with storage disabled never breaks the level (S66)', () => {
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

  it('starts from zero and ignores a write that throws', () => {
    expect(loadLevelProgress(throwing)).toEqual(empty);
    expect(() => saveLevelProgress({ superados: ['enchufa-portatil'], ultimo: null }, throwing)).not.toThrow();
  });
});

describe('levelProgress: pure helpers (S66)', () => {
  it('completes a level once, however many times it is called', () => {
    const start = frozen({ superados: ['enchufa-portatil'], ultimo: null });
    const once = withLevelCompleted(start, 'falta-cable-internet');
    const twice = withLevelCompleted(once, 'falta-cable-internet');

    expect(once).toEqual({ superados: ['enchufa-portatil', 'falta-cable-internet'], ultimo: null });
    expect(twice).toEqual(once);
  });

  it('never mutates the progress it is given', () => {
    const start = frozen({ superados: ['enchufa-portatil'], ultimo: 'enchufa-portatil' });
    const completed = withLevelCompleted(start, 'falta-cable-internet');
    const visited = withLastLevel(start, 'falta-cable-internet');

    expect(start).toEqual({ superados: ['enchufa-portatil'], ultimo: 'enchufa-portatil' });
    expect(completed).not.toBe(start);
    expect(completed.superados).not.toBe(start.superados);
    expect(visited).not.toBe(start);
    expect(visited.superados).not.toBe(start.superados);
    expect(visited.superados).toEqual(['enchufa-portatil']);
  });

  it('overwrites the last level opened and keeps what was completed', () => {
    const start: LevelProgress = { superados: ['enchufa-portatil'], ultimo: 'enchufa-portatil' };
    const moved = withLastLevel(start, 'wifi-sin-enganchar');

    expect(moved).toEqual({ superados: ['enchufa-portatil'], ultimo: 'wifi-sin-enganchar' });
    expect(withLastLevel(moved, 'switch-del-aula').ultimo).toBe('switch-del-aula');
    expect(start.ultimo).toBe('enchufa-portatil');
  });
});

describe('levelProgress: the stored ids are level ids (S66, S72)', () => {
  it('keeps the progress of the ten levels when the eleventh arrives (D71)', () => {
    // Storage written before level 11 existed: it is read back untouched, so a new level never
    // resets what the classroom had already done.
    const stored = {
      version: 1,
      progreso: { superados: ['enchufa-portatil', 'el-aula-rotulada'], ultimo: 'el-aula-rotulada' },
    };
    const restored = parseJson(stored);

    expect(restored).toEqual({
      superados: ['enchufa-portatil', 'el-aula-rotulada'],
      ultimo: 'el-aula-rotulada',
    });
    expect(restored?.superados).not.toContain('el-movil-del-fondo');
  });

  it('brings back a real level as the last one opened and completes only real levels', () => {
    const known = LEVELS.map((level) => level.id);
    const progress = withLastLevel(withLevelCompleted(withLevelCompleted(emptyLevelProgress(), known[0]), known[1]), known[1]);
    const storage = new MemoryStorage();
    saveLevelProgress(progress, storage);
    const restored = loadLevelProgress(storage);

    expect(known.some((id) => id === restored.ultimo)).toBe(true);
    expect(restored.ultimo).toBe(known[1]);
    expect(restored.superados.every((id) => known.some((knownId) => knownId === id))).toBe(true);
    expect(restored.superados).toHaveLength(2);
  });
});

/**
 * S112 and D94: the best mark of each project is saved next to the ids, with its own optional
 * field. A progress written before this change still loads, and a mark that is not a project, not
 * a level or not one of the three stars is dropped — exactly as an unknown id already was.
 */
describe('levelProgress: the best stars of a project (S112, D94)', () => {
  it('stores the best mark of a project and reads it back', () => {
    const progress: LevelProgress = {
      superados: ['el-piso-de-estudiantes'],
      ultimo: 'el-piso-de-estudiantes',
      mejores: { 'el-piso-de-estudiantes': 2 },
    };
    const storage = new MemoryStorage();
    saveLevelProgress(progress, storage);

    expect(loadLevelProgress(storage)).toEqual(progress);
    expect(parseLevelProgress(serializeLevelProgress(progress))).toEqual(progress);
  });

  it('loads a progress written before the field existed', () => {
    // A browser that stored the walk before D94: no `mejores`, and nothing is invented for it.
    const restored = parseJson({
      version: 1,
      progreso: { superados: ['enchufa-portatil'], ultimo: 'enchufa-portatil' },
    });

    expect(restored).toEqual({ superados: ['enchufa-portatil'], ultimo: 'enchufa-portatil' });
    expect(restored?.mejores).toBeUndefined();
  });

  it('raises the best mark and never lowers it, keeping the rest of the progress', () => {
    const start = frozen({ superados: ['el-piso-de-estudiantes'], ultimo: 'la-casa-familiar' });

    const one = withBestStars(start, 'la-casa-familiar', 1);
    expect(one).toEqual({
      superados: ['el-piso-de-estudiantes'],
      ultimo: 'la-casa-familiar',
      mejores: { 'la-casa-familiar': 1 },
    });

    const three = withBestStars(one, 'la-casa-familiar', 3);
    expect(three.mejores).toEqual({ 'la-casa-familiar': 3 });
    expect(withBestStars(three, 'la-casa-familiar', 2)).toEqual(three);
    expect(withBestStars(three, 'la-casa-familiar', 3)).toEqual(three);
    // The progress it was given is never touched.
    expect(start.mejores).toBeUndefined();
  });

  it('ignores a mark of zero, of a classic level and of a level nobody defines', () => {
    const start: LevelProgress = { superados: [], ultimo: null };

    expect(withBestStars(start, 'el-piso-de-estudiantes', 0).mejores).toBeUndefined();
    // The seventeen classic challenges carry no stars at all (D89).
    expect(withBestStars(start, 'enchufa-portatil', 3).mejores).toBeUndefined();
    expect(withBestStars(start, 'nivel-inventado', 3).mejores).toBeUndefined();
  });

  it('answers with the very same progress when there is nothing to raise (D94, R3-003)', () => {
    // A mark that changes nothing must not hand the parent a fresh object: the panel and the
    // stored progress would then disagree on every render of a solved project (R3-003).
    const start: LevelProgress = { superados: [], ultimo: null };
    expect(withBestStars(start, 'el-piso-de-estudiantes', 0)).toBe(start);
    expect(withBestStars(start, 'enchufa-portatil', 3)).toBe(start);
    expect(withBestStars(start, 'nivel-inventado', 3)).toBe(start);

    const saved = withBestStars(start, 'la-casa-familiar', 2);
    expect(withBestStars(saved, 'la-casa-familiar', 2)).toBe(saved);
    expect(withBestStars(saved, 'la-casa-familiar', 1)).toBe(saved);
  });

  it('keeps the valid marks and drops the invalid ones, entry by entry', () => {
    const parsed = parseJson({
      version: 1,
      progreso: {
        superados: ['el-piso-de-estudiantes'],
        ultimo: null,
        mejores: {
          'el-piso-de-estudiantes': 2,
          'la-casa-familiar': 0,
          'la-casa-con-oficina': 4,
          'enchufa-portatil': 3,
          'nivel-inventado': 1,
        },
      },
    });

    expect(parsed?.mejores).toEqual({ 'el-piso-de-estudiantes': 2 });
  });

  it('drops a mark that is not a number of stars', () => {
    const parsed = parseJson({
      version: 1,
      progreso: {
        superados: [],
        ultimo: null,
        mejores: { 'el-piso-de-estudiantes': 'dos', 'la-casa-familiar': 2.5 },
      },
    });

    expect(parsed).toEqual({ superados: [], ultimo: null });
  });

  it('treats a mejores that is not a record as corrupt, like the other fields', () => {
    expect(parseJson({ version: 1, progreso: { superados: [], ultimo: null, mejores: 'dos' } })).toBeNull();
    expect(parseJson({ version: 1, progreso: { superados: [], ultimo: null, mejores: [1] } })).toBeNull();
    // An empty record is the same as no record at all.
    expect(parseJson({ version: 1, progreso: { superados: [], ultimo: null, mejores: {} } })).toEqual({
      superados: [],
      ultimo: null,
    });
  });

  it('keeps the marks when a level is completed or opened again', () => {
    const withMark = withBestStars(emptyLevelProgress(), 'el-piso-de-estudiantes', 2);
    const completed = withLevelCompleted(withMark, 'el-piso-de-estudiantes');
    const visited = withLastLevel(completed, 'la-casa-con-oficina');

    expect(completed.mejores).toEqual({ 'el-piso-de-estudiantes': 2 });
    expect(visited.mejores).toEqual({ 'el-piso-de-estudiantes': 2 });
  });
});
