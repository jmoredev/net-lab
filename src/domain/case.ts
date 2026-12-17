import type { WifiBand } from './coverage';
import { INTERNET_ID, createLab, macFor, type Lab } from './lab';
import { validateLab, type LabIssue } from './labSchema';
import { isProjectLevelId, type LevelId, type MaterialLimit } from './levels';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  MAX_MISSION_MATERIAL,
  MIN_MISSION_MATERIAL,
  goalAcceptsDevice,
  isMissionGoalKind,
  type Mission,
  type MissionGoal,
  type MissionGoalKind,
} from './mission';
import {
  CAPABILITIES,
  MAX_DEVICES,
  MAX_NAME_LENGTH,
  MAX_PLACED_COUNT,
  MIN_PLACED_COUNT,
  isPlacedDeviceKind,
  isPlacedVia,
  type AddressingMode,
  type CaseMessageCode,
  type Device,
  type DeviceKind,
  type DomainMessageCode,
  type Link,
  type MessageParams,
  type PlacedDeviceKind,
  type PlacedVia,
  type PortRef,
  type Room,
  type RouterSettings,
  type Wall,
  type WallSocket,
} from './types';

/**
 * The case codec (S43–S48, S57, S59, S61): the text form of a lab, and back.
 *
 * `encodeCase` writes a payload, `decodeCase` reads one and rebuilds a `Lab` the rest of the
 * app can use as if the student had built it by hand. The rules that decide whether a lab
 * is valid live in `src/domain/labSchema.ts` (S60) and are not repeated here: the codec only
 * maps the payload onto the domain and applies the caps of S47.
 *
 * D128: the payload also carries an optional `mision` block, the goals a teacher's case asks for.
 * It is read here like every other block, and written only when the case really has a mission, so
 * a case of today is byte for byte the case of today and an older build — which ignores the block
 * — opens a mission as a plain lab.
 *
 * Nothing in this module throws. Every failure is a `CaseFailure` with one of the six stable
 * codes of S57, so the interface can translate it and the current lab stays untouched.
 */

/** The optional metadata of a case: user data, never translatable text (S62). */
export interface CaseMeta {
  titulo: string;
  consigna: string;
  autor: string;
}

/**
 * A student's solution of a mission (S147, D139): who hands it in. The lab and the mission of the
 * case are the solution and the task; the submission only names the student, so the teacher's app
 * can tell a solution from a new mission when it opens the link.
 */
export interface Submission {
  student: string;
}

/**
 * What a caller hands to `encodeCase` (D128): a lab, its metadata, and the mission of a teacher's
 * case. The mission is optional here because most cases carry none — a link without metadata and
 * a lab built by the student are two of them — so a caller that has no mission says nothing.
 */
export interface CaseInput {
  /** `null` when the case has no title, brief or author (S51): a link without metadata. */
  meta: CaseMeta | null;
  lab: Lab;
  /** The mission of the case, or `null` when it asks for nothing (D128). */
  mission?: Mission | null;
  /** The student who hands the case in (D139). Only a case with a mission may carry one. */
  submission?: Submission | null;
}

/**
 * What `decodeCase` returns: `mission` is always there, a `Mission` or `null`, so whoever reads a
 * case never has to ask whether the field was written (D128).
 */
export interface CaseData extends CaseInput {
  mission: Mission | null;
  submission: Submission | null;
}

export interface CaseFailure {
  code: CaseMessageCode;
  params?: MessageParams;
  /** Only for `cable-invalido`: the domain message that explains it, so the UI translates it. */
  detail?: { code: DomainMessageCode; params?: MessageParams };
}

/** The payload version of every case without a plan or a placement goal (S44). */
export const CASE_VERSION = 1;

/** D146: the payload version of a case that carries `casa` or a placement goal. */
export const CASE_VERSION_PLAN = 2;

/** Cap of the raw `#c=` string, measured before any base64 work (S47). */
export const MAX_CASE_TEXT = 24_000;

/** Cap of the decoded payload in UTF-8 bytes (S47). */
export const MAX_CASE_BYTES = 16_384;

/**
 * Cap of the indented `.json` document in UTF-8 bytes (S50, S53).
 *
 * The document is a pretty-printed rendering of a payload that is already capped by
 * `MAX_CASE_BYTES`, and pretty JSON is always bigger than the compact form, so its ceiling is
 * proportional — twice the link text — instead of the payload's own. A legal lab must always be
 * importable from the file it just downloaded, whatever the rendering costs (S49, S50).
 */
export const MAX_CASE_DOCUMENT_TEXT = 2 * MAX_CASE_TEXT;

export const MAX_CASE_TITLE = 80;
export const MAX_CASE_BRIEF = 500;
export const MAX_CASE_AUTHOR = 60;

export type EncodeResult = { ok: true; payload: string; json: string } | { ok: false; failure: CaseFailure };

export type DecodeResult = { ok: true; data: CaseData } | { ok: false; failure: CaseFailure };

const CASE_MARKER = '#c=';
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;
/** Bytes per `btoa` chunk: `String.fromCharCode(...bytes)` over a big array blows the stack (S48). */
const CHUNK = 8192;
const INTERNET_END = 'internet';

/** A device kind that travels in `dispositivos`: the Internet node is implicit (S46, D28). */
type UserKind = Exclude<DeviceKind, 'internet'>;

/* ------------------------------------------------------------------------------------
 * Payload (v1), exactly as the schema of the specification shows it
 * ---------------------------------------------------------------------------------- */

interface PayloadAddress {
  ip: string | null;
  gw: string | null;
}

interface PayloadDevice {
  k: UserKind;
  n: string;
  x: number;
  y: number;
  eth: boolean;
  wifi: boolean;
  asoc: boolean;
  ip?: PayloadAddress;
}

interface PayloadRouter {
  lanIp: string;
  wanIp?: string;
  ssid: string;
  dhcp: { desde: number; hasta: number };
}

/** A cable end: the index in `dispositivos`, or the string `"internet"` (S46). */
type PayloadEnd = [number | typeof INTERNET_END, string];

interface PayloadCable {
  a: PayloadEnd;
  b: PayloadEnd;
}

/**
 * A wall of the plan (D102), as the four coordinates of its segment: `[x1, y1, x2, y2]`. Tuples
 * keep the payload small — the case has a byte cap and a wall is four numbers, nothing more —
 * and the letters of a plan read the same in either language, like `cables` and `dispositivos`.
 */
type PayloadWall = [number, number, number, number];

/**
 * A room of the plan (D118): its id and its floor as `[x, y, ancho, alto]`, in the units of the
 * canvas. The tuple of the walls again, in the same order the rectangle is built in.
 */
interface PayloadRoom {
  id: string;
  rect: PayloadWall;
}

/**
 * A wall socket of the plan (D118): the room it belongs to (`hab`, short for habitación) and the
 * point where it stands on one of its walls.
 */
interface PayloadSocket {
  id: string;
  hab: string;
  x: number;
  y: number;
}

interface PayloadLab {
  router?: PayloadRouter;
  dispositivos: PayloadDevice[];
  cables: PayloadCable[];
  /** Absent while the lab has no plan, which is every lab a classic challenge starts (D101). */
  paredes?: PayloadWall[];
  /** Absent while the lab has no plan of its own (D117): every lab of today. */
  habitaciones?: PayloadRoom[];
  /** Absent together with `habitaciones` (D117). */
  tomas?: PayloadSocket[];
}

/** The device-named kinds of a mission, the ones that point at a device in `dispositivos`. */
type DeviceGoalKind = Exclude<MissionGoalKind, 'placed'>;

/**
 * One goal of a mission that names a device (D128). `k` is the kind and `d` the index of the
 * device in `dispositivos`, the same index `cables` and `tomas` use; `banda` and `n` are the extra
 * datum the kind asks for.
 */
interface PayloadDeviceGoal {
  k: DeviceGoalKind;
  d: number;
  banda?: WifiBand;
  n?: string;
}

/** D146: one placement goal, written as `equipo` with its kind, room, via and count. */
interface PayloadPlacedGoal {
  k: 'equipo';
  tipo: PlacedDeviceKind;
  hab: string;
  via: PlacedVia;
  n: number;
}

type PayloadMissionGoal = PayloadDeviceGoal | PayloadPlacedGoal;

/** The cap of material of a mission (D128): free switches and free repeaters, both required. */
interface PayloadMaterial {
  switch: number;
  repetidor: number;
}

/**
 * The mission of a teacher's case (D128), an optional block of the payload. `fijos` are the
 * indexes of the devices the student may not move, like the ones a project locks (D84).
 */
interface PayloadMission {
  objetivos: PayloadMissionGoal[];
  diseno?: PayloadMissionGoal[];
  material?: PayloadMaterial;
  fijos?: number[];
}

/**
 * The same mission block as the stored case keeps it (D130), with one difference: a goal and a
 * fixed device name their device by its id and not by its index in `dispositivos`. The lab stored
 * next to the case keeps its ids while the order of the payload may change — a device deleted
 * before the reload closes the gap — so an index would point at another device and an id cannot.
 * D146: a placement goal has no device to name and keeps the same `equipo` block as the payload.
 */
interface StoredDeviceGoal {
  k: DeviceGoalKind;
  d: string;
  banda?: WifiBand;
  n?: string;
}

export type StoredMissionGoal = StoredDeviceGoal | PayloadPlacedGoal;

export interface StoredMission {
  objetivos: StoredMissionGoal[];
  diseno?: StoredMissionGoal[];
  material?: PayloadMaterial;
  fijos?: string[];
}

interface Payload {
  v: number;
  caso?: CaseMeta;
  lab: PayloadLab;
  /** D146: the house whose plan travels with the lab; absent in every case without one. */
  casa?: LevelId;
  /** Absent in every case that asks for nothing, which is every case without a mission (D128). */
  mision?: PayloadMission;
  /** Absent in every case that is not a student's solution of a mission (D139). */
  entrega?: PayloadSubmission;
}

/** The `entrega` block (D139): the name of the student who hands the mission in. */
interface PayloadSubmission {
  alumno: string;
}

/* ------------------------------------------------------------------------------------
 * Encoding
 * ---------------------------------------------------------------------------------- */

/**
 * Turns a lab into the string that travels in `#c=` (S43, S59) and into the document the `.json`
 * download carries (S50).
 *
 * The payload is validated with the same reader that handles an import before it is written,
 * so the export can never emit something the import would refuse. The same `CaseData` always
 * produces the same two strings: same field order, no timestamps, nothing of the UI. The link
 * carries the compact form because every byte costs a URL character; the file is indented
 * because someone may open it, read it or fix a typo in it.
 */
export function encodeCase(value: CaseInput): EncodeResult {
  const built = toPayload(value);
  if (!built.ok) return built;

  const checked = readCase(built.value);
  if (!checked.ok) return checked;

  const compact = new TextEncoder().encode(JSON.stringify(built.value));
  const json = JSON.stringify(built.value, null, 2);
  const payload = toBase64Url(compact);

  if (payload.length > MAX_CASE_TEXT) return tooLarge(payload.length, MAX_CASE_TEXT);
  if (compact.length > MAX_CASE_BYTES) return tooLarge(compact.length, MAX_CASE_BYTES);

  return { ok: true, payload, json };
}

function toPayload(value: CaseInput): { ok: true; value: Payload } | { ok: false; failure: CaseFailure } {
  const devices = value.lab.devices.filter((device) => device.kind !== 'internet');
  const indexById = new Map(devices.map((device, index) => [device.id, index]));

  const cables: PayloadCable[] = [];
  for (const [index, link] of value.lab.links.entries()) {
    const a = toPayloadEnd(link.a, indexById);
    const b = toPayloadEnd(link.b, indexById);
    // A link to a device that is not in the payload would be written as an Internet end, which
    // is a different lab: it is a broken lab, not something to export silently (S49).
    if (a === null || b === null) return invalid(`cables[${index}]`);
    cables.push({ a, b });
  }

  const router: { router?: PayloadRouter } =
    value.lab.router === null ? {} : { router: toPayloadRouter(value.lab.router) };

  // D128: a case with no mission writes no block at all, so its payload is the payload of today.
  const mission = value.mission ?? null;
  let mision: PayloadMission | undefined;
  if (mission !== null) {
    const built = toPayloadMission(mission, indexById);
    if (!built.ok) return built;
    mision = built.value;
  }

  // D139: a submission is written as it is; the reader that `encodeCase` runs next is the one that
  // refuses a submission with no mission, a blank name or one over the cap.
  const submission = value.submission ?? null;
  const entrega: PayloadSubmission | undefined =
    submission === null ? undefined : { alumno: submission.student };

  return {
    ok: true,
    value: {
      v: caseVersion(value.lab, mission),
      ...(value.meta === null ? {} : { caso: toCaseMeta(value.meta) }),
      lab: {
        ...router,
        dispositivos: devices.map(toPayloadDevice),
        cables,
        ...(value.lab.walls === undefined ? {} : { paredes: toPayloadWalls(value.lab.walls) }),
        ...(value.lab.rooms === undefined ? {} : { habitaciones: value.lab.rooms.map(toPayloadRoom) }),
        ...(value.lab.sockets === undefined ? {} : { tomas: value.lab.sockets.map(toPayloadSocket) }),
      },
      ...(value.lab.plan === undefined ? {} : { casa: value.lab.plan }),
      ...(mision === undefined ? {} : { mision }),
      ...(entrega === undefined ? {} : { entrega }),
    },
  };
}

/**
 * D146: version 2 only when the case uses the plan or a placement goal; every other case keeps
 * version 1 byte for byte.
 */
function caseVersion(lab: Lab, mission: Mission | null): number {
  const hasPlan = lab.plan !== undefined;
  const hasPlaced =
    mission !== null &&
    [...mission.goals, ...mission.designGoals].some((goal) => goal.kind === 'placed');
  return hasPlan || hasPlaced ? CASE_VERSION_PLAN : CASE_VERSION;
}

/**
 * Writes the mission of a case (D128): every goal names its device by its index in `dispositivos`,
 * and the optional parts travel only when the mission really has them. The block is read back by
 * `encodeCase` like the rest of the payload, so the limits and the rules of D131 are the reader's
 * and never a second copy here: this function only maps the domain onto the payload.
 */
function toPayloadMission(
  mission: Mission,
  indexById: Map<string, number>,
): { ok: true; value: PayloadMission } | { ok: false; failure: CaseFailure } {
  const objetivos = toPayloadGoals(mission.goals, 'goals', indexById);
  if (!objetivos.ok) return objetivos;
  const diseno = toPayloadGoals(mission.designGoals, 'designGoals', indexById);
  if (!diseno.ok) return diseno;

  const fijos: number[] = [];
  for (const [index, deviceId] of mission.lockedIds.entries()) {
    const position = indexById.get(deviceId);
    // The Internet node and a device the lab does not have cannot be locked, because neither of
    // them travels in `dispositivos`.
    if (position === undefined) return invalidMission(`mission.lockedIds[${index}]`);
    fijos.push(position);
  }

  const material = mission.materialLimit;
  return {
    ok: true,
    value: {
      objetivos: objetivos.value,
      ...(diseno.value.length === 0 ? {} : { diseno: diseno.value }),
      ...(material === undefined
        ? {}
        : { material: { switch: material.switch, repetidor: material.repeater } }),
      ...(fijos.length === 0 ? {} : { fijos }),
    },
  };
}

function toPayloadGoals(
  goals: readonly MissionGoal[],
  list: 'goals' | 'designGoals',
  indexById: Map<string, number>,
): { ok: true; value: PayloadMissionGoal[] } | { ok: false; failure: CaseFailure } {
  const payload: PayloadMissionGoal[] = [];
  for (const [index, goal] of goals.entries()) {
    if (goal.kind === 'placed') {
      payload.push(placedGoalBlock(goal));
      continue;
    }
    const position = indexById.get(goal.deviceId);
    if (position === undefined) return invalidMission(`mission.${list}[${index}].deviceId`);
    payload.push(goalBlock(goal, position));
  }
  return { ok: true, value: payload };
}

/**
 * One goal of the block, with the datum its kind asks for (D128): the kind and the device always
 * travel and `banda` and `n` only when the kind has them. The payload and the stored case share it,
 * so the two can never spell a goal differently.
 */
function goalBlock<D>(
  goal: Exclude<MissionGoal, { kind: 'placed' }>,
  d: D,
): { k: DeviceGoalKind; d: D; banda?: WifiBand; n?: string } {
  if (goal.kind === 'band-is') return { k: goal.kind, d, banda: goal.band };
  if (goal.kind === 'device-named') return { k: goal.kind, d, n: goal.name };
  return { k: goal.kind, d };
}

/** D146: one placement goal, in the `equipo` block the payload and the stored case share. */
function placedGoalBlock(goal: Extract<MissionGoal, { kind: 'placed' }>): PayloadPlacedGoal {
  return { k: 'equipo', tipo: goal.deviceKind, hab: goal.roomId, via: goal.via, n: goal.count };
}

/**
 * Writes the mission of the stored case (D130), in the vocabulary of the payload and naming each
 * device by id. It is the block `readStoredMission` reads, and the same `goalBlock` the payload
 * writer uses, so the two vocabularies cannot drift apart.
 */
export function writeStoredMission(mission: Mission): StoredMission {
  const material = mission.materialLimit;
  const block = (goal: MissionGoal): StoredMissionGoal =>
    goal.kind === 'placed' ? placedGoalBlock(goal) : goalBlock(goal, goal.deviceId);
  return {
    objetivos: mission.goals.map(block),
    ...(mission.designGoals.length === 0 ? {} : { diseno: mission.designGoals.map(block) }),
    ...(material === undefined
      ? {}
      : { material: { switch: material.switch, repetidor: material.repeater } }),
    ...(mission.lockedIds.length === 0 ? {} : { fijos: [...mission.lockedIds] }),
  };
}

/**
 * Reads the mission of a stored case (D130) against the lab it travels with: `null` on any doubt,
 * which for the stored case means "this case has no mission". The rules are the ones of the payload
 * — the kinds, the caps, the material and D131 — over the lab it travels with, and it outlives the
 * devices it talks about: a goal whose device the student deleted stays as it is, and reads unmet.
 */
export function readStoredMission(value: unknown, lab: Lab): Mission | null {
  const read = readMissionBlock(value, byDeviceId(lab), roomIdsOf(lab.rooms));
  return read.ok ? read.value : null;
}

function toPayloadWalls(walls: readonly Wall[]): PayloadWall[] {
  return walls.map(({ x1, y1, x2, y2 }) => [x1, y1, x2, y2]);
}

function toPayloadRoom(room: Room): PayloadRoom {
  const { x, y, width, height } = room.rect;
  return { id: room.id, rect: [x, y, width, height] };
}

function toPayloadSocket(socket: WallSocket): PayloadSocket {
  return { id: socket.id, hab: socket.roomId, x: socket.x, y: socket.y };
}

function toCaseMeta(meta: CaseMeta): CaseMeta {
  return { titulo: meta.titulo, consigna: meta.consigna, autor: meta.autor };
}

function toPayloadDevice(device: Device): PayloadDevice {
  const payload: PayloadDevice = {
    k: device.kind as UserKind,
    n: device.name,
    x: device.position.x,
    y: device.position.y,
    eth: device.ethernetEnabled,
    wifi: device.wifiEnabled,
    asoc: device.wifiAssociated,
  };
  // The mode is derived from the presence of `ip` (D27). A device that cannot hold an address
  // is `manual` by construction and has nothing to say, so it only travels when it really has
  // an address: that is why the router of the schema sample carries no `ip` block.
  const addressable = CAPABILITIES[device.kind].addressable;
  const hasAddress = device.manualIp !== null || device.manualGateway !== null;
  if (device.addressing === 'manual' && (addressable || hasAddress)) {
    payload.ip = { ip: device.manualIp, gw: device.manualGateway };
  }
  return payload;
}

function toPayloadRouter(router: RouterSettings): PayloadRouter {
  return {
    lanIp: router.lanIp,
    ...(router.wanIp === null ? {} : { wanIp: router.wanIp }),
    ssid: router.ssid,
    dhcp: { desde: router.dhcpStart, hasta: router.dhcpEnd },
  };
}

function toPayloadEnd(ref: PortRef, indexById: Map<string, number>): PayloadEnd | null {
  if (ref.deviceId === INTERNET_ID) return [INTERNET_END, ref.portId];
  const index = indexById.get(ref.deviceId);
  return index === undefined ? null : [index, ref.portId];
}

/* ------------------------------------------------------------------------------------
 * Decoding
 * ---------------------------------------------------------------------------------- */

/**
 * Reads a case from what a student pasted (S53): a full URL, a bare `#c=` fragment or a bare
 * code. The order of the checks is part of the contract, because it is what makes the failure
 * code predictable: shape of the text, size of the text, base64, UTF-8, JSON, version, schema.
 */
export function decodeCase(text: string): DecodeResult {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (trimmed === '') return failure('formato-invalido');

  const marker = trimmed.indexOf(CASE_MARKER);
  const code = (marker === -1 ? trimmed : trimmed.slice(marker + CASE_MARKER.length)).trim();

  // Measured before decoding: a 10 MB fragment pasted by a third party is not fed to `atob` (S47).
  if (code.length > MAX_CASE_TEXT) return tooLarge(code.length, MAX_CASE_TEXT);

  // A downloaded `.json` is a document, not a code: it goes straight to the reader (S50, R6).
  if (code.startsWith('{')) {
    const bytes = new TextEncoder().encode(code).length;
    if (bytes > MAX_CASE_DOCUMENT_TEXT) return tooLarge(bytes, MAX_CASE_DOCUMENT_TEXT);

    let document: unknown;
    try {
      document = JSON.parse(code);
    } catch {
      return failure('formato-invalido');
    }
    const read = readCase(document);
    return read.ok ? { ok: true, data: read.value } : read;
  }

  if (!BASE64URL.test(code)) return failure('formato-invalido');

  const bytes = fromBase64Url(code);
  if (bytes === null) return failure('formato-invalido');
  if (bytes.length > MAX_CASE_BYTES) return tooLarge(bytes.length, MAX_CASE_BYTES);

  let json: string;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return failure('formato-invalido');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return failure('formato-invalido');
  }

  const read = readCase(parsed);
  return read.ok ? { ok: true, data: read.value } : read;
}

/**
 * Validates a payload object and rebuilds the lab (S45, S46, S61). Shared with `encodeCase`,
 * so the two directions can never disagree about what a valid payload is.
 */
function readCase(value: unknown): Read<CaseData> {
  // Not a case at all: there is no version to talk about, so this is a shape failure and not
  // `version-no-soportada`, which is reserved for a payload that parsed but is not ours (S44).
  if (!isRecord(value)) return failure('formato-invalido');
  const payload = value;

  // `v` comes first (S44): nothing else is interpreted until the version is understood. D146
  // accepts both version 1 and the version 2 that carries the plan and the placement goals.
  const version = payload.v;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    (version !== CASE_VERSION && version !== CASE_VERSION_PLAN)
  ) {
    return failure('version-no-soportada', { v: versionLabel(version) });
  }

  const meta = readMeta(payload.caso);
  if (!meta.ok) return meta;

  const rawLab = payload.lab;
  if (!isRecord(rawLab)) return invalid('lab');

  const rawDevices = rawLab.dispositivos;
  if (!Array.isArray(rawDevices)) return invalid('dispositivos');
  if (rawDevices.length > MAX_DEVICES) {
    // The cap travels with the failure so the catalogue interpolates it instead of inventing one (S47, S57).
    return failure('demasiados-dispositivos', { n: rawDevices.length, max: MAX_DEVICES });
  }

  // The Internet node is implicit: it is rebuilt from the domain so it keeps its fixed id
  // and never a MAC. Regenerating it would fire `router-no-wan` in every imported case (S46).
  const devices: Device[] = [internetNode()];
  for (const [index, raw] of rawDevices.entries()) {
    const device = readDevice(raw, index);
    if (!device.ok) return device;
    devices.push(device.value);
  }

  const draft = readRouter(rawLab.router);
  if (!draft.ok) return draft;

  const cables = readCables(rawLab.cables, rawDevices.length);
  if (!cables.ok) return cables;
  const links = cables.value;

  const routerDevice = devices.find((device) => device.kind === 'router');
  if (draft.value !== null && routerDevice === undefined) return invalid('router');
  const router: RouterSettings | null =
    draft.value === null || routerDevice === undefined ? null : { deviceId: routerDevice.id, ...draft.value };

  // The walls are rebuilt before the lab is judged, so a plan and a lab go through the same
  // validator (D102).
  const walls = readWalls(rawLab.paredes);
  if (!walls.ok) return walls;

  // D118: the rooms and their sockets, also before the lab is judged, so the limits, the bounds
  // and the wall of each socket are the shared rules of `labSchema` and not a second copy here.
  const rooms = readRooms(rawLab.habitaciones);
  if (!rooms.ok) return rooms;
  const sockets = readSockets(rawLab.tomas);
  if (!sockets.ok) return sockets;

  // D146: the house of the plan, refused as `esquema-invalido` when it is not one of the five.
  const plan = readCasa(payload.casa);
  if (!plan.ok) return plan;

  // D128: the mission, after every block that already existed, so a case with no mission and a
  // mistake in its lab fails exactly as it did before this block was added. It reads the devices
  // of the payload because D131 asks about their kinds and because a goal names them by index;
  // D146 also reads the rooms so a placement goal names one of the lab.
  const mission = readMission(payload.mision, devices, rooms.value);
  if (!mission.ok) return mission;

  // `devices` carries the Internet node, so the user count is one less; ids and MACs are
  // derived from the payload order and the counter ends after the last cable (S61).
  const count = devices.length - 1;
  const candidate: Lab = {
    devices,
    links,
    router,
    seq: count + links.length + 1,
    ...(walls.value === undefined ? {} : { walls: walls.value }),
    ...(rooms.value === undefined ? {} : { rooms: rooms.value }),
    ...(sockets.value === undefined ? {} : { sockets: sockets.value }),
    ...(plan.value === undefined ? {} : { plan: plan.value }),
  };

  // One validator for the whole lab (S60): its issues come back with the path of the field.
  const validated = validateLab(candidate);
  if (!validated.ok) return fromIssue(validated.issue);

  // D139: the submission last of all, and only on top of a mission: a solution of nothing is not a
  // case anybody wrote, so it is a broken payload and not a case with the block left out.
  const submission = readSubmissionBlock(payload.entrega);
  if (!submission.ok) return submission;
  if (submission.value !== null && mission.value === null) return invalid('entrega');

  return {
    ok: true,
    value: {
      meta: meta.value,
      lab: validated.lab,
      mission: mission.value,
      submission: submission.value,
    },
  };
}

/**
 * Reads the `casa` of a payload (D146): absent is a lab without a plan; anything else must be the
 * id of one of the five houses of «Proyectos», or the case is `esquema-invalido`.
 */
function readCasa(value: unknown): Read<LevelId | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value === 'string' && isProjectLevelId(value)) return { ok: true, value };
  return invalid('casa');
}

/** The room ids of a lab, for the placement goals of D146. */
function roomIdsOf(rooms: readonly Room[] | undefined): Set<string> {
  return new Set((rooms ?? []).map((room) => room.id));
}

/**
 * Reads the `entrega` block of a payload (D139): absent or `null` is no submission; anything else
 * must be an object whose `alumno` is a name that says something and fits the cap of `autor`.
 */
function readSubmissionBlock(value: unknown): Read<Submission | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!isRecord(value)) return invalid('entrega');
  const { alumno } = value;
  if (typeof alumno !== 'string' || alumno.trim() === '' || alumno.length > MAX_CASE_AUTHOR) {
    return invalid('entrega.alumno');
  }
  return { ok: true, value: { student: alumno } };
}

/**
 * Reads a stored `entrega` block with the rules of the payload (D140), or `null` when there is none
 * or it cannot be read: the stored case drops an unreadable submission instead of the whole case.
 */
export function readSubmission(value: unknown): Submission | null {
  const result = readSubmissionBlock(value);
  return result.ok ? result.value : null;
}

/**
 * Reads the `mision` block of a payload (D128): the goals, the optional design goals, the optional
 * cap of material and the optional list of locked devices. Absent means `null`, which is every case
 * of today.
 *
 * A mission with no goal is refused: the extras of S139 only exist on top of a mission (D133), so an
 * empty `objetivos` is not a mission that asks for nothing but a payload that says nothing, and the
 * writer is expected to hand over `null` instead. The same refusal is what makes `encodeCase`
 * reject an empty mission rather than dropping it.
 */
function readMission(value: unknown, devices: Device[], rooms: Room[] | undefined): Read<Mission | null> {
  return readMissionBlock(value, byPayloadIndex(devices), roomIdsOf(rooms));
}

/**
 * How a goal block names the device it talks about (D128, D130): its index in `dispositivos` when the
 * block comes from a payload, its id when it comes from the stored case. Everything else about a
 * mission — the kinds, the caps, the rules of D131 — is read once, here, for both vocabularies, and
 * a payload never resolves to a `MissingDevice`: an index with no device is a broken payload.
 */
type DeviceLookup = (raw: unknown) => Device | MissingDevice | undefined;

/** A device the stored case names and the lab no longer has (D130): the goal keeps it, unmet. */
type MissingDevice = { id: string };

/** Index 0 of `dispositivos` is the first user device: the Internet node is implicit (S46). */
function byPayloadIndex(devices: Device[]): DeviceLookup {
  return (raw) => {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) return undefined;
    return devices[raw + 1];
  };
}

/** The ids the domain gives a rebuilt lab: `d1`, `d2`… in the order the payload lists them (S61). */
function byDeviceId(lab: Lab): DeviceLookup {
  return (raw) => {
    if (typeof raw !== 'string' || raw === '') return undefined;
    return lab.devices.find((device) => device.id === raw) ?? { id: raw };
  };
}

function readMissionBlock(
  value: unknown,
  lookup: DeviceLookup,
  roomIds: ReadonlySet<string>,
): Read<Mission | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!isRecord(value)) return invalidMission('mission');

  const goals = readMissionGoals(value.objetivos, 'goals', MAX_MISSION_GOALS, lookup, roomIds, true);
  if (!goals.ok) return goals;
  const designGoals = readMissionGoals(
    value.diseno,
    'designGoals',
    MAX_MISSION_DESIGN_GOALS,
    lookup,
    roomIds,
    false,
  );
  if (!designGoals.ok) return designGoals;

  const material = readMissionMaterial(value.material);
  if (!material.ok) return material;
  const lockedIds = readMissionLockedIds(value.fijos, lookup);
  if (!lockedIds.ok) return lockedIds;

  return {
    ok: true,
    value: {
      goals: goals.value,
      designGoals: designGoals.value,
      ...(material.value === undefined ? {} : { materialLimit: material.value }),
      lockedIds: lockedIds.value,
    },
  };
}

function readMissionGoals(
  value: unknown,
  list: 'goals' | 'designGoals',
  max: number,
  lookup: DeviceLookup,
  roomIds: ReadonlySet<string>,
  required: boolean,
): Read<MissionGoal[]> {
  const path = `mission.${list}`;
  if (value === undefined || value === null) return required ? invalidMission(path) : { ok: true, value: [] };
  if (!Array.isArray(value)) return invalidMission(path);
  if (value.length > max) return invalidMission(path);
  // An empty `diseno` says nothing and is read as "no design goals" (D128: it is optional).
  if (required && value.length === 0) return invalidMission(path);

  const goals: MissionGoal[] = [];
  for (const [index, raw] of value.entries()) {
    const goal = readMissionGoal(raw, list, index, lookup, roomIds);
    if (!goal.ok) return goal;
    goals.push(goal.value);
  }
  return { ok: true, value: goals };
}

/**
 * One goal of a mission (D128, D131): its kind, the device it names — by index in a payload, by id in
 * the stored case — and the datum the kind asks for. The device has to admit the goal, which is the
 * same rule the dialog offers devices with, read here from `goalAcceptsDevice`.
 */
function readMissionGoal(
  value: unknown,
  list: 'goals' | 'designGoals',
  index: number,
  lookup: DeviceLookup,
  roomIds: ReadonlySet<string>,
): Read<MissionGoal> {
  const path = `mission.${list}[${index}]`;
  if (!isRecord(value)) return invalidMission(path);

  const kind = value.k;
  if (kind === 'equipo') return readPlacedGoal(value, path, roomIds);
  if (typeof kind !== 'string' || !isMissionGoalKind(kind) || kind === 'placed') {
    return invalidMission(`${path}.kind`);
  }

  const device = lookup(value.d);
  if (device === undefined) return invalidMission(`${path}.deviceId`);
  // D130: the goal of a deleted device stays as it is; D131 is only asked of a device that exists.
  if ('kind' in device && !goalAcceptsDevice(kind, device)) return invalidMission(`${path}.deviceId`);

  if (kind === 'band-is') {
    const band = value.banda;
    if (band !== '2.4' && band !== '5') return invalidMission(`${path}.band`);
    return { ok: true, value: { kind, deviceId: device.id, band } };
  }
  if (kind === 'device-named') {
    const name = value.n;
    if (typeof name !== 'string' || name.trim() === '' || name.length > MAX_NAME_LENGTH) {
      return invalidMission(`${path}.name`);
    }
    return { ok: true, value: { kind, deviceId: device.id, name } };
  }
  return { ok: true, value: { kind, deviceId: device.id } };
}

/** D146: one placement goal of the `equipo` block, with its kind, room, via and count checked. */
function readPlacedGoal(
  value: Record<string, unknown>,
  path: string,
  roomIds: ReadonlySet<string>,
): Read<MissionGoal> {
  const tipo = value.tipo;
  if (typeof tipo !== 'string' || !isPlacedDeviceKind(tipo)) {
    return invalidMission(`${path}.deviceKind`);
  }
  const hab = value.hab;
  if (typeof hab !== 'string' || hab === '' || !roomIds.has(hab)) {
    return invalidMission(`${path}.roomId`);
  }
  const via = value.via;
  if (typeof via !== 'string' || !isPlacedVia(via)) return invalidMission(`${path}.via`);
  const n = value.n;
  if (
    typeof n !== 'number' ||
    !Number.isInteger(n) ||
    n < MIN_PLACED_COUNT ||
    n > MAX_PLACED_COUNT
  ) {
    return invalidMission(`${path}.count`);
  }
  return { ok: true, value: { kind: 'placed', deviceKind: tipo, roomId: hab, via, count: n } };
}

/**
 * The cap of material of a mission (D128): both numbers are required and both are integers from
 * zero to `MAX_MISSION_MATERIAL`, which is the number of devices a lab can hold at all.
 */
function readMissionMaterial(value: unknown): Read<MaterialLimit | undefined> {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (!isRecord(value)) return invalidMission('mission.materialLimit');

  const switches = value.switch;
  if (!isMaterialCap(switches)) return invalidMission('mission.materialLimit.switch');
  const repeaters = value.repetidor;
  if (!isMaterialCap(repeaters)) return invalidMission('mission.materialLimit.repeater');

  return { ok: true, value: { switch: switches, repeater: repeaters } };
}

/**
 * The devices the teacher locks in place (D128, S139), as the devices the block names: a payload
 * names them by index, the stored case by id, and no device may be locked twice. A lock on nothing,
 * or on the same device written twice, is a payload that says something impossible.
 */
function readMissionLockedIds(value: unknown, lookup: DeviceLookup): Read<string[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return invalidMission('mission.lockedIds');

  const lockedIds: string[] = [];
  for (const [index, raw] of value.entries()) {
    const device = lookup(raw);
    if (device === undefined) return invalidMission(`mission.lockedIds[${index}]`);
    // D130: a lock on a device the student deleted goes with the device, not with the mission.
    if (!('kind' in device)) continue;
    if (lockedIds.includes(device.id)) return invalidMission(`mission.lockedIds[${index}]`);
    lockedIds.push(device.id);
  }
  return { ok: true, value: lockedIds };
}

function isMaterialCap(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_MISSION_MATERIAL &&
    value <= MAX_MISSION_MATERIAL
  );
}

function internetNode(): Device {
  return createLab().devices[0];
}

/**
 * Reads the `caso` block of a payload. Exported so the stored case uses exactly these rules and
 * cannot drift from what an import accepts (S60, D32).
 */
export function readCaseMeta(value: unknown): CaseMeta | null {
  const result = readMeta(value);
  return result.ok ? result.value : null;
}

function readMeta(value: unknown): Read<CaseMeta | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!isRecord(value)) return invalid('caso');

  const meta: CaseMeta = { titulo: '', consigna: '', autor: '' };
  const limits = [
    ['titulo', MAX_CASE_TITLE],
    ['consigna', MAX_CASE_BRIEF],
    ['autor', MAX_CASE_AUTHOR],
  ] as const;

  for (const [field, limit] of limits) {
    const raw = value[field];
    if (raw === undefined) continue;
    if (typeof raw !== 'string') return invalid(`caso.${field}`);
    if (raw.length > limit) return invalid(`caso.${field}`);
    meta[field] = raw;
  }
  return { ok: true, value: meta };
}

function readDevice(value: unknown, index: number): Read<Device> {
  const path = `dispositivos[${index}]`;
  if (!isRecord(value)) return invalid(path);

  const { k, n, x, y, eth, wifi, asoc } = value;
  if (typeof k !== 'string' || !isUserKind(k)) return invalid(`${path}.k`);
  if (typeof n !== 'string' || n.trim() === '') return invalid(`${path}.n`);
  if (n.length > MAX_NAME_LENGTH) return invalid(`${path}.n`);
  if (!isFiniteNumber(x)) return invalid(`${path}.x`);
  if (!isFiniteNumber(y)) return invalid(`${path}.y`);
  if (typeof eth !== 'boolean') return invalid(`${path}.eth`);
  if (typeof wifi !== 'boolean') return invalid(`${path}.wifi`);
  if (typeof asoc !== 'boolean') return invalid(`${path}.asoc`);

  let addressing: AddressingMode = CAPABILITIES[k].addressable ? 'dhcp' : 'manual';
  let manualIp: string | null = null;
  let manualGateway: string | null = null;

  if (value.ip !== undefined) {
    if (!isRecord(value.ip)) return invalid(`${path}.ip`);
    const rawIp = value.ip.ip;
    const rawGateway = value.ip.gw;
    if (rawIp !== null && typeof rawIp !== 'string') return invalid(`${path}.ip.ip`);
    if (rawGateway !== undefined && rawGateway !== null && typeof rawGateway !== 'string') {
      return invalid(`${path}.ip.gw`);
    }
    addressing = 'manual';
    manualIp = rawIp ?? null;
    manualGateway = rawGateway ?? null;
  }

  return {
    ok: true,
    value: {
      id: `d${index + 1}`,
      kind: k,
      name: n,
      mac: macFor(index + 1),
      position: { x, y },
      ethernetEnabled: eth,
      wifiEnabled: wifi,
      wifiAssociated: asoc,
      addressing,
      manualIp,
      manualGateway,
    },
  };
}

interface RouterDraft {
  lanIp: string;
  wanIp: string | null;
  ssid: string;
  dhcpStart: number;
  dhcpEnd: number;
}

function readRouter(value: unknown): Read<RouterDraft | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!isRecord(value)) return invalid('router');

  const { lanIp, ssid } = value;
  if (typeof lanIp !== 'string') return invalid('router.lanIp');
  if (typeof ssid !== 'string') return invalid('router.ssid');

  const wanIp = value.wanIp;
  if (wanIp !== undefined && wanIp !== null && typeof wanIp !== 'string') return invalid('router.wanIp');

  const dhcp = value.dhcp;
  if (!isRecord(dhcp)) return invalid('router.dhcp');
  const { desde, hasta } = dhcp;
  if (typeof desde !== 'number' || !Number.isInteger(desde)) return invalid('router.dhcp.desde');
  if (typeof hasta !== 'number' || !Number.isInteger(hasta)) return invalid('router.dhcp.hasta');

  return { ok: true, value: { lanIp, wanIp: wanIp ?? null, ssid, dhcpStart: desde, dhcpEnd: hasta } };
}

/**
 * The walls of a payload (D102), as the four coordinates of each segment. Only the shape is read
 * here: how long a plan may be, and where its coordinates may stand, is the rule of the shared
 * validator, which `readCase` runs on the rebuilt lab like on any other.
 */
function readWalls(value: unknown): Read<Wall[] | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Array.isArray(value)) return invalid('paredes');

  const walls: Wall[] = [];
  for (const [index, raw] of value.entries()) {
    const path = `paredes[${index}]`;
    if (!Array.isArray(raw) || raw.length !== 4) return invalid(path);

    const [x1, y1, x2, y2] = raw as unknown[];
    if (!isFiniteNumber(x1)) return invalid(`${path}.x1`);
    if (!isFiniteNumber(y1)) return invalid(`${path}.y1`);
    if (!isFiniteNumber(x2)) return invalid(`${path}.x2`);
    if (!isFiniteNumber(y2)) return invalid(`${path}.y2`);
    walls.push({ x1, y1, x2, y2 });
  }
  return { ok: true, value: walls };
}

/**
 * The rooms of a payload (D118), as the id of each one and the four numbers of its rectangle. Only
 * the shape is read here: how many a plan may have, where they may stand and how big they may be
 * is the rule of the shared validator, which `readCase` runs on the rebuilt lab like any other.
 */
function readRooms(value: unknown): Read<Room[] | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Array.isArray(value)) return invalid('habitaciones');

  const rooms: Room[] = [];
  for (const [index, raw] of value.entries()) {
    const path = `habitaciones[${index}]`;
    if (!isRecord(raw)) return invalid(path);
    if (typeof raw.id !== 'string' || raw.id === '') return invalid(`${path}.id`);

    const rect = raw.rect;
    if (!Array.isArray(rect) || rect.length !== 4) return invalid(path);
    const [x, y, width, height] = rect as unknown[];
    if (!isFiniteNumber(x)) return invalid(`${path}.rect[0]`);
    if (!isFiniteNumber(y)) return invalid(`${path}.rect[1]`);
    if (!isFiniteNumber(width)) return invalid(`${path}.rect[2]`);
    if (!isFiniteNumber(height)) return invalid(`${path}.rect[3]`);

    rooms.push({ id: raw.id, rect: { x, y, width, height } });
  }
  return { ok: true, value: rooms };
}

/**
 * The wall sockets of a payload (D118): `hab` names the room each one belongs to. As with the
 * rooms, only the shape; that the room exists and that the point stands on one of its walls is
 * the rule of the shared validator.
 */
function readSockets(value: unknown): Read<WallSocket[] | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Array.isArray(value)) return invalid('tomas');

  const sockets: WallSocket[] = [];
  for (const [index, raw] of value.entries()) {
    const path = `tomas[${index}]`;
    if (!isRecord(raw)) return invalid(path);
    if (typeof raw.id !== 'string' || raw.id === '') return invalid(`${path}.id`);
    if (typeof raw.hab !== 'string' || raw.hab === '') return invalid(`${path}.hab`);
    if (!isFiniteNumber(raw.x)) return invalid(`${path}.x`);
    if (!isFiniteNumber(raw.y)) return invalid(`${path}.y`);

    sockets.push({ id: raw.id, roomId: raw.hab, x: raw.x, y: raw.y });
  }
  return { ok: true, value: sockets };
}

function readCables(value: unknown, deviceCount: number): Read<Link[]> {
  if (!Array.isArray(value)) return invalid('cables');

  const links: Link[] = [];
  for (const [index, raw] of value.entries()) {
    const path = `cables[${index}]`;
    if (!isRecord(raw)) return invalid(path);
    const a = readEnd(raw.a, deviceCount, `${path}.a`);
    if (!a.ok) return a;
    const b = readEnd(raw.b, deviceCount, `${path}.b`);
    if (!b.ok) return b;
    links.push({ id: `l${deviceCount + 1 + index}`, a: a.value, b: b.value });
  }
  return { ok: true, value: links };
}

function readEnd(value: unknown, deviceCount: number, path: string): Read<PortRef> {
  if (!Array.isArray(value) || value.length !== 2) return invalid(path);

  const who = value[0] as unknown;
  const portId = value[1] as unknown;
  if (typeof who !== 'number' && who !== INTERNET_END) return invalid(`${path}[0]`);
  if (typeof who === 'number' && (!Number.isInteger(who) || who < 0 || who >= deviceCount)) {
    return invalid(`${path}[0]`);
  }
  if (typeof portId !== 'string' || portId === '') return invalid(`${path}[1]`);

  return { ok: true, value: { deviceId: who === INTERNET_END ? INTERNET_ID : `d${who + 1}`, portId } };
}

/** Maps a domain issue onto the six codes: a cable failure keeps the domain message (D33). */
function fromIssue(issue: LabIssue): { ok: false; failure: CaseFailure } {
  if (issue.path.startsWith('lab.links') && issue.code !== undefined) {
    return failure('cable-invalido', undefined, { code: issue.code, params: issue.params });
  }
  // A link issue with no domain code should not happen; the field path is still worth saying.
  return invalid(fieldPath(issue.path));
}

/**
 * Rewrites a domain path into the payload vocabulary the message shows (S57), so a teacher
 * reads `dispositivos[1].ip.ip` and not `lab.devices[2].manualIp`. Two differences matter: the
 * payload has no Internet node, so its indexes are one below the domain ones, and its field
 * names are the short ones of the schema.
 */
function fieldPath(path: string): string {
  if (path === 'lab.devices') return 'dispositivos';
  if (path === 'lab.walls') return 'paredes';

  const device = /^lab\.devices\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (device) {
    const index = Number(device[1]);
    const field = device[2];
    // Index 0 is the Internet node, which has no entry in `dispositivos`.
    if (field === undefined || index === 0) return 'dispositivos';
    return `dispositivos[${index - 1}].${DEVICE_FIELD[field] ?? field}`;
  }

  const router = /^lab\.router\.(.+)$/.exec(path);
  if (router) return `router.${ROUTER_FIELD[router[1]] ?? router[1]}`;
  if (path === 'lab.router') return 'router';

  const link = /^lab\.links\[(\d+)\]/.exec(path);
  if (link) return `cables[${link[1]}]`;

  const wall = /^lab\.walls\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (wall) return wall[2] === undefined ? `paredes[${wall[1]}]` : `paredes[${wall[1]}].${wall[2]}`;

  if (path === 'lab.rooms') return 'habitaciones';
  const room = /^lab\.rooms\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (room) {
    const field = room[2];
    if (field === undefined) return `habitaciones[${room[1]}]`;
    return `habitaciones[${room[1]}].${ROOM_FIELD[field] ?? field}`;
  }

  if (path === 'lab.sockets') return 'tomas';
  const socket = /^lab\.sockets\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (socket) {
    const field = socket[2];
    if (field === undefined) return `tomas[${socket[1]}]`;
    return `tomas[${socket[1]}].${SOCKET_FIELD[field] ?? field}`;
  }

  if (path === 'mission' || path.startsWith('mission.')) return missionPath(path);

  return 'lab';
}

/**
 * The same rewriting for the mission of a case (D128): the domain says `goals`, `deviceId`, `band`,
 * `name`, `materialLimit.repeater` and `lockedIds`, and the payload says `objetivos`, `d`, `banda`,
 * `n`, `material.repetidor` and `fijos`, so the path a teacher reads is the path of the file.
 */
function missionPath(path: string): string {
  if (path === 'mission') return 'mision';
  if (path === 'mission.goals') return 'mision.objetivos';
  if (path === 'mission.designGoals') return 'mision.diseno';
  if (path === 'mission.lockedIds') return 'mision.fijos';

  const material = /^mission\.materialLimit(?:\.(.+))?$/.exec(path);
  if (material) {
    if (material[1] === undefined) return 'mision.material';
    return `mision.material.${MATERIAL_FIELD[material[1]] ?? material[1]}`;
  }

  const locked = /^mission\.lockedIds\[(\d+)\]$/.exec(path);
  if (locked) return `mision.fijos[${locked[1]}]`;

  const goal = /^mission\.(goals|designGoals)\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (goal) {
    const list = goal[1] === 'goals' ? 'objetivos' : 'diseno';
    const field = goal[3];
    if (field === undefined) return `mision.${list}[${goal[2]}]`;
    return `mision.${list}[${goal[2]}].${MISSION_GOAL_FIELD[field] ?? field}`;
  }

  return 'mision';
}

/** Only the fields whose payload name differs from the domain one. */
const DEVICE_FIELD: Record<string, string> = {
  kind: 'k',
  name: 'n',
  'position.x': 'x',
  'position.y': 'y',
  ethernetEnabled: 'eth',
  wifiEnabled: 'wifi',
  wifiAssociated: 'asoc',
  addressing: 'ip',
  manualIp: 'ip.ip',
  manualGateway: 'ip.gw',
};

const ROUTER_FIELD: Record<string, string> = { dhcpStart: 'dhcp.desde', dhcpEnd: 'dhcp.hasta' };

/** Only the fields whose payload spelling differs: the rectangle is a tuple, the room is `hab`. */
const ROOM_FIELD: Record<string, string> = {
  'rect.x': 'rect[0]',
  'rect.y': 'rect[1]',
  'rect.width': 'rect[2]',
  'rect.height': 'rect[3]',
};

const SOCKET_FIELD: Record<string, string> = { roomId: 'hab' };

/** Only the fields of a mission goal whose payload name differs from the domain one. */
const MISSION_GOAL_FIELD: Record<string, string> = {
  kind: 'k',
  deviceId: 'd',
  band: 'banda',
  name: 'n',
  deviceKind: 'tipo',
  roomId: 'hab',
  count: 'n',
};

const MATERIAL_FIELD: Record<string, string> = { repeater: 'repetidor' };

/* ------------------------------------------------------------------------------------
 * base64url over UTF-8, no dependencies and no compression (S48, S64)
 * ---------------------------------------------------------------------------------- */

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array | null {
  const standard = text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);

  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    return null;
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/* ------------------------------------------------------------------------------------
 * Small shared helpers
 * ---------------------------------------------------------------------------------- */

type Read<T> = { ok: true; value: T } | { ok: false; failure: CaseFailure };

function failure(
  code: CaseMessageCode,
  params?: MessageParams,
  detail?: CaseFailure['detail'],
): { ok: false; failure: CaseFailure } {
  const body: CaseFailure = { code };
  if (params !== undefined) body.params = params;
  if (detail !== undefined) body.detail = detail;
  return { ok: false, failure: body };
}

function invalid(campo: string): { ok: false; failure: CaseFailure } {
  return failure('esquema-invalido', { campo });
}

/** An invalid field of the mission, written in the vocabulary of the payload (D128). */
function invalidMission(path: string): { ok: false; failure: CaseFailure } {
  return invalid(fieldPath(path));
}

function tooLarge(n: number, max: number): { ok: false; failure: CaseFailure } {
  return failure('payload-demasiado-grande', { n, max });
}

/** The `{v}` of S57: the number as it came, an em dash when there is none, JSON otherwise. */
function versionLabel(version: unknown): string | number {
  if (typeof version === 'number' && Number.isFinite(version)) return version;
  if (version === undefined) return '—';
  return JSON.stringify(version) ?? '—';
}

function isUserKind(value: string): value is UserKind {
  return value !== 'internet' && Object.prototype.hasOwnProperty.call(CAPABILITIES, value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
