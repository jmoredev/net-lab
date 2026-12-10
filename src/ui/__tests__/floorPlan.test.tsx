// @vitest-environment jsdom
/**
 * D85: the decorative floor plan of a project level (S104, S106).
 *
 * The plan is interface data and nothing else: rooms with their names and simple furniture,
 * drawn right after the background and before the cables, taking neither the pointer nor the
 * reader. Without a plan the canvas draws no layer at all. The three houses of S109 are the
 * levels with a plan; the seventeen classic challenges keep drawing a bare canvas.
 */
import { useMemo, useReducer } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { computeStatus } from '../../domain/diagnostics';
import { createLab } from '../../domain/lab';
import { LEVEL_IDS, levelsIn } from '../../domain/levels';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ES } from '../../i18n/es';
import { LabCanvas } from '../components/LabCanvas';
import { floorPlanOf, type FloorPlan, type FloorPlanRect } from '../floorPlans';
import { labReducer, labStateWith } from '../labReducer';
import { startWithWelcomeSeen } from './storageSetup';

/** The five houses of «Proyectos» (D87, S109, D109): the only levels of the app with a plan. */
const HOUSES = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
] as const;

/** A plan of two rooms and two pieces of furniture, as T3 will write the real ones. */
const PLAN: FloorPlan = {
  rooms: [
    { id: 'hall', name: 'room.entrada', rect: { x: 40, y: 40, width: 300, height: 200 } },
    { id: 'living', name: 'room.salon', rect: { x: 360, y: 40, width: 400, height: 300 } },
  ],
  furniture: [
    { kind: 'sofa', rect: { x: 400, y: 100, width: 120, height: 60 } },
    { kind: 'tree', rect: { x: 100, y: 500, width: 60, height: 60 } },
  ],
};

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** The canvas of the app, with the plan App hands over for the active level. */
function Harness({ plan }: { plan?: FloorPlan }) {
  const [state, dispatch] = useReducer(labReducer, labStateWith(createLab()));
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  return (
    <LabCanvas
      state={state}
      statuses={statuses}
      dispatch={dispatch}
      travel={null}
      busy={false}
      onTravelEnd={() => {}}
      onDeviceDragChange={() => {}}
      lockedIds={[]}
      floorPlan={plan}
      resetZoomKey={0}
    />
  );
}

function renderCanvas(plan?: FloorPlan): HTMLElement {
  const view = render(
    <LanguageProvider>
      <Harness plan={plan} />
    </LanguageProvider>,
  );
  return view.container;
}

function layer(container: HTMLElement): Element | null {
  return container.querySelector('.floor-plan');
}

describe('the floor plan layer (D85)', () => {
  it('draws each room with its name in the language on screen', () => {
    const container = renderCanvas(PLAN);

    // The catalogue keys of D85 become the words of the language, never the raw key.
    expect(screen.getByText(ES['room.entrada'])).not.toBeNull();
    expect(screen.getByText(ES['room.salon'])).not.toBeNull();
    expect(screen.queryByText('room.entrada')).toBeNull();

    // One group per room, and the furniture of the plan.
    expect(container.querySelector('[data-room="hall"]')).not.toBeNull();
    expect(container.querySelector('[data-room="living"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-furniture]')).toHaveLength(PLAN.furniture.length);
  });

  it('takes neither the pointer nor the reader, and puts nothing focusable in it', () => {
    const container = renderCanvas(PLAN);
    const plan = layer(container);
    if (plan === null) throw new Error('the canvas draws no floor plan');

    // `pointer-events="none"` on the group covers every shape inside it, and the layer is
    // hidden from assistive technology because it is decoration (S106).
    expect(plan.getAttribute('pointer-events')).toBe('none');
    expect(plan.getAttribute('aria-hidden')).toBe('true');
    expect(plan.querySelectorAll('[role], [tabindex]')).toHaveLength(0);
  });

  it('is painted after the background and before the cables', () => {
    const container = renderCanvas(PLAN);
    const svg = container.querySelector('svg.canvas');
    if (svg === null) throw new Error('the canvas is not drawn');

    const classes = Array.from(svg.children).map((child) => child.getAttribute('class'));
    const background = classes.indexOf('canvas__background');
    const plan = classes.indexOf('floor-plan');
    const cables = classes.indexOf('cables');

    expect(background).toBeGreaterThanOrEqual(0);
    expect(plan).toBe(background + 1);
    expect(cables).toBeGreaterThan(plan);
  });

  it('draws nothing when the level has no plan', () => {
    const container = renderCanvas(undefined);

    expect(layer(container)).toBeNull();
    expect(screen.queryByText(ES['room.entrada'])).toBeNull();
  });
});

describe('the plans of this delivery (D85)', () => {
  it('answers a plan for the houses and none for the seventeen classic levels', () => {
    // S109 and D109 fill the map of D85: the houses are the only levels played on a floor plan, so
    // the seventeen challenges of the walk keep drawing a bare canvas exactly as they did.
    for (const id of LEVEL_IDS) {
      const expected = (HOUSES as readonly string[]).includes(id);
      expect(floorPlanOf(id), id)[expected ? 'toBeDefined' : 'toBeUndefined']();
    }
    for (const id of HOUSES) expect(floorPlanOf(id)?.rooms.length, id).toBeGreaterThan(0);
  });

  it('gives every house its rooms with a catalogue name and its furniture', () => {
    const kinds = new Set(['sofa', 'bed', 'table', 'desk', 'counter', 'bathtub', 'tree']);

    for (const id of HOUSES) {
      const plan = floorPlanOf(id);
      if (plan === undefined) throw new Error(`${id} has no plan`);

      // Room ids are the keys of the shapes that draw them, so they are unique inside a plan.
      expect(new Set(plan.rooms.map((room) => room.id)).size, id).toBe(plan.rooms.length);
      for (const room of plan.rooms) {
        expect(ES[room.name], `${id}: ${room.id}`).not.toBe(room.name);
        expect(room.rect.width, `${id}: ${room.id}`).toBeGreaterThan(0);
        expect(room.rect.height, `${id}: ${room.id}`).toBeGreaterThan(0);
        expect(room.rect.x + room.rect.width, `${id}: ${room.id}`).toBeLessThanOrEqual(1240);
        expect(room.rect.y + room.rect.height, `${id}: ${room.id}`).toBeLessThanOrEqual(800);
      }
      expect(plan.furniture.length, id).toBeGreaterThan(0);
      for (const piece of plan.furniture) expect(kinds.has(piece.kind), piece.kind).toBe(true);
    }
  });

  it('puts every device of a house inside one of its rooms (D85, S109)', () => {
    const levels = levelsIn();

    for (const id of HOUSES) {
      const plan = floorPlanOf(id);
      if (plan === undefined) throw new Error(`${id} has no plan`);
      const level = levels.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`${id} is not a level`);

      // The Internet node is drawn in its own fixed corner of the canvas (D50), so it is the one
      // device a room does not hold; every other device sits in the room it belongs to.
      for (const device of level.startLab.devices.filter((entry) => entry.kind !== 'internet')) {
        const inside = plan.rooms.some(
          (room) =>
            device.position.x >= room.rect.x &&
            device.position.y >= room.rect.y &&
            device.position.x + 88 <= room.rect.x + room.rect.width &&
            device.position.y + 88 <= room.rect.y + room.rect.height,
        );
        expect(inside, `${id}: ${device.name}`).toBe(true);
      }
    }
  });

  it('draws the rooms between the walls of the lab, with no wall crossing a room (D107)', () => {
    // The rooms of D85 are the spaces the walls of D101 leave: a room rectangle may share its
    // edges with the segments of the lab — a door is a gap in a wall — but no wall may run across
    // the inside of a room, or the plan would draw one room over another.
    const levels = levelsIn();

    // The check itself, before trusting it on the data: a wall across the inside counts, and a
    // wall lying on an edge of the rectangle does not.
    const room: FloorPlanRect = { x: 24, y: 104, width: 446, height: 276 };
    expect(crossesInterior({ x1: 100, y1: 150, x2: 300, y2: 150 }, room)).toBe(true);
    expect(crossesInterior({ x1: 24, y1: 104, x2: 470, y2: 104 }, room)).toBe(false);
    expect(crossesInterior({ x1: 470, y1: 104, x2: 470, y2: 380 }, room)).toBe(false);

    for (const id of HOUSES) {
      const plan = floorPlanOf(id);
      if (plan === undefined) throw new Error(`${id} has no plan`);
      const level = levels.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`${id} is not a level`);
      const walls = level.startLab.walls ?? [];
      expect(walls.length, id).toBeGreaterThan(0);

      for (const each of plan.rooms) {
        for (const wall of walls) {
          expect(crossesInterior(wall, each.rect), `${id}: ${each.id}`).toBe(false);
        }
      }
    }
  });

  it('gives the big shared flat a living room and three bedrooms, with the computers in the living room (D112)', () => {
    const plan = floorPlanOf('el-piso-compartido');
    if (plan === undefined) throw new Error('the big shared flat has no plan');
    const level = levelsIn().find((candidate) => candidate.id === 'el-piso-compartido');
    if (level === undefined) throw new Error('the big shared flat is not a level');

    // D112: a living room and at least three bedrooms, which is the many rooms of the lesson.
    const living = plan.rooms.filter((room) => room.name === 'room.salon');
    expect(living).toHaveLength(1);
    expect(plan.rooms.filter((room) => room.name === 'room.dormitorio').length).toBeGreaterThanOrEqual(3);

    // The five computers with no radio are the ones the switch feeds, and they stand in the
    // living room: that is what makes the switch a lesson of the living room.
    const desktops = level.startLab.devices.filter((device) => device.kind === 'desktop');
    expect(desktops).toHaveLength(5);
    const rectangle = living[0].rect;
    for (const desktop of desktops) {
      expect(
        desktop.position.x >= rectangle.x &&
          desktop.position.y >= rectangle.y &&
          desktop.position.x + 88 <= rectangle.x + rectangle.width &&
          desktop.position.y + 88 <= rectangle.y + rectangle.height,
        desktop.name,
      ).toBe(true);
    }
  });

  it('draws no plan outside a project level', async () => {
    const container = render(<App />).container;
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );

    expect(layer(container)).toBeNull();
  });
});

/**
 * Whether a wall runs across the open interior of a rectangle (D107): the slab test of the segment
 * against the box, so a segment that only touches an edge of the rectangle does not count.
 */
function crossesInterior(wall: { x1: number; y1: number; x2: number; y2: number }, rect: FloorPlanRect): boolean {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  let enter = 0;
  let leave = 1;
  const clip = (origin: number, delta: number, min: number, max: number): boolean => {
    // A segment parallel to the axis is inside the slab only while its coordinate is.
    if (delta === 0) return origin > min && origin < max;
    const first = (min - origin) / delta;
    const second = (max - origin) / delta;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    return enter < leave;
  };

  const withinX = clip(wall.x1, dx, rect.x, rect.x + rect.width);
  const withinY = clip(wall.y1, dy, rect.y, rect.y + rect.height);
  return withinX && withinY && enter < leave;
}

/**
 * D84, D85 y D87: the house on the screen. Entering one of the levels of S109 draws its plan and
 * fixes every device it hands over — the router and the node of the Internet included — while a
 * device the student adds from the palette keeps moving and carries no padlock.
 */
describe('a house on the screen (D84, D85, D87)', () => {
  /** The start lab of a house, as the app loads it. */
  function houseStart(id: string) {
    const level = levelsIn().find((candidate) => candidate.id === id);
    if (level === undefined) throw new Error(`${id} is not a level`);
    return level.startLab;
  }

  it('draws the plan of the house and the padlock of every device it hands over', async () => {
    const user = userEvent.setup();
    const container = render(<App />).container;

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.la-casa-familiar.title']) }),
    );

    // The plan of the level is on the canvas, with the names of its rooms in Spanish.
    const plan = layer(container);
    if (plan === null) throw new Error('the level draws no floor plan');
    expect(plan.querySelectorAll('[data-room]').length).toBeGreaterThan(0);
    expect(screen.getByText(ES['room.salon'])).not.toBeNull();
    expect(screen.getByText(ES['room.estudio'])).not.toBeNull();

    // Every device of the start lab is fixed, and nothing else is (D84).
    const start = houseStart('la-casa-familiar');
    expect(screen.getAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(
      start.devices.length,
    );
    for (const device of start.devices) {
      const group = container.querySelector(`[data-device-id="${device.id}"]`);
      if (group === null) throw new Error(`the canvas draws no device ${device.name}`);
      expect(group.querySelector('.device__fixed')).not.toBeNull();
    }
  });

  it('leaves the device the student adds out of the padlock (D84)', async () => {
    const user = userEvent.setup();
    const container = render(<App />).container;

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.el-piso-de-estudiantes.title']) }),
    );
    const start = houseStart('el-piso-de-estudiantes');
    expect(screen.getAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(
      start.devices.length,
    );

    // «Añadir» drops a switch, the device the hard house needs: it is not fixed.
    await user.click(screen.getByRole('button', { name: ES['kind.switch'] }));

    const added = Array.from(container.querySelectorAll('[data-device-id]')).find(
      (group) => !start.devices.some((device) => device.id === group.getAttribute('data-device-id')),
    );
    if (added === undefined) throw new Error('the canvas draws no added device');
    expect(added.querySelector('.device__fixed')).toBeNull();
    expect(screen.getAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(
      start.devices.length,
    );
  });
});
