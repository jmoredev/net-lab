// @vitest-environment jsdom
/**
 * D98 as rewritten in L8 (S116, S118): the hand button, and a plan that only moves with it.
 *
 * The background drag of T1 is gone because it fought with the drag that connects cables (L8).
 * What this file pins down, through the interface a student uses:
 *   - without the hand, every pointer gesture behaves as before the zoom existed: a drag on the
 *     empty plan scrolls nothing and a plain click still deselects, while devices and cables
 *     are dragged exactly where the pointer is;
 *   - with the hand pressed, a drag anywhere on the plan — the void, a device, a socket, a
 *     cable — only scrolls the zone, and nothing of the lab changes;
 *   - the button says its state with `aria-pressed`, Escape turns it off, it is disabled while
 *     there is nothing to scroll, and it switches itself off when the plan stops overflowing or
 *     a new lab is loaded (D100).
 *
 * jsdom paints nothing, so the screen is faked by `canvasFrame`. Nothing here claims how it looks.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';
import { propertyOf } from './cssSheet';
import {
  clientAt,
  installCanvasLayout,
  restoreCanvasLayout,
  setCanvasZone,
} from './canvasFrame';

type User = ReturnType<typeof userEvent.setup>;

interface Point {
  x: number;
  y: number;
}

const undo: (() => void)[] = [];

function install(owner: object, key: string, value: unknown): void {
  const record = owner as Record<string, unknown>;
  const hadOwn = Object.prototype.hasOwnProperty.call(record, key);
  const previous = record[key];
  record[key] = value;
  undo.push(() => {
    if (hadOwn) record[key] = previous;
    else delete record[key];
  });
}

beforeAll(() => {
  installCanvasLayout();
  install(Element.prototype, 'setPointerCapture', () => {});
  install(Element.prototype, 'releasePointerCapture', () => {});
  install(Element.prototype, 'hasPointerCapture', () => false);
  install(document, 'elementFromPoint', () => document.body);
});

afterAll(() => {
  for (const restore of undo.reverse()) restore();
  undo.length = 0;
  restoreCanvasLayout();
});

beforeEach(() => {
  startWithWelcomeSeen();
  setCanvasZone({ width: 1240, height: 800 });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/* ------------------------------------------------------------------------------------
 * Driving the canvas
 * ---------------------------------------------------------------------------------- */

function renderApp(): { user: User; container: HTMLElement } {
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, container: view.container };
}

function zoomButton(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

function handButton(name: string = ES['canvas.pan']): HTMLButtonElement {
  return zoomButton(name);
}

function percentOnScreen(): string {
  const live = screen
    .getByRole('group', { name: ES['canvas.zoomGroup'] })
    .querySelector('[aria-live="polite"]');
  if (live === null) throw new Error('the zoom group announces no percentage');
  return live.textContent ?? '';
}

function viewportOf(container: HTMLElement): HTMLElement {
  const viewport = container.querySelector('.canvas-zone__viewport');
  if (viewport === null) throw new Error('the canvas zone holds no viewport');
  return viewport as HTMLElement;
}

function background(container: HTMLElement): Element {
  const found = container.querySelector('.canvas__background');
  if (found === null) throw new Error('the canvas draws no background');
  return found;
}

function deviceGroup(container: HTMLElement, name: string): Element {
  const found = Array.from(container.querySelectorAll('[data-device-id]')).find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

function positionOf(group: Element): Point {
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(group.getAttribute('transform') ?? '');
  if (match === null) throw new Error('the device carries no translate');
  return { x: Number(match[1]), y: Number(match[2]) };
}

function pointer(step: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, at: Point): void {
  fireEvent[step](target, {
    clientX: at.x,
    clientY: at.y,
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    buttons: step === 'pointerUp' ? 0 : 1,
    isPrimary: true,
  });
}

/** Drags with the button down from `from` to `to` over `target`, as a browser sends it. */
function drag(target: Element, from: Point, to: Point): void {
  pointer('pointerDown', target, from);
  pointer('pointerMove', target, to);
  pointer('pointerUp', target, to);
}

/** The state of the lab a drag must not touch: positions, cables and the selection. */
function snapshotOf(container: HTMLElement, name: string): string {
  return JSON.stringify({
    position: positionOf(deviceGroup(container, name)),
    cables: container.querySelectorAll('line.cable').length,
    selected: container.querySelector('.device__selection')?.closest('[data-device-id]')?.getAttribute('data-device-id') ?? null,
  });
}

/** A device of the lab, selected, so a change of the selection is visible. */
function selectInternet(container: HTMLElement): Element {
  // `fireEvent` and not `user.click`: jsdom has no layout, and a `g` of an SVG is not a target
  // user-event would accept.
  const internet = deviceGroup(container, 'Internet');
  fireEvent.click(internet);
  expect(internet.querySelector('.device__selection')).not.toBeNull();
  return internet;
}

/* ------------------------------------------------------------------------------------
 * The button of D98
 * ---------------------------------------------------------------------------------- */

describe('the hand button of D98', () => {
  it('sits in the zoom group as a real button and says its state with aria-pressed', async () => {
    const { user, container } = renderApp();
    // At 100 % the whole plan is in the zone: there is nothing to scroll, so the hand waits.
    expect(percentOnScreen()).toBe('100 %');
    const hand = handButton();
    expect(hand.getAttribute('type')).toBe('button');
    expect(hand.getAttribute('aria-pressed')).toBe('false');
    expect(hand.disabled).toBe(true);
    // It carries a drawing of a hand, hidden from the reader: the name is the button's own.
    expect(hand.querySelector('[aria-hidden="true"]')).not.toBeNull();

    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');
    expect(hand.disabled).toBe(false);
    expect(hand.getAttribute('aria-pressed')).toBe('false');

    await user.click(hand);
    expect(hand.getAttribute('aria-pressed')).toBe('true');
    expect(viewportOf(container).className).toContain('canvas-zone__viewport--hand');

    // Pressing it again turns it off, and the plan stops promising a drag.
    await user.click(hand);
    expect(hand.getAttribute('aria-pressed')).toBe('false');
    expect(viewportOf(container).className).not.toContain('canvas-zone__viewport--hand');
  });

  it('turns off with Escape', async () => {
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
    expect(viewportOf(container).className).not.toContain('canvas-zone__viewport--hand');
  });

  it('is named «Pan the plan» in English', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['lang.en'] }));
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));

    const hand = screen.getByRole('button', { name: 'Pan the plan' }) as HTMLButtonElement;
    expect(hand.disabled).toBe(false);
    expect(hand.getAttribute('aria-pressed')).toBe('false');
  });

  it('switches itself off when the plan stops overflowing', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');

    // «Ajustar» brings the whole plan back into the zone: nothing is left to scroll.
    await user.click(zoomButton(ES['canvas.zoomFitLabel']));
    expect(percentOnScreen()).toBe('100 %');
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
    expect(handButton().disabled).toBe(true);
    expect(viewportOf(container).className).not.toContain('canvas-zone__viewport--hand');

    // The same happens through a window that grows: the plan fits at 100 % again.
    setCanvasZone({ width: 700, height: 430 });
    fireEvent(window, new Event('resize'));
    expect(percentOnScreen()).toBe('60 %');
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');
    setCanvasZone({ width: 1240, height: 800 });
    fireEvent(window, new Event('resize'));
    expect(percentOnScreen()).toBe('100 %');
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
  });

  it('switches itself off when a new lab is loaded (D100)', async () => {
    setCanvasZone({ width: 700, height: 430 });
    const { user } = renderApp();
    expect(percentOnScreen()).toBe('60 %');
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');

    // The plan still overflows at 60 %: only the new lab can turn the hand off here.
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
    await user.click(screen.getByRole('menuitem', { name: ES['header.loadExample'] }));
    expect(percentOnScreen()).toBe('60 %');
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
  });
});

/* ------------------------------------------------------------------------------------
 * The gestures of D98
 * ---------------------------------------------------------------------------------- */

describe('without the hand the plan never follows the pointer (D98)', () => {
  it('does not scroll on a background drag, and a plain click still deselects', async () => {
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');
    const viewport = viewportOf(container);
    const internet = selectInternet(container);

    drag(background(container), { x: 400, y: 320 }, { x: 40, y: 40 });
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
    expect(internet.querySelector('.device__selection')).not.toBeNull();

    fireEvent.click(background(container));
    expect(internet.querySelector('.device__selection')).toBeNull();
  });

  it('still drags a device to the pointer at 125 % with the plan scrolled', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);
    viewport.scrollLeft = 120;
    viewport.scrollTop = 80;

    const router = deviceGroup(container, 'Router');
    drag(router, clientAt({ x: 48 + 44, y: 168 + 44 }), clientAt({ x: 400, y: 300 }));

    expect(positionOf(router).x).toBeCloseTo(400 - 44, 2);
    expect(positionOf(router).y).toBeCloseTo(300 - 44, 2);
    expect(viewport.scrollLeft).toBe(120);
    expect(viewport.scrollTop).toBe(80);
  });
});

describe('with the hand on, a drag only scrolls the plan (D98)', () => {
  it('scrolls by the drag over the empty background and changes nothing of the lab', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');
    const internet = selectInternet(container);
    const before = snapshotOf(container, 'Router');
    const viewport = viewportOf(container);
    await user.click(handButton());

    drag(background(container), { x: 400, y: 320 }, { x: 340, y: 280 });

    // The plan followed the pointer: 60 px to the right and 40 px down.
    expect(viewport.scrollLeft).toBe(60);
    expect(viewport.scrollTop).toBe(40);
    expect(viewport.className).not.toContain('canvas-zone__viewport--panning');
    expect(snapshotOf(container, 'Router')).toBe(before);
    expect(internet.querySelector('.device__selection')).not.toBeNull();

    // The click a browser sends after the release belongs to the drag: it deselects nothing.
    fireEvent.click(background(container));
    expect(internet.querySelector('.device__selection')).not.toBeNull();
  });

  it('stops following the pointer when Escape turns the hand off in the middle of a drag', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const internet = selectInternet(container);
    const viewport = viewportOf(container);
    await user.click(handButton());

    pointer('pointerDown', background(container), { x: 400, y: 320 });
    pointer('pointerMove', background(container), { x: 380, y: 310 });
    expect(viewport.scrollLeft).toBe(20);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handButton().getAttribute('aria-pressed')).toBe('false');

    // Without the hand, the rest of that press is no longer a pan…
    pointer('pointerMove', background(container), { x: 300, y: 260 });
    expect(viewport.scrollLeft).toBe(20);
    expect(viewport.scrollTop).toBe(10);
    expect(viewport.className).not.toContain('canvas-zone__viewport--panning');
    pointer('pointerUp', background(container), { x: 300, y: 260 });
    // …and the click its release sends still belongs to the drag: it deselects nothing.
    fireEvent.click(background(container));
    expect(internet.querySelector('.device__selection')).not.toBeNull();
  });

  it('scrolls instead of moving a device, and the device keeps its place', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);
    const router = deviceGroup(container, 'Router');
    const before = positionOf(router);
    await user.click(handButton());

    const grab = clientAt({ x: before.x + 44, y: before.y + 44 });
    pointer('pointerDown', router, grab);
    expect(viewport.className).toContain('canvas-zone__viewport--panning');
    pointer('pointerMove', router, { x: grab.x - 120, y: grab.y - 90 });
    pointer('pointerUp', router, { x: grab.x - 120, y: grab.y - 90 });

    expect(viewport.scrollLeft).toBe(120);
    expect(viewport.scrollTop).toBe(90);
    expect(positionOf(router)).toEqual(before);
    expect(viewport.className).not.toContain('canvas-zone__viewport--panning');
  });

  it('scrolls instead of starting a cable from a socket', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(screen.getByRole('button', { name: ES['kind.laptop'] }));
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);
    const router = deviceGroup(container, 'Router');
    const routerAt = positionOf(router);
    const before = snapshotOf(container, 'Router');
    await user.click(handButton());

    const lan3 = { x: routerAt.x + 88 * 0.6, y: routerAt.y + 88 };
    // The press starts on the socket and travels up and to the left, which scrolls the plan
    // towards its top left corner: the point under the pointer is the one that moves away.
    const away = { x: lan3.x - 200, y: lan3.y - 160 };
    const socket = screen.getByRole('button', { name: 'Router, LAN 3' });
    drag(socket, clientAt(lan3), clientAt(away));

    expect(viewport.scrollLeft).toBeCloseTo(clientAt(lan3).x - clientAt(away).x, 2);
    expect(viewport.scrollTop).toBeCloseTo(clientAt(lan3).y - clientAt(away).y, 2);
    expect(container.querySelectorAll('line.cable')).toHaveLength(0);
    expect(snapshotOf(container, 'Router')).toBe(before);
  });

  it('scrolls instead of picking a cable', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(screen.getByRole('button', { name: ES['kind.laptop'] }));
    const router = deviceGroup(container, 'Router');
    const routerAt = positionOf(router);
    const laptopAt = positionOf(deviceGroup(container, 'Portátil-1'));
    const lan3 = { x: routerAt.x + 52.8, y: routerAt.y + 88 };
    const ethernet = { x: laptopAt.x, y: laptopAt.y + 44 };
    drag(router, clientAt(lan3), clientAt(ethernet));
    const cable = container.querySelector('line.cable__hit') as Element;
    expect(cable).not.toBeNull();

    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);
    await user.click(handButton());
    drag(cable, { x: 500, y: 300 }, { x: 440, y: 260 });

    expect(viewport.scrollLeft).toBe(60);
    expect(viewport.scrollTop).toBe(40);
    expect(container.querySelector('line.cable--selected')).toBeNull();
    // The hand is only a way to move the plan: it never turns on by itself.
    expect(handButton().getAttribute('aria-pressed')).toBe('true');
  });
});

/* ------------------------------------------------------------------------------------
 * The sheet of D98: no text is ever selected, and the cursor says what a drag does
 * ---------------------------------------------------------------------------------- */

describe('the canvas in the stylesheet (D98)', () => {
  it('never selects text on the plan and shows the hand only with the hand on', () => {
    // L8: dragging the plan selected the caption of a device instead of moving anything.
    expect(propertyOf('.canvas-zone', 'user-select')).toBe('none');
    // The open hand while the hand is on, the closed one while the plan follows the pointer.
    expect(propertyOf('.canvas-zone__viewport--hand', 'cursor')).toBe('grab');
    expect(propertyOf('.canvas-zone__viewport--panning', 'cursor')).toBe('grabbing');
    // The plain viewport promises nothing: without the hand every gesture is the old one. R2-002:
    // the rule the sheet really has, instead of a class of `--pannable` that nothing writes.
    expect(['grab', 'grabbing']).not.toContain(propertyOf('.canvas-zone__viewport', 'cursor'));
    // And with the hand on nothing inside the plan offers another cursor: a drag scrolls,
    // whatever it lands on — a device, a socket or a cable.
    expect(propertyOf('.canvas-zone__viewport--hand .canvas *', 'cursor')).toBe('inherit');
  });
});
