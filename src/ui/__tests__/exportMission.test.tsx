// @vitest-environment jsdom
/**
 * T3 — the teacher side of a mission: the builder of goals of the export dialog (S137–S139, S141,
 * D133, D134).
 *
 * Everything happens the way a teacher does it: the lab is on screen, «Compartir caso» is opened,
 * the objectives of each kind are added with the controls of the dialog, the extras are marked and
 * the link is copied. The mission the case really carries is read back with `decodeCase`, never
 * from an internal state, so the dialog and the codec cannot disagree about what was exported.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { decodeCase, encodeCase, type CaseMeta } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { levelsIn } from '../../domain/levels';
import type { Lab } from '../../domain/lab';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  type Mission,
  type MissionGoalKind,
} from '../../domain/mission';
import { MAX_NAME_LENGTH } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { caseLink } from '../caseLink';
import { ExportDialog } from '../components/ExportDialog';
import { chooseMoreOption } from './headerActions';
import { idOf as idInMissionLab, missionCase, missionLab } from './missionCase';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The lab the teacher has on screen: a router, a switch, two laptops and a phone (S24). */
const lab: Lab = createExampleLab(deviceNames('es'));

/** House 18, which has a plan and the rooms of the specification (D144, D145). */
function plannedHouse(): Lab {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'el-piso-de-estudiantes');
  if (level === undefined) throw new Error('there is no house 18');
  return level.startLab;
}

const META: CaseMeta = {
  titulo: 'Red del aula 2.ºB',
  consigna: 'Conecta todos los equipos',
  autor: 'Profa. Ruiz',
};

const idOf = (name: string, source: Lab = lab): string => {
  const device = source.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
};

/* ------------------------------------------------------------------------------------
 * The dialog and its sections
 * ---------------------------------------------------------------------------------- */

interface Rendered {
  onExported: ReturnType<typeof vi.fn>;
  setOpen: (open: boolean) => void;
}

/** The export dialog of the lab on screen, with the case and the mission in force. */
function renderDialog(
  options: { meta?: CaseMeta | null; mission?: Mission | null; source?: Lab } = {},
): Rendered {
  const onExported = vi.fn();
  const meta = options.meta === undefined ? META : options.meta;
  const mission = options.mission ?? null;
  const source = options.source ?? lab;
  const view = (open: boolean) => (
    <LanguageProvider>
      <ExportDialog
        open={open}
        lab={source}
        initialMeta={meta}
        initialMission={mission}
        onClose={vi.fn()}
        onExported={onExported}
      />
    </LanguageProvider>
  );
  const result = render(view(true));
  return { onExported, setOpen: (open: boolean) => result.rerender(view(open)) };
}

/** One of the two builders of the dialog, by the title of its section. */
function builder(name: string = ES['mission.goalsTitle']): HTMLElement {
  return screen.getByRole('region', { name });
}

function designBuilder(): HTMLElement {
  return builder(ES['mission.designTitle']);
}

/** The words of the language on screen, so one helper serves both catalogues (D134). */
type Label = Record<string, string>;

function selectIn(region: HTMLElement, label: string): HTMLSelectElement {
  return within(region).getByLabelText(label) as HTMLSelectElement;
}

function addButtonIn(region: HTMLElement, label: Label = ES): HTMLButtonElement {
  return within(region).getByRole('button', { name: label['mission.add'] }) as HTMLButtonElement;
}

function optionTexts(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((option) => option.textContent ?? '');
}

/** Adds one goal through the controls of a builder, as the teacher does it (S137). */
async function addGoal(
  user: User,
  goal: { kind?: MissionGoalKind; device?: string; band?: string; name?: string },
  region: HTMLElement = builder(),
  label: Label = ES,
): Promise<void> {
  if (goal.kind !== undefined) {
    await user.selectOptions(selectIn(region, label['mission.fieldKind']), goal.kind);
  }
  if (goal.device !== undefined) {
    await user.selectOptions(
      selectIn(region, label['mission.fieldDevice']),
      idOf(goal.device),
    );
  }
  if (goal.band !== undefined) {
    await user.selectOptions(selectIn(region, label['mission.fieldBand']), goal.band);
  }
  if (goal.name !== undefined) {
    const field = within(region).getByLabelText(label['mission.fieldName']);
    await user.clear(field);
    await user.type(field, goal.name);
  }
  await user.click(addButtonIn(region, label));
}

function linkField(): string {
  return (screen.getByLabelText(ES['export.linkLabel']) as HTMLTextAreaElement).value;
}

/** The mission the link on screen carries, read with the codec the student's app uses (S43). */
function exportedMission(): Mission | null {
  const decoded = decodeCase(linkField());
  if (!decoded.ok) {
    throw new Error(`expected a readable case, got ${decoded.failure.code}`);
  }
  return decoded.data.mission;
}

/** The stamp of the dialog itself: the panel above the canvas has a status of its own. */
function statusText(): string {
  return within(screen.getByRole('dialog')).getByRole('status').textContent ?? '';
}

function stubClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(writeText) },
  });
}

/** The sentence the student will read for a goal, from the catalogue of the levels (D132). */
function sentence(template: string, params: Record<string, string>): string {
  return Object.entries(params).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, value),
    template,
  );
}

const onlineSentence = (name: string, label: Label = ES): string =>
  sentence(label['levels.goalOnline'], { name });
const bandSentence = (name: string, band: string, label: Label = ES): string =>
  sentence(label['levels.goalBandIs'], { name, band });
const namedSentence = (name: string, target: string, label: Label = ES): string =>
  sentence(label['levels.goalDeviceNamed'], { name, target });


beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
  delete (window.navigator as unknown as Record<string, unknown>).clipboard;
});

/* ------------------------------------------------------------------------------------
 * 1. The objectives of the case (S137, S138)
 * ---------------------------------------------------------------------------------- */

describe('the section of objectives (S137)', () => {
  it('offers the five kinds of S138, labelled in the language on screen', () => {
    renderDialog();

    expect(optionTexts(selectIn(builder(), ES['mission.fieldKind']))).toEqual([
      ES['mission.kind.online'],
      ES['mission.kind.wired-online'],
      ES['mission.kind.band-is'],
      ES['mission.kind.manual-online'],
      ES['mission.kind.device-named'],
    ]);
  });

  it('offers only the devices each kind accepts (D131)', async () => {
    const user = userEvent.setup();
    renderDialog();

    const devices = (): string[] => optionTexts(selectIn(builder(), ES['mission.fieldDevice']));
    expect(devices()).toEqual(['Portátil-1', 'Portátil-2', 'Móvil-1']);

    await user.selectOptions(selectIn(builder(), ES['mission.fieldKind']), 'wired-online');
    expect(devices()).toEqual(['Portátil-1', 'Portátil-2']);

    await user.selectOptions(selectIn(builder(), ES['mission.fieldKind']), 'band-is');
    expect(devices()).toEqual(['Portátil-1', 'Portátil-2', 'Móvil-1']);

    await user.selectOptions(selectIn(builder(), ES['mission.fieldKind']), 'manual-online');
    expect(devices()).toEqual(['Portátil-1', 'Portátil-2', 'Móvil-1']);

    // D131: naming a device accepts every device but the Internet node.
    await user.selectOptions(selectIn(builder(), ES['mission.fieldKind']), 'device-named');
    expect(devices()).toEqual(['Router', 'Switch-1', 'Portátil-1', 'Portátil-2', 'Móvil-1']);
  });

  it('exports each kind with the datum it asks for, and lists the student sentences', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    await addGoal(user, { kind: 'wired-online', device: 'Portátil-2' });
    await addGoal(user, { kind: 'band-is', device: 'Portátil-1', band: '5' });
    await addGoal(user, { kind: 'manual-online', device: 'Móvil-1' });
    await addGoal(user, { kind: 'device-named', device: 'Router', name: 'Router-2B' });

    // The list says each goal with the sentence the student will read (D132).
    const list = builder();
    expect(within(list).getByText(onlineSentence('Portátil-1'))).toBeTruthy();
    expect(within(list).getByText(bandSentence('Portátil-1', ES['band.5']))).toBeTruthy();
    expect(within(list).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();

    expect(exportedMission()).toEqual({
      goals: [
        { kind: 'online', deviceId: idOf('Portátil-1') },
        { kind: 'wired-online', deviceId: idOf('Portátil-2') },
        { kind: 'band-is', deviceId: idOf('Portátil-1'), band: '5' },
        { kind: 'manual-online', deviceId: idOf('Móvil-1') },
        { kind: 'device-named', deviceId: idOf('Router'), name: 'Router-2B' },
      ],
      designGoals: [],
      lockedIds: [],
    } satisfies Mission);
  });

  it('prefills the name of a naming goal with the name the device has now', async () => {
    const user = userEvent.setup();
    renderDialog();

    const region = builder();
    await user.selectOptions(selectIn(region, ES['mission.fieldKind']), 'device-named');

    const field = within(region).getByLabelText(ES['mission.fieldName']) as HTMLInputElement;
    expect(field.value).toBe('Router');
    expect(field.maxLength).toBe(MAX_NAME_LENGTH);

    await user.selectOptions(selectIn(region, ES['mission.fieldDevice']), idOf('Switch-1'));
    expect(field.value).toBe('Switch-1');
  });

  it('removes a goal with its branded Quitar button (S137)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    await addGoal(user, { kind: 'online', device: 'Móvil-1' });

    await user.click(
      screen.getByRole('button', { name: `${ES['mission.remove']} — ${onlineSentence('Portátil-1')}` }),
    );

    expect(within(builder()).queryByText(onlineSentence('Portátil-1'))).toBeNull();
    expect(exportedMission()?.goals).toEqual([
      { kind: 'online', deviceId: idOf('Móvil-1') },
    ]);
  });

  it('refuses a goal that is already in the list', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });

    expect(addButtonIn(builder()).disabled).toBe(true);
    expect(within(builder()).getByText(ES['mission.duplicate'])).toBeTruthy();
    expect(exportedMission()?.goals).toHaveLength(1);
  });

  it('disables Añadir at the cap of goals (D128)', async () => {
    const user = userEvent.setup();
    renderDialog();

    const goals: { kind: MissionGoalKind; device: string; band?: string }[] = [
      { kind: 'online', device: 'Portátil-1' },
      { kind: 'online', device: 'Portátil-2' },
      { kind: 'online', device: 'Móvil-1' },
      { kind: 'wired-online', device: 'Portátil-1' },
      { kind: 'wired-online', device: 'Portátil-2' },
      { kind: 'band-is', device: 'Portátil-1', band: '2.4' },
      { kind: 'band-is', device: 'Portátil-2', band: '2.4' },
      { kind: 'band-is', device: 'Móvil-1', band: '2.4' },
      { kind: 'band-is', device: 'Portátil-1', band: '5' },
      { kind: 'band-is', device: 'Portátil-2', band: '5' },
      { kind: 'band-is', device: 'Móvil-1', band: '5' },
      { kind: 'manual-online', device: 'Móvil-1' },
    ];
    expect(goals).toHaveLength(MAX_MISSION_GOALS);

    for (const goal of goals) await addGoal(user, goal);

    expect(exportedMission()?.goals).toHaveLength(MAX_MISSION_GOALS);
    expect(addButtonIn(builder()).disabled).toBe(true);
    expect(
      within(builder()).getByText(sentence(ES['mission.cap'], { max: String(MAX_MISSION_GOALS) })),
    ).toBeTruthy();
  });

  it('disables Añadir at the cap of design goals (D128)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    for (let index = 0; index < MAX_MISSION_DESIGN_GOALS; index += 1) {
      await addGoal(
        user,
        { kind: 'device-named', device: 'Router', name: `Router-${index}` },
        designBuilder(),
      );
    }

    expect(exportedMission()?.designGoals).toHaveLength(MAX_MISSION_DESIGN_GOALS);
    expect(addButtonIn(designBuilder()).disabled).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------
 * 2. The extras (S139)
 * ---------------------------------------------------------------------------------- */

describe('the extras of a mission (S139)', () => {
  it('locks the devices the teacher marks and caps the material', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    await addGoal(
      user,
      { kind: 'device-named', device: 'Router', name: 'Router-2B' },
      designBuilder(),
    );

    // S139: one checkbox per device, and the Internet node is never a device of the case.
    expect(screen.queryByRole('checkbox', { name: 'Internet' })).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Router' }));
    await user.click(screen.getByRole('checkbox', { name: 'Switch-1' }));

    await user.type(screen.getByLabelText(ES['mission.materialSwitch']), '1');
    await user.type(screen.getByLabelText(ES['mission.materialRepeater']), '2');

    expect(exportedMission()).toEqual({
      goals: [{ kind: 'online', deviceId: idOf('Portátil-1') }],
      designGoals: [{ kind: 'device-named', deviceId: idOf('Router'), name: 'Router-2B' }],
      materialLimit: { switch: 1, repeater: 2 },
      lockedIds: [idOf('Router'), idOf('Switch-1')],
    });
  });

  it('writes no material cap when both numbers are empty', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' });

    expect(exportedMission()?.materialLimit).toBeUndefined();

    // One of the two is enough to export the cap, and the empty one counts as none allowed.
    await user.type(screen.getByLabelText(ES['mission.materialSwitch']), '3');
    expect(exportedMission()?.materialLimit).toEqual({ switch: 3, repeater: 0 });
  });

  it('keeps the extras on screen but out of the case when there is no objective (D133)', () => {
    renderDialog();

    // The two builders, the checkboxes and the two numbers are there, and none of them works.
    expect(addButtonIn(designBuilder()).disabled).toBe(true);
    expect(selectIn(designBuilder(), ES['mission.fieldKind']).disabled).toBe(true);
    expect(screen.getByText(ES['mission.needGoal'])).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Router' }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(ES['mission.materialSwitch']) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect((screen.getByLabelText(ES['mission.materialRepeater']) as HTMLInputElement).disabled).toBe(
      true,
    );

    // S141: no goal, no mission — and the payload is exactly the one of a case without a mission.
    expect(exportedMission()).toBeNull();
    const encoded = encodeCase({ meta: META, lab });
    if (!encoded.ok) throw new Error(`expected ok, got ${encoded.failure.code}`);
    expect(linkField()).toBe(
      caseLink(encoded.payload, window.location.origin, window.location.pathname),
    );
  });
});

/* ------------------------------------------------------------------------------------
 * 3. The mission travels with the case (D133)
 * ---------------------------------------------------------------------------------- */

describe('the teacher exports and keeps the mission (D133)', () => {
  it('shows the mission panel of the case it has just shared', async () => {
    const user = userEvent.setup();
    const onExported = vi.fn();
    stubClipboard(() => Promise.resolve());
    render(
      <LanguageProvider>
        <ExportDialog
          open
          lab={lab}
          initialMeta={META}
          initialMission={null}
          onClose={vi.fn()}
          onExported={onExported}
        />
      </LanguageProvider>,
    );

    await addGoal(user, { kind: 'device-named', device: 'Router', name: 'Router-2B' });
    await user.click(screen.getByRole('button', { name: ES['export.actionCopy'] }));
    await waitFor(() => expect(statusText()).toBe(ES['export.copied']));

    // The whole mission is what the dialog reports, so the app can store it as it arrived.
    expect(onExported).toHaveBeenCalledWith(META, {
      goals: [{ kind: 'device-named', deviceId: idOf('Router'), name: 'Router-2B' }],
      designGoals: [],
      lockedIds: [],
    } satisfies Mission);
  });

  it('opens prefilled with the mission of the case on screen', async () => {
    const user = userEvent.setup();
    const mission: Mission = {
      goals: [{ kind: 'online', deviceId: idOf('Portátil-1') }],
      designGoals: [{ kind: 'device-named', deviceId: idOf('Router'), name: 'Router-2B' }],
      materialLimit: { switch: 1, repeater: 0 },
      lockedIds: [idOf('Switch-1')],
    };
    renderDialog({ mission });

    expect(within(builder()).getByText(onlineSentence('Portátil-1'))).toBeTruthy();
    expect(within(designBuilder()).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Switch-1' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByLabelText(ES['mission.materialSwitch']) as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText(ES['mission.materialRepeater']) as HTMLInputElement).value).toBe(
      '0',
    );

    // Re-exporting the mission exports it as it was, and a new goal joins it.
    await addGoal(user, { kind: 'online', device: 'Móvil-1' });
    expect(exportedMission()).toEqual({
      goals: [
        { kind: 'online', deviceId: idOf('Portátil-1') },
        { kind: 'online', deviceId: idOf('Móvil-1') },
      ],
      designGoals: mission.designGoals,
      materialLimit: { switch: 1, repeater: 0 },
      lockedIds: mission.lockedIds,
    } satisfies Mission);
  });

  it('drops the goals whose device the lab no longer has, and says so', () => {
    const source = missionLab();
    const laptopId = idInMissionLab(source, 'Portátil-1');
    const routerId = idInMissionLab(source, 'Router');
    const mission: Mission = {
      goals: [
        { kind: 'online', deviceId: laptopId },
        { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      ],
      designGoals: [],
      lockedIds: [],
    };
    renderDialog({ mission, source: without(source, laptopId) });

    expect(screen.getByText(ES['mission.droppedOne'])).toBeTruthy();
    expect(within(builder()).queryByText(onlineSentence(ES['canvas.unknownDevice']))).toBeNull();
    expect(within(builder()).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();

    // The case still encodes: the dropped goal never reaches `encodeCase` (T2 risk note).
    expect(exportedMission()?.goals).toEqual([
      { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
    ]);
  });
});

describe('a placement goal prefilled against the plan (R3-002)', () => {
  it('drops a placement goal whose room the lab does not have, and says so', () => {
    const source = plannedHouse();
    const mission: Mission = {
      goals: [
        { kind: 'placed', deviceKind: 'laptop', roomId: 'attic', via: 'online', count: 1 },
        { kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 },
      ],
      designGoals: [],
      lockedIds: [],
    };
    renderDialog({ mission, source });

    expect(screen.getByText(ES['mission.droppedOne'])).toBeTruthy();
    expect(
      within(builder()).queryByText('Un port�til en esa habitaci�n que llegue a Internet'),
    ).toBeNull();
    expect(
      within(builder()).getByText('Una Smart TV en la cocina que llegue a Internet'),
    ).toBeTruthy();
    // The case still encodes: the stale goal never reaches `encodeCase`.
    expect(exportedMission()?.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 },
    ]);
  });

  it('drops placement goals when the lab has no plan, even if the rooms are still there', () => {
    const { plan: _plan, ...withoutPlan } = plannedHouse();
    const mission: Mission = {
      goals: [{ kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 }],
      designGoals: [
        { kind: 'placed', deviceKind: 'phone', roomId: 'living', via: 'wifi', count: 1 },
      ],
      lockedIds: [],
    };
    renderDialog({ mission, source: withoutPlan as Lab });

    expect(screen.getByText(sentence(ES['mission.droppedMany'], { count: '2' }))).toBeTruthy();
    expect(
      within(builder()).queryByText('Una Smart TV en la cocina que llegue a Internet'),
    ).toBeNull();
    expect(exportedMission()).toBeNull();
  });
});

/** The lab without one of its devices, as the app has it after the student deletes it. */
function without(source: Lab, deviceId: string): Lab {
  return {
    ...source,
    devices: source.devices.filter((device) => device.id !== deviceId),
    links: source.links.filter(
      (link) => link.a.deviceId !== deviceId && link.b.deviceId !== deviceId,
    ),
  };
}

/* ------------------------------------------------------------------------------------
 * 4. The app: the teacher's own mission (D133)
 * ---------------------------------------------------------------------------------- */

/** A caption of the canvas, which is an SVG `<text>` and not a paragraph (S29). */
function canvasCaption(name: string): Element {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  return caption;
}

async function loadExample(user: User): Promise<void> {
  await chooseMoreOption(user, ES['header.loadExample']);
}

describe('the app keeps the mission of the case it exported (D133)', () => {
  it('shows the mission panel of a case that has just been shared', async () => {
    const user = userEvent.setup();
    stubClipboard(() => Promise.resolve());
    render(<App />);

    await loadExample(user);
    await chooseMoreOption(user, ES['header.shareCase']);
    await user.type(screen.getByLabelText(ES['export.fieldTitle']), META.titulo);
    await addGoal(user, { kind: 'device-named', device: 'Router', name: 'Router-2B' });
    await user.click(screen.getByRole('button', { name: ES['export.actionCopy'] }));
    await waitFor(() => expect(statusText()).toBe(ES['export.copied']));

    const panel = screen.getByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByRole('heading', { name: META.titulo })).toBeTruthy();
    expect(within(panel).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();
  });

  it('reopens the dialog with the mission it shared', async () => {
    const user = userEvent.setup();
    stubClipboard(() => Promise.resolve());
    render(<App />);

    await loadExample(user);
    await chooseMoreOption(user, ES['header.shareCase']);
    await addGoal(user, { kind: 'online', device: 'Portátil-1' });
    await user.click(screen.getByRole('button', { name: ES['export.actionCopy'] }));
    await waitFor(() => expect(statusText()).toBe(ES['export.copied']));
    await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));

    await chooseMoreOption(user, ES['header.shareCase']);
    expect(within(builder()).getByText(onlineSentence('Portátil-1'))).toBeTruthy();
  });

  it('opens an imported mission prefilled and drops the goal of a deleted device', async () => {
    const user = userEvent.setup();
    const source = missionLab();
    const laptopId = idInMissionLab(source, 'Portátil-1');
    const routerId = idInMissionLab(source, 'Router');
    const mission: Mission = {
      goals: [
        { kind: 'online', deviceId: laptopId },
        { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      ],
      designGoals: [],
      lockedIds: [],
    };
    render(<App />);

    await chooseMoreOption(user, ES['header.importCase']);
    fireEvent.change(screen.getByLabelText(ES['import.fieldLabel']), {
      target: { value: missionCase(mission) },
    });
    await user.click(screen.getByRole('button', { name: ES['import.action'] }));
    await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));

    // The student deletes the laptop, which the first goal names (R3-001: the goal stays).
    fireEvent.click(canvasCaption('Portátil-1'));
    await user.click(screen.getByRole('button', { name: ES['action.deleteDevice'] }));

    // D141: an imported mission is received, so the editor is reached through «Editar como misión
    // nueva» and not through the share option, which hands it in.
    await chooseMoreOption(user, ES['header.editAsMission']);

    expect(screen.getByText(ES['mission.droppedOne'])).toBeTruthy();
    expect(within(builder()).getByText(namedSentence('Router', 'Router-2B'))).toBeTruthy();
    expect(exportedMission()?.goals).toEqual([
      { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
    ]);
  });
});

/* ------------------------------------------------------------------------------------
 * 5. English (D134)
 * ---------------------------------------------------------------------------------- */

describe('the builder in English (D134)', () => {
  it('writes the sections, the kinds and the two actions in the language on screen', async () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const user = userEvent.setup();
    renderDialog();

    const goals = screen.getByRole('region', { name: EN['mission.goalsTitle'] });
    expect(within(goals).getByText(EN['mission.goalsHint'])).toBeTruthy();
    // With no goal the extras say why they are off, in English too.
    expect(screen.getByText(EN['mission.needGoal'])).toBeTruthy();
    expect(optionTexts(selectIn(goals, EN['mission.fieldKind']))).toEqual([
      EN['mission.kind.online'],
      EN['mission.kind.wired-online'],
      EN['mission.kind.band-is'],
      EN['mission.kind.manual-online'],
      EN['mission.kind.device-named'],
    ]);
    expect(screen.getByRole('region', { name: EN['mission.designTitle'] })).toBeTruthy();
    expect(screen.getByRole('region', { name: EN['mission.lockedTitle'] })).toBeTruthy();
    expect(screen.getByRole('region', { name: EN['mission.materialTitle'] })).toBeTruthy();

    await addGoal(user, { kind: 'online', device: 'Portátil-1' }, goals, EN);
    expect(
      screen.getByRole('button', {
        name: `${EN['mission.remove']} — ${onlineSentence('Portátil-1', EN)}`,
      }),
    ).toBeTruthy();
    expect(
      within(goals).getByText(sentence(EN['mission.cap'], { max: String(MAX_MISSION_GOALS) })),
    ).toBeTruthy();
    expect(within(goals).queryByText(EN['mission.needGoal'])).toBeNull();
  });
});
