// @vitest-environment jsdom
/**
 * The dictionary of S86/S88 and D57: every analogy of `src/ui/analogies.ts`, one folded
 * `<details>` each, in the language on screen.
 *
 * The test takes its expectations from `analogies.ts` itself, so a concept added there without
 * its entry in the dictionary fails here instead of silently disappearing from the screen.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { ANALOGIES } from '../analogies';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** Opens the menu of D56 and chooses the dictionary. */
async function openDictionary(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
  await user.click(screen.getByRole('menuitem', { name: ES['dictionary.title'] }));
}

function dictionary(title: string): HTMLElement {
  return screen.getByRole('dialog', { name: title });
}

/** The entries of the dictionary, in the order they are read, in the language on screen. */
function entries(title: string): HTMLDetailsElement[] {
  return Array.from(dictionary(title).querySelectorAll('details'));
}

function summaryOf(entry: HTMLDetailsElement): string {
  return entry.querySelector('summary')?.textContent ?? '';
}

/** The folded entry whose term is `term`; the test never reaches into the data by index. */
function entryOf(title: string, term: string): HTMLDetailsElement {
  const entry = entries(title).find((candidate) => summaryOf(candidate) === term);
  if (entry === undefined) throw new Error(`the dictionary has no «${term}» entry`);
  return entry;
}

/** The items of the two lists of an entry, as they are read on screen. */
function itemsOf(list: HTMLElement): string[] {
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '');
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

describe('the dictionary of the menu (D57)', () => {
  it('lists every analogy of the app, one folded entry each', async () => {
    const user = userEvent.setup();
    render(<App />);

    await openDictionary(user);

    const concepts = Object.values(ANALOGIES.es);
    const list = entries(ES['dictionary.title']);
    expect(list).toHaveLength(concepts.length);
    // Every concept, in the order `analogies.ts` reads them, and nothing else.
    expect(list.map(summaryOf)).toEqual(concepts.map((concept) => concept.term));
    // Nothing is given away before the student asks for it.
    expect(list.every((entry) => !entry.open)).toBe(true);
    expect(
      within(dictionary(ES['dictionary.title'])).queryByText(ANALOGIES.es.dhcp.explanation),
    ).toBeNull();
  });

  it('opens one entry to its explanation and its analogy, and folds it back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openDictionary(user);

    const dhcp = entries(ES['dictionary.title']).find(
      (entry) => summaryOf(entry) === ANALOGIES.es.dhcp.term,
    );
    if (dhcp === undefined) throw new Error('the dictionary has no DHCP entry');
    await user.click(within(dhcp).getByText(ANALOGIES.es.dhcp.term));

    expect(dhcp.open).toBe(true);
    const opened = within(dictionary(ES['dictionary.title']));
    expect(opened.getByText(ANALOGIES.es.dhcp.explanation)).not.toBeNull();
    expect(opened.getByText(ANALOGIES.es.dhcp.analogy)).not.toBeNull();

    // A second press folds it again: the text leaves the document, it is not merely hidden.
    await user.click(within(dhcp).getByText(ANALOGIES.es.dhcp.term));

    expect(dhcp.open).toBe(false);
    expect(opened.queryByText(ANALOGIES.es.dhcp.explanation)).toBeNull();
  });

  it('reads the four WiFi ideas of D74 right after WiFi, in that order', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openDictionary(user);

    const terms = entries(ES['dictionary.title']).map(summaryOf);
    const wifi = terms.indexOf(ANALOGIES.es.wifi.term);
    expect(wifi).toBeGreaterThanOrEqual(0);
    expect(terms.slice(wifi + 1, wifi + 5)).toEqual([
      'Banda de 2,4 GHz',
      'Banda de 5 GHz',
      'Cobertura WiFi',
      'Repetidor WiFi',
    ]);
  });

  it('shows the advantages and the disadvantages of a band as two titled lists (D73)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openDictionary(user);

    for (const key of ['band24', 'band5'] as const) {
      const entry = entryOf(ES['dictionary.title'], ANALOGIES.es[key].term);
      await user.click(within(entry).getByText(ANALOGIES.es[key].term));

      const opened = within(entry);
      expect(opened.getByText(ES['analogy.pros'])).toBeTruthy();
      expect(opened.getByText(ES['analogy.cons'])).toBeTruthy();

      const lists = opened.getAllByRole('list');
      expect(lists).toHaveLength(2);
      expect(itemsOf(lists[0])).toEqual(ANALOGIES.es[key].pros);
      expect(itemsOf(lists[1])).toEqual(ANALOGIES.es[key].cons);
    }
  });

  it('draws an entry without pros and cons exactly as before, with no lists at all', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openDictionary(user);

    const entry = entryOf(ES['dictionary.title'], ANALOGIES.es.dhcp.term);
    await user.click(within(entry).getByText(ANALOGIES.es.dhcp.term));

    const opened = within(entry);
    expect(opened.getByText(ANALOGIES.es.dhcp.explanation)).toBeTruthy();
    expect(opened.getByText(ANALOGIES.es.dhcp.analogy)).toBeTruthy();
    expect(opened.queryByRole('list')).toBeNull();
    expect(opened.queryByText(ES['analogy.pros'])).toBeNull();
    expect(opened.queryByText(ES['analogy.cons'])).toBeNull();
  });

  it('reads in the language on screen, never in the other one (S38)', async () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: EN['header.moreOptions'] }));
    await user.click(screen.getByRole('menuitem', { name: EN['dictionary.title'] }));

    const opened = within(dictionary(EN['dictionary.title']));
    const list = entries(EN['dictionary.title']);
    expect(list.map(summaryOf)).toEqual(Object.values(ANALOGIES.en).map((concept) => concept.term));

    const wifi = list.find((entry) => summaryOf(entry) === ANALOGIES.en.wifi.term);
    if (wifi === undefined) throw new Error('the dictionary has no WiFi entry');
    await user.click(within(wifi).getByText(ANALOGIES.en.wifi.term));

    expect(opened.getByText(ANALOGIES.en.wifi.explanation)).not.toBeNull();
    expect(opened.getByText(ANALOGIES.en.wifi.analogy)).not.toBeNull();
    expect(opened.queryByText(ANALOGIES.es.wifi.explanation)).toBeNull();
  });
});
