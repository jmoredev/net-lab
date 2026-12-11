/**
 * Walls travel with the lab (D101, D102): the validator accepts them, the mutators keep them and
 * the case codec writes and reads them without losing a lab that was saved before they existed.
 */
import { describe, expect, it } from 'vitest';
import { decodeCase, encodeCase, type CaseData, type CaseInput } from '../case';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  deleteDevice,
  disconnectCable,
  moveDevice,
  renameDevice,
  setAddressing,
  setDhcpRange,
  setEthernetEnabled,
  setRouterLanIp,
  setWifiEnabled,
  type Lab,
} from '../lab';
import { validateLab } from '../labSchema';
import { MAX_WALLS, WALL_BOUNDS, type Result, type Wall } from '../types';

const unwrap = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
};

const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({ x1, y1, x2, y2 });

/** Walls in a corner the devices of these tests never reach. */
const WALLS: Wall[] = [wall(900, 40, 1120, 40), wall(1000, 60, 1000, 200), wall(880, 600, 1150, 780)];

/** A router on the Internet with a laptop and a phone: every field the validator looks at. */
function sampleLab(): Lab {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 420, y: 300 }));
  lab = unwrap(addDevice(lab, 'phone', { x: 300, y: 200 }));
  const [router, laptop, phone] = lab.devices.slice(1).map((device) => device.id);
  lab = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
  lab = unwrap(connectWifi(lab, phone, true));
  lab = unwrap(setAddressing(lab, laptop, { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }));
  return lab;
}

const withWalls = (lab: Lab, walls: Wall[]): Lab => ({ ...lab, walls });

const issueOf = (lab: unknown) => {
  const result = validateLab(lab);
  if (result.ok) throw new Error('expected the validator to reject this lab');
  return result.issue;
};

describe('walls: the validator reads them (D102)', () => {
  it('accepts a lab without them and keeps it without the field', () => {
    const lab = sampleLab();
    const result = validateLab(lab);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lab).toEqual(lab);
    expect('walls' in result.lab).toBe(false);
  });

  it('accepts an empty list and a list inside the canvas', () => {
    const empty = validateLab(withWalls(sampleLab(), []));
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.lab.walls).toEqual([]);

    const walls = [wall(0, 0, WALL_BOUNDS.width, 0), wall(12.5, 40.25, 12.5, 780)];
    const result = validateLab(withWalls(sampleLab(), walls));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lab.walls).toEqual(walls);
  });

  it(`accepts ${MAX_WALLS} walls and rejects one more`, () => {
    const many = Array.from({ length: MAX_WALLS }, (_, index) => wall(10, 10 + index, 400, 10 + index));
    const accepted = validateLab(withWalls(sampleLab(), many));
    expect(accepted.ok).toBe(true);
    if (accepted.ok) expect(accepted.lab.walls).toHaveLength(MAX_WALLS);

    const tooMany = [...many, wall(10, 10, 400, 20)];
    expect(issueOf(withWalls(sampleLab(), tooMany)).path).toBe('lab.walls');
  });

  it('rejects a coordinate that is not a finite number, and says which one', () => {
    const base = sampleLab();

    expect(issueOf(withWalls(base, [wall(Number.NaN, 10, 100, 10)])).path).toBe('lab.walls[0].x1');
    expect(issueOf(withWalls(base, [wall(10, Number.POSITIVE_INFINITY, 100, 10)])).path).toBe('lab.walls[0].y1');
    expect(issueOf(withWalls(base, [wall(10, 10, Number.NEGATIVE_INFINITY, 10)])).path).toBe('lab.walls[0].x2');
    expect(
      issueOf(withWalls(base, [{ x1: 10, y1: 10, x2: 100, y2: '10' } as unknown as Wall])).path,
    ).toBe('lab.walls[0].y2');
  });

  it('rejects a coordinate outside the canvas', () => {
    const base = sampleLab();

    expect(issueOf(withWalls(base, [wall(-1, 10, 100, 10)])).path).toBe('lab.walls[0].x1');
    expect(issueOf(withWalls(base, [wall(10, -1, 100, 10)])).path).toBe('lab.walls[0].y1');
    expect(issueOf(withWalls(base, [wall(10, 10, WALL_BOUNDS.width + 1, 10)])).path).toBe('lab.walls[0].x2');
    expect(issueOf(withWalls(base, [wall(10, 10, 100, WALL_BOUNDS.height + 1)])).path).toBe('lab.walls[0].y2');
  });

  it('rejects a wall of length zero', () => {
    expect(issueOf(withWalls(sampleLab(), [wall(10, 10, 10, 10)])).path).toBe('lab.walls[0]');
  });

  it('rejects a shape that is not a list of segments', () => {
    const base = sampleLab();

    expect(issueOf({ ...base, walls: {} }).path).toBe('lab.walls');
    expect(issueOf({ ...base, walls: null }).path).toBe('lab.walls');
    expect(issueOf({ ...base, walls: 'segments' }).path).toBe('lab.walls');
    expect(issueOf({ ...base, walls: [1] }).path).toBe('lab.walls[0]');
    expect(issueOf({ ...base, walls: [{ x1: 10, y1: 10, x2: 100 }] }).path).toBe('lab.walls[0].y2');
  });
});

describe('walls: every mutation keeps them (D101)', () => {
  it('keeps them through the whole editing thread', () => {
    let lab = withWalls(sampleLab(), WALLS);
    const [router, laptop, phone] = lab.devices.slice(1).map((device) => device.id);
    const check = (next: Lab): Lab => {
      expect(next.walls).toEqual(WALLS);
      return next;
    };

    lab = check(unwrap(addDevice(lab, 'desktop', { x: 600, y: 600 })));
    const desktop = lab.devices[lab.devices.length - 1].id;
    lab = check(moveDevice(lab, desktop, { x: 620, y: 620 }));
    lab = check(unwrap(renameDevice(lab, desktop, 'Ordenador de clase')));
    lab = check(unwrap(connectCable(lab, { deviceId: desktop, portId: 'eth' }, { deviceId: router, portId: 'lan1' })));
    const cable = lab.links[lab.links.length - 1].id;
    lab = check(unwrap(setEthernetEnabled(lab, desktop, false)));
    lab = check(unwrap(disconnectCable(lab, cable)));
    lab = check(unwrap(setWifiEnabled(lab, laptop, true)));
    lab = check(unwrap(connectWifi(lab, laptop, true)));
    lab = check(unwrap(setAddressing(lab, laptop, { mode: 'manual', manualIp: '192.168.1.51', manualGateway: '192.168.1.1' })));
    lab = check(unwrap(setRouterLanIp(lab, '192.168.5.1')));
    lab = check(unwrap(setDhcpRange(lab, 10, 60)));
    lab = check(unwrap(deleteDevice(lab, desktop)));
    // The phone is still the phone it was, and the walls are still the walls.
    expect(lab.devices.some((device) => device.id === phone)).toBe(true);
    expect(validateLab(lab).ok).toBe(true);
  });

  it('adds no walls of its own to a lab that has none', () => {
    const lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
    expect('walls' in lab).toBe(false);
    expect('walls' in unwrap(addDevice(lab, 'laptop', { x: 300, y: 300 }))).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------
 * Case codec
 * ---------------------------------------------------------------------------------- */

function encode(value: CaseInput): string {
  const result = encodeCase(value);
  if (!result.ok) throw new Error(`expected ok, got ${result.failure.code}`);
  return result.payload;
}

function decode(text: string): CaseData {
  const result = decodeCase(text);
  if (!result.ok) throw new Error(`expected ok, got ${result.failure.code}`);
  return result.data;
}

/** The base64url code of an arbitrary payload, so a test can send what `encode` never writes. */
function payloadFor(body: unknown): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(body))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const LEGACY_PAYLOAD = { v: 1, lab: { dispositivos: [], cables: [] } };

describe('walls: the case codec keeps them (D102)', () => {
  it('round-trips a lab with walls', () => {
    const lab = withWalls(sampleLab(), WALLS);
    const data: CaseInput = { meta: null, lab };

    expect(decode(encode(data)).lab.walls).toEqual(WALLS);
    const json = encodeCase(data);
    expect(json.ok).toBe(true);
    if (!json.ok) return;
    expect(decode(json.json).lab.walls).toEqual(WALLS);
    // The whole lab survives the trip, walls or not.
    expect(decode(encode(data)).lab).toEqual(lab);
  });

  it(`writes ${MAX_WALLS} walls inside the size limits`, () => {
    const many = Array.from({ length: MAX_WALLS }, (_, index) => wall(10, 10 + index, 1230, 10 + index));
    const lab = withWalls(sampleLab(), many);
    const result = encodeCase({ meta: null, lab });

    expect(result.ok).toBe(true);
    if (result.ok) expect(decode(result.payload).lab.walls).toEqual(many);
  });

  it('reads a payload written before walls existed, exactly as before', () => {
    const legacy = decode(payloadFor(LEGACY_PAYLOAD));

    expect('walls' in legacy.lab).toBe(false);
    expect(legacy.lab.devices.map((device) => device.kind)).toEqual(['internet']);
  });

  it('reads the walls of a payload and keeps them', () => {
    const payload = { v: 1, lab: { dispositivos: [], cables: [], paredes: [[10, 20, 300, 20]] } };

    expect(decode(payloadFor(payload)).lab.walls).toEqual([wall(10, 20, 300, 20)]);
  });

  it('rejects walls that are not the shape a plan may carry', () => {
    const base = { v: 1, lab: { dispositivos: [], cables: [] } };
    const failureOf = (paredes: unknown) => {
      const result = decodeCase(payloadFor({ ...base, lab: { ...base.lab, paredes } }));
      if (result.ok) throw new Error('expected the case to be rejected');
      return result.failure;
    };

    expect(failureOf([[10, 20, 300]])).toMatchObject({ code: 'esquema-invalido', params: { campo: 'paredes[0]' } });
    expect(failureOf([['a', 20, 300, 20]])).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'paredes[0].x1' },
    });
    expect(failureOf({})).toMatchObject({ code: 'esquema-invalido', params: { campo: 'paredes' } });
    expect(failureOf([[10, 10, 10, 10]])).toMatchObject({ code: 'esquema-invalido', params: { campo: 'paredes[0]' } });
    expect(failureOf([[10, 10, 1241, 10]])).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'paredes[0].x2' },
    });
    expect(
      failureOf(Array.from({ length: MAX_WALLS + 1 }, () => [10, 10, 300, 10])),
    ).toMatchObject({ code: 'esquema-invalido', params: { campo: 'paredes' } });
  });
});
