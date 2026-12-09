// @vitest-environment jsdom
/**
 * D99 with a plan that does not start at the screen origin, and D98 at the threshold.
 * `canvasFrame` always reports the plan at left 0, top 0, so nothing in the suite moves a
 * device with the centring a plan smaller than its frame gets; this file adds that box, the
 * 4 px boundary with the moment the pointer is captured, a press on a cable, and a press that
 * is released outside the plan before the threshold (found by the independent verifier).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { CANVAS } from '../geometry';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;
const origin = { left: 0, top: 0 };
const zone = { width: 1240, height: 800 };
const captures: Element[] = [];
const restores: (() => void)[] = [];

function boxOf(svg: Element): DOMRect {
  const style = (svg as unknown as SVGElement).style;
  const width = Number.parseFloat(style.width);
  const height = Number.parseFloat(style.height);
  const left = origin.left - ((svg.parentElement as HTMLElement | null)?.scrollLeft ?? 0);
  const top = origin.top - ((svg.parentElement as HTMLElement | null)?.scrollTop ?? 0);
  return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) } as DOMRect;
}
function define(owner: object, key: string, descriptor: PropertyDescriptor): void {
  const previous = Object.getOwnPropertyDescriptor(owner, key);
  Object.defineProperty(owner, key, { configurable: true, ...descriptor });
  restores.push(() => {
    if (previous === undefined) delete (owner as Record<string, unknown>)[key];
    else Object.defineProperty(owner, key, previous);
  });
}
const isCanvas = (el: Element): boolean => el.tagName.toLowerCase() === 'svg' && el.classList.contains('canvas');
const isViewport = (el: Element): boolean => el.classList.contains('canvas-zone__viewport');

beforeAll(() => {
  const realRect = Element.prototype.getBoundingClientRect;
  const realW = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')?.get;
  const realH = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')?.get;
  const realSW = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')?.get;
  const realSH = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')?.get;
  define(Element.prototype, 'getBoundingClientRect', {
    value: function (this: Element): DOMRect { return isCanvas(this) ? boxOf(this) : realRect.call(this); },
    writable: true,
  });
  define(Element.prototype, 'clientWidth', { get(this: Element) { return isViewport(this) ? zone.width : (realW?.call(this) ?? 0); } });
  define(Element.prototype, 'clientHeight', { get(this: Element) { return isViewport(this) ? zone.height : (realH?.call(this) ?? 0); } });
  define(Element.prototype, 'scrollWidth', {
    get(this: Element) {
      if (!isViewport(this)) return realSW?.call(this) ?? 0;
      const svg = this.querySelector('svg.canvas');
      return Math.round(Math.max(zone.width, svg === null ? 0 : boxOf(svg).width));
    },
  });
  define(Element.prototype, 'scrollHeight', {
    get(this: Element) {
      if (!isViewport(this)) return realSH?.call(this) ?? 0;
      const svg = this.querySelector('svg.canvas');
      return Math.round(Math.max(zone.height, svg === null ? 0 : boxOf(svg).height));
    },
  });
  define(Element.prototype, 'setPointerCapture', { value: function (this: Element) { captures.push(this); }, writable: true });
  define(Element.prototype, 'releasePointerCapture', { value: function () {}, writable: true });
  define(Element.prototype, 'hasPointerCapture', { value: () => false, writable: true });
  define(document, 'elementFromPoint', { value: () => document.body, writable: true });
});
afterAll(() => {
  for (const restore of restores.reverse()) restore();
  restores.length = 0;
});
beforeEach(() => {
  startWithWelcomeSeen();
  captures.length = 0;
  zone.width = CANVAS.width;
  zone.height = CANVAS.height;
  origin.left = 0;
  origin.top = 0;
});
afterEach(() => { cleanup(); localStorage.clear(); });

function canvasEl(): SVGSVGElement { return document.querySelector('svg.canvas') as SVGSVGElement; }
function percent(): string {
  return screen.getByRole('group', { name: ES['canvas.zoomGroup'] }).querySelector('[aria-live="polite"]')?.textContent ?? '';
}
function screenOf(p: { x: number; y: number }): { x: number; y: number } {
  const box = boxOf(canvasEl());
  return { x: box.left + (p.x * box.width) / CANVAS.width, y: box.top + (p.y * box.height) / CANVAS.height };
}
function pointer(step: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, at: { x: number; y: number }, buttons = step === 'pointerUp' ? 0 : 1): void {
  fireEvent[step](target, { clientX: at.x, clientY: at.y, pointerId: 1, pointerType: 'mouse', button: 0, buttons, isPrimary: true });
}
function deviceGroup(container: HTMLElement, name: string): Element {
  const found = Array.from(container.querySelectorAll('[data-device-id]')).find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(name + ' · ');
  });
  if (found === undefined) throw new Error('no device group for ' + name);
  return found;
}
function positionOf(group: Element): { x: number; y: number } {
  const m = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(group.getAttribute('transform') ?? '');
  if (m === null) throw new Error('no translate');
  return { x: Number(m[1]), y: Number(m[2]) };
}
function renderApp(): { user: User; container: HTMLElement } {
  const user = userEvent.setup();
  return { user, container: render(<App />).container };
}

describe('D99: the pointer of a plan centred in its frame', () => {
  it('moves a device to the pointer at 60 % with the plan at (78, 60)', async () => {
    zone.width = 900;
    zone.height = 600;
    const { user, container } = renderApp();
    expect(percent()).toBe('72 %');
    await user.click(screen.getByRole('button', { name: ES['canvas.zoomOut'] }));
    expect(percent()).toBe('60 %');
    origin.left = 78;
    origin.top = 60;
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    const router = deviceGroup(container, 'Router');
    const at = positionOf(router);

    pointer('pointerDown', router, screenOf({ x: at.x + 44, y: at.y + 44 }));
    pointer('pointerMove', router, screenOf({ x: 500, y: 300 }));
    pointer('pointerUp', router, screenOf({ x: 500, y: 300 }));

    expect(positionOf(router).x).toBeCloseTo(500 - 44, 2);
    expect(positionOf(router).y).toBeCloseTo(300 - 44, 2);
  });
});

describe('D98: the threshold, the capture and the cables', () => {
  it('pans at 4 px and captures only from then on', async () => {
    zone.width = 700;
    zone.height = 430;
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['canvas.zoomOut'] }));
    const viewport = document.querySelector('.canvas-zone__viewport') as HTMLElement;
    const background = container.querySelector('.canvas__background') as Element;

    pointer('pointerDown', background, { x: 400, y: 300 });
    expect(captures).toHaveLength(0);
    pointer('pointerMove', background, { x: 396.1, y: 300 }); // 3.9 px
    expect(viewport.scrollLeft).toBe(0);
    expect(captures).toHaveLength(0);
    pointer('pointerMove', background, { x: 396, y: 300 }); // 4 px
    expect(viewport.scrollLeft).toBeCloseTo(4, 5);
    expect(captures).toEqual([canvasEl()]);
    pointer('pointerUp', background, { x: 396, y: 300 });
    expect(viewport.className).not.toContain('panning');
  });

  it('does not pan from a press on a cable', async () => {
    zone.width = 700;
    zone.height = 430;
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(screen.getByRole('button', { name: ES['kind.laptop'] }));
    const viewport = document.querySelector('.canvas-zone__viewport') as HTMLElement;
    const router = deviceGroup(container, 'Router');
    const routerAt = positionOf(router);
    const laptopAt = positionOf(deviceGroup(container, 'Portátil-1'));
    const lan3 = { x: routerAt.x + 52.8, y: routerAt.y + 88 };
    const eth = { x: laptopAt.x, y: laptopAt.y + 44 };
    pointer('pointerDown', router, screenOf(lan3));
    pointer('pointerMove', router, screenOf(eth));
    pointer('pointerUp', router, screenOf(eth));
    const cable = container.querySelector('line.cable__hit') as Element;
    pointer('pointerDown', cable, { x: 200, y: 200 });
    pointer('pointerMove', cable, { x: 320, y: 260 });
    pointer('pointerUp', cable, { x: 320, y: 260 });
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
  });

  it('forgets a press released outside the plan before the threshold', async () => {
    zone.width = 700;
    zone.height = 430;
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['canvas.zoomOut'] }));
    const viewport = document.querySelector('.canvas-zone__viewport') as HTMLElement;
    const background = container.querySelector('.canvas__background') as Element;

    pointer('pointerDown', background, { x: 400, y: 300 });
    pointer('pointerMove', background, { x: 398, y: 300 }); // 2 px: still a click
    pointer('pointerUp', document.body, { x: 398, y: 300 }); // released outside the plan
    // A later move over the plan with a button down (a drag that began elsewhere) must not pan.
    pointer('pointerMove', background, { x: 200, y: 300 });
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
  });
});
