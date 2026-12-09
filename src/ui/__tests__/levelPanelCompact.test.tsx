// @vitest-environment jsdom
/**
 * S114 and D95: the compact, collapsible panel of the level.
 *
 * The panel used to spend 373 px of a 745 px window on text that used half the width. D95 turns
 * it into one row of header — title, difficulty, progress, the stars of a project and two
 * buttons — with the brief behind «Ver enunciado» and the goals as chips that wrap across the
 * whole width, and lets the student fold everything to that row with «Plegar».
 *
 * jsdom paints nothing, so the heights of the decision (≤70 px folded, ≤160 px unfolded with the
 * brief closed, ≤230 px with the brief open at 1482×745 and 1280×720) are for the browser of the
 * parent and are not faked here. What is checked here is what a DOM can hold: which parts of the
 * panel are on screen, in which row they are, and what the two buttons announce with
 * `aria-expanded` and `aria-controls`.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import type { MessageKey } from '../../i18n/types';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The panel of the level on screen (S69), which D95 reorganises and never renames. */
function panel(): HTMLElement {
  return screen.getByRole('region', { name: ES['levels.panelTitle'] });
}

/** The one row the panel folds to (D95): the header and nothing else. */
function header(): HTMLElement {
  const found = panel().querySelector<HTMLElement>('.goals__header');
  if (found === null) throw new Error('the panel has no header row');
  return found;
}

/** The goals of the level, in the order the level declares them (S69, D58). */
function goalSteps(): HTMLElement[] {
  return within(panel()).queryAllByRole('listitem');
}

/** The chip of one goal, and the number and the state word it carries (D58, D95). */
function numberOf(step: HTMLElement): string {
  return step.querySelector('.goals__step')?.textContent ?? '';
}

function stateOf(step: HTMLElement): string {
  return step.querySelector('.goals__state')?.textContent ?? '';
}

/** The header sentence of how many mandatory goals are done: «2/4 objetivos» / "2/4 goals". */
function progressLine(done: number, total: number): string {
  return ES['levels.progress'].replace('{done}', String(done)).replace('{total}', String(total));
}

/** The accessible sentence of the stars, which D94 never leaves out (S112). */
function starsText(stars: number): string {
  return ES['levels.starsLabel'].replace('{stars}', String(stars));
}

/** The button of the brief, whichever of its two words it is showing. */
function briefToggle(): HTMLElement {
  return within(header()).getByRole('button', { name: new RegExp(`${ES['levels.showBrief']}|${ES['levels.hideBrief']}`) });
}

/** The button that folds the panel, whichever of its two words it is showing. */
function foldToggle(): HTMLElement {
  return within(header()).getByRole('button', { name: new RegExp(`${ES['levels.collapse']}|${ES['levels.expand']}`) });
}

/** Opens the selector of challenges from the bar and enters one level by its title (S67, S68). */
async function enterLevel(user: User, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/**
 * Level 3 asks for one laptop online: joining the WiFi of the router is the whole level, and it
 * answers on its own while the panel is folded (S69, D50, D52).
 */
async function solveLevel3(user: User): Promise<void> {
  selectDevice('Portátil-1');
  await user.click(screen.getByRole('button', { name: ES['panel.byWifi'] }));
  await user.click(screen.getByRole('button', { name: ES['action.connectWifi'] }));
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

describe('the header of the panel is one row (S114, D95)', () => {
  it('carries the title, the difficulty, the progress and the two buttons of a project', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-piso-de-estudiantes.title']);

    const row = header();
    expect(
      within(row).getByRole('heading', { name: ES['levels.el-piso-de-estudiantes.title'] }),
    ).not.toBeNull();
    // The tier always says its word, and a house says it is a project (S75, D88).
    expect(
      within(row).getByText(ES['levels.difficultyEasy']).classList.contains('difficulty-badge'),
    ).toBe(true);
    expect(within(row).getByText(ES['levels.projectTag'])).not.toBeNull();
    // How far the mandatory goals are, in one chip, and the stars with their text (D94, D95).
    expect(within(row).getByText(progressLine(0, 4))).not.toBeNull();
    expect(within(row).getByText(starsText(0))).not.toBeNull();
    expect(within(row).getByText(ES['levels.hideBrief'])).not.toBeNull();
    expect(within(row).getByText(ES['levels.collapse'])).not.toBeNull();
  });

  it('writes the progress of a classic level and nothing of the projects (D89)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.switch-del-aula.title']);

    const row = header();
    expect(within(row).getByText(progressLine(0, 3))).not.toBeNull();
    expect(within(row).getByText(ES['levels.difficultyMedium'])).not.toBeNull();
    // D89: a classic challenge has no stars, no project tag and no «Buen diseño».
    expect(within(row).queryByText(ES['levels.projectTag'])).toBeNull();
    expect(row.querySelector('.stars')).toBeNull();
    expect(within(panel()).queryByText(starsText(0))).toBeNull();
    expect(within(panel()).queryByText(ES['levels.designTitle'])).toBeNull();
    // Its goals are the ones it always had, and they keep their steps and their words.
    expect(goalSteps()).toHaveLength(3);
  });

  it('writes the header in English too (S38)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-piso-de-estudiantes.title']);
    await user.click(screen.getByRole('button', { name: 'ENG' }));

    const englishPanel = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    const row = englishPanel.querySelector<HTMLElement>('.goals__header');
    if (row === null) throw new Error('the English panel has no header row');
    const englishProgress = EN['levels.progress']
      .replace('{done}', '0')
      .replace('{total}', '4');
    expect(within(row).getByText(englishProgress)).not.toBeNull();
    expect(within(row).getByText(EN['levels.projectTag'])).not.toBeNull();
    expect(within(row).getByText(EN['levels.hideBrief'])).not.toBeNull();
    expect(within(row).getByText(EN['levels.collapse'])).not.toBeNull();
    // The English star sentence replaces the Spanish one, it does not summarise it.
    expect(within(row).queryByText(starsText(0))).toBeNull();
  });
});

describe('the brief of the level (S114, D95)', () => {
  it('starts open, closes with «Ocultar enunciado» and comes back with «Ver enunciado»', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.lio-de-cables.title']);

    // Entering a level shows the brief and what it practises (S71, D58), and the button says so.
    expect(within(panel()).getByText(ES['levels.lio-de-cables.brief'])).not.toBeNull();
    expect(
      within(panel()).getByText(
        ES['levels.learnLine'].replace('{text}', ES['levels.lio-de-cables.learn']),
      ),
    ).not.toBeNull();
    expect(briefToggle().textContent).toBe(ES['levels.hideBrief']);
    expect(briefToggle().getAttribute('aria-expanded')).toBe('true');
    // The button owns a region of the panel, which is the element that holds the two lines.
    const disclosure = document.getElementById(briefToggle().getAttribute('aria-controls') ?? '');
    expect(disclosure).not.toBeNull();
    expect(disclosure?.textContent).toContain(ES['levels.lio-de-cables.brief']);

    await user.click(briefToggle());

    expect(briefToggle().textContent).toBe(ES['levels.showBrief']);
    expect(briefToggle().getAttribute('aria-expanded')).toBe('false');
    expect(within(panel()).queryByText(ES['levels.lio-de-cables.brief'])).toBeNull();
    // Only the brief folds: the goals are still on screen, with their steps.
    expect(goalSteps()).toHaveLength(3);

    await user.click(briefToggle());

    expect(within(panel()).getByText(ES['levels.lio-de-cables.brief'])).not.toBeNull();
    expect(briefToggle().getAttribute('aria-expanded')).toBe('true');
  });
});

describe('the panel folds to its header (S114, D95)', () => {
  it('leaves the header row with «Plegar» and brings everything back with «Desplegar»', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-piso-de-estudiantes.title']);
    expect(goalSteps().length).toBeGreaterThan(0);

    await user.click(foldToggle());

    expect(foldToggle().textContent).toBe(ES['levels.expand']);
    expect(foldToggle().getAttribute('aria-expanded')).toBe('false');
    // Folded is the header only: no brief, no goals, no «Buen diseño», no banner.
    expect(within(panel()).queryByText(ES['levels.el-piso-de-estudiantes.brief'])).toBeNull();
    expect(goalSteps()).toHaveLength(0);
    expect(within(panel()).queryByText(ES['levels.designTitle'])).toBeNull();
    // The row that is left still answers the four questions of the header.
    const row = header();
    expect(
      within(row).getByRole('heading', { name: ES['levels.el-piso-de-estudiantes.title'] }),
    ).not.toBeNull();
    expect(within(row).getByText(progressLine(0, 4))).not.toBeNull();
    expect(within(row).getByText(starsText(0))).not.toBeNull();

    await user.click(foldToggle());

    expect(foldToggle().textContent).toBe(ES['levels.collapse']);
    expect(foldToggle().getAttribute('aria-expanded')).toBe('true');
    // The brief was open before folding, so unfolding brings it back open (D95).
    expect(within(panel()).getByText(ES['levels.el-piso-de-estudiantes.brief'])).not.toBeNull();
    expect(goalSteps()).toHaveLength(7);
  });

  it('still announces the level well done, and its two ways out, while it is folded (R3-001)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    await user.click(foldToggle());
    expect(goalSteps()).toHaveLength(0);
    // Nothing is done yet, so there is nothing to announce.
    expect(within(panel()).queryByRole('status')).toBeNull();

    // The student solves the level with the panel folded.
    await solveLevel3(user);

    // R3-001: folding takes the body away, never the news that the level is over, nor the two
    // ways out the panel offers.
    expect(within(panel()).getByRole('status').textContent).toBe(ES['levels.done']);
    expect(within(panel()).getByRole('button', { name: ES['levels.next'] })).not.toBeNull();
    expect(
      within(panel()).getByRole('button', { name: ES['levels.backToLevels'] }),
    ).not.toBeNull();
    // It stays folded: the notice never reopens the brief nor unfolds the panel (D95).
    expect(foldToggle().textContent).toBe(ES['levels.expand']);
    expect(foldToggle().getAttribute('aria-expanded')).toBe('false');
    expect(within(panel()).queryByText(ES['levels.wifi-sin-enganchar.brief'])).toBeNull();
    expect(goalSteps()).toHaveLength(0);
  });

  it('offers no button of the brief while it is folded, and gives it back as it was (R2-001, R3-002)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.lio-de-cables.title']);
    // The brief is closed, so unfolding has a state to restore that is not the one it starts in.
    await user.click(briefToggle());
    expect(briefToggle().getAttribute('aria-expanded')).toBe('false');

    await user.click(foldToggle());

    // R2-001 and R3-002: folded, the row offers only «Desplegar», so no button of the panel
    // announces a region that folding took off the screen.
    const tools = within(header()).getAllByRole('button');
    expect(tools.map((button) => button.textContent)).toEqual([ES['levels.expand']]);
    for (const button of tools) {
      const controls = button.getAttribute('aria-controls');
      expect(controls, button.textContent ?? '').toBeTruthy();
      expect(document.getElementById(controls ?? ''), button.textContent ?? '').not.toBeNull();
    }

    await user.click(foldToggle());

    // Unfolding gives the button back with the brief state the student left it in (D95).
    expect(briefToggle().textContent).toBe(ES['levels.showBrief']);
    expect(briefToggle().getAttribute('aria-expanded')).toBe('false');
    expect(
      document.getElementById(briefToggle().getAttribute('aria-controls') ?? ''),
    ).not.toBeNull();
    expect(within(panel()).queryByText(ES['levels.lio-de-cables.brief'])).toBeNull();
  });

  it('opens the brief again when another level is entered (S114, D95)', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.switch-del-aula.title']);
    await user.click(briefToggle());
    await user.click(foldToggle());
    expect(goalSteps()).toHaveLength(0);

    await enterLevel(user, ES['levels.lio-de-cables.title']);

    // The fold is the state of a visit, never of the progress: the new level is read from the top.
    expect(within(panel()).getByText(ES['levels.lio-de-cables.brief'])).not.toBeNull();
    expect(goalSteps()).toHaveLength(3);
    expect(briefToggle().getAttribute('aria-expanded')).toBe('true');
    expect(foldToggle().getAttribute('aria-expanded')).toBe('true');

    vi.mocked(window.confirm).mockRestore();
  });
});

describe('the goals are chips with their word (S114, D58)', () => {
  it('keeps the step, the sentence and the state of every goal, and «Estás aquí» on the first one', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.switch-del-aula.title']);

    const chips = goalSteps();
    expect(chips.map(numberOf)).toEqual(['1', '2', '3']);
    expect(chips.map(stateOf)).toEqual([
      ES['levels.goalNow'],
      ES['levels.goalPending'],
      ES['levels.goalPending'],
    ]);
    for (const chip of chips) {
      expect(chip.classList.contains('goals__item')).toBe(true);
      expect(chip.getAttribute('data-met')).toBe('false');
    }
  });

  it('separates «Buen diseño» from the mandatory goals of a project with its own title (D94)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-piso-de-estudiantes.title']);

    const design = panel().querySelector<HTMLElement>('.goals__design');
    if (design === null) throw new Error('the panel of a project has no «Buen diseño»');
    expect(within(design).getByText(ES['levels.designTitle'])).not.toBeNull();
    expect(within(design).getByText(ES['levels.designOptional'])).not.toBeNull();
    // The seven chips of the house: four mandatory and three optional.
    expect(goalSteps()).toHaveLength(7);
    expect(design.querySelectorAll('.goals__item')).toHaveLength(3);
    // The material line of the third star lives in the same zone as «Buen diseño».
    expect(within(design).getByText(ES['levels.materialNone'])).not.toBeNull();
  });
});

/** The catalogue keys D95 adds, so a missing one is a failure here and not a blank button. */
const NEW_KEYS: MessageKey[] = [
  'levels.progress',
  'levels.showBrief',
  'levels.hideBrief',
  'levels.collapse',
  'levels.expand',
];

describe('the words of the new header (D95)', () => {
  it('are in both dictionaries and never in one alone', () => {
    for (const key of NEW_KEYS) {
      expect(ES[key], key).toBeTruthy();
      expect(EN[key], key).toBeTruthy();
      expect(ES[key], key).not.toBe(EN[key]);
    }
    // The two decisions of S114 read exactly as the spec writes them.
    expect(ES['levels.showBrief']).toBe('Ver enunciado');
    expect(ES['levels.hideBrief']).toBe('Ocultar enunciado');
    expect(ES['levels.collapse']).toBe('Plegar');
    expect(ES['levels.expand']).toBe('Desplegar');
    expect(progressLine(2, 4)).toBe('2/4 objetivos');
    expect(
      EN['levels.progress'].replace('{done}', '2').replace('{total}', '4'),
    ).toBe('2/4 goals');
  });
});
