import { CAPABILITIES, type Device, type Lab, type Point } from './types';

/**
 * Coverage is a geometry, never a stored field (D63, D64): each emitter has two circles and a
 * client is covered when its position falls inside one of them. Nothing here reads or writes
 * `Device` or `Lab` beyond their positions, so no case payload and no stored lab gains a field.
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
 * while the router does not broadcast or the repeater stands outside both of its circles.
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
  const band = bandOf(routerEmitter, device.position);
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

/** The distance coverage is measured with: between positions, both axes at once. */
function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The band an emitter gives a position, or `null` when neither circle reaches it (D63). */
export function bandOf(emitter: WifiEmitter, position: Point): WifiBand | null {
  const distance = distanceBetween(emitter.position, position);
  if (distance <= WIFI_RANGE['5']) return '5';
  if (distance <= WIFI_RANGE['2.4']) return '2.4';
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
export function bestWifiLink(emitters: readonly WifiEmitter[], position: Point): WifiLink | null {
  let best: Candidate | null = null;
  for (const emitter of emitters) {
    const band = bandOf(emitter, position);
    if (band === null) continue;
    const candidate = { emitter, band, distance: distanceBetween(emitter.position, position) };
    if (best === null || better(candidate, best)) best = candidate;
  }
  return best === null ? null : { emitterId: best.emitter.deviceId, band: best.band };
}

/** Whether those emitters reach that position at all, with either band (D66). */
export function isCoveredBy(emitters: readonly WifiEmitter[], position: Point): boolean {
  return emitters.some((emitter) => bandOf(emitter, position) !== null);
}

/**
 * Whether a position is inside at least one circle of the lab: the router and every repeater
 * that joined it (D67). A repeater about to join does not ask this, it asks
 * `repeaterUplink`, which reads the router alone: that is what keeps repeaters from chaining.
 */
export function isCovered(lab: Lab, position: Point): boolean {
  return isCoveredBy(wifiEmitters(lab), position);
}

/**
 * The link a client gets right now, or `null` when it is outside every circle or cannot use the
 * WiFi at all (D64, D65). Derived on every read: dragging a device out of the circles takes its
 * link away, and bringing it back returns it, with no action in between.
 */
export function wifiLinkFor(lab: Lab, device: Device): WifiLink | null {
  if (!CAPABILITIES[device.kind].wifi || !device.wifiEnabled) return null;
  const emitters = wifiEmitters(lab).filter((emitter) => emitter.deviceId !== device.id);
  return bestWifiLink(emitters, device.position);
}
