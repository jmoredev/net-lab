/**
 * The cable through the wall sockets (S127–S130, S132, D119–D122): where a device is, when a cable
 * may cross from one room to another, when a cabled device may move and which sockets the hidden
 * stretch of the cable joins.
 *
 * From S132 the fibre is no exception: a cable with the Internet node at one end goes through the
 * socket of the room of the other end, and a room with no socket refuses it like any other cable
 * that would have to cross a wall. Only a lab with no rooms keeps the plain straight line.
 *
 * Every rule is asked through the public functions of the domain, so the geometry and the rule
 * cannot drift apart from what the canvas and the panel will draw.
 */
import { describe, expect, it } from 'vitest';
import { cableWaypoints } from '../cableRoute';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  createLab,
  moveDevice,
  moveDeviceChecked,
  type Lab,
  type Result,
} from '../lab';
import {
  OUTSIDE_ROOMS,
  deviceRoom,
  missingSocketBetween,
  nearestSocket,
  roomOf,
  roomsOf,
  socketsOf,
} from '../rooms';
import { MAX_ROOMS, MAX_SOCKETS, type Point, type Room, type WallSocket } from '../types';

const unwrap = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
};

/* ------------------------------------------------------------------------------------
 * A house: two rooms, their walls and the sockets on them
 * ---------------------------------------------------------------------------------- */

const SALON: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };
const ESTUDIO: Room = { id: 'estudio', rect: { x: 600, y: 100, width: 400, height: 300 } };

/** On the right wall of the salon (x = 440). */
const TOMA_SALON: WallSocket = { id: 'toma-salon', roomId: 'salon', x: 440, y: 200 };
/** On the left wall of the estudio (x = 600). */
const TOMA_ESTUDIO: WallSocket = { id: 'toma-estudio', roomId: 'estudio', x: 600, y: 200 };

const ROOMS: Room[] = [SALON, ESTUDIO];
const SOCKETS: WallSocket[] = [TOMA_SALON, TOMA_ESTUDIO];

/** Where each device of the fixtures stands: its box centre (position + 44) falls in a room. */
const AT = {
  /** Centre (144, 194): the salon. */
  router: { x: 100, y: 150 },
  /** Centre (744, 194): the estudio. */
  studyLaptop: { x: 700, y: 150 },
  /** Centre (244, 294): the salon. */
  salonDesktop: { x: 200, y: 250 },
  /** Centre (1144, 644): outside every room. */
  outside: { x: 1100, y: 600 },
} as const;

interface House {
  lab: Lab;
  router: string;
  laptop: string;
  desktop: string;
}

/**
 * A router and a desktop in the salon, a laptop in the estudio. `rooms` and `sockets` are written
 * only when they are given: `null` leaves the field out, so `house(null, null)` is exactly a lab of
 * today, and the two defaults are the house of the fixtures. Passing `undefined` on purpose still
 * takes the default (that is what a default parameter does in JavaScript), so a caller that wants a
 * lab with no plan asks for `null` on both sides.
 */
function house(rooms: Room[] | null = ROOMS, sockets: WallSocket[] | null = SOCKETS): House {
  let lab = unwrap(addDevice(createLab(), 'router', AT.router));
  lab = unwrap(addDevice(lab, 'laptop', AT.studyLaptop));
  lab = unwrap(addDevice(lab, 'desktop', AT.salonDesktop));
  lab = {
    ...lab,
    ...(rooms === null ? {} : { rooms }),
    ...(sockets === null ? {} : { sockets }),
  };
  const [router, laptop, desktop] = lab.devices.slice(1).map((device) => device.id);
  return { lab, router, laptop, desktop };
}

/** One more device in the estudio, standing where a level of the plan may put it. */
function printerInTheStudy(h: House): { lab: Lab; printer: string } {
  const lab = unwrap(addDevice(h.lab, 'printer', { x: 900, y: 320 }));
  return { lab, printer: lab.devices[lab.devices.length - 1].id };
}

const refusal = (result: Result<Lab>) => {
  if (result.ok) throw new Error('expected the domain to refuse');
  return result;
};

/* ------------------------------------------------------------------------------------
 * D119 — the room of a point
 * ---------------------------------------------------------------------------------- */

describe('the room of a point (D119)', () => {
  it('is the room whose rectangle holds the point, borders included', () => {
    const { lab } = house();

    expect(roomOf(lab, { x: 100, y: 200 })?.id).toBe('salon');
    expect(roomOf(lab, { x: 700, y: 200 })?.id).toBe('estudio');
    // The four borders belong to the room.
    expect(roomOf(lab, { x: 40, y: 100 })?.id).toBe('salon');
    expect(roomOf(lab, { x: 440, y: 400 })?.id).toBe('salon');
    // The door between the two rooms is nobody's land.
    expect(roomOf(lab, { x: 520, y: 200 })).toBeUndefined();
    expect(roomOf(lab, { x: 0, y: 0 })).toBeUndefined();
  });

  it('reads the centre of the box of a device, not its top-left corner', () => {
    // This room holds the centre of a device at (0, 0) — (44, 44) — and not its corner.
    const corner: Room = { id: 'corner', rect: { x: 40, y: 40, width: 100, height: 100 } };
    const { lab, router } = house([corner], []);
    const routerDevice = lab.devices.find((device) => device.id === router)!;

    expect(roomOf(lab, { x: 0, y: 0 })).toBeUndefined();
    expect(deviceRoom(lab, { ...routerDevice, position: { x: 0, y: 0 } })?.id).toBe('corner');
  });

  it('has no rooms at all in a lab that carries none, and never throws', () => {
    const { lab, router } = house(null, null);
    const routerDevice = lab.devices.find((device) => device.id === router)!;

    expect(roomsOf(lab)).toEqual([]);
    expect(socketsOf(lab)).toEqual([]);
    expect(roomOf(lab, { x: 100, y: 200 })).toBeUndefined();
    expect(deviceRoom(lab, routerDevice)).toBeUndefined();
    expect(missingSocketBetween(lab, routerDevice, routerDevice)).toBeNull();
  });

  it('takes the nearest socket of a room, and breaks a tie by id', () => {
    const tie: WallSocket[] = [
      { id: 'z-toma', roomId: 'salon', x: 440, y: 150 },
      { id: 'a-toma', roomId: 'salon', x: 440, y: 238 },
    ];
    const { lab } = house(ROOMS, tie);

    // The centre of the router is (144, 194): both sockets are 44 away in y.
    expect(nearestSocket(lab, 'salon', { x: 144, y: 194 })?.id).toBe('a-toma');
    expect(nearestSocket(lab, 'estudio', { x: 144, y: 194 })).toBeUndefined();
  });
});

/* ------------------------------------------------------------------------------------
 * D120 — the rule in `connectCable`
 * ---------------------------------------------------------------------------------- */

describe('a cable between two rooms (D120, S127)', () => {
  it('goes through when both rooms have a wall socket', () => {
    const { lab, router, laptop } = house();

    const next = unwrap(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' }));

    expect(next.links).toHaveLength(1);
    expect(next.seq).toBe(lab.seq + 1);
  });

  it('is refused when the room of one end has no socket, in both directions', () => {
    for (const [missing, room] of [
      ['toma-salon', 'salon'],
      ['toma-estudio', 'estudio'],
    ] as const) {
      const { lab, router, laptop } = house(ROOMS, SOCKETS.filter((socket) => socket.id !== missing));
      const before = structuredClone(lab);

      const forward = refusal(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' }));
      const backward = refusal(connectCable(lab, { deviceId: laptop, portId: 'eth' }, { deviceId: router, portId: 'lan1' }));

      const calls = [
        { failure: forward, from: 'Router', to: 'Laptop-1' },
        { failure: backward, from: 'Laptop-1', to: 'Router' },
      ];

      for (const { failure, from, to } of calls) {
        expect(failure.code).toBe('cable-no-socket');
        expect(failure.error).toBe(
          `No se puede pasar el cable de ${from} a ${to}: esa habitación no tiene toma de pared. Conéctalo por WiFi.`,
        );
        expect(failure.params).toEqual({ from, to, room });
      }
      // A refused cable leaves the lab exactly as it was: links, counter and rooms.
      expect(lab).toEqual(before);
      expect(lab.links).toHaveLength(0);
      expect(lab.seq).toBe(before.seq);
    }
  });

  it('names the room that has no socket, whichever end it is', () => {
    const { lab, router, laptop } = house(ROOMS, [TOMA_ESTUDIO]);

    const failure = refusal(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' }));

    expect(failure.params).toEqual({ from: 'Router', to: 'Laptop-1', room: 'salon' });
  });

  it('needs no socket inside one single room', () => {
    const { lab, router, desktop } = house(ROOMS, []);

    const next = unwrap(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' }));

    expect(next.links).toHaveLength(1);
  });

  it('keeps a lab with no rooms exactly as it was', () => {
    const plans: Array<[Room[] | null, WallSocket[] | null]> = [
      [null, null],
      [[], []],
    ];
    for (const [rooms, sockets] of plans) {
      const { lab, router, laptop } = house(rooms, sockets);

      const next = unwrap(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' }));

      expect(next.links).toHaveLength(1);
      expect('rooms' in next).toBe(rooms !== null);
    }
  });

  it('sends the fibre through the socket of the room of the router (S132, D119)', () => {
    const { lab, router } = house();
    const before = structuredClone(lab);

    const next = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));

    expect(next.links).toHaveLength(1);
    expect(next.router?.wanIp).not.toBeNull();
    // The route runs port → socket of the room of the router → Internet, in either direction.
    const there = cableWaypoints(next, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
    const back = cableWaypoints(next, { deviceId: INTERNET_ID, portId: 'wan' }, { deviceId: router, portId: 'wan' });
    expect(there).toEqual([{ x: TOMA_SALON.x, y: TOMA_SALON.y }]);
    expect(back).toEqual([{ x: TOMA_SALON.x, y: TOMA_SALON.y }]);
    // The cable is added to the lab the student has; the one it was built from never changes.
    expect(lab).toEqual(before);
  });

  it('is refused when the room of the router has no socket, in both directions', () => {
    // S132: the fibre enters the house through a socket too, so a hall with no plate keeps the
    // router off the Internet exactly like any other cable that would have to cross a wall.
    const { lab, router } = house(ROOMS, [TOMA_ESTUDIO]);
    const before = structuredClone(lab);

    const forward = refusal(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
    const backward = refusal(
      connectCable(lab, { deviceId: INTERNET_ID, portId: 'wan' }, { deviceId: router, portId: 'wan' }),
    );

    expect(forward.code).toBe('cable-no-socket');
    expect(forward.error).toBe(
      'No se puede pasar el cable de Router a Internet: esa habitación no tiene toma de pared. Conéctalo por WiFi.',
    );
    expect(forward.params).toEqual({ from: 'Router', to: 'Internet', room: 'salon' });
    expect(backward.code).toBe('cable-no-socket');
    expect(backward.params).toEqual({ from: 'Internet', to: 'Router', room: 'salon' });
    // The refusal leaves the lab where it was: no cable, no counter, no WAN address.
    expect(lab).toEqual(before);
    expect(lab.links).toHaveLength(0);
    expect(lab.seq).toBe(before.seq);
    expect(lab.router?.wanIp).toBeNull();
  });

  it('counts a router outside every room as the space with no socket (D119)', () => {
    const { lab, router } = house();
    const outside = moveDevice(lab, router, AT.outside);

    const failure = refusal(
      connectCable(outside, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
    );

    expect(failure.code).toBe('cable-no-socket');
    expect(failure.params).toEqual({ from: 'Router', to: 'Internet', room: OUTSIDE_ROOMS });
  });

  it('keeps the fibre of a lab with no rooms exactly as it was', () => {
    // D117: the classic challenges and the free lab carry no plan, so the rule never applies to
    // them — the fibre is the straight line it always was.
    for (const [rooms, sockets] of [
      [null, null],
      [[], []],
    ] as Array<[Room[] | null, WallSocket[] | null]>) {
      const { lab, router } = house(rooms, sockets);

      const next = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));

      expect(next.links).toHaveLength(1);
      expect(
        cableWaypoints(next, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
      ).toEqual([]);
    }
  });

  it('treats a device outside every room as one more space with no socket', () => {
    // The salon has its socket: the space that has none is the one outside the rooms.
    let lab = house(ROOMS, [TOMA_SALON]).lab;
    lab = unwrap(addDevice(lab, 'laptop', AT.outside));
    const router = lab.devices.find((device) => device.kind === 'router')!.id;
    const outside = lab.devices[lab.devices.length - 1].id;

    const failure = refusal(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: outside, portId: 'eth' }));

    expect(failure.code).toBe('cable-no-socket');
    expect(failure.params).toEqual({ from: 'Router', to: 'Laptop-2', room: OUTSIDE_ROOMS });
  });

  it('needs no socket between two devices outside every room: they share one space', () => {
    let lab = house(ROOMS, []).lab;
    lab = unwrap(addDevice(lab, 'laptop', AT.outside));
    const outsideA = lab.devices[lab.devices.length - 1].id;
    lab = unwrap(addDevice(lab, 'printer', { x: 1100, y: 700 }));
    const outsideB = lab.devices[lab.devices.length - 1].id;

    const next = unwrap(connectCable(lab, { deviceId: outsideA, portId: 'eth' }, { deviceId: outsideB, portId: 'eth' }));

    expect(next.links).toHaveLength(1);
  });

  it('keeps the refusals of today ahead of the new one', () => {
    // A phone in another room is still `phone-no-cable`, and a busy port still `port-occupied`,
    // even when no room of the lab has a socket: the order of D120 puts the new rule last.
    const phoneLab = house(ROOMS, []);
    const withPhone = unwrap(addDevice(phoneLab.lab, 'phone', AT.studyLaptop));
    const phone = withPhone.devices[withPhone.devices.length - 1].id;

    const phoneFailure = refusal(
      connectCable(withPhone, { deviceId: phoneLab.router, portId: 'lan1' }, { deviceId: phone, portId: 'eth' }),
    );
    expect(phoneFailure.code).toBe('phone-no-cable');

    const wired = unwrap(
      connectCable(phoneLab.lab, { deviceId: phoneLab.router, portId: 'lan1' }, { deviceId: phoneLab.desktop, portId: 'eth' }),
    );
    const busy = refusal(
      connectCable(wired, { deviceId: phoneLab.desktop, portId: 'eth' }, { deviceId: phoneLab.laptop, portId: 'eth' }),
    );
    expect(busy.code).toBe('port-occupied');
  });
});

/* ------------------------------------------------------------------------------------
 * D121 — moving a cabled device
 * ---------------------------------------------------------------------------------- */

describe('moving a cabled device (D121)', () => {
  it('is refused when one of its cables would be left without a way', () => {
    const { lab, router, desktop } = house(ROOMS, [TOMA_SALON]);
    const wired = unwrap(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' }));
    const before = structuredClone(wired);

    const result = moveDeviceChecked(wired, desktop, AT.studyLaptop);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('cable-no-socket');
    expect(result.error).toBe(
      'No se puede pasar el cable de PC-1 a Router: esa habitación no tiene toma de pared. Conéctalo por WiFi.',
    );
    expect(result.params).toEqual({ from: 'PC-1', to: 'Router', room: 'estudio' });
    expect(wired).toEqual(before);
    // The mutator of today keeps refusing by leaving the lab where it was, and says nothing.
    expect(moveDevice(wired, desktop, AT.studyLaptop)).toBe(wired);
  });

  it('goes through when both rooms of its cables have a socket', () => {
    const { lab, router, desktop } = house();
    const wired = unwrap(connectCable(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' }));

    const moved = unwrap(moveDeviceChecked(wired, desktop, AT.studyLaptop));

    expect(moved.devices.find((device) => device.id === desktop)?.position).toEqual(AT.studyLaptop);
    expect(moved.links).toEqual(wired.links);
    expect(moved.seq).toBe(wired.seq);
  });

  it('moves anything that has no cable, and anything with a lab of no rooms', () => {
    const { lab, desktop } = house(ROOMS, []);
    expect(unwrap(moveDeviceChecked(lab, desktop, AT.studyLaptop)).devices.map((device) => device.position)).toContainEqual(
      AT.studyLaptop,
    );

    const classic = house(null, null);
    const wired = unwrap(connectCable(classic.lab, { deviceId: classic.router, portId: 'lan1' }, { deviceId: classic.desktop, portId: 'eth' }));
    const moved = unwrap(moveDeviceChecked(wired, classic.desktop, AT.studyLaptop));
    expect(moved.devices.find((device) => device.id === classic.desktop)?.position).toEqual(AT.studyLaptop);
  });

  it('refuses to move the router with the fibre into a room without a socket (S132)', () => {
    const { lab, router } = house(ROOMS, [TOMA_SALON]);
    const withWan = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
    const before = structuredClone(withWan);

    const result = moveDeviceChecked(withWan, router, AT.studyLaptop);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('cable-no-socket');
    expect(result.params).toEqual({ from: 'Router', to: 'Internet', room: 'estudio' });
    expect(withWan).toEqual(before);
    expect(moveDevice(withWan, router, AT.studyLaptop)).toBe(withWan);
  });

  it('moves the router with the fibre into a room that has a socket', () => {
    const { lab, router } = house();
    const withWan = unwrap(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));

    const moved = unwrap(moveDeviceChecked(withWan, router, AT.studyLaptop));

    expect(moved.devices.find((device) => device.id === router)?.position).toEqual(AT.studyLaptop);
    expect(moved.router?.wanIp).not.toBeNull();
  });

  it('keeps the rest of the move exactly as today', () => {
    const { lab, desktop } = house();
    const moved = moveDevice(lab, desktop, { x: 210, y: 260 });

    expect(moved).not.toBe(lab);
    expect(moved.devices.find((device) => device.id === desktop)?.position).toEqual({ x: 210, y: 260 });
    expect(moved.devices.filter((device) => device.id !== desktop)).toEqual(
      lab.devices.filter((device) => device.id !== desktop),
    );
    expect(moved.links).toEqual(lab.links);
    expect(moved.seq).toBe(lab.seq);
  });

  it('answers with the lab it was given when the device is gone', () => {
    const { lab } = house();

    expect(moveDeviceChecked(lab, 'nobody', { x: 10, y: 10 })).toEqual({ ok: true, value: lab });
    expect(moveDevice(lab, 'nobody', { x: 10, y: 10 })).toBe(lab);
  });
});

/* ------------------------------------------------------------------------------------
 * D122 — the waypoints of a cable
 * ---------------------------------------------------------------------------------- */

describe('the waypoints of a cable (D122, S128)', () => {
  it('are none inside one room, and none in a lab with no rooms', () => {
    const { lab, router, desktop } = house();
    expect(cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' })).toEqual([]);

    const classic = house(null, null);
    expect(
      cableWaypoints(classic.lab, { deviceId: classic.router, portId: 'lan1' }, { deviceId: classic.desktop, portId: 'eth' }),
    ).toEqual([]);
  });

  it('join the socket of one room with the socket of the other, in the direction of the cable', () => {
    const { lab, router, laptop } = house();

    const forward = cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' });
    const backward = cableWaypoints(lab, { deviceId: laptop, portId: 'eth' }, { deviceId: router, portId: 'lan1' });

    expect(forward).toEqual([
      { x: 440, y: 200 },
      { x: 600, y: 200 },
    ]);
    expect(backward).toEqual([
      { x: 600, y: 200 },
      { x: 440, y: 200 },
    ]);
  });

  it('use in each room the socket nearest to that device', () => {
    const sockets: WallSocket[] = [
      TOMA_SALON,
      TOMA_ESTUDIO,
      // A second socket of the salon, on the far corner of it: the router is nearer the first one.
      { id: 'toma-fondo', roomId: 'salon', x: 440, y: 400 },
    ];
    const { lab, router, laptop } = house(ROOMS, sockets);

    expect(cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' })).toEqual([
      { x: 440, y: 200 },
      { x: 600, y: 200 },
    ]);
  });

  it('break a tie by the id of the socket', () => {
    const sockets: WallSocket[] = [
      { id: 'z-toma', roomId: 'salon', x: 440, y: 150 },
      { id: 'a-toma', roomId: 'salon', x: 440, y: 238 },
      TOMA_ESTUDIO,
    ];
    const { lab, router, laptop } = house(ROOMS, sockets);

    expect(cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' })[0]).toEqual({
      x: 440,
      y: 238,
    });
  });

  it('are the socket of the room of the router for the fibre (S132)', () => {
    const { lab, router } = house();

    expect(
      cableWaypoints(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
    ).toEqual([{ x: TOMA_SALON.x, y: TOMA_SALON.y }]);
    // In the other direction the list is the same: a single socket is its own reverse.
    expect(
      cableWaypoints(lab, { deviceId: INTERNET_ID, portId: 'wan' }, { deviceId: router, portId: 'wan' }),
    ).toEqual([{ x: TOMA_SALON.x, y: TOMA_SALON.y }]);
  });

  it('are none for a device that is gone, and none for the fibre of a lab with no rooms', () => {
    const { lab, router } = house();
    const classic = house(null, null);

    expect(cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: 'nobody', portId: 'eth' })).toEqual([]);
    expect(
      cableWaypoints(classic.lab, { deviceId: classic.router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
    ).toEqual([]);
  });

  it('are none when a room of the crossing has no socket: that cable cannot exist', () => {
    const { lab, router, laptop } = house(ROOMS, [TOMA_SALON]);

    expect(cableWaypoints(lab, { deviceId: router, portId: 'lan1' }, { deviceId: laptop, portId: 'eth' })).toEqual([]);
  });
});

/* ------------------------------------------------------------------------------------
 * The limits of the plan (D118)
 * ---------------------------------------------------------------------------------- */

describe('the limits of the plan (D118)', () => {
  it('are a sane ceiling for a house', () => {
    expect(MAX_ROOMS).toBe(32);
    expect(MAX_SOCKETS).toBe(64);
  });

  it('counts the sockets of a room and keeps them in the order of the lab', () => {
    const { lab } = house();

    expect(socketsOf(lab).map((socket) => socket.id)).toEqual(['toma-salon', 'toma-estudio']);
    expect(socketsOf({ ...lab, sockets: undefined })).toEqual([]);
  });

  it('gives the centre of a device without asking the interface', () => {
    const { lab, laptop } = house();
    const device = lab.devices.find((candidate) => candidate.id === laptop)!;
    const centre: Point = { x: device.position.x + 44, y: device.position.y + 44 };

    expect(deviceRoom(lab, device)?.id).toBe(roomOf(lab, centre)?.id);
  });

  it('finds the room of a device wherever the level of the plan puts it', () => {
    const { lab, printer } = printerInTheStudy(house());
    const device = lab.devices.find((candidate) => candidate.id === printer)!;

    // Centre (944, 364): inside the estudio.
    expect(deviceRoom(lab, device)?.id).toBe('estudio');
  });
});
