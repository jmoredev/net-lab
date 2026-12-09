/**
 * Layout for the canvas, faked for jsdom (D96–D99).
 *
 * jsdom has no layout engine: every element reports an empty box and a scroll of zero, so the
 * canvas could neither scale nor be scrolled in a test. This helper installs the three pieces
 * of layout the canvas reads — `getBoundingClientRect`, and the client and scroll sizes of the
 * viewport — and computes them the way a browser would: the plan is drawn at the size the zoom
 * gave it (its inline width and height), inside a zone of `zone` CSS pixels, moved by the
 * scroll of that zone.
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
const ORIGIN = { left: 0, top: 0 };

const VIEWPORT_CLASS = 'canvas-zone__viewport';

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
    left: ORIGIN.left - (viewport?.scrollLeft ?? 0),
    top: ORIGIN.top - (viewport?.scrollTop ?? 0),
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

  define(Element.prototype, 'clientWidth', {
    get(this: Element): number {
      return isViewport(this) ? zone.width : (realClientWidth?.call(this) ?? 0);
    },
  });
  define(Element.prototype, 'clientHeight', {
    get(this: Element): number {
      return isViewport(this) ? zone.height : (realClientHeight?.call(this) ?? 0);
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
}

/** The room the canvas zone has on screen: the input of «Ajustar» (D96). */
export function setCanvasZone(size: ScreenSize): void {
  zone = { ...size };
}

/** The room the zone had before, so a test can put the file back as it was. */
export function canvasZone(): ScreenSize {
  return { ...zone };
}

/** Puts the prototypes back, for the `afterAll` of a test file. */
export function restoreCanvasLayout(): void {
  for (const restore of restores.reverse()) restore();
  restores.length = 0;
  installed = false;
  zone = { width: CANVAS.width, height: CANVAS.height };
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
