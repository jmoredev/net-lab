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
import { DEVICE_SIZE, SOCKET_PLATE, renderPosition } from '../geometry';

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

/* ------------------------------------------------------------------------------------
 * The plates of the wall, clear of the devices (S133)
 * ---------------------------------------------------------------------------------- */

describe('the plates of the wall and the boxes of the devices (S133)', () => {
  it('never hides a plate under a device box in the five houses', () => {
    for (const id of HOUSES) {
      const level = LEVELS.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`${id} is not a level`);
      const sockets = level.startLab.sockets ?? [];
      expect(sockets.length, id).toBeGreaterThan(0);

      for (const socket of sockets) {
        const plate = {
          left: socket.x - SOCKET_PLATE.width / 2,
          right: socket.x + SOCKET_PLATE.width / 2,
          top: socket.y - SOCKET_PLATE.height / 2,
          bottom: socket.y + SOCKET_PLATE.height / 2,
        };
        for (const device of level.startLab.devices) {
          // The Internet node stands off the plan, and its own box is drawn elsewhere (S27).
          if (device.kind === 'internet') continue;
          const at = renderPosition(device);
          const overlaps =
            plate.left < at.x + DEVICE_SIZE &&
            plate.right > at.x &&
            plate.top < at.y + DEVICE_SIZE &&
            plate.bottom > at.y;
          expect(overlaps, `${id}: the plate ${socket.id} stands under ${device.name}`).toBe(false);
        }
      }
    }
  });
});
