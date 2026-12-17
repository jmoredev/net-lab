/**
 * T3b and D147: the empty house of a teacher's project.
 *
 * `derivePlacementRequirements` reads the teacher's own solution and turns every placed client into
 * a placement goal, grouped by kind, room and condition; `buildStudentLab` produces the lab the
 * student receives, with the plan, the walls, the rooms, the sockets, the Internet node and only
 * the devices that stay, and with every cable that touched a removed device pruned.
 */
import { describe, expect, it } from 'vitest';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  type Lab,
  type Result,
} from '../lab';
import { buildStudentLab, derivePlacementRequirements } from '../emptyHouse';
import { emptyHouseLab, levelsIn } from '../levels';
import type { Point } from '../types';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

/**
 * The free lab of the first house, built the way «Diseñar proyecto» builds it (D143), with the
 * fibre cable the teacher connects to the router so its clients reach the Internet.
 */
function house(): Lab {
  const level = levelsIn().find((candidate) => candidate.id === 'el-piso-de-estudiantes');
  if (level === undefined) throw new Error('there is no house 18');
  const base = emptyHouseLab(level);
  const router = base.router?.deviceId ?? '';
  return unwrap(
    connectCable(
      base,
      { deviceId: router, portId: 'wan' },
      { deviceId: INTERNET_ID, portId: 'wan' },
    ),
  );
}

function routerOf(lab: Lab): string {
  if (lab.router === null) throw new Error('the house has no router');
  return lab.router.deviceId;
}

function add(
  lab: Lab,
  kind: Parameters<typeof addDevice>[1],
  position: Point,
): { lab: Lab; id: string } {
  const next = unwrap(addDevice(lab, kind, position));
  const device = next.devices[next.devices.length - 1];
  return { lab: next, id: device.id };
}

function joined(lab: Lab, deviceId: string): Lab {
  return unwrap(connectWifi(lab, deviceId, true));
}

function cabled(lab: Lab, deviceId: string, routerId: string, port: string): Lab {
  return unwrap(
    connectCable(lab, { deviceId, portId: 'eth' }, { deviceId: routerId, portId: port }),
  );
}

/**
 * A house with one wired Smart TV and two laptops on the WiFi in the living room. The devices of
 * the living room stand next to the door of the hall so the router of the hall covers them.
 */
function livingRoomSolution(): {
  lab: Lab;
  tvId: string;
  laptopFirstId: string;
  laptopSecondId: string;
} {
  const routerId = routerOf(house());
  let lab = house();
  const tv = add(lab, 'tv', { x: 480, y: 260 });
  lab = cabled(tv.lab, tv.id, routerId, 'lan1');
  const laptopFirst = add(lab, 'laptop', { x: 560, y: 260 });
  lab = joined(laptopFirst.lab, laptopFirst.id);
  const laptopSecond = add(lab, 'laptop', { x: 660, y: 260 });
  lab = joined(laptopSecond.lab, laptopSecond.id);
  return { lab, tvId: tv.id, laptopFirstId: laptopFirst.id, laptopSecondId: laptopSecond.id };
}

describe('deriving placement requirements from the teacher lab (D147)', () => {
  it('groups clients by kind, room and via, with the count of the group', () => {
    const { lab, tvId, laptopFirstId, laptopSecondId } = livingRoomSolution();

    const derived = derivePlacementRequirements(lab, [tvId, laptopFirstId, laptopSecondId]);

    expect(derived.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'laptop', roomId: 'living', via: 'wifi', count: 2 },
    ]);
    expect(derived.warnings).toEqual([]);
  });

  it('reads each via from the teacher setup: cable, WiFi, and online with a warning when offline', () => {
    const routerId = routerOf(house());
    let lab = house();
    const laptop = add(lab, 'laptop', { x: 200, y: 400 });
    lab = joined(laptop.lab, laptop.id);
    const tv = add(lab, 'tv', { x: 850, y: 400 });
    lab = cabled(tv.lab, tv.id, routerId, 'lan1');
    const phone = add(lab, 'phone', { x: 1060, y: 400 });
    lab = phone.lab;

    const derived = derivePlacementRequirements(lab, [laptop.id, tv.id, phone.id]);

    expect(derived.goals).toEqual([
      { kind: 'placed', deviceKind: 'laptop', roomId: 'hall', via: 'wifi', count: 1 },
      { kind: 'placed', deviceKind: 'tv', roomId: 'hall', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'phone', roomId: 'hall', via: 'online', count: 1 },
    ]);
    expect(derived.warnings).toEqual([{ kind: 'offline', deviceId: phone.id }]);
  });

  it('ignores switches, repeaters and routers placed by the student', () => {
    let lab = house();
    const googleRouter = routerOf(lab);
    const switchDevice = add(lab, 'switch', { x: 300, y: 420 });
    lab = switchDevice.lab;
    const repeater = add(lab, 'repeater', { x: 900, y: 440 });
    lab = repeater.lab;

    const derived = derivePlacementRequirements(lab, [googleRouter, switchDevice.id, repeater.id]);

    expect(derived.goals).toEqual([]);
    expect(derived.warnings).toEqual([]);
  });

  it('creates no requirement for a device outside every room and warns about it', () => {
    const lab = house();
    const outside = add(lab, 'laptop', { x: 0, y: 0 });

    const derived = derivePlacementRequirements(outside.lab, [outside.id]);

    expect(derived.goals).toEqual([]);
    expect(derived.warnings).toEqual([{ kind: 'outside', deviceId: outside.id }]);
  });

  it('caps a group at the nine devices a placement goal can ask for', () => {
    const routerId = routerOf(house());
    let lab = house();
    const ids: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const x = 320 + (index % 5) * 90;
      const y = 400 + Math.floor(index / 5) * 45;
      const laptop = add(lab, 'laptop', { x, y });
      lab = joined(laptop.lab, laptop.id);
      ids.push(laptop.id);
    }
    expect(routerId).not.toBe('');

    const derived = derivePlacementRequirements(lab, ids);

    expect(derived.goals).toEqual([
      { kind: 'placed', deviceKind: 'laptop', roomId: 'hall', via: 'wifi', count: 9 },
    ]);
    expect(derived.warnings).toEqual([]);
  });
});

describe('building the student lab of the empty house (D147)', () => {
  it('keeps the plan, the walls, the rooms, the sockets, the Internet node and the kept devices', () => {
    const routerId = routerOf(house());
    let lab = house();
    const tv = add(lab, 'tv', { x: 480, y: 260 });
    lab = cabled(tv.lab, tv.id, routerId, 'lan1');
    const laptop = add(lab, 'laptop', { x: 200, y: 400 });
    lab = laptop.lab;
    const phone = add(lab, 'phone', { x: 1060, y: 400 });
    lab = phone.lab;
    const before = JSON.stringify(lab);

    const student = buildStudentLab(lab, [tv.id, phone.id, INTERNET_ID]);

    expect(JSON.stringify(lab)).toBe(before);
    expect(student.devices.map((device) => device.id)).toEqual([
      INTERNET_ID,
      routerId,
      laptop.id,
    ]);
    expect(student.devices.some((device) => device.id === tv.id || device.id === phone.id)).toBe(
      false,
    );
    expect(student.links).toEqual(lab.links.filter((link) => link.a.deviceId !== tv.id));
    expect(student.links.some((link) => link.a.deviceId === tv.id || link.b.deviceId === tv.id)).toBe(
      false,
    );
    expect(student.plan).toBe('el-piso-de-estudiantes');
    expect(student.walls).toEqual(lab.walls);
    expect(student.rooms).toEqual(lab.rooms);
    expect(student.sockets).toEqual(lab.sockets);
    expect(student.router).toEqual(lab.router);
    expect(student.devices.some((device) => device.kind === 'internet')).toBe(true);
  });

  it('removes the router settings and its cables when the router is placed by the student', () => {
    const lab = house();
    const routerId = routerOf(lab);

    const student = buildStudentLab(lab, [routerId]);

    expect(student.router).toBeNull();
    expect(student.devices.some((device) => device.kind === 'router')).toBe(false);
    expect(student.links).toEqual([]);
    expect(student.plan).toBe('el-piso-de-estudiantes');
    expect(student.rooms).toEqual(lab.rooms);
  });
});
