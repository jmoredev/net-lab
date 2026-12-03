// @vitest-environment jsdom
/**
 * D59 (S89, S90): a legible canvas with sockets that are easy to hit.
 *
 * The viewBox and the position of every device and every port stay exactly as they were, because
 * stored labs and case files depend on them; what grows is what is drawn, measured in viewBox
 * units (a canvas of about 800 px shows them at a scale of about 0,65):
 *   - the name and the IP under the box, at 22 units or more;
 *   - the label of a port, at 16 units or more;
 *   - the visible dot of a port, radius 11 or more;
 *   - the invisible hit zone of a port, radius 20 or more.
 * Hovering or focusing a port rings it in the accent colour and says `LAN 3 · libre` or
 * `Ocupado por {equipo}`, and a cable can still be dragged from port to port.
 *
 * jsdom has no layout, so nothing here measures a rendered pixel: the sizes are the numbers the
 * SVG carries, and the hit zone is checked by dragging from a point 18 units away from a dot —
 * inside the ring, outside the dot — and by dragging the box from a point 21 units away.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { addDevice as addToLab, createLab } from '../../domain/lab';
import { ES } from '../../i18n/es';
import { saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

interface Point {
  x: number;
  y: number;
}

/* ------------------------------------------------------------------------------------
 * jsdom gaps: no pointer capture, no SVG screen matrix, no hit testing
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

beforeAll(() => {
  install(Element.prototype, 'setPointerCapture', () => {});
  install(Element.prototype, 'releasePointerCapture', () => {});
  install(Element.prototype, 'hasPointerCapture', () => false);
  install(SVGSVGElement.prototype, 'createSVGPoint', () => ({
    x: 0,
    y: 0,
    matrixTransform(this: Point): Point {
      return { x: this.x, y: this.y };
    },
  }));
  install(SVGSVGElement.prototype, 'getScreenCTM', () => ({ inverse: () => ({}) }));
});

afterAll(() => {
  for (const restore of undo.reverse()) restore();
  undo.length = 0;
});

beforeEach(() => {
  startWithWelcomeSeen();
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

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** Canvas coordinates of an SVG element, read from what the canvas actually rendered. */
function canvasPointOf(element: Element): Point {
  const translate = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/;
  let x = Number(element.getAttribute('cx') ?? 0);
  let y = Number(element.getAttribute('cy') ?? 0);
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const match = translate.exec(node.getAttribute('transform') ?? '');
    if (match === null) continue;
    x += Number(match[1]);
    y += Number(match[2]);
  }
  return { x, y };
}

/** The group of one device on the canvas: its box, its caption, its tag and its ports. */
function deviceGroup(container: HTMLElement, name: string): Element {
  const groups = Array.from(container.querySelectorAll('[data-device-id]'));
  const found = groups.find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

interface PortView {
  /** The `<g>` of the port: the dot, the ring, the invisible hit circle and the label. */
  group: Element;
  dot: Element;
  hit: HTMLElement;
  label: Element;
  at: Point;
}

/** The pieces of one port, picked by what each one draws (D59). */
function portView(name: string): PortView {
  const hit = screen.getByRole('button', { name });
  const group = hit.parentElement;
  if (group === null) throw new Error(`the port ${name} has no group`);
  const dot = group.querySelector('.port');
  const label = group.querySelector('.port__label');
  if (dot === null || label === null) throw new Error(`the port ${name} is not fully drawn`);
  return { group, dot, hit, label, at: canvasPointOf(hit) };
}

/** A pointer step at explicit screen coordinates; the fake matrix keeps them as they are. */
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

/** Moves the pointer over a device, which is how a port announces itself (D59). */
function hover(target: Element, at: Point): void {
  fireEvent.pointerMove(target, {
    clientX: at.x,
    clientY: at.y,
    pointerId: 1,
    pointerType: 'mouse',
    buttons: 0,
    isPrimary: true,
  });
}

/** The pointer arrives on a device: React hears `pointerover` as the `pointerenter` of S29. */
function enter(target: Element, at: Point): void {
  fireEvent.pointerOver(target, {
    clientX: at.x,
    clientY: at.y,
    pointerId: 1,
    pointerType: 'mouse',
    relatedTarget: null,
    isPrimary: true,
  });
}

/** The pointer leaves the device: React hears it as `pointerout` without a related target. */
function leave(target: Element): void {
  fireEvent.pointerOut(target, { pointerId: 1, pointerType: 'mouse', relatedTarget: null });
}

/** Clicks a caption on the canvas, which is how a student selects a device (S29). */
async function selectDevice(user: User, container: HTMLElement, name: string): Promise<void> {
  const captions = Array.from(container.querySelectorAll('.device__caption'));
  const caption = captions.find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  await user.click(caption);
}

/** Opens «Detalles técnicos», where the ports and the cables live (D47.6). */
async function openTechnicalDetails(user: User): Promise<void> {
  const summary = screen.getByText('Detalles técnicos');
  const details = summary.closest('details');
  if (details?.hasAttribute('open') !== true) await user.click(summary);
}

/** A stored lab renders its devices where it saved them (D59: the geometry does not move). */
function storedLabWithDesktop(): void {
  const result = addToLab(createLab(), 'desktop', { x: 620, y: 352 });
  if (!result.ok) throw new Error(result.error);
  saveLab(result.value);
}

/* ------------------------------------------------------------------------------------
 * The sizes of D59
 * ---------------------------------------------------------------------------------- */

describe('the sizes of the canvas (D59)', () => {
  it('keeps the viewBox and every position while the drawing grows', async () => {
    const { user, container } = renderApp();
    const svg = container.querySelector('svg.canvas');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 1240 800');

    await addDevice(user, ES['kind.router']);
    // The first free slot of the grid, unchanged: 48, 168.
    expect(deviceGroup(container, 'Router').getAttribute('transform')).toBe('translate(48 168)');
    // LAN 3 sits at 60 % of the 88-unit box, on its bottom edge (S32).
    const lan3 = portView('Router, LAN 3').at;
    expect(lan3.x).toBeCloseTo(48 + 88 * 0.6);
    expect(lan3.y).toBeCloseTo(168 + 88);
  });

  it('renders a stored lab at the coordinates it was saved with', () => {
    storedLabWithDesktop();
    const view = render(<App />);
    expect(deviceGroup(view.container, 'PC-1').getAttribute('transform')).toBe('translate(620 352)');
  });

  it('writes the name and the IP under the box at 22 units or more', async () => {
    const { user, container } = renderApp();

    await addDevice(user, ES['kind.router']);

    const caption = deviceGroup(container, 'Router').querySelector('.device__caption');
    expect(caption?.textContent).toBe('Router · 192.168.1.1');
    expect(Number(caption?.getAttribute('font-size'))).toBeGreaterThanOrEqual(22);
  });

  it('keeps the name and the IP under the sockets of the router and the tag above the next row', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);

    const group = deviceGroup(container, 'Router');
    const caption = group.querySelector('.device__caption');
    const tag = group.querySelector('.device__tag');
    const dotRadius = Number(portView('Router, LAN 1').dot.getAttribute('r'));
    const DEVICE_SIZE = 88;
    const GRID_STEP = 144; // DEVICE_SIZE + 56, the rows of the grid.

    // The top of the caption, estimated from its size, clears the dots that hang below the box.
    const captionTop =
      Number(caption?.getAttribute('y')) - Number(caption?.getAttribute('font-size')) * 0.8;
    expect(captionTop).toBeGreaterThan(DEVICE_SIZE + dotRadius);

    // The tag, one line below it, does not overlap the caption.
    const captionBottom =
      Number(caption?.getAttribute('y')) + Number(caption?.getAttribute('font-size')) * 0.22;
    const tagTop = Number(tag?.getAttribute('y')) - Number(tag?.getAttribute('font-size')) * 0.7;
    expect(tagTop).toBeGreaterThan(captionBottom);

    // And it still ends above the box of the row underneath.
    const tagBottom = Number(tag?.getAttribute('y')) + Number(tag?.getAttribute('font-size')) * 0.22;
    expect(tagBottom).toBeLessThan(GRID_STEP);
  });

  it('writes the labels of the ports at 16 units or more', async () => {
    const { user } = renderApp();
    await addDevice(user, ES['kind.router']);

    for (const name of ['Router, LAN 1', 'Router, WAN']) {
      const label = portView(name).label;
      expect(Number(label.getAttribute('font-size')), name).toBeGreaterThanOrEqual(16);
    }
  });

  it('draws the dot at radius 8 or more and keeps a hit zone of 20 or more', async () => {
    const { user } = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);

    for (const name of ['Router, LAN 3', 'Router, WAN', 'Portátil-1, Ethernet']) {
      const port = portView(name);
      expect(Number(port.dot.getAttribute('r')), name).toBeGreaterThanOrEqual(8);
      expect(Number(port.hit.getAttribute('r')), name).toBeGreaterThanOrEqual(20);
    }
  });

  it('never lets two neighbouring sockets overlap (D59 as amended in L17)', async () => {
    const { user } = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.switch']);

    for (const device of ['Router', 'Switch-1']) {
      const dots = Array.from(document.querySelectorAll('circle[role="button"]')).filter((node) =>
        node.getAttribute('aria-label')?.startsWith(`${device}, `),
      );
      expect(dots.length, device).toBeGreaterThan(1);
      const centre = (node: Element) => {
        const box = node.closest('g[transform]');
        const shift = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(box?.getAttribute('transform') ?? '');
        const dx = shift ? Number(shift[1]) : 0;
        const dy = shift ? Number(shift[2]) : 0;
        return { x: Number(node.getAttribute('cx')) + dx, y: Number(node.getAttribute('cy')) + dy };
      };
      for (let i = 0; i < dots.length; i += 1) {
        for (let j = i + 1; j < dots.length; j += 1) {
          const a = centre(dots[i]);
          const b = centre(dots[j]);
          const gap = Math.hypot(a.x - b.x, a.y - b.y);
          const radius = (node: Element) =>
            Number(portView(node.getAttribute('aria-label') ?? '').dot.getAttribute('r'));
          const reach = radius(dots[i]) + radius(dots[j]);
          expect(gap, `${dots[i].getAttribute('aria-label')} / ${dots[j].getAttribute('aria-label')}`).toBeGreaterThan(reach);
        }
      }
    }
  });
});

/* ------------------------------------------------------------------------------------
 * The label of a port
 * ---------------------------------------------------------------------------------- */

describe('the label of a port (D59)', () => {
  it('rings a free port and says «LAN 3 · libre» while the pointer is over it', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    const router = deviceGroup(container, 'Router');
    const port = portView('Router, LAN 3');

    hover(router, port.at);

    expect(screen.getByText('LAN 3 · libre')).not.toBeNull();
    expect(port.dot.getAttribute('class')).toContain('port--active');
    expect(port.group.querySelector('.port__ring')).not.toBeNull();

    // Away from every port of the box the ring and the label go.
    hover(router, { x: port.at.x, y: port.at.y - 40 });
    expect(screen.queryByText('LAN 3 · libre')).toBeNull();
    expect(port.dot.getAttribute('class')).not.toContain('port--active');
    expect(port.group.querySelector('.port__ring')).toBeNull();
  });

  it('says who occupies a port that is taken, and forgets it when the pointer leaves', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    const router = deviceGroup(container, 'Router');
    const port = portView('Router, LAN 1');
    hover(router, port.at);
    expect(screen.getByText('Ocupado por Portátil-1')).not.toBeNull();

    leave(router);
    expect(screen.queryByText('Ocupado por Portátil-1')).toBeNull();
  });

  it('shows the same label when the port takes the keyboard focus', async () => {
    const { user } = renderApp();
    await addDevice(user, ES['kind.router']);
    const port = portView('Router, LAN 2');

    port.hit.focus();
    expect(document.activeElement).toBe(port.hit);
    // jsdom moves the focus but does not bubble `focusin`, which is what React listens to.
    fireEvent.focusIn(port.hit);
    expect(screen.getByText('LAN 2 · libre')).not.toBeNull();

    fireEvent.focusOut(port.hit);
    port.hit.blur();
    expect(screen.queryByText('LAN 2 · libre')).toBeNull();
  });

  it('keeps the summary of the device while the pointer is far from its ports (S29)', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    const router = deviceGroup(container, 'Router');
    const lan3 = portView('Router, LAN 3').at;

    enter(router, { x: lan3.x, y: lan3.y - 40 });
    const summary = container.querySelector('svg .tooltip');
    expect(summary?.textContent).toContain('Router');
    expect(summary?.textContent).toContain('192.168.1.1');
    expect(summary?.getAttribute('class')).not.toContain('tooltip--port');

    // Over a socket the device steps aside: one label, the one of the port (D59).
    hover(router, lan3);
    const labels = container.querySelectorAll('svg .tooltip');
    expect(labels).toHaveLength(1);
    expect(labels[0].getAttribute('class')).toContain('tooltip--port');
    expect(labels[0].textContent).toBe('LAN 3 · libre');
  });

  it('says «LAN 3 · free» in English', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['lang.en'] }));
    await addDevice(user, 'Router');

    hover(deviceGroup(container, 'Router'), portView('Router, LAN 3').at);

    expect(screen.getByText('LAN 3 · free')).not.toBeNull();
    expect(screen.queryByText('LAN 3 · libre')).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * The hit zone and the drag that must keep working
 * ---------------------------------------------------------------------------------- */

describe('the hit zone of a port (D59)', () => {
  it('starts the cable from a point 18 units away from the dot', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);
    const router = deviceGroup(container, 'Router');
    const lan3 = portView('Router, LAN 3').at;
    const target = portView('Portátil-1, Ethernet').at;

    // 18 units above LAN 3: inside the invisible ring, well outside the 11-unit dot.
    const start = { x: lan3.x, y: lan3.y - 18 };
    pointer('pointerDown', router, start);
    pointer('pointerMove', router, target);
    pointer('pointerUp', router, target);

    // The cable landed on the port whose ring was grabbed, and on no other.
    await selectDevice(user, container, 'Router');
    await openTechnicalDetails(user);
    expect(screen.getByText('Ocupado por Portátil-1')).not.toBeNull();
    expect(screen.getAllByText('Libre')).toHaveLength(4);
  });

  it('leaves the box to the device when the pointer is 21 units away', async () => {
    const { user, container } = renderApp();
    await addDevice(user, ES['kind.router']);
    const router = deviceGroup(container, 'Router');
    const lan1 = portView('Router, LAN 1').at;

    // 21 units above LAN 1: inside the box, outside every hit zone.
    const start = { x: lan1.x, y: lan1.y - 21 };
    pointer('pointerDown', router, start);
    pointer('pointerMove', router, { x: start.x, y: start.y + 30 });
    pointer('pointerUp', router, { x: start.x, y: start.y + 30 });

    // The device moved and no cable was started.
    expect(router.getAttribute('transform')).not.toBe('translate(48 168)');
    expect(container.querySelectorAll('line.cable')).toHaveLength(0);
  });
});
