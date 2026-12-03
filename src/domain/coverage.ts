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
 */
export const WIFI_RANGE: Record<WifiBand, number> = { '2.4': 700, '5': 420 };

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
 * The emitters of a lab (D65, D67, D69): the router while its WiFi is on, then — added by T3 —
 * the repeaters joined to it. One function so the circles of the canvas, the band of a client
 * and the join of a repeater all read the same list.
 *
 * T3 must keep two rules here, because they are the ones that cannot chain: a repeater is
 * judged against the circles of the router alone, so it never counts itself or another
 * repeater when deciding whether it is covered, and a repeater without WiFi or without a join
 * emits nothing at all.
 */
export function wifiEmitters(lab: Lab): WifiEmitter[] {
  const emitters: WifiEmitter[] = [];
  const routerId = lab.router?.deviceId;
  const router = routerId === undefined ? undefined : lab.devices.find((device) => device.id === routerId);
  if (router?.wifiEnabled) emitters.push({ deviceId: router.id, kind: 'router', position: router.position });
  return emitters;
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
 * Whether a position is inside at least one circle of the lab. A repeater about to join asks
 * this, and it works because an unjoined repeater is not an emitter yet: only the circles of
 * the router can cover it (D67, no chaining).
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
