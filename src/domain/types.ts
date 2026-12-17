import type { LevelId } from './levels';

export type DeviceKind =
  | 'router'
  | 'switch'
  | 'laptop'
  | 'desktop'
  | 'phone'
  | 'repeater'
  // D86: the three devices of the house (S107). A smart TV, a console and a printer are
  // clients like the laptop: one cable socket, a radio and an address of their own.
  | 'tv'
  | 'console'
  | 'printer'
  | 'internet';

/** D145: the client kinds a placement goal may ask for. */
export type PlacedDeviceKind = 'laptop' | 'desktop' | 'phone' | 'tv' | 'console' | 'printer';

/** D145: the way a placed client must meet the network. */
export type PlacedVia = 'online' | 'wired' | 'wifi' | '5ghz';

export const PLACED_DEVICE_KINDS: readonly PlacedDeviceKind[] = [
  'laptop',
  'desktop',
  'phone',
  'tv',
  'console',
  'printer',
];

export const PLACED_VIAS: readonly PlacedVia[] = ['online', 'wired', 'wifi', '5ghz'];

export const MIN_PLACED_COUNT = 1;
export const MAX_PLACED_COUNT = 9;

export function isPlacedDeviceKind(value: string): value is PlacedDeviceKind {
  return (PLACED_DEVICE_KINDS as readonly string[]).includes(value);
}

export function isPlacedVia(value: string): value is PlacedVia {
  return (PLACED_VIAS as readonly string[]).includes(value);
}

export type AddressingMode = 'dhcp' | 'manual';

export interface Point {
  x: number;
  y: number;
}

export interface Device {
  id: string;
  kind: DeviceKind;
  name: string;
  /** Factory MAC, stable for the session. The Internet node has none. */
  mac: string | null;
  position: Point;
  ethernetEnabled: boolean;
  wifiEnabled: boolean;
  /** Only meaningful for addressable clients: the device joined the WiFi network. */
  wifiAssociated: boolean;
  addressing: AddressingMode;
  manualIp: string | null;
  manualGateway: string | null;
}

export interface PortRef {
  deviceId: string;
  portId: string;
}

export interface Link {
  id: string;
  a: PortRef;
  b: PortRef;
}

export interface RouterSettings {
  deviceId: string;
  lanIp: string;
  /** Host octets of the /24, both inclusive. */
  dhcpStart: number;
  dhcpEnd: number;
  ssid: string;
  wanIp: string | null;
}

/**
 * A wall of the plan of a lab (S120, D101): one segment in the units of the canvas, 1240×800.
 * The walls are data of a lab, never something the student edits: no action of the reducer
 * creates, moves or deletes one, and every mutation carries them untouched.
 */
export interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * A rectangle of the plan (D117), in the units of the canvas: the floor of a room, measured from
 * its top-left corner. A room is data of a lab, like a wall, and never something the student
 * creates or edits: no action of the reducer touches one.
 */
export interface RoomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One room of the plan of a lab (D117): its id comes from the data of the level, never from
 * `lab.seq`, and `floorPlans.ts` names it in the language on screen. The domain only knows where
 * it is, so the rule of the cables (D120) can tell one room from another.
 */
export interface Room {
  id: string;
  rect: RoomRect;
}

/**
 * One wall socket of the plan (D117): the point where a cable enters a room, on or near one of its
 * four walls. Like a room, it comes with the level and the student never places one (S130).
 */
export interface WallSocket {
  id: string;
  roomId: string;
  x: number;
  y: number;
}

export interface Lab {
  devices: Device[];
  links: Link[];
  router: RouterSettings | null;
  /** Monotonic counter used for ids, MAC addresses and device numbering. */
  seq: number;
  /**
   * The walls of the plan (D101), absent in every lab that has no plan: a classic challenge, the
   * free mode, the example. Only the `startLab` of a project brings them (S122).
   */
  walls?: Wall[];
  /**
   * The rooms of the house (D117), absent in every lab that has no plan, which is every lab of
   * today: a classic challenge, the free mode, the example. Without them the rule of the cables
   * between rooms (D120) does not apply and every cable behaves exactly as it always did.
   */
  rooms?: Room[];
  /**
   * The wall sockets of the house (D117), absent together with `rooms`. A socket belongs to one
   * room and stands on one of its walls; the rule of D120 only asks whether a room has one.
   */
  sockets?: WallSocket[];
  /**
   * D144: the house whose decorative plan the canvas draws and whose rooms have names. It travels
   * with the lab so a free project — no active level — keeps its floor plan and its room names.
   * Absent in every lab that has no plan, which is every classic challenge, the example and the
   * free editor.
   */
  plan?: LevelId;
}

/** Raw values a message interpolates, so the UI can build the sentence in any language. */
export type MessageParams = Record<string, string | number>;

/** Codes for the twelve rows of the diagnosis panel. */
export type DiagnosticMessageCode =
  | 'ethernet-disabled'
  | 'wifi-disabled'
  | 'not-connected'
  | 'router-wifi-off'
  | 'out-of-coverage'
  | 'dead-end-cable'
  | 'no-lease'
  | 'ip-outside-subnet'
  | 'ip-duplicate'
  | 'gateway-wrong'
  | 'router-no-wan'
  | 'router-no-wan-address';

/** Codes for the validation errors the lab operations return. */
export type ValidationMessageCode =
  | 'internet-not-addable'
  | 'router-already-exists'
  | 'too-many-devices'
  | 'name-empty'
  | 'name-too-long'
  | 'device-missing'
  | 'name-taken'
  | 'internet-not-deletable'
  | 'self-connection'
  | 'phone-no-cable'
  | 'port-missing'
  | 'port-occupied'
  | 'wan-not-router'
  | 'wan-only-internet'
  | 'internet-only-wan'
  | 'cable-missing'
  | 'no-ethernet'
  | 'no-wifi'
  | 'no-wifi-network'
  | 'out-of-coverage'
  | 'no-router-yet'
  | 'invalid-ipv4'
  | 'router-ip-broadcast'
  | 'router-ip-in-dhcp-range'
  | 'dhcp-range-outside-subnet'
  | 'dhcp-range-includes-router'
  | 'dhcp-range-inverted'
  | 'invalid-client-ipv4'
  | 'invalid-gateway'
  | 'address-not-assignable'
  /**
   * D120: a cable between two rooms that needs a wall socket one of them does not have. It is the
   * last refusal of `connectCable`, so every answer that existed before keeps its own code.
   */
  | 'cable-no-socket';

/** Every message the domain can produce, identified by a stable kebab-case code. */
export type DomainMessageCode = ValidationMessageCode | DiagnosticMessageCode;

/**
 * The six failures of importing or exporting a case (S57). These are pinned in Spanish on
 * purpose: the specification fixes the identifiers one by one, and an import error has to
 * mean the same thing in every version that still opens `v: 1`. The sentence a student
 * reads comes from the catalogue, in the active language, like every other message.
 */
export type CaseMessageCode =
  | 'formato-invalido'
  | 'version-no-soportada'
  | 'esquema-invalido'
  | 'demasiados-dispositivos'
  | 'cable-invalido'
  | 'payload-demasiado-grande';

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; code: DomainMessageCode; params?: MessageParams };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

/** `error` keeps the Spanish sentence as an internal fallback; `code` + `params` are the truth. */
export function fail<T>(code: DomainMessageCode, error: string, params?: MessageParams): Result<T> {
  return params === undefined ? { ok: false, error, code } : { ok: false, error, code, params };
}

export interface Capabilities {
  ports: string[];
  wifi: boolean;
  addressable: boolean;
  label: string;
}

export const CAPABILITIES: Record<DeviceKind, Capabilities> = {
  router: { ports: ['wan', 'lan1', 'lan2', 'lan3', 'lan4'], wifi: true, addressable: false, label: 'Router' },
  switch: { ports: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], wifi: false, addressable: false, label: 'Switch' },
  laptop: { ports: ['eth'], wifi: true, addressable: true, label: 'Laptop' },
  desktop: { ports: ['eth'], wifi: false, addressable: true, label: 'PC' },
  phone: { ports: [], wifi: true, addressable: true, label: 'Smartphone' },
  // D67: no sockets to plug and no address of its own — the leases stay the router's work — but
  // one radio, because repeating is what it does.
  repeater: { ports: [], wifi: true, addressable: false, label: 'WiFi repeater' },
  // D86: one socket and a radio each, like the laptop, so the whole client path — DHCP, the
  // WiFi join, the diagnosis, the case payload — already works for them.
  tv: { ports: ['eth'], wifi: true, addressable: true, label: 'Smart TV' },
  console: { ports: ['eth'], wifi: true, addressable: true, label: 'Console' },
  printer: { ports: ['eth'], wifi: true, addressable: true, label: 'Printer' },
  internet: { ports: ['wan'], wifi: false, addressable: false, label: 'Internet' },
};

/**
 * The words a device kind is born with, in one language (D44). The domain never reads a
 * dictionary: whoever creates a device says how its kind is called, and the catalogue is the
 * only place that knows the words (`deviceNames(lang)` in `src/i18n`).
 *
 * One of these words is not a kind: `office` is the noun a project compounds onto the name of a
 * printer so that the goal reads its own language — «Impresora-Oficina» in Spanish, "Printer-Office"
 * in English (D93). It travels here because this is the bundle of words `levelsIn(names)` already
 * receives, so the domain still spells names without reading a catalogue and the levels of each
 * language keep their own cache entry (D44).
 */
export type DeviceNames = Record<DeviceKind, string> & {
  /** D93: the office a project names a device after, in this language. */
  office: string;
};

/**
 * Every word a default name may start with, per kind and in any language the app speaks (D44).
 * The numbering looks at all of them, so a language switch never repeats a number. The i18n
 * catalogue can only use labels listed here; a test keeps both in step.
 */
export const DEFAULT_LABELS: Record<DeviceKind, readonly string[]> = {
  router: ['Router'],
  switch: ['Switch'],
  laptop: ['Laptop', 'Portátil'],
  desktop: ['PC', 'Ordenador'],
  phone: ['Smartphone', 'Móvil'],
  // D67: the label of the kind is «Repetidor WiFi» / «WiFi repeater», but its default names are
  // «Repetidor-N» / «Repeater-N», so the words a name starts with are these two.
  repeater: ['Repetidor', 'Repeater'],
  // D86: the label of the kind is also the word its devices are born with, in both languages.
  tv: ['Smart TV'],
  console: ['Console', 'Consola'],
  printer: ['Printer', 'Impresora'],
  internet: ['Internet'],
};

/**
 * The names of a lab built with no language at hand, like the domain suite: the English ones
 * the app has always used. The app itself always passes the names of the language on screen,
 * because in Spanish a laptop is born as `Portátil-1` and a phone as `Móvil-1` (D44).
 */
export const DEFAULT_DEVICE_NAMES: DeviceNames = {
  router: CAPABILITIES.router.label,
  switch: CAPABILITIES.switch.label,
  laptop: CAPABILITIES.laptop.label,
  desktop: CAPABILITIES.desktop.label,
  phone: CAPABILITIES.phone.label,
  repeater: 'Repeater',
  tv: CAPABILITIES.tv.label,
  console: CAPABILITIES.console.label,
  printer: CAPABILITIES.printer.label,
  internet: CAPABILITIES.internet.label,
  // D93: the one word of this bundle that is not a kind, spelled by the English catalogue in
  // the app and left here for the domain suite, which has no language at hand (D44).
  office: 'Office',
};

/**
 * Upper bound of user devices (S47, D29). The Internet node is always there and is not
 * counted, so this number means the same as the one in a case payload.
 */
export const MAX_DEVICES = 20;

/** Upper bound of a device name (S47), so every lab the app can build can also be exported. */
export const MAX_NAME_LENGTH = 40;

/** Upper bound of the walls of a plan (D102), so the saved lab and the case payload stay small. */
export const MAX_WALLS = 64;

/**
 * The canvas the walls are written in, in viewBox units (D102). It mirrors `CANVAS` of
 * `src/ui/geometry.ts`, which the domain may not import: a test keeps both numbers in step.
 */
export const WALL_BOUNDS = { width: 1240, height: 800 };

/**
 * Upper bound of the rooms of a plan (D118), so the saved lab and the case payload stay small.
 * A house of the app has five or six; thirty-two leaves room for a block of flats.
 */
export const MAX_ROOMS = 32;

/**
 * Upper bound of the wall sockets of a plan (D118). A room gets a few at most, and the payload of
 * a case has a byte cap, so sixty-four is generous without letting a file blow it up.
 */
export const MAX_SOCKETS = 64;

/**
 * How far from the border of its room a socket may stand (D118), in viewBox units: a little over
 * the radius of a port dot (8), so the point may sit on the line of the wall, just inside the room
 * or just outside it, and still be the socket of that wall when the plate is drawn on it.
 * `labSchema` is the only reader: a socket further away belongs to no wall and is not a socket.
 */
export const SOCKET_WALL_TOLERANCE = 12;

/**
 * The smallest side a room of a plan may have (R3-001), in viewBox units: four times the wall
 * tolerance. A room narrower than this has its whole floor within the tolerance of a wall, so the
 * middle of it would read as a wall and `socketOnWall` would accept a socket no cable can use. At
 * exactly this size the centre of the floor is two tolerances — 24 units — from its four walls, so
 * a socket in the middle is refused, as in any other room. `labSchema` is the reader: a plan with a
 * smaller room is not a plan.
 */
export const MIN_ROOM_SIDE = 4 * SOCKET_WALL_TOLERANCE;

/**
 * Side of the box of a device, in viewBox units (D119). It mirrors `DEVICE_SIZE` of
 * `src/ui/geometry.ts`, which the domain may not import, exactly like `WALL_BOUNDS` mirrors the
 * canvas: a test keeps both numbers in step. The domain needs it to read the centre of a device —
 * its position is the top-left corner of the box — and decide which room holds it.
 */
export const DEVICE_BOX = 88;
