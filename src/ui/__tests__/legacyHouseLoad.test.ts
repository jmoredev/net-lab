/**
 * D127 and S135 at the door the app opens: the stored lab.
 *
 * A house saved by the version before the sockets has the walls and no plan, and `loadLab` keeps
 * reading exactly what is written, as it always did. The startup load is the one that recognises
 * the house, gives it the rooms and the sockets of its level, removes the cables the rule of D120
 * refuses and writes the result back once — so the second load has nothing to do and no banner.
 *
 * The counting storage is the point of this file: what the student's browser is written is an
 * observable effect, and a lab that is not a house must not be written at all.
 */
import { describe, expect, it } from 'vitest';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab } from '../../domain/lab';
import { levelsIn, type Level, type LevelId } from '../../domain/levels';
import { deviceNames } from '../../i18n';
import type { Device, DeviceKind, PortRef } from '../../domain/types';
import { STORAGE_KEY, loadLab, loadStartupLab, serialize } from '../storage';

const LEVELS = levelsIn();

function levelOf(id: LevelId): Level {
  const level = LEVELS.find((candidate) => candidate.id === id);
  if (level === undefined) throw new Error(`${id} is not a level`);
  return level;
}

/** The start lab of a house as the version before the sockets wrote it into the browser. */
function beforeSockets(id: LevelId): Lab {
  const { rooms: _rooms, sockets: _sockets, ...rest } = levelOf(id).startLab;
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

function added(lab: Lab, kind: DeviceKind, position: { x: number; y: number }): Lab {
  const result = addDevice(lab, kind, position, deviceNames('es'));
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** House 19 with the three cables of L7: PC-1, the laptop of the back row and the fibre. */
function house19BeforeSockets(): Lab {
  const lab = beforeSockets('la-casa-familiar');
  const router = deviceOf(lab, 'router');
  const pc = deviceOf(lab, 'desktop');
  const laptop = deviceOf(lab, 'laptop');
  const withPc = cable(lab, { deviceId: pc.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' });
  const withLaptop = cable(withPc, { deviceId: laptop.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan2' });
  return cable(withLaptop, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
}

/** A lab of the free editor: a router, a desktop and their cable, and no plan of any kind. */
function freeLab(): Lab {
  const withRouter = added(createLab(), 'router', { x: 100, y: 100 });
  const lab = added(withRouter, 'desktop', { x: 400, y: 100 });
  return cable(
    lab,
    { deviceId: deviceOf(lab, 'desktop').id, portId: 'eth' },
    { deviceId: deviceOf(lab, 'router').id, portId: 'lan1' },
  );
}

/** A storage that holds one raw payload and remembers every write it receives. */
function countingStorage(raw: string | null) {
  const writes: string[] = [];
  let value = raw;

  const storage = {
    clear: () => {
      value = null;
    },
    getItem: (key: string) => (key === STORAGE_KEY ? value : null),
    key: () => null,
    get length() {
      return value === null ? 0 : 1;
    },
    removeItem: (key: string) => {
      if (key === STORAGE_KEY) value = null;
    },
    setItem: (key: string, next: string) => {
      if (key !== STORAGE_KEY) return;
      writes.push(next);
      value = next;
    },
  } as unknown as Storage;

  return { storage, writes, raw: () => value };
}

describe('the startup load of a house saved before the sockets (D127, S135)', () => {
  it('opens it with its plan, without the refused cable, and writes it back once', () => {
    const lab = house19BeforeSockets();
    const house = levelOf('la-casa-familiar').startLab;
    const laptop = deviceOf(lab, 'laptop');
    const refused = lab.links.find(
      (link) => link.a.deviceId === laptop.id || link.b.deviceId === laptop.id,
    );
    const kept = lab.links.filter((link) => link.id !== refused?.id);
    const fake = countingStorage(serialize(lab));

    const loaded = loadStartupLab(fake.storage);

    expect(loaded?.removedCables).toBe(1);
    expect(loaded?.lab.rooms).toEqual(house.rooms);
    expect(loaded?.lab.sockets).toEqual(house.sockets);
    expect(loaded?.lab.links).toEqual(kept);
    expect(loaded?.lab.router?.wanIp).toBe('203.0.113.2');

    // One write, with the upgraded lab: the upgrade happens once, not on every load.
    expect(fake.writes).toHaveLength(1);
    expect(fake.writes[0]).toBe(serialize(loaded?.lab as Lab));
    expect(fake.raw()).toBe(fake.writes[0]);

    // The second load finds a house with its plan: nothing to upgrade and nothing to write.
    const again = loadStartupLab(fake.storage);
    expect(again?.removedCables).toBe(0);
    expect(again?.lab).toEqual(loaded?.lab);
    expect(fake.writes).toHaveLength(1);
  });

  // R1-001 of review-a107043b2a120c45: a browser that refuses the write-back never costs the
  // student the lab that was read; it opens upgraded, and the stored text stays as it was.
  it('opens the upgraded house even when the browser refuses to write it back', () => {
    const lab = house19BeforeSockets();
    const raw = serialize(lab);
    const fake = countingStorage(raw);
    fake.storage.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError');
    };

    const loaded = loadStartupLab(fake.storage);

    expect(loaded).not.toBeNull();
    expect(loaded?.removedCables).toBe(1);
    expect(loaded?.lab.rooms).toEqual(levelOf('la-casa-familiar').startLab.rooms);
    expect(fake.raw()).toBe(raw);
  });

  it('upgrades a house whose cables are all allowed and says that it removed none', () => {
    const lab = beforeSockets('la-casa-con-oficina');
    const fake = countingStorage(serialize(lab));
    const house = levelOf('la-casa-con-oficina').startLab;

    const loaded = loadStartupLab(fake.storage);

    expect(loaded?.removedCables).toBe(0);
    expect(loaded?.lab.rooms).toEqual(house.rooms);
    expect(loaded?.lab.sockets).toEqual(house.sockets);
    // The plan still has to be written: the lab on screen is no longer the one in the browser.
    expect(fake.writes).toHaveLength(1);
  });

  it('reads a house saved before the sockets with the plain read, untouched and unwritten', () => {
    // `loadLab` is the read the tests and the rest of the app already had: it never upgrades and
    // never writes, which is what keeps every other caller exactly as it was.
    const fake = countingStorage(serialize(house19BeforeSockets()));

    const read = loadLab(fake.storage);

    expect(read?.rooms).toBeUndefined();
    expect(read?.links).toHaveLength(3);
    expect(fake.writes).toHaveLength(0);
  });
});

describe('a lab that is not a house saved before the sockets (D127)', () => {
  const cases: { name: string; lab: Lab }[] = [
    { name: 'the free editor', lab: freeLab() },
    { name: 'a classic challenge', lab: LEVELS.filter((level) => level.category !== 'project')[0].startLab },
    { name: 'a house that already has its plan', lab: levelOf('la-casa-familiar').startLab },
    {
      name: 'a house whose walls are not the ones of any house',
      lab: {
        ...beforeSockets('la-casa-familiar'),
        walls: (levelOf('la-casa-familiar').startLab.walls ?? []).slice(1),
      },
    },
  ];

  for (const { name, lab } of cases) {
    it(`leaves ${name} exactly as it is, with no write at all`, () => {
      const raw = serialize(lab);
      const fake = countingStorage(raw);

      const loaded = loadStartupLab(fake.storage);

      expect(loaded?.removedCables).toBe(0);
      expect(loaded?.lab).toEqual(loadLab(fake.storage));
      expect(fake.writes).toHaveLength(0);
      // Byte for byte the same text in the browser: nothing was rewritten.
      expect(fake.raw()).toBe(raw);
    });
  }

  it('answers nothing at all for a payload it cannot read, and writes nothing', () => {
    for (const raw of ['{ this is not json', '', serialize(freeLab()).replace('"version":1', '"version":2')]) {
      const fake = countingStorage(raw);
      expect(loadStartupLab(fake.storage)).toBeNull();
      expect(fake.writes).toHaveLength(0);
      expect(fake.raw()).toBe(raw);
    }

    const empty = countingStorage(null);
    expect(loadStartupLab(empty.storage)).toBeNull();
    expect(empty.writes).toHaveLength(0);
  });
});
