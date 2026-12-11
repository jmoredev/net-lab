import { cableWaypoints } from '../domain/cableRoute';
import { getDevice, type Lab, type Link } from '../domain/lab';
import type { Device, DeviceKind, Point, PortRef } from '../domain/types';
import { portLabel } from './format';

export const CANVAS = { width: 1240, height: 800 };
export const DEVICE_SIZE = 88;

/**
 * The wall plate of a socket (D123, S133): the rectangle drawn centred on the point of the socket.
 *
 * It is 22 × 18 viewBox units because the canvas can be zoomed out to 60 % (D96) and a plate of
 * 16 × 11 — what it was before S133 — was lost on the wall at that scale: 22 units put a 13-pixel
 * orange plate on the screen, which is the size of the icon of a device and reads at a glance. The
 * data of a socket is its point; the plate is decoration around it, so nothing of the lab depends
 * on these two numbers.
 */
export const SOCKET_PLATE = { width: 22, height: 18 } as const;

/**
 * Radius of the port dot drawn on the border of the device box (S32, D59 as amended in L17).
 * The router sockets are 17.6 units apart and their positions are frozen, so the dot stays at 8:
 * two neighbours never overlap, and the 20-unit hit zone below is what makes them easy to aim.
 */
export const PORT_RADIUS = 8;

/**
 * Radius of the invisible hit zone of a port (D59: 20 or more).
 *
 * It is a logical zone, not a second circle painted over the first: the sockets of the router
 * are 17.6 units apart, so two rings of 20 would overlap and the topmost one would always win.
 * The device group resolves the nearest port of the point the pointer is on, which is the same
 * rule `findPortAt` already used to end a cable drag.
 */
export const PORT_HIT_RADIUS = 20;

/**
 * Sizes of the text of the canvas, in viewBox units (D59). The viewBox is 1240×800 and the
 * canvas of a 1366 px laptop is about 800 px wide, so a scale of about 0,65 turns 22 units
 * into the 14 px the spec asks to read.
 */
export const DEVICE_CAPTION_FONT = 22;
export const PORT_LABEL_FONT = 16;
export const STATUS_TAG_FONT = 18;
/**
 * Size of the label written on a coverage circle (D69), in viewBox units: above the 16 units a
 * port label uses, because these two words are read at a glance from the whole canvas (D59).
 */
export const WIFI_LABEL_FONT = 18;

const INTERNET_AT: Point = { x: CANVAS.width - 150, y: 40 };
const MARGIN = 48;
const STEP = DEVICE_SIZE + 56;
const COLUMNS = 5;
const ROWS = 4;
const TOP = 168;

export type PortSide = 'left' | 'right' | 'top' | 'bottom';

/** A port drawn on the border of the device box, with the short name shown next to it. */
export interface PortAnchor {
  portId: string;
  side: PortSide;
  point: Point;
  /** Text shown next to the dot: `WAN`, `1`..`4`, `1`..`8`, `ETH` (S32). */
  label: string;
  /** Full port name: `WAN`, `LAN 1`, `Puerto 1`, `Ethernet`. */
  fullLabel: string;
}

interface Placement {
  portId: string;
  side: PortSide;
  /** Fraction along the edge, measured from the top-left corner of the box. */
  at: number;
  label: string;
}

const ROUTER_LAN_PORTS = [1, 2, 3, 4];
const SWITCH_PORTS = [1, 2, 3, 4, 5, 6, 7, 8];

/** The Internet node keeps its own fixed place on the canvas and is not draggable. */
export function internetPosition(): Point {
  return { ...INTERNET_AT };
}

export function renderPosition(device: Device): Point {
  return device.kind === 'internet' ? internetPosition() : device.position;
}

export function deviceCenter(device: Device): Point {
  const position = renderPosition(device);
  return { x: position.x + DEVICE_SIZE / 2, y: position.y + DEVICE_SIZE / 2 };
}

export function clampPosition(position: Point): Point {
  return {
    x: Math.min(Math.max(position.x, 8), CANVAS.width - DEVICE_SIZE - 8),
    y: Math.min(Math.max(position.y, 8), CANVAS.height - DEVICE_SIZE - 8),
  };
}

/** First grid slot that does not overlap an existing device. */
export function nextFreePosition(lab: Lab): Point {
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const candidate = { x: MARGIN + column * STEP, y: TOP + row * STEP };
      if (isFree(lab, candidate)) return candidate;
    }
  }
  return { x: MARGIN, y: TOP };
}

function isFree(lab: Lab, candidate: Point): boolean {
  return lab.devices.every((device) => {
    const position = renderPosition(device);
    return Math.abs(position.x - candidate.x) >= DEVICE_SIZE || Math.abs(position.y - candidate.y) >= DEVICE_SIZE;
  });
}

/**
 * Ports of a device placed on the border of its box (S32). The layout is fixed per kind:
 * the router puts the WAN on top and the four LAN ports at the bottom, the switch splits
 * its eight ports between the left and the right edge, and the clients show one port.
 */
export function portAnchors(device: Device): PortAnchor[] {
  const position = renderPosition(device);
  return placementsOf(device.kind).map((placement) => ({
    portId: placement.portId,
    side: placement.side,
    label: placement.label,
    point: pointOnSide(position, placement.side, placement.at),
    fullLabel: portLabel(device, placement.portId),
  }));
}

/** Canvas point of one port, or `null` when that port does not exist. */
export function portAnchorFor(lab: Lab, port: PortRef): Point | null {
  const device = getDevice(lab, port.deviceId);
  if (!device) return null;
  const anchor = portAnchors(device).find((candidate) => candidate.portId === port.portId);
  return anchor ? { ...anchor.point } : null;
}

/**
 * Room kept between the anchor of a coverage label and the border of the canvas (D69). The text
 * is anchored to the side it is written from, so it always grows inwards: horizontally only the
 * anchor itself has to stay inside, and vertically the box has to hold the ascent of the text.
 */
const WIFI_LABEL_MARGIN_X = 8;
const WIFI_LABEL_MARGIN_Y = 20;

/**
 * Half of the widest label («2,4 GHz», seven characters at 18 units), in viewBox units. A label
 * whose anchor is further than this from both sides is centred; closer to one of them, it grows
 * towards the middle of the canvas instead of leaving the viewBox.
 */
const WIFI_LABEL_HALF_WIDTH = 40;

/** The rectangle a label may be written in: the canvas without the room of its text. */
interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const WIFI_LABEL_BOX: LabelBox = {
  left: WIFI_LABEL_MARGIN_X,
  right: CANVAS.width - WIFI_LABEL_MARGIN_X,
  top: WIFI_LABEL_MARGIN_Y,
  bottom: CANVAS.height - WIFI_LABEL_MARGIN_Y,
};

/** Where the label of a coverage circle is written, and the side its text grows towards (D69). */
export interface WifiLabel {
  point: Point;
  anchor: 'start' | 'middle' | 'end';
}

/**
 * The label of a coverage circle (D69), or `null` when no point of the circle can hold one.
 *
 * Two circles of 450 and 270 units on a viewBox of 1240×800 (S98) fit inside it only while their
 * emitter stands away from the borders: at a corner or near the middle, part of their stroke is
 * off the canvas. What always fits is an arc of the stroke, so the label is written on the
 * highest point of the circle that stays inside the canvas — the highest, because the caption of
 * the device is written under its box, and the highest point keeps the label away from it. The
 * crossing points of the circle with the box that holds the text delimit the arcs where the
 * stroke is inside; one probe in the middle of each arc is enough to know whether that whole arc
 * is inside, and the highest of those probes wins, ties going to the left.
 */
export function wifiLabel(centre: Point, radius: number): WifiLabel | null {
  const crossings = crossingAngles(centre, radius);
  const probes: Point[] = [];
  if (crossings.length === 0) {
    // No border crosses the circle: it lies wholly inside the box or wholly outside it.
    probes.push(pointAt(centre, radius, -Math.PI / 2));
  } else {
    crossings.forEach((angle, index) => {
      const next = index + 1 < crossings.length ? crossings[index + 1] : crossings[0] + Math.PI * 2;
      probes.push(pointAt(centre, radius, angle + (next - angle) / 2));
    });
  }

  let best: Point | null = null;
  for (const probe of probes) {
    if (!holdsLabel(probe)) continue;
    const higher = best === null || probe.y < best.y || (probe.y === best.y && probe.x < best.x);
    if (higher) best = probe;
  }
  if (best === null) return null;
  return { point: best, anchor: anchorFor(best.x) };
}

/** The side the text of a label grows towards, so it never leaves the viewBox (D69). */
function anchorFor(x: number): WifiLabel['anchor'] {
  if (x <= WIFI_LABEL_HALF_WIDTH) return 'start';
  if (x >= CANVAS.width - WIFI_LABEL_HALF_WIDTH) return 'end';
  return 'middle';
}

function holdsLabel(point: Point): boolean {
  return (
    point.x >= WIFI_LABEL_BOX.left &&
    point.x <= WIFI_LABEL_BOX.right &&
    point.y >= WIFI_LABEL_BOX.top &&
    point.y <= WIFI_LABEL_BOX.bottom
  );
}

function pointAt(centre: Point, radius: number, angle: number): Point {
  return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
}

/**
 * Angles where the circle crosses a side of the label box, in order and without repetitions
 * (radians, y downwards like the viewBox). The stroke is inside the box or outside it along
 * whole arcs between two of these, so no other angle needs to be probed.
 */
function crossingAngles(centre: Point, radius: number): number[] {
  const angles: number[] = [];
  for (const x of [WIFI_LABEL_BOX.left, WIFI_LABEL_BOX.right]) {
    const offset = (x - centre.x) / radius;
    if (Math.abs(offset) > 1) continue;
    const base = Math.acos(offset);
    angles.push(base, -base);
  }
  for (const y of [WIFI_LABEL_BOX.top, WIFI_LABEL_BOX.bottom]) {
    const offset = (y - centre.y) / radius;
    if (Math.abs(offset) > 1) continue;
    const base = Math.asin(offset);
    angles.push(base, Math.PI - base);
  }

  const distinct: number[] = [];
  for (const angle of angles.map(normalizeAngle).sort((a, b) => a - b)) {
    if (distinct.length === 0 || angle - distinct[distinct.length - 1] > 1e-9) distinct.push(angle);
  }
  return distinct;
}

/** The same angle in `[0, 2π)`, so the crossing points can be read in drawing order. */
function normalizeAngle(angle: number): number {
  const turn = Math.PI * 2;
  return ((angle % turn) + turn) % turn;
}

/**
 * The points a cable is drawn through (S128, D122, D123): the anchor of each of its two ports, with
 * the waypoints the domain gives it between them.
 *
 * The domain answers with no waypoint — and this with the two anchors alone — for a cable that
 * stays in one space, for the fibre of the router and for every lab without rooms, so a cable of
 * today keeps the single straight line it always had.
 */
export function cableRoute(lab: Lab, link: Link): Point[] | null {
  const from = getDevice(lab, link.a.deviceId);
  const to = getDevice(lab, link.b.deviceId);
  if (!from || !to) return null;

  return [
    portAnchorFor(lab, link.a) ?? deviceCenter(from),
    ...cableWaypoints(lab, link.a, link.b),
    portAnchorFor(lab, link.b) ?? deviceCenter(to),
  ];
}

/** One leg of a drawn route: two points and whether it is the hidden one (D123). */
export interface CableLeg {
  from: Point;
  to: Point;
  /** True on the leg that runs inside the wall: dashed and translucent (D123). */
  hidden: boolean;
}

/**
 * Where the hidden stretch of a cable runs (D123, S132).
 *
 * - `sockets`: between the two sockets, in the middle of a cable that crosses from one room to
 *   another. It is the part nobody sees, the inside of the wall, the ceiling or the floor.
 * - `internet-at-start` / `internet-at-end`: between the socket of the room of the router and the
 *   Internet node, at whichever end of the route the Internet node stands. The fibre leaves the
 *   house through the wall, and that stretch is just as invisible as the one of two rooms.
 */
export type HiddenStretch = 'sockets' | 'internet-at-start' | 'internet-at-end';

/**
 * The hidden stretch of a cable, read from the kinds of its two ends (S132, D123): the fibre hides
 * the stretch that leaves the house, and every other cable hides the one between two sockets.
 */
export function hiddenStretchOf(fromKind: DeviceKind | undefined, toKind: DeviceKind | undefined): HiddenStretch {
  if (fromKind === 'internet') return 'internet-at-start';
  if (toKind === 'internet') return 'internet-at-end';
  return 'sockets';
}

/**
 * The legs of a route (D123, S132): a leg is hidden when it is the stretch that runs inside the
 * wall — the part of the cable that goes through the wall, the ceiling or the floor. `stretch`
 * says which one that is; by default it is the socket-to-socket middle of the route, which leaves
 * a route of two points with one solid leg and no hidden one.
 */
export function cableLegs(points: readonly Point[], stretch: HiddenStretch = 'sockets'): CableLeg[] {
  const legs: CableLeg[] = [];
  const last = points.length - 1;
  for (let index = 0; index < last; index += 1) {
    legs.push({
      from: { ...points[index] },
      to: { ...points[index + 1] },
      hidden: isHiddenLeg(index, last, stretch),
    });
  }
  return legs;
}

/**
 * Whether the leg between `index` and `index + 1` is the hidden one. A route of two points has none:
 * with no waypoint the cable stays in one space, and the fibre of a lab without rooms is the plain
 * straight line of before (D117).
 */
function isHiddenLeg(index: number, last: number, stretch: HiddenStretch): boolean {
  if (last < 2) return false;

  switch (stretch) {
    case 'internet-at-start':
      return index === 0;
    case 'internet-at-end':
      return index === last - 1;
    case 'sockets':
      // Both ends of the leg are waypoints: the middle of the route.
      return index >= 1 && index <= last - 2;
  }
}

/**
 * The middle of a route by accumulated length (D123): where the badge that deletes the cable
 * hangs. It is the middle of the whole polyline and not the middle of the straight line, so the
 * badge of a cable through the wall sits on the cable the student sees.
 */
export function middleOfRoute(points: readonly Point[]): Point | null {
  if (points.length === 0) return null;
  if (points.length === 1) return { ...points[0] };

  const lengths = points.slice(1).map((point, index) =>
    Math.hypot(point.x - points[index].x, point.y - points[index].y),
  );
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total === 0) return { ...points[0] };

  let walked = 0;
  for (const [index, length] of lengths.entries()) {
    if (walked + length >= total / 2) {
      const ratio = length === 0 ? 0 : (total / 2 - walked) / length;
      return {
        x: points[index].x + (points[index + 1].x - points[index].x) * ratio,
        y: points[index].y + (points[index + 1].y - points[index].y) * ratio,
      };
    }
    walked += length;
  }
  return { ...points[points.length - 1] };
}

/**
 * The `d` of a route, for the one element that takes the press and the focus of a cable (S33,
 * D123): a polyline stroke, so the whole cable is the target and not a sum of separate legs.
 */
export function routePath(points: readonly Point[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

/** Nearest port to a canvas point, within `radius`; `null` when nothing is that close. */
export function findPortAt(lab: Lab, point: Point, radius: number = PORT_HIT_RADIUS): PortRef | null {
  let best: { ref: PortRef; distance: number } | null = null;
  for (const device of lab.devices) {
    for (const anchor of portAnchors(device)) {
      const distance = Math.hypot(anchor.point.x - point.x, anchor.point.y - point.y);
      if (distance > radius) continue;
      if (best === null || distance < best.distance) {
        best = { ref: { deviceId: device.id, portId: anchor.portId }, distance };
      }
    }
  }
  return best === null ? null : best.ref;
}

function placementsOf(kind: DeviceKind): Placement[] {
  switch (kind) {
    case 'router':
      return [
        { portId: 'wan', side: 'top', at: 0.5, label: 'WAN' },
        ...ROUTER_LAN_PORTS.map((number) => ({
          portId: `lan${number}`,
          side: 'bottom' as PortSide,
          at: number * 0.2,
          label: String(number),
        })),
      ];
    case 'switch':
      return SWITCH_PORTS.map((number, index) => ({
        portId: `p${number}`,
        side: (index < 4 ? 'left' : 'right') as PortSide,
        at: ((index % 4) + 1) * 0.2,
        label: String(number),
      }));
    case 'laptop':
    case 'desktop':
    // D86: the smart TV, the console and the printer carry the same single socket as the
    // laptop, on the same side, so the place of their cable reads the same on screen.
    case 'tv':
    case 'console':
    case 'printer':
      return [{ portId: 'eth', side: 'left', at: 0.5, label: 'ETH' }];
    case 'internet':
      return [{ portId: 'wan', side: 'bottom', at: 0.5, label: 'WAN' }];
    case 'phone':
      return [];
    // D67: a repeater has no socket to plug a cable into, so it draws no port at all.
    case 'repeater':
      return [];
  }
}

function pointOnSide(position: Point, side: PortSide, at: number): Point {
  switch (side) {
    case 'top':
      return { x: position.x + DEVICE_SIZE * at, y: position.y };
    case 'bottom':
      return { x: position.x + DEVICE_SIZE * at, y: position.y + DEVICE_SIZE };
    case 'left':
      return { x: position.x, y: position.y + DEVICE_SIZE * at };
    case 'right':
      return { x: position.x + DEVICE_SIZE, y: position.y + DEVICE_SIZE * at };
  }
}
