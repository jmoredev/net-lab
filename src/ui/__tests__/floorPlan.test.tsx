// @vitest-environment jsdom
/**
 * D85: the decorative floor plan of a project level (S104, S106).
 *
 * The plan is interface data and nothing else: rooms with their names and simple furniture,
 * drawn right after the background and before the cables, taking neither the pointer nor the
 * reader. Without a plan the canvas draws no layer at all. Every level of this delivery has no
 * plan — the three houses that fill the map are T3 — so the last case pins that.
 */
import { useMemo, useReducer } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { computeStatus } from '../../domain/diagnostics';
import { createLab } from '../../domain/lab';
import { LEVEL_IDS } from '../../domain/levels';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ES } from '../../i18n/es';
import { LabCanvas } from '../components/LabCanvas';
import { floorPlanOf, type FloorPlan } from '../floorPlans';
import { labReducer, labStateWith } from '../labReducer';
import { startWithWelcomeSeen } from './storageSetup';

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
  it('answers no plan for every level, because the three houses are T3', () => {
    for (const id of LEVEL_IDS) expect(floorPlanOf(id)).toBeUndefined();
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
