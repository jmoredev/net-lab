// @vitest-environment jsdom
/**
 * The «Desafíos» layer on the real app (S67–S70): the header button, the selector, the live
 * goals panel, the completion banner and the way from one level to the next.
 *
 * Everything is driven the way a student drives it — the header button, the level cards, the
 * canvas and the device panel — and the only reads behind the interface are the two storage
 * keys the specs define (S31, S66).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { chooseMoreOption } from './headerActions';
import { startWithWelcomeSeen } from './storageSetup';
import { encodeCase, type CaseMeta } from '../../domain/case';
import { CASE_STORAGE_KEY } from '../caseStorage';
import {
  addDevice,
  connectWifi,
  createLab,
  moveDevice,
  renameDevice,
  setAddressing,
  setDhcpRange,
  setRouterLanIp,
  type Lab,
} from '../../domain/lab';
import { levelsIn, type Level } from '../../domain/levels';

/** The seventeen levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();
import type { Result } from '../../domain/types';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import type { UiKey } from '../../i18n/types';
import { GoalsPanel } from '../components/GoalsPanel';
import {
  LEVEL_PROGRESS_STORAGE_KEY,
  emptyLevelProgress,
  loadLevelProgress,
  saveLevelProgress,
  type LevelProgress,
} from '../levelProgress';
import { STORAGE_KEY, saveLab } from '../storage';

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

function levelOf(id: string): Level {
  const found = LEVELS.find((level) => level.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

/** Level 9 solved with the plain mutators: the other network and the exact address (S74). */
function solvedLevel9(): Lab {
  const level = levelOf('la-red-del-otro-aula');
  const moved = unwrap(setRouterLanIp(level.startLab, '192.168.5.1'));
  const ranged = unwrap(setDhcpRange(moved, 100, 200));
  return unwrap(
    setAddressing(ranged, idOf(level.startLab, 'Laptop-1'), {
      mode: 'manual',
      manualIp: '192.168.5.10',
      manualGateway: '192.168.5.1',
    }),
  );
}

/** Level 10 solved with the plain mutator: the two devices carry the names it asks for (S74). */
function solvedLevel10(): Lab {
  const level = levelOf('el-aula-rotulada');
  const router = unwrap(renameDevice(level.startLab, idOf(level.startLab, 'Router'), 'Router-2B'));
  return unwrap(renameDevice(router, idOf(level.startLab, 'PC-1'), 'PC-Docente'));
}

/**
 * Level 11 solved with the plain mutators (D71): a repeater halfway, where both circles reach, and
 * the phone joined to the WiFi through it. Nothing was moved.
 */
function solvedLevel11(): Lab {
  const level = levelOf('el-movil-del-fondo');
  const withRepeater = unwrap(addDevice(level.startLab, 'repeater', { x: 500, y: 380 }));
  return unwrap(connectWifi(withRepeater, idOf(withRepeater, 'Smartphone-1'), true));
}

/** Level 11 with the phone dragged next to the router: it navigates, and the level is not solved. */
function draggedPhoneLevel11(): Lab {
  const level = levelOf('el-movil-del-fondo');
  const phoneId = idOf(level.startLab, 'Smartphone-1');
  return unwrap(connectWifi(moveDevice(level.startLab, phoneId, { x: 220, y: 260 }), phoneId, true));
}

/** Work of the student's own: entering a level would replace it (S68, S55). */
function ownLab(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
}

/** The captions of the canvas for a device name, which are SVG `<text>` and not paragraphs (S29). */
function canvasCaptions(name: string): Element[] {
  // Once a device has an address, the canvas writes `name · ip` (S29), so the name alone is
  // a prefix and not the whole caption.
  return Array.from(document.querySelectorAll('svg text')).filter(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
}

/** A caption of the canvas, which is an SVG `<text>` and not a paragraph (S29). */
function canvasCaption(name: string): Element {
  const captions = canvasCaptions(name);
  if (captions.length === 0) throw new Error(`the canvas shows no caption ${name}`);
  return captions[0];
}

/** The goals panel of the level on screen, named by the catalogue (S69). */
function goalsPanel(): HTMLElement {
  return screen.getByRole('region', { name: ES['levels.panelTitle'] });
}

/** One goal line, found by the sentence the catalogue writes for it (S69, S71). */
function goalLine(sentence: string): HTMLElement {
  return within(goalsPanel()).getByText(sentence);
}

/**
 * Whether the catalogue sentence is met. The answer lives on the step of the band, which is
 * the row the sentence belongs to (D58), so the read goes through the closest list item.
 */
function metOf(sentence: string): string | null {
  return goalLine(sentence).closest('li')?.getAttribute('data-met') ?? null;
}

/**
 * The accessible name of a goal line: the sentence the student reads plus the state word
 * (S69). Colour alone never reaches assistive technology, so the name carries the answer.
 */
function goalLabel(sentence: string, state: string): string {
  return `${sentence} — ${state}`;
}

/** The goal line, found through the accessibility tree by its full announcement (S69). */
function goalAnnouncement(sentence: string, state: string): HTMLElement | null {
  return within(goalsPanel()).queryByRole('listitem', { name: goalLabel(sentence, state) });
}

function statusBanner(): HTMLElement | null {
  return within(goalsPanel()).queryByRole('status');
}

/** The goal sentence of an online goal, with the name the lab currently shows (S71). */
function onlineSentence(name: string): string {
  return ES['levels.goalOnline'].replace('{name}', name);
}

/** The goal sentence of a manual-address goal, with the current name (S71). */
function manualSentence(name: string): string {
  return ES['levels.goalManualOnline'].replace('{name}', name);
}

/** The goal sentence of an exact-address goal, with the current name and its two values (S73). */
function addressSentence(name: string, ip: string, gateway: string): string {
  return ES['levels.goalAddressIs']
    .replace('{name}', name)
    .replace('{ip}', ip)
    .replace('{gateway}', gateway);
}

/** The goal sentence of the router network and its DHCP range (S73). */
function routerNetworkSentence(ip: string, start: number, end: number): string {
  return ES['levels.goalRouterNetwork']
    .replace('{ip}', ip)
    .replace('{start}', String(start))
    .replace('{end}', String(end));
}

/** The goal sentence of a renaming goal: the name now and the one the level asks for (S73). */
function namedSentence(name: string, target: string): string {
  return ES['levels.goalDeviceNamed'].replace('{name}', name).replace('{target}', target);
}

/**
 * The goal sentence of a «siguen en su sitio» goal (D71): the names of the devices it holds,
 * joined with the conjunction the catalogue gives, exactly as the panel writes them.
 */
function staysPutSentence(...names: string[]): string {
  const joined = names.reduce((list, name) =>
    list === '' ? name : ES['levels.namesJoin'].replace('{names}', list).replace('{next}', name),
  '');
  return ES['levels.goalStaysPut'].replace('{names}', joined);
}

/** Opens the selector from the header and enters one level by its title (S67, S68). */
async function enterLevel(user: ReturnType<typeof userEvent.setup>, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  fireEvent.click(canvasCaption(name));
}

/**
 * Level 3 asks for one laptop online: joining the WiFi of the router is the whole level. The
 * panel asks first which medium is used and then offers the one WiFi action (D50, D52).
 */
async function solveLevel3(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  selectDevice('Portátil-1');
  await user.click(screen.getByRole('button', { name: ES['panel.byWifi'] }));
  await user.click(screen.getByRole('button', { name: ES['action.connectWifi'] }));
}

/** Types a value into one field of the device panel and commits it, as a student would. */
async function fill(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  value: string,
): Promise<void> {
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, `${value}{Enter}`);
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('«Desafíos» in the free lab (S67, S70)', () => {
  it('starts in the free lab and opens and closes the selector without touching it', async () => {
    const user = userEvent.setup();
    saveLab(ownLab());
    render(<App />);

    const stored = window.localStorage.getItem(STORAGE_KEY);
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    expect(screen.getByRole('dialog')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Neither the lab on screen nor the stored one changed, and no level became active.
    expect(canvasCaption('Router')).not.toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(stored);
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
  });

  it('does not ask anything when the student declines replacing their lab (S68)', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    saveLab(ownLab());
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);

    expect(confirm).toHaveBeenCalledWith(ES['import.confirmReplace']);
    // Declined: the selector stays open, the student's lab stays on screen.
    expect(screen.getByRole('dialog')).not.toBeNull();
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
    expect(canvasCaption('Router')).not.toBeNull();
    expect(loadLevelProgress()).toEqual(emptyLevelProgress());
  });
});

describe('entering a level (S68, S69)', () => {
  it('loads the initial lab of the level, shows its goals and remembers where it left off', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);

    // The selector is out of the way and the initial lab of the level is on screen.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(canvasCaption('Portátil-1')).not.toBeNull();

    // The panel shows the consigna and the goals, all of them red at the start.
    const panel = goalsPanel();
    expect(within(panel).getByRole('heading', { name: ES['levels.enchufa-portatil.title'] })).not.toBeNull();
    expect(within(panel).getByText(ES['levels.enchufa-portatil.brief'])).not.toBeNull();
    expect(metOf(onlineSentence('Portátil-1'))).toBe('false');
    expect(statusBanner()).toBeNull();

    // The progress store knows where the student is, and nothing is completed yet.
    expect(loadLevelProgress()).toEqual({ superados: [], ultimo: 'enchufa-portatil' });
    expect(window.localStorage.getItem(LEVEL_PROGRESS_STORAGE_KEY)).not.toBeNull();
  });

  it('loads the lab as a copy, so the level data is never mutated by the student', async () => {
    const user = userEvent.setup();
    const level = levelOf('enchufa-portatil');
    const before = JSON.stringify(level.startLab);
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    selectDevice('Portátil-1');
    const name = screen.getByLabelText(ES['field.name']);
    await user.clear(name);
    await user.type(name, 'Equipo de Ana{Enter}');

    expect(canvasCaption('Equipo de Ana')).not.toBeNull();
    expect(JSON.stringify(level.startLab)).toBe(before);
  });
});

describe('the goals panel shows the declared difficulty (S75)', () => {
  it('puts the badge of the level next to its title, word and colour', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Level 1 is easy by what it asks — one cable — and not by being the first of the order.
    await enterLevel(user, ES['levels.enchufa-portatil.title']);

    const badge = goalsPanel().querySelector<HTMLElement>('.difficulty-badge');
    expect(badge?.textContent).toBe(ES['levels.difficultyEasy']);
    expect(badge?.classList.contains('difficulty-badge--easy')).toBe(true);
  });

  it('says the tier of every level the panel can open', () => {
    const cases: [string, string, string][] = [
      ['monta-el-aula', ES['levels.difficultyMedium'], 'medium'],
      ['reparto-de-direcciones', ES['levels.difficultyHard'], 'hard'],
      // Level 10 is the last of the order and still easy: the tier is what the level asks (S75).
      ['el-aula-rotulada', ES['levels.difficultyEasy'], 'easy'],
    ];

    for (const [id, word, colour] of cases) {
      const level = levelOf(id);
      const view = render(
        <LanguageProvider>
          <GoalsPanel
            level={level}
            lab={level.startLab}
            progress={emptyLevelProgress()}
            onNext={vi.fn()}
            onBackToLevels={vi.fn()}
            onCompleted={vi.fn()}
            onStars={vi.fn()}
          />
        </LanguageProvider>,
      );

      const badge = goalsPanel().querySelector<HTMLElement>('.difficulty-badge');
      expect(badge?.textContent, id).toBe(word);
      expect(badge?.classList.contains(`difficulty-badge--${colour}`), id).toBe(true);
      // The title the badge sits next to is untouched by it.
      expect(
        within(goalsPanel()).getByRole('heading', { name: ES[`levels.${id}.title` as UiKey] }),
      ).not.toBeNull();

      view.unmount();
    }
  });
});

describe('the goals panel is live (S69)', () => {
  it('turns the goal green when the lab changes and celebrates the level', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    expect(metOf(onlineSentence('Portátil-1'))).toBe('false');

    await solveLevel3(user);

    // Re-evaluated against the lab on screen, with no stale answer from the first render.
    expect(metOf(onlineSentence('Portátil-1'))).toBe('true');
    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
    expect(within(goalsPanel()).getByRole('button', { name: ES['levels.next'] })).not.toBeNull();
    expect(
      within(goalsPanel()).getByRole('button', { name: ES['levels.backToLevels'] }),
    ).not.toBeNull();

    // The level is in `superados` and stays where the student left off.
    expect(loadLevelProgress()).toEqual({
      superados: ['wifi-sin-enganchar'],
      ultimo: 'wifi-sin-enganchar',
    });
  });

  it('saves the completion once, not on every later render', async () => {
    const user = userEvent.setup();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const progressWrites = (): number =>
      setItem.mock.calls.filter(([key]) => key === LEVEL_PROGRESS_STORAGE_KEY).length;

    render(<App />);
    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    const afterEntry = progressWrites();

    await solveLevel3(user);
    const afterCompletion = progressWrites();
    expect(afterCompletion).toBe(afterEntry + 1);

    // Two more renders of the same panel save nothing: the completion is already stored.
    selectDevice('Portátil-1');
    selectDevice('Portátil-1');
    expect(statusBanner()).not.toBeNull();
    expect(progressWrites()).toBe(afterCompletion);
  });

  it('offers the next level and keeps the completed one marked (S69)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    await solveLevel3(user);
    await user.click(screen.getByRole('button', { name: ES['levels.next'] }));

    // The next level of the data, ordered by `order`, is on screen with its own goals.
    expect(
      within(goalsPanel()).getByRole('heading', { name: ES['levels.switch-del-aula.title'] }),
    ).not.toBeNull();
    expect(canvasCaption('Ordenador-1')).not.toBeNull();
    expect(loadLevelProgress()).toEqual({
      superados: ['wifi-sin-enganchar'],
      ultimo: 'switch-del-aula',
    });
  });
});

describe('replaying a completed level (S69)', () => {
  it('reloads its initial lab and never deletes the progress', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    await solveLevel3(user);
    expect(loadLevelProgress().superados).toEqual(['wifi-sin-enganchar']);

    await user.click(screen.getByRole('button', { name: ES['levels.backToLevels'] }));
    const dialog = screen.getByRole('dialog');
    const card = within(dialog)
      .getAllByRole('button')
      .find((button) => button.querySelector('.level-card__title')?.textContent === ES['levels.wifi-sin-enganchar.title']);
    if (card === undefined) throw new Error('the selector has no card for the completed level');
    expect(within(card).getByText(ES['levels.completedBadge'])).not.toBeNull();
    expect(within(card).getByText(ES['levels.resume'])).not.toBeNull();

    await user.click(card);

    // Replayed from the start lab: the goal is red again, and the badge is still earned.
    expect(metOf(onlineSentence('Portátil-1'))).toBe('false');
    expect(statusBanner()).toBeNull();
    expect(loadLevelProgress()).toEqual({
      superados: ['wifi-sin-enganchar'],
      ultimo: 'wifi-sin-enganchar',
    });
  });
});

describe('GoalsPanel: the goals follow the lab (S69)', () => {
  /** Level 5 solved: the laptop keeps its manual address, inside the right network. */
  function fixedLevel5(): Lab {
    const level = levelOf('ip-puesta-a-mano');
    return unwrap(
      setAddressing(level.startLab, idOf(level.startLab, 'Laptop-1'), {
        mode: 'manual',
        manualIp: '192.168.1.50',
        manualGateway: '192.168.1.1',
      }),
    );
  }

  /** Level 8 solved: both laptops with a manual address of the LAN, and the phone joined. */
  function fixedLevel8(): Lab {
    const level = levelOf('reparto-de-direcciones');
    const withFirst = unwrap(
      setAddressing(level.startLab, idOf(level.startLab, 'Laptop-1'), {
        mode: 'manual',
        manualIp: '192.168.1.50',
        manualGateway: '192.168.1.1',
      }),
    );
    const withSecond = unwrap(
      setAddressing(withFirst, idOf(withFirst, 'Laptop-2'), {
        mode: 'manual',
        manualIp: '192.168.1.60',
        manualGateway: '192.168.1.1',
      }),
    );
    return unwrap(connectWifi(withSecond, idOf(withSecond, 'Smartphone-1'), true));
  }

  function renderPanel(
    level: Level,
    lab: Lab,
    onNext: (() => void) | null,
    onCompleted = vi.fn(),
    progress: LevelProgress = emptyLevelProgress(),
  ) {
    const result = render(
      <LanguageProvider>
        <GoalsPanel
          level={level}
          lab={lab}
          progress={progress}
          onNext={onNext}
          onBackToLevels={vi.fn()}
          onCompleted={onCompleted}
          onStars={vi.fn()}
        />
      </LanguageProvider>,
    );
    return { onCompleted, rerender: (nextLab: Lab) => result.rerender(
      <LanguageProvider>
        <GoalsPanel
          level={level}
          lab={nextLab}
          progress={progress}
          onNext={onNext}
          onBackToLevels={vi.fn()}
          onCompleted={onCompleted}
          onStars={vi.fn()}
        />
      </LanguageProvider>,
    ) };
  }

  it('writes the catalogue sentence with the name of the current lab', () => {
    const level = levelOf('ip-puesta-a-mano');
    renderPanel(level, level.startLab, vi.fn());

    expect(metOf(manualSentence('Laptop-1'))).toBe('false');
  });

  it('re-evaluates on every lab change, red then green', () => {
    const level = levelOf('ip-puesta-a-mano');
    const { rerender } = renderPanel(level, level.startLab, vi.fn());
    expect(metOf(manualSentence('Laptop-1'))).toBe('false');

    rerender(fixedLevel5());
    expect(metOf(manualSentence('Laptop-1'))).toBe('true');
    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });

  it('marks the level once, not on every render', () => {
    const level = levelOf('reparto-de-direcciones');
    const { onCompleted, rerender } = renderPanel(level, fixedLevel8(), null);

    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(onCompleted).toHaveBeenCalledWith('reparto-de-direcciones');

    rerender(fixedLevel8());
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('offers going back to the selector instead of a next level when there is none (S69, D71)', () => {
    // The harness plays level 11 as the panel plays any level without a next one — `onNext` is
    // null — and every level of the walk is completed, so the sentence of the whole walk is there.
    const level = levelOf('el-movil-del-fondo');
    renderPanel(level, solvedLevel11(), null, vi.fn(), {
      superados: LEVELS.map((entry) => entry.id),
      ultimo: level.id,
    });

    expect(within(goalsPanel()).getByText(ES['levels.finishedAll'])).not.toBeNull();
    expect(
      within(goalsPanel()).getByRole('button', { name: ES['levels.backToLevels'] }),
    ).not.toBeNull();
    expect(within(goalsPanel()).queryByRole('button', { name: ES['levels.next'] })).toBeNull();
  });

  it('says the walk is over only when every level of LEVELS is completed (S67, R3-001)', () => {
    const level = levelOf('el-aula-rotulada');
    // The tenth level is no longer the last of the order — eleven levels, the ones of D71 and D75,
    // come after it —, so the harness plays it as a level with a next one. The all-complete
    // sentence, though, is about the seventeen levels and not about being on the tenth: the jump
    // of S67 lets a student land here with sixteen levels still pending.
    renderPanel(level, solvedLevel10(), vi.fn(), vi.fn(), {
      superados: ['el-aula-rotulada'],
      ultimo: level.id,
    });

    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
    expect(within(goalsPanel()).queryByText(ES['levels.finishedAll'])).toBeNull();
    expect(
      within(goalsPanel()).getByRole('button', { name: ES['levels.backToLevels'] }),
    ).not.toBeNull();
  });

  it('holds the router and the phone where the level put them, in green from the start (D71)', () => {
    const level = levelOf('el-movil-del-fondo');
    const { rerender } = renderPanel(level, level.startLab, vi.fn());

    // «Router y Smartphone-1 siguen en su sitio» is the frame of the level, not its answer: it is
    // already green while the phone — the other goal — is out of coverage and red.
    expect(metOf(staysPutSentence('Router', 'Smartphone-1'))).toBe('true');
    expect(metOf(onlineSentence('Smartphone-1'))).toBe('false');
    expect(statusBanner()).toBeNull();

    // Dragging the phone next to the router does give it the Internet, and it turns the rule red:
    // the level keeps asking for the repeater instead of the easy way round (D71).
    rerender(draggedPhoneLevel11());
    expect(metOf(onlineSentence('Smartphone-1'))).toBe('true');
    expect(metOf(staysPutSentence('Router', 'Smartphone-1'))).toBe('false');
    expect(statusBanner()).toBeNull();
  });

  it('ends a level that has no next one, once the repeater is in place (D71)', () => {
    const level = levelOf('el-movil-del-fondo');
    renderPanel(level, solvedLevel11(), null, vi.fn(), {
      superados: LEVELS.map((entry) => entry.id),
      ultimo: level.id,
    });

    expect(metOf(onlineSentence('Smartphone-1'))).toBe('true');
    expect(metOf(staysPutSentence('Router', 'Smartphone-1'))).toBe('true');
    expect(within(goalsPanel()).getByText(ES['levels.finishedAll'])).not.toBeNull();
    // The last level of the walk only offers going back (S69).
    expect(within(goalsPanel()).queryByRole('button', { name: ES['levels.next'] })).toBeNull();
    expect(
      within(goalsPanel()).getByRole('button', { name: ES['levels.backToLevels'] }),
    ).not.toBeNull();
  });

  it('offers no action until the level is complete', () => {
    const level = levelOf('enchufa-portatil');
    renderPanel(level, level.startLab, vi.fn());

    // Not complete: no action is offered yet.
    expect(within(goalsPanel()).queryByRole('button', { name: ES['levels.next'] })).toBeNull();
  });

  it('announces the state of every goal, pending first and met once it is met (S69)', () => {
    const level = levelOf('ip-puesta-a-mano');
    const { rerender } = renderPanel(level, level.startLab, vi.fn());

    // A screen reader gets the state as words; the colour is the same answer for the eye. The
    // only goal of the level is the first one pending, so its word is «Estás aquí» (D58).
    expect(goalAnnouncement(manualSentence('Laptop-1'), ES['levels.goalNow'])).not.toBeNull();
    expect(goalAnnouncement(manualSentence('Laptop-1'), ES['levels.goalMet'])).toBeNull();

    rerender(fixedLevel5());

    expect(goalAnnouncement(manualSentence('Laptop-1'), ES['levels.goalMet'])).not.toBeNull();
    expect(goalAnnouncement(manualSentence('Laptop-1'), ES['levels.goalNow'])).toBeNull();
    // The line still shows the sentence, and the colour classes are untouched.
    expect(goalLine(manualSentence('Laptop-1')).closest('li')?.className).toContain(
      'goals__item--met',
    );
  });

  it('shows the brief and the goal list of the level (S69)', () => {
    const level = levelOf('switch-del-aula');
    renderPanel(level, level.startLab, vi.fn());

    const panel = goalsPanel();
    expect(within(panel).getByRole('heading', { name: ES['levels.switch-del-aula.title'] })).not.toBeNull();
    expect(within(panel).getByText(ES['levels.switch-del-aula.brief'])).not.toBeNull();
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);
    expect(metOf(onlineSentence('PC-1'))).toBe('false');
    expect(metOf(onlineSentence('PC-2'))).toBe('false');
    expect(metOf(onlineSentence('PC-3'))).toBe('false');
  });
});

describe('the goals of S74 in the panel (S73, S74)', () => {
  function renderPanel(level: Level, lab: Lab) {
    const result = render(
      <LanguageProvider>
        <GoalsPanel
          level={level}
          lab={lab}
          progress={emptyLevelProgress()}
          onNext={vi.fn()}
          onBackToLevels={vi.fn()}
          onCompleted={vi.fn()}
          onStars={vi.fn()}
        />
      </LanguageProvider>,
    );
    return {
      rerender: (nextLab: Lab) =>
        result.rerender(
          <LanguageProvider>
            <GoalsPanel
              level={level}
              lab={nextLab}
              progress={emptyLevelProgress()}
              onNext={vi.fn()}
              onBackToLevels={vi.fn()}
              onCompleted={vi.fn()}
              onStars={vi.fn()}
            />
          </LanguageProvider>,
        ),
    };
  }

  /** The lab of level 9 with its router moved, as `setRouterLanIp` + `setDhcpRange` leave it. */
  function level9Network(): Lab {
    const level = levelOf('la-red-del-otro-aula');
    return unwrap(setDhcpRange(unwrap(setRouterLanIp(level.startLab, '192.168.5.1')), 100, 200));
  }

  it('writes the network and the exact address of level 9, red at the start', () => {
    const level = levelOf('la-red-del-otro-aula');
    renderPanel(level, level.startLab);

    expect(within(goalsPanel()).getAllByRole('listitem')).toHaveLength(2);
    expect(metOf(routerNetworkSentence('192.168.5.1', 100, 200))).toBe('false');
    expect(metOf(addressSentence('Laptop-1', '192.168.5.10', '192.168.5.1'))).toBe('false');
  });

  it('turns both goals of level 9 green as the lab changes', () => {
    const level = levelOf('la-red-del-otro-aula');
    const { rerender } = renderPanel(level, level.startLab);

    // Only the network: one goal green, the address still red.
    rerender(level9Network());
    expect(metOf(routerNetworkSentence('192.168.5.1', 100, 200))).toBe('true');
    expect(metOf(addressSentence('Laptop-1', '192.168.5.10', '192.168.5.1'))).toBe('false');

    rerender(solvedLevel9());
    expect(metOf(addressSentence('Laptop-1', '192.168.5.10', '192.168.5.1'))).toBe('true');
    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });

  it('says the current name of every device of level 10 and the one it asks for', () => {
    const level = levelOf('el-aula-rotulada');
    const { rerender } = renderPanel(level, level.startLab);

    expect(within(goalsPanel()).getAllByRole('listitem')).toHaveLength(2);
    expect(metOf(namedSentence('Router', 'Router-2B'))).toBe('false');
    expect(metOf(namedSentence('PC-1', 'PC-Docente'))).toBe('false');

    // Renaming the router renames the line: the sentence reads the lab of the moment (S69).
    const renamed = unwrap(renameDevice(level.startLab, idOf(level.startLab, 'Router'), 'Router-2B'));
    rerender(renamed);
    expect(metOf(namedSentence('Router-2B', 'Router-2B'))).toBe('true');
    expect(metOf(namedSentence('PC-1', 'PC-Docente'))).toBe('false');

    rerender(solvedLevel10());
    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });

  it('announces the new goal kinds with their sentence and their state (S69, S73)', () => {
    const level = levelOf('la-red-del-otro-aula');
    const { rerender } = renderPanel(level, level.startLab);

    const network = routerNetworkSentence('192.168.5.1', 100, 200);
    // It is the first goal and it is pending, so the band says where the student stands (D58).
    expect(goalAnnouncement(network, ES['levels.goalNow'])).not.toBeNull();

    rerender(solvedLevel9());
    expect(goalAnnouncement(network, ES['levels.goalMet'])).not.toBeNull();
    expect(goalAnnouncement(network, ES['levels.goalPending'])).toBeNull();
  });
});

/** A case of the student's own, encoded exactly as the app writes it (S50, S53). */
function encodedCase(): string {
  const meta: CaseMeta = {
    titulo: 'La red de clase',
    consigna: 'El portátil no llega a Internet.',
    autor: 'Pareja 7',
  };
  const encoded = encodeCase({ meta, lab: ownLab() });
  if (!encoded.ok) throw new Error(`no se pudo codificar el caso: ${encoded.failure.code}`);
  return encoded.json;
}

/**
 * The two doors of the free lab keep doing what they did before the levels existed (S24, S31):
 * the example replaces the lab on screen and is stored, and emptying the lab deletes what was
 * saved. Nothing of the walk is involved here.
 */
describe('the doors of the free lab are unchanged (S70)', () => {
  it('loads the example and empties the lab with no level in sight', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await chooseMoreOption(user, ES['header.loadExample']);

    expect(canvasCaption('Switch-1')).not.toBeNull();
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain('Switch-1'),
    );

    await chooseMoreOption(user, ES['header.clearLab']);

    expect(canvasCaptions('Router')).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

/**
 * Another door replaced the lab on screen, so the level is over and the free editor owns the
 * screen again (S70): the goals panel is gone and nothing of the level stays behind.
 */
describe('another door ends the level (S70)', () => {
  it('ends the level when the example is loaded', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    expect(goalsPanel()).not.toBeNull();

    await chooseMoreOption(user, ES['header.loadExample']);

    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
    // The example of S24 is on screen, not the level: its switch is on the canvas.
    expect(canvasCaption('Switch-1')).not.toBeNull();
  });

  it('ends the level when the lab is emptied', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    expect(goalsPanel()).not.toBeNull();

    await chooseMoreOption(user, ES['header.clearLab']);

    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
    expect(canvasCaptions('Router')).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('ends the level when a case is imported', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    expect(goalsPanel()).not.toBeNull();

    await chooseMoreOption(user, ES['header.importCase']);
    fireEvent.change(screen.getByLabelText(ES['import.fieldLabel']), {
      target: { value: encodedCase() },
    });
    await user.click(screen.getByRole('button', { name: ES['import.action'] }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull(),
    );
    // The case of the file is what the student works on now: its brief is on screen and the
    // laptop of the level is gone from the canvas (S56, S70).
    expect(screen.getByRole('heading', { name: 'La red de clase' })).not.toBeNull();
    expect(canvasCaptions('Portátil-1')).toHaveLength(0);
  });
});

describe('the free-mode editor is untouched (S70)', () => {
  it('keeps saving the lab of a level on screen as the stored lab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.enchufa-portatil.title']);

    await waitFor(() => expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull());
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '') as {
      version: number;
      lab: Lab;
    };
    expect(stored.version).toBe(1);
    expect(stored.lab.devices.map((device) => device.name)).toContain('Portátil-1');
  });
});

/**
 * The two levels of S74 driven the way a student drives them (S73, S74): the router and the
 * laptop fields of the device panel, the name field, and the goals panel that answers.
 */
describe('the configuration levels of S74 in the app (S73, S74)', () => {
  /** Types a value into one field of the device panel and commits it, as a student would. */

  it('solves level 9 with the router panel and the laptop address, then moves on', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.la-red-del-otro-aula.title']);
    const network = routerNetworkSentence('192.168.5.1', 100, 200);
    const address = addressSentence('Portátil-1', '192.168.5.10', '192.168.5.1');
    expect(metOf(network)).toBe('false');
    expect(metOf(address)).toBe('false');

    selectDevice('Router');
    await fill(user, ES['field.routerLanIp'], '192.168.5.1');
    await fill(user, ES['field.dhcpStart'], '100');
    await fill(user, ES['field.dhcpEnd'], '200');
    expect(metOf(network)).toBe('true');
    expect(metOf(address)).toBe('false');

    selectDevice('Portátil-1');
    await fill(user, ES['field.manualIp'], '192.168.5.10');
    await fill(user, ES['field.gateway'], '192.168.5.1');

    expect(metOf(address)).toBe('true');
    expect(statusBanner()?.textContent).toBe(ES['levels.done']);

    // The walk goes on to the tenth level, which is the next one by `order`.
    await user.click(screen.getByRole('button', { name: ES['levels.next'] }));
    expect(
      within(goalsPanel()).getByRole('heading', { name: ES['levels.el-aula-rotulada.title'] }),
    ).not.toBeNull();
    expect(loadLevelProgress().ultimo).toBe('el-aula-rotulada');
  });

  it('solves level 10 by renaming two devices, and the walk goes on to level 11', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-aula-rotulada.title']);
    expect(metOf(namedSentence('Router', 'Router-2B'))).toBe('false');
    expect(metOf(namedSentence('Ordenador-1', 'PC-Docente'))).toBe('false');

    selectDevice('Router');
    await fill(user, ES['field.name'], 'Router-2B');
    expect(metOf(namedSentence('Router-2B', 'Router-2B'))).toBe('true');

    selectDevice('Ordenador-1');
    await fill(user, ES['field.name'], 'PC-Docente');

    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
    // Level 10 keeps its number and is no longer the end of the walk: the eleven levels of the
    // repeater, the WiFi bands and the addresses come after it (D71, D75), so going on is offered.
    const next = within(goalsPanel()).getByRole('button', { name: ES['levels.next'] });
    expect(next).not.toBeNull();
    // Sixteen levels are still pending, so the walk is not over and the panel does not say it is
    // (S67, R3-001).
    expect(within(goalsPanel()).queryByText(ES['levels.finishedAll'])).toBeNull();

    // And the next level of the data is the new one, with its own lab on screen (S69, D71).
    await user.click(next);
    expect(
      within(goalsPanel()).getByRole('heading', { name: ES['levels.el-movil-del-fondo.title'] }),
    ).not.toBeNull();
    expect(canvasCaption('Móvil-1')).not.toBeNull();
    expect(loadLevelProgress().ultimo).toBe('el-movil-del-fondo');
  });

  it('does not call the walk over while one level is still pending (R3-001)', async () => {
    const user = userEvent.setup();
    // Every level but the repeater challenge was completed in earlier classes (S66).
    saveLevelProgress({
      superados: LEVELS.map((level) => level.id).filter((id) => id !== 'el-movil-del-fondo'),
      ultimo: 'la-red-del-otro-aula',
    });
    render(<App />);

    await enterLevel(user, ES['levels.el-aula-rotulada.title']);
    selectDevice('Router');
    await fill(user, ES['field.name'], 'Router-2B');
    selectDevice('Ordenador-1');
    await fill(user, ES['field.name'], 'PC-Docente');

    expect(loadLevelProgress().superados).toHaveLength(LEVELS.length - 1);
    expect(loadLevelProgress().superados).not.toContain('el-movil-del-fondo');
    // One level of the walk is still pending, so the sentence about the whole walk stays away
    // and going on to it is offered (D71).
    expect(within(goalsPanel()).queryByText(ES['levels.finishedAll'])).toBeNull();
    expect(within(goalsPanel()).getByRole('button', { name: ES['levels.next'] })).not.toBeNull();
  });

  it('jumps straight to the tenth level and does not claim the walk is over (S67, R3-001)', async () => {
    const user = userEvent.setup();
    render(<App />);

    // No lock of any kind: the tenth level opens from a fresh browser (S67).
    await enterLevel(user, ES['levels.el-aula-rotulada.title']);
    selectDevice('Router');
    await fill(user, ES['field.name'], 'Router-2B');
    selectDevice('Ordenador-1');
    await fill(user, ES['field.name'], 'PC-Docente');

    const panel = goalsPanel();
    expect(within(panel).getByRole('status').textContent).toBe(ES['levels.done']);
    expect(within(panel).queryByText(ES['levels.finishedAll'])).toBeNull();
    expect(within(panel).getByRole('button', { name: ES['levels.backToLevels'] })).not.toBeNull();
    expect(loadLevelProgress().superados).toEqual(['el-aula-rotulada']);
  });
});

/**
 * Entering a level replaces the lab on screen, so it replaces the case of that lab too: the
 * panel of the old case disappears, and a case exported from inside the level carries no title
 * of a document the student is no longer working on (S50, D32, R3-002).
 */
describe('entering a level drops the case of the free lab (S68, R3-002)', () => {
  it('hides the case panel, forgets the stored case and prefills no old title', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    // A case of the student's own, imported and stored under its own key (S53, D32).
    await chooseMoreOption(user, ES['header.importCase']);
    fireEvent.change(screen.getByLabelText(ES['import.fieldLabel']), {
      target: { value: encodedCase() },
    });
    await user.click(screen.getByRole('button', { name: ES['import.action'] }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'La red de clase' })).not.toBeNull(),
    );
    expect(window.localStorage.getItem(CASE_STORAGE_KEY)).toContain('La red de clase');

    await enterLevel(user, ES['levels.enchufa-portatil.title']);

    // The case of the old lab is gone from the screen and from the browser.
    expect(screen.queryByRole('heading', { name: 'La red de clase' })).toBeNull();
    expect(screen.queryByRole('heading', { name: ES['case.untitled'] })).toBeNull();
    expect(window.localStorage.getItem(CASE_STORAGE_KEY)).toBeNull();

    // Sharing from inside the level starts from an empty case, never from the old title.
    await chooseMoreOption(user, ES['header.shareCase']);
    expect((screen.getByLabelText(ES['export.fieldTitle']) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(ES['export.fieldBrief']) as HTMLInputElement).value).toBe('');
  });
});
