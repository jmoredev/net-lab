/**
 * Walls that weaken the WiFi (S120, D103, D104), away from the canvas.
 *
 * Two halves, both through the public functions of the domain: what "crossing a wall" means
 * (segment intersection in its interior, a door gap and a touched endpoint left alone), and what
 * each wall costs per band. The last block is the promise of D104: without walls every function
 * answers exactly what it answered before.
 */
import { describe, expect, it } from 'vitest';
import {
  WALL_LOSS,
  WIFI_RANGE,
  bandOf,
  bestWifiLink,
  isCovered,
  isCoveredBy,
  joinedRepeaters,
  reachAlong,
  repeaterUplink,
  wallsBetween,
  wifiEmitters,
  wifiLinkFor,
  type WifiEmitter,
} from '../coverage';
import { computeStatus } from '../diagnostics';
import { getDevice, type Lab } from '../lab';
import { evaluateGoals } from '../levels';
import type { Point, Wall } from '../types';
import { scene } from './helpers';

const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({ x1, y1, x2, y2 });

const routerAt = (x: number, y = 0): WifiEmitter => ({
  deviceId: 'router-1',
  kind: 'router',
  position: { x, y },
});

/**
 * The walls of the tests that need a corridor: two crossings within the reach of both bands and
 * one far behind, out of reach on purpose.
 */
const CORRIDOR: Wall[] = [wall(50, -50, 50, 50), wall(100, -50, 100, 50), wall(900, -50, 900, 50)];

describe('walls: what counts as crossing one (D103)', () => {
  it('counts a wall the signal cuts through its interior', () => {
    const emitter = routerAt(0);
    const walls = [wall(200, -100, 200, 100)];

    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, walls)).toBe(1);
    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, [])).toBe(0);
  });

  it('ignores a wall the signal only touches at one of its endpoints', () => {
    const emitter = routerAt(0);
    // The wall ends exactly on the segment: a T junction, not a crossing.
    const walls = [wall(200, 0, 200, 100)];

    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, walls)).toBe(0);
    expect(reachAlong(emitter, 0, '2.4', walls)).toBeCloseTo(WIFI_RANGE['2.4'], 9);
  });

  it('ignores a wall the signal only touches at an endpoint of its own', () => {
    const emitter = routerAt(0);
    // The signal ends on the wall: nothing is crossed before reaching the point.
    const walls = [wall(400, -100, 400, 100)];

    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, walls)).toBe(0);
  });

  it('lets the signal through a door gap', () => {
    const emitter = routerAt(0);
    const gap: Wall[] = [wall(200, -100, 200, -5), wall(200, 5, 200, 100)];

    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, gap)).toBe(0);
    expect(wallsBetween(emitter.position, { x: 400, y: 50 }, gap)).toBe(1);
  });

  it('ignores a wall parallel to the signal, even colinear with it', () => {
    const emitter = routerAt(0);

    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, [wall(100, 10, 300, 10)])).toBe(0);
    expect(wallsBetween(emitter.position, { x: 400, y: 0 }, [wall(100, 0, 300, 0)])).toBe(0);
  });

  it('counts the walls of a diagonal signal once each', () => {
    const emitter = routerAt(0);
    // Both walls lie across the 45° ray.
    const walls = [wall(50, 100, 150, 0), wall(150, 200, 250, 100)];

    expect(wallsBetween(emitter.position, { x: 200, y: 200 }, walls)).toBe(2);
  });
});

describe('walls: what each one costs (S120)', () => {
  it('keeps the agreed loss per band', () => {
    expect(WALL_LOSS).toEqual({ '2.4': 0.2, '5': 0.35 });
  });

  it('reaches 450 and 270 with no walls at all', () => {
    const emitter = routerAt(0);

    expect(reachAlong(emitter, 0, '2.4', [])).toBeCloseTo(450, 9);
    expect(reachAlong(emitter, 0, '5', [])).toBeCloseTo(270, 9);
  });

  it('loses 20 % per wall on 2,4 GHz and 35 % on 5 GHz', () => {
    const emitter = routerAt(0);

    expect(reachAlong(emitter, 0, '2.4', CORRIDOR)).toBeCloseTo(450 * 0.8 ** 2, 9);
    expect(reachAlong(emitter, 0, '5', CORRIDOR)).toBeCloseTo(270 * 0.65 ** 2, 9);
    // The numbers of the S120 preview.
    expect(reachAlong(emitter, 0, '2.4', CORRIDOR)).toBeCloseTo(288, 9);
    expect(reachAlong(emitter, 0, '5', CORRIDOR)).toBeCloseTo(114.075, 9);
  });

  it('stops counting walls once the reach has fallen behind them', () => {
    const emitter = routerAt(0);
    const twoWalls = CORRIDOR.slice(0, 2);

    // The third wall stands at 900: the reach is already 288 and 114 when the walk gets there.
    expect(reachAlong(emitter, 0, '2.4', CORRIDOR)).toBeCloseTo(reachAlong(emitter, 0, '2.4', twoWalls), 9);
    expect(reachAlong(emitter, 0, '5', CORRIDOR)).toBeCloseTo(reachAlong(emitter, 0, '5', twoWalls), 9);
  });

  it('counts every wall on 2,4 GHz but not the fifth on 5 GHz, whose reach dies first', () => {
    const emitter = routerAt(0);
    const fiveWalls: Wall[] = [10, 20, 30, 40, 50].map((x) => wall(x, -50, x, 50));

    expect(reachAlong(emitter, 0, '2.4', fiveWalls)).toBeCloseTo(450 * 0.8 ** 5, 9);
    // 270 × 0,65⁴ ≈ 48, and the fifth wall stands at 50, past it: it costs nothing.
    expect(reachAlong(emitter, 0, '5', fiveWalls)).toBeCloseTo(270 * 0.65 ** 4, 9);
  });

  it('follows the direction of the ray', () => {
    const emitter = routerAt(0);

    // The walls stand on the right, along +x, and nothing stands behind.
    expect(reachAlong(emitter, Math.PI, '2.4', CORRIDOR)).toBeCloseTo(450, 9);
    expect(reachAlong(emitter, Math.PI / 2, '2.4', CORRIDOR)).toBeCloseTo(450, 9);
    expect(reachAlong(emitter, 0, '2.4', CORRIDOR)).toBeCloseTo(288, 9);
  });
});

describe('walls: the point check and the ray agree (D103, D104)', () => {
  const emitter = routerAt(140, 300);
  // Two walls within the reach of both bands, the second one already out of the 5 GHz one, and a
  // third that the signal never gets to cross.
  const walls: Wall[] = [wall(200, 240, 200, 420), wall(340, 280, 340, 500), wall(500, 200, 500, 260)];

  it('covers a point up to the reach of the ray and no further', () => {
    for (const angle of [0, Math.PI / 6, Math.PI / 2, -Math.PI / 3, Math.PI]) {
      const reach = reachAlong(emitter, angle, '2.4', walls);
      const along = (factor: number): Point => ({
        x: emitter.position.x + Math.cos(angle) * reach * factor,
        y: emitter.position.y + Math.sin(angle) * reach * factor,
      });

      expect(isCoveredBy([emitter], along(0.98), walls)).toBe(true);
      expect(isCoveredBy([emitter], along(1.02), walls)).toBe(false);
    }
  });

  it('gives 2,4 GHz up to its own reach and 5 GHz up to the shorter one', () => {
    const reach5 = reachAlong(emitter, 0, '5', walls);
    const reach24 = reachAlong(emitter, 0, '2.4', walls);
    const at = (distance: number): Point => ({ x: emitter.position.x + distance, y: emitter.position.y });

    // 5 GHz first, as D65 always said, but each band arrives only as far as its walls allow: the
    // second wall stands 200 units away, past the 175,5 the first one leaves, so it costs nothing.
    expect(reach5).toBeCloseTo(175.5, 9);
    expect(reach24).toBeCloseTo(288, 9);
    expect(bandOf(emitter, at(reach5), walls)).toBe('5');
    expect(bandOf(emitter, at(reach5 + 0.5), walls)).toBe('2.4');
    expect(bandOf(emitter, at(reach24), walls)).toBe('2.4');
    expect(bandOf(emitter, at(reach24 + 1), walls)).toBeNull();
  });
});

describe('walls: a device behind them (S120)', () => {
  /** A router on the left with a phone at `x`, and walls on the way. */
  function pair(phoneX: number, walls?: Wall[]): { lab: Lab; phone: string } {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);
    const phone = s.add('phone');
    s.place(phone, phoneX, 100);
    s.lab = walls === undefined ? s.lab : { ...s.lab, walls };
    return { lab: s.lab, phone };
  }

  const ONE: Wall[] = [wall(200, 40, 200, 160)];
  const TWO: Wall[] = [wall(180, 40, 180, 160), wall(220, 40, 220, 160)];

  it('drops the band from 5 GHz to 2,4 GHz when a wall stands between', () => {
    // 200 units away: inside 5 GHz with nothing in between, behind it with one wall.
    expect(bandOf(routerAt(100, 100), { x: 300, y: 100 })).toBe('5');
    expect(bandOf(routerAt(100, 100), { x: 300, y: 100 }, ONE)).toBe('2.4');
  });

  it('serves a client on 2,4 GHz through the wall that blocks its 5 GHz', () => {
    // 200 units from the router: 5 GHz at home, behind the wall only 2,4 GHz arrives.
    const open = pair(300);
    expect(wifiLinkFor(open.lab, getDevice(open.lab, open.phone)!)).toEqual({
      emitterId: open.lab.devices[1].id,
      band: '5',
    });

    const walled = pair(300, ONE);
    expect(wifiLinkFor(walled.lab, getDevice(walled.lab, walled.phone)!)).toEqual({
      emitterId: walled.lab.devices[1].id,
      band: '2.4',
    });
    // 300 units: 450 × 0,8 = 360 still arrives, 270 × 0,65 = 175,5 does not.
    expect(bandOf(routerAt(100, 100), { x: 400, y: 100 }, ONE)).toBe('2.4');
  });

  it('leaves a device behind two walls outside the coverage, as S120 says', () => {
    // 350 units from the router: 450 without walls, 450 × 0,8² = 288 with two of them.
    const open = pair(450);
    expect(isCovered(open.lab, { x: 450, y: 100 })).toBe(true);

    const walled = pair(450, TWO);
    expect(isCovered(walled.lab, { x: 450, y: 100 })).toBe(false);
    expect(computeStatus(walled.lab)[walled.phone].reason?.code).toBe('out-of-coverage');
    expect(wifiLinkFor(walled.lab, getDevice(walled.lab, walled.phone)!)).toBeNull();
  });

  it('lets the goals and the diagnosis follow the same answer (D104)', () => {
    // A solved lab — router on the Internet, the phone joined — then the same walls, no edit.
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);
    const phone = s.add('phone');
    s.place(phone, 300, 100);
    s.wifi(phone);
    s.plugWan();
    const open: Lab = s.lab;
    const walled: Lab = { ...open, walls: ONE };

    const five = [{ kind: 'band-is', deviceId: phone, band: '5' } as const];
    const slow = [{ kind: 'band-is', deviceId: phone, band: '2.4' } as const];
    const viaRouter = [{ kind: 'wifi-via', deviceId: phone, emitterId: router } as const];

    expect(computeStatus(open)[phone].hasInternet).toBe(true);
    expect(computeStatus(walled)[phone].hasInternet).toBe(true);
    expect(computeStatus(walled)[phone].reason).toBeNull();

    expect(evaluateGoals(open, five).map((state) => state.met)).toEqual([true]);
    expect(evaluateGoals(walled, five).map((state) => state.met)).toEqual([false]);
    expect(evaluateGoals(walled, slow).map((state) => state.met)).toEqual([true]);
    expect(evaluateGoals(walled, viaRouter).map((state) => state.met)).toEqual([true]);
  });
});

describe('walls: the uplink of a repeater obeys the same rule (D103, D104)', () => {
  function withRepeater(repeaterX: number, walls?: Wall[]) {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 300);
    const repeater = s.add('repeater');
    s.place(repeater, repeaterX, 300);
    s.lab = walls === undefined ? s.lab : { ...s.lab, walls };
    return { lab: s.lab, router, repeater };
  }

  const ONE: Wall[] = [wall(200, 240, 200, 360)];
  const TWO: Wall[] = [wall(200, 240, 200, 360), wall(250, 240, 250, 360)];

  it('joins the repeater on 2,4 GHz through one wall where it was on 5 GHz before', () => {
    // 200 units from the router: 5 GHz at home, behind the wall only 2,4 GHz arrives.
    const open = withRepeater(300);
    expect(repeaterUplink(open.lab, getDevice(open.lab, open.repeater)!)).toEqual({
      emitterId: open.router,
      band: '5',
    });

    const walled = withRepeater(300, ONE);
    expect(repeaterUplink(walled.lab, getDevice(walled.lab, walled.repeater)!)).toEqual({
      emitterId: walled.router,
      band: '2.4',
    });
  });

  it('leaves the repeater unjoined behind two walls, and it emits nothing', () => {
    // 320 units: 450 × 0,8² = 288 no longer arrives.
    const walled = withRepeater(420, TWO);

    expect(repeaterUplink(walled.lab, getDevice(walled.lab, walled.repeater)!)).toBeNull();
    expect(joinedRepeaters(walled.lab)).toEqual([]);
    expect(wifiEmitters(walled.lab)).toEqual([
      { deviceId: walled.router, kind: 'router', position: { x: 100, y: 300 } },
    ]);
    expect(computeStatus(walled.lab)[walled.repeater].reason?.code).toBe('out-of-coverage');
  });

  it('keeps a repeater joined through one wall and serves clients from it', () => {
    const walled = withRepeater(420, ONE);
    expect(joinedRepeaters(walled.lab)).toHaveLength(1);

    const s = scene();
    const router = s.router();
    s.place(router, 100, 300);
    const repeater = s.add('repeater');
    s.place(repeater, 420, 300);
    const laptop = s.add('laptop');
    s.place(laptop, 620, 300);
    const oneWall: Wall[] = [wall(500, 240, 500, 360)];
    s.lab = { ...s.lab, walls: oneWall };

    // The laptop is 200 units from the repeater, behind the same wall: 2,4 GHz, not 5.
    expect(wifiLinkFor(s.lab, getDevice(s.lab, laptop)!)).toEqual({
      emitterId: repeater,
      band: '2.4',
    });
    expect(bestWifiLink(wifiEmitters(s.lab), { x: 620, y: 300 }, oneWall)).toEqual({
      emitterId: repeater,
      band: '2.4',
    });
  });
});

describe('walls: without walls nothing changes (D104)', () => {
  /** A lab with a router, a joined repeater and one client per kind that carries a radio. */
  function richLab(): Lab {
    const s = scene();
    const router = s.router();
    s.place(router, 200, 200);
    s.routerWifi(true);
    const repeater = s.add('repeater');
    s.place(repeater, 500, 200);
    for (const kind of ['laptop', 'phone', 'tv', 'console', 'printer'] as const) {
      const id = s.add(kind);
      s.place(id, 320, 320);
      s.wifi(id);
    }
    const desktop = s.add('desktop');
    s.place(desktop, 300, 500);
    s.cable(desktop, 'eth', router, 'lan1');
    s.plugWan();
    return s.lab;
  }

  const SAMPLES: Point[] = [
    { x: 0, y: 0 },
    { x: 200, y: 200 },
    { x: 200 + WIFI_RANGE['5'], y: 200 },
    { x: 200 + WIFI_RANGE['5'] + 1, y: 200 },
    { x: 200 + WIFI_RANGE['2.4'], y: 200 },
    { x: 200 + WIFI_RANGE['2.4'] + 1, y: 200 },
    { x: 500 + WIFI_RANGE['5'], y: 200 },
    { x: 1239, y: 799 },
  ];

  it('answers the same with walls absent and with an empty list', () => {
    const absent = richLab();
    const empty: Lab = { ...absent, walls: [] };
    const emitter = routerAt(200, 200);

    for (const point of SAMPLES) {
      expect(bandOf(emitter, point, empty.walls)).toBe(bandOf(emitter, point));
      expect(bestWifiLink(wifiEmitters(empty), point, empty.walls)).toEqual(
        bestWifiLink(wifiEmitters(absent), point),
      );
      expect(isCoveredBy(wifiEmitters(empty), point, empty.walls)).toBe(
        isCoveredBy(wifiEmitters(absent), point),
      );
      expect(isCovered(empty, point)).toBe(isCovered(absent, point));
      expect(wallsBetween({ x: 200, y: 200 }, point, empty.walls ?? [])).toBe(0);
      expect(reachAlong(emitter, Math.atan2(point.y - 200, point.x - 200), '2.4', empty.walls)).toBeCloseTo(
        WIFI_RANGE['2.4'],
        9,
      );
    }

    expect(computeStatus(empty)).toEqual(computeStatus(absent));
    expect(joinedRepeaters(empty)).toEqual(joinedRepeaters(absent));
    for (const device of absent.devices) {
      expect(wifiLinkFor(empty, device)).toEqual(wifiLinkFor(absent, device));
      expect(repeaterUplink(empty, device)).toEqual(repeaterUplink(absent, device));
    }
  });

  it('keeps the two radii of L9 exactly where they were', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);

    expect(isCovered(s.lab, { x: 100 + WIFI_RANGE['2.4'], y: 100 })).toBe(true);
    expect(isCovered(s.lab, { x: 100 + WIFI_RANGE['2.4'] + 1, y: 100 })).toBe(false);
    expect(bandOf(routerAt(100, 100), { x: 100 + WIFI_RANGE['5'], y: 100 })).toBe('5');
    expect(bandOf(routerAt(100, 100), { x: 100 + WIFI_RANGE['5'] + 1, y: 100 })).toBe('2.4');
  });
});
