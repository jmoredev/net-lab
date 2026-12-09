import { describe, expect, it } from 'vitest';
import { createExampleLab } from '../../domain/example';
import { encodeCase } from '../../domain/case';
import { addDevice, connectCable, createLab, setAddressing, type Lab } from '../../domain/lab';
import { MAX_DEVICES, type Result } from '../../domain/types';
import { STORAGE_KEY, clearLab, loadLab, parseLab, saveLab, serialize } from '../storage';

const unwrap = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
};

/** Small in-memory stand-in for the browser `Storage` of `localStorage`. */
class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();

  get length(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }

  getItem(key: string): string | null {
    return this.entries.has(key) ? (this.entries.get(key) as string) : null;
  }

  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.entries.delete(key);
  }

  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }
}

/** A storage that refuses to write, like a browser with storage disabled. */
class BrokenStorage extends MemoryStorage {
  override setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

/** Router cabled to a laptop that carries a manual address: every field worth keeping. */
function sampleLab(): Lab {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 420, y: 520 }));
  const routerId = lab.devices[1].id;
  const laptopId = lab.devices[2].id;
  lab = unwrap(connectCable(lab, { deviceId: laptopId, portId: 'eth' }, { deviceId: routerId, portId: 'lan1' }));
  lab = unwrap(setAddressing(lab, laptopId, { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }));
  return lab;
}

/** Parses whatever the stored JSON says, whatever shape it has. */
const parseJson = (value: unknown): Lab | null => parseLab(JSON.stringify(value));

describe('storage: round trip (S31)', () => {
  it('keeps names, positions and addressing', () => {
    const lab = sampleLab();
    const restored = parseLab(serialize(lab));

    expect(restored).toEqual(lab);
    expect(restored?.devices[2]).toMatchObject({
      name: 'Laptop-1',
      position: { x: 420, y: 520 },
      addressing: 'manual',
      manualIp: '192.168.1.50',
    });
  });

  it('stores under the versioned key and reads it back', () => {
    const storage = new MemoryStorage();
    const lab = sampleLab();

    saveLab(lab, storage);
    expect(storage.getItem(STORAGE_KEY)).toBe(serialize(lab));
    expect(loadLab(storage)).toEqual(lab);
  });

  it('keeps a WiFi repeater, which has no port and no address of its own (S94, D70)', () => {
    let lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
    lab = unwrap(addDevice(lab, 'repeater', { x: 420, y: 160 }));

    const restored = parseLab(serialize(lab));

    expect(restored).toEqual(lab);
    expect(restored?.devices[2]).toMatchObject({
      kind: 'repeater',
      name: 'Repeater-1',
      wifiEnabled: true,
      addressing: 'manual',
    });
  });
});

describe('storage: discarded data (S31)', () => {
  it('discards a payload with a different version', () => {
    const lab = sampleLab();
    expect(parseJson({ version: 2, lab })).toBeNull();
    expect(parseJson({ lab })).toBeNull();
  });

  it('discards broken JSON and missing values', () => {
    expect(parseLab('{ this is not json')).toBeNull();
    expect(parseLab('')).toBeNull();
    expect(parseLab(null)).toBeNull();
    expect(parseLab(undefined)).toBeNull();
  });

  it('discards a lab whose devices field is not an array', () => {
    expect(parseJson({ version: 1, lab: { devices: 'nope', links: [], router: null, seq: 1 } })).toBeNull();
    expect(parseJson({ version: 1 })).toBeNull();
  });

  it('discards a device with an unknown kind', () => {
    const lab = sampleLab();
    // D86: `printer` is a real kind now, so this test names one the app has never known.
    const devices = [{ ...lab.devices[0], kind: 'toaster' }, ...lab.devices.slice(1)];
    expect(parseJson({ version: 1, lab: { ...lab, devices } })).toBeNull();
  });

  it('discards a device missing a required field', () => {
    const lab = sampleLab();
    for (const field of ['id', 'name', 'position', 'addressing'] as const) {
      const devices = lab.devices.map((device, index) => {
        if (index !== 1) return device;
        const copy: Record<string, unknown> = { ...device };
        delete copy[field];
        return copy;
      });
      expect(parseJson({ version: 1, lab: { ...lab, devices } })).toBeNull();
    }
  });

  it('discards a link to a device that is not there', () => {
    const lab = sampleLab();
    const link = lab.links[0];
    const links = [{ ...link, a: { ...link.a, deviceId: 'd999' } }];
    expect(parseJson({ version: 1, lab: { ...lab, links } })).toBeNull();
  });

  it('discards a link to a port the device does not have', () => {
    const lab = sampleLab();
    const link = lab.links[0];
    const links = [{ ...link, a: { ...link.a, portId: 'p7' } }];
    expect(parseJson({ version: 1, lab: { ...lab, links } })).toBeNull();
  });

  it('discards a router block that does not match the router device', () => {
    const lab = sampleLab();
    expect(lab.router).not.toBeNull();
    expect(parseJson({ version: 1, lab: { ...lab, router: { ...lab.router, deviceId: 'd999' } } })).toBeNull();
    expect(parseJson({ version: 1, lab: { ...lab, router: null } })).toBeNull();
  });
});

describe('storage: the shared validator rejects what the old one let through (D30)', () => {
  it('discards a lab with the same port wired twice', () => {
    const lab = sampleLab();
    const links = [...lab.links, { ...lab.links[0], id: 'l90' }];
    expect(parseJson({ version: 1, lab: { ...lab, links } })).toBeNull();
  });

  it('discards a lab with an address that is not an IPv4', () => {
    const lab = sampleLab();
    const devices = lab.devices.map((device, index) =>
      index === 2 ? { ...device, manualIp: '192.168.1' } : device,
    );
    expect(parseJson({ version: 1, lab: { ...lab, devices } })).toBeNull();
  });

  it('discards a lab with two routers', () => {
    const lab = sampleLab();
    const devices = [...lab.devices, { ...lab.devices[1], id: 'd90', name: 'Router 2' }];
    expect(parseJson({ version: 1, lab: { ...lab, devices } })).toBeNull();
  });

  it('round-trips the lab of the shipped example', () => {
    const lab = createExampleLab();
    expect(parseLab(serialize(lab))).toEqual(lab);
  });
});

describe('storage: a browser with storage disabled never breaks the lab', () => {
  it('does not propagate an exception from setItem', () => {
    expect(() => saveLab(sampleLab(), new BrokenStorage())).not.toThrow();
  });

  it('loads null and clears quietly when the storage throws', () => {
    const storage = new MemoryStorage();
    saveLab(sampleLab(), storage);
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
      clear: () => undefined,
      key: () => null,
      length: 0,
    } as Storage;

    expect(loadLab(throwing)).toBeNull();
    expect(() => clearLab(throwing)).not.toThrow();
    expect(storage.length).toBe(1);
  });

  it('clears the stored lab', () => {
    const storage = new MemoryStorage();
    saveLab(sampleLab(), storage);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    clearLab(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadLab(storage)).toBeNull();
  });
});

/**
 * The cap of S47 is a rule of the payload and of the palette (D29), not of what a stored lab
 * may hold: `validateLab` leaves it to the codec on purpose, so a lab saved by a build without
 * the cap keeps loading. The other side of that decision is deliberate too, and this test
 * pins it: while the lab is over the cap the export refuses, and it becomes shareable again
 * as soon as it fits. Enforcing the cap while loading would throw away the student's work.
 */
describe('a stored lab from before the cap (S47, D29, S49)', () => {
  /** 20 user devices are the cap; the 21st is what an older build could have saved. */
  const overCap = (): string => {
    let lab = unwrap(addDevice(createLab(), 'router', { x: 0, y: 0 }));
    for (let index = 1; index < MAX_DEVICES; index += 1) {
      lab = unwrap(addDevice(lab, 'laptop', { x: index, y: index }));
    }
    const legacy = { ...lab.devices[2], id: 'legacy', name: 'Laptop-vieja', mac: '02:00:00:00:00:99' };
    return JSON.stringify({ version: 1, lab: { ...lab, devices: [...lab.devices, legacy] } });
  };

  it('loads it, refuses to encode it, and encodes it once the extra device is gone', () => {
    const restored = parseLab(overCap());
    expect(restored).not.toBeNull();
    const lab = restored as Lab;
    expect(lab.devices.some((device) => device.id === 'legacy')).toBe(true);

    const refused = encodeCase({ meta: null, lab });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.failure.code).toBe('demasiados-dispositivos');
      expect(refused.failure.params).toEqual({ n: MAX_DEVICES + 1, max: MAX_DEVICES });
    }

    const fitted = { ...lab, devices: lab.devices.filter((device) => device.id !== 'legacy') };
    expect(encodeCase({ meta: null, lab: fitted }).ok).toBe(true);
  });
});
