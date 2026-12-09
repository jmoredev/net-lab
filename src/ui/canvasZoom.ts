import type { Point } from '../domain/types';
import { CANVAS } from './geometry';

/**
 * Zoom and panning of the canvas (S115–S118, D96–D100).
 *
 * Everything here is a pure function of numbers a test can state, because jsdom measures
 * nothing: the screen rectangle of the canvas is handed in, never measured inside. The one
 * conversion between the pointer and the canvas (D99) lives here too, so every gesture of
 * the canvas — moving a device, dragging a cable, dropping one from the palette — reads the
 * same arithmetic, whichever scale and whatever scroll the plan has.
 */

/**
 * The steps of the «+» and «−» buttons (D96), in percent. They are not the only scales on
 * screen — «Ajustar» lands on any integer percent — but they are the ones the buttons walk.
 */
export const ZOOM_STEPS = [60, 75, 90, 100, 125, 150, 200] as const;

/**
 * The legible minimum (S117, D96): «Ajustar» never goes below 60 %, the scale at which the
 * names of the devices still read on a 14-inch laptop. Below it the plan scrolls instead.
 */
export const MIN_ZOOM = 60;

/** A rectangle of the screen in CSS pixels, as `getBoundingClientRect` answers it. */
export interface ScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Size of a rectangle of the screen, in CSS pixels. */
export interface ScreenSize {
  width: number;
  height: number;
}

/**
 * What a scrolling viewport reports of itself, in CSS pixels (R3-001): the client box, which the
 * bars shrink while the plan overflows, the offset box, which they never move, and the width of
 * the border the offset box also counts.
 */
export interface ViewportMetrics {
  client: ScreenSize;
  offset: ScreenSize;
  border: ScreenSize;
}

/**
 * The one conversion between the screen and the canvas (D99).
 *
 * The canvas is drawn at `CANVAS` units in a box that the scale sizes, so the same arithmetic
 * covers every case: at 100 % one unit is one CSS pixel, and the rectangle of the element
 * already carries the scale, the border and the scroll of its container — a scrolled plan is
 * simply an element that moved under the viewport, which is what `getBoundingClientRect`
 * reports. A box with no size (an element that is not laid out yet) answers the origin, which
 * is the point an unmounted canvas would have.
 */
export function clientToCanvas(clientX: number, clientY: number, box: ScreenBox): Point {
  const scaleX = box.width / CANVAS.width;
  const scaleY = box.height / CANVAS.height;
  if (!(scaleX > 0) || !(scaleY > 0)) return { x: 0, y: 0 };
  return { x: (clientX - box.left) / scaleX, y: (clientY - box.top) / scaleY };
}

/** Size on screen of the whole canvas at a scale in percent: 100 % is 1240×800 CSS pixels. */
export function canvasSizeAt(percent: number): ScreenSize {
  return { width: (CANVAS.width * percent) / 100, height: (CANVAS.height * percent) / 100 };
}

/**
 * The scale «Ajustar» picks (D96): the biggest integer percent at which the whole canvas fits
 * in `available`, and never under the legible minimum of S117. The whole percent is rounded
 * down so the plan never asks for a scrollbar it does not need, and so the percentage on
 * screen is exactly the scale that is drawn.
 */
export function fitPercent(available: ScreenSize): number {
  if (!(available.width > 0) || !(available.height > 0)) return MIN_ZOOM;
  const whole = Math.min(available.width / CANVAS.width, available.height / CANVAS.height) * 100;
  return Math.max(MIN_ZOOM, Math.floor(whole));
}

/**
 * The room a viewport gives the plan once it no longer overflows (R3-001, D96).
 *
 * `clientWidth` and `clientHeight` shrink while the bars of S118 are on screen, so «Ajustar»
 * measured a zone 15 px smaller than the one the fitted plan would get and landed a whole
 * percent short. The offset box is the border box, which no bar moves, so it tells the room of
 * the free viewport; its border is taken out because the client box never counted it. A zone
 * that is not laid out at all answers the client box, which is the only measurement there is.
 */
export function roomOfViewport({ client, offset, border }: ViewportMetrics): ScreenSize {
  const width = offset.width > border.width ? offset.width - border.width : client.width;
  const height = offset.height > border.height ? offset.height - border.height : client.height;
  return { width: Math.max(0, width), height: Math.max(0, height) };
}

/** The step «+» goes to from `percent`, or `null` at the top, where the button is disabled. */
export function nextZoomStep(percent: number): number | null {
  return ZOOM_STEPS.find((step) => step > percent) ?? null;
}

/** The step «−» goes to from `percent`, or `null` at the bottom, where it is disabled. */
export function previousZoomStep(percent: number): number | null {
  const below = ZOOM_STEPS.filter((step) => step < percent);
  return below.length === 0 ? null : below[below.length - 1];
}
