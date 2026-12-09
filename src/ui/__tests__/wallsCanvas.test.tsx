// @vitest-environment jsdom
/**
 * The coverage of a lab with walls, on the canvas (S121, D105).
 *
 * A plan with walls changes the shape of the reach: instead of the two circles of D69 the
 * canvas draws, per band, a polygon of about 180 rays of `reachAlong` — the exact reach of D103
 * — around the point the domain measures from. Without walls the canvas keeps drawing exactly
 * the two circles it drew before. The walls themselves are solid lines of the plan layer: above
 * the decorative rooms and below the cables, taking neither the pointer nor the reader.
 */
import { useMemo, useReducer } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { reachAlong, type WifiBand, type WifiEmitter } from '../../domain/coverage';
import { addDevice, createLab, type Lab } from '../../domain/lab';
import type { Point, Result, Wall } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ES } from '../../i18n/es';
import { LabCanvas } from '../components/LabCanvas';
import type { FloorPlan } from '../floorPlans';
import { computeStatus } from '../../domain/diagnostics';
import { labReducer, labStateWith } from '../labReducer';
import { saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/** A vertical wall that the rays towards +x cut through, at that x of the canvas. */
const uprightWall = (x: number): Wall => ({ x1: x, y1: 40, x2: x, y2: 160 });

/** A router of the canvas at the point the test names. */
function routerLab(position: Point = { x: 100, y: 100 }): Lab {
  return unwrap(addDevice(createLab(), 'router', position, deviceNames('es')));
}

const withWalls = (lab: Lab, walls: Wall[]): Lab => ({ ...lab, walls });

/** The circles the canvas draws (D69), in document order. */
function circles(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('.wifi-coverage__circle'));
}

/** The polygons of D105, in document order. */
function areas(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('.wifi-coverage__area'));
}

/** The vertices of a polygon, read back from its `points` attribute. */
function vertices(area: Element): Point[] {
  const raw = area.getAttribute('points') ?? '';
  return raw
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return { x, y };
    });
}

/** The emitter the canvas draws for the router of that lab, as the domain sees it. */
function emitterOf(lab: Lab): WifiEmitter {
  const router = lab.devices.find((device) => device.kind === 'router');
  if (router === undefined) throw new Error('the lab holds no router');
  return { deviceId: router.id, kind: 'router', position: router.position };
}

function labelOf(container: HTMLElement, band: WifiBand): Element {
  const label = container.querySelector(`.wifi-coverage__label[data-band="${band}"]`);
  if (label === null) throw new Error(`the canvas draws no ${band} label`);
  return label;
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the coverage of a plan with walls (D105, S121)', () => {
  it('keeps drawing the two circles when the lab has no walls at all', () => {
    saveLab(routerLab());
    const { container } = render(<App />);

    expect(circles(container)).toHaveLength(2);
    expect(areas(container)).toHaveLength(0);
    expect(container.querySelector('.walls')).toBeNull();
  });

  it('draws one polygon per band instead of the circles', () => {
    saveLab(withWalls(routerLab(), [uprightWall(200), uprightWall(300)]));
    const { container } = render(<App />);

    expect(circles(container)).toHaveLength(0);
    const drawn = areas(container);
    expect(drawn).toHaveLength(2);
    expect(drawn.map((area) => area.getAttribute('data-band'))).toEqual(['2.4', '5']);
    for (const area of drawn) {
      expect(area.tagName.toLowerCase()).toBe('polygon');
      expect(area.getAttribute('aria-hidden')).toBe('true');
      expect(area.getAttribute('pointer-events')).toBe('none');
      // The colours of the circles: one class per band, shared with the label.
      expect(area.getAttribute('class')).toContain(
        area.getAttribute('data-band') === '5' ? 'wifi-coverage__band--5' : 'wifi-coverage__band--2-4',
      );
    }
  });

  it('shapes every ray as the exact reach of the domain, around the point it measures from', () => {
    const walls = [uprightWall(200), uprightWall(300)];
    const lab = withWalls(routerLab({ x: 100, y: 300 }), walls);
    saveLab(lab);
    const { container } = render(<App />);

    const emitter = emitterOf(lab);
    for (const area of areas(container)) {
      const band = area.getAttribute('data-band') as WifiBand;
      const points = vertices(area);
      expect(points.length).toBeGreaterThanOrEqual(120);
      points.forEach((point, index) => {
        const angle = (index / points.length) * Math.PI * 2;
        const reach = reachAlong(emitter, angle, band, walls);
        const drawn = Math.hypot(point.x - emitter.position.x, point.y - emitter.position.y);
        expect(drawn, `${band} at index ${index}`).toBeCloseTo(reach, 1);
      });
    }
  });

  it('shortens the rays that cut through a wall and leaves the others whole', () => {
    const walls = [uprightWall(200), uprightWall(300)];
    const lab = withWalls(routerLab({ x: 100, y: 100 }), walls);
    saveLab(lab);
    const { container } = render(<App />);

    const at = (band: WifiBand, angle: number): number => {
      const area = areas(container).find((candidate) => candidate.getAttribute('data-band') === band);
      if (area === undefined) throw new Error(`no polygon for ${band}`);
      const points = vertices(area);
      const point = points[Math.round((angle / (Math.PI * 2)) * points.length) % points.length];
      return Math.hypot(point.x - 100, point.y - 100);
    };

    // The emitter stands at 100, so the walls are 100 and 200 units away along +x. 2,4 GHz:
    // 450 → 360 at the first one, and 288 at the second: no wall behind it, so 288 arrives.
    // 5 GHz never reaches the second one: it keeps the 175,5 the first one leaves.
    expect(at('2.4', 0)).toBeCloseTo(288, 1);
    expect(at('5', 0)).toBeCloseTo(175.5, 1);
    // Nothing stands behind the emitter, so those rays keep their whole radius.
    expect(at('2.4', Math.PI)).toBeCloseTo(450, 1);
    expect(at('5', Math.PI)).toBeCloseTo(270, 1);
  });

  it('anchors the label of each band on its own polygon, inside the canvas', () => {
    saveLab(withWalls(routerLab({ x: 100, y: 100 }), [uprightWall(200)]));
    const { container } = render(<App />);

    for (const band of ['2.4', '5'] as const) {
      const label = labelOf(container, band);
      expect(label.textContent).toBe(ES[band === '5' ? 'band.5' : 'band.24']);
      expect(Number(label.getAttribute('font-size'))).toBeGreaterThanOrEqual(16);

      const x = Number(label.getAttribute('x'));
      const y = Number(label.getAttribute('y'));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1240);
      expect(y).toBeGreaterThanOrEqual(16);
      expect(y).toBeLessThanOrEqual(784);

      // The anchor is a vertex of the polygon of its band, not a point of the old circle.
      const area = areas(container).find((candidate) => candidate.getAttribute('data-band') === band);
      const onPolygon = vertices(area as Element).some(
        (point) => Math.abs(point.x - x) < 0.02 && Math.abs(point.y - y) < 0.02,
      );
      expect(onPolygon, `label of ${band}`).toBe(true);
    }
  });

  it('draws the walls of the lab as solid lines above the rooms and below the cables', () => {
    saveLab(withWalls(routerLab(), [uprightWall(200), uprightWall(300)]));
    const { container } = render(<App />);

    const layer = container.querySelector('.walls');
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    expect(layer?.getAttribute('pointer-events')).toBe('none');

    const lines = Array.from(layer?.querySelectorAll('line') ?? []);
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => [line.getAttribute('x1'), line.getAttribute('x2')])).toEqual([
      ['200', '200'],
      ['300', '300'],
    ]);
    for (const line of lines) {
      expect(line.getAttribute('role')).toBeNull();
      expect(line.getAttribute('tabindex')).toBeNull();
    }

    // Below the cables: the group stands before the layer of the cables in document order.
    const svg = container.querySelector('svg.canvas');
    const children = Array.from(svg?.children ?? []);
    const wallsIndex = children.indexOf(layer as Element);
    const cablesIndex = children.indexOf(container.querySelector('.cables') as Element);
    expect(wallsIndex).toBeGreaterThanOrEqual(0);
    expect(wallsIndex).toBeLessThan(cablesIndex);
  });
});

/* ------------------------------------------------------------------------------------
 * The layer of the plan: walls over the decorative rooms (D105)
 * ---------------------------------------------------------------------------------- */

/** The canvas of the app, with the plan and the lab the test hands over. */
function Harness({ lab, plan }: { lab: Lab; plan?: FloorPlan }) {
  const [state, dispatch] = useReducer(labReducer, labStateWith(lab));
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  return (
    <LanguageProvider>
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
    </LanguageProvider>
  );
}

describe('the walls of a plan are drawn over the decorative rooms (D105)', () => {
  it('puts the walls between the rooms of the plan and the cables', () => {
    const plan = {
      rooms: [{ id: 'hall', name: 'room.entrada' as const, rect: { x: 40, y: 40, width: 300, height: 200 } }],
      furniture: [],
    };
    const lab = withWalls(routerLab(), [uprightWall(200)]);
    const { container } = render(<Harness lab={lab} plan={plan} />);

    const svg = container.querySelector('svg.canvas');
    const children = Array.from(svg?.children ?? []);
    const planIndex = children.indexOf(container.querySelector('.floor-plan') as Element);
    const wallsIndex = children.indexOf(container.querySelector('.walls') as Element);
    const cablesIndex = children.indexOf(container.querySelector('.cables') as Element);

    expect(planIndex).toBeGreaterThanOrEqual(0);
    expect(wallsIndex).toBeGreaterThan(planIndex);
    expect(cablesIndex).toBeGreaterThan(wallsIndex);
  });
});
