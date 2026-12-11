// @vitest-environment jsdom
/**
 * The cable that crosses from one room to another (S128, D122, D123) and the refusal that says
 * which room has no wall socket (D120, D121).
 *
 * A lab of the projects carries its rooms and its wall sockets (D117), and a cable between two
 * different rooms runs through them: port A → socket A → socket B → port B. The leg between the
 * two sockets is the one hidden inside the wall, and it is drawn dashed and translucent. The
 * sockets themselves are little plates on the wall of the plan, above the walls and below the
 * cables. Everything that pointed at the single straight line of before — the hit area, the
 * selection, the delete badge, the preview of a drag, the route of the packet — follows the whole
 * polyline instead.
 *
 * The labs here are built by the test, room by room: the houses of `levels.ts` and the plans of
 * `floorPlans.ts` belong to another task of this change.
 */
import { useMemo, useReducer } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { computeStatus } from '../../domain/diagnostics';
import { addDevice, connectCable, createLab, type Lab } from '../../domain/lab';
import type { LevelId } from '../../domain/levels';
import { findHops } from '../../domain/path';
import { OUTSIDE_ROOMS } from '../../domain/rooms';
import type { Device, Point, PortRef, Result, Room, WallSocket } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { routeSegments, type Travel } from '../animation';
import { makeQuizGate } from '../quiz';
import { DevicePanel } from '../components/DevicePanel';
import { LabCanvas } from '../components/LabCanvas';
import { labReducer, labStateWith, type LabState } from '../labReducer';
import { saveLab } from '../storage';
import { installCanvasLayout, restoreCanvasLayout } from './canvasFrame';
import { createFakes, installPointerFakes } from './domFakes';
import { startWithWelcomeSeen } from './storageSetup';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/* ------------------------------------------------------------------------------------
 * The labs of the test
 * ---------------------------------------------------------------------------------- */

/** Two rooms of a house that share the wall at x = 400, and one socket on that wall each. */
const LIVING: Room = { id: 'living', rect: { x: 40, y: 60, width: 360, height: 320 } };
const STUDY: Room = { id: 'study', rect: { x: 400, y: 60, width: 360, height: 320 } };
const LIVING_SOCKET: WallSocket = { id: 'sa', roomId: 'living', x: 400, y: 200 };
const STUDY_SOCKET: WallSocket = { id: 'sb', roomId: 'study', x: 400, y: 300 };

/** The port anchors and the sockets, as the canvas must draw them, in viewBox units. */
const ROUTER_LAN_1: Point = { x: 117.6, y: 188 };
const LAPTOP_ETH: Point = { x: 500, y: 144 };

function deviceOfKind(lab: Lab, kind: Device['kind']): Device {
  const found = lab.devices.find((device) => device.kind === kind);
  if (found === undefined) throw new Error(`the lab holds no ${kind}`);
  return found;
}

/**
 * A router in the living room and a laptop in the study, cabled through both sockets: the lab of
 * the polyline, the hidden leg and every gesture that follows the route.
 */
function acrossTwoRooms(): { lab: Lab; router: string; laptop: string } {
  const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 100 }, deviceNames('es')));
  const both = unwrap(addDevice(withRouter, 'laptop', { x: 500, y: 100 }, deviceNames('es')));
  const router = deviceOfKind(both, 'router').id;
  const laptop = deviceOfKind(both, 'laptop').id;
  const withPlan: Lab = { ...both, rooms: [LIVING, STUDY], sockets: [LIVING_SOCKET, STUDY_SOCKET] };
  const lab = unwrap(
    connectCable(withPlan, { deviceId: laptop, portId: 'eth' }, { deviceId: router, portId: 'lan1' }),
  );
  return { lab, router, laptop };
}

/** The same two devices and the same cable, in a lab with no plan at all (D117). */
function withoutPlan(): Lab {
  const { lab } = acrossTwoRooms();
  const bare: Lab = { ...lab };
  delete bare.rooms;
  delete bare.sockets;
  return bare;
}

/* ------------------------------------------------------------------------------------
 * Reading the canvas back
 * ---------------------------------------------------------------------------------- */

function elements(container: HTMLElement, selector: string): Element[] {
  return Array.from(container.querySelectorAll(selector));
}

function legsOf(container: HTMLElement): Element[] {
  return elements(container, 'line.cable');
}

function attributes(element: Element): { x1: number; y1: number; x2: number; y2: number } {
  return {
    x1: Number(element.getAttribute('x1')),
    y1: Number(element.getAttribute('y1')),
    x2: Number(element.getAttribute('x2')),
    y2: Number(element.getAttribute('y2')),
  };
}

/** The points of a `<path>` of the canvas, read back from its `d`. */
function pathPoints(element: Element): Point[] {
  const numbers = (element.getAttribute('d') ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const points: Point[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index], y: numbers[index + 1] });
  }
  return points;
}

function transformOf(element: Element): Point {
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(
    element.getAttribute('transform') ?? '',
  );
  if (match === null) throw new Error('the element carries no translation');
  return { x: Number(match[1]), y: Number(match[2]) };
}

/** The middle of a polyline by accumulated length, written here and not read from the app. */
function middleByLength(points: Point[]): Point {
  const lengths = points.slice(1).map((point, index) =>
    Math.hypot(point.x - points[index].x, point.y - points[index].y),
  );
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let walked = 0;
  for (const [index, length] of lengths.entries()) {
    if (walked + length >= total / 2) {
      const ratio = length === 0 ? 0 : (total / 2 - walked) / length;
      return {
        x: points[index].x + (points[index + 1].x - points[index].x) * ratio,
        y: points[index].y + (points[index + 1].y - points[index].y) * ratio,
      };
    }
    walked += length;
  }
  return { ...points[points.length - 1] };
}

/* ------------------------------------------------------------------------------------
 * Harnesses
 * ---------------------------------------------------------------------------------- */

/** The canvas of the app, over the lab the test hands over. */
function Harness({ lab, travel }: { lab: Lab; travel?: Travel | null }) {
  const [state, dispatch] = useReducer(labReducer, labStateWith(lab));
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  return (
    <LanguageProvider>
      <LabCanvas
        state={state}
        statuses={statuses}
        dispatch={dispatch}
        travel={travel ?? null}
        busy={false}
        onTravelEnd={() => {}}
        onDeviceDragChange={() => {}}
        lockedIds={[]}
        resetZoomKey={0}
      />
    </LanguageProvider>
  );
}

/** The panel of `panelState`, over the plan of a real house, as the app mounts it. */
function Panel({
  state,
  levelId,
}: {
  state: LabState;
  levelId: LevelId | null;
}) {
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  return (
    <LanguageProvider>
      <DevicePanel
        state={state}
        statuses={statuses}
        dispatch={() => {}}
        busy={false}
        onSend={() => null}
        quiz={makeQuizGate()}
        inLevel={false}
        onQuizChange={() => {}}
        lockedIds={[]}
        levelId={levelId}
      />
    </LanguageProvider>
  );
}

/* ------------------------------------------------------------------------------------
 * jsdom gaps: the pointer of the canvas
 * ---------------------------------------------------------------------------------- */

const fakes = createFakes();

beforeAll(() => {
  installCanvasLayout();
  installPointerFakes(fakes, { elementFromPoint: () => document.body });
});

afterAll(() => {
  fakes.restore();
  restoreCanvasLayout();
});

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

type PointerStep = 'pointerDown' | 'pointerMove' | 'pointerUp';

/** One pointer step at canvas coordinates, which are screen ones at 100 % (D99). */
function pointer(step: PointerStep, target: Element, at: Point): void {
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

/** A port dot of the canvas by its accessible name, `Portátil-1, ETH`. */
function portButton(container: HTMLElement, label: string): Element {
  const found = container.querySelector(`[role="button"][aria-label="${label}"]`);
  if (found === null) throw new Error(`the canvas draws no port ${label}`);
  return found;
}

/* ------------------------------------------------------------------------------------
 * 1-2. The route of the cable (S128, D122, D123)
 * ---------------------------------------------------------------------------------- */

describe('the route of a cable through the wall sockets (S128, D122, D123)', () => {
  it('draws port → socket → socket → port and hides only the leg inside the wall', () => {
    const { lab } = acrossTwoRooms();
    const { container } = render(<Harness lab={lab} />);

    const legs = legsOf(container);
    expect(legs).toHaveLength(3);

    // The port of the laptop, its socket, the socket of the router's room and its port.
    const drawn = legs.map(attributes);
    expect(drawn[0].x1).toBeCloseTo(LAPTOP_ETH.x, 1);
    expect(drawn[0].y1).toBeCloseTo(LAPTOP_ETH.y, 1);
    expect(drawn[0].x2).toBeCloseTo(STUDY_SOCKET.x, 1);
    expect(drawn[0].y2).toBeCloseTo(STUDY_SOCKET.y, 1);

    expect(drawn[1].x1).toBeCloseTo(STUDY_SOCKET.x, 1);
    expect(drawn[1].y1).toBeCloseTo(STUDY_SOCKET.y, 1);
    expect(drawn[1].x2).toBeCloseTo(LIVING_SOCKET.x, 1);
    expect(drawn[1].y2).toBeCloseTo(LIVING_SOCKET.y, 1);

    expect(drawn[2].x1).toBeCloseTo(LIVING_SOCKET.x, 1);
    expect(drawn[2].y1).toBeCloseTo(LIVING_SOCKET.y, 1);
    expect(drawn[2].x2).toBeCloseTo(ROUTER_LAN_1.x, 1);
    expect(drawn[2].y2).toBeCloseTo(ROUTER_LAN_1.y, 1);

    // Only the leg between the two sockets is the hidden one (D123).
    expect(legs[0].getAttribute('class') ?? '').not.toContain('cable--hidden');
    expect(legs[1].getAttribute('class') ?? '').toContain('cable--hidden');
    expect(legs[2].getAttribute('class') ?? '').not.toContain('cable--hidden');
    // The three of them are the cable of the canvas, so the colour and the width are its own.
    for (const leg of legs) expect(leg.getAttribute('class') ?? '').toContain('cable');
  });

  it('keeps the single straight line of today when the lab has no rooms', () => {
    const lab = withoutPlan();
    const { container } = render(<Harness lab={lab} />);

    // Exactly the elements of before: one visible line and its invisible hit twin.
    const legs = legsOf(container);
    expect(legs).toHaveLength(1);
    expect(legs[0].getAttribute('class')).toBe('cable');
    const hit = container.querySelector('line.cable__hit');
    expect(hit).not.toBeNull();
    expect(elements(container, '.cable__hit')).toHaveLength(1);
    expect(container.querySelector('path.cable__hit')).toBeNull();

    const drawn = attributes(legs[0]);
    expect(drawn.x1).toBeCloseTo(LAPTOP_ETH.x, 1);
    expect(drawn.y1).toBeCloseTo(LAPTOP_ETH.y, 1);
    expect(drawn.x2).toBeCloseTo(ROUTER_LAN_1.x, 1);
    expect(drawn.y2).toBeCloseTo(ROUTER_LAN_1.y, 1);
    // No hidden leg and no socket of the wall to draw.
    expect(container.querySelector('.cable--hidden')).toBeNull();
    expect(container.querySelector('.sockets')).toBeNull();
  });

  it('puts the delete badge at the middle of the whole route, measured by length', () => {
    const { lab } = acrossTwoRooms();
    const { container } = render(<Harness lab={lab} />);

    fireEvent.click(container.querySelector('.cable__hit') as Element);

    const badge = container.querySelector('.cable__badge');
    expect(badge).not.toBeNull();
    const expected = middleByLength([LAPTOP_ETH, STUDY_SOCKET, LIVING_SOCKET, ROUTER_LAN_1]);
    const drawn = transformOf(badge as Element);
    expect(drawn.x).toBeCloseTo(expected.x, 1);
    expect(drawn.y).toBeCloseTo(expected.y, 1);

    // Not the middle of the straight line of before: the badge follows the whole route.
    const straight = { x: (LAPTOP_ETH.x + ROUTER_LAN_1.x) / 2, y: (LAPTOP_ETH.y + ROUTER_LAN_1.y) / 2 };
    expect(Math.hypot(drawn.x - straight.x, drawn.y - straight.y)).toBeGreaterThan(20);
  });

  it('keeps one hit area and one keyboard door for the whole route', () => {
    const { lab } = acrossTwoRooms();
    const { container } = render(<Harness lab={lab} />);

    const hits = elements(container, '.cable__hit');
    expect(hits).toHaveLength(1);
    const hit = hits[0];
    // The whole polyline is the target, so the press anywhere on the cable picks it.
    expect(hit.tagName.toLowerCase()).toBe('path');
    const points = pathPoints(hit);
    expect(points).toHaveLength(4);
    expect(points[0].x).toBeCloseTo(LAPTOP_ETH.x, 1);
    expect(points[1].y).toBeCloseTo(STUDY_SOCKET.y, 1);
    expect(points[2].y).toBeCloseTo(LIVING_SOCKET.y, 1);
    expect(points[3].x).toBeCloseTo(ROUTER_LAN_1.x, 1);

    expect(hit.getAttribute('role')).toBe('button');
    expect(hit.getAttribute('tabindex')).toBe('0');
    expect(hit.getAttribute('aria-label')).toBe(
      ES['canvas.cableBetween'].replace('{from}', 'Portátil-1').replace('{to}', 'Router'),
    );

    // Enter picks the cable exactly as it did with the straight line: the badge shows up.
    fireEvent.keyDown(hit, { key: 'Enter' });
    expect(container.querySelector('.cable__badge')).not.toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * 3. The sockets of the wall (D123)
 * ---------------------------------------------------------------------------------- */

describe('the wall sockets of the canvas (D123)', () => {
  it('draws one plate per socket, above the walls and below the cables', () => {
    const { lab } = acrossTwoRooms();
    const { container } = render(<Harness lab={{ ...lab, walls: [{ x1: 400, y1: 60, x2: 400, y2: 380 }] }} />);

    const layer = container.querySelector('.sockets');
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    expect(layer?.getAttribute('pointer-events')).toBe('none');

    const plates = elements(container, '.socket');
    expect(plates.map((plate) => plate.getAttribute('data-socket-id'))).toEqual(['sa', 'sb']);
    expect(plates.map((plate) => plate.getAttribute('data-room-id'))).toEqual(['living', 'study']);
    for (const [index, plate] of plates.entries()) {
      const at = transformOf(plate);
      const socket = index === 0 ? LIVING_SOCKET : STUDY_SOCKET;
      expect(at.x).toBeCloseTo(socket.x, 1);
      expect(at.y).toBeCloseTo(socket.y, 1);
      // A small plate with the hole of the socket on it, and nothing to press or read.
      const body = plate.querySelector('.socket__plate');
      expect(body).not.toBeNull();
      expect(Number(body?.getAttribute('width'))).toBeLessThan(40);
      expect(plate.querySelector('.socket__hole')).not.toBeNull();
      expect(plate.querySelector('[role="button"]')).toBeNull();
    }

    // Above the walls of the plan and below the cables.
    const children = Array.from(container.querySelector('svg.canvas')?.children ?? []);
    const walls = children.indexOf(container.querySelector('.walls') as Element);
    const sockets = children.indexOf(layer as Element);
    const cables = children.indexOf(container.querySelector('.cables') as Element);
    expect(walls).toBeGreaterThanOrEqual(0);
    expect(walls).toBeLessThan(sockets);
    expect(sockets).toBeLessThan(cables);
  });

  it('draws no plate at all when the lab has no sockets', () => {
    const { container } = render(<Harness lab={withoutPlan()} />);
    expect(container.querySelector('.sockets')).toBeNull();
    expect(elements(container, '.socket')).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------------------------
 * 4. The packet through the sockets (S23, D123)
 * ---------------------------------------------------------------------------------- */

describe('the packet travels through the sockets (S23, D123)', () => {
  it('runs from the port into the socket, through the wall and out of the other socket', () => {
    const { lab, router, laptop } = acrossTwoRooms();
    const segments = routeSegments(lab, laptop, router);
    expect(segments).not.toBeNull();

    const cable = segments!.filter((segment) => segment.medium === 'cable');
    const throughSockets = cable.filter((segment) => segment.hidden === true);
    // One leg inside the wall, and it is the socket-to-socket one.
    expect(throughSockets).toHaveLength(1);
    expect(throughSockets[0].from.x).toBeCloseTo(STUDY_SOCKET.x, 1);
    expect(throughSockets[0].from.y).toBeCloseTo(STUDY_SOCKET.y, 1);
    expect(throughSockets[0].to.x).toBeCloseTo(LIVING_SOCKET.x, 1);
    expect(throughSockets[0].to.y).toBeCloseTo(LIVING_SOCKET.y, 1);

    // Every socket is on the route, in the direction the packet travels.
    const visited = cable.flatMap((segment) => [segment.from, segment.to]);
    const order = (point: Point): number =>
      visited.findIndex((other) => Math.hypot(other.x - point.x, other.y - point.y) < 0.05);
    expect(order(STUDY_SOCKET)).toBeLessThan(order(LIVING_SOCKET));
  });

  it('paints the leg inside the wall dashed over the route of the packet', () => {
    const { lab, router, laptop } = acrossTwoRooms();
    const hops = findHops(lab, laptop, router);
    expect(hops).not.toBeNull();
    const { container } = render(<Harness lab={lab} travel={{ from: laptop, to: router, hops: hops! }} />);

    const strokes = elements(container, '.route__stroke');
    expect(strokes.length).toBeGreaterThanOrEqual(5);
    const hidden = strokes.filter((stroke) => (stroke.getAttribute('class') ?? '').includes('route__stroke--hidden'));
    expect(hidden).toHaveLength(1);
    // The dashed attribute of the wall leg, and the sockets at its two ends.
    expect(hidden[0].getAttribute('stroke-dasharray')).toBe('8 7');
    const d = pathPoints(hidden[0]);
    expect(d[0].x).toBeCloseTo(STUDY_SOCKET.x, 1);
    expect(d[1].y).toBeCloseTo(LIVING_SOCKET.y, 1);
    // The visible legs of the cable keep their solid stroke.
    const solid = strokes.filter((stroke) => stroke.getAttribute('stroke-dasharray') === null);
    expect(solid.length).toBe(strokes.length - 1);
  });
});

/* ------------------------------------------------------------------------------------
 * 5. The preview of a drag (D123)
 * ---------------------------------------------------------------------------------- */

/** Starts a cable at the ETH port of the laptop and moves the pointer to a point. */
function dragCableTo(container: HTMLElement, at: Point): Element {
  const from = portButton(container, 'Portátil-1, Ethernet');
  pointer('pointerDown', from, LAPTOP_ETH);
  pointer('pointerMove', from, at);
  return from;
}

/** The previews of a cable drag, in document order. */
function previewsOf(container: HTMLElement): Element[] {
  return elements(container, 'line.cable--preview');
}

describe('the preview of a cable drag (D123)', () => {
  it('shows the route through the sockets over a device of another room', () => {
    const { lab } = acrossTwoRooms();
    // The cable is taken out so the drag is the only one on the canvas.
    const { container } = render(<Harness lab={{ ...lab, links: [] }} />);

    dragCableTo(container, ROUTER_LAN_1);

    const previews = previewsOf(container);
    expect(previews).toHaveLength(3);
    const hidden = previews.filter((line) => (line.getAttribute('class') ?? '').includes('cable--hidden'));
    expect(hidden).toHaveLength(1);
    const middle = attributes(hidden[0]);
    expect(middle.x1).toBeCloseTo(STUDY_SOCKET.x, 1);
    expect(middle.y1).toBeCloseTo(STUDY_SOCKET.y, 1);
    expect(middle.x2).toBeCloseTo(LIVING_SOCKET.x, 1);
    expect(middle.y2).toBeCloseTo(LIVING_SOCKET.y, 1);
  });

  it('keeps the straight preview when the target room has no socket', () => {
    const { lab } = acrossTwoRooms();
    // The study keeps its devices and loses its socket: the cable cannot cross, so the preview
    // stays the straight line it always was and the release will say why.
    const { container } = render(
      <Harness lab={{ ...lab, links: [], sockets: [LIVING_SOCKET] }} />,
    );

    dragCableTo(container, ROUTER_LAN_1);

    const previews = previewsOf(container);
    expect(previews).toHaveLength(1);
    expect(previews[0].getAttribute('class')).toBe('cable cable--preview');
    const drawn = attributes(previews[0]);
    expect(drawn.x1).toBeCloseTo(LAPTOP_ETH.x, 1);
    expect(drawn.x2).toBeCloseTo(ROUTER_LAN_1.x, 1);
    expect(drawn.y2).toBeCloseTo(ROUTER_LAN_1.y, 1);
  });
});

/* ------------------------------------------------------------------------------------
 * 6. The refusal of D120 names the room
 * ---------------------------------------------------------------------------------- */

/** The rooms of the house with a family, taken from its plan (`floorPlans.ts`, read only). */
const HOUSE: LevelId = 'la-casa-familiar';
const HOUSE_LIVING: Room = { id: 'living', rect: { x: 24, y: 104, width: 396, height: 276 } };
const HOUSE_BEDROOM: Room = { id: 'bedroom', rect: { x: 24, y: 540, width: 596, height: 236 } };
const HOUSE_SOCKET: WallSocket = { id: 's1', roomId: 'living', x: 420, y: 200 };

/**
 * A router in the living room and a desktop in the bedroom, the socket only in the living room:
 * the cable between them is refused, and the room of the desktop is the one the sentence names.
 */
function houseWithoutSocketInTheBedroom(
  desktopAt: Point,
  lang: 'es' | 'en' = 'es',
): { lab: Lab; router: string; desktop: string } {
  const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 150 }, deviceNames(lang)));
  const both = unwrap(addDevice(withRouter, 'desktop', desktopAt, deviceNames(lang)));
  const lab: Lab = {
    ...both,
    rooms: [HOUSE_LIVING, HOUSE_BEDROOM],
    sockets: [HOUSE_SOCKET],
  };
  return { lab, router: deviceOfKind(lab, 'router').id, desktop: deviceOfKind(lab, 'desktop').id };
}

/** The connections block of the panel, after a cable the domain refused (D51). */
function refusedPanel(lab: Lab, a: PortRef, b: PortRef): LabState {
  const base: LabState = { ...labStateWith(lab), selectedId: a.deviceId };
  return labReducer(base, { type: 'connect-cable', a, b, origin: 'panel' });
}

function useEnglish(): void {
  window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
}

describe('the refusal of a cable between rooms (D120)', () => {
  it('names the room without a socket in the panel, in Spanish', () => {
    const { lab, router, desktop } = houseWithoutSocketInTheBedroom({ x: 100, y: 600 });
    const state = refusedPanel(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' });
    expect(state.panelFailure?.params?.room).toBe('bedroom');

    const { container } = render(<Panel state={state} levelId={HOUSE} />);
    const failure = container.querySelector('[data-block="connections"] .panel__failure');
    expect(failure).not.toBeNull();
    expect(failure?.textContent).toBe(
      'No se puede pasar el cable de Router a Ordenador-1: Dormitorio no tiene toma de pared. Conéctalo por WiFi.',
    );
  });

  it('names it in English too, with the word of the catalogue', () => {
    useEnglish();
    const { lab, router, desktop } = houseWithoutSocketInTheBedroom({ x: 100, y: 600 }, 'en');
    const state = refusedPanel(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' });

    const { container } = render(<Panel state={state} levelId={HOUSE} />);
    const failure = container.querySelector('[data-block="connections"] .panel__failure');
    expect(failure?.textContent).toBe(
      'You cannot run a cable from Router to PC-1: Bedroom has no wall socket. Connect it over WiFi.',
    );
  });

  it('says «el exterior» when the device is outside every room', () => {
    // Outside the two rectangles of the house, so the space without a socket is the outside.
    const { lab, router, desktop } = houseWithoutSocketInTheBedroom({ x: 900, y: 600 });
    const state = refusedPanel(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' });
    expect(state.panelFailure?.params?.room).toBe(OUTSIDE_ROOMS);

    const { container } = render(<Panel state={state} levelId={HOUSE} />);
    const failure = container.querySelector('[data-block="connections"] .panel__failure');
    expect(ES['cables.outsideRooms']).toBe('el exterior');
    expect(failure?.textContent).toBe(
      'No se puede pasar el cable de Router a Ordenador-1: el exterior no tiene toma de pared. Conéctalo por WiFi.',
    );
  });

  it('falls back to «esa habitación» while no plan of a house is on screen', () => {
    const { lab, router, desktop } = houseWithoutSocketInTheBedroom({ x: 100, y: 600 });
    const state = refusedPanel(lab, { deviceId: router, portId: 'lan1' }, { deviceId: desktop, portId: 'eth' });

    const { container } = render(<Panel state={state} levelId={null} />);
    const failure = container.querySelector('[data-block="connections"] .panel__failure');
    expect(failure?.textContent).toBe(
      `No se puede pasar el cable de Router a Ordenador-1: ${ES['cables.unknownRoom']} no tiene toma de pared. Conéctalo por WiFi.`,
    );
  });

  it('writes the same sentence in the banner of the canvas', () => {
    const { lab } = houseWithoutSocketInTheBedroom({ x: 100, y: 600 });
    // No cable at all: the lab is stored and the canvas is the one of the free editor.
    saveLab(lab);
    const { container } = render(<App />);

    const laptop = portButton(container, 'Ordenador-1, Ethernet');
    const start = { x: 100, y: 600 + 44 };
    const end = { x: 100 + 88 * 0.2, y: 150 + 88 };
    pointer('pointerDown', laptop, start);
    pointer('pointerMove', laptop, end);
    pointer('pointerUp', laptop, end);

    const banner = container.querySelector('.banner__text');
    expect(banner).not.toBeNull();
    // The cable was dragged out of the desktop, so the sentence names it first, and the room of
    // its id stands as «esa habitación» while no plan of a house is on screen.
    expect(banner?.textContent).toBe(
      `No se puede pasar el cable de Ordenador-1 a Router: ${ES['cables.unknownRoom']} no tiene toma de pared. Conéctalo por WiFi.`,
    );
    // Nothing was written: the refusal of the domain leaves the lab as it was.
    expect(container.querySelectorAll('line.cable')).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------------------------
 * 7. Moving a cabled device (D121)
 * ---------------------------------------------------------------------------------- */

describe('moving a cabled device out of its room (D121)', () => {
  it('refuses the move with the code of D120 and leaves the lab where it was', () => {
    const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 150 }, deviceNames('es')));
    const both = unwrap(addDevice(withRouter, 'desktop', { x: 250, y: 250 }, deviceNames('es')));
    const router = deviceOfKind(both, 'router').id;
    const desktop = deviceOfKind(both, 'desktop').id;
    // Both devices in the living room, cabled: the move to the bedroom would cross the wall.
    const wired = unwrap(
      connectCable(
        { ...both, rooms: [HOUSE_LIVING, HOUSE_BEDROOM], sockets: [HOUSE_SOCKET] },
        { deviceId: desktop, portId: 'eth' },
        { deviceId: router, portId: 'lan1' },
      ),
    );
    const state = labStateWith(wired);

    const refused = labReducer(state, { type: 'move-device', id: desktop, position: { x: 100, y: 600 } });

    expect(refused.messageCode).toBe('cable-no-socket');
    expect(refused.messageParams).toEqual({ from: 'Ordenador-1', to: 'Router', room: 'bedroom' });
    // The same lab, byte for byte, and not one more step of history to undo.
    expect(refused.lab).toBe(state.lab);
    expect(refused.past).toHaveLength(0);
    const unmoved = refused.lab.devices.find((device) => device.id === desktop);
    expect(unmoved?.position).toEqual({ x: 250, y: 250 });

    // A move that keeps the cable inside the room still goes through, and is one step (S81).
    const allowed = labReducer(refused, { type: 'move-device', id: desktop, position: { x: 300, y: 250 } });
    expect(allowed.messageCode).toBeNull();
    expect(allowed.past).toHaveLength(1);
  });
});
