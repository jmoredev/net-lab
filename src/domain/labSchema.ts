import { INTERNET_ID, dhcpRangeProblemFor } from './lab';
import { isProjectLevelId, type LevelId } from './levels';
import { missingSocketBetween, socketOnWall, type LabPlan } from './rooms';
import { isHostIp, isIpv4, networkOf } from './subnet';
import {
  CAPABILITIES,
  MAX_ROOMS,
  MAX_SOCKETS,
  MAX_WALLS,
  MIN_ROOM_SIDE,
  SOCKET_WALL_TOLERANCE,
  WALL_BOUNDS,
  type Device,
  type DeviceKind,
  type Lab,
  type Link,
  type MessageParams,
  type PortRef,
  type Room,
  type RouterSettings,
  type ValidationMessageCode,
  type Wall,
  type WallSocket,
} from './types';

/**
 * One reason a value is not a lab. `path` points at the offending field so a caller can say
 * what to fix. `code` is set only when an existing domain message already explains the
 * failure, so the case import reuses its ES/EN text instead of inventing a second vocabulary.
 */
export interface LabIssue {
  path: string;
  code?: ValidationMessageCode;
  params?: MessageParams;
}

interface LabProblem {
  ok: false;
  issue: LabIssue;
}

export type LabValidation = { ok: true; lab: Lab } | LabProblem;

/**
 * The single validator of a lab value (S60, D30). `src/ui/storage.ts` and the case import
 * both call this function; neither keeps its own copy of the rules.
 *
 * It checks the structure, the cross references and the invariants of `lab.ts`: unique ids
 * and names, one Internet node under its fixed id, at most one router, cables to ports that
 * exist and are not already busy, the WAN pairing, the addressing rules and, from D102 on, the
 * walls of the plan, and from D118 on the rooms and the sockets of the house, which are read
 * before the cables so a broken plan never reaches a cable. It does not apply the payload caps of
 * S47 (device count, text lengths): those belong to the case codec, and a stored lab that predates
 * them must keep loading.
 */
export function validateLab(value: unknown): LabValidation {
  if (!isRecord(value)) return problem('lab');

  const { devices: rawDevices, links: rawLinks, seq } = value;
  if (!Array.isArray(rawDevices)) return problem('lab.devices');
  if (!Array.isArray(rawLinks)) return problem('lab.links');
  if (typeof seq !== 'number' || !Number.isFinite(seq)) return problem('lab.seq');

  const devices = readDevices(rawDevices);
  if (isProblem(devices)) return devices;

  const set = checkDeviceSet(devices);
  if (isProblem(set)) return set;

  // D118: the plan is read before the cables, so a socket that points at a room which does not
  // exist is answered as a plan problem and not as a cable one.
  const rooms = readRooms(value.rooms);
  if (isProblem(rooms)) return rooms;

  const sockets = readSockets(value.sockets, rooms ?? []);
  if (isProblem(sockets)) return sockets;

  const links = readLinks(rawLinks, devices);
  if (isProblem(links)) return links;

  // D121: a stored lab or an imported case cannot bring a cable the command would refuse — one
  // between two rooms when either of them has no wall socket.
  const routed = checkCableRoutes(links, devices, rooms, sockets);
  if (isProblem(routed)) return routed;

  const router = readRouter(value.router, devices);
  if (isProblem(router)) return router;

  const walls = readWalls(value.walls);
  if (isProblem(walls)) return walls;

  // D144: an unknown plan is dropped instead of refusing the lab, so a stored lab that carries a
  // house the app no longer knows still opens with its walls, rooms and devices.
  const plan = readPlan(value.plan);

  // A lab without a plan keeps having no field at all, so a lab that predates D101, D117 and D144
  // reads back exactly as it was written.
  return {
    ok: true,
    lab: {
      devices,
      links,
      router,
      seq,
      ...(walls === undefined ? {} : { walls }),
      ...(rooms === undefined ? {} : { rooms }),
      ...(sockets === undefined ? {} : { sockets }),
      ...(plan === undefined ? {} : { plan }),
    },
  };
}

/** The plan id of a lab (D144): only a house of «Proyectos»; anything else is dropped. */
function readPlan(value: unknown): LevelId | undefined {
  if (typeof value !== 'string' || !isProjectLevelId(value)) return undefined;
  return value;
}

function readDevices(raw: unknown[]): Device[] | LabProblem {
  const devices: Device[] = [];
  for (const [index, candidate] of raw.entries()) {
    const device = readDevice(candidate, index);
    if (isProblem(device)) return device;
    devices.push(device);
  }
  return devices;
}

function readDevice(value: unknown, index: number): Device | LabProblem {
  const path = `lab.devices[${index}]`;
  if (!isRecord(value)) return problem(path);

  const { id, kind, name, position, ethernetEnabled, wifiEnabled, wifiAssociated, addressing } = value;
  const mac = value.mac;
  const manualIp = value.manualIp;
  const manualGateway = value.manualGateway;

  if (typeof id !== 'string' || id === '') return problem(`${path}.id`);
  if (typeof kind !== 'string' || !isDeviceKind(kind)) return problem(`${path}.kind`);
  if (typeof name !== 'string' || name === '') return problem(`${path}.name`);
  if (mac !== null && typeof mac !== 'string') return problem(`${path}.mac`);

  if (!isRecord(position)) return problem(`${path}.position`);
  if (typeof position.x !== 'number' || !Number.isFinite(position.x)) return problem(`${path}.position.x`);
  if (typeof position.y !== 'number' || !Number.isFinite(position.y)) return problem(`${path}.position.y`);

  if (typeof ethernetEnabled !== 'boolean') return problem(`${path}.ethernetEnabled`);
  if (typeof wifiEnabled !== 'boolean') return problem(`${path}.wifiEnabled`);
  if (typeof wifiAssociated !== 'boolean') return problem(`${path}.wifiAssociated`);
  if (addressing !== 'dhcp' && addressing !== 'manual') return problem(`${path}.addressing`);
  if (manualIp !== null && typeof manualIp !== 'string') return problem(`${path}.manualIp`);
  if (manualGateway !== null && typeof manualGateway !== 'string') return problem(`${path}.manualGateway`);

  const address = manualIp === null ? null : manualIp;
  const gateway = manualGateway === null ? null : manualGateway;
  if (address !== null && !isIpv4(address)) {
    return problem(`${path}.manualIp`, 'invalid-client-ipv4', { ip: address });
  }
  if (gateway !== null && !isIpv4(gateway)) {
    return problem(`${path}.manualGateway`, 'invalid-gateway', { gateway });
  }

  return {
    id,
    kind,
    name,
    mac: mac === null ? null : mac,
    position: { x: position.x, y: position.y },
    ethernetEnabled,
    wifiEnabled,
    wifiAssociated,
    addressing,
    manualIp: address,
    manualGateway: gateway,
  };
}

function checkDeviceSet(devices: Device[]): true | LabProblem {
  const ids = new Set<string>();
  const names = new Set<string>();
  let internetNodes = 0;
  let routers = 0;

  for (const [index, device] of devices.entries()) {
    if (ids.has(device.id)) return problem(`lab.devices[${index}].id`);
    ids.add(device.id);

    const key = device.name.toLowerCase();
    if (names.has(key)) return problem(`lab.devices[${index}].name`, 'name-taken', { name: device.name });
    names.add(key);

    if (device.kind === 'internet') {
      internetNodes += 1;
      if (device.id !== INTERNET_ID) return problem(`lab.devices[${index}].id`);
    }
    if (device.kind === 'router') routers += 1;
  }

  if (internetNodes !== 1) return problem('lab.devices');
  if (routers > 1) return problem('lab.devices');
  return true;
}

function readLinks(raw: unknown[], devices: Device[]): Link[] | LabProblem {
  const byId = new Map(devices.map((device) => [device.id, device]));
  const linkIds = new Set<string>();
  const usedPorts = new Set<string>();
  const links: Link[] = [];

  for (const [index, candidate] of raw.entries()) {
    const link = readLink(candidate, `lab.links[${index}]`, byId, usedPorts);
    if (isProblem(link)) return link;
    if (linkIds.has(link.id)) return problem(`lab.links[${index}].id`);
    linkIds.add(link.id);
    links.push(link);
  }

  return links;
}

function readLink(
  value: unknown,
  path: string,
  byId: Map<string, Device>,
  usedPorts: Set<string>,
): Link | LabProblem {
  if (!isRecord(value)) return problem(path);
  if (typeof value.id !== 'string' || value.id === '') return problem(`${path}.id`);

  const a = readPortRef(value.a, `${path}.a`);
  if (isProblem(a)) return a;
  const b = readPortRef(value.b, `${path}.b`);
  if (isProblem(b)) return b;

  const deviceA = byId.get(a.deviceId);
  const deviceB = byId.get(b.deviceId);
  if (!deviceA || !deviceB) return problem(`${path}.a.deviceId`, 'device-missing');

  if (deviceA.id === deviceB.id) return problem(path, 'self-connection');
  // Checked before the port lookup, like `connectCable` does: a phone has no Ethernet port,
  // so "use WiFi" is the useful answer and "that port does not exist" is not.
  if (CAPABILITIES[deviceA.kind].ports.length === 0 || CAPABILITIES[deviceB.kind].ports.length === 0) {
    return problem(path, 'phone-no-cable');
  }
  if (!CAPABILITIES[deviceA.kind].ports.includes(a.portId)) {
    return problem(`${path}.a.portId`, 'port-missing', { port: a.portId });
  }
  if (!CAPABILITIES[deviceB.kind].ports.includes(b.portId)) {
    return problem(`${path}.b.portId`, 'port-missing', { port: b.portId });
  }

  const wan = wanProblem(deviceA, deviceB, a, b);
  if (wan !== undefined) return problem(path, wan.code, wan.params);

  for (const ref of [a, b]) {
    const key = `${ref.deviceId}|${ref.portId}`;
    if (usedPorts.has(key)) return problem(path, 'port-occupied', { port: ref.portId });
    usedPorts.add(key);
  }

  return { id: value.id, a, b };
}

function readPortRef(value: unknown, path: string): PortRef | LabProblem {
  if (!isRecord(value)) return problem(path);
  if (typeof value.deviceId !== 'string' || value.deviceId === '') return problem(`${path}.deviceId`);
  if (typeof value.portId !== 'string' || value.portId === '') return problem(`${path}.portId`);
  return { deviceId: value.deviceId, portId: value.portId };
}

/** The same pairing rule `connectCable` enforces (S13). */
function wanProblem(
  deviceA: Device,
  deviceB: Device,
  a: PortRef,
  b: PortRef,
): { code: ValidationMessageCode; params?: MessageParams } | undefined {
  if (a.portId !== 'wan' && b.portId !== 'wan') return undefined;

  const wanSide = a.portId === 'wan' ? deviceA : deviceB;
  const otherSide = a.portId === 'wan' ? deviceB : deviceA;
  if (wanSide.kind !== 'router' && wanSide.kind !== 'internet') return { code: 'wan-not-router' };

  const paired =
    (wanSide.kind === 'router' && otherSide.kind === 'internet' && otherSide.id === INTERNET_ID) ||
    (wanSide.kind === 'internet' && otherSide.kind === 'router');
  if (paired) return undefined;

  return { code: wanSide.kind === 'internet' ? 'internet-only-wan' : 'wan-only-internet' };
}

function readRouter(value: unknown, devices: Device[]): RouterSettings | null | LabProblem {
  const routers = devices.filter((device) => device.kind === 'router');

  if (value === undefined || value === null) {
    return routers.length === 0 ? null : problem('lab.router');
  }
  if (routers.length === 0) return problem('lab.router');
  if (!isRecord(value)) return problem('lab.router');
  if (typeof value.deviceId !== 'string' || !routers.some((router) => router.id === value.deviceId)) {
    return problem('lab.router.deviceId');
  }

  const lanIp = value.lanIp;
  if (typeof lanIp !== 'string') return problem('lab.router.lanIp');
  if (!isIpv4(lanIp)) return problem('lab.router.lanIp', 'invalid-ipv4', { ip: lanIp });
  if (!isHostIp(lanIp)) return problem('lab.router.lanIp', 'router-ip-broadcast', { ip: lanIp });

  const dhcpStart = typeof value.dhcpStart === 'number' ? value.dhcpStart : Number.NaN;
  const dhcpEnd = typeof value.dhcpEnd === 'number' ? value.dhcpEnd : Number.NaN;
  if (!Number.isInteger(dhcpStart)) return problem('lab.router.dhcpStart');
  if (!Number.isInteger(dhcpEnd)) return problem('lab.router.dhcpEnd');

  // Those two guards stay here: not being a whole number is a structural answer about one field,
  // with its own path and no message code, while the shared helper folds the same test into
  // `dhcp-range-outside-subnet`, which is a different answer for the same input.

  // The range rules are not repeated here (R2-002): `dhcpRangeProblemFor` is the single copy the
  // editor and the level goals read, and this validator only turns each answer into its own
  // path, code and params, so the codec and the editor cannot disagree about a range.
  const network = networkOf(lanIp);
  const hosts = { start: dhcpStart, end: dhcpEnd };
  switch (dhcpRangeProblemFor(lanIp, dhcpStart, dhcpEnd)) {
    case 'dhcp-range-outside-subnet':
      return problem(
        'lab.router.dhcpStart',
        'dhcp-range-outside-subnet',
        network === null ? undefined : { network, ...hosts },
      );
    case 'dhcp-range-includes-router':
      return problem('lab.router.dhcpStart', 'dhcp-range-includes-router', { routerIp: lanIp, ...hosts });
    case 'dhcp-range-inverted':
      return problem('lab.router.dhcpStart', 'dhcp-range-inverted', hosts);
    case null:
      break;
  }

  const ssid = value.ssid;
  if (typeof ssid !== 'string') return problem('lab.router.ssid');

  const wanIp = value.wanIp;
  if (wanIp !== null && typeof wanIp !== 'string') return problem('lab.router.wanIp');
  if (typeof wanIp === 'string' && !isIpv4(wanIp)) return problem('lab.router.wanIp', 'invalid-ipv4', { ip: wanIp });

  return { deviceId: value.deviceId, lanIp, dhcpStart, dhcpEnd, ssid, wanIp };
}

/**
 * The walls of a plan (D102): absent, which is every lab that has no plan, or a list of at most
 * `MAX_WALLS` segments with finite coordinates inside the canvas and a length greater than 0.
 * Anything else is not a lab, exactly like any other invalid field.
 */
function readWalls(value: unknown): Wall[] | undefined | LabProblem {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return problem('lab.walls');
  if (value.length > MAX_WALLS) return problem('lab.walls');

  const walls: Wall[] = [];
  for (const [index, candidate] of value.entries()) {
    const wall = readWall(candidate, `lab.walls[${index}]`);
    if (isProblem(wall)) return wall;
    walls.push(wall);
  }
  return walls;
}

function readWall(value: unknown, path: string): Wall | LabProblem {
  if (!isRecord(value)) return problem(path);

  const { x1, y1, x2, y2 } = value;
  if (!isWithin(x1, WALL_BOUNDS.width)) return problem(`${path}.x1`);
  if (!isWithin(y1, WALL_BOUNDS.height)) return problem(`${path}.y1`);
  if (!isWithin(x2, WALL_BOUNDS.width)) return problem(`${path}.x2`);
  if (!isWithin(y2, WALL_BOUNDS.height)) return problem(`${path}.y2`);
  // A wall with no length is not a wall: there is no segment to cross, so the plan that carries
  // it is not a plan.
  if (x1 === x2 && y1 === y2) return problem(path);

  return { x1, y1, x2, y2 };
}

/**
 * The rooms of a plan (D118): absent, which is every lab that has no plan, or a list of at most
 * `MAX_ROOMS` rectangles inside the canvas, each one wider and taller than `MIN_ROOM_SIDE`, with an
 * id of their own. Anything else is not a lab, exactly like any other invalid field.
 */
function readRooms(value: unknown): Room[] | undefined | LabProblem {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return problem('lab.rooms');
  if (value.length > MAX_ROOMS) return problem('lab.rooms');

  const rooms: Room[] = [];
  const ids = new Set<string>();
  for (const [index, candidate] of value.entries()) {
    const room = readRoom(candidate, `lab.rooms[${index}]`);
    if (isProblem(room)) return room;
    if (ids.has(room.id)) return problem(`lab.rooms[${index}].id`);
    ids.add(room.id);
    rooms.push(room);
  }
  return rooms;
}

function readRoom(value: unknown, path: string): Room | LabProblem {
  if (!isRecord(value)) return problem(path);
  if (typeof value.id !== 'string' || value.id === '') return problem(`${path}.id`);
  if (!isRecord(value.rect)) return problem(`${path}.rect`);

  const { x, y, width, height } = value.rect;
  if (!isWithin(x, WALL_BOUNDS.width)) return problem(`${path}.rect.x`);
  if (!isWithin(y, WALL_BOUNDS.height)) return problem(`${path}.rect.y`);
  // A room with no area is not a room: nothing can stand in it.
  if (!isPositive(width)) return problem(`${path}.rect.width`);
  if (!isPositive(height)) return problem(`${path}.rect.height`);
  // R3-001: nor is one so narrow that its whole floor lies within the tolerance of a wall, which
  // would make `socketOnWall` read the middle of the room as a wall and accept a socket there.
  if (width < MIN_ROOM_SIDE) return problem(`${path}.rect.width`);
  if (height < MIN_ROOM_SIDE) return problem(`${path}.rect.height`);
  // And a room that hangs off the canvas is not part of the plan.
  if (x + width > WALL_BOUNDS.width) return problem(`${path}.rect.width`);
  if (y + height > WALL_BOUNDS.height) return problem(`${path}.rect.height`);

  return { id: value.id, rect: { x, y, width, height } };
}

/**
 * The wall sockets of a plan (D118): absent, which is every lab that has no plan, or a list of at
 * most `MAX_SOCKETS` points with an id of their own, a room that exists and a place on one of its
 * four walls (`SOCKET_WALL_TOLERANCE`). A lab with sockets and no rooms cannot exist: every socket
 * belongs to a room, so it is answered at its `roomId`.
 */
function readSockets(value: unknown, rooms: Room[]): WallSocket[] | undefined | LabProblem {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return problem('lab.sockets');
  if (value.length > MAX_SOCKETS) return problem('lab.sockets');

  const byId = new Map(rooms.map((room) => [room.id, room]));
  const sockets: WallSocket[] = [];
  const ids = new Set<string>();
  for (const [index, candidate] of value.entries()) {
    const socket = readSocket(candidate, `lab.sockets[${index}]`, byId);
    if (isProblem(socket)) return socket;
    if (ids.has(socket.id)) return problem(`lab.sockets[${index}].id`);
    ids.add(socket.id);
    sockets.push(socket);
  }
  return sockets;
}

function readSocket(value: unknown, path: string, rooms: Map<string, Room>): WallSocket | LabProblem {
  if (!isRecord(value)) return problem(path);
  if (typeof value.id !== 'string' || value.id === '') return problem(`${path}.id`);
  if (typeof value.roomId !== 'string') return problem(`${path}.roomId`);
  const room = rooms.get(value.roomId);
  if (room === undefined) return problem(`${path}.roomId`);
  if (!isWithin(value.x, WALL_BOUNDS.width)) return problem(`${path}.x`);
  if (!isWithin(value.y, WALL_BOUNDS.height)) return problem(`${path}.y`);

  // A socket belongs to the wall of its room: one in the middle of the floor is not a socket.
  if (!socketOnWall(room, { x: value.x, y: value.y }, SOCKET_WALL_TOLERANCE)) return problem(path);

  return { id: value.id, roomId: value.roomId, x: value.x, y: value.y };
}

/** One coordinate of the plan: a finite number inside the canvas, both ends included (D102). */
function isWithin(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
}

/** One size of the plan: a finite number greater than 0 (D118). */
function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function checkCableRoutes(
  links: Link[],
  devices: Device[],
  rooms: Room[] | undefined,
  sockets: WallSocket[] | undefined,
): true | LabProblem {
  if (rooms === undefined || rooms.length === 0) return true;
  // The plan of the lab, as the rule of D120 reads it: the rooms, their sockets and nothing else
  // (R2-001). No device list, no links and no cast: `missingSocketBetween` asks the plan only. The
  // fibre is one more cable of the file (S132), so a saved lab whose router stands in a room with
  // no socket does not load either.
  const plan: LabPlan = { rooms, sockets: sockets ?? [] };
  const byId = new Map(devices.map((device) => [device.id, device]));
  for (const [index, link] of links.entries()) {
    const a = byId.get(link.a.deviceId);
    const b = byId.get(link.b.deviceId);
    if (!a || !b) continue;
    const room = missingSocketBetween(plan, a, b);
    if (room !== null) {
      return problem(`lab.links[${index}]`, 'cable-no-socket', { from: a.name, to: b.name, room });
    }
  }
  return true;
}

function problem(path: string, code?: ValidationMessageCode, params?: MessageParams): LabProblem {
  return { ok: false, issue: { path, code, params } };
}

function isProblem<T>(value: T | LabProblem): value is LabProblem {
  // `null` is a valid result (a lab with no router yet), so this guard is not redundant.
  return typeof value === 'object' && value !== null && (value as LabProblem).ok === false;
}

function isDeviceKind(value: string): value is DeviceKind {
  return Object.prototype.hasOwnProperty.call(CAPABILITIES, value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
