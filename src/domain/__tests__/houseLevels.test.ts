/**
 * D87, S109, D107 and D109: the houses of «Proyectos».
 *
 * The flat of students, the family house, the house with an office, the house of the grandparents
 * and the big shared flat are levels like any other — a plain `Lab` and a list of goals — but they
 * hand over a whole house: the devices are fixed, so the only thing a student may do is configure
 * them (D84). They start plugged into nothing: the router has no WAN cable, its WiFi is on and
 * every client carries its radio on and no join.
 *
 * The layouts are the lesson of each house, so this file pins the numbers the coverage claims rest
 * on, now with the walls of the plan (D107, S122): every client of the flat inside the reach of
 * the router with no material at all; the back bedroom of the family house out of it and inside
 * the reach of one repeater; the five desktops of the house with an office asking for more sockets
 * than the router has, with the garden phone out of reach; the long house of the grandparents,
 * whose bedroom laptop is out of the WiFi because of the walls and not because of the distance
 * (D111); and the big shared flat, with five computers against four sockets and a bedroom console
 * the walls leave on 2,4 GHz (D112). Each house also proves that its walls are not a drawing: the
 * same lab without them answers something else.
 */
import { describe, expect, it } from 'vitest';
import { WIFI_RANGE, isCovered, repeaterUplink, wallsBetween, wifiLinkFor } from '../coverage';
import { computeStatus } from '../diagnostics';
import { validateLab } from '../labSchema';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  moveDevice,
  type Lab,
} from '../lab';
import { evaluateGoals, isLevelComplete, levelsIn, lockedDeviceIds, type Level } from '../levels';
import {
  CAPABILITIES,
  MAX_DEVICES,
  MAX_WALLS,
  WALL_BOUNDS,
  type Device,
  type Point,
  type Result,
} from '../types';

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

/**
 * The five houses of «Proyectos», in the order they were appended: the three of S109, the house of
 * the grandparents of T1 and the big shared flat of S125 and D109 — the twenty-first and the
 * twenty-second levels (D116).
 */
const HOUSES = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
] as const;

/** The seventeen classic challenges are not houses: they are named here to be excluded. */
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

function routerOf(lab: Lab): Device {
  const router = lab.devices.find((device) => device.kind === 'router');
  if (router === undefined) throw new Error('the lab has no router');
  return router;
}

/** The same lab without its walls: what the house would be if nothing weakened the signal. */
function wallless(lab: Lab): Lab {
  return { ...lab, walls: [] };
}

function wallsOf(lab: Lab) {
  return lab.walls ?? [];
}

describe('the houses are project levels (D83, D87, S109, D109)', () => {
  it('appends them after the seventeen classic challenges, with the difficulty of S109 and D109', () => {
    expect(HOUSES.map((id) => house(id).id)).toEqual([...HOUSES]);
    // D109: the two new houses are the twenty-first and the twenty-second, both medium (D116).
    expect(HOUSES.map((id) => house(id).order)).toEqual([18, 19, 20, 21, 22]);
    expect(HOUSES.map((id) => house(id).difficulty)).toEqual([
      'easy',
      'medium',
      'hard',
      'medium',
      'medium',
    ]);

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
      const needed = (() => {
        const limit = level.materialLimit;
        return limit === undefined ? 0 : limit.switch + limit.repeater;
      })();
      expect(placed.length + needed, id).toBeLessThanOrEqual(MAX_DEVICES);
    }
  });
});

describe('the walls of a house (D107, S122)', () => {
  it('gives each house the walls of its plan and the classic challenges none', () => {
    for (const id of HOUSES) {
      const walls = house(id).startLab.walls;
      expect(walls, id).toBeDefined();
      const list = walls ?? [];

      // Outer walls and interior walls, each one cut where a door is: more than four segments.
      expect(list.length, id).toBeGreaterThan(8);
      expect(list.length, id).toBeLessThanOrEqual(MAX_WALLS);
      for (const wall of list) {
        expect(Number.isFinite(wall.x1), id).toBe(true);
        expect(Number.isFinite(wall.y1), id).toBe(true);
        expect(Number.isFinite(wall.x2), id).toBe(true);
        expect(Number.isFinite(wall.y2), id).toBe(true);
        for (const x of [wall.x1, wall.x2]) {
          expect(x, id).toBeGreaterThanOrEqual(0);
          expect(x, id).toBeLessThanOrEqual(WALL_BOUNDS.width);
        }
        for (const y of [wall.y1, wall.y2]) {
          expect(y, id).toBeGreaterThanOrEqual(0);
          expect(y, id).toBeLessThanOrEqual(WALL_BOUNDS.height);
        }
        // A wall with no length is not a wall (D102).
        expect(Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1), id).toBeGreaterThan(0);
      }
    }

    // S122: the walls are a thing of the houses. The seventeen classics answer exactly as before.
    for (const level of CLASSIC) expect(level.startLab.walls, level.id).toBeUndefined();
  });

  it('passes the lab validator, walls included (D102, D107)', () => {
    for (const level of LEVELS) {
      expect(validateLab(level.startLab).ok, level.id).toBe(true);
    }
    // The walls the validator sees are the ones the level wrote, not a repaired copy.
    for (const id of HOUSES) {
      const start = house(id).startLab;
      const result = validateLab(start);
      if (!result.ok) throw new Error(`${id} does not validate: ${result.issue.path}`);
      expect(result.lab.walls, id).toEqual(start.walls);
    }
  });

  it('makes the walls matter in the flat: the kitchen phone falls from 5 GHz to 2,4 GHz', () => {
    const start = house('el-piso-de-estudiantes').startLab;
    const phone = named(start, 'Smartphone-1');

    // The signal of the kitchen crosses two walls: the one of the kitchen and the one of the hall.
    expect(wallsBetween(routerOf(start).position, phone.position, wallsOf(start))).toBe(2);
    // With the walls only the slow band arrives; without them the phone would be a 5 GHz client.
    expect(wifiLinkFor(start, phone)?.band).toBe('2.4');
    expect(wifiLinkFor(wallless(start), phone)?.band).toBe('5');
    // And it is covered all the same: the flat is solved with no repeater and no switch (S109).
    expect(isCovered(start, phone.position)).toBe(true);
  });

  it('makes the walls matter in the family house: the phone of the bedroom is covered without them', () => {
    const start = house('la-casa-familiar').startLab;
    const phone = named(start, 'Smartphone-1');

    // The phone is inside the 2,4 GHz radius and behind the wall of the living room, so the
    // distance would reach it and the wall does not (D103).
    expect(away(phone.position, routerOf(start).position)).toBeLessThanOrEqual(WIFI_RANGE['2.4']);
    expect(wallsBetween(routerOf(start).position, phone.position, wallsOf(start))).toBe(1);
    expect(isCovered(wallless(start), phone.position)).toBe(true);
    expect(isCovered(start, phone.position)).toBe(false);
  });

  it('makes the walls matter in the house with an office: the printer falls from 5 GHz to 2,4 GHz', () => {
    const start = house('la-casa-con-oficina').startLab;
    const printer = named(start, 'Printer-1');

    expect(wallsBetween(routerOf(start).position, printer.position, wallsOf(start))).toBe(1);
    expect(wifiLinkFor(start, printer)?.band).toBe('2.4');
    expect(wifiLinkFor(wallless(start), printer)?.band).toBe('5');
    expect(isCovered(start, printer.position)).toBe(true);
  });

  it('makes the walls matter in the grandparents house: the laptop of the bedroom is covered without them', () => {
    const start = house('la-casa-de-los-abuelos').startLab;
    const laptop = named(start, 'Laptop-1');
    const router = routerOf(start);

    // D111: the laptop of the far bedroom is inside the 2,4 GHz radius and behind the walls of the
    // long row, so the distance would reach it and the walls do not (D103). The lesson is the
    // walls alone, not the distance: without them the very same lab covers it.
    expect(away(laptop.position, router.position)).toBeLessThanOrEqual(WIFI_RANGE['2.4'] - 30);
    expect(wallsBetween(router.position, laptop.position, wallsOf(start))).toBeGreaterThanOrEqual(1);
    expect(isCovered(wallless(start), laptop.position)).toBe(true);
    expect(isCovered(start, laptop.position)).toBe(false);
  });
});

describe('the layout of the flat of students (S109)', () => {
  it('covers every client with the router alone, with no repeater and no switch', () => {
    const start = house('el-piso-de-estudiantes').startLab;

    for (const client of clientsOf(start)) {
      expect(isCovered(start, client.position), client.name).toBe(true);
      // Every one of them inside the 2,4 GHz radius, walls or no walls.
      expect(away(client.position, routerOf(start).position), client.name).toBeLessThanOrEqual(
        WIFI_RANGE['2.4'] - 30,
      );
    }
    // The living room, both bedrooms and the kitchen are reachable with no material at all.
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
    const router = routerOf(start);

    const laptop = named(start, 'Laptop-1');
    const phone = named(start, 'Smartphone-1');
    // The laptop is left out by the distance and the phone by the wall of the living room: the two
    // ways a house takes the WiFi away (D103, D107).
    expect(away(laptop.position, router.position)).toBeGreaterThan(WIFI_RANGE['2.4']);
    for (const device of [laptop, phone]) {
      expect(isCovered(start, device.position), device.name).toBe(false);
      // And near enough for one repeater to bridge the two.
      expect(away(device.position, router.position), device.name).toBeLessThan(
        WIFI_RANGE['2.4'] * 2 - 100,
      );
    }

    // The documented spot: one repeater joins the router and covers the whole back bedroom.
    const withRepeater = unwrap(addDevice(start, 'repeater', { x: 500, y: 410 }));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, laptop.position)).toBe(true);
    expect(isCovered(withRepeater, phone.position)).toBe(true);
  });

  it('keeps the living room and the study reachable from the router (S109)', () => {
    const start = house('la-casa-familiar').startLab;

    // The TV, the console and the printer are WiFi clients and inside the reach of the router;
    // the desktops have no radio at all and go by cable, wherever they stand.
    for (const name of ['Smart TV-1', 'Console-1', 'Printer-1']) {
      expect(isCovered(start, named(start, name).position), name).toBe(true);
      expect(away(named(start, name).position, routerOf(start).position), name).toBeLessThanOrEqual(
        WIFI_RANGE['2.4'] - 30,
      );
    }
    for (const name of ['PC-1', 'PC-2']) {
      expect(CAPABILITIES[named(start, name).kind].wifi, name).toBe(false);
    }

    // D93: the TV of the living room is a 5 GHz client of the router, walls included, and that is
    // the design goal the house asks for.
    expect(wifiLinkFor(start, named(start, 'Smart TV-1'))?.band).toBe('5');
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

  it('covers the living room, the office and the bedrooms with the router alone (S109)', () => {
    const start = house('la-casa-con-oficina').startLab;

    for (const name of ['Smart TV-1', 'Console-1', 'Printer-1', 'Laptop-1', 'Smartphone-1']) {
      expect(isCovered(start, named(start, name).position), name).toBe(true);
    }
  });

  it('leaves the garden phone out of the router and inside one repeater', () => {
    const start = house('la-casa-con-oficina').startLab;
    const router = routerOf(start);
    const garden = named(start, 'Smartphone-2');

    expect(away(garden.position, router.position)).toBeGreaterThan(WIFI_RANGE['2.4']);
    expect(away(garden.position, router.position)).toBeLessThan(WIFI_RANGE['2.4'] * 2 - 100);
    expect(isCovered(start, garden.position)).toBe(false);

    const withRepeater = unwrap(addDevice(start, 'repeater', { x: 700, y: 430 }));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, garden.position)).toBe(true);
  });
});

describe('the layout of the grandparents house (D109, D111)', () => {
  it('is a long house, with the router at one end and at least fourteen walls', () => {
    const level = house('la-casa-de-los-abuelos');
    const router = routerOf(level.startLab);
    const walls = wallsOf(level.startLab);

    // The fibre arrives at the living room, at the left end of the canvas, and the house reaches
    // the other end: the long row of rooms and the corridor that runs under it (D111).
    expect(router.position.x).toBeLessThan(200);
    expect(Math.min(...walls.flatMap((wall) => [wall.x1, wall.x2]))).toBe(24);
    expect(Math.max(...walls.flatMap((wall) => [wall.x1, wall.x2]))).toBe(1216);
    // D111 asks for a house with many walls: at least fourteen segments.
    expect(walls.length).toBeGreaterThanOrEqual(14);
  });

  it('puts the desktop of the living room on a cable and leaves the TV the choice', () => {
    const start = house('la-casa-de-los-abuelos').startLab;
    const router = routerOf(start);

    // The computer of the living room has no radio at all: near the router, a cable is its only
    // way out, and that is the «qué llevar por cable» half of the lesson (D111).
    const desktop = named(start, 'PC-1');
    expect(CAPABILITIES[desktop.kind].wifi).toBe(false);
    expect(away(desktop.position, router.position)).toBeLessThan(WIFI_RANGE['5']);

    // The smart TV is a WiFi client right there, so for it the cable is a choice of design and
    // not the only way out (D113).
    const tv = named(start, 'Smart TV-1');
    expect(CAPABILITIES[tv.kind].wifi).toBe(true);
    expect(isCovered(start, tv.position)).toBe(true);
  });

  it('leaves the far bedroom out of the router and inside one well-placed repeater', () => {
    const start = house('la-casa-de-los-abuelos').startLab;
    const router = routerOf(start);
    const laptop = named(start, 'Laptop-1');
    const phone = named(start, 'Smartphone-1');

    for (const device of [laptop, phone]) {
      expect(isCovered(start, device.position), device.name).toBe(false);
      // Near enough for one repeater to bridge the two.
      expect(away(device.position, router.position), device.name).toBeLessThan(
        WIFI_RANGE['2.4'] * 2 - 100,
      );
    }

    // The documented spot: the repeater halfway, in the kitchen. It joins the router through the
    // wall of the living room and covers both devices of the far bedroom through one wall each.
    const withRepeater = unwrap(addDevice(start, 'repeater', { x: 330, y: 230 }));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, laptop.position)).toBe(true);
    expect(isCovered(withRepeater, phone.position)).toBe(true);
  });

  it('is not solved by a repeater at the back of the house: it never joins the router (D111)', () => {
    const start = house('la-casa-de-los-abuelos').startLab;
    const router = routerOf(start);

    // The first spot a student tries: the repeater inside the far bedroom, next to the laptop.
    const inside = unwrap(addDevice(start, 'repeater', { x: 540, y: 280 }));
    const repeater = inside.devices[inside.devices.length - 1];

    // More than one reach away and behind two walls, so it has no uplink at all and the bedroom
    // stays without a network.
    expect(away(repeater.position, router.position)).toBeGreaterThan(WIFI_RANGE['2.4'] * 0.8);
    expect(repeaterUplink(inside, repeater)).toBeNull();
    expect(isCovered(inside, named(inside, 'Laptop-1').position)).toBe(false);
    expect(isCovered(inside, named(inside, 'Smartphone-1').position)).toBe(false);
  });

  it('is not solved by a repeater next to the router: it joins and still stops short (D111)', () => {
    const start = house('la-casa-de-los-abuelos').startLab;

    // The other spot a student tries: the corridor, right under the living room. It joins the
    // router through the wall of the corridor, and the bedroom is farther than its own reach.
    const next = unwrap(addDevice(start, 'repeater', { x: 100, y: 400 }));
    const repeater = next.devices[next.devices.length - 1];

    expect(repeaterUplink(next, repeater)).not.toBeNull();
    expect(isCovered(next, named(next, 'Laptop-1').position)).toBe(false);
    expect(isCovered(next, named(next, 'Smartphone-1').position)).toBe(false);
  });
});

/**
 * D112: the lesson of the big shared flat. A flat with a living room and three bedrooms, ten
 * devices and more cables in the living room than the router has sockets — so a switch — with the
 * bedrooms on the WiFi and no repeater at all.
 */
describe('the layout of the big shared flat (D112)', () => {
  it('hands over at least ten devices, the router among them, and fits the cap with the switch', () => {
    const level = house('el-piso-compartido');
    const placed = level.startLab.devices.filter((device) => device.kind !== 'internet');

    expect(placed.length).toBeGreaterThanOrEqual(10);
    expect(placed.filter((device) => device.kind === 'router')).toHaveLength(1);
    // D112: the switch the lesson needs is the only material the house allows, and the flat still
    // fits the cap of D29 with it.
    expect(level.materialLimit).toEqual({ switch: 1, repeater: 0 });
    expect(placed.length + 1).toBeLessThanOrEqual(MAX_DEVICES);
  });

  it('needs a switch: more wifi-less devices than LAN sockets in the router (D112)', () => {
    const start = house('el-piso-compartido').startLab;
    const lanPorts = CAPABILITIES.router.ports.filter((port) => port.startsWith('lan'));
    const cabled = clientsOf(start).filter((device) => !CAPABILITIES[device.kind].wifi);

    expect(lanPorts).toHaveLength(4);
    // Five computers with no radio in the living room: four sockets are not enough.
    expect(cabled.map((device) => device.kind)).toEqual(['desktop', 'desktop', 'desktop', 'desktop', 'desktop']);
    expect(cabled.length).toBeGreaterThan(lanPorts.length);

    // The switch of the lesson multiplies the sockets and the five desktops browse at once.
    const routerId = start.router?.deviceId ?? '';
    let lab = unwrap(
      connectCable(
        start,
        { deviceId: routerId, portId: 'wan' },
        { deviceId: INTERNET_ID, portId: 'wan' },
      ),
    );
    const switched = unwrap(addDevice(lab, 'switch', { x: 620, y: 340 }));
    const switchId = switched.devices[switched.devices.length - 1].id;
    lab = unwrap(
      connectCable(
        switched,
        { deviceId: switchId, portId: 'p1' },
        { deviceId: routerId, portId: 'lan1' },
      ),
    );
    for (const [index, desktop] of cabled.entries()) {
      lab = unwrap(
        connectCable(
          lab,
          { deviceId: desktop.id, portId: 'eth' },
          { deviceId: switchId, portId: `p${index + 2}` },
        ),
      );
    }
    const statuses = computeStatus(lab);
    for (const desktop of cabled) expect(statuses[desktop.id]?.hasInternet, desktop.name).toBe(true);
  });

  it('leaves the fifth desktop without a socket while there is no switch (D112)', () => {
    const level = house('el-piso-compartido');
    const start = level.startLab;
    const desktops = clientsOf(start).filter((device) => device.kind === 'desktop');
    const routerId = start.router?.deviceId ?? '';

    let lab = unwrap(
      connectCable(
        start,
        { deviceId: routerId, portId: 'wan' },
        { deviceId: INTERNET_ID, portId: 'wan' },
      ),
    );
    // The four LAN sockets of the router, one desktop each: that is all the router has.
    for (const [index, desktop] of desktops.slice(0, 4).entries()) {
      lab = unwrap(
        connectCable(
          lab,
          { deviceId: desktop.id, portId: 'eth' },
          { deviceId: routerId, portId: `lan${index + 1}` },
        ),
      );
    }
    expect(computeStatus(lab)[desktops[4].id]?.hasInternet).toBe(false);

    // The fifth cable has nowhere to go: the socket is taken, so nothing changes.
    const refused = connectCable(
      lab,
      { deviceId: desktops[4].id, portId: 'eth' },
      { deviceId: routerId, portId: 'lan1' },
    );
    expect(refused.ok).toBe(false);
    // And the level is still red: the fifth computer cannot browse, switch or no switch.
    expect(isLevelComplete(evaluateGoals(lab, level.goals))).toBe(false);
  });

  it('connects the bedrooms over the wifi of the router, with no repeater at all (D112)', () => {
    const level = house('el-piso-compartido');
    const start = level.startLab;

    // Every device of the flat is inside the reach of the router with the walls of its plan: the
    // lesson needs no repeater, which is why the house allows none.
    for (const client of clientsOf(start)) {
      expect(isCovered(start, client.position), client.name).toBe(true);
    }
    // The bedrooms are the WiFi part of the lesson: a console, two laptops and a phone.
    for (const name of ['Console-1', 'Laptop-1', 'Laptop-2', 'Smartphone-1']) {
      const device = named(start, name);
      expect(CAPABILITIES[device.kind].wifi, name).toBe(true);
    }
    expect(level.materialLimit?.repeater).toBe(0);
  });

  it('leaves one bedroom device on 2,4 GHz because of the wall it crosses (D103, D112)', () => {
    const start = house('el-piso-compartido').startLab;
    const consoleDevice = named(start, 'Console-1');
    const router = routerOf(start);

    // Inside the small circle by distance, and behind the wall of its bedroom: 5 GHz does not
    // arrive, 2,4 GHz does. Without the walls the same console would take the fast band.
    expect(away(consoleDevice.position, router.position)).toBeLessThanOrEqual(WIFI_RANGE['5']);
    expect(wallsBetween(router.position, consoleDevice.position, wallsOf(start))).toBe(1);
    expect(wifiLinkFor(start, consoleDevice)?.band).toBe('2.4');
    expect(wifiLinkFor(wallless(start), consoleDevice)?.band).toBe('5');
    expect(isCovered(start, consoleDevice.position)).toBe(true);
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
