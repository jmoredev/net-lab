import { DEVICE_BOX, type Device, type Point, type Room, type WallSocket } from './types';

/**
 * Where the devices of a house are, and when a cable may cross from one room to another
 * (S127–S130, D119–D121).
 *
 * The rooms and the sockets come with the lab and the domain only knows their geometry: it never
 * reads `src/ui/floorPlans.ts` and never names a room, because a name belongs to the catalogue of
 * the language on screen (D44). Everything here is a pure function of the lab, so the rule of the
 * cables, the level goals and the canvas cannot disagree about which room a device is in.
 */

/**
 * The part of a lab these functions read (R2-001): the rooms and the sockets of its plan, and
 * nothing else. A `Lab` is one of these, but so is the plan the validator has just read, so nobody
 * has to build a lab-shaped object — or cast one — only to ask which room a cable may cross.
 */
export interface LabPlan {
  rooms?: Room[];
  sockets?: WallSocket[];
}

/**
 * The space that is outside every room (D119). It counts as one more room with no socket, so two
 * devices that are both outside share one space and anything else needs a socket it cannot have.
 */
export const OUTSIDE_ROOMS = 'outside-rooms';

/** The rooms of a lab, in the order of the lab; none when it has no plan of its own (D117). */
export function roomsOf(plan: LabPlan): Room[] {
  return plan.rooms ?? [];
}

/** The sockets of a lab, in the order of the lab; none when it has no plan of its own (D117). */
export function socketsOf(plan: LabPlan): WallSocket[] {
  return plan.sockets ?? [];
}

/**
 * The centre of the box of a device (D119): its position is the top-left corner of a box of
 * `DEVICE_BOX` units, so the room a device is in is the room that holds the middle of it.
 */
export function deviceCentre(device: Device): Point {
  return { x: device.position.x + DEVICE_BOX / 2, y: device.position.y + DEVICE_BOX / 2 };
}

/**
 * The room that holds a point, borders included, or `undefined` when no room does (D119).
 *
 * Two rooms of a plan do not overlap — there is a wall between them — so the first one in the
 * order of the lab is the answer if a hand-written plan ever made them share a point.
 */
export function roomOf(plan: LabPlan, point: Point): Room | undefined {
  return roomsOf(plan).find((room) => holds(room, point));
}

/** The room of a device, read from the centre of its box (D119); `undefined` outside all rooms. */
export function deviceRoom(plan: LabPlan, device: Device): Room | undefined {
  return roomOf(plan, deviceCentre(device));
}

/** The id of the space a point is in: the id of its room, or `OUTSIDE_ROOMS` (D119). */
export function spaceOf(plan: LabPlan, point: Point): string {
  return roomOf(plan, point)?.id ?? OUTSIDE_ROOMS;
}

/** The sockets of one room, in the order of the lab. */
export function roomSockets(plan: LabPlan, roomId: string): WallSocket[] {
  return socketsOf(plan).filter((socket) => socket.roomId === roomId);
}

/**
 * The socket of a room a device would use: the nearest one to its centre, and the lowest id when
 * two of them are exactly as near (D122). Deterministic on purpose, so the drawing of a cable
 * never changes because a list was written in another order.
 */
export function nearestSocket(plan: LabPlan, roomId: string, point: Point): WallSocket | undefined {
  let best: WallSocket | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const socket of roomSockets(plan, roomId)) {
    const distance = Math.hypot(socket.x - point.x, socket.y - point.y);
    if (distance < bestDistance || (distance === bestDistance && best !== undefined && socket.id < best.id)) {
      best = socket;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Whether a point stands on or near one of the four walls of a room (D118): inside the rectangle
 * grown by the tolerance and, at the same time, within the tolerance of one of its sides.
 *
 * `src/domain/labSchema.ts` is the only caller: a socket written by hand that is in the middle of
 * a room belongs to no wall, so the plan that carries it is not a plan.
 */
export function socketOnWall(room: Room, point: Point, tolerance: number): boolean {
  const { x, y, width, height } = room.rect;
  const nearLeft = point.x - x;
  const nearRight = x + width - point.x;
  const nearTop = point.y - y;
  const nearBottom = y + height - point.y;

  const inside =
    nearLeft >= -tolerance && nearRight >= -tolerance && nearTop >= -tolerance && nearBottom >= -tolerance;
  const close = [nearLeft, nearRight, nearTop, nearBottom].some((side) => side <= tolerance);

  return inside && close;
}

/**
 * The space a cable between two devices cannot cross, or `null` when the cable is allowed
 * (D120, S127).
 *
 * A cable that stays inside one space never crosses a wall: two devices of the same room, or two
 * devices outside every room, are fine with no socket at all. A cable that changes space needs a
 * socket in each of the two rooms it joins, and a space with no socket refuses it. The answer is
 * the id of that space — the first one, in the order of the cable, that has no socket — so the
 * message can say which room is the one to fix; a device outside every room answers
 * `OUTSIDE_ROOMS`.
 *
 * The fibre is one of those cables (S132, D119). It enters the house through the socket of the room
 * of the router, so a cable with the Internet node at one end needs a socket in the room of the
 * other end — the Internet node stands outside every room, and the outside is one more space with
 * no socket — and a room without one refuses it with its own id. Only a lab with no plan at all is
 * untouched by any of this (D117): the classic challenges and the free lab keep their straight
 * cables and their fibre.
 *
 * It reads the plan only, so the validator can ask it about the rooms and the sockets it has just
 * read, with no lab around them (R2-001).
 */
export function missingSocketBetween(plan: LabPlan, a: Device, b: Device): string | null {
  if (roomsOf(plan).length === 0) return null;

  const roomA = deviceRoom(plan, a);
  const roomB = deviceRoom(plan, b);

  // S132: the fibre goes through the socket of the room it enters by, and that room is the one of
  // the device that is not the Internet node — or the outside, which never has a socket.
  if (a.kind === 'internet' || b.kind === 'internet') {
    const room = a.kind === 'internet' ? roomB : roomA;
    return spaceHasSocket(plan, room) ? null : (room?.id ?? OUTSIDE_ROOMS);
  }

  if (roomA?.id === roomB?.id) return null;

  const spaceA = roomA?.id ?? OUTSIDE_ROOMS;
  if (!spaceHasSocket(plan, roomA)) return spaceA;

  const spaceB = roomB?.id ?? OUTSIDE_ROOMS;
  if (!spaceHasSocket(plan, roomB)) return spaceB;

  return null;
}

/** Whether a space a device stands in has a wall socket to run a cable through (D119, D120). */
function spaceHasSocket(plan: LabPlan, room: Room | undefined): boolean {
  return room !== undefined && roomSockets(plan, room.id).length > 0;
}

/** Whether a point falls inside the rectangle of a room, its four borders included. */
function holds(room: Room, point: Point): boolean {
  const { x, y, width, height } = room.rect;
  return point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height;
}
