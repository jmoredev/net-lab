import { hostOctet, isHostIp, isIpv4, networkOf } from './subnet';
import { isCovered } from './coverage';
import { missingSocketBetween } from './rooms';
import {
  CAPABILITIES,
  DEFAULT_DEVICE_NAMES,
  DEFAULT_LABELS,
  fail,
  ok,
  MAX_DEVICES,
  MAX_NAME_LENGTH,
  type AddressingMode,
  type Device,
  type DeviceKind,
  type DeviceNames,
  type Lab,
  type Link,
  type Point,
  type PortRef,
  type Result,
} from './types';

export type { AddressingMode, Device, DeviceKind, DeviceNames, Lab, Link, Point, PortRef, Result, Wall } from './types';

export const INTERNET_ID = 'internet';
export const PUBLIC_NETWORK = '203.0.113';

const DEFAULT_LAN_IP = '192.168.1.1';
const DEFAULT_DHCP_START = 2;
const DEFAULT_DHCP_END = 100;
const DEFAULT_SSID = 'Net-Lab';

export function createLab(): Lab {
  return {
    devices: [
      {
        id: INTERNET_ID,
        kind: 'internet',
        name: 'Internet',
        mac: null,
        position: { x: 0, y: 0 },
        ethernetEnabled: true,
        wifiEnabled: false,
        wifiAssociated: false,
        addressing: 'manual',
        manualIp: null,
        manualGateway: null,
      },
    ],
    links: [],
    router: null,
    seq: 1,
  };
}

export function getDevice(lab: Lab, deviceId: string): Device | undefined {
  return lab.devices.find((device) => device.id === deviceId);
}

export function portsOf(device: Device): string[] {
  return CAPABILITIES[device.kind].ports;
}

export function portIsFree(lab: Lab, deviceId: string, portId: string): boolean {
  return !lab.links.some(
    (link) =>
      (link.a.deviceId === deviceId && link.a.portId === portId) ||
      (link.b.deviceId === deviceId && link.b.portId === portId),
  );
}

export function availablePorts(lab: Lab, deviceId: string): string[] {
  const device = getDevice(lab, deviceId);
  if (!device) return [];
  return portsOf(device).filter((portId) => portIsFree(lab, deviceId, portId));
}

export function addDevice(
  lab: Lab,
  kind: DeviceKind,
  position: Point,
  names: DeviceNames = DEFAULT_DEVICE_NAMES,
): Result<Lab> {
  if (kind === 'internet') return fail('internet-not-addable', 'El nodo Internet no se puede añadir.');
  if (kind === 'router' && lab.router) return fail('router-already-exists', 'Ya hay un router en el laboratorio.');
  if (userDeviceCount(lab) >= MAX_DEVICES) {
    return fail('too-many-devices', `Un laboratorio no puede tener más de ${MAX_DEVICES} dispositivos.`, {
      max: MAX_DEVICES,
    });
  }

  const seq = lab.seq;
  const device: Device = {
    id: `d${seq}`,
    kind,
    name: defaultName(lab, kind, names),
    mac: macFor(seq),
    position,
    ethernetEnabled: portsOfKind(kind).length > 0,
    wifiEnabled: CAPABILITIES[kind].wifi,
    wifiAssociated: false,
    addressing: CAPABILITIES[kind].addressable ? 'dhcp' : 'manual',
    manualIp: null,
    manualGateway: null,
  };

  const next: Lab = {
    ...lab,
    devices: [...lab.devices, device],
    seq: seq + 1,
  };

  if (kind === 'router') {
    next.router = {
      deviceId: device.id,
      lanIp: DEFAULT_LAN_IP,
      dhcpStart: DEFAULT_DHCP_START,
      dhcpEnd: DEFAULT_DHCP_END,
      ssid: DEFAULT_SSID,
      wanIp: null,
    };
  }

  return ok(next);
}

export function renameDevice(lab: Lab, deviceId: string, rawName: string): Result<Lab> {
  const name = rawName.trim();
  if (!name) return fail('name-empty', 'El nombre no puede estar vacío.');
  if (name.length > MAX_NAME_LENGTH) {
    return fail('name-too-long', `El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`, {
      max: MAX_NAME_LENGTH,
    });
  }
  const device = getDevice(lab, deviceId);
  if (!device) return fail('device-missing', 'Ese dispositivo ya no existe.');
  const taken = lab.devices.some(
    (other) => other.id !== deviceId && other.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) return fail('name-taken', `Ya hay un dispositivo llamado ${name}.`, { name });
  return ok(replaceDevice(lab, deviceId, { ...device, name }));
}

export function deleteDevice(lab: Lab, deviceId: string): Result<Lab> {
  if (deviceId === INTERNET_ID) return fail('internet-not-deletable', 'El nodo Internet no se puede eliminar.');
  if (!getDevice(lab, deviceId)) return fail('device-missing', 'Ese dispositivo ya no existe.');

  const next: Lab = {
    ...lab,
    devices: lab.devices.filter((device) => device.id !== deviceId),
    links: lab.links.filter((link) => !touches(link, deviceId)),
    router: lab.router?.deviceId === deviceId ? null : lab.router,
  };
  return ok(next);
}

/**
 * Moves a device of the lab, keeping every cable of it possible (D121).
 *
 * A move that would leave one of its cables without a way — the device changes room and one of
 * the two rooms of that cable has no wall socket — is refused by leaving the lab exactly where it
 * was, which is what lets every caller that only wants the new lab keep working unchanged. The
 * refusal carries the code and the sentence of D120: `moveDeviceChecked` is the same operation
 * with its answer.
 */
export function moveDevice(lab: Lab, deviceId: string, position: Point): Lab {
  const moved = moveDeviceChecked(lab, deviceId, position);
  return moved.ok ? moved.value : lab;
}

/**
 * `moveDevice` with its answer: the moved lab, or the refusal of D121 with the code of D120.
 *
 * The same rule as `connectCable`, read over every cable of the device at the position it would
 * take, so no move can ever create a cable that crosses a wall with no socket. A device with no
 * cable and a device of a lab with no rooms move freely. The fibre is a cable like the others
 * (S132): moving the router of a house into a room with no socket while its WAN cable exists is
 * refused, and the room that lacks one is the one the answer names.
 */
export function moveDeviceChecked(lab: Lab, deviceId: string, position: Point): Result<Lab> {
  const device = getDevice(lab, deviceId);
  if (!device) return ok(lab);

  const moved: Device = { ...device, position };
  for (const link of lab.links) {
    if (!touches(link, deviceId)) continue;
    const otherId = link.a.deviceId === deviceId ? link.b.deviceId : link.a.deviceId;
    const other = getDevice(lab, otherId);
    if (!other) continue;

    const missing = missingSocketBetween(lab, moved, other);
    if (missing !== null) return cableNoSocket(moved, other, missing);
  }

  return ok(replaceDevice(lab, deviceId, moved));
}

export function connectCable(lab: Lab, a: PortRef, b: PortRef): Result<Lab> {
  const deviceA = getDevice(lab, a.deviceId);
  const deviceB = getDevice(lab, b.deviceId);
  if (!deviceA || !deviceB) return fail('device-missing', 'Ese dispositivo ya no existe.');
  if (a.deviceId === b.deviceId) return fail('self-connection', 'Un dispositivo no se puede conectar a sí mismo.');
  // Checked before port lookup: a phone has no Ethernet port at all, so the useful
  // answer is "use WiFi", not "that port does not exist".
  if (portsOf(deviceA).length === 0 || portsOf(deviceB).length === 0) {
    return fail('phone-no-cable', 'Un móvil no admite cable: solo se conecta por WiFi.');
  }
  if (!portsOf(deviceA).includes(a.portId) || !portsOf(deviceB).includes(b.portId)) {
    const missingPort = portsOf(deviceA).includes(a.portId) ? b.portId : a.portId;
    return fail('port-missing', 'Ese puerto no existe.', { port: missingPort });
  }
  if (!portIsFree(lab, a.deviceId, a.portId) || !portIsFree(lab, b.deviceId, b.portId)) {
    const busyPort = portIsFree(lab, a.deviceId, a.portId) ? b.portId : a.portId;
    return fail('port-occupied', 'Ese puerto ya está ocupado.', { port: busyPort });
  }
  if (a.portId === 'wan' || b.portId === 'wan') {
    const wanSide = a.portId === 'wan' ? deviceA : deviceB;
    const otherSide = a.portId === 'wan' ? deviceB : deviceA;
    if (wanSide.kind !== 'router' && wanSide.kind !== 'internet') {
      return fail('wan-not-router', 'Ese puerto WAN no pertenece a un router.');
    }
    const properlyPaired =
      (wanSide.kind === 'router' && otherSide.kind === 'internet' && otherSide.id === INTERNET_ID) ||
      (wanSide.kind === 'internet' && otherSide.kind === 'router');
    if (!properlyPaired) {
      return wanSide.kind === 'internet'
        ? fail('internet-only-wan', 'El nodo Internet solo se conecta al puerto WAN del router.')
        : fail('wan-only-internet', 'El puerto WAN solo se conecta a Internet.');
    }
  }
  // D120, last of all refusals so every answer that existed before keeps its own code: a cable
  // that changes room needs a wall socket in each of the two rooms it joins, and the fibre enters
  // through the socket of the room of the router (S132).
  const missingSocket = missingSocketBetween(lab, deviceA, deviceB);
  if (missingSocket !== null) return cableNoSocket(deviceA, deviceB, missingSocket);

  const link: Link = { id: `l${lab.seq}`, a, b };
  const next: Lab = { ...lab, links: [...lab.links, link], seq: lab.seq + 1 };
  if (isWanLink(lab, link) && next.router) {
    next.router = { ...next.router, wanIp: `${PUBLIC_NETWORK}.2` };
  }
  return ok(next);
}

export function disconnectCable(lab: Lab, linkId: string): Result<Lab> {
  const link = lab.links.find((candidate) => candidate.id === linkId);
  if (!link) return fail('cable-missing', 'Ese cable ya no existe.');
  const next: Lab = { ...lab, links: lab.links.filter((candidate) => candidate.id !== linkId) };
  if (isWanLink(lab, link) && next.router) {
    next.router = { ...next.router, wanIp: null };
  }
  return ok(next);
}

export function setEthernetEnabled(lab: Lab, deviceId: string, enabled: boolean): Result<Lab> {
  const device = getDevice(lab, deviceId);
  if (!device) return fail('device-missing', 'Ese dispositivo ya no existe.');
  if (portsOf(device).length === 0) return fail('no-ethernet', 'Este dispositivo no tiene puerto Ethernet.');
  return ok(replaceDevice(lab, deviceId, { ...device, ethernetEnabled: enabled }));
}

export function setWifiEnabled(lab: Lab, deviceId: string, enabled: boolean): Result<Lab> {
  const device = getDevice(lab, deviceId);
  if (!device) return fail('device-missing', 'Ese dispositivo ya no existe.');
  if (!CAPABILITIES[device.kind].wifi) return fail('no-wifi', 'Este dispositivo no tiene WiFi.');
  // D67: a repeater has neither a WiFi switch nor a join of its own — it is born repeating and
  // joins by standing inside the circles of the router — so this action leaves it as it was
  // instead of letting a stray flag contradict the geometry. See `repeaterUplink`.
  if (device.kind === 'repeater') return ok(lab);

  const withFlag = replaceDevice(lab, deviceId, {
    ...device,
    wifiEnabled: enabled,
    wifiAssociated: enabled ? device.wifiAssociated : false,
  });

  if (device.kind === 'router' && !enabled) {
    return ok({
      ...withFlag,
      devices: withFlag.devices.map((candidate) =>
        candidate.wifiAssociated ? { ...candidate, wifiAssociated: false } : candidate,
      ),
    });
  }
  return ok(withFlag);
}

export function connectWifi(lab: Lab, deviceId: string, associated: boolean): Result<Lab> {
  const device = getDevice(lab, deviceId);
  if (!device) return fail('device-missing', 'Ese dispositivo ya no existe.');
  if (!CAPABILITIES[device.kind].wifi) return fail('no-wifi', 'Este dispositivo no tiene WiFi.');
  // D67: the join of a repeater is derived, never remembered, so there is nothing this action
  // could write on it. It answers ok without touching the lab, which keeps every caller that
  // still offers the button from turning a repeater into a client with a stale association.
  if (device.kind === 'repeater') return ok(lab);
  if (associated) {
    const router = lab.router ? getDevice(lab, lab.router.deviceId) : undefined;
    if (!router) return fail('no-wifi-network', 'No hay ninguna red WiFi disponible.');
    if (!router.wifiEnabled) return fail('router-wifi-off', 'El WiFi del router está desactivado.');
    if (!device.wifiEnabled) return fail('wifi-disabled', 'La conexión WiFi está desactivada en este dispositivo.');
    // D64: coverage is derived from the positions, so joining from outside both circles fails
    // with its own code, after every guard that has always been checked first.
    if (!isCovered(lab, device.position)) {
      return fail('out-of-coverage', 'Este dispositivo está fuera de la cobertura WiFi.');
    }
  }
  return ok(replaceDevice(lab, deviceId, { ...device, wifiAssociated: associated }));
}

export function setRouterLanIp(lab: Lab, lanIp: string): Result<Lab> {
  if (!lab.router) return fail('no-router-yet', 'Todavía no hay ningún router en el laboratorio.');
  if (!isIpv4(lanIp)) {
    return fail('invalid-ipv4', 'Escribe una dirección IPv4 válida, por ejemplo 192.168.1.1.', { ip: lanIp });
  }
  if (!isHostIp(lanIp)) {
    return fail('router-ip-broadcast', 'La dirección del router no puede terminar en .0 ni en .255.', { ip: lanIp });
  }
  // The same invariant `setDhcpRange` enforces from the other side: a lab where the router
  // sits inside the DHCP range would hand its own address to a client. Without this guard the
  // domain could build a lab the shared validator rejects, and storage would drop it on reload.
  const host = hostOctet(lanIp);
  if (host !== null && lab.router.dhcpStart <= host && host <= lab.router.dhcpEnd) {
    return fail(
      'router-ip-in-dhcp-range',
      `La dirección del router no puede estar dentro del rango DHCP (${lab.router.dhcpStart}-${lab.router.dhcpEnd}).`,
      { start: lab.router.dhcpStart, end: lab.router.dhcpEnd },
    );
  }
  return ok({ ...lab, router: { ...lab.router, lanIp } });
}

/**
 * Why a DHCP range is not valid for the LAN address of a router, or `null` when it is (S73). This
 * is the single copy of the invariant (R2-002): `setDhcpRange` turns each answer into its own
 * error code and message, and the `router-network` goal of a level asks the same function, so
 * the editor that writes a range and the goal that requires one cannot disagree about it.
 */
export type DhcpRangeProblem =
  | 'dhcp-range-outside-subnet'
  | 'dhcp-range-includes-router'
  | 'dhcp-range-inverted';

export function dhcpRangeProblemFor(
  lanIp: string,
  start: number,
  end: number,
): DhcpRangeProblem | null {
  // The network and the broadcast address are not hosts, so a range that touches them is not a
  // range of usable addresses of that /24.
  const isHostNumber = (value: number) => Number.isInteger(value) && value >= 2 && value <= 254;
  if (!isHostNumber(start) || !isHostNumber(end)) return 'dhcp-range-outside-subnet';

  // The router cannot hand out its own address.
  const routerHost = hostOctet(lanIp);
  if (routerHost !== null && start <= routerHost && routerHost <= end) {
    return 'dhcp-range-includes-router';
  }

  if (start > end) return 'dhcp-range-inverted';
  return null;
}

/** Whether the editor would accept that range for a router on that address (S73, R2-002). */
export function dhcpRangeIsValidFor(lanIp: string, start: number, end: number): boolean {
  return dhcpRangeProblemFor(lanIp, start, end) === null;
}

export function setDhcpRange(lab: Lab, start: number, end: number): Result<Lab> {
  if (!lab.router) return fail('no-router-yet', 'Todavía no hay ningún router en el laboratorio.');
  const rawNetwork = networkOf(lab.router.lanIp);
  const network = rawNetwork ?? 'la subred del router';

  // Each rule of the shared invariant keeps its own error code and message here: they are the
  // public answer of this mutator, and the level goals read the same rules without them (R2-002).
  switch (dhcpRangeProblemFor(lab.router.lanIp, start, end)) {
    case 'dhcp-range-outside-subnet':
      return fail(
        'dhcp-range-outside-subnet',
        `El rango debe estar dentro de la subred ${network}.`,
        rawNetwork === null ? undefined : { network: rawNetwork, start, end },
      );
    case 'dhcp-range-includes-router':
      return fail(
        'dhcp-range-includes-router',
        `El rango no puede incluir la dirección del router (${lab.router.lanIp}).`,
        { routerIp: lab.router.lanIp, start, end },
      );
    case 'dhcp-range-inverted':
      return fail('dhcp-range-inverted', 'La dirección final debe ser mayor o igual que la inicial.', { start, end });
    case null:
      return ok({ ...lab, router: { ...lab.router, dhcpStart: start, dhcpEnd: end } });
  }
}

export interface AddressingPatch {
  mode: AddressingMode;
  manualIp?: string | null;
  manualGateway?: string | null;
}

export function setAddressing(lab: Lab, deviceId: string, patch: AddressingPatch): Result<Lab> {
  const device = getDevice(lab, deviceId);
  if (!device) return fail('device-missing', 'Ese dispositivo ya no existe.');
  if (!CAPABILITIES[device.kind].addressable) {
    return fail('address-not-assignable', 'Este dispositivo no tiene dirección IP.');
  }

  const manualIp = patch.manualIp ?? null;
  const manualGateway = patch.manualGateway ?? null;
  if (manualIp !== null && !isIpv4(manualIp)) {
    return fail('invalid-client-ipv4', 'Escribe una dirección IPv4 válida, por ejemplo 192.168.1.20.', {
      ip: manualIp,
    });
  }
  if (manualGateway !== null && !isIpv4(manualGateway)) {
    return fail('invalid-gateway', 'Escribe una puerta de enlace válida, por ejemplo 192.168.1.1.', {
      gateway: manualGateway,
    });
  }

  return ok(
    replaceDevice(lab, deviceId, {
      ...device,
      addressing: patch.mode,
      manualIp,
      manualGateway,
    }),
  );
}

/**
 * The name a device of `kind` is born with (S25, D44): the label of its kind in the language
 * it is being created in, with the lowest free number, as it always was.
 *
 * A number is taken when any device already wears `<label>-<n>` (case-insensitive, like
 * `renameDevice` compares) for any default label of the kind in any language: a lab holding
 * `Portátil-1` and `Portátil-2` gives the next English laptop `Laptop-3`, so a language
 * switch never repeats a number. Inside one language nothing changes: a deleted device's
 * number comes back and a hand-written name only blocks the exact name it wears.
 */
function defaultName(lab: Lab, kind: DeviceKind, names: DeviceNames): string {
  const label = names[kind];
  if (kind === 'router') return label;

  const labels = new Set([label, ...DEFAULT_LABELS[kind]].map((word) => word.toLowerCase()));
  const worn = new Set(lab.devices.map((device) => device.name.toLowerCase()));
  const taken = (n: number) => [...labels].some((word) => worn.has(`${word}-${n}`));
  let n = 1;
  while (taken(n)) n += 1;
  return `${label}-${n}`;
}

/**
 * The factory MAC of the device created with `seq` (S61). The case payload does not carry
 * MACs, so the import derives them from the rebuilt counter instead of storing them.
 */
export function macFor(seq: number): string {
  const hex = (value: number) => value.toString(16).toUpperCase().padStart(2, '0');
  return `02:00:5E:${hex((seq >> 16) & 0xff)}:${hex((seq >> 8) & 0xff)}:${hex(seq & 0xff)}`;
}

function portsOfKind(kind: DeviceKind): string[] {
  return CAPABILITIES[kind].ports;
}

function userDeviceCount(lab: Lab): number {
  return lab.devices.filter((device) => device.kind !== 'internet').length;
}

function replaceDevice(lab: Lab, deviceId: string, device: Device): Lab {
  return {
    ...lab,
    devices: lab.devices.map((candidate) => (candidate.id === deviceId ? device : candidate)),
  };
}

function touches(link: Link, deviceId: string): boolean {
  return link.a.deviceId === deviceId || link.b.deviceId === deviceId;
}

/**
 * The refusal of D120: the room without a socket, with the Spanish sentence as the internal
 * fallback.
 *
 * `params.room` is data, never text: the id of the room that has no socket, or `OUTSIDE_ROOMS`
 * when the space that lacks one is outside every room. A room is named in the catalogue of the
 * language on screen (`floorPlans.ts`, `room.*`), which the domain may not read (D44), so the
 * interface maps the id onto its name before it interpolates the sentence. The fallback here says
 * «esa habitación» — "that room" — because the domain cannot do better and the sentence has to
 * read as Spanish even then.
 */
function cableNoSocket(a: Device, b: Device, room: string): Result<Lab> {
  return fail(
    'cable-no-socket',
    `No se puede pasar el cable de ${a.name} a ${b.name}: esa habitación no tiene toma de pared. Conéctalo por WiFi.`,
    { from: a.name, to: b.name, room },
  );
}

export function isWanLink(lab: Lab, link: Link): boolean {
  const ids = [link.a.deviceId, link.b.deviceId];
  return ids.includes(INTERNET_ID) && lab.router !== null && ids.includes(lab.router.deviceId);
}
