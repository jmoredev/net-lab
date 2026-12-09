// @vitest-environment jsdom
/**
 * The band of the level and the cards of «Desafíos» (S88, S89, D58): the goals as numbered
 * steps whose state is a word on screen — «Conseguido», «Estás aquí» for the first pending
 * one, «Pendiente» for the rest — and the line «Qué vas a practicar» of each level, in the
 * band and in the card, in both languages.
 *
 * Colour and an `aria-label` are not enough: every assertion here reads the words the student
 * sees, through the text of the page.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { LEVEL_IDS, type LevelId } from '../../domain/levels';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The band of the level on screen (S69). */
function band(): HTMLElement {
  return screen.getByRole('region', { name: ES['levels.panelTitle'] });
}

/** The steps of the band, in the order the level declares its goals. */
function steps(): HTMLElement[] {
  return within(band()).getAllByRole('listitem');
}

/** The number drawn on one step, which is what makes the list a numbered walk. */
function numberOf(step: HTMLElement): string {
  return step.querySelector('.goals__step')?.textContent ?? '';
}

/** The state word of one step, as it is read on screen. */
function stateOf(step: HTMLElement): string {
  return step.querySelector('.goals__state')?.textContent ?? '';
}

/** Opens the selector of challenges from the header. */
async function openLevels(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
}

/** Opens the selector and enters one level by its title (S67, S68). */
async function enterLevel(user: User, title: string): Promise<void> {
  await openLevels(user);
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** Types a value into one field of the device panel and commits it, as a student would. */
async function fill(user: User, label: string, value: string): Promise<void> {
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, `${value}{Enter}`);
}

/** The line «Qué vas a practicar: …» of a level, resolved from the catalogue of a language. */
function learnLine(language: typeof ES | typeof EN, id: LevelId): string {
  return language['levels.learnLine'].replace(
    '{text}',
    language[`levels.${id}.learn` as keyof typeof language],
  );
}

/**
 * The sentence of the goal that holds devices in place (D71), with the names of the lab on screen
 * and the conjunction of the language, exactly as the band writes it.
 */
function staysPut(language: typeof ES | typeof EN, ...names: string[]): string {
  const joined = names.reduce((list, name) =>
    list === ''
      ? name
      : language['levels.namesJoin'].replace('{names}', list).replace('{next}', name),
  '');
  return language['levels.goalStaysPut'].replace('{names}', joined);
}

/**
 * The sentence of the goal that asks for a WiFi band (D77), with the band word of the language.
 */
function bandGoal(language: typeof ES | typeof EN, name: string, band: '2.4' | '5'): string {
  return language['levels.goalBandIs']
    .replace('{name}', name)
    .replace('{band}', language[band === '5' ? 'band.5' : 'band.24']);
}

/** The cards of the selector, in the order they are drawn, in the language on screen. */
function cards(): HTMLElement[] {
  return within(screen.getByRole('dialog'))
    .getAllByRole('button')
    .filter((button) => button.classList.contains('level-card'));
}

function cardOf(title: string): HTMLElement {
  const found = cards().find(
    (button) => button.querySelector('.level-card__title')?.textContent === title,
  );
  if (found === undefined) throw new Error(`the selector shows no card with the title ${title}`);
  return found;
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

describe('the goals of the band are numbered steps with a word (D58)', () => {
  it('numbers every goal and says «Estás aquí» only on the first pending one', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.switch-del-aula.title']);

    const list = steps();
    expect(list).toHaveLength(3);
    expect(list.map(numberOf)).toEqual(['1', '2', '3']);
    // Nothing is done yet: the first one is where the student stands, the rest are pending.
    expect(list.map(stateOf)).toEqual([
      ES['levels.goalNow'],
      ES['levels.goalPending'],
      ES['levels.goalPending'],
    ]);
    // The words are text on screen, so colour is never the only channel (S69, D58).
    expect(within(band()).getByText(ES['levels.goalNow'])).not.toBeNull();
    expect(within(band()).getAllByText(ES['levels.goalPending'])).toHaveLength(2);
    expect(within(band()).queryByText(ES['levels.goalMet'])).toBeNull();
  });

  it('moves «Estás aquí» forward as a goal is met, and marks it «Conseguido»', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.la-red-del-otro-aula.title']);
    expect(steps().map(stateOf)).toEqual([ES['levels.goalNow'], ES['levels.goalPending']]);

    // The first goal of the level is the network of the router (S74).
    selectDevice('Router');
    await fill(user, ES['field.routerLanIp'], '192.168.5.1');
    await fill(user, ES['field.dhcpStart'], '100');
    await fill(user, ES['field.dhcpEnd'], '200');

    expect(steps().map(stateOf)).toEqual([ES['levels.goalMet'], ES['levels.goalNow']]);
    // One step already done, one step where the student stands, and no step left pending.
    expect(within(band()).getAllByText(ES['levels.goalNow'])).toHaveLength(1);
    expect(within(band()).queryByText(ES['levels.goalPending'])).toBeNull();
  });
});

describe('every level says what it is practised with (D58)', () => {
  it('writes the line of the level in the band', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.lio-de-cables.title']);

    expect(within(band()).getByText(learnLine(ES, 'lio-de-cables'))).not.toBeNull();
    // The brief of S71 is still there, above the line of what is practised.
    expect(
      within(band()).getByText(ES['levels.lio-de-cables.brief']),
    ).not.toBeNull();
  });

  it('writes the line of every level in its card, in Spanish and in English', async () => {
    const user = userEvent.setup();
    render(<App />);

    await openLevels(user);

    for (const id of LEVEL_IDS) {
      expect(cardOf(ES[`levels.${id}.title` as keyof typeof ES]).textContent).toContain(
        learnLine(ES, id),
      );
    }

    // The same seventeen cards, in English, with the English line and never the Spanish one (S38).
    await user.click(screen.getByRole('button', { name: 'ENG' }));

    for (const id of LEVEL_IDS) {
      const card = cardOf(EN[`levels.${id}.title` as keyof typeof EN]);
      expect(card.textContent).toContain(learnLine(EN, id));
      expect(card.textContent).not.toContain(learnLine(ES, id));
    }
  });

  it('writes the line in the band in English too', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    await user.click(screen.getByRole('button', { name: 'ENG' }));

    const englishBand = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    expect(within(englishBand).getByText(learnLine(EN, 'enchufa-portatil'))).not.toBeNull();
    expect(within(englishBand).queryByText(learnLine(ES, 'enchufa-portatil'))).toBeNull();
  });

  /**
   * D71: the eleventh level carries a goal few other levels have, and it has to read as a sentence
   * in both languages, with the names of the lab on screen and the conjunction of each one.
   */
  it('writes the «stay where the level put them» goal in both languages (D71)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-movil-del-fondo.title']);

    // The lab is Spanish, so the two devices are the ones the level just built.
    expect(within(band()).getByText(staysPut(ES, 'Router', 'Móvil-1'))).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'ENG' }));

    const englishBand = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    expect(within(englishBand).getByText(staysPut(EN, 'Router', 'Móvil-1'))).not.toBeNull();
    expect(within(englishBand).queryByText(staysPut(ES, 'Router', 'Móvil-1'))).toBeNull();
  });

  /**
   * D77: the band goal of level 13 reads as a sentence in both languages, and it names the band
   * the level asks for — 5 GHz — while the panel writes the band of the language on screen.
   */
  it('writes the 5 GHz goal of level 13 in both languages (D77)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.mas-rapido-en-5ghz.title']);

    // The lab is Spanish, so the device wears the name the level just gave it.
    expect(within(band()).getByText(bandGoal(ES, 'Portátil-1', '5'))).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'ENG' }));

    const englishBand = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    expect(within(englishBand).getByText(bandGoal(EN, 'Portátil-1', '5'))).not.toBeNull();
    expect(within(englishBand).queryByText(bandGoal(ES, 'Portátil-1', '5'))).toBeNull();
  });
});
