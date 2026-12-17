// @vitest-environment jsdom
/**
 * T5 — the warning of a goal that cannot be met (S142, D137).
 *
 * The teacher builds a mission of the house 18 «El piso de estudiantes», whose bedrooms have no
 * wall socket (S131, D124): «Portátil-1 navega por cable» can only be met if the student moves the
 * laptop, and it cannot be met at all once the laptop and the router are fixed. Everything happens
 * the way the teacher does it — the goals are added with the controls of the dialog, the fixed
 * devices are marked with their checkboxes — and the case is read back with `decodeCase`, so the
 * warning can neither block the export nor change what the case carries.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeCase } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { levelsIn, type LevelId } from '../../domain/levels';
import type { Lab } from '../../domain/lab';
import type { Mission, MissionGoal, MissionGoalKind } from '../../domain/mission';
import { deviceNames } from '../../i18n';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ExportDialog } from '../components/ExportDialog';

type User = ReturnType<typeof userEvent.setup>;

/** The house 18 in Spanish: the router in the hall and two laptops in bedrooms without a socket. */
function flat(): Lab {
  const level = levelsIn(deviceNames('es')).find(
    (candidate) => candidate.id === 'el-piso-de-estudiantes',
  );
  if (level === undefined) throw new Error('there is no house 18');
  return level.startLab;
}

const idOf = (lab: Lab, name: string): string => {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
};

const BEDROOM = ES['room.dormitorio'];
const HALL = ES['room.entrada'];

/** The sentence of a warning, with the room already written by `roomName` (D120, D137). */
function warning(template: string, room: string): string {
  return template.replace('{room}', room);
}

interface Rendered {
  lab: Lab;
}

/** The dialog of the house on screen, which knows the level so the rooms have their names. */
function renderDialog(
  options: { levelId?: LevelId | null; source?: Lab; mission?: Mission | null } = {},
): Rendered {
  const lab = options.source ?? flat();
  const levelId = options.levelId === undefined ? 'el-piso-de-estudiantes' : options.levelId;
  render(
    <LanguageProvider>
      <ExportDialog
        open
        lab={lab}
        levelId={levelId}
        initialMeta={{ titulo: 'Red del aula 2.ºB', consigna: '', autor: '' }}
        initialMission={options.mission ?? null}
        onClose={vi.fn()}
        onExported={vi.fn()}
      />
    </LanguageProvider>,
  );
  return { lab };
}

function builder(label: string = ES['mission.goalsTitle']): HTMLElement {
  return screen.getByRole('region', { name: label });
}

function selectIn(region: HTMLElement, label: string): HTMLSelectElement {
  return within(region).getByLabelText(label) as HTMLSelectElement;
}

async function addGoal(
  user: User,
  goal: { kind: MissionGoalKind; device: string },
  options: { region?: HTMLElement; lab?: Lab } = {},
): Promise<void> {
  const region = options.region ?? builder();
  const lab = options.lab ?? flat();
  await user.selectOptions(selectIn(region, ES['mission.fieldKind']), goal.kind);
  await user.selectOptions(selectIn(region, ES['mission.fieldDevice']), idOf(lab, goal.device));
  await user.click(within(region).getByRole('button', { name: ES['mission.add'] }));
}

/** The row of the list that carries that goal, which is what the note is tied to. */
function goalItem(region: HTMLElement, sentence: string): HTMLElement {
  const text = within(region).getByText(sentence);
  const item = text.closest('li');
  if (item === null) throw new Error(`the goal ${sentence} is in no row`);
  return item;
}

/** The note on screen, which is what a screen reader reads next to the goal (D137). */
function noteOf(item: HTMLElement): HTMLElement {
  return within(item).getByRole('note');
}

function linkField(): string {
  return (screen.getByLabelText(ES['export.linkLabel']) as HTMLTextAreaElement).value;
}

function exportedMission(): Mission | null {
  const decoded = decodeCase(linkField());
  if (!decoded.ok) throw new Error(`expected a readable case, got ${decoded.failure.code}`);
  return decoded.data.mission;
}

/** The sentence the student will read for a goal, from the catalogue of the levels (D132). */
function goalSentence(template: string, params: Record<string, string>): string {
  return Object.entries(params).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, value),
    template,
  );
}

const wiredSentence = (name: string): string =>
  goalSentence(ES['levels.goalWiredOnline'], { name });

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------------------------
 * 1. The two warnings of D137
 * ---------------------------------------------------------------------------------- */

describe('the warning of an impossible goal (S142, D137)', () => {
  it('warns that the student has to move a device, and names the room without a socket', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' });

    const item = goalItem(builder(), wiredSentence('Portátil-1'));
    const note = noteOf(item);
    expect(note.textContent).toBe(warning(ES['mission.needsMove'], BEDROOM));
    // The note belongs to the goal: a screen reader reads it with the sentence it explains.
    expect(item.getAttribute('aria-describedby')).toBe(note.id);
  });

  it('warns that the goal cannot be met once the two devices involved are fixed', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' });
    const item = (): HTMLElement => goalItem(builder(), wiredSentence('Portátil-1'));

    // The router alone fixed still leaves the laptop to move.
    await user.click(screen.getByRole('checkbox', { name: 'Router' }));
    expect(noteOf(item()).textContent).toBe(warning(ES['mission.needsMove'], BEDROOM));

    // The laptop fixed too: nothing can move any more, so the goal is impossible.
    await user.click(screen.getByRole('checkbox', { name: 'Portátil-1' }));
    expect(noteOf(item()).textContent).toBe(warning(ES['mission.impossible'], BEDROOM));

    // Unmarking a device gives the student a move back, and the note says so again.
    await user.click(screen.getByRole('checkbox', { name: 'Portátil-1' }));
    expect(noteOf(item()).textContent).toBe(warning(ES['mission.needsMove'], BEDROOM));
  });

  it('judges the fibre by the router alone, because a free laptop adds no socket', async () => {
    const user = userEvent.setup();
    // A case whose plan has no socket in the hall: the fibre has no way in except the router's move.
    const house = flat();
    const bare: Lab = {
      ...house,
      sockets: (house.sockets ?? []).filter((socket) => socket.roomId !== 'hall'),
    };
    renderDialog({ source: bare });

    await addGoal(user, { kind: 'online', device: 'Portátil-1' }, { lab: bare });
    const item = (): HTMLElement =>
      goalItem(builder(), goalSentence(ES['levels.goalOnline'], { name: 'Portátil-1' }));

    // The laptop free and the router fixed: moving the laptop cannot give the hall its socket, so
    // the goal is already impossible however the laptop stands (R3-001).
    await user.click(screen.getByRole('checkbox', { name: 'Router' }));
    expect(noteOf(item()).textContent).toBe(warning(ES['mission.impossible'], HALL));

    // With the router free the student can move it, so the goal needs a move and no more.
    await user.click(screen.getByRole('checkbox', { name: 'Router' }));
    expect(noteOf(item()).textContent).toBe(warning(ES['mission.needsMove'], HALL));
  });

  it('leaves a goal that the lab can satisfy without a note', async () => {
    const user = userEvent.setup();
    renderDialog();

    // The laptop reaches the Internet over the WiFi of the router of the hall, socket or not.
    await addGoal(user, { kind: 'online', device: 'Portátil-1' });

    const item = goalItem(builder(), goalSentence(ES['levels.goalOnline'], { name: 'Portátil-1' }));
    expect(within(item).queryByRole('note')).toBeNull();
    expect(item.getAttribute('aria-describedby')).toBeNull();
  });

  it('warns about a goal of «buen diseño» just the same (D137)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    await addGoal(
      user,
      { kind: 'wired-online', device: 'Portátil-2' },
      { region: builder(ES['mission.designTitle']) },
    );

    const item = goalItem(builder(ES['mission.designTitle']), wiredSentence('Portátil-2'));
    expect(noteOf(item).textContent).toBe(warning(ES['mission.needsMove'], BEDROOM));
  });

  it('names the room from the plan of the lab even when no level is active (D144)', async () => {
    const user = userEvent.setup();
    // A case opened in the free lab: the plan travels with the lab, so the room has its name.
    renderDialog({ levelId: null });

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' });

    const item = goalItem(builder(), wiredSentence('Portátil-1'));
    expect(noteOf(item).textContent).toBe(warning(ES['mission.needsMove'], BEDROOM));
  });

  it('falls back to the unknown-room word when neither the level nor the lab knows a plan', async () => {
    const user = userEvent.setup();
    const { plan: _plan, ...withoutPlan } = flat();
    renderDialog({ levelId: null, source: withoutPlan });

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' });

    const item = goalItem(builder(), wiredSentence('Portátil-1'));
    expect(noteOf(item).textContent).toBe(warning(ES['mission.needsMove'], ES['cables.unknownRoom']));
  });
});

/* ------------------------------------------------------------------------------------
 * 3. What the builder already did (D133, S141)
 * ---------------------------------------------------------------------------------- */

describe('the builder keeps its rows and its silence (D133, S141)', () => {
  it('keeps the sentence and the branded Quitar, and warns about nothing in a lab with no plan', async () => {
    const user = userEvent.setup();
    const example = createExampleLab(deviceNames('es'));
    // The free lab: no plan, so no wall socket can be missing (D117, D137).
    renderDialog({ source: example, levelId: null });

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' }, { lab: example });

    const item = goalItem(builder(), wiredSentence('Portátil-1'));
    expect(within(item).queryByRole('note')).toBeNull();
    // D133: the row still removes itself with the sentence as its accessible name.
    expect(
      within(item).getByRole('button', {
        name: `${ES['mission.remove']} — ${wiredSentence('Portátil-1')}`,
      }),
    ).toBeTruthy();
    // S141: the case carries the mission of T3, with no field for a warning.
    expect(exportedMission()).toEqual({
      goals: [{ kind: 'wired-online', deviceId: idOf(example, 'Portátil-1') }],
      designGoals: [],
      lockedIds: [],
    } satisfies Mission);
  });
});

/* ------------------------------------------------------------------------------------
 * 3. The warning never blocks the export (S142, D137)
 * ---------------------------------------------------------------------------------- */

describe('the warning does not block the export (S142, D137)', () => {
  it('shares the case of a mission with an impossible goal, unchanged by its warning', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(() => Promise.resolve()) },
    });
    renderDialog();
    const expected: MissionGoal = { kind: 'wired-online', deviceId: idOf(flat(), 'Portátil-1') };

    await addGoal(user, { kind: 'wired-online', device: 'Portátil-1' });
    await user.click(screen.getByRole('checkbox', { name: 'Router' }));
    await user.click(screen.getByRole('checkbox', { name: 'Portátil-1' }));

    // The warning is on screen and the two actions are still on.
    expect(noteOf(goalItem(builder(), wiredSentence('Portátil-1'))).textContent).toBe(
      warning(ES['mission.impossible'], BEDROOM),
    );
    const copy = screen.getByRole('button', { name: ES['export.actionCopy'] }) as HTMLButtonElement;
    expect(copy.disabled).toBe(false);

    // The case carries exactly the mission the teacher built: a warning is no field of it.
    expect(exportedMission()).toEqual({
      goals: [expected],
      designGoals: [],
      lockedIds: [idOf(flat(), 'Router'), idOf(flat(), 'Portátil-1')],
    });

    await user.click(copy);
    expect(await screen.findByText(ES['export.copied'])).toBeTruthy();
    delete (window.navigator as unknown as Record<string, unknown>).clipboard;
  });
});
