// @vitest-environment jsdom
/**
 * D62 (S90): the app fits a 1366×620 classroom laptop and uses the room of a 1536×730 screen.
 *
 * jsdom measures nothing, so this file checks the two things a DOM can hold: the rules the
 * browser will apply (read from the real `src/styles.css`, see `cssSheet`) and the structure
 * the rules are written against. The numbers of the rule — 1366×620, 1536×730, 1280 — are used
 * as the thresholds of the assertions, never as measurements.
 *
 * What is NOT verifiable without a browser, and therefore left to the user: that the page really
 * does not scroll, that the bar really stays in one row at 1280 px, and that the canvas really
 * takes the extra space at 1536×730. Every implication checked here is one half of that proof.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { pxIn, propertyOf, selectorsDeclaring } from './cssSheet';
import { startWithWelcomeSeen } from './storageSetup';

/** The vertical budget of a 1366×768 laptop with the browser around it (S90, D62). */
const LAPTOP = { width: 1366, height: 620 };
/** Full HD with the 125 % scaling of the classroom screens (S90, D62). */
const FULL_HD = { width: 1536, height: 730 };
/** The narrowest width of the tram, which still must not overflow sideways (D62). */
const NARROWEST = 1280;

const NOT_SCROLLING = ['auto', 'scroll'];

function declaration(selector: string, property: string): string {
  const value = propertyOf(selector, property);
  if (value === undefined) throw new Error(`${selector} declares no ${property}`);
  return value;
}

function onlyPx(value: string): number {
  const pixels = pxIn(value);
  if (pixels.length !== 1) throw new Error(`expected one px length: ${value}`);
  return pixels[0];
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the page at 1366×620 (D62.1)', () => {
  it('never scrolls: the document is pinned to the window and clipped', () => {
    for (const selector of ['html', 'body']) {
      expect(declaration(selector, 'overflow'), selector).toBe('hidden');
      expect(declaration(selector, 'height'), selector).toBe('100%');
    }
    expect(declaration('.app', 'height')).toBe('100vh');
    expect(declaration('.app', 'overflow')).toBe('hidden');
    // The three zones of the row are allowed to be shorter than their content; the panel is
    // the one that scrolls instead of the page.
    expect(declaration('.app__body', 'min-height')).toBe('0');
    expect(declaration('.panel', 'overflow-y')).toBe('auto');
  });

  it('scrolls only the panel and the frame of the plan: the shell, the body and the canvas never do', () => {
    // S118 and D98: the plan gets its own scroll — bars, wheel and touchpad — when the scaled
    // canvas does not fit, like the lateral panel. Everything else stays clipped.
    const scrolling = selectorsDeclaring('overflow-y', NOT_SCROLLING);
    for (const selector of ['.app', '.app__body', '.canvas-zone', '.canvas', 'html', 'body']) {
      expect(scrolling, selector).not.toContain(selector);
    }
    expect(scrolling).toContain('.panel');
    expect(declaration('.canvas-zone__viewport', 'overflow')).toBe('auto');
  });

  it('keeps the bar in a single row, which cannot push the page sideways', () => {
    expect(declaration('.app__header', 'flex-wrap')).toBe('nowrap');
    expect(declaration('.app__actions', 'flex-wrap')).toBe('nowrap');
    // The title is the one element that may shrink: it says everything it can and then stops.
    expect(declaration('.app__title', 'min-width')).toBe('0');
    expect(declaration('.app__title', 'white-space')).toBe('nowrap');
    // The bar's controls keep their size, so the grouping never wraps under the title.
    expect(declaration('.app__actions', 'flex')).toContain('0 0 auto');
  });

  it('draws the bar as one row: the title and the actions, nothing else', () => {
    const { container } = render(<App />);
    const header = container.querySelector('.app__header');
    expect(header).not.toBeNull();

    const children = Array.from(header?.children ?? []);
    expect(children.map((child) => child.className)).toEqual(['app__title', 'app__actions']);
    // The actions hold the challenges and the history, then the options menu, then the language.
    const actions = children[1];
    expect(actions.querySelector('.app__group')).not.toBeNull();
    expect(actions.querySelector('.app__menu')).not.toBeNull();
    expect(actions.querySelector('.lang-switch')).not.toBeNull();
  });

  it('lays the body out as the three columns the rules size', () => {
    const { container } = render(<App />);
    const body = container.querySelector('.app__body');
    const columns = Array.from(body?.children ?? []).map((child) => child.className);
    // The panel travels inside its own wrapper, which is what D62.1 lets scroll.
    expect(columns).toEqual(['palette', 'canvas-zone', 'app__panel']);
    expect(declaration('.app__body', 'display')).toBe('flex');
  });
});

describe('the room the canvas takes (D62.2)', () => {
  it('grows with the window instead of the two fixed columns', () => {
    expect(declaration('.canvas-zone', 'flex')).toContain('1 1 auto');
    // D96 and D98: the frame of the plan is the flexible item now, and the drawing inside it
    // takes its width and height from the scale, in CSS pixels, never from the sheet.
    expect(declaration('.canvas-zone__viewport', 'flex')).toContain('1 1 auto');
    expect(propertyOf('.canvas', 'width')).toBeUndefined();
    expect(propertyOf('.canvas', 'height')).toBeUndefined();
    // A flex item cannot shrink under its content unless it is told it may.
    expect(declaration('.canvas-zone', 'min-width')).toBe('0');
    expect(declaration('.canvas-zone', 'min-height')).toBe('0');
    expect(declaration('.canvas-zone__viewport', 'min-width')).toBe('0');
    expect(declaration('.canvas-zone__viewport', 'min-height')).toBe('0');
    expect(declaration('.app__body', 'flex')).toContain('1 1 auto');
  });

  it('leaves the extra width of a 1536 px screen to the canvas', () => {
    // Nothing of the row is a percentage of the window: the canvas takes what is left, so the
    // same sheet that fits 1366 uses the 170 px of a 1536 screen without a media query.
    expect(declaration('.palette', 'flex')).toContain('0 0');
    expect(declaration('.panel', 'flex')).toContain('0 0');
  });
});

describe('the width of 1280 to 1366 px (D62.3)', () => {
  it('adds up to less than the narrowest screen, so nothing spills sideways', () => {
    const palette = onlyPx(declaration('.palette', 'flex'));
    const panel = onlyPx(declaration('.panel', 'flex'));
    const zonePadding = pxIn(declaration('.canvas-zone', 'padding')).reduce(
      (total, pixels) => total + pixels,
      0,
    );
    const fixed = palette + panel + zonePadding;

    // The two columns and the padding of the canvas zone at 1280 px.
    expect(palette).toBeLessThanOrEqual(240);
    expect(panel).toBeLessThanOrEqual(380);
    expect(fixed).toBeLessThan(NARROWEST - 400);
    // And the same row still fits the wider screens, with the canvas wider than at 1366.
    expect(LAPTOP.width - fixed).toBeGreaterThanOrEqual(700);
    expect(FULL_HD.width - fixed).toBeGreaterThan(LAPTOP.width - fixed);
  });
});
