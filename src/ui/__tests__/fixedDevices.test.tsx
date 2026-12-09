// @vitest-environment jsdom
/**
 * D84: the fixed devices of a project level (S104).
 *
 * A device the level placed does not start a drag and cannot be removed, but it is still
 * selected and configured — «no pueden moverse de su sitio, solo pueden configurarse» — and its
 * panel says so out loud. A device the student adds keeps moving and keeps its delete button.
 * The padlock of the canvas is the visible mark of the fixed ones and it carries the accessible
 * name «Fijo».
 *
 * The canvas and the panel are mounted together with the two props the app derives, because the
 * lock is a property of the level and not of the lab: with a `lockedIds` list the harness plays a
 * project level, and outside one the list is empty (D84). The derivation itself is checked in
 * `src/domain/__tests__/levels.test.ts`, and the last case here proves the app locks nothing in a
 * classic challenge.
 */
import { useMemo, useReducer, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { computeStatus } from '../../domain/diagnostics';
import { addDevice, createLab, type Lab } from '../../domain/lab';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { deviceNames } from '../../i18n';
import { ES } from '../../i18n/es';
import { DevicePanel } from '../components/DevicePanel';
import { LabCanvas } from '../components/LabCanvas';
import { labReducer, labStateWith } from '../labReducer';
import { makeQuizGate } from '../quiz';
import { startWithWelcomeSeen } from './storageSetup';

interface Point {
  x: number;
  y: number;
}

/* ------------------------------------------------------------------------------------
 * jsdom gaps: no pointer capture, no SVG screen matrix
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
  // The identity matrix: the point the component read from the event is the canvas point.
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
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/* ------------------------------------------------------------------------------------
 * The lab on screen: a router the level placed and a laptop the student added
 * ---------------------------------------------------------------------------------- */

const NAMES = deviceNames('es');

/** A router at the left and a laptop the student could have added, both with their names. */
function labWithARouterAndALaptop(): Lab {
  const withRouter = addDevice(createLab(), 'router', { x: 160, y: 200 }, NAMES);
  if (!withRouter.ok) throw new Error(withRouter.error);
  const withLaptop = addDevice(withRouter.value, 'laptop', { x: 480, y: 200 }, NAMES);
  if (!withLaptop.ok) throw new Error(withLaptop.error);
  return withLaptop.value;
}

function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

/** The canvas and the panel of the app, fed the props App derives from the active level. */
function Harness({ lab, lockedIds }: { lab: Lab; lockedIds: readonly string[] }) {
  const [state, dispatch] = useReducer(labReducer, labStateWith(lab));
  const [quiz] = useState(makeQuizGate);
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  return (
    <>
      <LabCanvas
        state={state}
        statuses={statuses}
        dispatch={dispatch}
        travel={null}
        busy={false}
        onTravelEnd={() => {}}
        onDeviceDragChange={() => {}}
        lockedIds={lockedIds}
      />
      <div className="app__panel">
        <DevicePanel
          state={state}
          statuses={statuses}
          dispatch={dispatch}
          busy={false}
          onSend={() => null}
          quiz={quiz}
          inLevel
          onQuizChange={() => {}}
          lockedIds={lockedIds}
        />
      </div>
    </>
  );
}

function renderLab(lab: Lab, lockedIds: readonly string[]): HTMLElement {
  const view = render(
    <LanguageProvider>
      <Harness lab={lab} lockedIds={lockedIds} />
    </LanguageProvider>,
  );
  return view.container;
}

/* ------------------------------------------------------------------------------------
 * The canvas: reading a device group and dragging its box
 * ---------------------------------------------------------------------------------- */

function deviceGroup(container: HTMLElement, deviceId: string): Element {
  const found = container.querySelector(`[data-device-id="${deviceId}"]`);
  if (found === null) throw new Error(`the canvas draws no device group for ${deviceId}`);
  return found;
}

/** Where the canvas drew the box, read from the transform of its group. */
function canvasOrigin(group: Element): Point {
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(group.getAttribute('transform') ?? '');
  if (match === null) throw new Error('the device group carries no translation');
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

/** Drags the box of a device by `by`, from a point inside it and away from its sockets. */
function dragDevice(group: Element, by: Point): void {
  const origin = canvasOrigin(group);
  const from = { x: origin.x + 44, y: origin.y + 44 };
  const to = { x: from.x + by.x, y: from.y + by.y };
  pointer('pointerDown', group, from);
  pointer('pointerMove', group, to);
  pointer('pointerUp', group, to);
}

/* ------------------------------------------------------------------------------------
 * The fixed devices
 * ---------------------------------------------------------------------------------- */

describe('a device the level fixed (D84)', () => {
  it('does not move on a drag, while the one the student added does', () => {
    const lab = labWithARouterAndALaptop();
    const routerId = idOf(lab, 'Router');
    const laptopId = idOf(lab, 'Portátil-1');
    const container = renderLab(lab, [routerId]);

    const routerGroup = deviceGroup(container, routerId);
    const laptopGroup = deviceGroup(container, laptopId);
    const routerStart = canvasOrigin(routerGroup);
    const laptopStart = canvasOrigin(laptopGroup);

    dragDevice(routerGroup, { x: 200, y: 120 });
    expect(canvasOrigin(routerGroup)).toEqual(routerStart);

    // The same gesture on the device the student added moves it, so the shift of the pointer
    // is what the fixed device ignored and not the drag itself.
    dragDevice(laptopGroup, { x: 200, y: 120 });
    expect(canvasOrigin(deviceGroup(container, laptopId))).toEqual({
      x: laptopStart.x + 200,
      y: laptopStart.y + 120,
    });
  });

  it('wears the padlock «Fijo», and no other device does', () => {
    const lab = labWithARouterAndALaptop();
    const routerId = idOf(lab, 'Router');
    const container = renderLab(lab, [routerId]);

    const padlocks = screen.getAllByRole('img', { name: ES['canvas.fixed'] });
    expect(padlocks).toHaveLength(1);
    expect(deviceGroup(container, routerId).contains(padlocks[0])).toBe(true);
    expect(deviceGroup(container, idOf(lab, 'Portátil-1')).contains(padlocks[0])).toBe(false);
  });

  it('is still selected and configured, and its panel explains that it is fixed', async () => {
    const user = userEvent.setup();
    const lab = labWithARouterAndALaptop();
    const routerId = idOf(lab, 'Router');
    const container = renderLab(lab, [routerId]);

    fireEvent.click(deviceGroup(container, routerId));

    const panel = screen.getByRole('complementary', { name: ES['panel.label'] });
    expect(panel.textContent).toContain(ES['panel.fixedNote']);
    // The sockets of a fixed device still start cables: the padlock only freezes the box.
    expect(screen.getByRole('button', { name: 'Router, LAN 1' })).not.toBeNull();

    // Configuring it is allowed: the name is edited and the canvas follows.
    const nameField = screen.getByLabelText(ES['field.name']) as HTMLInputElement;
    await user.clear(nameField);
    await user.type(nameField, 'Router-Fijo{Enter}');
    const caption = deviceGroup(container, routerId).querySelector('.device__caption')?.textContent;
    expect(caption?.startsWith('Router-Fijo')).toBe(true);
  });

  it('cannot be deleted, while the device the student added can', async () => {
    const user = userEvent.setup();
    const lab = labWithARouterAndALaptop();
    const routerId = idOf(lab, 'Router');
    const laptopId = idOf(lab, 'Portátil-1');
    const container = renderLab(lab, [routerId]);

    fireEvent.click(deviceGroup(container, routerId));
    expect(screen.queryByRole('button', { name: ES['action.deleteDevice'] })).toBeNull();

    fireEvent.click(deviceGroup(container, laptopId));
    const remove = screen.getByRole('button', { name: ES['action.deleteDevice'] });
    await user.click(remove);

    expect(container.querySelector(`[data-device-id="${laptopId}"]`)).toBeNull();
    expect(container.querySelector(`[data-device-id="${routerId}"]`)).not.toBeNull();
  });
});

describe('outside a project level (D84)', () => {
  it('locks nothing in a classic challenge: no padlock, and the devices still move', async () => {
    const user = userEvent.setup();
    const container = render(<App />).container;

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );

    expect(screen.queryAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(0);

    const group = Array.from(container.querySelectorAll('[data-device-id]')).find(
      (candidate) => candidate.querySelector('.device__caption')?.textContent?.startsWith('Portátil-1'),
    );
    if (group === undefined) throw new Error('the level draws no laptop');
    const start = canvasOrigin(group);
    dragDevice(group, { x: 120, y: 80 });
    expect(canvasOrigin(group)).toEqual({ x: start.x + 120, y: start.y + 80 });
  });
});
