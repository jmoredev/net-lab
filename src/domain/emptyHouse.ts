import { computeStatus } from './diagnostics';
import { INTERNET_ID, type Lab, type Link } from './lab';
import { findHops } from './path';
import { deviceRoom } from './rooms';
import {
  MAX_PLACED_COUNT,
  isPlacedDeviceKind,
  type Device,
  type PlacedVia,
} from './types';
import type { MissionGoal } from './mission';

/**
 * The empty house of a teacher's project (S150, S151, D147).
 *
 * The teacher mounts a solution on one of the five houses and decides, device by device, what
 * stays in the plan and what the student must place. Two pure answers live here so the dialog and
 * the tests read exactly the same thing:
 *
 * - `derivePlacementRequirements` turns the clients the student places into placement goals
 *   (`placed`, D145), grouped by kind, room and condition. The condition comes from the teacher's
 *   own solution: cable when the client browses over a cable, WiFi when it browses over WiFi, and
 *   «reaches the Internet» with a warning when the teacher's setup leaves it offline. Switches,
 *   repeaters and routers generate no requirement — the material cap already speaks about them —
 *   and a client outside every room generates no requirement either (there is no room id to ask
 *   for) but is reported as a warning so the teacher can move it.
 * - `buildStudentLab` builds the lab the student receives: the plan, the walls, the rooms, the
 *   sockets, the Internet node and the devices that stay, with every cable that touched a removed
 *   device pruned. The teacher's lab is never mutated.
 */

/** One placement goal of a mission (D145): the same shape the level and the payload carry. */
export type PlacementGoal = Extract<MissionGoal, { kind: 'placed' }>;

/**
 * Something the teacher should know about the derived requirements (D147): a placed client that
 * does not reach the Internet in the teacher's setup, or one that stands outside every room and
 * therefore generates no placement goal. The interface turns each one into a sentence with the
 * device name; the domain never reads a catalogue (D44).
 */
export type PlacementWarning =
  | { kind: 'offline'; deviceId: string }
  | { kind: 'outside'; deviceId: string };

export interface PlacementDerivation {
  goals: PlacementGoal[];
  warnings: PlacementWarning[];
}

/**
 * Derives the placement goals of the clients the student places (D147).
 *
 * `placedIds` is the set of devices the teacher chose «Lo coloca el alumno» for; the Internet node
 * is never removed even if its id somehow arrives in the set. Clients are grouped by device kind,
 * room id (`deviceRoom`, so a device belongs to the room of the centre of its box) and condition,
 * and the goal asks for the size of the group.
 *
 * D145 caps a placement goal at nine devices. A group of more than nine asks for nine: the
 * payload cannot carry ten without repeating the same kind, room and condition, which D145 defines
 * as the same goal. The teacher's solution with ten satisfies a requirement of nine, so the extra
 * device is not asked for and no warning is needed.
 *
 * The condition of the group is read from the teacher's lab, never from the student's empty one:
 * a client with Internet whose route to the Internet node starts with a cable is `wired`, one with
 * Internet whose route starts over the WiFi is `wifi`, and one without Internet is `online` with an
 * `offline` warning. A client outside every room has no room to ask for, so it creates no goal and
 * gets an `outside` warning instead.
 */
export function derivePlacementRequirements(
  lab: Lab,
  placedIds: readonly string[],
): PlacementDerivation {
  const placed = new Set(placedIds);
  const statuses = computeStatus(lab);
  const goals: PlacementGoal[] = [];
  const byKey = new Map<string, PlacementGoal>();
  const warnings: PlacementWarning[] = [];

  for (const device of lab.devices) {
    if (device.id === INTERNET_ID || !placed.has(device.id)) continue;
    // S151 and D147: switches, repeaters and routers generate no placement requirement; only the
    // six client kinds of D145 do.
    if (!isPlacedDeviceKind(device.kind)) continue;

    const room = deviceRoom(lab, device);
    if (room === undefined) {
      warnings.push({ kind: 'outside', deviceId: device.id });
      continue;
    }

    const status = statuses[device.id];
    let via: PlacedVia;
    if (status === undefined || !status.hasInternet) {
      via = 'online';
      warnings.push({ kind: 'offline', deviceId: device.id });
    } else {
      via = wiredToInternet(lab, device.id) ? 'wired' : 'wifi';
    }

    const key = `${device.kind}\u0000${room.id}\u0000${via}`;
    const existing = byKey.get(key);
    if (existing !== undefined) {
      // D145: a placement goal carries at most nine devices. Beyond that the same goal cannot be
      // repeated, so the group is capped at nine (documented in the header above).
      existing.count = Math.min(existing.count + 1, MAX_PLACED_COUNT);
      continue;
    }

    const goal: PlacementGoal = {
      kind: 'placed',
      deviceKind: device.kind,
      roomId: room.id,
      via,
      count: 1,
    };
    byKey.set(key, goal);
    goals.push(goal);
  }

  return { goals, warnings };
}

/**
 * Whether the first step of the way out of a client is a cable, the same route `findHops` finds to
 * the Internet node that `wired-online` of levels reads (D90). Called only for a client with
 * Internet, so a missing route never reaches the `wifi` answer by accident.
 */
function wiredToInternet(lab: Lab, deviceId: string): boolean {
  const hops = findHops(lab, deviceId, INTERNET_ID);
  return hops !== null && hops.length > 0 && hops[0].via === 'link';
}

/**
 * Builds the lab the student receives when the teacher hands over the empty house (D147): the
 * plan, the walls, the rooms, the sockets, the Internet node and the kept devices, without the
 * devices in `placedIds` and without any cable touching a removed device. The Internet node is
 * always kept, and the router settings disappear when their router is removed, exactly as deleting
 * the router does in `deleteDevice`.
 *
 * Everything is copied — devices, positions, links, walls, rooms, sockets and router — so the
 * teacher's lab on screen is never mutated.
 */
export function buildStudentLab(lab: Lab, placedIds: readonly string[]): Lab {
  const placed = new Set(placedIds.filter((id) => id !== INTERNET_ID));
  const devices = lab.devices
    .filter((device) => !placed.has(device.id))
    .map(cloneDevice);
  const kept = new Set(devices.map((device) => device.id));
  const links = lab.links
    .filter((link) => kept.has(link.a.deviceId) && kept.has(link.b.deviceId))
    .map(cloneLink);
  const router =
    lab.router !== null && kept.has(lab.router.deviceId) ? { ...lab.router } : null;

  return {
    ...lab,
    devices,
    links,
    router,
    ...(lab.walls === undefined ? {} : { walls: lab.walls.map((wall) => ({ ...wall })) }),
    ...(lab.rooms === undefined
      ? {}
      : { rooms: lab.rooms.map((room) => ({ id: room.id, rect: { ...room.rect } })) }),
    ...(lab.sockets === undefined
      ? {}
      : { sockets: lab.sockets.map((socket) => ({ ...socket })) }),
  };
}

function cloneDevice(device: Device): Device {
  return { ...device, position: { ...device.position } };
}

function cloneLink(link: Link): Link {
  return { id: link.id, a: { ...link.a }, b: { ...link.b } };
}
