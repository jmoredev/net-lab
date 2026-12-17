/**
 * D127 and S135: the house a lab saved before the sockets belongs to.
 *
 * A browser that still holds the lab of a house as the version before this change wrote it — the
 * walls and nothing else — must open it with the rooms and the sockets of its house, and without
 * the cables the rule of D120 refuses, which is the fibre included (S132). Everything else is
 * kept, the rest of the cables above all, and a lab that is not a house or that already has a plan
 * is left exactly as it is.
 *
 * The function is pure and the test checks it as a function: through its answer, never through its
 * guts. The round trip through the storage and the banner of the canvas are pinned by
 * `src/ui/__tests__/legacyHouseSockets.test.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { INTERNET_ID, addDevice, connectCable, createLab, moveDevice, type Lab } from '../lab';
import { validateLab } from '../labSchema';
import { levelsIn, type Level, type LevelId } from '../levels';
import { upgradeHousePlan } from '../planUpgrade';
import { deviceNames } from '../../i18n';
import type { Device, DeviceKind, PortRef } from '../types';

const LEVELS = levelsIn();

function levelOf(id: LevelId): Level {
  const level = LEVELS.find((candidate) => candidate.id === id);
  if (level === undefined) throw new Error(`${id} is not a level`);
  return level;
}

/** The start lab of a house as the version before the sockets stored it: the walls and no plan. */
function beforeSockets(id: LevelId): Lab {
  const { rooms: _rooms, sockets: _sockets, plan: _plan, ...rest } = levelOf(id).startLab;
  return rest;
}

function deviceOf(lab: Lab, kind: DeviceKind, index = 0): Device {
  const found = lab.devices.filter((device) => device.kind === kind)[index];
  if (found === undefined) throw new Error(`the lab has no ${kind} in position ${index}`);
  return found;
}

function cable(lab: Lab, a: PortRef, b: PortRef): Lab {
  const result = connectCable(lab, a, b);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function eth(device: Device): PortRef {
  return { deviceId: device.id, portId: 'eth' };
}

/** House 19 of the report (L7): PC-1 to the router, the laptop of the back row and the fibre. */
function house19BeforeSockets(): Lab {
  const lab = beforeSockets('la-casa-familiar');
  const router = deviceOf(lab, 'router');
  const pc = deviceOf(lab, 'desktop');
  const laptop = deviceOf(lab, 'laptop');
  const withPc = cable(lab, eth(pc), { deviceId: router.id, portId: 'lan1' });
  const withLaptop = cable(withPc, eth(laptop), { deviceId: router.id, portId: 'lan2' });
  return cable(withLaptop, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
}

/** The same cables told as the pairs of devices they join, which is what a reader can check. */
function pairs(lab: Lab): string[][] {
  return lab.links.map((link) => [link.a.deviceId, link.b.deviceId].sort());
}

describe('a house saved before the sockets receives its plan (D127, S135)', () => {
  it('gives the house 19 lab its rooms and sockets and removes only the impossible cable', () => {
    const before = house19BeforeSockets();
    const house = levelOf('la-casa-familiar').startLab;
    const router = deviceOf(before, 'router');
    const pc = deviceOf(before, 'desktop');
    const laptop = deviceOf(before, 'laptop');
    // The three cables the old version stored, with no plan around them: nothing was refused.
    expect(pairs(before)).toEqual(
      expect.arrayContaining([
        [pc.id, router.id].sort(),
        [laptop.id, router.id].sort(),
        [INTERNET_ID, router.id].sort(),
      ]),
    );
    expect(before.links).toHaveLength(3);

    const upgraded = upgradeHousePlan(before);

    expect(upgraded).not.toBeNull();
    const { lab, removedCables } = upgraded as { lab: Lab; removedCables: number };

    // The plan of its own house, and the fields after the walls, as the builders write them.
    expect(lab.rooms).toEqual(house.rooms);
    expect(lab.sockets).toEqual(house.sockets);
    expect(lab.plan).toBe('la-casa-familiar');
    expect(Object.keys(lab)).toEqual([
      'devices',
      'links',
      'router',
      'seq',
      'walls',
      'rooms',
      'sockets',
      'plan',
    ]);

    // S135: only the cable the rule refuses goes, the laptop of the room without a socket.
    expect(removedCables).toBe(1);
    expect(pairs(lab)).toEqual(
      expect.arrayContaining([
        [pc.id, router.id].sort(),
        [INTERNET_ID, router.id].sort(),
      ]),
    );
    expect(lab.links).toHaveLength(2);
    expect(lab.links.some((link) => link.a.deviceId === laptop.id || link.b.deviceId === laptop.id)).toBe(false);

    // Everything else is kept: devices, positions, addresses, names, the router and the fibre.
    expect(lab.devices).toEqual(before.devices);
    expect(lab.router).toEqual(before.router);
    expect(lab.router?.wanIp).toBe('203.0.113.2');
    expect(lab.seq).toBe(before.seq);
    expect(lab.walls).toEqual(before.walls);

    // The result is a lab the app can open: the shared validator accepts it as it is written.
    expect(validateLab(JSON.parse(JSON.stringify(lab))).ok).toBe(true);

    // Pure: the lab of the old version is untouched.
    expect(before.links).toHaveLength(3);
    expect(before.rooms).toBeUndefined();
    expect(before.sockets).toBeUndefined();
  });

  it('is deterministic and idempotent', () => {
    const before = house19BeforeSockets();

    const first = upgradeHousePlan(before);
    const again = upgradeHousePlan(before);
    expect(again).toEqual(first);

    // Upgrading the upgraded lab is nothing to do, which is why a second load writes nothing.
    expect(upgradeHousePlan((first as { lab: Lab }).lab)).toBeNull();
  });

  it('recognises the house whatever order the walls were written in', () => {
    const house = levelOf('la-casa-familiar').startLab;
    const shuffled = [...(house.walls ?? [])].reverse().map((wall) => ({
      x1: wall.x2,
      y1: wall.y2,
      x2: wall.x1,
      y2: wall.y1,
    }));
    const before = { ...beforeSockets('la-casa-familiar'), walls: shuffled };

    const upgraded = upgradeHousePlan(before);

    expect(upgraded?.lab.rooms).toEqual(house.rooms);
    expect(upgraded?.lab.sockets).toEqual(house.sockets);
    expect(upgraded?.lab.walls).toEqual(shuffled);
  });

  it('removes two cables and says so with the count, keeping the fibre of a house with a socket', () => {
    // House 18: the two laptops live in bedrooms with no socket (S131), so both cables are refused.
    const lab = beforeSockets('el-piso-de-estudiantes');
    const router = deviceOf(lab, 'router');
    const [front, back] = lab.devices.filter((device) => device.kind === 'laptop');
    const wired = cable(
      cable(lab, eth(front), { deviceId: router.id, portId: 'lan1' }),
      eth(back),
      { deviceId: router.id, portId: 'lan2' },
    );
    const withFibre = cable(wired, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });

    const upgraded = upgradeHousePlan(withFibre);

    expect(upgraded?.removedCables).toBe(2);
    // The fibre stays: the router of house 18 stands in the hall, which has a socket (S132).
    expect(pairs(upgraded?.lab as Lab)).toEqual([[INTERNET_ID, router.id].sort()]);
    expect(upgraded?.lab.router?.wanIp).toBe('203.0.113.2');
    expect(validateLab(JSON.parse(JSON.stringify(upgraded?.lab))).ok).toBe(true);
  });

  it('leaves the router consistent with a removed fibre, as the disconnect of the app does', () => {
    // A stored lab may hold the router anywhere: the old format never asked where it stood.
    const lab = beforeSockets('la-casa-familiar');
    const moved = moveDevice(lab, deviceOf(lab, 'router').id, { x: 100, y: 600 });
    const router = deviceOf(moved, 'router');
    const pc = deviceOf(moved, 'desktop');
    const laptop = deviceOf(moved, 'laptop');
    const wired = cable(moved, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
    const withPc = cable(wired, eth(pc), { deviceId: router.id, portId: 'lan1' });
    const withLaptop = cable(withPc, eth(laptop), { deviceId: router.id, portId: 'lan2' });
    expect(withLaptop.router?.wanIp).toBe('203.0.113.2');

    const upgraded = upgradeHousePlan(withLaptop);

    // The router stands in the bedroom, which has no socket: the fibre and the PC cable go.
    expect(upgraded?.removedCables).toBe(2);
    expect(pairs(upgraded?.lab as Lab)).toEqual([[laptop.id, router.id].sort()]);
    // The fibre is gone, so the WAN address is gone with it (D127).
    expect(upgraded?.lab.router?.wanIp).toBeNull();
  });
});

describe('a lab that is not a house saved before the sockets is left alone (D127)', () => {
  it('answers nothing for the free editor, which has no walls', () => {
    expect(upgradeHousePlan(createLab())).toBeNull();

    // A free lab with a router, a desktop and its cables: no walls, so no house either.
    const names = deviceNames('es');
    const withRouter = addDevice(createLab(), 'router', { x: 100, y: 100 }, names);
    if (!withRouter.ok) throw new Error(withRouter.error);
    const withDesktop = addDevice(withRouter.value, 'desktop', { x: 400, y: 100 }, names);
    if (!withDesktop.ok) throw new Error(withDesktop.error);
    const [router, desktop] = withDesktop.value.devices.filter((device) => device.kind !== 'internet');
    const free = cable(withDesktop.value, eth(desktop), { deviceId: router.id, portId: 'lan1' });

    expect(free.walls).toBeUndefined();
    expect(free.links).toHaveLength(1);
    expect(upgradeHousePlan(free)).toBeNull();
  });

  it('answers nothing for a classic challenge', () => {
    const classic = LEVELS.find((level) => level.category !== 'project');
    if (classic === undefined) throw new Error('there is no classic level');
    expect(classic.startLab.rooms).toBeUndefined();

    expect(upgradeHousePlan(classic.startLab)).toBeNull();
  });

  it('answers nothing for a house that already has its rooms and sockets', () => {
    for (const level of LEVELS.filter((candidate) => candidate.category === 'project')) {
      expect(level.startLab.rooms, level.id).toBeDefined();
      expect(upgradeHousePlan(level.startLab), level.id).toBeNull();
    }
  });

  it('answers nothing for a lab with rooms but no sockets', () => {
    const house = levelOf('la-casa-familiar').startLab;
    const onlyRooms: Lab = { ...beforeSockets('la-casa-familiar'), rooms: house.rooms };

    expect(upgradeHousePlan(onlyRooms)).toBeNull();
  });

  it('answers nothing when the walls are not the ones of any house', () => {
    const house = levelOf('la-casa-familiar').startLab;
    const walls = house.walls ?? [];
    const moved = walls.map((wall, index) =>
      index === 0 ? { ...wall, x2: wall.x2 + 4 } : wall,
    );
    const different: Lab = { ...beforeSockets('la-casa-familiar'), walls: moved };
    const missing: Lab = { ...beforeSockets('la-casa-familiar'), walls: walls.slice(1) };

    expect(upgradeHousePlan(different)).toBeNull();
    expect(upgradeHousePlan(missing)).toBeNull();
  });
});
