/**
 * Layout for the canvas, faked for jsdom (D96–D99).
 *
 * jsdom has no layout engine: every element reports an empty box and a scroll of zero, so the
 * canvas could neither scale nor be scrolled in a test. This helper installs the pieces of
 * layout the canvas reads — `getBoundingClientRect`, the client, offset and scroll sizes of the
 * viewport — and computes them the way a browser would: the plan is drawn at the size the zoom
 * gave it (its inline width and height), inside a zone of `zone` CSS pixels, at the origin of
 * `setCanvasOrigin` — the shift of a plan centred in its frame (R2-001) —, moved by the scroll
 * of that zone. While the plan overflows, the zone shows bars of `SCROLLBAR_SIZE` and its client
 * box shrinks by them, exactly as a browser reports a viewport that is scrolling (R3-001).
 *
 * The pieces of a real browser are only replaced for the elements of the canvas; every other
 * element keeps what jsdom answers, so the rest of the application behaves exactly as before.
 * The zone starts at 1240×800 — «Ajustar» at 100 % — so a test that does not care about the
 * zoom sees the identity it always saw.
 */
import type { Point } from '../../domain/types';
import { CANVAS } from '../geometry';

/** A size in CSS pixels. */
export interface ScreenSize {
  width: number;
  height: number;
}

/** Where the corner of the canvas zone sits on screen, in CSS pixels. */
let origin = { left: 0, top: 0 };

const VIEWPORT_CLASS = 'canvas-zone__viewport';

/**
 * Width of the scrollbar the fake shows while the plan overflows, in CSS pixels: the 15 px of a
 * desktop bar. A real browser takes it out of `clientWidth` and `clientHeight` and leaves the
 * offset box alone, which is exactly the gap R3-001 was about: «Ajustar» measured the viewport
 * of a plan that was still showing its bars.
 */
export const SCROLLBAR_SIZE = 15;

let zone: ScreenSize = { width: CANVAS.width, height: CANVAS.height };
const restores: (() => void)[] = [];
let installed = false;

function define(owner: object, key: string, descriptor: PropertyDescriptor): void {
  const previous = Object.getOwnPropertyDescriptor(owner, key);
  Object.defineProperty(owner, key, { configurable: true, ...descriptor });
  restores.push(() => {
    if (previous === undefined) delete (owner as Record<string, unknown>)[key];
    else Object.defineProperty(owner, key, previous);
  });
}

function isViewport(element: Element): boolean {
  return element.classList.contains(VIEWPORT_CLASS);
}

function isCanvas(element: Element): boolean {
  return element.tagName.toLowerCase() === 'svg' && element.classList.contains('canvas');
}

/** The box the scaled plan really has: its inline size, moved by the scroll of its zone. */
function canvasBox(svg: Element): { left: number; top: number; width: number; height: number } {
  const style = (svg as unknown as SVGElement).style;
  const width = Number.parseFloat(style.width);
  const height = Number.parseFloat(style.height);
  const viewport = svg.parentElement !== null && isViewport(svg.parentElement) ? svg.parentElement : null;
  return {
    left: origin.left - (viewport?.scrollLeft ?? 0),
    top: origin.top - (viewport?.scrollTop ?? 0),
    width: Number.isFinite(width) ? width : CANVAS.width,
    height: Number.isFinite(height) ? height : CANVAS.height,
  };
}

/** The size the plan asks for inside its zone, which is what makes the zone scroll. */
function contentSize(viewport: Element): ScreenSize {
  const svg = viewport.querySelector('svg.canvas');
  const box = svg === null ? null : canvasBox(svg);
  return {
    width: Math.round(Math.max(zone.width, box?.width ?? 0)),
    height: Math.round(Math.max(zone.height, box?.height ?? 0)),
  };
}

/** Which bars a plan of that size makes the zone show, as a browser lays them out. */
function barsOf(viewport: Element): { x: boolean; y: boolean } {
  const svg = viewport.querySelector('svg.canvas');
  if (svg === null) return { x: false, y: false };
  const box = canvasBox(svg);
  return {
    x: Math.round(box.width) > Math.round(zone.width),
    y: Math.round(box.height) > Math.round(zone.height),
  };
}

/** Installs the fake layout once. Later calls only remember the zone of the file. */
export function installCanvasLayout(): void {
  if (installed) return;
  installed = true;

  const realRect = Element.prototype.getBoundingClientRect;
  const realClientWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')?.get;
  const realClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')?.get;
  const realScrollWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')?.get;
  const realScrollHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')?.get;

  define(Element.prototype, 'getBoundingClientRect', {
    value: function (this: Element): DOMRect {
      if (!isCanvas(this)) return realRect.call(this);
      const box = canvasBox(this);
      return {
        ...box,
        x: box.left,
        y: box.top,
        right: box.left + box.width,
        bottom: box.top + box.height,
        toJSON: () => box,
      } as DOMRect;
    },
    writable: true,
  });

  // The bars live inside the border box: they shrink the client box and leave the offset one
  // untouched, which is what tells the room of a viewport that no longer overflows (R3-001).
  define(Element.prototype, 'clientWidth', {
    get(this: Element): number {
      if (!isViewport(this)) return realClientWidth?.call(this) ?? 0;
      return zone.width - (barsOf(this).y ? SCROLLBAR_SIZE : 0);
    },
  });
  define(Element.prototype, 'clientHeight', {
    get(this: Element): number {
      if (!isViewport(this)) return realClientHeight?.call(this) ?? 0;
      return zone.height - (barsOf(this).x ? SCROLLBAR_SIZE : 0);
    },
  });
  define(Element.prototype, 'scrollWidth', {
    get(this: Element): number {
      return isViewport(this) ? contentSize(this).width : (realScrollWidth?.call(this) ?? 0);
    },
  });
  define(Element.prototype, 'scrollHeight', {
    get(this: Element): number {
      return isViewport(this) ? contentSize(this).height : (realScrollHeight?.call(this) ?? 0);
    },
  });

  // `offsetWidth` and `offsetHeight` are the border box of the zone, which the bars never change
  // (R3-001). jsdom keeps them on `HTMLElement`, so the fake is installed there.
  const realOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')?.get;
  const realOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')?.get;
  define(HTMLElement.prototype, 'offsetWidth', {
    get(this: HTMLElement): number {
      return isViewport(this) ? zone.width : (realOffsetWidth?.call(this) ?? 0);
    },
  });
  define(HTMLElement.prototype, 'offsetHeight', {
    get(this: HTMLElement): number {
      return isViewport(this) ? zone.height : (realOffsetHeight?.call(this) ?? 0);
    },
  });
}

/** The room the canvas zone has on screen: the input of «Ajustar» (D96). */
export function setCanvasZone(size: ScreenSize): void {
  zone = { ...size };
}

/** The room the zone had before, so a test can put the file back as it was. */
export function canvasZone(): ScreenSize {
  return { ...zone };
}

/**
 * Where the plan starts on screen (R2-001). «Ajustar» centres a plan smaller than its frame, so
 * the corner of the drawing is not always the corner of the screen; a test that drags a device
 * there states the shift instead of copying the whole fake.
 */
export function setCanvasOrigin(next: { left: number; top: number }): void {
  origin = { ...next };
}

/** The origin the plan had before, so a test can put the file back as it was. */
export function canvasOrigin(): { left: number; top: number } {
  return { ...origin };
}

/** Puts the prototypes back, for the `afterAll` of a test file. */
export function restoreCanvasLayout(): void {
  for (const restore of restores.reverse()) restore();
  restores.length = 0;
  installed = false;
  zone = { width: CANVAS.width, height: CANVAS.height };
  origin = { left: 0, top: 0 };
}

/** The canvas currently on screen. */
export function canvasElement(): SVGSVGElement {
  const svg = document.querySelector('svg.canvas');
  if (svg === null) throw new Error('the canvas is not on screen');
  return svg as SVGSVGElement;
}

/** Where a point of the canvas lands on the screen with the scale and the scroll it has now. */
export function clientAt(point: Point): Point {
  const box = canvasElement().getBoundingClientRect();
  return {
    x: box.left + (point.x * box.width) / CANVAS.width,
    y: box.top + (point.y * box.height) / CANVAS.height,
  };
}
