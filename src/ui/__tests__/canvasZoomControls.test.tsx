// @vitest-environment jsdom
/**
 * The zoom of the canvas, its controls, the 60 % floor, the scroll and the panning
 * (S115–S118, D96–D100), driven through the interface a student uses.
 *
 * jsdom paints nothing, so the screen is faked by `canvasFrame`: the plan is drawn at the size
 * the zoom gives it inside a zone of a stated size and can be scrolled, which is all the
 * arithmetic of D96 and D99 needs. Every gesture is checked by where it lands in canvas units,
 * at a scale that is not 1 and with the plan scrolled; nothing here claims how it looks.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { PALETTE_MIME } from '../palette';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';
import { pxIn, propertyOf } from './cssSheet';
import {
  canvasElement,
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

/* ------------------------------------------------------------------------------------
 * jsdom gaps: no pointer capture, no hit testing and no layout
 * ---------------------------------------------------------------------------------- */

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

const confirmSpy = vi.fn(() => true);

beforeAll(() => {
  installCanvasLayout();
  install(Element.prototype, 'setPointerCapture', () => {});
  install(Element.prototype, 'releasePointerCapture', () => {});
  install(Element.prototype, 'hasPointerCapture', () => false);
  // Nothing of the canvas is dropped on the palette: no device is deleted by a release.
  install(document, 'elementFromPoint', () => document.body);
  install(window, 'confirm', confirmSpy);
});

afterAll(() => {
  for (const restore of undo.reverse()) restore();
  undo.length = 0;
  restoreCanvasLayout();
});

beforeEach(() => {
  startWithWelcomeSeen();
  confirmSpy.mockClear();
  // The room of the canvas at 1366×620 before the zoom is adjusted by each test.
  setCanvasZone({ width: 900, height: 600 });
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

/** The group of the zoom, named as D97 asks. */
function zoomGroup(name: string = ES['canvas.zoomGroup']): HTMLElement {
  return screen.getByRole('group', { name });
}

/** The percentage on screen, read from the live region of the group (D97). */
function percentOnScreen(name: string = ES['canvas.zoomGroup']): string {
  const live = zoomGroup(name).querySelector('[aria-live="polite"]');
  if (live === null) throw new Error('the zoom group announces no percentage');
  return live.textContent ?? '';
}

function zoomButton(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

/** The scrollable zone that holds the plan (D98). */
function viewportOf(container: HTMLElement): HTMLElement {
  const viewport = container.querySelector('.canvas-zone__viewport');
  if (viewport === null) throw new Error('the canvas zone holds no viewport');
  return viewport as HTMLElement;
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** The device group of the canvas, found by its caption. */
function deviceGroup(container: HTMLElement, name: string): Element {
  const groups = Array.from(container.querySelectorAll('[data-device-id]'));
  const found = groups.find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

/** Where a device is drawn, in canvas units. */
function positionOf(group: Element): Point {
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(group.getAttribute('transform') ?? '');
  if (match === null) throw new Error('the device carries no translate');
  return { x: Number(match[1]), y: Number(match[2]) };
}

/** One pointer step at explicit screen coordinates (D99: the screen, not the canvas). */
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

/** A device dropped from the palette at a point of the screen. */
function dropOnCanvas(at: Point, kind: string): void {
  const data: Record<string, string> = { [PALETTE_MIME]: kind, 'text/plain': kind };
  // jsdom has no `DragEvent`, and a plain `Event` drops the coordinates of the pointer: the
  // drop of a palette device is a mouse event carrying the payload, which is what a browser
  // sends and what the canvas reads (D99).
  const event = new MouseEvent('drop', {
    bubbles: true,
    cancelable: true,
    clientX: at.x,
    clientY: at.y,
  });
  Object.defineProperty(event, 'dataTransfer', {
    value: { getData: (type: string) => data[type] ?? '' },
  });
  fireEvent(canvasElement(), event);
}

/* ------------------------------------------------------------------------------------
 * D97: the controls
 * ---------------------------------------------------------------------------------- */

describe('the zoom controls (D97)', () => {
  it('draws the group with a real button per action and the current percentage', () => {
    const { container } = renderApp();

    const group = zoomGroup();
    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons).toHaveLength(3);
    for (const button of buttons) expect(button.getAttribute('type')).toBe('button');

    expect(zoomButton(ES['canvas.zoomOut'])).not.toBeNull();
    expect(zoomButton(ES['canvas.zoomIn'])).not.toBeNull();
    expect(zoomButton(ES['canvas.zoomFitLabel'])).not.toBeNull();
    expect(percentOnScreen()).toBe('72 %');
    // The percentage is announced without interrupting: the fit of D96 lands on 72 here.
    expect(group.querySelector('[aria-live="polite"]')?.textContent).toBe('72 %');
    // The controls live in the zone of the canvas, out of the scroll of the plan.
    expect(container.querySelector('.canvas-zone')?.contains(group)).toBe(true);
    expect(viewportOf(container).contains(group)).toBe(false);
  });

  it('walks the steps of D96 with «+» and «−» and disables them at both ends', async () => {
    const { user } = renderApp();
    const closer = zoomButton(ES['canvas.zoomIn']);
    const away = zoomButton(ES['canvas.zoomOut']);

    // The fit is 72 %: the first step up is 75 and the first one down is 60, never 72 again.
    await user.click(closer);
    expect(percentOnScreen()).toBe('75 %');
    for (const expected of ['90 %', '100 %', '125 %', '150 %', '200 %']) {
      await user.click(closer);
      expect(percentOnScreen()).toBe(expected);
    }
    expect(closer.disabled).toBe(true);
    expect(away.disabled).toBe(false);

    for (const expected of ['150 %', '125 %', '100 %', '90 %', '75 %', '60 %']) {
      await user.click(away);
      expect(percentOnScreen()).toBe(expected);
    }
    expect(away.disabled).toBe(true);
    expect(closer.disabled).toBe(false);
  });

  it('«Ajustar» fits the plan in the room it has and never sinks below the minimum', async () => {
    const { user, container } = renderApp();
    expect(percentOnScreen()).toBe('72 %');
    expect(canvasElement().style.width).toBe('892.8px');

    // A manual scale is not the fit of the room any more.
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('75 %');
    expect(canvasElement().style.width).toBe('930px');

    // The zone of a small window would fit at 56 %, and S117 forbids going under 60 %.
    setCanvasZone({ width: 700, height: 430 });
    await user.click(zoomButton(ES['canvas.zoomFitLabel']));
    expect(percentOnScreen()).toBe('60 %');
    expect(canvasElement().style.width).toBe('744px');

    // With room to spare the whole plan comes back at 100 %, its natural size.
    setCanvasZone({ width: 1240, height: 800 });
    await user.click(zoomButton(ES['canvas.zoomFitLabel']));
    expect(percentOnScreen()).toBe('100 %');
    expect(canvasElement().style.width).toBe('1240px');
    expect(viewportOf(container).scrollLeft).toBe(0);
  });

  it('names the controls in English and writes the percentage the English way', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['lang.en'] }));

    expect(screen.getByRole('group', { name: 'Canvas zoom' })).not.toBeNull();
    expect(zoomButton('Zoom out')).not.toBeNull();
    expect(zoomButton('Zoom in')).not.toBeNull();
    expect(zoomButton('Fit to space')).not.toBeNull();
    expect(percentOnScreen('Canvas zoom')).toBe('72%');
  });
});

/* ------------------------------------------------------------------------------------
 * D99: one conversion, right under scale and scroll
 * ---------------------------------------------------------------------------------- */

describe('the pointer under a scale that is not 1 (D99)', () => {
  it('moves a device to the pointer at 125 % with the plan scrolled', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');

    const viewport = viewportOf(container);
    viewport.scrollLeft = 120;
    viewport.scrollTop = 80;

    const router = deviceGroup(container, 'Router');
    // The first slot of the grid: 48, 168, an 88-unit box.
    const grab = clientAt({ x: 48 + 44, y: 168 + 44 });
    const target = clientAt({ x: 400, y: 300 });
    pointer('pointerDown', router, grab);
    pointer('pointerMove', router, target);
    pointer('pointerUp', router, target);

    // The box follows the pointer: the centre lands on (400, 300).
    const moved = positionOf(router);
    expect(moved.x).toBeCloseTo(400 - 44, 2);
    expect(moved.y).toBeCloseTo(300 - 44, 2);
  });

  it('drops a palette device at the pointer at 60 % with the plan scrolled', () => {
    setCanvasZone({ width: 700, height: 430 });
    const { container } = renderApp();
    expect(percentOnScreen()).toBe('60 %');

    const viewport = viewportOf(container);
    viewport.scrollLeft = 120;
    viewport.scrollTop = 80;

    dropOnCanvas(clientAt({ x: 620, y: 400 }), 'laptop');

    const dropped = positionOf(deviceGroup(container, 'Portátil-1'));
    expect(dropped.x).toBeCloseTo(620 - 44, 2);
    expect(dropped.y).toBeCloseTo(400 - 44, 2);
  });

  it('ends a cable drag on the socket under the pointer at 125 % with the plan scrolled', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);
    await user.click(zoomButton(ES['canvas.zoomIn']));

    const viewport = viewportOf(container);
    viewport.scrollLeft = 120;
    viewport.scrollTop = 80;

    const router = deviceGroup(container, 'Router');
    const routerAt = positionOf(router);
    const laptopAt = positionOf(deviceGroup(container, 'Portátil-1'));
    // LAN 3 sits at 60 % of the bottom edge of the router (S32).
    const lan3 = { x: routerAt.x + 88 * 0.6, y: routerAt.y + 88 };
    const ethernet = { x: laptopAt.x, y: laptopAt.y + 44 };

    pointer('pointerDown', router, clientAt(lan3));
    pointer('pointerMove', router, clientAt(ethernet));
    pointer('pointerUp', router, clientAt(ethernet));

    const cables = Array.from(container.querySelectorAll('line.cable'));
    expect(cables).toHaveLength(1);
    const cable = cables[0];
    expect(Number(cable.getAttribute('x1'))).toBeCloseTo(lan3.x, 2);
    expect(Number(cable.getAttribute('y1'))).toBeCloseTo(lan3.y, 2);
    expect(Number(cable.getAttribute('x2'))).toBeCloseTo(ethernet.x, 2);
    expect(Number(cable.getAttribute('y2'))).toBeCloseTo(ethernet.y, 2);
  });
});

/* ------------------------------------------------------------------------------------
 * D98: panning the empty background, and the click that still deselects
 * ---------------------------------------------------------------------------------- */

describe('panning by dragging the background (D98)', () => {
  it('scrolls the plan when the drag passes four pixels and keeps the selection', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);

    const internet = deviceGroup(container, 'Internet');
    fireEvent.click(internet);
    expect(internet.querySelector('.device__selection')).not.toBeNull();

    const background = container.querySelector('.canvas__background');
    if (background === null) throw new Error('the canvas draws no background');
    const start = { x: 400, y: 320 };
    pointer('pointerDown', background, start);
    pointer('pointerMove', background, { x: 340, y: 280 });
    expect(viewport.className).toContain('canvas-zone__viewport--panning');
    pointer('pointerUp', background, { x: 340, y: 280 });

    // The plan followed the pointer: 60 px to the right and 40 px down.
    expect(viewport.scrollLeft).toBe(60);
    expect(viewport.scrollTop).toBe(40);
    expect(viewport.className).not.toContain('canvas-zone__viewport--panning');

    // A browser sends a click after the release; the drag is not a deselect.
    fireEvent.click(background);
    expect(internet.querySelector('.device__selection')).not.toBeNull();
  });

  it('still deselects when the press does not move past the threshold', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);

    const internet = deviceGroup(container, 'Internet');
    fireEvent.click(internet);
    expect(internet.querySelector('.device__selection')).not.toBeNull();

    const background = container.querySelector('.canvas__background');
    if (background === null) throw new Error('the canvas draws no background');
    const start = { x: 400, y: 320 };
    pointer('pointerDown', background, start);
    pointer('pointerMove', background, { x: start.x + 2, y: start.y + 1 });
    pointer('pointerUp', background, { x: start.x + 2, y: start.y + 1 });
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);

    fireEvent.click(background);
    expect(internet.querySelector('.device__selection')).toBeNull();
  });

  it('offers the grab cursor only when the plan does not fit', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    const viewport = viewportOf(container);

    // At 100 % the whole plan is in the zone: there is nothing to drag.
    expect(percentOnScreen()).toBe('100 %');
    expect(viewport.className).not.toContain('canvas-zone__viewport--pannable');

    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');
    expect(viewport.className).toContain('canvas-zone__viewport--pannable');
  });

  it('does not pan when the press lands on a device', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    await user.click(zoomButton(ES['canvas.zoomIn']));
    const viewport = viewportOf(container);

    const router = deviceGroup(container, 'Router');
    const grab = clientAt({ x: 48 + 44, y: 168 + 44 });
    pointer('pointerDown', router, grab);
    pointer('pointerMove', router, { x: grab.x - 120, y: grab.y - 90 });

    // The device moved and the plan did not scroll.
    expect(viewport.scrollLeft).toBe(0);
    expect(viewport.scrollTop).toBe(0);
    expect(positionOf(router).x).not.toBeCloseTo(48, 2);
    pointer('pointerUp', router, { x: grab.x - 120, y: grab.y - 90 });
  });
});

/* ------------------------------------------------------------------------------------
 * D97 and D98 in the sheet: the frame of the plan scrolls and the controls float on it
 * ---------------------------------------------------------------------------------- */

describe('the frame of the plan in the stylesheet (D97, D98)', () => {
  it('scrolls the frame of the plan and keeps the zoom group in its corner', () => {
    expect(propertyOf('.canvas-zone__viewport', 'overflow')).toBe('auto');
    expect(propertyOf('.canvas-zone__viewport', 'min-width')).toBe('0');
    expect(propertyOf('.canvas-zone__viewport', 'min-height')).toBe('0');
    // The zone is the positioning context of the group, so the controls never scroll away.
    expect(propertyOf('.canvas-zone', 'position')).toBe('relative');
    expect(propertyOf('.canvas-zoom', 'position')).toBe('absolute');
    // D98: grab only when there is something to pan, and the closed hand while dragging.
    expect(propertyOf('.canvas-zone__viewport--pannable', 'cursor')).toBe('grab');
    expect(propertyOf('.canvas-zone__viewport--panning', 'cursor')).toBe('grabbing');
    // D96: the size of the drawing comes from the scale, never from the sheet.
    expect(propertyOf('.canvas', 'width')).toBeUndefined();
    // A plan narrower or shorter than its frame sits in the middle, as before the zoom; auto
    // margins in a flex frame collapse to zero once it overflows, so no part becomes unreachable.
    expect(propertyOf('.canvas-zone__viewport', 'display')).toBe('flex');
    expect(propertyOf('.canvas', 'margin')).toBe('auto');
    expect(propertyOf('.canvas', 'flex')).toBe('none');
    expect(propertyOf('.canvas', 'height')).toBeUndefined();
    // S90: the buttons of the group keep the 40 px click target.
    expect(pxIn(propertyOf('.canvas-zoom__button', 'min-height') ?? '')).toEqual([40]);
    expect(pxIn(propertyOf('.canvas-zoom__button', 'min-width') ?? '')).toEqual([40]);
  });
});

/* ------------------------------------------------------------------------------------
 * D100: when the scale goes back to «Ajustar»
 * ---------------------------------------------------------------------------------- */

describe('when the scale goes back to «Ajustar» (D100)', () => {
  it('re-fits on a window resize only while in «Ajustar»', async () => {
    const { user } = renderApp();
    expect(percentOnScreen()).toBe('72 %');

    setCanvasZone({ width: 1240, height: 800 });
    fireEvent(window, new Event('resize'));
    expect(percentOnScreen()).toBe('100 %');

    // A scale the student chose is kept, whatever the window does.
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('125 %');
    setCanvasZone({ width: 700, height: 430 });
    fireEvent(window, new Event('resize'));
    expect(percentOnScreen()).toBe('125 %');
  });

  it('re-fits when a level is loaded, and not on undo or redo', async () => {
    const { user } = renderApp();
    await addDevice(user, ES['kind.router']);
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('75 %');

    await user.click(screen.getByRole('button', { name: ES['action.undo'] }));
    expect(percentOnScreen()).toBe('75 %');
    await user.click(screen.getByRole('button', { name: ES['action.redo'] }));
    expect(percentOnScreen()).toBe('75 %');

    // Entering a level loads a new lab: the canvas goes back to «Ajustar».
    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );
    expect(percentOnScreen()).toBe('72 %');
  });

  it('re-fits when the example or an emptied lab is loaded', async () => {
    setCanvasZone({ width: 900, height: 600 });
    const { user } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('75 %');

    // «Cargar ejemplo» replaces the lab, so the scale starts again from «Ajustar».
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
    await user.click(screen.getByRole('menuitem', { name: ES['header.loadExample'] }));
    expect(percentOnScreen()).toBe('72 %');

    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('75 %');
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
    await user.click(screen.getByRole('menuitem', { name: ES['header.clearLab'] }));
    expect(percentOnScreen()).toBe('72 %');
  });
});
