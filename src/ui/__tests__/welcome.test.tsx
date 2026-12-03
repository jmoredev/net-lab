// @vitest-environment jsdom
/**
 * The welcome of the first visit (S88, D55): the three steps, the first challenge, the three
 * doors it offers, the Escape, and the two rules that keep it from being a nuisance — it is
 * remembered, and it never covers a case that arrived in a link.
 *
 * Every assertion goes through the dialog the student sees, against the exact wording of the
 * catalogue: the Spanish side is pinned, the English side is content.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { encodeCase } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { addDevice, createLab, type Lab } from '../../domain/lab';
import type { Result } from '../../domain/types';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { saveLab } from '../storage';
import { WELCOME_STORAGE_KEY } from '../welcome';

/** The three steps of the artboard, in the order the dialog reads them (D55). */
const STEPS: [keyof typeof ES, keyof typeof ES][] = [
  ['welcome.step1', 'welcome.step1Text'],
  ['welcome.step2', 'welcome.step2Text'],
  ['welcome.step3', 'welcome.step3Text'],
];

/** The welcome itself, or `null` when the app did not open it. */
function welcome(): HTMLElement | null {
  return screen.queryByRole('dialog', { name: ES['welcome.title'] });
}

function welcomeIn(language: typeof ES | typeof EN): HTMLElement | null {
  return screen.queryByRole('dialog', { name: language['welcome.title'] });
}

/** The first challenge the dialog announces, with the title of the first level (D55). */
function firstChallenge(language: typeof ES | typeof EN): string {
  return language['welcome.firstChallenge'].replace(
    '{title}',
    language['levels.enchufa-portatil.title'],
  );
}

/** A case link, exactly as the app writes one (S58). */
function caseLink(): string {
  const encoded = encodeCase({
    meta: { titulo: 'La red de prueba', consigna: 'Nada llega a Internet.', autor: 'Pareja 3' },
    lab: createExampleLab(),
  });
  if (!encoded.ok) throw new Error('expected the example lab to encode');
  return `#c=${encoded.payload}`;
}

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** Work of the student's own: the welcome has something to lose before entering level 1. */
function ownLab(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
}

/** The band of the level on screen, named by the catalogue (S69). */
function band(): HTMLElement | null {
  return screen.queryByRole('region', { name: ES['levels.panelTitle'] });
}

beforeEach(() => {
  // A real first visit: nothing stored at all (D55).
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('welcome: the first visit (D55)', () => {
  it('opens with the three steps and the first challenge, and focuses the way in', () => {
    render(<App />);

    const dialog = welcome();
    expect(dialog).not.toBeNull();
    const inside = within(dialog as HTMLElement);

    expect(inside.getByText(ES['welcome.lead'])).not.toBeNull();
    for (const [title, text] of STEPS) {
      expect(inside.getByText(ES[title])).not.toBeNull();
      expect(inside.getByText(ES[text])).not.toBeNull();
    }
    // The strip of the artboard: the first challenge with its declared difficulty.
    expect(inside.getByText(firstChallenge(ES))).not.toBeNull();
    expect(inside.getByText(ES['levels.difficultyEasy'])).not.toBeNull();
    // And the note that says it is not a daily interruption.
    expect(inside.getByText(ES['welcome.note'])).not.toBeNull();
    // The way in carries the initial focus, so Enter starts the walk (D55).
    expect(document.activeElement).toBe(
      inside.getByRole('button', { name: ES['welcome.startLevel1'] }),
    );
  });

  it('is remembered: once closed it does not come back on the next visit', async () => {
    const user = userEvent.setup();
    const view = render(<App />);

    await user.click(screen.getByRole('button', { name: ES['welcome.freeLab'] }));

    expect(welcome()).toBeNull();
    expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).not.toBeNull();

    view.unmount();
    render(<App />);

    expect(welcome()).toBeNull();
  });

  it('is shown when the stored value cannot be read, because it cannot be remembered either', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(() => render(<App />)).not.toThrow();
    expect(welcome()).not.toBeNull();
  });

  it('never opens when the app starts from a case link (S58)', async () => {
    window.location.hash = caseLink();

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'La red de prueba' })).not.toBeNull();
    expect(welcome()).toBeNull();
  });

  it('starts level 1 without asking when there is nothing to lose', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    render(<App />);

    await user.click(screen.getByRole('button', { name: ES['welcome.startLevel1'] }));

    expect(confirm).not.toHaveBeenCalled();
    expect(welcome()).toBeNull();
    const level = band();
    expect(level).not.toBeNull();
    expect(
      within(level as HTMLElement).getByRole('heading', {
        name: ES['levels.enchufa-portatil.title'],
      }),
    ).not.toBeNull();
    expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).not.toBeNull();
  });

  it('starts level 1 with the usual question when the lab is work of the student own', async () => {
    saveLab(ownLab());
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<App />);

    await user.click(screen.getByRole('button', { name: ES['welcome.startLevel1'] }));

    // The confirmation of entering a level, word for word, and a decline keeps everything (S68).
    expect(confirm).toHaveBeenCalledWith(ES['import.confirmReplace']);
    expect(band()).toBeNull();
    expect(welcome()).not.toBeNull();

    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: ES['welcome.startLevel1'] }));

    expect(band()).not.toBeNull();
    expect(welcome()).toBeNull();
  });

  it('opens the selector of challenges from «Ver todos los desafíos»', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: ES['welcome.seeAllLevels'] }));

    expect(welcome()).toBeNull();
    expect(screen.getByRole('dialog', { name: ES['levels.selectorTitle'] })).not.toBeNull();
    expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).not.toBeNull();
  });

  it('closes with Escape and remembers that it was seen', () => {
    render(<App />);

    const dialog = welcome();
    expect(dialog).not.toBeNull();
    fireEvent(dialog as HTMLElement, new Event('cancel', { cancelable: true }));

    expect(welcome()).toBeNull();
    expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).not.toBeNull();
  });

  it('speaks English when the app reads in English (S38, D55)', () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');

    render(<App />);

    const dialog = welcomeIn(EN);
    expect(dialog).not.toBeNull();
    const inside = within(dialog as HTMLElement);
    for (const [title, text] of STEPS) {
      expect(inside.getByText(EN[title])).not.toBeNull();
      expect(inside.getByText(EN[text])).not.toBeNull();
    }
    expect(inside.getByText(firstChallenge(EN))).not.toBeNull();
    expect(inside.getByRole('button', { name: EN['welcome.freeLab'] })).not.toBeNull();
    expect(screen.queryByText(ES['welcome.lead'])).toBeNull();
  });
});
