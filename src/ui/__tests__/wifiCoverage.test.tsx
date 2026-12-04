// @vitest-environment jsdom
/**
 * The coverage of the WiFi on screen (S92, S95, S97, D65, D67, D69).
 *
 * The canvas draws the two circles of every emitter — the router while it broadcasts and every
 * repeater that joined it — behind the devices, with a legible label on each one; and the panel
 * of a client and of a repeater says on which band and through whom the device reaches the
 * network. Nothing of this is stored: both the circles and the band are read from the positions
 * of the lab, so the tests build the situations with the domain and open them as the stored lab
 * the app reads on start.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { addDevice, connectWifi, createLab, moveDevice, type Lab, type Point } from '../../domain/lab';
import type { Result } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { ANALOGIES } from '../analogies';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User; container: HTMLElement } {
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, container: view.container };
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/** Opens the app with that lab as the stored document it reads on start (S31). */
function startWith(lab: Lab): void {
  saveLab(lab);
}

/** A router on the canvas, at the point the test names. */
function withRouter(position: Point = { x: 100, y: 100 }): Lab {
  return unwrap(addDevice(createLab(), 'router', position, deviceNames('es')));
}

/** The id of the nth device of the lab whose kind is that one. */
function idOf(lab: Lab, kind: string): string {
  const device = lab.devices.find((candidate) => candidate.kind === kind);
  if (device === undefined) throw new Error(`the lab holds no ${kind}`);
  return device.id;
}

/** A laptop joined to the WiFi of the lab, wherever the test placed it. */
function withJoinedLaptop(lab: Lab, position: Point): Lab {
  const withLaptop = unwrap(addDevice(lab, 'laptop', position, deviceNames('es')));
  return unwrap(connectWifi(withLaptop, idOf(withLaptop, 'laptop'), true));
}

/** The circles the canvas draws, in document order. */
function circles(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('.wifi-coverage__circle'));
}

/** The label of a circle, by the band its class names (D69). */
function labelOf(container: HTMLElement, band: '2.4' | '5'): Element {
  const label = container.querySelector(`.wifi-coverage__label[data-band="${band}"]`);
  if (label === null) throw new Error(`the canvas draws no ${band} GHz label`);
  return label;
}

/**
 * A label of the canvas, read as the browser will paint it (D69): its text grows towards the
 * side its anchor names, so the whole text — not only the point it starts at — stays inside the
 * 1240×800 viewBox and its baseline keeps the ascent of the 18-unit text on the canvas.
 */
const LABEL_ROOM = 72;

function expectInsideTheCanvas(label: Element, note: string): void {
  const anchor = label.getAttribute('text-anchor');
  expect(['start', 'middle', 'end'], note).toContain(anchor);
  const x = Number(label.getAttribute('x'));
  const y = Number(label.getAttribute('y'));
  const left = anchor === 'end' ? x - LABEL_ROOM : anchor === 'middle' ? x - LABEL_ROOM / 2 : x;
  const right = anchor === 'start' ? x + LABEL_ROOM : anchor === 'middle' ? x + LABEL_ROOM / 2 : x;
  expect(left, note).toBeGreaterThanOrEqual(0);
  expect(right, note).toBeLessThanOrEqual(1240);
  expect(y, note).toBeGreaterThanOrEqual(16);
  expect(y, note).toBeLessThanOrEqual(784);
}

/** The panel of the selected device. */
function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: ES['panel.label'] });
}

/** Clicks a caption of the canvas, which is how a student selects a device (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/* ------------------------------------------------------------------------------------
 * The circles of the canvas (D69, S92)
 * ---------------------------------------------------------------------------------- */

describe('the circles of the canvas (D69)', () => {
  it('draws the two circles of the router, centred on its box, with their labels', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));

    const all = circles(container);
    expect(all).toHaveLength(2);

    // The router of the grid sits at 48,168, so the centre of its box is 92,212 (D63).
    const centre = { x: 48 + 44, y: 168 + 44 };
    for (const circle of all) {
      expect(Number(circle.getAttribute('cx'))).toBe(centre.x);
      expect(Number(circle.getAttribute('cy'))).toBe(centre.y);
    }
    // 2,4 GHz reaches 450 and 5 GHz 270, so the second one is drawn inside the first (D63).
    const radii = all.map((circle) => Number(circle.getAttribute('r'))).sort((a, b) => a - b);
    expect(radii).toEqual([270, 450]);
    expect(labelOf(container, '2.4').textContent).toBe('2,4 GHz');
    expect(labelOf(container, '5').textContent).toBe('5 GHz');
  });

  it('writes the labels of the circles in English too', () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    startWith(withRouter());
    const { container } = render(<App />);

    expect(labelOf(container, '2.4').textContent).toBe(EN['band.24']);
    expect(labelOf(container, '5').textContent).toBe(EN['band.5']);
  });

  it('draws no circle at all while the router does not broadcast the WiFi', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    expect(circles(container)).toHaveLength(2);

    await user.click(screen.getByLabelText(ES['field.wifi']));

    expect(circles(container)).toHaveLength(0);
  });

  it('adds the two circles of a repeater that joined, and none of one that did not', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
    await user.click(screen.getByRole('button', { name: ES['kind.repeater'] }));

    // The repeater of the grid stands inside the circles of the router, so it joined (S97).
    expect(circles(container)).toHaveLength(4);
    const emitters = Array.from(container.querySelectorAll('.wifi-coverage__emitter'));
    expect(emitters).toHaveLength(2);
    for (const emitter of emitters) {
      expect(emitter.querySelectorAll('.wifi-coverage__circle')).toHaveLength(2);
    }
    cleanup();

    // 800 units away the router does not reach it, so it repeats nothing (D67).
    const far = unwrap(addDevice(withRouter(), 'repeater', { x: 900, y: 100 }, deviceNames('es')));
    startWith(far);
    const view = render(<App />);

    expect(circles(view.container)).toHaveLength(2);
    expect(view.container.querySelectorAll('.wifi-coverage__emitter')).toHaveLength(1);
  });

  it('keeps the circles behind the devices, hidden from the reader and out of the pointer', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));

    const layer = container.querySelector('.wifi-coverage');
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    expect(layer?.getAttribute('pointer-events')).toBe('none');

    // Behind: the layer comes before the first device of the canvas in document order.
    const svg = container.querySelector('svg.canvas');
    const children = Array.from(svg?.children ?? []);
    const layerIndex = children.indexOf(layer as Element);
    const deviceIndex = children.findIndex((child) => child.hasAttribute('data-device-id'));
    expect(layerIndex).toBeGreaterThanOrEqual(0);
    expect(layerIndex).toBeLessThan(deviceIndex);

    for (const circle of circles(container)) {
      expect(circle.getAttribute('aria-hidden')).toBe('true');
      expect(circle.getAttribute('pointer-events')).toBe('none');
    }
  });

  it('writes the labels at 16 units or more, inside the canvas, wherever the emitter stands', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['kind.router'] }));

    for (const band of ['2.4', '5'] as const) {
      const label = labelOf(container, band);
      expect(Number(label.getAttribute('font-size')), band).toBeGreaterThanOrEqual(16);
      expectInsideTheCanvas(label, band);
    }
    cleanup();

    // The middle and the two opposite corners: most of the big circle is off the canvas there,
    // and the label still has to be written on the piece of its stroke that does fit.
    for (const position of [{ x: 576, y: 356 }, { x: 52, y: 52 }, { x: 1144, y: 704 }]) {
      startWith(withRouter(position));
      const view = render(<App />);
      for (const band of ['2.4', '5'] as const) {
        expectInsideTheCanvas(labelOf(view.container, band), `${band} at ${position.x},${position.y}`);
      }
      cleanup();
    }
  });

  /**
   * D69 with the radii of S98: a repeater joined to the router draws its own two circles, and
   * each one carries its label. The two emitters of this lab stand at opposite corners, so both
   * circles leave the canvas on one side and the labels have to be written on what stays inside.
   */
  it('writes the four labels of a joined repeater inside the canvas too (S97, S98)', () => {
    const withRouterLab = withRouter({ x: 52, y: 52 });
    const withRepeater = unwrap(
      addDevice(withRouterLab, 'repeater', { x: 400, y: 300 }, deviceNames('es')),
    );
    startWith(withRepeater);
    const view = render(<App />);

    const labels = Array.from(view.container.querySelectorAll('.wifi-coverage__label'));
    expect(labels).toHaveLength(4);
    for (const label of labels) {
      expect(Number(label.getAttribute('font-size'))).toBeGreaterThanOrEqual(16);
      expectInsideTheCanvas(label, `emitter ${label.closest('.wifi-coverage__emitter')?.getAttribute('data-emitter-id')}`);
    }
  });
});

/* ------------------------------------------------------------------------------------
 * The band of a client (D65, S95)
 * ---------------------------------------------------------------------------------- */

describe('the band of a client (D65)', () => {
  it('says it is connected on 5 GHz to the router when the router is close', () => {
    startWith(withJoinedLaptop(withRouter({ x: 100, y: 100 }), { x: 340, y: 100 }));
    render(<App />);

    selectDevice('Portátil-1');

    expect(within(panel()).getByText('Conectado por 5 GHz al Router')).toBeTruthy();
  });

  it('says 2,4 GHz between the two circles, and why with its «?» (D73)', async () => {
    const { user } = renderApp();
    startWith(withJoinedLaptop(withRouter({ x: 100, y: 100 }), { x: 500, y: 100 }));
    render(<App />);

    selectDevice('Portátil-1');

    expect(within(panel()).getByText('Conectado por 2,4 GHz al Router')).toBeTruthy();

    const question = within(panel()).getByRole('button', { name: '¿Qué es la banda de 2,4 GHz?' });
    expect(question.getAttribute('aria-expanded')).toBe('false');
    await user.click(question);

    const opened = within(panel());
    expect(opened.getByText(ANALOGIES.es.band24.explanation)).toBeTruthy();
    expect(opened.getByText(ES['analogy.pros'])).toBeTruthy();
    expect(opened.getByText(ES['analogy.cons'])).toBeTruthy();
  });

  it('names the repeater when the repeater is the one serving it', () => {
    const withRouterLab = withRouter({ x: 100, y: 100 });
    const joined = unwrap(
      addDevice(withRouterLab, 'repeater', { x: 350, y: 100 }, deviceNames('es')),
    );
    const withClient = unwrap(addDevice(joined, 'laptop', { x: 550, y: 100 }, deviceNames('es')));
    const lab = unwrap(connectWifi(withClient, idOf(withClient, 'laptop'), true));
    startWith(lab);

    render(<App />);
    selectDevice('Portátil-1');

    expect(within(panel()).getByText('Conectado por 5 GHz al Repetidor-1')).toBeTruthy();
  });

  it('shows only the diagnosis of a client that is associated but out of coverage (D64)', () => {
    const near = withJoinedLaptop(withRouter({ x: 100, y: 100 }), { x: 400, y: 100 });
    // Dragging the laptop out keeps the association and takes the way out away (D64).
    const far = moveDevice(near, idOf(near, 'laptop'), { x: 1000, y: 700 });
    startWith(far);

    render(<App />);
    selectDevice('Portátil-1');

    expect(within(panel()).queryByText(/Conectado por/)).toBeNull();
    expect(within(panel()).getByText(ES['out-of-coverage'])).toBeTruthy();
  });
});

/* ------------------------------------------------------------------------------------
 * The panel of a repeater (D67, S97)
 * ---------------------------------------------------------------------------------- */

describe('the panel of a repeater (D67)', () => {
  it('says it is joined to the router on 5 GHz', () => {
    startWith(
      unwrap(addDevice(withRouter({ x: 100, y: 100 }), 'repeater', { x: 350, y: 100 }, deviceNames('es'))),
    );
    render(<App />);

    selectDevice('Repetidor-1');

    expect(within(panel()).getByText('Unido al Router por 5 GHz')).toBeTruthy();
  });

  it('says it is joined on 2,4 GHz when only the big circle reaches it', () => {
    startWith(
      unwrap(addDevice(withRouter({ x: 100, y: 100 }), 'repeater', { x: 500, y: 100 }, deviceNames('es'))),
    );
    render(<App />);

    selectDevice('Repetidor-1');

    expect(within(panel()).getByText('Unido al Router por 2,4 GHz')).toBeTruthy();
  });

  it('says it is outside the router coverage when the router does not reach it', () => {
    startWith(
      unwrap(addDevice(withRouter({ x: 100, y: 100 }), 'repeater', { x: 1000, y: 700 }, deviceNames('es'))),
    );
    render(<App />);

    selectDevice('Repetidor-1');

    expect(within(panel()).getByText('Fuera de la cobertura del router')).toBeTruthy();
  });
});
