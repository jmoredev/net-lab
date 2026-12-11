import { getDevice, type Lab, type PortRef } from './lab';
import { deviceCentre, deviceRoom, nearestSocket } from './rooms';
import type { Point } from './types';

/**
 * The waypoints of a cable (S128, D122): the points between its two ports, in the order the cable
 * runs, so the canvas can draw it as a polyline instead of a straight line.
 *
 * Four answers, and only four:
 *
 * - No rooms in the lab: none. The cable goes from port to port, exactly as it always did.
 * - One single space: none. A cable inside a room — or between two devices outside every room —
 *   does not cross a wall, so it needs no socket.
 * - Two different rooms: the socket of each room, in the direction of the cable. The student sees
 *   port A → socket A and socket B → port B as solid lines, and the leg from socket A to socket B
 *   is the hidden one: it runs inside the wall, or through the ceiling, and the canvas paints it
 *   dashed and translucent (D123).
 * - The Internet node at one end (S132, D119): the socket of the room of the other device. The
 *   fibre enters the house through that socket, so the route is port → socket → Internet and the
 *   stretch from the socket out of the house is the hidden one. The list has one point either way
 *   round, because a single socket is its own reverse; which of the two legs next to it is hidden
 *   is a question of the direction of the cable, and the canvas answers it from the kinds of the
 *   two devices (`hiddenStretchOf` in `src/ui/geometry.ts`).
 *
 * The socket of each room is the nearest one to the centre of that device, ties broken by id
 * (`nearestSocket`), so the same lab always draws the same polyline. A crossing whose room has no
 * socket — impossible through `connectCable`, possible in a hand-written case — has no waypoints:
 * the cable falls back to the plain port-to-port line of today.
 *
 * The points are viewBox units, like the positions of the devices and the plan; nothing here
 * reads a port anchor, which is geometry of the interface.
 */
export function cableWaypoints(lab: Lab, a: PortRef, b: PortRef): Point[] {
  const deviceA = getDevice(lab, a.deviceId);
  const deviceB = getDevice(lab, b.deviceId);
  if (deviceA === undefined || deviceB === undefined) return [];

  // S132: the fibre enters through the socket of the room on the other side of the cable. The
  // Internet node stands outside every room, so its room is never the answer.
  if (deviceA.kind === 'internet' || deviceB.kind === 'internet') {
    const other = deviceA.kind === 'internet' ? deviceB : deviceA;
    const room = deviceRoom(lab, other);
    const socket = room === undefined ? undefined : nearestSocket(lab, room.id, deviceCentre(other));
    return socket === undefined ? [] : [{ x: socket.x, y: socket.y }];
  }

  const roomA = deviceRoom(lab, deviceA);
  const roomB = deviceRoom(lab, deviceB);
  // No plan, one single room, or both devices outside: nothing crosses a wall.
  if (roomA === undefined && roomB === undefined) return [];
  if (roomA?.id === roomB?.id) return [];

  const socketA = roomA === undefined ? undefined : nearestSocket(lab, roomA.id, deviceCentre(deviceA));
  const socketB = roomB === undefined ? undefined : nearestSocket(lab, roomB.id, deviceCentre(deviceB));
  if (socketA === undefined || socketB === undefined) return [];

  return [
    { x: socketA.x, y: socketA.y },
    { x: socketB.x, y: socketB.y },
  ];
}
