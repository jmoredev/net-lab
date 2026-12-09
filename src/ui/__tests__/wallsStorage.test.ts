/**
 * Walls as the browser sees them (D101, D102): the stored lab, the undo history and the notion of
 * "this is still the example". The canvas bounds the walls are written in are mirrored in the
 * domain, so the two must not drift.
 */
import { describe, expect, it } from 'vitest';
import { createExampleLab } from '../../domain/example';
import { addDevice, createLab, moveDevice, type Lab } from '../../domain/lab';
import { validateLab } from '../../domain/labSchema';
import { MAX_WALLS, WALL_BOUNDS, type Result, type Wall } from '../../domain/types';
import { CANVAS } from '../geometry';
import { isExampleLab, needsReplaceConfirmation } from '../labComparison';
import { labReducer, labStateWith } from '../labReducer';
import { STORAGE_KEY, loadLab, parseLab, saveLab, serialize } from '../storage';

const unwrap = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
};

const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({ x1, y1, x2, y2 });

const WALLS: Wall[] = [wall(900, 40, 1120, 40), wall(1000, 60, 1000, 200)];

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

/** A lab of today, with no walls at all: exactly what the app writes when there is no plan. */
function plainLab(): Lab {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 420, y: 300 }));
  return lab;
}

const withWalls = (lab: Lab, walls: Wall[]): Lab => ({ ...lab, walls });

/** Parses whatever the stored JSON says, whatever shape it has. */
const parseJson = (value: unknown): Lab | null => parseLab(JSON.stringify(value));

describe('walls: the two canvases agree (D102)', () => {
  it('mirrors the bounds of the canvas the walls are written in', () => {
    expect(WALL_BOUNDS).toEqual({ width: CANVAS.width, height: CANVAS.height });
  });

  it('caps a plan at 64 segments', () => {
    expect(MAX_WALLS).toBe(64);
  });
});

describe('walls: the stored lab keeps them (D102)', () => {
  it('round-trips them with everything else', () => {
    const lab = withWalls(plainLab(), WALLS);
    const restored = parseLab(serialize(lab));

    expect(restored).toEqual(lab);
    expect(restored?.walls).toEqual(WALLS);
  });

  it('loads a lab stored before walls existed, exactly as it was', () => {
    const storage = new MemoryStorage();
    const lab = plainLab();

    saveLab(lab, storage);
    const restored = loadLab(storage);

    expect(restored).toEqual(lab);
    expect(restored !== null && 'walls' in restored).toBe(false);
  });

  it('drops a stored lab whose walls are not a plan at all', () => {
    const lab = plainLab();
    const stored = (walls: unknown) => parseJson({ version: 1, lab: { ...lab, walls } });

    expect(stored(WALLS)).toEqual(withWalls(lab, WALLS));
    expect(stored([])).toEqual(withWalls(lab, []));
    expect(stored('nope')).toBeNull();
    expect(stored([{}])).toBeNull();
    expect(stored([wall(10, 10, 10, 10)])).toBeNull();
    expect(stored([wall(10, 10, CANVAS.width + 1, 10)])).toBeNull();
    expect(stored([WALLS[0], 'nope'])).toBeNull();
    expect(
      stored(Array.from({ length: MAX_WALLS + 1 }, (_, index) => wall(10, 10 + index, 300, 10 + index))),
    ).toBeNull();
  });

  it('writes and reads under the same versioned key', () => {
    const storage = new MemoryStorage();
    const lab = withWalls(plainLab(), WALLS);

    saveLab(lab, storage);
    expect(storage.getItem(STORAGE_KEY)).toBe(serialize(lab));
    expect(loadLab(storage)).toEqual(lab);
  });
});

describe('walls: undo and redo keep them (D101)', () => {
  it('keeps the plan through a move, an undo and a redo', () => {
    const lab = withWalls(plainLab(), WALLS);
    const laptop = lab.devices[2].id;

    const moved = labReducer(labStateWith(lab), { type: 'move-device', id: laptop, position: { x: 500, y: 400 } });
    expect(moved.lab.walls).toEqual(WALLS);
    expect(moved.lab.devices[2].position).toEqual({ x: 500, y: 400 });

    const undone = labReducer(moved, { type: 'undo' });
    expect(undone.lab.walls).toEqual(WALLS);
    expect(undone.lab.devices[2].position).toEqual({ x: 420, y: 300 });

    const redone = labReducer(undone, { type: 'redo' });
    expect(redone.lab.walls).toEqual(WALLS);
    expect(redone.lab.devices[2].position).toEqual({ x: 500, y: 400 });
  });

  it('keeps the plan when a level or a stored lab is loaded', () => {
    const lab = withWalls(plainLab(), WALLS);
    const state = labReducer(labStateWith(plainLab()), { type: 'load', lab });

    expect(state.lab.walls).toEqual(WALLS);
    expect(state.past).toEqual([]);
  });

  it('keeps a plan the domain mutations cannot touch', () => {
    const lab = withWalls(plainLab(), WALLS);
    const moved = moveDevice(lab, lab.devices[1].id, { x: 200, y: 200 });

    expect(moved.walls).toEqual(WALLS);
    expect(validateLab(moved).ok).toBe(true);
  });
});

describe('walls: they are part of what is on screen (D101)', () => {
  it('does not call a lab the example when its plan is different', () => {
    const example = createExampleLab();

    expect(isExampleLab(example)).toBe(true);
    expect(isExampleLab(withWalls(example, WALLS))).toBe(false);
    // A different plan is no longer the example, so an import asks before throwing it away.
    expect(needsReplaceConfirmation(withWalls(example, WALLS))).toBe(true);
  });
});
