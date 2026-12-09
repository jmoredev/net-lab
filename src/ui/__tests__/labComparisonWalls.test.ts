/**
 * Review R2-003: the comparison of the import dialog reads the walls of a plan whatever their
 * order — and whatever the direction each segment was written in — because a plan is a set of
 * segments, not a list. The same plan saved in another order is the same plan on screen.
 *
 * The walls came with D101 and they count, because they are visible; `canonicalWalls` is the one
 * place that decides how, so `isExampleLab` and the question before an import read them the same
 * way as every other visible thing: by what the student sees and not by the order of an array.
 */
import { describe, expect, it } from 'vitest';
import { createExampleLab } from '../../domain/example';
import type { Wall } from '../../domain/types';
import { canonicalWalls, isExampleLab } from '../labComparison';

const FIRST: Wall = { x1: 100, y1: 40, x2: 100, y2: 400 };
const SECOND: Wall = { x1: 400, y1: 40, x2: 400, y2: 400 };
const THIRD: Wall = { x1: 100, y1: 400, x2: 400, y2: 400 };

const reversed = (wall: Wall): Wall => ({
  x1: wall.x2,
  y1: wall.y2,
  x2: wall.x1,
  y2: wall.y1,
});

describe('a plan compares whatever the order of its walls (R2-003)', () => {
  it('reads the same plan written in another order, and written the other way round', () => {
    const canonical = canonicalWalls([FIRST, SECOND, THIRD]);

    expect(canonicalWalls([THIRD, FIRST, SECOND])).toEqual(canonical);
    expect(canonicalWalls([SECOND, THIRD, FIRST])).toEqual(canonical);
    expect(canonicalWalls([reversed(FIRST), reversed(SECOND), reversed(THIRD)])).toEqual(canonical);
    expect(canonical).toHaveLength(3);
  });

  it('tells different plans apart', () => {
    expect(canonicalWalls([FIRST, SECOND])).not.toEqual(canonicalWalls([FIRST, THIRD]));
    expect(canonicalWalls([FIRST, SECOND])).not.toEqual(canonicalWalls([FIRST, SECOND, THIRD]));
    expect(canonicalWalls([FIRST])).not.toEqual(canonicalWalls([{ ...FIRST, y2: 401 }]));
  });

  it('reads no walls as the empty plan, absent or written as an empty list', () => {
    expect(canonicalWalls(undefined)).toEqual([]);
    expect(canonicalWalls([])).toEqual([]);
  });

  it('never mistakes a plan for the example, whichever way its walls are written', () => {
    const example = createExampleLab();

    expect(isExampleLab(example)).toBe(true);
    expect(isExampleLab({ ...example, walls: [FIRST, SECOND] })).toBe(false);
    expect(isExampleLab({ ...example, walls: [SECOND, FIRST] })).toBe(false);
    expect(isExampleLab({ ...example, walls: [reversed(SECOND), reversed(FIRST)] })).toBe(false);
  });
});
