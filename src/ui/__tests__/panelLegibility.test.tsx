// @vitest-environment jsdom
/**
 * D61 (S89): the text of the panel and of the palette reads on a 15-inch laptop.
 *
 * Three rules, and the third one needs a browser to be believed:
 *   1. The section titles drop the 12 px capitals: 1rem, weight 600, normal lower case.
 *   2. The field labels measure 0.875rem or more, and the rows and the goals 0.9375rem or more.
 *   3. The buttons of the panel and of the bar are at least 40 px tall.
 *
 * jsdom paints nothing, so the sizes are read from the real `src/styles.css` (see `cssSheet`)
 * and the third rule is checked as a structure: every button the app renders in the panel or in
 * the bar carries a class whose `min-height` the sheet declares at 40 px or more, so no button
 * of those two zones can stay small by accident. What is NOT checked anywhere here is the
 * rendering: that 1rem really looks like 1rem, or that a long label really wraps inside the
 * panel. That check stays for the browser of the user.
 *
 * The «?» chip of the glossary keeps its 24 px of the approved artboard 05 (`.chip`), where the
 * 40 px rule is written for the action buttons (`.button`); it is the one button of the panel
 * the rule does not cover, and it is left as the artboard draws it.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { pxIn, pixelsOf, propertyOf, selectorsDeclaring } from './cssSheet';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The titles that used to be 12 px capitals: the palette, the panel and the level band (D61). */
const SECTION_TITLES = ['.zone__title', '.panel__subtitle', '.goals__subtitle'];

/** The labels of a field, which are the text above every input of the panel (D61). */
const FIELD_LABELS = ['.field__label'];

/** The rows and the goals of the panel, read as sentences and not as fine print (D61). */
const ROWS_AND_GOALS = [
  '.panel__row',
  '.panel__static',
  '.ports__row',
  '.cables__text',
  '.goals__item',
];

function renderApp(): User {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

/** Every button of the panel and of the bar, with a menu open so its options are measured too. */
async function panelAndBarButtons(user: User, container: HTMLElement): Promise<HTMLElement[]> {
  // A router gives the panel something to show: its rows, its «?» chips and its buttons.
  await user.click(screen.getByRole('button', { name: ES['kind.router'] }));
  await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
  return Array.from(container.querySelectorAll<HTMLElement>('.app__header button, .panel button'));
}

/** The tallest `min-height` the sheet declares for any class the element wears. */
function declaredMinHeight(element: HTMLElement): number {
  let tallest = 0;
  for (const className of Array.from(element.classList)) {
    const value = propertyOf(`.${className}`, 'min-height');
    if (value === undefined) continue;
    for (const pixels of pxIn(value)) tallest = Math.max(tallest, pixels);
  }
  return tallest;
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the section titles (D61.1)', () => {
  it('are 1rem, weight 600 and no longer in capitals', () => {
    for (const selector of SECTION_TITLES) {
      expect(pixelsOf(propertyOf(selector, 'font-size') ?? ''), selector).toBeGreaterThanOrEqual(16);
      expect(propertyOf(selector, 'font-weight'), selector).toBe('600');
      expect(propertyOf(selector, 'text-transform'), selector).toBe('none');
    }
  });

  it('no longer carry the letter spacing of the capitals', () => {
    for (const selector of SECTION_TITLES) {
      const spacing = propertyOf(selector, 'letter-spacing');
      expect(spacing === undefined || spacing === 'normal', selector).toBe(true);
    }
  });
});

describe('the text of the panel (D61.2)', () => {
  it('writes the field labels at 0.875rem or more', () => {
    for (const selector of FIELD_LABELS) {
      expect(pixelsOf(propertyOf(selector, 'font-size') ?? ''), selector).toBeGreaterThanOrEqual(14);
    }
  });

  it('writes the rows and the goals at 0.9375rem or more', () => {
    for (const selector of ROWS_AND_GOALS) {
      expect(pixelsOf(propertyOf(selector, 'font-size') ?? ''), selector).toBeGreaterThanOrEqual(15);
    }
  });
});

describe('the buttons of the panel and of the bar (D61.3)', () => {
  it('are at least 40 px tall, every one of them', async () => {
    const user = renderApp();
    const container = document.body;
    const buttons = await panelAndBarButtons(user, container);

    // The panel and the bar are both on screen, so the scan is not a scan of nothing.
    expect(buttons.length).toBeGreaterThan(10);
    const small = buttons
      .filter((button) => declaredMinHeight(button) < 40)
      .map((button) => `${button.className || button.tagName}: «${button.textContent ?? ''}»`);
    expect(small).toEqual([]);
  });

  it('declares the height on the three classes that carry the bar and the panel', () => {
    // One entry point per zone: the bar's buttons, the bar's menu and the language switch.
    for (const selector of ['.button', '.menu__item', '.lang-switch__button']) {
      const pixels = pxIn(propertyOf(selector, 'min-height') ?? '');
      expect(pixels.length, selector).toBeGreaterThan(0);
      expect(Math.min(...pixels), selector).toBeGreaterThanOrEqual(40);
    }
  });

  it('grows the «?» of the glossary too, one step away from the 24 px chip of artboard 05', () => {
    // D61 names every button of the panel, and the «?» is one of them: it is a 40 px circle.
    // The artboard draws it at 24 px, so this is the one visual value the rule overrules.
    expect(pxIn(propertyOf('.glossary__toggle', 'min-width') ?? '')).toEqual([40]);
    expect(pxIn(propertyOf('.glossary__toggle', 'min-height') ?? '')).toEqual([40]);
  });
});

describe('the palette of the artboard (D61, D45)', () => {
  it('keeps its buttons at the 48 px of the artboard, which is above the 40 px of the rule', () => {
    expect(Math.min(...pxIn(propertyOf('.palette__button', 'min-height') ?? ''))).toBeGreaterThanOrEqual(40);
  });

  it('only scrolls where the shell allows it, and never sideways', () => {
    // A regression pin: the panel is the scroll container of D62, not every zone of the app.
    expect(selectorsDeclaring('overflow-x', ['auto', 'scroll'])).toEqual([]);
  });
});
