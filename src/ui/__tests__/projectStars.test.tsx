// @vitest-environment jsdom
/**
 * D94, S111 and S112: the «Buen diseño» section of a project, the material it allows, the three
 * stars and the banner that says what is left for the next one, plus the best mark the project
 * leaves in the stored progress.
 *
 * Everything is read from what the student sees: the words of the catalogue, never a class name
 * alone, and never a colour. The panel is fed with labs built by the plain domain mutators, so
 * the test describes the same lab the app would have produced through its own controls.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  renameDevice,
  setAddressing,
  type Lab,
} from '../../domain/lab';
import { levelsIn, type Level, type LevelId } from '../../domain/levels';
import type { Result } from '../../domain/types';
import { deviceNames } from '../../i18n';
import type { MessageKey } from '../../i18n/types';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { GoalsPanel } from '../components/GoalsPanel';
import {
  emptyLevelProgress,
  type LevelProgress,
} from '../levelProgress';
import { startWithWelcomeSeen } from './storageSetup';

/** The levels as the app builds them in Spanish, which is the language this suite reads (S37). */
const LEVELS = levelsIn(deviceNames('es'));

function level(id: LevelId): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

function withInternet(lab: Lab): Lab {
  const router = lab.devices.find((device) => device.kind === 'router');
  if (router === undefined) throw new Error('the lab has no router');
  return unwrap(
    connectCable(
      lab,
      { deviceId: router.id, portId: 'wan' },
      { deviceId: INTERNET_ID, portId: 'wan' },
    ),
  );
}

function join(lab: Lab, name: string): Lab {
  return unwrap(connectWifi(lab, idOf(lab, name), true));
}

/** The flat with every mandatory goal met and the design goals still pending: one star. */
function flatOnline(): Lab {
  let lab = withInternet(level('el-piso-de-estudiantes').startLab);
  for (const name of ['Smart TV-1', 'Móvil-1', 'Portátil-1', 'Portátil-2']) lab = join(lab, name);
  return lab;
}

/** The same flat with the TV on a cable and the two laptops renamed: three stars. */
function flatDesigned(): Lab {
  let lab = flatOnline();
  lab = unwrap(
    connectCable(
      lab,
      { deviceId: idOf(lab, 'Smart TV-1'), portId: 'eth' },
      { deviceId: idOf(lab, 'Router'), portId: 'lan1' },
    ),
  );
  lab = unwrap(renameDevice(lab, idOf(lab, 'Portátil-1'), 'Portátil-Ana'));
  return unwrap(renameDevice(lab, idOf(lab, 'Portátil-2'), 'Portátil-Leo'));
}

/** The designed flat with one repeater nobody needs: two stars. */
function flatWithWastedRepeater(): Lab {
  return unwrap(addDevice(flatDesigned(), 'repeater', { x: 460, y: 440 }));
}

/**
 * The material line of a house, written the way the catalogue writes it (D94): the kind a house
 * allows none of is stated as such — «Sin switches y como mucho 1 repetidor» — instead of being
 * dropped from the sentence, and a house that allows none of either says «Sin switches ni
 * repetidores».
 */
function materialLine(switches: number, repeaters: number): string {
  /** One kind with a cap of one or more, as the phrase the catalogue has for it. */
  const some = (count: number, one: MessageKey, many: MessageKey): string =>
    count === 1 ? ES[one] : ES[many].replace('{count}', String(count));

  if (switches === 0 && repeaters === 0) return ES['levels.materialNone'];
  const repeatersPart = some(repeaters, 'levels.materialRepeaterOne', 'levels.materialRepeaters');
  if (switches === 0) {
    return ES['levels.materialWithoutSwitches'].replace('{material}', repeatersPart);
  }
  const switchesPart = some(switches, 'levels.materialSwitchOne', 'levels.materialSwitches');
  if (repeaters === 0) {
    return ES['levels.materialWithoutRepeaters'].replace('{material}', switchesPart);
  }
  const joined = ES['levels.namesJoin']
    .replace('{names}', switchesPart)
    .replace('{next}', repeatersPart);
  return ES['levels.materialLine'].replace('{material}', joined);
}

/** The accessible and visible text of the stars, in the language on screen. */
function starsText(stars: number): string {
  return ES['levels.starsLabel'].replace('{stars}', String(stars));
}

function starsSymbols(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

/** The band of the level on screen (S69), which is the region the panel draws. */
function band(): HTMLElement {
  return screen.getByRole('region', { name: ES['levels.panelTitle'] });
}

/** The sentence of a «Good design» goal, with the name the lab shows and its catalogue template. */
function sentence(key: keyof typeof ES, params: Record<string, string>): string {
  return Object.entries(params).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, value),
    ES[key],
  );
}

interface PanelOptions {
  progress?: LevelProgress;
  lang?: 'es' | 'en';
  onCompleted?: (levelId: string) => void;
  onStars?: (levelId: string, stars: number) => void;
}

/** Renders the panel of one level against one lab, and rerenders it with another lab. */
function renderPanel(current: Level, lab: Lab, options: PanelOptions = {}) {
  const onCompleted = options.onCompleted ?? vi.fn();
  const onStars = options.onStars ?? vi.fn();
  const progress = options.progress ?? emptyLevelProgress();
  if (options.lang === 'en') window.localStorage.setItem(LANG_STORAGE_KEY, 'en');

  const view = (nextLab: Lab, nextProgress: LevelProgress = progress) => (
    <LanguageProvider>
      <GoalsPanel
        level={current}
        lab={nextLab}
        progress={nextProgress}
        onNext={null}
        onBackToLevels={vi.fn()}
        onCompleted={onCompleted}
        onStars={onStars}
      />
    </LanguageProvider>
  );

  const result = render(view(lab));
  return {
    onCompleted,
    onStars,
    rerender: (nextLab: Lab, nextProgress: LevelProgress = progress) =>
      result.rerender(view(nextLab, nextProgress)),
  };
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** Opens the selector from the header and enters one level by its title (S67, S68). */
async function enterLevel(user: ReturnType<typeof userEvent.setup>, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the «Buen diseño» section of a project (S111, D94)', () => {
  it('lists the design goals apart, marked optional, with the stars the project has', () => {
    renderPanel(level('el-piso-de-estudiantes'), level('el-piso-de-estudiantes').startLab);

    const panel = band();
    expect(within(panel).getByText(ES['levels.designTitle'])).not.toBeNull();
    expect(within(panel).getByText(ES['levels.designOptional'])).not.toBeNull();

    // The three design goals read as sentences with the names the lab shows, and none is met yet.
    for (const written of [
      sentence('levels.goalWiredOnline', { name: 'Smart TV-1' }),
      sentence('levels.goalDeviceNamed', { name: 'Portátil-1', target: 'Portátil-Ana' }),
      sentence('levels.goalDeviceNamed', { name: 'Portátil-2', target: 'Portátil-Leo' }),
    ]) {
      expect(within(panel).getByText(written)).not.toBeNull();
    }
    expect(within(panel).getAllByText(ES['levels.goalPending']).length).toBeGreaterThanOrEqual(3);

    // The stars are a symbol and a word: the symbol is never the only channel.
    expect(within(panel).getByText(starsSymbols(0))).not.toBeNull();
    expect(within(panel).getByText(starsText(0))).not.toBeNull();
  });

  it('shows no design section, no material line and no stars on a classic challenge (D89)', () => {
    const classic = level('switch-del-aula');
    renderPanel(classic, classic.startLab);

    const panel = band();
    expect(within(panel).queryByText(ES['levels.designTitle'])).toBeNull();
    expect(within(panel).queryByText(ES['levels.designOptional'])).toBeNull();
    expect(panel.querySelector('.goals__material')).toBeNull();
    expect(panel.querySelector('.stars')).toBeNull();
    expect(within(panel).queryByText(starsText(0))).toBeNull();
    // Its three mandatory goals are the ones it always had.
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);
  });

  it('writes the material line of each house, with its plurals and its zero case (S112)', () => {
    const expected: [LevelId, number, number][] = [
      ['el-piso-de-estudiantes', 0, 0],
      ['la-casa-familiar', 0, 1],
      ['la-casa-con-oficina', 1, 1],
      ['la-casa-de-los-abuelos', 0, 1],
      ['el-piso-compartido', 1, 0],
    ];

    for (const [id, switches, repeaters] of expected) {
      cleanup();
      renderPanel(level(id), level(id).startLab);
      expect(within(band()).getByText(materialLine(switches, repeaters)), id).not.toBeNull();
    }

    // The words are the ones of the spec: «Sin switches ni repetidores», «Como mucho 1 switch y
    // 1 repetidor».
    expect(ES['levels.materialNone']).toBe('Sin switches ni repetidores');
    expect(materialLine(1, 1)).toBe('Como mucho 1 switch y 1 repetidor');
    // R3-001: the zero of a kind is stated, never dropped (house 19 allows no switch at all).
    expect(materialLine(0, 1)).toBe('Sin switches y como mucho 1 repetidor');
    expect(materialLine(1, 0)).toBe('Como mucho 1 switch y sin repetidores');
  });

  it('states the kind a house allows none of, both ways round (D94, R3-001)', () => {
    // House 19: no switch and one repeater. The line says both, in Spanish.
    const family = level('la-casa-familiar');
    renderPanel(family, family.startLab);
    expect(
      within(band()).getByText(ES['levels.materialWithoutSwitches'].replace('{material}', '1 repetidor')),
    ).not.toBeNull();
    expect(within(band()).queryByText('Como mucho 1 repetidor')).toBeNull();

    // The symmetric house — one switch and no repeater — and a plural cap as well.
    cleanup();
    renderPanel({ ...family, materialLimit: { switch: 1, repeater: 0 } }, family.startLab);
    expect(
      within(band()).getByText(
        ES['levels.materialWithoutRepeaters'].replace('{material}', '1 switch'),
      ),
    ).not.toBeNull();

    cleanup();
    renderPanel({ ...family, materialLimit: { switch: 0, repeater: 2 } }, family.startLab);
    expect(
      within(band()).getByText(ES['levels.materialWithoutSwitches'].replace('{material}', '2 repetidores')),
    ).not.toBeNull();

    // And the same sentence in English: "No switches and at most 1 repeater".
    cleanup();
    const english = levelsIn(deviceNames('en')).find((candidate) => candidate.id === 'la-casa-familiar');
    if (english === undefined) throw new Error('there is no English house 19');
    renderPanel(english, english.startLab, { lang: 'en' });
    const panel = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    expect(
      within(panel).getByText(
        EN['levels.materialWithoutSwitches'].replace('{material}', '1 repeater'),
      ),
    ).not.toBeNull();
  });

  it('raises the stars as the lab changes, always with their text (S112)', () => {
    const flat = level('el-piso-de-estudiantes');
    const { rerender } = renderPanel(flat, flat.startLab);
    expect(within(band()).getByText(starsText(0))).not.toBeNull();
    expect(within(band()).getByText(starsSymbols(0))).not.toBeNull();

    rerender(flatOnline());
    expect(within(band()).getByText(starsText(1))).not.toBeNull();
    expect(within(band()).getByText(starsSymbols(1))).not.toBeNull();

    rerender(flatDesigned());
    expect(within(band()).getByText(starsText(3))).not.toBeNull();
    expect(within(band()).getByText(starsSymbols(3))).not.toBeNull();

    // The stars are live: leaving material over the cap takes the third one away again.
    rerender(flatWithWastedRepeater());
    expect(within(band()).getByText(starsText(2))).not.toBeNull();
    expect(within(band()).queryByText(starsText(3))).toBeNull();
  });

  it('reads the section, the material and the stars in English too (S38, D94)', () => {
    // The lab of an English level: its devices wear the names of that build (D44), so the goal of
    // the office printer really asks for the English name (D93).
    const english = levelsIn(deviceNames('en'));
    const office = english.find((candidate) => candidate.id === 'la-casa-con-oficina');
    if (office === undefined) throw new Error('there is no English house 20');
    renderPanel(office, office.startLab, { lang: 'en' });

    const panel = screen.getByRole('region', { name: EN['levels.panelTitle'] });
    expect(within(panel).getByText(EN['levels.designTitle'])).not.toBeNull();
    expect(within(panel).getByText(EN['levels.designOptional'])).not.toBeNull();
    expect(within(panel).getByText('0 of 3 stars')).not.toBeNull();
    expect(
      within(panel).getByText(
        EN['levels.materialLine'].replace('{material}', '1 switch and 1 repeater'),
      ),
    ).not.toBeNull();
    // The printer of house 20 asks for its English name, not the Spanish one (D93).
    expect(
      within(panel).getByText(
        EN['levels.goalDeviceNamed']
          .replace('{name}', 'Printer-1')
          .replace('{target}', 'Printer-Office'),
      ),
    ).not.toBeNull();
  });
});

describe('the banner of a completed project (D94)', () => {
  it('says the star earned and what is left for the next one', () => {
    renderPanel(level('el-piso-de-estudiantes'), flatOnline());

    const banner = within(band()).getByRole('status');
    expect(banner.textContent).toBe(ES['levels.doneStars'].replace('{stars}', starsText(1)));
    expect(within(band()).getByText(ES['levels.nextStarDesign'])).not.toBeNull();

    cleanup();
    renderPanel(level('el-piso-de-estudiantes'), flatWithWastedRepeater());
    expect(within(band()).getByRole('status').textContent).toBe(
      ES['levels.doneStars'].replace('{stars}', starsText(2)),
    );
    expect(within(band()).getByText(ES['levels.nextStarMaterial'])).not.toBeNull();

    // With the three stars there is nothing left to ask for.
    cleanup();
    renderPanel(level('el-piso-de-estudiantes'), flatDesigned());
    expect(within(band()).getByRole('status').textContent).toBe(
      ES['levels.doneStars'].replace('{stars}', starsText(3)),
    );
    expect(within(band()).queryByText(ES['levels.nextStarDesign'])).toBeNull();
    expect(within(band()).queryByText(ES['levels.nextStarMaterial'])).toBeNull();
  });

  it('keeps the banner of a classic challenge exactly as it was (D89)', () => {
    const level5 = level('ip-puesta-a-mano');
    // Level 5 solved with the plain mutator: it is a classic level, so the banner says nothing of
    // stars and there is no «next star» line at all.
    const solved = unwrap(
      setAddressing(level5.startLab, idOf(level5.startLab, 'Portátil-1'), {
        mode: 'manual',
        manualIp: '192.168.1.50',
        manualGateway: '192.168.1.1',
      }),
    );

    renderPanel(level5, solved);
    expect(within(band()).getByRole('status').textContent).toBe(ES['levels.done']);
    expect(within(band()).queryByText(ES['levels.nextStarMaterial'])).toBeNull();
    expect(within(band()).queryByText(ES['levels.nextStarDesign'])).toBeNull();
  });
});

describe('the best stars of a project are stored and never lowered (S112, D94)', () => {
  it('reports the best mark it sees and stays quiet once it is saved', () => {
    const flat = level('el-piso-de-estudiantes');
    const { onStars, rerender } = renderPanel(flat, flat.startLab, {
      progress: { superados: [], ultimo: null, mejores: { 'el-piso-de-estudiantes': 2 } },
    });

    // A lab with no star and one with fewer than the stored best say nothing.
    expect(onStars).not.toHaveBeenCalled();
    rerender(flatOnline());
    expect(onStars).not.toHaveBeenCalled();

    // A lab with more stars than the stored best is reported.
    rerender(flatDesigned());
    expect(onStars).toHaveBeenCalledTimes(1);
    expect(onStars).toHaveBeenCalledWith('el-piso-de-estudiantes', 3);

    // The parent stores what it was told and hands the panel the updated progress (R2-003): the
    // same lab is not reported again, so the panel and the stored mark agree instead of looping.
    const saved: LevelProgress = {
      superados: [],
      ultimo: null,
      mejores: { 'el-piso-de-estudiantes': 3 },
    };
    rerender(flatDesigned(), saved);
    expect(onStars).toHaveBeenCalledTimes(1);
    rerender(flatDesigned(), saved);
    expect(onStars).toHaveBeenCalledTimes(1);

    // A panel that starts from the stored mark says nothing at all, rerender after rerender.
    cleanup();
    const fresh = renderPanel(flat, flatDesigned(), { progress: saved });
    fresh.rerender(flatDesigned(), saved);
    fresh.rerender(flatDesigned(), saved);
    expect(fresh.onStars).not.toHaveBeenCalled();
  });

  it('never reports stars for a classic challenge (D89)', () => {
    const classic = level('wifi-sin-enganchar');
    // Level 3 already has its line to the Internet: joining the laptop is the whole level.
    const solved = join(classic.startLab, 'Portátil-1');
    const { onStars } = renderPanel(classic, solved);

    expect(onStars).not.toHaveBeenCalled();
  });
});

describe('the app saves the best stars of a project and shows them on its card (S112, D94)', () => {
  it('stores the star of the flat when it is solved and marks its card', async () => {
    const user = userEvent.setup();
    render(<App />);

    await enterLevel(user, ES['levels.el-piso-de-estudiantes.title']);

    // The router gets its line to the Internet, and the four devices join the WiFi (S109). A
    // router only connects by cable, so its panel offers the target list directly (D52).
    selectDevice('Router');
    await user.click(screen.getByRole('button', { name: 'Internet · 1 enchufe libre' }));
    for (const name of ['Smart TV-1', 'Móvil-1', 'Portátil-1', 'Portátil-2']) {
      selectDevice(name);
      // A phone has no cable, so its panel offers the WiFi action directly (D52).
      const medium = screen.queryByRole('button', { name: ES['panel.byWifi'] });
      if (medium !== null) await user.click(medium);
      await user.click(screen.getByRole('button', { name: ES['action.connectWifi'] }));
    }

    expect(within(band()).getByText(starsText(1))).not.toBeNull();
    await waitFor(() =>
      expect(
        JSON.parse(window.localStorage.getItem('net-lab:niveles:v1') ?? '{}').progreso?.mejores,
      ).toEqual({ 'el-piso-de-estudiantes': 1 }),
    );

    // The card of the flat carries the best mark, and the classic levels carry none.
    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    const dialog = screen.getByRole('dialog');
    const cardOf = (title: string) =>
      within(dialog)
        .getAllByRole('button')
        .find((button) => button.querySelector('.level-card__title')?.textContent === title);

    expect(cardOf(ES['levels.el-piso-de-estudiantes.title'])?.textContent).toContain(starsText(1));
    expect(cardOf(ES['levels.enchufa-portatil.title'])?.querySelector('.stars')).toBeNull();
  });
});

