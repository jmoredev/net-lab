/**
 * D87 and S109: the three houses of «Proyectos».
 *
 * The flat of students, the family house and the house with an office are levels like any other —
 * a plain `Lab` and a list of goals — but they hand over a whole house: the devices are fixed, so
 * the only thing a student may do is configure them (D84). They start plugged into nothing: the
 * router has no WAN cable, its WiFi is on and every client carries its radio on and no join.
 *
 * The layouts are the lesson of each house, so this file pins the numbers the coverage claims rest
 * on: every client of the flat inside the 2,4 GHz circle; the back bedroom of the family house out
 * of it and inside the reach of one repeater; and the five desktops of the house with an office
 * asking for more sockets than the router has, with the garden phone out of reach.
 */
import { describe, expect, it } from 'vitest';
import { WIFI_RANGE, isCovered, repeaterUplink } from '../coverage';
import { computeStatus } from '../diagnostics';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  moveDevice,
  type Lab,
} from '../lab';
import { evaluateGoals, isLevelComplete, levelsIn, lockedDeviceIds, type Level } from '../levels';
import { CAPABILITIES, MAX_DEVICES, type Device, type Point, type Result } from '../types';

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

/** The three houses of S109, in the order they were appended. */
const HOUSES = ['el-piso-de-estudiantes', 'la-casa-familiar', 'la-casa-con-oficina'] as const;

/** The seven classic ids of the walk are not houses: they are named here to be excluded. */
const CLASSIC = LEVELS.filter((level) => !(HOUSES as readonly string[]).includes(level.id));

function house(id: (typeof HOUSES)[number]): Level {
  const found = LEVELS.find((level) => level.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function away(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The devices a level hands over, the Internet node and the router left out. */
function clientsOf(lab: Lab): Device[] {
  return lab.devices.filter((device) => device.kind !== 'internet' && device.kind !== 'router');
}

function named(lab: Lab, name: string): Device {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device;
}

describe('the three houses are project levels (D83, D87, S109)', () => {
  it('appends them after the seventeen classic challenges, with the difficulty of S109', () => {
    expect(HOUSES.map((id) => house(id).id)).toEqual([...HOUSES]);
    expect(HOUSES.map((id) => house(id).order)).toEqual([18, 19, 20]);
    expect(HOUSES.map((id) => house(id).difficulty)).toEqual(['easy', 'medium', 'hard']);

    // The seventeen challenges before them declare no category and keep their numbers (D83).
    expect(CLASSIC.map((level) => level.order)).toEqual(
      Array.from({ length: 17 }, (_, index) => index + 1),
    );
    for (const level of CLASSIC) expect(level.category, level.id).toBeUndefined();
    for (const id of HOUSES) expect(house(id).category, id).toBe('project');
  });

  it('fixes every device of the house, the Internet node and the router included (D84)', () => {
    for (const id of HOUSES) {
      const level = house(id);
      expect(lockedDeviceIds(level), id).toEqual(level.startLab.devices.map((device) => device.id));
      expect(lockedDeviceIds(level), id).toContain(INTERNET_ID);
    }
  });
});

describe('the start state of a house (D87)', () => {
  it('leaves the router in place with its WiFi on and nothing plugged into it', () => {
    for (const id of HOUSES) {
      const lab = house(id).startLab;
      const router = lab.devices.find((device) => device.kind === 'router');
      expect(router, id).toBeDefined();
      expect(router?.wifiEnabled, id).toBe(true);
      expect(lab.links, id).toEqual([]);
      expect(lab.router?.wanIp, id).toBeNull();
    }
  });

  it('gives every client its radio on, automatic addressing and no join', () => {
    for (const id of HOUSES) {
      for (const client of clientsOf(house(id).startLab)) {
        if (!CAPABILITIES[client.kind].wifi) continue;
        expect(client.wifiEnabled, `${id}: ${client.name}`).toBe(true);
        expect(client.wifiAssociated, `${id}: ${client.name}`).toBe(false);
      }
      for (const client of clientsOf(house(id).startLab)) {
        if (!CAPABILITIES[client.kind].addressable) continue;
        expect(client.addressing, `${id}: ${client.name}`).toBe('dhcp');
      }
    }
  });

  it('starts every house unsolved: no WAN cable means no goal is met', () => {
    for (const id of HOUSES) {
      const level = house(id);
      const states = evaluateGoals(level.startLab, level.goals);
      expect(states.some((state) => state.met), id).toBe(false);
      expect(isLevelComplete(states), id).toBe(false);
      for (const client of clientsOf(level.startLab)) {
        expect(computeStatus(level.startLab)[client.id]?.hasInternet, `${id}: ${client.name}`).toBe(
          false,
        );
      }
    }
  });

  it('asks for one online goal per connectable device of the house', () => {
    for (const id of HOUSES) {
      const level = house(id);
      const wanted = clientsOf(level.startLab).map((device) => device.id).sort();
      const asked = level.goals
        .map((goal) => (goal.kind === 'online' ? goal.deviceId : null))
        .sort();
      expect(asked, id).toEqual(wanted);
    }
  });

  it('fits in the canvas, without overlaps, and still holds the switch and the repeater', () => {
    for (const id of HOUSES) {
      const level = house(id);
      const placed = level.startLab.devices.filter((device) => device.kind !== 'internet');

      for (const device of placed) {
        expect(device.position.x, `${id}: ${device.name}`).toBeGreaterThanOrEqual(0);
        expect(device.position.y, `${id}: ${device.name}`).toBeGreaterThanOrEqual(0);
        expect(device.position.x + 88, `${id}: ${device.name}`).toBeLessThanOrEqual(1240);
        expect(device.position.y + 88, `${id}: ${device.name}`).toBeLessThanOrEqual(800);
      }

      for (const [index, device] of placed.entries()) {
        for (const other of placed.slice(index + 1)) {
          const gapX = Math.abs(device.position.x - other.position.x);
          const gapY = Math.abs(device.position.y - other.position.y);
          expect(Math.max(gapX, gapY), `${id}: ${device.name} / ${other.name}`).toBeGreaterThanOrEqual(88);
        }
      }

      // D87: the cap counts what the student adds, so the two devices the hard house needs fit.
      const needed = id === 'la-casa-con-oficina' ? 2 : 1;
      expect(placed.length + needed, id).toBeLessThanOrEqual(MAX_DEVICES);
    }
  });
});

describe('the layout of the flat of students (S109)', () => {
  it('keeps every client inside the 2,4 GHz circle of the router', () => {
    const start = house('el-piso-de-estudiantes').startLab;
    const router = start.devices.find((device) => device.kind === 'router');
    if (router === undefined) throw new Error('the flat has no router');

    for (const client of clientsOf(start)) {
      expect(away(client.position, router.position), client.name).toBeLessThanOrEqual(
        WIFI_RANGE['2.4'] - 30,
      );
    }
    // The living room, both bedrooms and the kitchen are reachable with no repeater at all.
    expect(clientsOf(start).map((device) => device.kind).sort()).toEqual([
      'laptop',
      'laptop',
      'phone',
      'tv',
    ]);
  });
});

describe('the layout of the family house (S109)', () => {
  it('leaves the back bedroom out of the router and inside one repeater', () => {
    const start = house('la-casa-familiar').startLab;
    const router = start.devices.find((device) => device.kind === 'router');
    if (router === undefined) throw new Error('the house has no router');

    const laptop = named(start, 'Laptop-1');
    const phone = named(start, 'Smartphone-1');
    for (const device of [laptop, phone]) {
      // Out of both circles, with margin above the big one: that is the lesson of the level.
      expect(away(device.position, router.position), device.name).toBeGreaterThan(
        WIFI_RANGE['2.4'] + 50,
      );
      expect(isCovered(start, device.position), device.name).toBe(false);
      // And near enough for one repeater halfway to bridge the two.
      expect(away(device.position, router.position), device.name).toBeLessThan(
        WIFI_RANGE['2.4'] * 2 - 100,
      );
    }

    // The documented spot: one repeater joins the router and covers the whole back bedroom.
    const withRepeater = unwrap(addDevice(start, 'repeater', { x: 460, y: 440 }));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, laptop.position)).toBe(true);
    expect(isCovered(withRepeater, phone.position)).toBe(true);
  });

  it('keeps the living room and the study reachable from the router (S109)', () => {
    const start = house('la-casa-familiar').startLab;
    const router = start.devices.find((device) => device.kind === 'router');
    if (router === undefined) throw new Error('the house has no router');

    // The TV, the console and the printer are WiFi clients and inside the circle; the desktops
    // have no radio at all and go by cable, wherever they stand.
    for (const name of ['Smart TV-1', 'Console-1', 'Printer-1']) {
      expect(away(named(start, name).position, router.position), name).toBeLessThanOrEqual(
        WIFI_RANGE['2.4'] - 30,
      );
    }
    for (const name of ['PC-1', 'PC-2']) {
      expect(CAPABILITIES[named(start, name).kind].wifi, name).toBe(false);
    }
  });
});

describe('the layout of the house with an office (S109)', () => {
  it('asks for more cable sockets than the router has', () => {
    const start = house('la-casa-con-oficina').startLab;
    const desktops = clientsOf(start).filter((device) => device.kind === 'desktop');
    const lanPorts = CAPABILITIES.router.ports.filter((port) => port.startsWith('lan'));

    expect(desktops).toHaveLength(5);
    expect(lanPorts).toHaveLength(4);
    // A desktop has no radio, so each one needs a socket of its own: four are not enough.
    for (const desktop of desktops) expect(CAPABILITIES[desktop.kind].wifi).toBe(false);

    // Four of them reach the Internet and the fifth does not, which is the level still red.
    const level = house('la-casa-con-oficina');
    let lab = unwrap(
      connectCable(level.startLab, { deviceId: level.startLab.router?.deviceId ?? '', portId: 'wan' }, {
        deviceId: INTERNET_ID,
        portId: 'wan',
      }),
    );
    for (const [index, desktop] of desktops.slice(0, 4).entries()) {
      lab = unwrap(
        connectCable(
          lab,
          { deviceId: desktop.id, portId: 'eth' },
          { deviceId: level.startLab.router?.deviceId ?? '', portId: `lan${index + 1}` },
        ),
      );
    }
    const statuses = computeStatus(lab);
    for (const desktop of desktops.slice(0, 4)) {
      expect(statuses[desktop.id]?.hasInternet, desktop.name).toBe(true);
    }
    expect(statuses[desktops[4].id]?.hasInternet, desktops[4].name).toBe(false);
  });

  it('leaves the garden phone out of the router and inside one repeater', () => {
    const start = house('la-casa-con-oficina').startLab;
    const router = start.devices.find((device) => device.kind === 'router');
    if (router === undefined) throw new Error('the house has no router');
    const garden = named(start, 'Smartphone-2');

    expect(away(garden.position, router.position)).toBeGreaterThan(WIFI_RANGE['2.4'] + 100);
    expect(away(garden.position, router.position)).toBeLessThan(WIFI_RANGE['2.4'] * 2 - 100);
    expect(isCovered(start, garden.position)).toBe(false);

    const withRepeater = unwrap(addDevice(start, 'repeater', { x: 670, y: 370 }));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, garden.position)).toBe(true);
  });
});

describe('the devices are fixed and the wifi is not (D84, D87)', () => {
  it('cannot be solved by dragging the garden phone into the coverage (D84)', () => {
    const level = house('la-casa-con-oficina');
    const garden = named(level.startLab, 'Smartphone-2');
    const routerId = level.startLab.router?.deviceId ?? '';
    // The line to the Internet first: without it nothing navigates, dragged or not.
    const online = unwrap(
      connectCable(
        level.startLab,
        { deviceId: routerId, portId: 'wan' },
        { deviceId: INTERNET_ID, portId: 'wan' },
      ),
    );

    // A dragged phone would navigate, and the level stays red: the level fixed it in the garden,
    // and «no se mueven» is what makes the repeater the answer.
    const phoneNear = unwrap(connectWifi(moveDevice(online, garden.id, { x: 400, y: 320 }), garden.id, true));
    const statuses = computeStatus(phoneNear);
    expect(statuses[garden.id]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(phoneNear, level.goals))).toBe(false);
  });
});
