// @vitest-environment node
/**
 * D96 and D99, the arithmetic of the zoom.
 *
 * jsdom measures nothing, so the screen rectangle of the canvas is written by the test and the
 * zoom is checked as numbers: the steps of D96, the fit that never sinks under the 60 % of
 * S117, and the one conversion between the screen and the canvas (D99) at several scales and
 * several scroll offsets. What no test here can prove is how it looks on a screen.
 */
import { describe, expect, it } from 'vitest';
import {
  MIN_ZOOM,
  ZOOM_STEPS,
  canvasSizeAt,
  clientToCanvas,
  fitPercent,
  nextZoomStep,
  previousZoomStep,
  roomOfViewport,
} from '../canvasZoom';
import { CANVAS } from '../geometry';

/** The one conversion, read back the other way: a canvas point and a pointer on screen. */
function screenPointOf(box: { left: number; top: number; width: number; height: number }, point: { x: number; y: number }) {
  return {
    x: box.left + (point.x * box.width) / CANVAS.width,
    y: box.top + (point.y * box.height) / CANVAS.height,
  };
}

describe('the steps of the zoom (D96)', () => {
  it('lists 60, 75, 90, 100, 125, 150 and 200 %', () => {
    expect([...ZOOM_STEPS]).toEqual([60, 75, 90, 100, 125, 150, 200]);
    expect(MIN_ZOOM).toBe(60);
  });

  it('walks to the next and the previous step from any scale', () => {
    // From a step, the neighbours of the list.
    expect(nextZoomStep(60)).toBe(75);
    expect(nextZoomStep(100)).toBe(125);
    expect(previousZoomStep(100)).toBe(90);
    expect(previousZoomStep(75)).toBe(60);

    // From a scale the buttons did not choose — the one «Ajustar» lands on — the next step up
    // and the previous step down, never the scale it is already at.
    expect(nextZoomStep(72)).toBe(75);
    expect(previousZoomStep(72)).toBe(60);
    expect(nextZoomStep(63)).toBe(75);
    expect(previousZoomStep(199)).toBe(150);
  });

  it('has no step past either end, where the buttons are disabled', () => {
    expect(previousZoomStep(60)).toBeNull();
    expect(nextZoomStep(200)).toBeNull();
    // A whole walk of the list visits every step once and ends at the top.
    let percent = MIN_ZOOM;
    const walked = [percent];
    for (let next = nextZoomStep(percent); next !== null; next = nextZoomStep(percent)) {
      percent = next;
      walked.push(percent);
    }
    expect(walked).toEqual([...ZOOM_STEPS]);
  });
});

describe('the size at a scale (D96)', () => {
  it('makes 100 % one canvas unit per CSS pixel', () => {
    expect(canvasSizeAt(100)).toEqual({ width: CANVAS.width, height: CANVAS.height });
    expect(canvasSizeAt(200)).toEqual({ width: CANVAS.width * 2, height: CANVAS.height * 2 });
    expect(canvasSizeAt(60)).toEqual({ width: 744, height: 480 });
  });
});

describe('the scale of «Ajustar» (D96)', () => {
  it('fits the whole canvas in the room it has', () => {
    // A zone of 900×600: 900/1240 is the narrower side, 72.58 %, rounded down to 72.
    expect(fitPercent({ width: 900, height: 600 })).toBe(72);
    // A zone that holds the canvas exactly is 100 %, and one twice as big 200 %.
    expect(fitPercent({ width: CANVAS.width, height: CANVAS.height })).toBe(100);
    expect(fitPercent({ width: CANVAS.width * 2, height: CANVAS.height * 2 })).toBe(200);
    // Height is the tight side here: 500/800 = 62.5 %.
    expect(fitPercent({ width: 1200, height: 500 })).toBe(62);
  });

  it('never sinks below the legible minimum, whatever the room (S117)', () => {
    expect(fitPercent({ width: 500, height: 300 })).toBe(MIN_ZOOM);
    expect(fitPercent({ width: 100, height: 100 })).toBe(MIN_ZOOM);
    // The 31 % of the canvas before the compact panel is exactly what S117 forbids.
    expect(fitPercent({ width: 385, height: 615 })).toBe(MIN_ZOOM);
  });

  it('answers the minimum when the zone has no size at all', () => {
    // A hidden or not laid out zone must not produce 0 %, NaN or Infinity.
    expect(fitPercent({ width: 0, height: 0 })).toBe(MIN_ZOOM);
    expect(fitPercent({ width: 0, height: 600 })).toBe(MIN_ZOOM);
  });
});

describe('the one conversion between the pointer and the canvas (D99)', () => {
  const point = { x: 620, y: 400 };

  it('maps the pointer to canvas units at 100 %', () => {
    const box = { left: 240, top: 180, width: CANVAS.width, height: CANVAS.height };
    const screen = screenPointOf(box, point);
    expect(screen).toEqual({ x: 860, y: 580 });
    expect(clientToCanvas(screen.x, screen.y, box)).toEqual(point);
    // The corners of the plan land on the corners of the box.
    expect(clientToCanvas(box.left, box.top, box)).toEqual({ x: 0, y: 0 });
    expect(clientToCanvas(box.left + box.width, box.top + box.height, box)).toEqual({
      x: CANVAS.width,
      y: CANVAS.height,
    });
  });

  it('maps the pointer to canvas units at 60, 125 and 200 %', () => {
    for (const percent of [60, 75, 125, 200]) {
      const size = canvasSizeAt(percent);
      const box = { left: 12, top: 96, ...size };
      const screen = screenPointOf(box, point);
      const local = clientToCanvas(screen.x, screen.y, box);
      expect(local.x, `${percent} % x`).toBeCloseTo(point.x, 6);
      expect(local.y, `${percent} % y`).toBeCloseTo(point.y, 6);
    }
  });

  it('keeps the pointer on its canvas point at any scroll of the zone', () => {
    // A scrolled zone moves the plan under the viewport: the element is drawn higher and
    // further left, and the box the browser reports is the scrolled one (D98).
    for (const scroll of [
      { left: 0, top: 0 },
      { left: 120, top: 80 },
      { left: 500, top: 300 },
    ]) {
      for (const percent of [60, 100, 125, 200]) {
        const size = canvasSizeAt(percent);
        const box = { left: 12 - scroll.left, top: 96 - scroll.top, ...size };
        const screen = screenPointOf(box, point);
        const local = clientToCanvas(screen.x, screen.y, box);
        expect(local.x, `${percent} % at ${scroll.left}`).toBeCloseTo(point.x, 6);
        expect(local.y, `${percent} % at ${scroll.top}`).toBeCloseTo(point.y, 6);
      }
    }
  });

  it('answers the origin when the canvas is not laid out yet', () => {
    // jsdom and a hidden element report an empty box; the canvas is then at its origin.
    expect(clientToCanvas(300, 200, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('the room «Ajustar» measures (R3-001)', () => {
  it('reads the free viewport of a zone that is showing its own bars', () => {
    // A zone of 900×600 with both bars on screen: the client box is the one a browser reports
    // while the plan overflows, and the border box is the room it gets once it does not.
    const scrolling = {
      client: { width: 900 - 15, height: 600 - 15 },
      offset: { width: 900, height: 600 },
      border: { width: 2, height: 2 },
    };
    expect(roomOfViewport(scrolling)).toEqual({ width: 898, height: 598 });
    // And that room is the one of the same zone with no bars at all.
    const free = { client: { width: 898, height: 598 }, offset: { width: 900, height: 600 }, border: { width: 2, height: 2 } };
    expect(roomOfViewport(free)).toEqual(roomOfViewport(scrolling));
    // The bars must not cost a whole percent: it is the 72 % of the free zone, not 71 %.
    expect(fitPercent(roomOfViewport(scrolling))).toBe(72);
  });

  it('falls back to the client box when the zone is not laid out', () => {
    // A hidden zone reports an empty offset box; the client one is all there is to measure.
    expect(
      roomOfViewport({
        client: { width: 700, height: 430 },
        offset: { width: 0, height: 0 },
        border: { width: 0, height: 0 },
      }),
    ).toEqual({ width: 700, height: 430 });
    expect(
      roomOfViewport({
        client: { width: 0, height: 0 },
        offset: { width: 2, height: 2 },
        border: { width: 2, height: 2 },
      }),
    ).toEqual({ width: 0, height: 0 });
  });
});
