/**
 * S142 and D137: whether the goals of a teacher's mission can be met at all, read with the rule of
 * the wall sockets (D120) and the fibre (S132).
 *
 * The answer is one of three: the goal is fine, it can only be met if the student moves a device,
 * or it cannot be met at all — and in the last two cases the room that has no wall socket is named,
 * so the dialog can say which one is missing. The lab of the test is the house 18 «El piso de
 * estudiantes» (S109, D124), the one with two bedrooms without a socket: the rule of D120 refuses
 * the cable of its laptops out of their room, which is exactly the case the teacher ran into (L5).
 *
 * Everything is checked through `goalFeasibility`, never through a room or a socket of the lab, so
 * the function is free to read the plan another way.
 */
import { describe, expect, it } from 'vitest';
import { addDevice, createLab, moveDevice, type Lab } from '../lab';
import { levelsIn, type Level } from '../levels';
import { goalFeasibility, type MissionGoal, type MissionGoalKind } from '../mission';
import { OUTSIDE_ROOMS, deviceRoom } from '../rooms';
import type { Device } from '../types';

const LEVELS = levelsIn();

function house(id: Level['id']): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

/** The house 18: a router in the hall and two bedrooms, none of the two with a wall socket. */
function flat(): Lab {
  return structuredClone(house('el-piso-de-estudiantes').startLab);
}

function byName(lab: Lab, name: string): Device {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device;
}

function unwrap(lab: { ok: true; value: Lab } | { ok: false; error: string }): Lab {
  if (!lab.ok) throw new Error(`expected ok, got ${lab.error}`);
  return lab.value;
}

/** The house without the socket of one room, as no plan writes it (D117 leaves rooms and sockets). */
function withoutSocket(lab: Lab, roomId: string): Lab {
  return { ...lab, sockets: (lab.sockets ?? []).filter((socket) => socket.roomId !== roomId) };
}

/** The house without its router, which is a lab the rule has nothing to say about (D137). */
function withoutRouter(lab: Lab): Lab {
  return { ...lab, devices: lab.devices.filter((device) => device.kind !== 'router'), router: null };
}

function goal(kind: Exclude<MissionGoalKind, 'placed'>, deviceId: string): MissionGoal {
  if (kind === 'band-is') return { kind, deviceId, band: '2.4' };
  if (kind === 'device-named') return { kind, deviceId, name: 'Laptop-Ana' };
  return { kind, deviceId };
}

const routers = (lab: Lab): string[] => (lab.router === null ? [] : [lab.router.deviceId]);

/* ------------------------------------------------------------------------------------
 * 1 — the goals the rule never judges
 * ---------------------------------------------------------------------------------- */

describe('a goal the rule does not judge is always ok (D137)', () => {
  it('says ok in a lab with no rooms, whatever the goal asks', () => {
    let lab = createLab();
    lab = unwrap(addDevice(lab, 'router', { x: 0, y: 0 }));
    lab = unwrap(addDevice(lab, 'laptop', { x: 400, y: 0 }));
    const laptop = byName(lab, 'Laptop-1');

    // The classic challenges and the free lab have no plan at all: nothing changes for them (D117).
    expect(lab.rooms).toBeUndefined();
    for (const kind of ['online', 'wired-online', 'band-is', 'manual-online', 'device-named'] as const) {
      expect(goalFeasibility(goal(kind, laptop.id), lab, []), kind).toEqual({ status: 'ok' });
    }
  });

  it('says ok when the goal only names a device, fixed or not, socket or not (D137)', () => {
    const withSocket = flat();
    const laptop = byName(withSocket, 'Laptop-1');
    const named: MissionGoal = { kind: 'device-named', deviceId: laptop.id, name: 'Laptop-Ana' };

    // Its room has no socket, and naming it needs no Internet and no cable.
    expect(deviceRoom(withSocket, laptop)?.id).toBe('bedroom-front');
    expect(goalFeasibility(named, withSocket, [laptop.id, ...routers(withSocket)])).toEqual({
      status: 'ok',
    });

    // Nor does it need a socket anywhere else: a house with no socket at all still answers ok.
    let bare = flat();
    for (const room of bare.rooms ?? []) bare = withoutSocket(bare, room.id);
    expect(goalFeasibility(named, bare, [laptop.id])).toEqual({ status: 'ok' });
  });

  it('says ok in a lab with no router, because there is nothing to judge (D137)', () => {
    const lab = withoutRouter(flat());
    const laptop = byName(lab, 'Laptop-1');

    for (const kind of ['online', 'wired-online', 'band-is', 'manual-online'] as const) {
      expect(goalFeasibility(goal(kind, laptop.id), lab, []), kind).toEqual({ status: 'ok' });
    }
  });

  it('says ok for a goal whose device the lab does not have, because nothing can be judged', () => {
    expect(goalFeasibility(goal('wired-online', 'd99'), flat(), [])).toEqual({ status: 'ok' });
  });
});

/* ------------------------------------------------------------------------------------
 * 2 — the router has to reach the Internet
 * ---------------------------------------------------------------------------------- */

describe('reaching the Internet needs a socket in the room of the router (D137, S132)', () => {
  it('blames the room of the router when it has no socket, in the four goals that need it', () => {
    const lab = withoutSocket(flat(), 'hall');
    const router = byName(lab, 'Router');
    const laptop = byName(lab, 'Laptop-1');
    expect(deviceRoom(lab, router)?.id).toBe('hall');

    for (const kind of ['online', 'wired-online', 'band-is', 'manual-online'] as const) {
      // The laptop is not fixed, so the student could move it — or the router.
      expect(goalFeasibility(goal(kind, laptop.id), lab, []), kind).toEqual({
        status: 'needs-move',
        room: 'hall',
      });
      // With both ends fixed there is no move left to make.
      expect(goalFeasibility(goal(kind, laptop.id), lab, [laptop.id, router.id]), kind).toEqual({
        status: 'impossible',
        room: 'hall',
      });
    }
  });

  it('judges only the router when the fibre fails, because the goal adds no socket', () => {
    const lab = withoutSocket(flat(), 'hall');
    const router = byName(lab, 'Router');
    const laptop = byName(lab, 'Laptop-1');
    expect(deviceRoom(lab, router)?.id).toBe('hall');

    for (const kind of ['online', 'wired-online', 'band-is', 'manual-online'] as const) {
      const reaching = goal(kind, laptop.id);
      // The socket missing is the one of the hall, and no move of the laptop can put it there: the
      // goal is impossible as soon as the router cannot move, however free the laptop is.
      expect(goalFeasibility(reaching, lab, [router.id]), `${kind}: router fixed`).toEqual({
        status: 'impossible',
        room: 'hall',
      });
      // The other way round the router is the one to move, and it is the one that carries the socket.
      expect(goalFeasibility(reaching, lab, [laptop.id]), `${kind}: laptop fixed`).toEqual({
        status: 'needs-move',
        room: 'hall',
      });
    }
  });

  it('asks only for the room of the router when the device joins the WiFi', () => {
    // The two bedrooms of the house have no socket and that is fine for a radio (D137).
    const lab = flat();
    const laptop = byName(lab, 'Laptop-1');
    const phone = byName(lab, 'Smartphone-1');

    for (const device of [laptop, phone]) {
      for (const kind of ['online', 'band-is', 'manual-online'] as const) {
        expect(goalFeasibility(goal(kind, device.id), lab, []), `${device.kind}: ${kind}`).toEqual({
          status: 'ok',
        });
      }
    }
  });
});

/* ------------------------------------------------------------------------------------
 * 3 — the cable of the device to the router
 * ---------------------------------------------------------------------------------- */

describe('a goal that needs the cable of the device to the router (D137, D120)', () => {
  it('says ok when both ends stand in the same room', () => {
    const lab = flat();
    const laptop = byName(lab, 'Laptop-1');
    // The hall holds the router and has a socket; a device that moves there needs no path at all.
    const same = moveDevice(lab, laptop.id, { x: 300, y: 400 });
    expect(deviceRoom(same, byName(same, 'Laptop-1'))?.id).toBe('hall');

    expect(goalFeasibility(goal('wired-online', laptop.id), same, [])).toEqual({ status: 'ok' });
  });

  it('says ok when the two rooms of the cable have a socket', () => {
    const lab = flat();
    const tv = byName(lab, 'Smart TV-1');
    // The living room and the hall both have a socket, so the cable of the TV crosses a wall fine.
    expect(deviceRoom(lab, tv)?.id).toBe('living');
    expect(goalFeasibility(goal('wired-online', tv.id), lab, [tv.id, ...routers(lab)])).toEqual({
      status: 'ok',
    });
  });

  it('blames the room of the device when it has no socket, fixed or not', () => {
    const lab = flat();
    const laptop = byName(lab, 'Laptop-1');
    const router = byName(lab, 'Router');
    const wired = goal('wired-online', laptop.id);

    // Its bedroom has no socket: the cable out of it can only be avoided by moving the laptop.
    expect(goalFeasibility(wired, lab, [])).toEqual({ status: 'needs-move', room: 'bedroom-front' });
    // Only the router fixed still leaves the laptop to move.
    expect(goalFeasibility(wired, lab, [router.id])).toEqual({
      status: 'needs-move',
      room: 'bedroom-front',
    });
    // Both fixed and the goal cannot be met.
    expect(goalFeasibility(wired, lab, [laptop.id, router.id])).toEqual({
      status: 'impossible',
      room: 'bedroom-front',
    });
  });

  it('reads a desktop that only has a cable like a wired goal', () => {
    // A PC has no radio (D78): reaching the Internet is the same cable as «navega por cable».
    const lab = unwrap(addDevice(flat(), 'desktop', { x: 100, y: 600 }));
    const desktop = byName(lab, 'PC-1');
    expect(deviceRoom(lab, desktop)?.id).toBe('bedroom-front');

    const online = goal('online', desktop.id);
    expect(goalFeasibility(online, lab, [])).toEqual({ status: 'needs-move', room: 'bedroom-front' });
    expect(goalFeasibility(online, lab, [desktop.id, ...routers(lab)])).toEqual({
      status: 'impossible',
      room: 'bedroom-front',
    });
  });

  it('names the outside when the device stands outside every room (D119)', () => {
    // Past the right wall of the plan: no room holds the device, and the outside has no socket.
    const lab = unwrap(addDevice(flat(), 'laptop', { x: 1320, y: 120 }));
    const outside = lab.devices[lab.devices.length - 1];
    expect(deviceRoom(lab, outside)).toBeUndefined();

    const wired = goal('wired-online', outside.id);
    expect(goalFeasibility(wired, lab, [])).toEqual({ status: 'needs-move', room: OUTSIDE_ROOMS });
    expect(goalFeasibility(wired, lab, [outside.id, ...routers(lab)])).toEqual({
      status: 'impossible',
      room: OUTSIDE_ROOMS,
    });
  });
});
