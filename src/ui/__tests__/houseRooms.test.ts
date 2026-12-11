/**
 * D117: the rooms of a house travel with the lab, and this is the test that keeps them equal to the
 * plan the canvas draws.
 *
 * The domain may not import `src/ui/floorPlans.ts` — a room of the lab is data of the level, like a
 * wall (D101), and the plan is decoration (D85) — so the two lists are written twice and this file,
 * which is interface code and may read both, is what proves they are the same list. A room that the
 * plan draws and the lab does not know would leave a device of that room outside every room of
 * D119, and the rule of the cables (D120) would answer about a house that is not on screen.
 */
import { describe, expect, it } from 'vitest';
import { levelsIn, type LevelId } from '../../domain/levels';
import type { Room } from '../../domain/types';
import { floorPlanOf } from '../floorPlans';

const HOUSES: readonly LevelId[] = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
];

const LEVELS = levelsIn();

describe('the rooms of a house and the rooms of its plan (D117)', () => {
  it('gives every house the same rooms as its plan, with the same ids and the same rectangles', () => {
    for (const id of HOUSES) {
      const level = LEVELS.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`${id} is not a level`);
      const plan = floorPlanOf(id);
      if (plan === undefined) throw new Error(`${id} has no plan`);

      const fromThePlan: Room[] = plan.rooms.map((room) => ({
        id: room.id,
        rect: {
          x: room.rect.x,
          y: room.rect.y,
          width: room.rect.width,
          height: room.rect.height,
        },
      }));

      expect(level.startLab.rooms, id).toEqual(fromThePlan);
      // The same count and the same order, so a room is at the same index in both lists.
      expect(level.startLab.rooms?.map((room) => room.id), id).toEqual(plan.rooms.map((room) => room.id));
      expect(level.startLab.rooms?.length, id).toBe(plan.rooms.length);
    }
  });

  it('gives no other level a plan, so the rule of the cables never applies to it (D117)', () => {
    for (const level of LEVELS) {
      if (HOUSES.includes(level.id)) continue;
      expect(level.startLab.rooms, level.id).toBeUndefined();
      expect(level.startLab.sockets, level.id).toBeUndefined();
    }
  });
});
