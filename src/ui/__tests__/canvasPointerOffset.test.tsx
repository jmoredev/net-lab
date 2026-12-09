// @vitest-environment jsdom
/**
 * D99 with a plan that does not start at the screen origin, and D98 without the hand.
 *
 * `canvasFrame` reports the plan at left 0, top 0 unless a test states an origin, so nothing in
 * the rest of the suite moves a device with the centring a plan smaller than its frame gets;
 * this file states that shift through `setCanvasOrigin` (R2-001) and checks the one conversion
 * of D99 there, a press that lands on a cable, and that a press on the plan does not scroll it
 * any more (D98: only the hand moves the plan).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';
import {
  canvasElement,
  clientAt,
  installCanvasLayout,
  restoreCanvasLayout,
  setCanvasOrigin,
  setCanvasZone,
} from './canvasFrame';

type User = ReturnType<typeof userEvent.setup>;
const captures: Element[] = [];
const restores: (() => void)[] = [];

function define(owner: object, key: string, descriptor: PropertyDescriptor): void {
  const previous = Object.getOwnPropertyDescriptor(owner, key);
  Object.defineProperty(owner, key, { configurable: true, ...descriptor });
  restores.push(() => {
    if (previous === undefined) delete (owner as Record<string, unknown>)[key];
    else Object.defineProperty(owner, key, previous);
  });
}

beforeAll(() => {
  installCanvasLayout();
  define(Element.prototype, 'setPointerCapture', { value: function (this: Element) { captures.push(this); }, writable: true });
  define(Element.prototype, 'releasePointerCapture', { value: function () {}, writable: true });
  define(Element.prototype, 'hasPointerCapture', { value: () => false, writable: true });
  define(document, 'elementFromPoint', { value: () => document.body, writable: true });
});
afterAll(() => {
  for (const restore of restores.reverse()) restore();
  restores.length = 0;
  restoreCanvasLayout();
});
beforeEach(() => {
  startWithWelcomeSeen();
  captures.length = 0;
  setCanvasZone({ width: 1240, height: 800 });
  setCanvasOrigin({ left: 0, top: 0 });
});
afterEach(() => { cleanup(); localStorage.clear(); });

function percent(): string {
  return screen.getByRole('group', { name: ES['canvas.zoomGroup'] }).querySelector('[aria-live="polite"]')?.textContent ?? '';
}
function viewportOf(container: HTMLElement): HTMLElement {
  return container.querySelector('.canvas-zone__viewport') as HTMLElement;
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
    setCanvasZone({ width: 900, height: 600 });
    const { user, container } = renderApp();
    expect(percent()).toBe('72 %');
    await user.click(screen.getByRole('button', { name: ES['canvas.zoomOut'] }));
    expect(percent()).toBe('60 %');
    setCanvasOrigin({ left: 78, top: 60 });
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    const router = deviceGroup(container, 'Router');
    const at = positionOf(router);

    pointer('pointerDown', router, clientAt({ x: at.x + 44, y: at.y + 44 }));
    pointer('pointerMove', router, clientAt({ x: 500, y: 300 }));
    pointer('pointerUp', router, clientAt({ x: 500, y: 300 }));

    expect(positionOf(router).x).toBeCloseTo(500 - 44, 2);
    expect(positionOf(router).y).toBeCloseTo(300 - 44, 2);
  });
});

describe('D98: without the hand the plan never follows the pointer', () => {
  it('does not scroll and does not capture from a press on the empty background', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['canvas.zoomIn'] }));
    expect(percent()).toBe('125 %');
    const viewport = viewportOf(container);
    const background = container.querySelector('.canvas__background') as Element;

    pointer('pointerDown', background, { x: 400, y: 300 });
    pointer('pointerMove', background, { x: 200, y: 150 });
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
    expect(captures).toEqual([]);
    pointer('pointerUp', background, { x: 200, y: 150 });
  });

  it('does not scroll from a press on a cable, and the cable is still picked', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(screen.getByRole('button', { name: ES['kind.laptop'] }));
    const viewport = viewportOf(container);
    const router = deviceGroup(container, 'Router');
    const routerAt = positionOf(router);
    const laptopAt = positionOf(deviceGroup(container, 'Portátil-1'));
    const lan3 = { x: routerAt.x + 52.8, y: routerAt.y + 88 };
    const eth = { x: laptopAt.x, y: laptopAt.y + 44 };
    pointer('pointerDown', router, clientAt(lan3));
    pointer('pointerMove', router, clientAt(eth));
    pointer('pointerUp', router, clientAt(eth));

    const cable = container.querySelector('line.cable__hit') as Element;
    pointer('pointerDown', cable, { x: 200, y: 200 });
    pointer('pointerMove', cable, { x: 320, y: 260 });
    pointer('pointerUp', cable, { x: 320, y: 260 });
    fireEvent.click(cable);

    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
    // The press reached the cable and not the plan (D98: the background no longer moves).
    expect(container.querySelector('line.cable--selected')).not.toBeNull();
    expect(canvasElement()).not.toBeNull();
  });
});
