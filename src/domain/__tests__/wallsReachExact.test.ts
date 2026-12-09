/**
 * D104, exact form: `reachAlong` is the farthest distance along a ray at which the point check
 * of D103 still says the signal arrives — never less and never more.
 *
 * T1 shipped it conservative: a wall just past the reduced reach shortened the drawn radius, so
 * the polygon claimed less than the diagnosis granted (L3). The rule of the fix is the one the
 * point check already obeys — a point is covered while it is nearer than the reach left by the
 * walls it has crossed — read as a walk: the walls of the direction, nearest first, and a wall
 * that the signal no longer reaches ends the walk at itself, because up to it the previous reach
 * still covered everything.
 *
 * The second block is the promise that makes the fix a fix and not a change of model: on many
 * random plans and rays, the radius of `reachAlong` is exactly the edge of the coverage that a
 * dense sampling of `isCoveredBy`/`bandOf` finds.
 */
import { describe, expect, it } from 'vitest';
import {
  WIFI_RANGE,
  bandOf,
  isCoveredBy,
  reachAlong,
  type WifiBand,
  type WifiEmitter,
} from '../coverage';
import type { Point, Wall } from '../types';

function routerAt(x: number, y: number): WifiEmitter {
  return { deviceId: 'router-1', kind: 'router', position: { x, y } };
}

const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({ x1, y1, x2, y2 });

/** The point at `distance` along the ray of that angle, y downwards like the viewBox. */
function along(from: Point, angle: number, distance: number): Point {
  return { x: from.x + Math.cos(angle) * distance, y: from.y + Math.sin(angle) * distance };
}

/**
 * The point check of D103 for one band: 2,4 GHz is covered whenever any band is — its reach is
 * always the larger of the two, because it starts farther and loses less — and 5 GHz only when
 * the 5 GHz radius still holds.
 */
function coveredAt(
  emitter: WifiEmitter,
  angle: number,
  band: WifiBand,
  walls: readonly Wall[],
  distance: number,
): boolean {
  const point = along(emitter.position, angle, distance);
  return band === '2.4' ? isCoveredBy([emitter], point, walls) : bandOf(emitter, point, walls) === '5';
}

/** The farthest covered distance a dense sampling finds, which is what has to match. */
function sampledReach(
  emitter: WifiEmitter,
  angle: number,
  band: WifiBand,
  walls: readonly Wall[],
  step: number,
): number {
  let farthest = 0;
  for (let distance = 0; distance <= WIFI_RANGE[band]; distance += step) {
    if (coveredAt(emitter, angle, band, walls, distance)) farthest = distance;
  }
  return farthest;
}

/** A small deterministic generator, so a failure names the same plan on every run. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

interface Scene {
  emitter: WifiEmitter;
  walls: Wall[];
}

/** `count` random plans: an emitter anywhere on the canvas and up to six walls around it. */
function scenes(count: number, seed = 20240607): Scene[] {
  const next = generator(seed);
  const between = (low: number, high: number): number => low + next() * (high - low);
  const list: Scene[] = [];
  for (let index = 0; index < count; index += 1) {
    const emitter = routerAt(between(0, 1200), between(0, 760));
    const walls: Wall[] = [];
    const total = Math.floor(next() * 7);
    for (let wallIndex = 0; wallIndex < total; wallIndex += 1) {
      const x = between(-200, 1400);
      const y = between(-200, 1000);
      // Short walls of every direction: some cross a ray, some only graze it, some miss it.
      const angle = next() * Math.PI * 2;
      const length = between(20, 220);
      walls.push(
        wall(
          x,
          y,
          x + Math.cos(angle) * length,
          y + Math.sin(angle) * length,
        ),
      );
    }
    list.push({ emitter, walls });
  }
  return list;
}

describe('reachAlong: the farthest distance the point check still covers (D103, D104)', () => {
  it('goes on to the wall itself when the loss would fall behind it (the case of L3)', () => {
    const emitter = routerAt(0, 0);
    // 450 × 0,8 = 360, short of the wall at 400: everything up to 400 is still covered, because
    // the point check at 399 crosses the wall and lands inside the 360 it leaves.
    const near = [wall(400, -50, 400, 50)];

    expect(reachAlong(emitter, 0, '2.4', near)).toBeCloseTo(400, 9);
    expect(coveredAt(emitter, 0, '2.4', near, 399)).toBe(true);
    expect(coveredAt(emitter, 0, '2.4', near, 401)).toBe(false);
    // 5 GHz never reaches that wall, so it keeps its whole radius.
    expect(reachAlong(emitter, 0, '5', near)).toBeCloseTo(270, 9);
  });

  it('stops at the reach the walls leave when no wall stands close behind it', () => {
    const emitter = routerAt(0, 0);
    // The wall at 100 leaves 270 × 0,65 = 175,5, and the next wall at 200 is past it.
    const walls = [wall(100, -50, 100, 50), wall(200, -50, 200, 50)];

    expect(reachAlong(emitter, 0, '5', walls)).toBeCloseTo(175.5, 9);
    expect(reachAlong(emitter, 0, '2.4', walls)).toBeCloseTo(288, 9);
  });

  it('ends the walk at the wall when the loss would leave the signal behind it', () => {
    const emitter = routerAt(0, 0);
    const walls = [wall(200, -50, 200, 50), wall(340, -50, 340, 50)];

    // 2,4 GHz: 450 → the wall at 200 leaves 360, still past 200; the wall at 340 is nearer than
    // 360 and the loss would leave 288 behind it, so the walk ends at 340, which is still covered.
    expect(reachAlong(emitter, 0, '2.4', walls)).toBeCloseTo(340, 9);
    expect(coveredAt(emitter, 0, '2.4', walls, 340)).toBe(true);
    expect(coveredAt(emitter, 0, '2.4', walls, 341)).toBe(false);
    // 5 GHz: the first wall at 200 leaves 175,5, behind it, so the walk ends there.
    expect(reachAlong(emitter, 0, '5', walls)).toBeCloseTo(200, 9);
  });

  it('ignores a wall past the whole radius of the band', () => {
    const emitter = routerAt(0, 0);

    expect(reachAlong(emitter, 0, '2.4', [wall(451, -50, 451, 50)])).toBeCloseTo(450, 9);
    expect(reachAlong(emitter, 0, '5', [wall(271, -50, 271, 50)])).toBeCloseTo(270, 9);
  });

  it('never claims more than the point check on the same ray', () => {
    for (const { emitter, walls } of scenes(12)) {
      for (let index = 0; index < 6; index += 1) {
        const angle = (index / 6) * Math.PI * 2 + 0.13;
        for (const band of ['2.4', '5'] as const) {
          const reach = reachAlong(emitter, angle, band, walls);
          expect(reach, `${band} at ${angle}`).toBeGreaterThanOrEqual(0);
          expect(reach, `${band} at ${angle}`).toBeLessThanOrEqual(WIFI_RANGE[band]);
          // Covered just inside it, and no longer covered a whole unit past it.
          expect(coveredAt(emitter, angle, band, walls, Math.max(0, reach - 1e-6))).toBe(true);
          expect(coveredAt(emitter, angle, band, walls, reach + 1)).toBe(false);
        }
      }
    }
  });

  it('matches the edge of the coverage a dense sampling finds, on random plans and rays', () => {
    const STEP = 1;
    const measured = scenes(24);
    for (const { emitter, walls } of measured) {
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2;
        for (const band of ['2.4', '5'] as const) {
          const reach = reachAlong(emitter, angle, band, walls);
          const sampled = sampledReach(emitter, angle, band, walls, STEP);
          const note = `${band} GHz, angle ${angle.toFixed(4)}, walls ${JSON.stringify(walls)}`;
          // The sampling cannot resolve more than one step, and it never finds more than there is.
          expect(reach, note).toBeGreaterThanOrEqual(sampled - 1e-9);
          expect(reach - sampled, note).toBeLessThanOrEqual(STEP + 1e-9);
        }
      }
    }
  });
});
