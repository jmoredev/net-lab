import { DEVICE_BOX, type Device, type Lab, type Point, type Room, type WallSocket } from './types';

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
 * The space that is outside every room (D119). It counts as one more room with no socket, so two
 * devices that are both outside share one space and anything else needs a socket it cannot have.
 */
export const OUTSIDE_ROOMS = 'outside-rooms';

/** The rooms of a lab, in the order of the lab; none when it has no plan of its own (D117). */
export function roomsOf(lab: Lab): Room[] {
  return lab.rooms ?? [];
}

/** The sockets of a lab, in the order of the lab; none when it has no plan of its own (D117). */
export function socketsOf(lab: Lab): WallSocket[] {
  return lab.sockets ?? [];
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
export function roomOf(lab: Lab, point: Point): Room | undefined {
  return roomsOf(lab).find((room) => holds(room, point));
}

/** The room of a device, read from the centre of its box (D119); `undefined` outside all rooms. */
export function deviceRoom(lab: Lab, device: Device): Room | undefined {
  return roomOf(lab, deviceCentre(device));
}

/** The id of the space a point is in: the id of its room, or `OUTSIDE_ROOMS` (D119). */
export function spaceOf(lab: Lab, point: Point): string {
  return roomOf(lab, point)?.id ?? OUTSIDE_ROOMS;
}

/** The sockets of one room, in the order of the lab. */
export function roomSockets(lab: Lab, roomId: string): WallSocket[] {
  return socketsOf(lab).filter((socket) => socket.roomId === roomId);
}

/**
 * The socket of a room a device would use: the nearest one to its centre, and the lowest id when
 * two of them are exactly as near (D122). Deterministic on purpose, so the drawing of a cable
 * never changes because a list was written in another order.
 */
export function nearestSocket(lab: Lab, roomId: string, point: Point): WallSocket | undefined {
  let best: WallSocket | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const socket of roomSockets(lab, roomId)) {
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
 * The Internet node is exempt (D119): the fibre enters the house on its own, so the WAN cable of
 * the router is never a cable between rooms.
 */
export function missingSocketBetween(lab: Lab, a: Device, b: Device): string | null {
  if (roomsOf(lab).length === 0) return null;
  if (a.kind === 'internet' || b.kind === 'internet') return null;

  const roomA = deviceRoom(lab, a);
  const roomB = deviceRoom(lab, b);
  if (roomA?.id === roomB?.id) return null;

  const spaceA = roomA?.id ?? OUTSIDE_ROOMS;
  if (roomA === undefined || roomSockets(lab, spaceA).length === 0) return spaceA;

  const spaceB = roomB?.id ?? OUTSIDE_ROOMS;
  if (roomB === undefined || roomSockets(lab, spaceB).length === 0) return spaceB;

  return null;
}

/** Whether a point falls inside the rectangle of a room, its four borders included. */
function holds(room: Room, point: Point): boolean {
  const { x, y, width, height } = room.rect;
  return point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height;
}
