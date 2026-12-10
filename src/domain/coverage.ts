import { CAPABILITIES, type Device, type Lab, type Point, type Wall } from './types';

/**
 * Coverage is a geometry, never a stored field (D63, D64): each emitter has two circles and a
 * client is covered when its position falls inside one of them. Nothing here reads or writes
 * `Device` or `Lab` beyond their positions and, from D101 on, the walls of the plan, so no case
 * payload and no stored lab gains a field of coverage.
 *
 * The walls of a lab weaken the reach of every band (S120, D103, D104): every function of this
 * module applies the same rule, so the panel, the diagnosis, the goals and the canvas can never
 * disagree about how far the WiFi arrives.
 */

/** The two bands of the WiFi: one switch, two circles (S96, D65). */
export type WifiBand = '2.4' | '5';

/**
 * Reach of each band, in viewBox units, measured from the position of an emitter to the
 * position of a device (D63). Every box is the same size, so that distance is also the one
 * between their centres. Constants of the domain: they are not configurable and never travel
 * in a case.
 *
 * L9 lowered both radii from 700/420 to 450/270 (S98): the circles were so big that they left
 * the canvas, and a WiFi network whose reach is not visible teaches nothing. With these two the
 * circles fit almost entirely on the 1240×800 viewBox and the repeater is still needed to reach
 * the devices at the back of the classroom.
 */
export const WIFI_RANGE: Record<WifiBand, number> = { '2.4': 450, '5': 270 };

/**
 * What one wall takes from each band (S120, D103): a fifth of the reach on 2,4 GHz and more than
 * a third on 5 GHz, which is why the slow band is the one that goes through walls. Two walls
 * leave 450 × 0,8² ≈ 288 and 270 × 0,65² ≈ 114, the preview the user approved.
 *
 * The loss is applied to a radius in viewBox units, so anything that measures a percentage must
 * read it here and not write its own 20 % or 35 %.
 */
export const WALL_LOSS: Record<WifiBand, number> = { '2.4': 0.2, '5': 0.35 };

/**
 * An emitter of the circles: the router while its WiFi is on and, from T3 on, every repeater
 * that has joined it (D67). An emitter with its WiFi off draws nothing and is not listed, and a
 * repeater only becomes an emitter by joining, which is why this list can never chain one
 * repeater into another.
 */
export interface WifiEmitter {
  deviceId: string;
  /** Same two circles for both kinds; only the tie of D65 needs to tell them apart. */
  kind: 'router' | 'repeater';
  position: Point;
}

/** The link of a client: who serves it and on which band (D65). Derived, never stored. */
export interface WifiLink {
  emitterId: string;
  band: WifiBand;
}

/**
 * The emitters of a lab (D65, D67, D69): the router while its WiFi is on, then every repeater
 * joined to it. One function so the circles of the canvas, the band of a client and the join of
 * a repeater all read the same list.
 *
 * The two rules that cannot chain live here: a repeater is judged against the circles of the
 * router alone (`repeaterUplink` never reads this list), so it never counts itself or another
 * repeater when deciding whether it is covered; and a repeater without WiFi or without a join
 * emits nothing at all.
 */
export function wifiEmitters(lab: Lab): WifiEmitter[] {
  const emitters: WifiEmitter[] = [];
  const router = routerDeviceOf(lab);
  if (router?.wifiEnabled) emitters.push({ deviceId: router.id, kind: 'router', position: router.position });
  for (const join of joinedRepeaters(lab)) {
    emitters.push({ deviceId: join.device.id, kind: 'repeater', position: join.device.position });
  }
  return emitters;
}

/** A repeater that did join, with the uplink D65 gave it: always to the router, never a chain. */
export interface JoinedRepeater {
  device: Device;
  uplink: WifiLink;
}

/** The router of the lab, when the lab has one. */
function routerDeviceOf(lab: Lab): Device | undefined {
  const routerId = lab.router?.deviceId;
  return routerId === undefined ? undefined : lab.devices.find((device) => device.id === routerId);
}

/**
 * The uplink of a repeater (D67, S97): the router alone, on the band D65 gives it, or `null`
 * while the router does not broadcast or the repeater stands outside both of its circles — each
 * one cut down by the walls of the plan it has between (D103).
 *
 * It is derived on every read and never stored: dragging the repeater into the coverage joins
 * it, and dragging it out takes the join away, with no action in between. It reads the router
 * and nothing else, which is what makes a chain impossible — another repeater is never an
 * emitter here, not even a joined one.
 */
export function repeaterUplink(lab: Lab, device: Device): WifiLink | null {
  if (device.kind !== 'repeater') return null;
  const router = routerDeviceOf(lab);
  // A repeater with its radio off does not repeat, and only a lab written by hand can turn it
  // off: the two WiFi actions of `lab.ts` leave a repeater exactly as they found it.
  if (!router?.wifiEnabled || !device.wifiEnabled) return null;
  const routerEmitter: WifiEmitter = { deviceId: router.id, kind: 'router', position: router.position };
  const band = bandOf(routerEmitter, device.position, wallsOf(lab));
  return band === null ? null : { emitterId: router.id, band };
}

/** The repeaters joined to the router right now, in the order of the lab (D67, D68, D69). */
export function joinedRepeaters(lab: Lab): JoinedRepeater[] {
  const joined: JoinedRepeater[] = [];
  for (const device of lab.devices) {
    if (device.kind !== 'repeater') continue;
    const uplink = repeaterUplink(lab, device);
    if (uplink !== null) joined.push({ device, uplink });
  }
  return joined;
}

/**
 * The distance coverage is measured with: between positions, both axes at once. A wall is a
 * segment in the same viewBox units and is tested against exactly these two points, so the plan
 * of the canvas and the reach of the bands are drawn on one grid. The position of a device is
 * the point the domain has always measured from — the corner of its box that `LabCanvas` places
 * — and nothing here starts measuring from the centre instead.
 */
function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The walls of a lab (D101): the one place every coverage function reads them from. */
function wallsOf(lab: Lab): readonly Wall[] {
  return lab.walls ?? [];
}

/* ------------------------------------------------------------------------------------
 * Walls (S120, D103): what counts as crossing one, and what it costs
 * ---------------------------------------------------------------------------------- */

/** Cross products smaller than this are two parallel lines, whatever their length. */
const PARALLEL = 1e-12;

/**
 * A parameter this close to an end of a segment is that end (D103). Crossing a wall is cutting
 * the segment in its interior: touching only an endpoint does not count, which is what lets a
 * door — a gap between two walls — pass the signal through.
 */
const ENDPOINT = 1e-9;

interface Crossing {
  /** Position along the signal, in units of the direction it was solved with: 0 at its start. */
  t: number;
  /** Position along the wall: 0 at `x1,y1`, 1 at `x2,y2`. */
  u: number;
}

/** Where the line of a signal meets the line of a wall, or `null` when they are parallel. */
function solveCrossing(from: Point, along: Point, wall: Wall): Crossing | null {
  const side = { x: wall.x2 - wall.x1, y: wall.y2 - wall.y1 };
  const denominator = along.x * side.y - along.y * side.x;
  if (Math.abs(denominator) < PARALLEL) return null;

  const offset = { x: wall.x1 - from.x, y: wall.y1 - from.y };
  return {
    t: (offset.x * side.y - offset.y * side.x) / denominator,
    u: (offset.x * along.y - offset.y * along.x) / denominator,
  };
}

/** Strictly inside a segment, both ends excluded (D103). */
function inside(value: number): boolean {
  return value > ENDPOINT && value < 1 - ENDPOINT;
}

/**
 * The distances from `from` at which the segment to `to` crosses a wall, nearest first. Only
 * walls the segment cuts through its interior are here: a wall it ends on, or one that ends on
 * it, is left out.
 */
function crossingsBetween(from: Point, to: Point, walls: readonly Wall[]): number[] {
  const along = { x: to.x - from.x, y: to.y - from.y };
  const length = Math.hypot(along.x, along.y);
  const distances: number[] = [];

  for (const wall of walls) {
    const crossing = solveCrossing(from, along, wall);
    if (crossing === null || !inside(crossing.t) || !inside(crossing.u)) continue;
    distances.push(crossing.t * length);
  }
  return distances.sort((a, b) => a - b);
}

/** The same walk along a ray: `angle` in radians, y downwards like the viewBox of the canvas. */
function crossingsAlong(from: Point, angle: number, walls: readonly Wall[]): number[] {
  const along = { x: Math.cos(angle), y: Math.sin(angle) };
  const distances: number[] = [];

  for (const wall of walls) {
    const crossing = solveCrossing(from, along, wall);
    if (crossing === null || !inside(crossing.u)) continue;
    // The direction is a unit vector, so `t` is already a distance. A wall through the emitter
    // itself is not in front of the signal, and a ray has no far end to touch.
    if (crossing.t <= ENDPOINT) continue;
    distances.push(crossing.t);
  }
  return distances.sort((a, b) => a - b);
}

/**
 * The reach of one band, once the walls of one direction have been walked (D103): start at the
 * radius of the band and multiply by `1 − WALL_LOSS[band]` for every wall closer than the reach
 * itself. The distances come nearest first, so the first wall the signal no longer reaches ends
 * the walk: no wall behind it can shorten a reach that already fell short of it.
 */
function attenuatedReach(distances: readonly number[], band: WifiBand): number {
  let reach = WIFI_RANGE[band];
  for (const distance of distances) {
    if (distance >= reach) break;
    reach *= 1 - WALL_LOSS[band];
  }
  return reach;
}

/**
 * The farthest distance along one direction that the point check still covers (D103, D104).
 *
 * It walks the same walls as `attenuatedReach`, but it answers with a distance instead of a
 * radius, and the two are not the same number: the point check only counts the walls *before*
 * the point, so the last point it accepts is where the reach runs out, which can be a wall
 * itself. A wall at 400 on the 2,4 GHz ray leaves 360, and the point check still covers 400,
 * because a point at 399 crosses that wall and lands inside the 360 it leaves. With `R` the
 * last reach the walk kept:
 *
 * - a wall at `d ≥ R` is behind the coverage: the answer is `R`.
 * - a wall at `d < R` that leaves `R × (1 − loss) ≤ d` is the last covered point: the answer
 *   is that very `d`, because everything before it kept the previous `R`.
 * - otherwise the wall costs and the walk goes on with the smaller reach.
 */
function exactReach(distances: readonly number[], band: WifiBand): number {
  let reach = WIFI_RANGE[band];
  for (const distance of distances) {
    if (distance >= reach) break;
    const attenuated = reach * (1 - WALL_LOSS[band]);
    if (attenuated <= distance) return distance;
    reach = attenuated;
  }
  return reach;
}

/**
 * How many walls the signal crosses between two points (D103). T2 writes the panel with it
 * («a través de 2 paredes» / "through 2 walls"), so the sentence and the reach are counted the
 * same way and can never contradict each other.
 */
export function wallsBetween(from: Point, to: Point, walls: readonly Wall[]): number {
  return crossingsBetween(from, to, walls).length;
}

/**
 * The reach of one band along one direction (D103, D104): the farthest point of that ray the
 * point check still covers, exactly — never less and never more, so the polygon of D105 and the
 * diagnosis of the panel can never disagree about where the WiFi ends (L3).
 *
 * Without walls it is the radius of the band untouched, which is the circle D105 keeps drawing;
 * with them it is the radius of the polygon it draws instead.
 *
 * It is pure and takes the walls by the hand, so the canvas can ask for the 180 rays of one
 * shape without rebuilding a lab per ray.
 */
export function reachAlong(
  emitter: WifiEmitter,
  angle: number,
  band: WifiBand,
  walls: readonly Wall[] = [],
): number {
  return exactReach(crossingsAlong(emitter.position, angle, walls), band);
}

/**
 * The band an emitter gives a position, or `null` when neither band reaches it (D63, D103).
 *
 * 5 GHz first, as D65 always said, but each band arrives only as far as the walls of this exact
 * segment allow: a wall beside the signal changes nothing, one the signal cuts through costs the
 * loss of its band. Without walls this is the two circles of D63, unchanged.
 */
export function bandOf(emitter: WifiEmitter, position: Point, walls: readonly Wall[] = []): WifiBand | null {
  const distance = distanceBetween(emitter.position, position);
  const crossed = crossingsBetween(emitter.position, position, walls);
  if (distance <= attenuatedReach(crossed, '5')) return '5';
  if (distance <= attenuatedReach(crossed, '2.4')) return '2.4';
  return null;
}

interface Candidate {
  emitter: WifiEmitter;
  band: WifiBand;
  distance: number;
}

/** D65: 5 GHz over 2,4 GHz, then the router, then the nearest emitter. */
function better(candidate: Candidate, current: Candidate): boolean {
  if (candidate.band !== current.band) return candidate.band === '5';
  const candidateIsRouter = candidate.emitter.kind === 'router';
  const currentIsRouter = current.emitter.kind === 'router';
  if (candidateIsRouter !== currentIsRouter) return candidateIsRouter;
  return candidate.distance < current.distance;
}

/**
 * The link D65 picks for a position: 5 GHz when some emitter reaches it with that band, 2,4 GHz
 * otherwise, and inside one band the router first and then the nearest emitter.
 */
export function bestWifiLink(
  emitters: readonly WifiEmitter[],
  position: Point,
  walls: readonly Wall[] = [],
): WifiLink | null {
  let best: Candidate | null = null;
  for (const emitter of emitters) {
    const band = bandOf(emitter, position, walls);
    if (band === null) continue;
    const candidate = { emitter, band, distance: distanceBetween(emitter.position, position) };
    if (best === null || better(candidate, best)) best = candidate;
  }
  return best === null ? null : { emitterId: best.emitter.deviceId, band: best.band };
}

/** Whether those emitters reach that position at all, with either band (D66, D103). */
export function isCoveredBy(
  emitters: readonly WifiEmitter[],
  position: Point,
  walls: readonly Wall[] = [],
): boolean {
  return emitters.some((emitter) => bandOf(emitter, position, walls) !== null);
}

/**
 * Whether a position is inside the reach of the lab: the router and every repeater that joined
 * it, each one as far as the walls of the plan allow it (D67, D103). A repeater about to join
 * does not ask this, it asks `repeaterUplink`, which reads the router alone: that is what keeps
 * repeaters from chaining.
 */
export function isCovered(lab: Lab, position: Point): boolean {
  return isCoveredBy(wifiEmitters(lab), position, wallsOf(lab));
}

/**
 * The link a client gets right now, or `null` when it is outside every circle or cannot use the
 * WiFi at all (D64, D65). Derived on every read: dragging a device out of the circles takes its
 * link away, and bringing it back returns it, with no action in between.
 */
export function wifiLinkFor(lab: Lab, device: Device): WifiLink | null {
  if (!CAPABILITIES[device.kind].wifi || !device.wifiEnabled) return null;
  const emitters = wifiEmitters(lab).filter((emitter) => emitter.deviceId !== device.id);
  return bestWifiLink(emitters, device.position, wallsOf(lab));
}
