/**
 * The rooms and the sockets travel with the lab (D117, D118) exactly like the walls (D101,
 * D102): the shared validator reads them before the cables, the mutators keep them, the case
 * codec writes them only when they are there, and a lab or a case saved before this change is
 * read back byte for byte.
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
  type Result,
} from '../lab';
import { validateLab } from '../labSchema';
import {
  MIN_ROOM_SIDE,
  SOCKET_WALL_TOLERANCE,
  WALL_BOUNDS,
  type Room,
  type WallSocket,
} from '../types';

const unwrap = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
};

const SALON: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };
const ESTUDIO: Room = { id: 'estudio', rect: { x: 600, y: 100, width: 400, height: 300 } };
const TOMA_SALON: WallSocket = { id: 'toma-salon', roomId: 'salon', x: 440, y: 200 };
const TOMA_ESTUDIO: WallSocket = { id: 'toma-estudio', roomId: 'estudio', x: 600, y: 200 };

/** A router with a laptop and a phone: every field the validator looks at. */
function sampleLab(): Lab {
  // The router centre (394, 194) is in the salon and the laptop centre (744, 194) in the estudio,
  // and the laptop is still inside the 2.4 GHz circle of the router.
  let lab = unwrap(addDevice(createLab(), 'router', { x: 350, y: 150 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 700, y: 150 }));
  lab = unwrap(addDevice(lab, 'phone', { x: 300, y: 300 }));
  const [router, laptop, phone] = lab.devices.slice(1).map((device) => device.id);
  lab = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
  lab = unwrap(connectWifi(lab, phone, true));
  lab = unwrap(setAddressing(lab, laptop, { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }));
  return lab;
}

const withPlan = (lab: Lab, rooms?: Room[], sockets?: WallSocket[]): Lab => ({
  ...lab,
  ...(rooms === undefined ? {} : { rooms }),
  ...(sockets === undefined ? {} : { sockets }),
});

const issueOf = (lab: unknown) => {
  const result = validateLab(lab);
  if (result.ok) throw new Error('expected the validator to reject this lab');
  return result.issue;
};

/* ------------------------------------------------------------------------------------
 * The shared validator (D118)
 * ---------------------------------------------------------------------------------- */

describe('rooms and sockets: the validator reads them (D118)', () => {
  it('accepts a lab without them and keeps it without the fields, byte for byte', () => {
    const lab = sampleLab();
    const written = JSON.stringify(lab);

    const result = validateLab(JSON.parse(written));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect('rooms' in result.lab).toBe(false);
    expect('sockets' in result.lab).toBe(false);
    expect(JSON.stringify(result.lab)).toBe(written);
  });

  it('accepts a plan and gives it back as it came', () => {
    const plan = withPlan(sampleLab(), [SALON, ESTUDIO], [TOMA_SALON, TOMA_ESTUDIO]);

    const result = validateLab(plan);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lab.rooms).toEqual([SALON, ESTUDIO]);
    expect(result.lab.sockets).toEqual([TOMA_SALON, TOMA_ESTUDIO]);
    expect(result.lab).toEqual(plan);
  });

  it('accepts an empty plan, which is what a house with no rooms carries', () => {
    const result = validateLab(withPlan(sampleLab(), [], []));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lab.rooms).toEqual([]);
    expect(result.lab.sockets).toEqual([]);
  });

  it('rejects a shape that is not a list of rooms or of sockets', () => {
    const base = sampleLab();

    expect(issueOf({ ...base, rooms: {} }).path).toBe('lab.rooms');
    expect(issueOf({ ...base, rooms: null }).path).toBe('lab.rooms');
    expect(issueOf({ ...base, rooms: [1] }).path).toBe('lab.rooms[0]');
    expect(issueOf({ ...base, sockets: 'tomas' }).path).toBe('lab.sockets');
    expect(issueOf({ ...base, sockets: [1] }).path).toBe('lab.sockets[0]');
    // A socket without rooms has no room to belong to.
    expect(issueOf(withPlan(base, undefined, [TOMA_SALON])).path).toBe('lab.sockets[0].roomId');
  });

  it('rejects a room without an id, with a duplicate id or with a broken rectangle', () => {
    const base = sampleLab();
    const room = (id: unknown, rect: unknown) => withPlan(base, [{ id, rect } as unknown as Room]);

    expect(issueOf(room('', SALON.rect)).path).toBe('lab.rooms[0].id');
    expect(issueOf(room(7, SALON.rect)).path).toBe('lab.rooms[0].id');
    expect(issueOf(withPlan(base, [SALON, { ...ESTUDIO, id: 'salon' }])).path).toBe('lab.rooms[1].id');
    expect(issueOf(room('salon', null)).path).toBe('lab.rooms[0].rect');
    expect(issueOf(room('salon', { x: 40, y: 100, width: 400 })).path).toBe('lab.rooms[0].rect.height');
  });

  it('rejects a rectangle outside the canvas or with no area', () => {
    const base = sampleLab();
    const room = (rect: Partial<Room['rect']>) =>
      withPlan(base, [{ id: 'salon', rect: { ...SALON.rect, ...rect } }]);

    expect(issueOf(room({ x: Number.NaN })).path).toBe('lab.rooms[0].rect.x');
    expect(issueOf(room({ y: Number.POSITIVE_INFINITY })).path).toBe('lab.rooms[0].rect.y');
    expect(issueOf(room({ x: -1 })).path).toBe('lab.rooms[0].rect.x');
    expect(issueOf(room({ width: 0 })).path).toBe('lab.rooms[0].rect.width');
    expect(issueOf(room({ height: -10 })).path).toBe('lab.rooms[0].rect.height');
    // A room that hangs off the canvas is not a room of the plan.
    expect(issueOf(room({ width: WALL_BOUNDS.width })).path).toBe('lab.rooms[0].rect.width');
    expect(issueOf(room({ height: WALL_BOUNDS.height })).path).toBe('lab.rooms[0].rect.height');
  });

  it('rejects a socket of a room that does not exist, and one that is not on a wall', () => {
    const base = withPlan(sampleLab(), [SALON, ESTUDIO]);
    const socket = (candidate: unknown) => withPlan(base, [SALON, ESTUDIO], [candidate as WallSocket]);

    expect(issueOf(withPlan(base, [SALON], [{ ...TOMA_SALON, roomId: 'estudio' }])).path).toBe('lab.sockets[0].roomId');
    expect(issueOf(socket({ ...TOMA_SALON, id: '' })).path).toBe('lab.sockets[0].id');
    expect(issueOf(socket({ ...TOMA_SALON, x: Number.NaN })).path).toBe('lab.sockets[0].x');
    expect(issueOf(socket({ ...TOMA_SALON, y: WALL_BOUNDS.height + 1 })).path).toBe('lab.sockets[0].y');
    // In the middle of the salon, far from any of its four walls.
    expect(issueOf(socket({ ...TOMA_SALON, x: 240, y: 250 })).path).toBe('lab.sockets[0]');
    // Duplicate ids: two sockets cannot be the same socket.
    expect(issueOf(withPlan(base, [SALON, ESTUDIO], [TOMA_SALON, TOMA_SALON])).path).toBe('lab.sockets[1].id');
  });

  it(`accepts a socket on the wall and up to ${SOCKET_WALL_TOLERANCE} away from it, and no further`, () => {
    const base = withPlan(sampleLab(), [SALON]);
    const at = (x: number, y = 200) => withPlan(base, [SALON], [{ id: 'toma', roomId: 'salon', x, y }]);

    // On the left wall of the salon (x = 40), on the right one (x = 440) and just outside it.
    expect(validateLab(at(40)).ok).toBe(true);
    expect(validateLab(at(440)).ok).toBe(true);
    expect(validateLab(at(440 + SOCKET_WALL_TOLERANCE)).ok).toBe(true);
    expect(validateLab(at(440 + SOCKET_WALL_TOLERANCE + 0.5)).ok).toBe(false);
    expect(validateLab(at(40 - SOCKET_WALL_TOLERANCE)).ok).toBe(true);
    expect(validateLab(at(40 - SOCKET_WALL_TOLERANCE - 0.5)).ok).toBe(false);
    // Hanging off a corner, but only the tolerance away in each axis.
    expect(validateLab(at(40 - SOCKET_WALL_TOLERANCE, 100 - SOCKET_WALL_TOLERANCE)).ok).toBe(true);
  });

  it(`rejects a room narrower or shorter than ${MIN_ROOM_SIDE}, which is 4 × the wall tolerance (R3-001)`, () => {
    // A lab with its devices and no cable at all: the fibre of `sampleLab` would now ask for a
    // socket in the room of the router (S132), and a room of 48 × 48 around nothing is not where
    // that room is. What this test is about is the size of a room, so the cable is left out.
    const base = unwrap(addDevice(createLab(), 'router', { x: 350, y: 150 }));
    const plan = (rect: Room['rect'], sockets: WallSocket[] = []) =>
      withPlan(base, [{ id: 'tiny', rect }], sockets);
    const narrow = { x: 40, y: 100, width: 2 * SOCKET_WALL_TOLERANCE, height: 300 };
    const short = { x: 40, y: 100, width: 300, height: 2 * SOCKET_WALL_TOLERANCE };

    // The minimum is the tolerance four times over: half of a room that size is two tolerances,
    // so the middle of the floor is out of reach of every one of its four walls.
    expect(MIN_ROOM_SIDE).toBe(4 * SOCKET_WALL_TOLERANCE);

    // A room of 2 × 12 per side: every point of it is at most one tolerance from a wall, so the
    // middle of its floor reads as a wall and `socketOnWall` would accept a socket no cable can
    // use. The room itself is what the plan refuses now (R3-001).
    expect(
      issueOf(plan(narrow, [{ id: 'toma', roomId: 'tiny', x: 40 + SOCKET_WALL_TOLERANCE, y: 250 }])).path,
    ).toBe('lab.rooms[0].rect.width');
    expect(issueOf(plan(short)).path).toBe('lab.rooms[0].rect.height');
    // One unit under the minimum is still not a room of a plan, in either direction.
    expect(validateLab(plan({ ...narrow, width: MIN_ROOM_SIDE - 1 })).ok).toBe(false);
    expect(validateLab(plan({ ...short, height: MIN_ROOM_SIDE - 1 })).ok).toBe(false);
    // The minimum itself is a room, and one of the five houses is far above it.
    expect(validateLab(plan({ x: 40, y: 100, width: MIN_ROOM_SIDE, height: MIN_ROOM_SIDE })).ok).toBe(true);
    expect(validateLab(plan(SALON.rect)).ok).toBe(true);
  });

  it('writes at most the rooms and sockets a plan may carry', () => {
    const base = sampleLab();
    const manyRooms: Room[] = Array.from({ length: 33 }, (_, index) => ({
      id: `room-${index}`,
      rect: { x: 10, y: 10 + index, width: 100, height: 100 },
    }));
    const tooMany = validateLab(withPlan(base, manyRooms, []));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.issue.path).toBe('lab.rooms');

    const manySockets: WallSocket[] = Array.from({ length: 65 }, (_, index) => ({
      id: `toma-${index}`,
      roomId: 'salon',
      x: 440,
      y: 100 + (index % 300),
    }));
    const sockets = validateLab(withPlan(base, [SALON], manySockets));
    expect(sockets.ok).toBe(false);
    if (!sockets.ok) expect(sockets.issue.path).toBe('lab.sockets');
  });
});

describe('rooms and sockets: every mutation keeps them (D117)', () => {
  it('keeps them through the whole editing thread', () => {
    let lab = withPlan(sampleLab(), [SALON, ESTUDIO], [TOMA_SALON, TOMA_ESTUDIO]);
    const [router, laptop, phone] = lab.devices.slice(1).map((device) => device.id);
    const check = (next: Lab): Lab => {
      expect(next.rooms).toEqual([SALON, ESTUDIO]);
      expect(next.sockets).toEqual([TOMA_SALON, TOMA_ESTUDIO]);
      return next;
    };

    lab = check(unwrap(addDevice(lab, 'desktop', { x: 200, y: 250 })));
    const desktop = lab.devices[lab.devices.length - 1].id;
    lab = check(moveDevice(lab, desktop, { x: 210, y: 260 }));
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

    expect(lab.devices.some((device) => device.id === phone)).toBe(true);
    expect(validateLab(lab).ok).toBe(true);
  });

  it('adds no plan of its own to a lab that has none', () => {
    const lab = unwrap(addDevice(createLab(), 'router', { x: 120, y: 160 }));
    const next = unwrap(addDevice(lab, 'laptop', { x: 300, y: 300 }));

    expect('rooms' in next).toBe(false);
    expect('sockets' in next).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------
 * The case codec (D118)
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

describe('rooms and sockets: the case codec keeps them (D118)', () => {
  it('round-trips a house through the link and through the file', () => {
    const lab = withPlan(sampleLab(), [SALON, ESTUDIO], [TOMA_SALON, TOMA_ESTUDIO]);
    const data: CaseInput = { meta: null, lab };

    expect(decode(encode(data)).lab).toEqual(lab);

    const json = encodeCase(data);
    expect(json.ok).toBe(true);
    if (!json.ok) return;
    expect(decode(json.json).lab).toEqual(lab);
  });

  it('writes a lab without a plan exactly as before, byte for byte', () => {
    const lab = sampleLab();
    const first = encodeCase({ meta: null, lab });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(first.payload))) as {
      lab: Record<string, unknown>;
    };
    expect(payload.lab).not.toHaveProperty('habitaciones');
    expect(payload.lab).not.toHaveProperty('tomas');
    // The decoded lab is the same lab, and encoding it again gives the same code.
    expect(encode({ meta: null, lab: decode(first.payload).lab })).toBe(first.payload);
  });

  it('reads a payload written before rooms existed, exactly as before', () => {
    const legacy = decode(payloadFor(LEGACY_PAYLOAD));

    expect('rooms' in legacy.lab).toBe(false);
    expect('sockets' in legacy.lab).toBe(false);
    expect(legacy.lab.devices.map((device) => device.kind)).toEqual(['internet']);
  });

  it('reads the rooms and the sockets of a payload and keeps them', () => {
    const payload = {
      v: 1,
      lab: {
        dispositivos: [],
        cables: [],
        habitaciones: [{ id: 'salon', rect: [40, 100, 400, 300] }],
        tomas: [{ id: 'toma-salon', hab: 'salon', x: 440, y: 200 }],
      },
    };

    const data = decode(payloadFor(payload));

    expect(data.lab.rooms).toEqual([SALON]);
    expect(data.lab.sockets).toEqual([TOMA_SALON]);
  });

  it('rejects rooms and sockets that are not the shape a plan may carry', () => {
    const base = { v: 1, lab: { dispositivos: [], cables: [] } };
    const failureOf = (extra: Record<string, unknown>) => {
      const result = decodeCase(payloadFor({ ...base, lab: { ...base.lab, ...extra } }));
      if (result.ok) throw new Error('expected the case to be rejected');
      return result.failure;
    };

    expect(failureOf({ habitaciones: {} })).toMatchObject({ code: 'esquema-invalido', params: { campo: 'habitaciones' } });
    expect(failureOf({ habitaciones: [1] })).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'habitaciones[0]' },
    });
    expect(failureOf({ habitaciones: [{ id: '', rect: [40, 100, 400, 300] }] })).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'habitaciones[0].id' },
    });
    expect(failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, 400] }] })).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'habitaciones[0]' },
    });
    expect(failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, '400', 300] }] })).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'habitaciones[0].rect[2]' },
    });
    // The shared validator owns the bounds: the codec only reads the shape.
    expect(failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, 1400, 300] }] })).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'habitaciones[0].rect[2]' },
    });
    expect(failureOf({ tomas: 'dos' })).toMatchObject({ code: 'esquema-invalido', params: { campo: 'tomas' } });
    expect(
      failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, 400, 300] }], tomas: [{ id: 'toma', hab: 'salon', x: 440 }] }),
    ).toMatchObject({ code: 'esquema-invalido', params: { campo: 'tomas[0].y' } });
    expect(
      failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, 400, 300] }], tomas: [{ id: 'toma', hab: 'otra', x: 440, y: 200 }] }),
    ).toMatchObject({ code: 'esquema-invalido', params: { campo: 'tomas[0].hab' } });
    // A socket in the middle of the room: the shared validator refuses it, at its own path.
    expect(
      failureOf({ habitaciones: [{ id: 'salon', rect: [40, 100, 400, 300] }], tomas: [{ id: 'toma', hab: 'salon', x: 240, y: 250 }] }),
    ).toMatchObject({ code: 'esquema-invalido', params: { campo: 'tomas[0]' } });
  });
});

function fromBase64Url(text: string): Uint8Array {
  const standard = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
