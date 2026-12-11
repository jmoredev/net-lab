/**
 * D124 and S131: the wall sockets of the five houses of «Proyectos».
 *
 * The sockets come with the house (S130) and the rule of the cables uses them (D120), so this file
 * pins three things about the data of the levels:
 *
 * 1. Where each socket is: on a wall of its own room, out of the gap of a door — a socket stands on
 *    a segment of the plan, and a door is exactly where there is no segment — and out of the box of
 *    every device, so the plate is never drawn under a machine.
 * 2. What the rule answers in each house: a cable that leaves a room with no socket is refused with
 *    `cable-no-socket` and the lab does not move a bit, and a cable between two rooms that do have
 *    one is accepted and runs socket to socket (D122).
 * 3. That every house leaves some room without a socket, and which device can therefore only join
 *    over the WiFi (S131). House 20 is the one house where no such device is left out: a cable-only
 *    desktop of the level stands in every room that has one, and a room without a socket would make
 *    its mandatory goal impossible, so its sockets are the five of its plan and no more. Its
 *    refusal is pinned with a laptop in the kitchen, the room of the plan that has no device.
 * 4. That the fibre enters through the socket of the room of the router in every house (S132), which
 *    is what keeps the five levels solvable and their three stars reachable.
 */
import { describe, expect, it } from 'vitest';
import { cableWaypoints } from '../cableRoute';
import { INTERNET_ID, connectCable, addDevice, type Lab, type PortRef, type Result } from '../lab';
import { validateLab } from '../labSchema';
import { levelsIn, type Level, type LevelId } from '../levels';
import { deviceRoom, roomSockets, roomsOf, socketsOf } from '../rooms';
import { CAPABILITIES, DEVICE_BOX, SOCKET_WALL_TOLERANCE, type Device, type Point, type Room, type Wall } from '../types';

const LEVELS = levelsIn();

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const HOUSES: readonly LevelId[] = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
];

function house(id: LevelId): Level {
  const found = LEVELS.find((level) => level.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

function byName(lab: Lab, name: string): Device {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device;
}

function routerOf(lab: Lab): Device {
  const router = lab.devices.find((device) => device.kind === 'router');
  if (router === undefined) throw new Error('the lab has no router');
  return router;
}

const port = (device: Device, portId: string): PortRef => ({ deviceId: device.id, portId });

/** The distance between a point and a segment of the plan, its ends included. */
function distanceToWall(point: Point, wall: Wall): number {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((point.x - wall.x1) * dx + (point.y - wall.y1) * dy) / lengthSquared));
  return Math.hypot(point.x - (wall.x1 + t * dx), point.y - (wall.y1 + t * dy));
}

/** Whether a wall runs along one of the four sides of a room, instead of across its floor. */
function runsAlongSide(room: Room, wall: Wall): boolean {
  const { x, y, width, height } = room.rect;
  const near = (value: number, edge: number) => Math.abs(value - edge) <= SOCKET_WALL_TOLERANCE;
  const from = Math.min(wall.x1, wall.x2);
  const to = Math.max(wall.x1, wall.x2);
  const top = Math.min(wall.y1, wall.y2);
  const bottom = Math.max(wall.y1, wall.y2);

  if (wall.y1 === wall.y2) {
    // The segment has to overlap the edge of the room: a wall of the plan may run on past the room
    // and into the next one, and a socket only asks for the piece of it that is its own side.
    return (
      (near(wall.y1, y) || near(wall.y1, y + height)) &&
      from < x + width + SOCKET_WALL_TOLERANCE &&
      to > x - SOCKET_WALL_TOLERANCE
    );
  }
  if (wall.x1 === wall.x2) {
    return (
      (near(wall.x1, x) || near(wall.x1, x + width)) &&
      top < y + height + SOCKET_WALL_TOLERANCE &&
      bottom > y - SOCKET_WALL_TOLERANCE
    );
  }
  return false;
}

/** The device whose box holds a point, if any: a socket is never drawn under a machine. */
function boxOver(lab: Lab, point: Point): Device | undefined {
  return lab.devices.find(
    (device) =>
      device.kind !== 'internet' &&
      point.x > device.position.x &&
      point.x < device.position.x + DEVICE_BOX &&
      point.y > device.position.y &&
      point.y < device.position.y + DEVICE_BOX,
  );
}

/* ------------------------------------------------------------------------------------
 * 1 — the plan of each house and where its sockets stand
 * ---------------------------------------------------------------------------------- */

describe('the sockets of a house (D117, D124, S131)', () => {
  it('gives each house the sockets of its plan, one room or more without any', () => {
    // D124: the rooms the cable solution of each house crosses, in the order of the plan.
    const expected: Record<string, readonly string[]> = {
      'el-piso-de-estudiantes': ['living', 'hall'],
      'la-casa-familiar': ['living', 'study'],
      'la-casa-con-oficina': ['living', 'office', 'hall', 'bedroom-office', 'bedroom-back'],
      'la-casa-de-los-abuelos': ['living', 'kitchen'],
      'el-piso-compartido': ['living', 'bedroom-back'],
    };

    for (const id of HOUSES) {
      const lab = house(id).startLab;
      const rooms = roomsOf(lab);
      const sockets = socketsOf(lab);

      expect(rooms.length, id).toBeGreaterThan(0);
      // One socket per room of the table, in the order of the lab, and none anywhere else.
      expect(sockets.map((socket) => socket.roomId), id).toEqual(expected[id]);
      expect(new Set(sockets.map((socket) => socket.id)).size, id).toBe(sockets.length);
      for (const socket of sockets) {
        expect(new Set(rooms.map((room) => room.id)).has(socket.roomId), `${id}: ${socket.id}`).toBe(true);
      }
      // S131: some room is left without a socket, which is what makes the rule of D120 visible.
      expect(rooms.length, id).toBeGreaterThan(sockets.length);
    }
  });

  it('gives the classic challenges and the free mode no plan at all', () => {
    for (const level of LEVELS.filter((candidate) => candidate.category !== 'project')) {
      expect(level.startLab.rooms, level.id).toBeUndefined();
      expect(level.startLab.sockets, level.id).toBeUndefined();
    }
  });

  it('stands every socket on a wall of its own room, out of the door gaps and of the device boxes', () => {
    for (const id of HOUSES) {
      const lab = house(id).startLab;
      const walls = lab.walls ?? [];
      expect(walls.length, id).toBeGreaterThan(0);

      for (const socket of socketsOf(lab)) {
        const room = roomsOf(lab).find((candidate) => candidate.id === socket.roomId);
        if (room === undefined) throw new Error(`${id}: ${socket.id} belongs to no room`);
        const at = { x: socket.x, y: socket.y };

        // A socket lies on a segment of the plan, and that segment is an edge of its own room: a
        // door is a gap in a wall, so a socket in a door gap finds no segment under it.
        const wall = walls.find(
          (candidate) => distanceToWall(at, candidate) <= SOCKET_WALL_TOLERANCE && runsAlongSide(room, candidate),
        );
        expect(wall, `${id}: ${socket.id} is not on a wall of ${socket.roomId}`).toBeDefined();
        // And no device hides it.
        expect(boxOver(lab, at)?.name, `${id}: ${socket.id} stands under a device`).toBeUndefined();
      }
    }
  });
});

/* ------------------------------------------------------------------------------------
 * 2 — what the rule answers in each house
 * ---------------------------------------------------------------------------------- */

/**
 * One cable the rule refuses: a device of a room with no socket towards a device of another room.
 * The room of the refusal is the first one the cable meets that has no socket (D120).
 */
const REFUSALS: readonly { id: LevelId; from: string; to: string; room: string }[] = [
  { id: 'el-piso-de-estudiantes', from: 'Laptop-1', to: 'Router', room: 'bedroom-front' },
  { id: 'la-casa-familiar', from: 'Laptop-1', to: 'Router', room: 'bedroom' },
  { id: 'la-casa-de-los-abuelos', from: 'Laptop-1', to: 'Router', room: 'bedroom' },
  { id: 'el-piso-compartido', from: 'Console-1', to: 'Router', room: 'bedroom-front' },
  { id: 'el-piso-compartido', from: 'Laptop-1', to: 'Router', room: 'bedroom-middle' },
];

describe('a cable out of a room with no socket (D120, S131)', () => {
  it('is refused with the code and the room of the wall that is missing, and the lab does not move', () => {
    for (const { id, from, to, room } of REFUSALS) {
      const lab = house(id).startLab;
      const before = structuredClone(lab);
      const answer = connectCable(lab, port(byName(lab, from), 'eth'), port(byName(lab, to), 'lan1'));

      expect(answer.ok, `${id}: ${from} -> ${to}`).toBe(false);
      if (answer.ok) continue;
      expect(answer.code, `${id}: ${from} -> ${to}`).toBe('cable-no-socket');
      expect(answer.params, `${id}: ${from} -> ${to}`).toMatchObject({ room });
      // Not a bit of the lab moves: no link, no counter, and the plan as it was.
      expect(lab).toEqual(before);
      expect(lab.links).toHaveLength(0);
      expect(lab.seq).toBe(before.seq);
    }
  });

  it('is refused in the house with an office, whose kitchen is the room without a socket', () => {
    // House 20 has no device in a room without a socket: a cable-only desktop of the level stands
    // in every room that holds one, so a room without a socket there would make its mandatory goal
    // impossible (D124). The rule is pinned with the one device the kitchen could hold instead.
    const lab = house('la-casa-con-oficina').startLab;
    const router = routerOf(lab);
    const kitchen = roomsOf(lab).find((room) => room.id === 'kitchen');
    if (kitchen === undefined) throw new Error('the kitchen of house 20 is not a room');

    // A laptop in the kitchen, which is the room of the plan with no socket and no device.
    const at = { x: kitchen.rect.x + 40, y: kitchen.rect.y + 60 };
    expect(boxOver(lab, at)).toBeUndefined();
    const withLaptop = unwrap(addDevice(lab, 'laptop', at));
    const laptop = withLaptop.devices[withLaptop.devices.length - 1];
    expect(deviceRoom(withLaptop, laptop)?.id).toBe('kitchen');

    const before = structuredClone(withLaptop);
    const answer = connectCable(withLaptop, port(laptop, 'eth'), port(router, 'lan1'));

    expect(answer.ok).toBe(false);
    if (answer.ok) return;
    expect(answer.code).toBe('cable-no-socket');
    expect(answer.params).toMatchObject({ room: 'kitchen' });
    expect(withLaptop).toEqual(before);
  });
});

/**
 * One cable the rule accepts, with the two sockets it runs through (D122): the socket of each room
 * is the one nearest to the device, and this table pins where those two stand.
 */
const ACCEPTED: readonly {
  id: LevelId;
  from: string;
  to: string;
  sockets: readonly { room: string; at: Point }[];
}[] = [
  {
    id: 'el-piso-de-estudiantes',
    from: 'Smart TV-1',
    to: 'Router',
    sockets: [
      { room: 'living', at: { x: 844, y: 380 } },
      { room: 'hall', at: { x: 600, y: 380 } },
    ],
  },
  {
    id: 'la-casa-familiar',
    from: 'PC-1',
    to: 'Router',
    sockets: [
      { room: 'study', at: { x: 900, y: 540 } },
      { room: 'living', at: { x: 880, y: 380 } },
    ],
  },
  {
    id: 'la-casa-con-oficina',
    from: 'PC-1',
    to: 'Router',
    sockets: [
      { room: 'office', at: { x: 980, y: 176 } },
      { room: 'living', at: { x: 680, y: 284 } },
    ],
  },
  {
    id: 'la-casa-de-los-abuelos',
    from: 'Printer-1',
    to: 'Router',
    sockets: [
      { room: 'kitchen', at: { x: 280, y: 160 } },
      { room: 'living', at: { x: 280, y: 240 } },
    ],
  },
  {
    id: 'el-piso-compartido',
    from: 'Laptop-2',
    to: 'Router',
    sockets: [
      { room: 'bedroom-back', at: { x: 824, y: 520 } },
      { room: 'living', at: { x: 760, y: 540 } },
    ],
  },
];

describe('a cable between two rooms that have a socket (D122, S128)', () => {
  it('is accepted and runs from the socket of one room to the socket of the other', () => {
    for (const { id, from, to, sockets } of ACCEPTED) {
      const lab = house(id).startLab;
      const a = port(byName(lab, from), 'eth');
      const b = port(byName(lab, to), 'lan1');

      for (const { room, at } of sockets) {
        const placed = roomSockets(lab, room);
        expect(placed, `${id}: ${room}`).toHaveLength(1);
        expect({ x: placed[0].x, y: placed[0].y }, `${id}: ${room}`).toEqual(at);
      }
      // The socket each device would use is the one written above, and it is the same for a cable
      // in either direction.
      expect(cableWaypoints(lab, a, b), id).toEqual(sockets.map((socket) => socket.at));
      expect(cableWaypoints(lab, b, a), id).toEqual([...sockets].reverse().map((socket) => socket.at));

      const answer = connectCable(lab, a, b);
      expect(answer.ok, `${id}: ${from} -> ${to}`).toBe(true);
      if (!answer.ok) continue;
      expect(answer.value.links, id).toHaveLength(lab.links.length + 1);
      // The hidden stretch of the cable joins the two sockets, in the direction of the cable.
      expect(cableWaypoints(answer.value, a, b), id).toEqual(sockets.map((socket) => socket.at));
    }
  });
});

/* ------------------------------------------------------------------------------------
 * 3 — who is left to the WiFi
 * ---------------------------------------------------------------------------------- */

describe('the device a house leaves to the WiFi (S131, D124)', () => {
  /** The kinds whose equipment can be plugged into a cable, at least on paper (S127). */
  const CABLABLE = ['tv', 'console', 'laptop', 'printer'];

  it('leaves a device that could go by cable in a room without a socket, in four of the five houses', () => {
    const forced: Record<string, readonly string[]> = {
      'el-piso-de-estudiantes': ['Laptop-1', 'Laptop-2'],
      'la-casa-familiar': ['Laptop-1'],
      'la-casa-de-los-abuelos': ['Laptop-1'],
      'el-piso-compartido': ['Console-1', 'Laptop-1'],
    };

    for (const [id, names] of Object.entries(forced)) {
      const lab = house(id as LevelId).startLab;
      for (const name of names) {
        const device = byName(lab, name);
        const room = deviceRoom(lab, device);
        expect(room, `${id}: ${name}`).toBeDefined();
        if (room === undefined) continue;
        // It could be cabled — it has a socket and a radio — and its room has no wall socket, so
        // the only way out it has left is the WiFi.
        expect(CABLABLE, `${id}: ${name}`).toContain(device.kind);
        expect(CAPABILITIES[device.kind].ports.length, `${id}: ${name}`).toBeGreaterThan(0);
        expect(CAPABILITIES[device.kind].wifi, `${id}: ${name}`).toBe(true);
        expect(roomSockets(lab, room.id), `${id}: ${name}`).toHaveLength(0);
      }
    }
  });

  it('cables every room of the house with an office, which is why none of its clients is left out', () => {
    // D124 read over the data of house 20: the five desktops have no radio, they are mandatory
    // goals, and no socket means no cable at all — a cable that stayed inside one room could not
    // reach the router of another. So every room that holds one of them has a socket, and the
    // house has no cable-ready client in a room without one.
    const lab = house('la-casa-con-oficina').startLab;
    const cabled = lab.devices.filter((device) => device.kind === 'desktop');
    expect(cabled).toHaveLength(5);

    for (const desktop of cabled) {
      const room = deviceRoom(lab, desktop);
      expect(room, desktop.name).toBeDefined();
      if (room === undefined) continue;
      expect(roomSockets(lab, room.id).length, `${desktop.name} in ${room.id}`).toBeGreaterThan(0);
    }
    // The two rooms left without a socket hold no device, or one a cable can never reach.
    const empty = roomsOf(lab).filter((room) => roomSockets(lab, room.id).length === 0).map((room) => room.id);
    expect(empty).toEqual(['kitchen', 'garden']);
    for (const roomId of empty) {
      for (const device of lab.devices) {
        if (device.kind === 'internet') continue;
        if (deviceRoom(lab, device)?.id !== roomId) continue;
        expect(CAPABILITIES[device.kind].ports, `${roomId}: ${device.name}`).toEqual([]);
      }
    }
  });
});

/* ------------------------------------------------------------------------------------
 * 4 — the fibre enters through a socket too (S132, D119)
 * ---------------------------------------------------------------------------------- */

describe('the fibre of a house (S132, D119)', () => {
  it('enters through a socket of the room of the router, in each of the five houses', () => {
    for (const id of HOUSES) {
      const lab = house(id).startLab;
      const router = routerOf(lab);
      const room = deviceRoom(lab, router);
      expect(room, id).toBeDefined();
      if (room === undefined) continue;

      // Every house keeps a plate in the room of the router, which is what keeps the level
      // solvable: without one the WAN cable of the level could not be run at all.
      const sockets = roomSockets(lab, room.id);
      expect(sockets.length, `${id}: the room of the router has no socket`).toBeGreaterThan(0);
      expect(sockets.map((socket) => socket.roomId), id).toEqual([room.id]);

      const there = port(router, 'wan');
      const internet: PortRef = { deviceId: INTERNET_ID, portId: 'wan' };
      const answer = connectCable(lab, there, internet);
      expect(answer.ok, `${id}: the fibre was refused`).toBe(true);
      if (!answer.ok) continue;
      expect(answer.value.links, id).toHaveLength(lab.links.length + 1);
      expect(answer.value.router?.wanIp, id).not.toBeNull();

      // The cable runs port → socket of the room of the router → Internet, in either direction,
      // and the whole lab is saved and read back without a complaint.
      const at = { x: sockets[0].x, y: sockets[0].y };
      expect(cableWaypoints(answer.value, there, internet), id).toEqual([at]);
      expect(cableWaypoints(answer.value, internet, there), id).toEqual([at]);
      const loaded = validateLab(JSON.parse(JSON.stringify(answer.value)));
      expect(loaded.ok, id).toBe(true);
    }
  });
});
