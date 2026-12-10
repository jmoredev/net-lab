// @vitest-environment jsdom
/**
 * The level selector (S67, S68): the seventeen levels as a grid with no locks, the marks of the
 * progress store, and the entry that asks before replacing work of the student's own.
 *
 * jsdom implements no `showModal`, so the component's fallback is what runs here — the same
 * situation the import and export dialogs are tested in.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createExampleLab } from '../../domain/example';
import { levelsIn } from '../../domain/levels';

/** The seventeen levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();
import { addDevice, createLab, type Lab } from '../../domain/lab';
import type { Result } from '../../domain/types';
import { ES } from '../../i18n/es';
import { EN } from '../../i18n/en';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import type { UiKey } from '../../i18n/types';
import { LevelsDialog, levelTextKey } from '../components/LevelsDialog';
import { emptyLevelProgress, type LevelProgress } from '../levelProgress';
import { pixelsOf, propertyOf } from './cssSheet';

/**
 * Compile-time only: this function is never called. `@ts-expect-error` fails `tsc` the moment
 * `levelTextKey` accepts an arbitrary string again, which is the whole point of R2-004: a new
 * level without catalogue keys has to fail to compile instead of rendering the raw key.
 */
export function levelTextKeyIsTyped(): void {
  // @ts-expect-error a string that is not one of the ten level ids has no catalogue key
  levelTextKey('no-such-level', 'title');
}

/**
 * The seventeen titles of S72, S74, D71 and D75, then the five houses of D87 and D109, in order.
 */
const TITLES = [
  ES['levels.enchufa-portatil.title'],
  ES['levels.falta-cable-internet.title'],
  ES['levels.wifi-sin-enganchar.title'],
  ES['levels.switch-del-aula.title'],
  ES['levels.ip-puesta-a-mano.title'],
  ES['levels.lio-de-cables.title'],
  ES['levels.monta-el-aula.title'],
  ES['levels.reparto-de-direcciones.title'],
  ES['levels.la-red-del-otro-aula.title'],
  ES['levels.el-aula-rotulada.title'],
  ES['levels.el-movil-del-fondo.title'],
  ES['levels.la-wifi-apagada.title'],
  ES['levels.mas-rapido-en-5ghz.title'],
  ES['levels.dos-con-la-misma-ip.title'],
  ES['levels.el-repetidor-mal-puesto.title'],
  ES['levels.se-acabaron-las-direcciones.title'],
  ES['levels.la-casa-con-tres-averias.title'],
  ES['levels.el-piso-de-estudiantes.title'],
  ES['levels.la-casa-familiar.title'],
  ES['levels.la-casa-con-oficina.title'],
  ES['levels.la-casa-de-los-abuelos.title'],
  ES['levels.el-piso-compartido.title'],
];

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** Work of the student's own: entering a level would replace it (S68, S55). */
function ownLab(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
}

function renderDialog(
  lab: Lab = createLab(),
  progress: LevelProgress = emptyLevelProgress(),
  lang: 'es' | 'en' = 'es',
) {
  const onEnter = vi.fn();
  const onClose = vi.fn();
  // The language of the provider comes from storage (S39), so it is chosen before rendering.
  if (lang === 'en') window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
  const view = (open: boolean) => (
    <LanguageProvider>
      <LevelsDialog open={open} lab={lab} progress={progress} onClose={onClose} onEnter={onEnter} />
    </LanguageProvider>
  );
  const result = render(view(true));
  return { onEnter, onClose, setOpen: (open: boolean) => result.rerender(view(open)) };
}

/** The level cards, in the order the dialog rendered them. */
function cards(): HTMLElement[] {
  return within(screen.getByRole('dialog'))
    .getAllByRole('button')
    .filter((button) => button.classList.contains('level-card'));
}

function cardOf(title: string): HTMLElement {
  const found = cards().find(
    (button) => button.querySelector('.level-card__title')?.textContent === title,
  );
  if (found === undefined) throw new Error(`the dialog has no card titled ${title}`);
  return found;
}

/** The difficulty badge of a card: the word and the colour of S75. */
function badgeOf(card: HTMLElement): HTMLElement {
  const badge = card.querySelector<HTMLElement>('.difficulty-badge');
  if (badge === null) throw new Error('the card has no difficulty badge');
  return badge;
}

/** The catalogue word of each difficulty, which is the text of every badge (S71, S75). */
const DIFFICULTY_WORD: Record<string, string> = {
  easy: ES['levels.difficultyEasy'],
  medium: ES['levels.difficultyMedium'],
  hard: ES['levels.difficultyHard'],
};

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LevelsDialog: the seventeen levels, never locked (S67, S74)', () => {
  it('renders nothing while it is closed', () => {
    const { setOpen } = renderDialog();
    expect(screen.queryByRole('dialog')).not.toBeNull();

    setOpen(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists the twenty-two levels in order, one card each, with the numbers of the data', () => {
    renderDialog();

    expect(cards().map((button) => button.querySelector('.level-card__title')?.textContent)).toEqual(
      TITLES,
    );
    expect(cards().map((button) => button.querySelector('.level-card__order')?.textContent)).toEqual(
      [
        '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17',
        '18', '19', '20', '21', '22',
      ],
    );
    // Exactly the twenty-two levels of the domain, no more and no fewer.
    expect(cards()).toHaveLength(LEVELS.length);
    expect(TITLES).toHaveLength(22);
  });

  it('keeps every card enabled, even with the whole progress completed', () => {
    renderDialog(createLab(), {
      superados: LEVELS.map((level) => level.id),
      ultimo: LEVELS[LEVELS.length - 1].id,
    });

    for (const button of cards()) {
      expect((button as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it('names the dialog with its title and says the jump is free', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).not.toBeNull();
    expect(document.getElementById(labelledBy ?? '')?.textContent).toBe(ES['levels.selectorTitle']);
    expect(screen.getByText(ES['levels.selectorHint'])).not.toBeNull();
  });

  it('opens with the focus on the first level (S63)', () => {
    renderDialog();
    expect(document.activeElement).toBe(cards()[0]);
  });
});

describe('LevelsDialog: completed and last-visited marks (S66, S68)', () => {
  it('marks the completed levels and where the student left off', () => {
    renderDialog(createLab(), {
      superados: ['enchufa-portatil', 'falta-cable-internet'],
      ultimo: 'falta-cable-internet',
    });

    const first = cardOf(ES['levels.enchufa-portatil.title']);
    const second = cardOf(ES['levels.falta-cable-internet.title']);
    const third = cardOf(ES['levels.wifi-sin-enganchar.title']);

    expect(within(first).getByText(ES['levels.completedBadge'])).not.toBeNull();
    expect(within(first).queryByText(ES['levels.resume'])).toBeNull();

    expect(within(second).getByText(ES['levels.completedBadge'])).not.toBeNull();
    expect(within(second).getByText(ES['levels.resume'])).not.toBeNull();

    expect(within(third).queryByText(ES['levels.completedBadge'])).toBeNull();
    expect(within(third).queryByText(ES['levels.resume'])).toBeNull();
  });

  it('shows no mark at all where nothing was completed nor opened', () => {
    renderDialog();

    expect(screen.queryByText(ES['levels.completedBadge'])).toBeNull();
    expect(screen.queryByText(ES['levels.resume'])).toBeNull();
  });
});

describe('LevelsDialog: the catalogue keys of a level are typed (S71, R2-004)', () => {
  it('resolves the title and the brief of every level from the catalogue', () => {
    for (const level of LEVELS) {
      for (const part of ['title', 'brief'] as const) {
        const key = levelTextKey(level.id, part);
        // The convention `levels.<id>.<part>` is what the catalogues carry, and the type says
        // so: every one of these keys is a `UiKey` and every `UiKey` exists in both languages.
        expect(key, level.id).toBe(`levels.${level.id}.${part}`);
        expect(ES[key], key).not.toBe(key);
        expect(ES[key].length, key).toBeGreaterThan(0);
      }
    }
  });

  it('writes the catalogue title on the card, never the raw key (S71)', () => {
    renderDialog();

    for (const level of LEVELS) {
      const title = cardOf(ES[`levels.${level.id}.title` as UiKey]).querySelector(
        '.level-card__title',
      );
      expect(title?.textContent, level.id).not.toContain('levels.');
    }
  });
});

describe('LevelsDialog: the declared difficulty (S75)', () => {
  it('shows the word and the colour of the difficulty on one card of each tier', () => {
    renderDialog();

    const expected: [string, string, string][] = [
      [ES['levels.enchufa-portatil.title'], ES['levels.difficultyEasy'], 'easy'],
      [ES['levels.switch-del-aula.title'], ES['levels.difficultyMedium'], 'medium'],
      [ES['levels.ip-puesta-a-mano.title'], ES['levels.difficultyHard'], 'hard'],
    ];

    for (const [title, word, colour] of expected) {
      const badge = badgeOf(cardOf(title));
      // The word always travels as text; the colour is reinforcement, never the only channel.
      expect(badge.textContent).toBe(word);
      expect(badge.classList.contains(`difficulty-badge--${colour}`)).toBe(true);
    }
  });

  it('gives all twenty-one cards the difficulty their data declares', () => {
    renderDialog();

    expect(cards()).toHaveLength(LEVELS.length);
    for (const level of LEVELS) {
      const badge = badgeOf(cardOf(ES[`levels.${level.id}.title` as UiKey]));
      expect(badge.textContent, level.id).toBe(DIFFICULTY_WORD[level.difficulty]);
      expect(badge.classList.contains(`difficulty-badge--${level.difficulty}`), level.id).toBe(true);
    }
  });
});

describe('LevelsDialog: entering a level (S68)', () => {
  it('enters straight away when there is nothing to lose', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    const { onEnter } = renderDialog();

    await user.click(cardOf(ES['levels.wifi-sin-enganchar.title']));

    expect(confirm).not.toHaveBeenCalled();
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(onEnter.mock.calls[0][0].id).toBe('wifi-sin-enganchar');
  });

  it('stays in the dialog when the student declines to replace their lab', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { onEnter } = renderDialog(ownLab());

    await user.click(cardOf(ES['levels.enchufa-portatil.title']));

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith(ES['import.confirmReplace']);
    expect(onEnter).not.toHaveBeenCalled();
    // The selector is still open, so another level is one click away.
    expect(screen.getByRole('dialog')).not.toBeNull();
    expect(cards()).toHaveLength(LEVELS.length);
  });

  it('enters the level once the student accepts the replacement', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { onEnter } = renderDialog(ownLab());

    await user.click(cardOf(ES['levels.enchufa-portatil.title']));

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(onEnter.mock.calls[0][0].id).toBe('enchufa-portatil');
  });

  it('does not ask when the lab on screen is still the example (S55)', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { onEnter } = renderDialog(createExampleLab());

    await user.click(cardOf(ES['levels.enchufa-portatil.title']));

    expect(confirm).not.toHaveBeenCalled();
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});

/**
 * The filter of S102 and D81: four exclusive buttons above the grid, each with the word of its
tier and the number of levels it shows, the counts taken from the data of the domain so a level
added later cannot leave them behind.
 */
describe('LevelsDialog: the difficulty filter (S102, D81)', () => {
  /**
   * How many levels of the domain declare each tier — 7 easy, 9 medium and 6 hard, because the
   * five houses of S109 and D109 count with the tier they declare (D87) — and how many are
   * projects.
   */
  const COUNT = {
    easy: LEVELS.filter((level) => level.difficulty === 'easy').length,
    medium: LEVELS.filter((level) => level.difficulty === 'medium').length,
    hard: LEVELS.filter((level) => level.difficulty === 'hard').length,
    project: LEVELS.filter((level) => level.category === 'project').length,
  };

  /** The buttons of the filter, in the order of D81 and D88, with the text each one has to carry. */
  const FILTER_TEXT = [
    `${ES['levels.filterAll']} (${LEVELS.length})`,
    `${ES['levels.difficultyEasy']} (${COUNT.easy})`,
    `${ES['levels.difficultyMedium']} (${COUNT.medium})`,
    `${ES['levels.difficultyHard']} (${COUNT.hard})`,
    `${ES['levels.filterProjects']} (${COUNT.project})`,
  ];

  /** The group that holds the four buttons of the filter, named as D81 asks. */
  function filterGroup(name: string = ES['levels.filterLabel']): HTMLElement {
    return screen.getByRole('group', { name });
  }

  /** The five filter buttons, in the order of the group. */
  function filterButtons(name: string = ES['levels.filterLabel']): HTMLElement[] {
    return within(filterGroup(name)).getAllByRole('button');
  }

  /** One filter button by the text it writes, which is its word and its count. */
  function filterButton(text: string, name: string = ES['levels.filterLabel']): HTMLElement {
    const found = filterButtons(name).find((button) => button.textContent === text);
    if (found === undefined) throw new Error(`the filter has no «${text}» button`);
    return found;
  }

  it('offers the five buttons with their counts, in the order «Todos», Fácil, Medio, Difícil, Proyectos', () => {
    renderDialog();

    expect(filterButtons().map((button) => button.textContent)).toEqual(FILTER_TEXT);
    // Real buttons, so Tab reaches them and Enter and Space press them.
    for (const button of filterButtons()) {
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect((button as HTMLButtonElement).disabled).toBe(false);
    }
    // A classroom target of 40 px, the same as every action of the shell (S90, D61).
    const minHeight = propertyOf('.filter__button', 'min-height');
    expect(minHeight).toBe('40px');
    expect(pixelsOf(minHeight ?? '')).toBe(40);
  });

  it('carries the colour of its difficulty, and the neutral one on «Todos» (S75, D81)', () => {
    renderDialog();

    const colours: [string, string][] = [
      [FILTER_TEXT[0], 'filter__button--all'],
      [FILTER_TEXT[1], 'filter__button--easy'],
      [FILTER_TEXT[2], 'filter__button--medium'],
      [FILTER_TEXT[3], 'filter__button--hard'],
      [FILTER_TEXT[4], 'filter__button--project'],
    ];
    for (const [text, modifier] of colours) {
      expect(filterButton(text).classList.contains(modifier), text).toBe(true);
    }
    // The colour of each tier is the variable the badge already uses, declared once.
    expect(propertyOf('.filter__button--easy', 'color')).toBe('var(--level-easy)');
    expect(propertyOf('.filter__button--medium', 'color')).toBe('var(--level-medium)');
    expect(propertyOf('.filter__button--hard', 'color')).toBe('var(--level-hard)');
    // D88: the projects have a colour of their own, and it is none of the three difficulties.
    expect(propertyOf('.filter__button--project', 'color')).toBe('var(--level-project)');
    for (const tier of ['--level-easy', '--level-medium', '--level-hard']) {
      expect(propertyOf('.filter__button--project', 'color')).not.toBe(`var(${tier})`);
    }
    // «Todos» is neutral: it takes the colour of the text, never one of the three tiers.
    const all = propertyOf('.filter__button--all', 'color');
    expect(all).toBe('var(--text)');
  });

  it('starts on «Todos», pressed, with the twenty-two cards on screen', () => {
    renderDialog();

    const [all, easy, medium, hard] = filterButtons();
    expect(all.getAttribute('aria-pressed')).toBe('true');
    for (const button of [easy, medium, hard]) {
      expect(button.getAttribute('aria-pressed')).toBe('false');
    }
    expect(filterButtons()[4].getAttribute('aria-pressed')).toBe('false');
    expect(cards()).toHaveLength(LEVELS.length);
  });

  it('keeps only the seven easy levels, with the numbers they had before (S102)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(FILTER_TEXT[1]));

    const easy = LEVELS.filter((level) => level.difficulty === 'easy').sort(
      (a, b) => a.order - b.order,
    );
    expect(cards().map((card) => card.querySelector('.level-card__order')?.textContent)).toEqual(
      easy.map((level) => String(level.order)),
    );
    expect(cards().map((card) => card.querySelector('.level-card__title')?.textContent)).toEqual(
      easy.map((level) => ES[`levels.${level.id}.title` as UiKey]),
    );
    expect(cards()).toHaveLength(COUNT.easy);
    expect(COUNT.easy).toBe(7);
    // Every card on screen carries the badge of the tier the filter asks for.
    for (const card of cards()) expect(badgeOf(card).textContent).toBe(ES['levels.difficultyEasy']);
    // D88: the easy filter covers the whole catalogue, the easy house included.
    expect(cards().map((card) => card.querySelector('.level-card__order')?.textContent)).toContain('18');
  });

  it('keeps only the nine medium levels, with the numbers they had before', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(FILTER_TEXT[2]));

    const medium = LEVELS.filter((level) => level.difficulty === 'medium').sort(
      (a, b) => a.order - b.order,
    );
    expect(cards().map((card) => card.querySelector('.level-card__order')?.textContent)).toEqual(
      medium.map((level) => String(level.order)),
    );
    expect(cards()).toHaveLength(COUNT.medium);
    expect(COUNT.medium).toBe(9);
  });

  it('keeps only the six hard levels, with the numbers they had before', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(FILTER_TEXT[3]));

    const hard = LEVELS.filter((level) => level.difficulty === 'hard').sort(
      (a, b) => a.order - b.order,
    );
    expect(cards().map((card) => card.querySelector('.level-card__order')?.textContent)).toEqual(
      hard.map((level) => String(level.order)),
    );
    expect(cards()).toHaveLength(COUNT.hard);
    expect(COUNT.hard).toBe(6);
  });

  it('moves aria-pressed with the choice, one pressed at a time (D81)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(FILTER_TEXT[2]));
    expect(filterButtons().map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
    ]);

    // Back to the whole list: every card returns, in the order of the data.
    await user.click(filterButton(FILTER_TEXT[0]));
    expect(filterButtons().map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(cards()).toHaveLength(LEVELS.length);
  });

  it('presses the buttons with the keyboard, as any other button (D81)', async () => {
    const user = userEvent.setup();
    renderDialog();

    filterButton(FILTER_TEXT[1]).focus();
    await user.keyboard('{Enter}');
    expect(cards()).toHaveLength(COUNT.easy);

    filterButton(FILTER_TEXT[3]).focus();
    await user.keyboard(' ');
    expect(cards()).toHaveLength(COUNT.hard);
    expect(filterButton(FILTER_TEXT[3]).getAttribute('aria-pressed')).toBe('true');
  });

  it('goes back to «Todos» every time the dialog opens, and remembers nothing (D81)', async () => {
    const user = userEvent.setup();
    const stored = Object.keys(window.localStorage).sort();
    const { setOpen } = renderDialog();

    await user.click(filterButton(FILTER_TEXT[3]));
    expect(cards()).toHaveLength(COUNT.hard);

    setOpen(false);
    setOpen(true);

    expect(filterButton(FILTER_TEXT[0]).getAttribute('aria-pressed')).toBe('true');
    expect(filterButton(FILTER_TEXT[3]).getAttribute('aria-pressed')).toBe('false');
    expect(cards()).toHaveLength(LEVELS.length);
    // Nothing about the filter outlives the dialog: not one key of the storage was written.
    expect(Object.keys(window.localStorage).sort()).toEqual(stored);
  });

  it('keeps the marks of the progress on the filtered cards (S66)', async () => {
    const user = userEvent.setup();
    renderDialog(createLab(), { superados: ['enchufa-portatil'], ultimo: 'wifi-sin-enganchar' });

    await user.click(filterButton(FILTER_TEXT[1]));

    const done = cardOf(ES['levels.enchufa-portatil.title']);
    const last = cardOf(ES['levels.wifi-sin-enganchar.title']);
    expect(within(done).getByText(ES['levels.completedBadge'])).not.toBeNull();
    // «Seguir por aquí» is still on the level the student left off, filtered or not.
    expect(within(last).getByText(ES['levels.resume'])).not.toBeNull();
  });

  it('enters a level from the filtered list exactly as before (S68)', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    const { onEnter } = renderDialog();

    await user.click(filterButton(FILTER_TEXT[3]));
    await user.click(cardOf(ES['levels.la-casa-con-tres-averias.title']));

    expect(confirm).not.toHaveBeenCalled();
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(onEnter.mock.calls[0][0].id).toBe('la-casa-con-tres-averias');
  });

  it('breaks nothing when the focused card disappears behind the filter (D81)', async () => {
    const user = userEvent.setup();
    renderDialog();

    const hard = cardOf(ES['levels.ip-puesta-a-mano.title']);
    hard.focus();
    expect(document.activeElement).toBe(hard);

    await user.click(filterButton(FILTER_TEXT[1]));

    // The card is gone, the dialog is alive and another card takes an ordinary click.
    expect(screen.queryByText(ES['levels.ip-puesta-a-mano.title'])).toBeNull();
    await user.click(cardOf(ES['levels.enchufa-portatil.title']));
    expect(screen.getByRole('dialog')).not.toBeNull();
  });

  it('names the group and writes the words of each tier in English too (S42)', () => {
    renderDialog(createLab(), emptyLevelProgress(), 'en');

    expect(filterButtons(EN['levels.filterLabel']).map((button) => button.textContent)).toEqual([
      `${EN['levels.filterAll']} (${LEVELS.length})`,
      `${EN['levels.difficultyEasy']} (${COUNT.easy})`,
      `${EN['levels.difficultyMedium']} (${COUNT.medium})`,
      `${EN['levels.difficultyHard']} (${COUNT.hard})`,
      `${EN['levels.filterProjects']} (${COUNT.project})`,
    ]);
  });

  it('filters through the English words too', async () => {
    const user = userEvent.setup();
    renderDialog(createLab(), emptyLevelProgress(), 'en');

    await user.click(filterButton(`${EN['levels.difficultyHard']} (${COUNT.hard})`, EN['levels.filterLabel']));

    expect(cards()).toHaveLength(COUNT.hard);
    expect(
      filterButton(`${EN['levels.difficultyHard']} (${COUNT.hard})`, EN['levels.filterLabel']).getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');
  });
});

/**
 * D88: the fifth button of the filter, «Proyectos (5)». It carries a colour of its own, it shows
 * only the five houses of S109 and D109, and the three difficulty buttons keep filtering the whole
 * catalogue — projects included — over the tier each level declares. A project card wears the
 * «Proyecto» tag next to the difficulty badge, so the two facts never merge into one.
 */
describe('LevelsDialog: the «Proyectos» filter (D88)', () => {
  const PROJECTS = LEVELS.filter((level) => level.category === 'project').sort(
    (a, b) => a.order - b.order,
  );
  const PROJECT_TEXT = `${ES['levels.filterProjects']} (${PROJECTS.length})`;

  /** The five filter buttons, in the order of the group. */
  function filterButtons(name: string = ES['levels.filterLabel']): HTMLElement[] {
    return within(screen.getByRole('group', { name })).getAllByRole('button');
  }

  function filterButton(text: string, name: string = ES['levels.filterLabel']): HTMLElement {
    const found = filterButtons(name).find((button) => button.textContent === text);
    if (found === undefined) throw new Error(`the filter has no «${text}» button`);
    return found;
  }

  /** The «Proyecto» tag of a card, or `null` when the card is a classic challenge. */
  function tagOf(card: HTMLElement): string | null {
    return card.querySelector('.level-card__project')?.textContent ?? null;
  }

  it('offers «Proyectos (5)» after «Difícil», as a real button of the group (D88)', () => {
    renderDialog();

    const buttons = filterButtons();
    expect(buttons).toHaveLength(5);
    expect(buttons[4].textContent).toBe(PROJECT_TEXT);
    expect(PROJECT_TEXT).toBe(`${ES['levels.filterProjects']} (5)`);
    expect(buttons[4].tagName).toBe('BUTTON');
    expect(buttons[4].getAttribute('type')).toBe('button');
    expect((buttons[4] as HTMLButtonElement).disabled).toBe(false);
    // The group is named, so a screen reader hears what the five buttons filter.
    expect(screen.getByRole('group', { name: ES['levels.filterLabel'] })).not.toBeNull();
  });

  it('shows exactly the houses when it is pressed (D88)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(PROJECT_TEXT));

    expect(cards().map((card) => card.querySelector('.level-card__order')?.textContent)).toEqual([
      '18',
      '19',
      '20',
      '21',
      '22',
    ]);
    expect(cards().map((card) => card.querySelector('.level-card__title')?.textContent)).toEqual(
      PROJECTS.map((level) => ES[`levels.${level.id}.title` as UiKey]),
    );
    expect(cards()).toHaveLength(5);
    expect(filterButton(PROJECT_TEXT).getAttribute('aria-pressed')).toBe('true');
    expect(filterButtons().filter((button) => button.getAttribute('aria-pressed') === 'true')).toEqual([
      filterButton(PROJECT_TEXT),
    ]);
  });

  it('tags every house «Proyecto» and no classic challenge (D88)', async () => {
    const user = userEvent.setup();
    renderDialog();

    // The whole list, before filtering: only the five houses carry the tag, and each one keeps
    // the badge of its difficulty next to it.
    for (const level of LEVELS) {
      const card = cardOf(ES[`levels.${level.id}.title` as UiKey]);
      const isProject = level.category === 'project';
      expect(tagOf(card), level.id).toBe(isProject ? ES['levels.projectTag'] : null);
      expect(badgeOf(card).textContent, level.id).toBe(DIFFICULTY_WORD[level.difficulty]);
    }
    expect(ES['levels.projectTag']).not.toBe(ES['levels.difficultyEasy']);

    await user.click(filterButton(PROJECT_TEXT));
    expect(cards().map(tagOf)).toEqual([
      ES['levels.projectTag'],
      ES['levels.projectTag'],
      ES['levels.projectTag'],
      ES['levels.projectTag'],
      ES['levels.projectTag'],
    ]);
  });

  it('keeps the three difficulty buttons over the whole catalogue, projects included (D88)', async () => {
    const user = userEvent.setup();
    renderDialog();

    const cases: [string, string, string, string][] = [
      ['easy', ES['levels.difficultyEasy'], 'el-piso-de-estudiantes', '18'],
      ['medium', ES['levels.difficultyMedium'], 'la-casa-familiar', '19'],
      ['hard', ES['levels.difficultyHard'], 'la-casa-con-oficina', '20'],
      ['medium', ES['levels.difficultyMedium'], 'el-piso-compartido', '22'],
    ];
    for (const [tier, word, id, order] of cases) {
      const count = LEVELS.filter((level) => level.difficulty === tier).length;
      await user.click(filterButton(`${word} (${count})`));

      const orders = cards().map((card) => card.querySelector('.level-card__order')?.textContent);
      expect(orders, id).toContain(order);
      expect(cards().map((card) => card.querySelector('.level-card__title')?.textContent)).toContain(
        ES[`levels.${id}.title` as UiKey],
      );
      // Every card of a tier is still tagged as the tier it declares.
      for (const card of cards()) expect(badgeOf(card).textContent).toBe(word);
    }
  });

  it('counts the houses apart from the difficulties (D88)', () => {
    renderDialog();

    expect(filterButtons().map((button) => button.textContent)).toEqual([
      `${ES['levels.filterAll']} (22)`,
      `${ES['levels.difficultyEasy']} (7)`,
      `${ES['levels.difficultyMedium']} (9)`,
      `${ES['levels.difficultyHard']} (6)`,
      `${ES['levels.filterProjects']} (5)`,
    ]);
  });

  it('goes back to every level and leaves one button pressed at a time (D81, D88)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(filterButton(PROJECT_TEXT));
    await user.click(filterButton(`${ES['levels.filterAll']} (22)`));

    expect(filterButtons().map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(cards()).toHaveLength(LEVELS.length);
  });

  it('writes «Projects (5)» and «Project» in English (S42, D88)', async () => {
    const user = userEvent.setup();
    renderDialog(createLab(), emptyLevelProgress(), 'en');

    const text = `${EN['levels.filterProjects']} (5)`;
    await user.click(filterButton(text, EN['levels.filterLabel']));

    expect(cards()).toHaveLength(5);
    for (const card of cards()) expect(tagOf(card)).toBe(EN['levels.projectTag']);
    expect(cards().map((card) => card.querySelector('.level-card__title')?.textContent)).toEqual(
      PROJECTS.map((level) => EN[`levels.${level.id}.title` as UiKey]),
    );
  });

  it('paints the projects with a colour that is no difficulty colour (D88)', () => {
    const colour = propertyOf('.filter__button--project', 'color');

    expect(colour).toBe('var(--level-project)');
    expect(propertyOf(':root', '--level-project')).toBeDefined();
    for (const tier of ['--level-easy', '--level-medium', '--level-hard', '--text']) {
      expect(propertyOf(':root', '--level-project')).not.toBe(propertyOf(':root', tier));
      expect(colour).not.toBe(`var(${tier})`);
    }
  });
});

describe('LevelsDialog: closing (S63)', () => {
  it('closes through onClose when the cancel event arrives (Escape)', () => {
    const { onClose } = renderDialog();

    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes through onClose from the Cerrar button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('loads nothing when the student only closes the selector', async () => {
    const user = userEvent.setup();
    const { onEnter } = renderDialog(ownLab());

    await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));

    expect(onEnter).not.toHaveBeenCalled();
  });
});

/**
 * S112 and D94: a house shows the best mark it has ever earned, with its text, and a house or a
 * classic level with no mark shows nothing at all.
 */
describe('LevelsDialog: the best stars of a project (S112, D94)', () => {
  it('shows the best mark of a project card, symbol and text', () => {
    renderDialog(createLab(), {
      superados: ['la-casa-familiar'],
      ultimo: 'la-casa-familiar',
      mejores: { 'la-casa-familiar': 2 },
    });

    const card = cardOf(ES['levels.la-casa-familiar.title']);
    const stars = card.querySelector('.stars');
    expect(stars).not.toBeNull();
    expect(stars?.textContent).toContain('★★☆');
    expect(stars?.textContent).toContain(ES['levels.starsLabel'].replace('{stars}', '2'));
  });

  it('shows no stars where there is no record yet, nor on a classic level', () => {
    renderDialog(createLab(), {
      superados: [],
      ultimo: null,
      mejores: { 'la-casa-con-oficina': 3 },
    });

    expect(cardOf(ES['levels.la-casa-con-oficina.title']).querySelector('.stars')).not.toBeNull();
    expect(cardOf(ES['levels.la-casa-familiar.title']).querySelector('.stars')).toBeNull();
    expect(cardOf(ES['levels.el-piso-de-estudiantes.title']).querySelector('.stars')).toBeNull();
    expect(cardOf(ES['levels.enchufa-portatil.title']).querySelector('.stars')).toBeNull();
    // And no card of a classic level ever wears one, whatever the progress says (D89).
    expect(within(cardOf(ES['levels.enchufa-portatil.title'])).queryByText(/★/)).toBeNull();
  });
});
