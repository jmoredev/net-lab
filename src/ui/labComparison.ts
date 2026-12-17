import { createExampleLab, legacyExampleLabs } from '../domain/example';
import { deviceNames } from '../i18n';
import type { Device, Lab, PortRef, Room, Wall, WallSocket } from '../domain/types';

/**
 * What the import dialog has to know about the lab on screen before replacing it (S55): is
 * there anything to lose, and is it the example the app preloaded?
 *
 * Pure rules over a `Lab`, no DOM and no React, so they are testable without a browser and
 * the dialog only has to ask.
 */
export function hasWork(lab: Lab): boolean {
  // A cable is work even if no device was added, and the Internet node is not the student's
  // doing: it is there in the empty start too.
  if (lab.links.length > 0) return true;
  return lab.devices.some((device) => device.kind !== 'internet');
}

/** Whether this lab shows the same network `createExampleLab()` builds. */
export function isExampleLab(lab: Lab): boolean {
  return canonicalExamples().has(canonical(lab));
}

/**
 * The example of an earlier version, upgraded to the current one (S98, review R3-001). Lowering
 * the WiFi radii of L9 moved three clients of the example, and a browser that stored the old one
 * would open it with the wireless laptop and the phone outside the new circles: associated but
 * without Internet, in a lab the student never touched. That stored lab is replaced by the current
 * example in the same language; anything else, including a lab the student edited, is returned
 * unchanged.
 */
export function upgradeLegacyExample(lab: Lab): Lab {
  const key = canonical(lab);
  for (const lang of ['es', 'en'] as const) {
    const names = deviceNames(lang);
    if (legacyExampleLabs(names).some((legacy) => canonical(legacy) === key)) {
      return createExampleLab(names);
    }
  }
  return lab;
}

/**
 * An import asks for confirmation only when it would throw away work that is not the example:
 * the empty lab is never worth stopping for, and the example is the state a teacher expects
 * to overwrite (S55).
 */
export function needsReplaceConfirmation(lab: Lab): boolean {
  return hasWork(lab) && !isExampleLab(lab);
}

/**
 * Only what the student can see decides this comparison. `id`, `mac` and `seq` are bookkeeping —
 * an imported case rebuilds them deterministically, so a case made from the example's own export
 * would otherwise stop being "the example" and a second import would ask a pointless question.
 * The walls, the rooms and the sockets are visible from D101 and D117 on, so they do count.
 *
 * Nothing here may depend on how the lab was assembled: `JSON.stringify` keeps the insertion
 * order of the keys, and the reducer, the storage and the codec do not agree on it, so every
 * object is written with its keys sorted. A cable compares by what it connects — the visible
 * identity of each device, not the position the array happens to give it — and neither the
 * order of the array nor the direction of a cable changes the answer.
 */
function canonical(lab: Lab): string {
  const deviceKey = new Map(
    lab.devices.map((device) => [device.id, JSON.stringify(sorted(visible(device)))]),
  );
  const deviceOf = (id: string): string => deviceKey.get(id) ?? id;
  const port = (ref: PortRef): string => JSON.stringify([deviceOf(ref.deviceId), ref.portId]);

  const links = lab.links
    .map((link) => JSON.stringify([port(link.a), port(link.b)].sort()))
    .sort();

  return JSON.stringify(
    sorted({
      devices: [...deviceKey.values()].sort(),
      router:
        lab.router === null
          ? null
          : { ...lab.router, deviceId: deviceOf(lab.router.deviceId) },
      links,
      // The walls are part of what the student sees (D101): two labs that differ only in their
      // plan are not the same lab, so this comparison tells them apart and an import of a lab
      // with walls never silently counts as the example. Their order is not visible, so it is
      // normalised away by `canonicalWalls` (R2-003).
      walls: canonicalWalls(lab.walls),
      // The rooms and the sockets of a house are visible too (D117), and they are a set, not a
      // list: each one has its own canonical form.
      rooms: canonicalRooms(lab.rooms),
      sockets: canonicalSockets(lab.sockets),
      // D144: the house a plan belongs to is visible on screen too.
      plan: lab.plan ?? null,
    }),
  );
}

/**
 * The walls of a plan, in the one order that makes two plans comparable (D101, review R2-003).
 *
 * A plan is a set of segments, not a list: the same walls written in another order — or a
 * segment written from its other end — are the same thing on screen. Every wall becomes one
 * string with its keys in alphabetical order and its two ends in a fixed order, and the list is
 * sorted, so the comparison of `canonical` never depends on how the array was assembled. A lab
 * without walls and one with an empty plan are the same lab: no plan.
 */
export function canonicalWalls(walls: readonly Wall[] | undefined): string[] {
  return (walls ?? []).map(oriented).map((wall) => JSON.stringify(sorted(wall))).sort();
}

/** One wall with its two ends in a fixed order, so a segment has one spelling, not two. */
function oriented(wall: Wall): Wall {
  const forward = wall.x1 < wall.x2 || (wall.x1 === wall.x2 && wall.y1 <= wall.y2);
  return forward
    ? { x1: wall.x1, y1: wall.y1, x2: wall.x2, y2: wall.y2 }
    : { x1: wall.x2, y1: wall.y2, x2: wall.x1, y2: wall.y1 };
}

/**
 * The rooms of a house, in the one order that makes two houses comparable (D118).
 *
 * A house is a set of rooms, not a list: the same rooms written in another order are the same
 * house on screen. Each room becomes one string with its keys in alphabetical order and the list
 * is sorted, so the comparison never depends on how the array was assembled. A lab without rooms
 * and one with an empty plan are the same lab: no plan.
 */
export function canonicalRooms(rooms: readonly Room[] | undefined): string[] {
  return (rooms ?? []).map((room) => JSON.stringify(sorted(room))).sort();
}

/**
 * The wall sockets of a house, in the same one order (D118): each socket with its keys in
 * alphabetical order, the list sorted. Their ids are data of the level, so two sockets are the
 * same socket when they carry the same id, the same room and the same point.
 */
export function canonicalSockets(sockets: readonly WallSocket[] | undefined): string[] {
  return (sockets ?? []).map((socket) => JSON.stringify(sorted(socket))).sort();
}

/** A device as the student sees it: `id` and `mac` are bookkeeping, not part of the scene. */
function visible(device: Device): Record<string, unknown> {
  const { id: _id, mac: _mac, ...rest } = device;
  return rest as Record<string, unknown>;
}

/** A copy with every object key in alphabetical order, recursively. Arrays keep their order. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;

  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, sorted(record[key])]),
  );
}

/**
 * The example is deterministic, so its canonical forms are built once and reused: one per
 * language, because its devices are born with the names of the language on screen (D44) and
 * a Spanish example stays the example when the app is read in English, and the other way round.
 *
 * The examples of earlier versions are not here: `loadLab` upgrades a stored one to the current
 * example (`upgradeLegacyExample`), so the old layout never reaches the screen as "the example".
 */
let exampleKeys: ReadonlySet<string> | null = null;

function canonicalExamples(): ReadonlySet<string> {
  if (exampleKeys === null) {
    const keys = new Set<string>();
    for (const names of [deviceNames('es'), deviceNames('en')]) {
      keys.add(canonical(createExampleLab(names)));
    }
    exampleKeys = keys;
  }
  return exampleKeys;
}
