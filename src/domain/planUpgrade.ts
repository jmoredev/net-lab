import { disconnectCable, getDevice } from './lab';
import { levelsIn, type Level } from './levels';
import { missingSocketBetween } from './rooms';
import type { Lab, Room, Wall, WallSocket } from './types';

/**
 * The house a lab saved before the sockets belongs to (S135, D127).
 *
 * The version before the sockets wrote a house into the browser with its walls and nothing else:
 * no rooms, no wall sockets. Opened by this one, that lab would draw straight cables through the
 * walls and would never apply the rule of D120, because a lab with no plan is a free lab (D117).
 * So the startup load asks this function first: when the lab carries no plan of its own and its
 * walls are, as a set, the walls of one of the houses of «Proyectos», it is that house, and it
 * receives the rooms and the sockets of its level.
 *
 * What it does not receive is the cables the rule refuses — the fibre included, because it enters
 * through the socket of the room of the router (S132). Only those go, one by one through the
 * `disconnectCable` of the domain, so the router of a removed fibre keeps the WAN address a real
 * disconnect would leave; every other cable, every device, every position, every address, every
 * name and the whole router stay exactly as they were.
 *
 * Therefore the function is pure, deterministic and idempotent: a lab that already has a plan is
 * not a lab of the old version, so it answers `null` — which is what makes the second load of an
 * upgraded lab write nothing at all.
 */
export interface HousePlanUpgrade {
  /** The lab with the rooms and the sockets of its house, and without the refused cables. */
  lab: Lab;
  /** How many cables the rule refused, which is the count the banner says (S135). */
  removedCables: number;
}

/**
 * The plan of the house this lab belongs to, or `null` when the lab is not a house of the old
 * format (D127). `levels` is the catalogue of the language on screen, which only the names of the
 * devices depend on: the walls, the rooms and the sockets of a house are the same in every build.
 */
export function upgradeHousePlan(lab: Lab, levels: Level[] = levelsIn()): HousePlanUpgrade | null {
  // A lab with rooms or with sockets is already a plan, on both sides of the field pair (D117).
  if (lab.rooms !== undefined || lab.sockets !== undefined) return null;

  const house = houseOf(lab, levels);
  if (house === null) return null;

  const plan = { rooms: house.rooms, sockets: house.sockets };
  let upgraded: Lab = {
    ...lab,
    // After the walls, as the builders of the houses write them, so a stored lab keeps its order.
    rooms: house.rooms.map((room) => ({ id: room.id, rect: { ...room.rect } })),
    sockets: house.sockets.map((socket) => ({ ...socket })),
    plan: house.plan,
  };

  let removedCables = 0;
  for (const link of lab.links) {
    const a = getDevice(lab, link.a.deviceId);
    const b = getDevice(lab, link.b.deviceId);
    // A cable whose devices are gone is not the rule's business: it stays as it was.
    if (a === undefined || b === undefined) continue;
    if (missingSocketBetween(plan, a, b) === null) continue;

    const removed = disconnectCable(upgraded, link.id);
    if (!removed.ok) continue;
    upgraded = removed.value;
    removedCables += 1;
  }

  return { lab: upgraded, removedCables };
}

/**
 * The plan of the house whose walls this lab carries, or `null` (D127).
 *
 * Only the projects have a house, and only a house that really brings a plan can be the answer: a
 * level of «Proyectos» that carried no rooms would give the old lab nothing to open with. The
 * walls are compared as the set they are — see `canonicalWalls` — so a stored lab whose segments
 * were written in another order, or from their other end, is still the same house.
 */
function houseOf(
  lab: Lab,
  levels: Level[],
): { plan: Level['id']; rooms: Room[]; sockets: WallSocket[] } | null {
  const walls = canonicalWalls(lab.walls);
  // A lab with no walls is a lab with no plan: no house is that, so there is nothing to look for.
  if (walls.length === 0) return null;

  for (const level of levels) {
    if (level.category !== 'project') continue;
    const { rooms, sockets } = level.startLab;
    if (rooms === undefined || sockets === undefined) continue;
    if (sameList(walls, canonicalWalls(level.startLab.walls))) {
      return { plan: level.id, rooms, sockets };
    }
  }
  return null;
}

/**
 * The walls of a plan in the one order that makes two plans comparable (D101, D127).
 *
 * A plan is a set of segments, not a list: the same walls written in another order, or a segment
 * written from its other end, are the same plan on screen. Each wall becomes one string with its
 * keys in alphabetical order and its two ends in a fixed order, and the list is sorted, so the
 * comparison never depends on how the array was assembled. A lab with no walls and a lab with an
 * empty plan are the same lab: no plan at all, which no house ever is.
 */
function canonicalWalls(walls: readonly Wall[] | undefined): string[] {
  return (walls ?? [])
    .map((wall) => {
      const forward = wall.x1 < wall.x2 || (wall.x1 === wall.x2 && wall.y1 <= wall.y2);
      const [x1, y1, x2, y2] = forward
        ? [wall.x1, wall.y1, wall.x2, wall.y2]
        : [wall.x2, wall.y2, wall.x1, wall.y1];
      return JSON.stringify({ x1, x2, y1, y2 });
    })
    .sort();
}

/** Two lists already in their one order are the same list when they agree item by item. */
function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
