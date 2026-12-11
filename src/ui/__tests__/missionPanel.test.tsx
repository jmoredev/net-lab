// @vitest-environment jsdom
/**
 * T2 — the student side of a teacher's case with a mission (S139–S141, D130, D132, D134).
 *
 * Everything happens the way a student does it: the case is opened with the import dialog or with
 * a `#c=` link, the goals are read in the mission panel above the canvas, the devices are selected
 * on the canvas and configured in their panel, and the palette adds the material the cap speaks
 * about. The panel is written in the language on screen and the stars are the ones of the moment,
 * never a stored mark.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import type { Mission } from '../../domain/mission';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { CASE_STORAGE_KEY } from '../caseStorage';
import { STORAGE_KEY } from '../storage';
import { chooseMoreOption } from './headerActions';
import { startWithWelcomeSeen } from './storageSetup';
import { MISSION_META, idOf, missionCase, missionLab } from './missionCase';

const lab = missionLab();
const laptopId = idOf(lab, 'Portátil-1');
const routerId = idOf(lab, 'Router');

/* ------------------------------------------------------------------------------------
 * The fixtures: missions of the tests
 * ---------------------------------------------------------------------------------- */

/** Four goals on the same laptop, two of which the WiFi solves at once. */
function fourGoals(): Mission {
  return {
    goals: [
      { kind: 'online', deviceId: laptopId },
      { kind: 'band-is', deviceId: laptopId, band: '2.4' },
      { kind: 'device-named', deviceId: laptopId, name: 'Portátil-Clase' },
      { kind: 'manual-online', deviceId: laptopId },
    ],
    designGoals: [],
    lockedIds: [],
  };
}

/** The two goals of «Misión cumplida»: the laptop navigates and carries the name of the case. */
function twoGoals(): Mission {
  return {
    goals: [
      { kind: 'online', deviceId: laptopId },
      { kind: 'device-named', deviceId: laptopId, name: 'Portátil-Clase' },
    ],
    designGoals: [],
    lockedIds: [],
  };
}

/** A mission of «buen diseño» (S139): a design goal, a cap of material and the router locked. */
function designed(): Mission {
  return {
    goals: [{ kind: 'online', deviceId: laptopId }],
    designGoals: [{ kind: 'device-named', deviceId: routerId, name: 'Router-2B' }],
    materialLimit: { switch: 0, repeater: 0 },
    lockedIds: [routerId],
  };
}

/* ------------------------------------------------------------------------------------
 * Reading the panel
 * ---------------------------------------------------------------------------------- */

function missionRegion(): HTMLElement {
  return screen.getByRole('region', { name: ES['mission.panelTitle'] });
}

function queryMissionRegion(): HTMLElement | null {
  return screen.queryByRole('region', { name: ES['mission.panelTitle'] });
}

/** The progress line of the panel: «2/4 objetivos» in the language on screen. */
function progress(label: Record<string, string>, done: number, total: number): string {
  return label['levels.progress'].replace('{done}', String(done)).replace('{total}', String(total));
}

function onlineSentence(name: string): string {
  return ES['levels.goalOnline'].replace('{name}', name);
}

function bandSentence(name: string, band: string): string {
  return ES['levels.goalBandIs'].replace('{name}', name).replace('{band}', band);
}

function namedSentence(name: string, target: string): string {
  return ES['levels.goalDeviceNamed'].replace('{name}', name).replace('{target}', target);
}

function manualSentence(name: string): string {
  return ES['levels.goalManualOnline'].replace('{name}', name);
}

/** Whether the catalogue sentence is met, read from the row of the goal (D58). */
function metOf(panel: HTMLElement, sentence: string): string | null {
  return within(panel).getByText(sentence).closest('li')?.getAttribute('data-met') ?? null;
}

/** A caption of the canvas, which is an SVG `<text>` and not a paragraph (S29). */
function canvasCaption(name: string): Element {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  return caption;
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  fireEvent.click(canvasCaption(name));
}

/** Joins the laptop to the WiFi of the router, which is the whole of a navigating goal (D50). */
async function joinWifi(
  user: ReturnType<typeof userEvent.setup>,
  label: Record<string, string> = ES,
): Promise<void> {
  selectDevice('Portátil-1');
  await user.click(screen.getByRole('button', { name: label['panel.byWifi'] }));
  await user.click(screen.getByRole('button', { name: label['action.connectWifi'] }));
}

/** Types a new name into the panel of the selected device and commits it with Enter. */
async function rename(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  label: Record<string, string> = ES,
): Promise<void> {
  const field = screen.getByLabelText(label['field.name']);
  await user.clear(field);
  await user.type(field, `${name}{Enter}`);
}

/* ------------------------------------------------------------------------------------
 * Opening the case
 * ---------------------------------------------------------------------------------- */

/** Opens a case through the import dialog, pasting its payload, and closes the dialog (S53). */
async function openCase(
  user: ReturnType<typeof userEvent.setup>,
  payload: string,
  label: Record<string, string> = ES,
): Promise<void> {
  await chooseMoreOption(user, label['header.importCase'], label['header.moreOptions']);
  fireEvent.change(screen.getByLabelText(label['import.fieldLabel']), { target: { value: payload } });
  await user.click(screen.getByRole('button', { name: label['import.action'] }));
  await user.click(screen.getByRole('button', { name: label['dialog.close'] }));
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------------------------
 * 1. The panel of the mission (D132)
 * ---------------------------------------------------------------------------------- */

describe('a case with a mission on screen (D132)', () => {
  it('shows the title, the brief, the author and the goals with their sentences', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(fourGoals()));

    const panel = missionRegion();
    expect(within(panel).getByRole('heading', { name: MISSION_META.titulo })).toBeTruthy();
    expect(within(panel).getByText(MISSION_META.consigna)).toBeTruthy();
    expect(within(panel).getByText('Por Profa. Ruiz')).toBeTruthy();

    // Nothing is done yet: «0/4 objetivos» and four lines, one per goal of the case.
    expect(within(panel).getByText(progress(ES, 0, 4))).toBeTruthy();
    for (const sentence of [
      onlineSentence('Portátil-1'),
      bandSentence('Portátil-1', ES['band.24']),
      namedSentence('Portátil-1', 'Portátil-Clase'),
      manualSentence('Portátil-1'),
    ]) {
      expect(within(panel).getByText(sentence)).toBeTruthy();
      expect(metOf(panel, sentence)).toBe('false');
    }
  });

  it('opens the case of a #c= link with its mission too (S58, D130)', async () => {
    window.location.hash = `#c=${missionCase(fourGoals())}`;

    render(<App />);

    const panel = await screen.findByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByText(progress(ES, 0, 4))).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('closes the level on screen, as a case always did (S70, D132)', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );
    expect(screen.getByRole('region', { name: ES['levels.panelTitle'] })).toBeTruthy();

    await openCase(user, missionCase(fourGoals()));

    expect(missionRegion()).toBeTruthy();
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * 2. The progress and the notice (S140, D132)
 * ---------------------------------------------------------------------------------- */

describe('meeting the goals of a mission (S140)', () => {
  it('updates the progress and the state of each goal as the student works', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(fourGoals()));

    // Joining the WiFi meets both the navigation goal and the band one.
    await joinWifi(user);

    let panel = missionRegion();
    expect(within(panel).getByText(progress(ES, 2, 4))).toBeTruthy();
    expect(metOf(panel, onlineSentence('Portátil-1'))).toBe('true');
    expect(metOf(panel, bandSentence('Portátil-1', ES['band.24']))).toBe('true');
    expect(metOf(panel, manualSentence('Portátil-1'))).toBe('false');

    // The naming goal is met with the panel of the device, and its sentence follows the name.
    await rename(user, 'Portátil-Clase');

    panel = missionRegion();
    expect(within(panel).getByText(progress(ES, 3, 4))).toBeTruthy();
    expect(metOf(panel, namedSentence('Portátil-Clase', 'Portátil-Clase'))).toBe('true');
    expect(within(panel).queryByText(ES['mission.done'])).toBeNull();
  });

  it('announces «¡Misión cumplida!» once every goal is met', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(twoGoals()));

    expect(within(missionRegion()).queryByRole('status')).toBeNull();

    await joinWifi(user);
    expect(within(missionRegion()).getByText(progress(ES, 1, 2))).toBeTruthy();
    expect(within(missionRegion()).queryByRole('status')).toBeNull();

    await rename(user, 'Portátil-Clase');

    const panel = missionRegion();
    expect(within(panel).getByText(progress(ES, 2, 2))).toBeTruthy();
    const notice = within(panel).getByRole('status');
    // Without design goals the notice is the plain sentence of S140, like a classic level (D132).
    expect(notice.textContent).toBe(ES['mission.done']);
    expect(ES['mission.done']).toBe('¡Misión cumplida!');
  });
});

/* ------------------------------------------------------------------------------------
 * 3. Good design, stars and material (S139, D132)
 * ---------------------------------------------------------------------------------- */

describe('a mission with goals of «buen diseño» (S139)', () => {
  it('shows the design goals, the stars and the line of material', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(designed()));

    const panel = missionRegion();
    expect(within(panel).getByText(ES['levels.designTitle'])).toBeTruthy();
    expect(within(panel).getByText(ES['levels.designOptional'])).toBeTruthy();
    const design = namedSentence('Router', 'Router-2B');
    expect(metOf(panel, design)).toBe('false');
    // The material line is the one of the projects, with both zeros stated (D94).
    expect(within(panel).getByText(ES['levels.materialNone'])).toBeTruthy();
    expect(ES['levels.materialNone']).toBe('Sin switches ni repetidores');
    // The stars are the ones of the moment: nothing is solved yet.
    expect(within(panel).getByText(ES['levels.starsLabel'].replace('{stars}', '0'))).toBeTruthy();
  });

  it('says the notice with the stars earned, as the projects do (D132)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(designed()));

    await joinWifi(user);

    // One star: the goals are met, the design goal is not (D92).
    let panel = missionRegion();
    const stars = (count: number): string => ES['levels.starsLabel'].replace('{stars}', String(count));
    expect(within(panel).getByText(stars(1))).toBeTruthy();
    expect(within(panel).getByRole('status').textContent).toBe(
      ES['mission.doneStars'].replace('{stars}', stars(1)),
    );

    // The design goal earns the second star, and the cap the case respects the third one.
    selectDevice('Router');
    await rename(user, 'Router-2B');

    panel = missionRegion();
    expect(within(panel).getByText(stars(3))).toBeTruthy();
    expect(within(panel).getByRole('status').textContent).toBe(
      ES['mission.doneStars'].replace('{stars}', stars(3)),
    );
  });

  it('counts the material the student brings against the cap, as a project does (D92, D129)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(designed()));

    await joinWifi(user);
    selectDevice('Router');
    await rename(user, 'Router-2B');
    const stars = (count: number): string => ES['levels.starsLabel'].replace('{stars}', String(count));
    expect(within(missionRegion()).getByText(stars(3))).toBeTruthy();

    // One switch over a cap of none: the mission is met, and the third star is gone.
    await user.click(screen.getByRole('button', { name: ES['kind.switch'] }));
    expect(within(missionRegion()).getByText(stars(2))).toBeTruthy();

    // Taking it away again gives the third star back: the cap is not a wall (D92).
    selectDevice('Switch-1');
    await user.click(screen.getByRole('button', { name: ES['action.deleteDevice'] }));
    expect(within(missionRegion()).getByText(stars(3))).toBeTruthy();
  });

  // R3-002: the cap of material is the third star even when the mission asks for no design goal,
  // so the panel shows the mark and says the notice with its stars, as `missionStars` rates it.
  it('shows the stars of a mission that only caps the material (R3-002)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(
      user,
      missionCase({
        goals: [{ kind: 'online', deviceId: laptopId }],
        designGoals: [],
        materialLimit: { switch: 0, repeater: 0 },
        lockedIds: [],
      }),
    );

    const stars = (count: number): string => ES['levels.starsLabel'].replace('{stars}', String(count));
    // Nothing is met yet, so the mission is worth nothing — and the mark is still there.
    expect(within(missionRegion()).getByText(stars(0))).toBeTruthy();

    // The goal is met and the cap is respected: three stars, said by the mark and by the notice.
    await joinWifi(user);
    expect(within(missionRegion()).getByText(stars(3))).toBeTruthy();
    expect(within(missionRegion()).getByRole('status').textContent).toBe(
      ES['mission.doneStars'].replace('{stars}', stars(3)),
    );

    // A switch over a cap of none costs the third star, with no design goal in sight.
    await user.click(screen.getByRole('button', { name: ES['kind.switch'] }));
    expect(within(missionRegion()).getByText(stars(2))).toBeTruthy();
    expect(within(missionRegion()).getByRole('status').textContent).toBe(
      ES['mission.doneStars'].replace('{stars}', stars(2)),
    );
  });
});

/* ------------------------------------------------------------------------------------
 * 4. The fixed devices (S139)
 * ---------------------------------------------------------------------------------- */

describe('the devices a mission locks (S139, D84)', () => {
  it('wears the padlock and cannot be deleted, while the others can', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(designed()));

    const padlocks = screen.getAllByRole('img', { name: ES['canvas.fixed'] });
    expect(padlocks).toHaveLength(1);

    selectDevice('Router');
    expect(screen.queryByRole('button', { name: ES['action.deleteDevice'] })).toBeNull();

    selectDevice('Portátil-1');
    expect(screen.getByRole('button', { name: ES['action.deleteDevice'] })).toBeTruthy();
  });
});

/* ------------------------------------------------------------------------------------
 * 5. Reload, and the case of today (S141, D130)
 * ---------------------------------------------------------------------------------- */

describe('reloading the case (D130)', () => {
  it('keeps the mission when the student deletes the device a goal names (D130)', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await openCase(user, missionCase(designed()));

    // The laptop is no fixed device of the case, so deleting it is the student's to do.
    selectDevice('Portátil-1');
    await user.click(screen.getByRole('button', { name: ES['action.deleteDevice'] }));
    const gone = onlineSentence(ES['canvas.unknownDevice']);
    expect(metOf(missionRegion(), gone)).toBe('false');
    view.unmount();
    render(<App />);

    const panel = await screen.findByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByText(progress(ES, 0, 1))).toBeTruthy();
    expect(metOf(panel, gone)).toBe('false');
    expect(screen.getAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(1);
  });

  it('keeps the mission, its fixed devices and its material cap', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await openCase(user, missionCase(designed()));

    await waitFor(() => expect(window.localStorage.getItem(CASE_STORAGE_KEY)).not.toBeNull());
    const stored = JSON.parse(window.localStorage.getItem(CASE_STORAGE_KEY) ?? '{}') as {
      mision?: { fijos?: string[] };
    };
    expect(stored.mision?.fijos).toEqual([routerId]);

    view.unmount();
    render(<App />);

    const panel = await screen.findByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByText(progress(ES, 0, 1))).toBeTruthy();
    expect(within(panel).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();
    expect(screen.getAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(1);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it('looks exactly as today when the case has no mission (S141)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(null));

    expect(screen.getByRole('region', { name: ES['case.label'] })).toBeTruthy();
    expect(queryMissionRegion()).toBeNull();
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
    expect(screen.queryByText(ES['levels.designTitle'])).toBeNull();

    await waitFor(() => expect(window.localStorage.getItem(CASE_STORAGE_KEY)).not.toBeNull());
    const stored = JSON.parse(window.localStorage.getItem(CASE_STORAGE_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    expect(Object.keys(stored)).toEqual(['version', 'caso']);
  });
});

describe('entering a level clears the case and its mission (D132)', () => {
  it('swaps the mission panel for the goals of the level', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    await openCase(user, missionCase(fourGoals()));
    expect(missionRegion()).toBeTruthy();

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );

    expect(queryMissionRegion()).toBeNull();
    expect(screen.getByRole('region', { name: ES['levels.panelTitle'] })).toBeTruthy();
    expect(window.localStorage.getItem(CASE_STORAGE_KEY)).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * 6. English (D134)
 * ---------------------------------------------------------------------------------- */

describe('the mission in English (D134)', () => {
  it('writes the progress, the notice and the material in the language on screen', async () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const user = userEvent.setup();
    render(<App />);
    await openCase(user, missionCase(twoGoals()), EN);

    const panel = screen.getByRole('region', { name: EN['mission.panelTitle'] });
    expect(within(panel).getByText(EN['levels.progress'].replace('{done}', '0').replace('{total}', '2'))).toBeTruthy();
    expect(within(panel).getByText(EN['levels.goalOnline'].replace('{name}', 'Portátil-1'))).toBeTruthy();

    await joinWifi(user, EN);
    await rename(user, 'Portátil-Clase', EN);

    expect(within(panel).getByText(EN['levels.progress'].replace('{done}', '2').replace('{total}', '2'))).toBeTruthy();
    expect(within(panel).getByRole('status').textContent).toBe(EN['mission.done']);
    expect(EN['mission.done']).toBe('Mission complete!');
  });
});
