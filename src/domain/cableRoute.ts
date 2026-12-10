import { getDevice, type Lab, type PortRef } from './lab';
import { deviceCentre, deviceRoom, nearestSocket } from './rooms';
import type { Point } from './types';

/**
 * The waypoints of a cable (S128, D122): the points between its two ports, in the order the cable
 * runs, so the canvas can draw it as a polyline instead of a straight line.
 *
 * Three answers, and only three:
 *
 * - No rooms in the lab: none. The cable goes from port to port, exactly as it always did.
 * - One single space: none. A cable inside a room — or between two devices outside every room —
 *   does not cross a wall, so it needs no socket.
 * - Two different rooms: the socket of each room, in the direction of the cable. The student sees
 *   port A → socket A and socket B → port B as solid lines, and the leg from socket A to socket B
 *   is the hidden one: it runs inside the wall, or through the ceiling, and the canvas paints it
 *   dashed and translucent (D123).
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
  // The fibre is not a cable between rooms (D119).
  if (deviceA.kind === 'internet' || deviceB.kind === 'internet') return [];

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
