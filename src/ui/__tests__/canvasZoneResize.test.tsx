// @vitest-environment jsdom
/**
 * R3-001: the room of the canvas zone changes without the window changing.
 *
 * «Ajustar» and the hand of D98 were both derived from the `resize` of the window, so anything
 * that resized the zone on its own left them stale: the level strip of the README spans the whole
 * width above the body, and folding it — or opening and closing its brief — gives the canvas more
 * or less height with no window event at all. From then on the plan either kept a scale it no
 * longer fitted in, or the hand stayed disabled while nothing scrolled / enabled while
 * everything fitted, and it did not switch itself off when the plan stopped overflowing.
 *
 * jsdom paints nothing and has no `ResizeObserver`, so `resizeObserver.ts` fakes the one a
 * browser has and `canvasFrame` fakes the room. What is checked here is the path D96, D98 and
 * D100 take when the zone alone changes, never how the page looks.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';
import { installCanvasLayout, restoreCanvasLayout, setCanvasZone } from './canvasFrame';
import {
  installResizeObserver,
  isObserved,
  notifyRoomChanged,
  restoreResizeObserver,
} from './resizeObserver';

type User = ReturnType<typeof userEvent.setup>;

beforeAll(() => {
  installCanvasLayout();
  installResizeObserver();
});

afterAll(() => {
  restoreResizeObserver();
  restoreCanvasLayout();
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

function zoomButton(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

/** The hand of D98, disabled while there is nothing to move. */
function handButton(): HTMLButtonElement {
  return zoomButton(ES['canvas.pan']);
}

/** The percentage on screen, read from the live region of the D97 group. */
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

/**
 * The zone changes size with no window event: what folding the level strip, opening its brief or
 * any other neighbour does to the room of the canvas. `act` is the microtask a browser gives the
 * application between the report of the observer and the paint, which a test has to state.
 */
function theZoneChanges(size: { width: number; height: number }): void {
  setCanvasZone(size);
  act(() => {
    notifyRoomChanged();
  });
}

/* ------------------------------------------------------------------------------------
 * D100: «Ajustar» follows the room of the zone
 * ---------------------------------------------------------------------------------- */

describe('«Ajustar» follows the room of the canvas zone (R3-001, D100)', () => {
  it('re-fits when the zone changes size without the window', () => {
    setCanvasZone({ width: 900, height: 600 });
    const { container } = renderApp();
    expect(percentOnScreen()).toBe('72 %');
    expect(isObserved(viewportOf(container))).toBe(true);

    // The level strip folds away and nothing else does anything: the plan fits at 100 %.
    theZoneChanges({ width: 1240, height: 800 });
    expect(percentOnScreen()).toBe('100 %');

    // And back, with the strip unfolded and its brief open.
    theZoneChanges({ width: 700, height: 430 });
    expect(percentOnScreen()).toBe('60 %');
  });

  it('keeps the scale the student chose, whatever the zone does', async () => {
    setCanvasZone({ width: 900, height: 600 });
    const { user, container } = renderApp();
    await user.click(zoomButton(ES['canvas.zoomIn']));
    expect(percentOnScreen()).toBe('75 %');

    theZoneChanges({ width: 1240, height: 800 });
    expect(percentOnScreen()).toBe('75 %');
    theZoneChanges({ width: 700, height: 430 });
    expect(percentOnScreen()).toBe('75 %');
    // The chosen scale is kept, and the zone is still watched: the hand of D98 needs the room.
    expect(isObserved(viewportOf(container))).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------
 * D98: the hand follows the room of the zone
 * ---------------------------------------------------------------------------------- */

describe('the hand follows the room of the canvas zone (R3-001, D98)', () => {
  it('is enabled only while the plan overflows the room it has now', async () => {
    setCanvasZone({ width: 1240, height: 800 });
    const { user, container } = renderApp();
    // A scale the student chose, so no re-fit gets in the way of the hand: at 90 % the plan fits.
    await user.click(zoomButton(ES['canvas.zoomOut']));
    expect(percentOnScreen()).toBe('90 %');
    expect(handButton().disabled).toBe(true);

    // The strip unfolds and its brief opens: the plan is bigger than the zone now.
    theZoneChanges({ width: 700, height: 430 });
    expect(percentOnScreen()).toBe('90 %');
    expect(handButton().disabled).toBe(false);
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');
    expect(viewportOf(container).className).toContain('canvas-zone__viewport--hand');

    // The strip folds back: the plan fits again, so the hand is disabled and switches itself off.
    theZoneChanges({ width: 1240, height: 800 });
    expect(percentOnScreen()).toBe('90 %');
    expect(handButton().disabled).toBe(true);
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
    expect(viewportOf(container).className).not.toContain('canvas-zone__viewport--hand');
  });

  it('updates the hand of D98 after a re-fit of «Ajustar»', async () => {
    setCanvasZone({ width: 700, height: 430 });
    const { user, container } = renderApp();
    expect(percentOnScreen()).toBe('60 %');
    expect(handButton().disabled).toBe(false);
    await user.click(handButton());
    expect(handButton().getAttribute('aria-pressed')).toBe('true');

    // The fold of the level strip, with the window untouched: the plan fits and the hand lets go.
    theZoneChanges({ width: 1240, height: 800 });
    expect(percentOnScreen()).toBe('100 %');
    expect(handButton().getAttribute('aria-pressed')).toBe('false');
    expect(handButton().disabled).toBe(true);
    expect(viewportOf(container).className).not.toContain('canvas-zone__viewport--hand');
  });
});

/* ------------------------------------------------------------------------------------
 * The level strip above the body is what changes the zone in the application
 * ---------------------------------------------------------------------------------- */

describe('folding the level panel reaches the canvas (R3-001)', () => {
  it('re-fits through the zone of a level, and keeps watching that same viewport', async () => {
    setCanvasZone({ width: 900, height: 600 });
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.switch-del-aula.title']) }),
    );
    expect(percentOnScreen()).toBe('72 %');

    // «Plegar» leaves the header row of the panel, which spans the whole width above the body.
    // jsdom paints nothing, so the height it gives back is stated by the fake; the observation
    // itself is real: the viewport still on screen after the fold is the one being watched.
    await user.click(screen.getByRole('button', { name: ES['levels.collapse'] }));
    const panel = screen.getByRole('region', { name: ES['levels.panelTitle'] });
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0);
    expect(isObserved(viewportOf(container))).toBe(true);

    theZoneChanges({ width: 1240, height: 800 });
    expect(percentOnScreen()).toBe('100 %');
  });
});
