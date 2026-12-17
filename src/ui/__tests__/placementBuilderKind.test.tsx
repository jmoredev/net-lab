// @vitest-environment jsdom
/**
 * T3a — the kind «Equipo en una habitación» of the mission builder (D145): offered only on a lab
 * with a plan and rooms, adding the placement goal with the sentence the student reads, refusing
 * a duplicate, honouring both caps, working in «Buen diseño» and travelling in the exported case
 * (D146).
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeCase, type CaseMeta } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { levelsIn } from '../../domain/levels';
import type { Lab } from '../../domain/lab';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  type Mission,
  type MissionGoal,
} from '../../domain/mission';
import type { PlacedDeviceKind, PlacedVia } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { ExportDialog } from '../components/ExportDialog';

type User = ReturnType<typeof userEvent.setup>;

const META: CaseMeta = {
  titulo: 'Proyecto de la casa',
  consigna: '',
  autor: 'Profa. Ruiz',
};

/** The family house (19), whose kitchens, living room, bathroom, hall, bedroom and study all differ. */
function house(): Lab {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'la-casa-familiar');
  if (level === undefined) throw new Error('there is no house 19');
  return level.startLab;
}

function example(): Lab {
  return createExampleLab(deviceNames('es'));
}

function renderDialog(options: { source?: Lab; levelId?: string | null } = {}): void {
  const source = options.source ?? house();
  const levelId = options.levelId === undefined ? 'la-casa-familiar' : options.levelId;
  render(
    <LanguageProvider>
      <ExportDialog
        open
        lab={source}
        levelId={levelId as never}
        initialMeta={META}
        initialMission={null}
        onClose={vi.fn()}
        onExported={vi.fn()}
      />
    </LanguageProvider>,
  );
}

function builder(name: string = ES['mission.goalsTitle']): HTMLElement {
  return screen.getByRole('region', { name });
}

function designBuilder(): HTMLElement {
  return builder(ES['mission.designTitle']);
}

function selectIn(region: HTMLElement, label: string): HTMLSelectElement {
  return within(region).getByLabelText(label) as HTMLSelectElement;
}

function optionTexts(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((option) => option.textContent ?? '');
}

function optionValues(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((option) => option.value);
}

function addButtonIn(region: HTMLElement, label: string = ES['mission.add']): HTMLButtonElement {
  return within(region).getByRole('button', { name: label }) as HTMLButtonElement;
}

function linkField(): string {
  return (screen.getByLabelText(ES['export.linkLabel']) as HTMLTextAreaElement).value;
}

function exportedMission(): Mission | null {
  const decoded = decodeCase(linkField());
  if (!decoded.ok) throw new Error(`expected a readable case, got ${decoded.failure.code}`);
  return decoded.data.mission;
}

const SPANISH_KINDS = [
  ES['mission.kind.online'],
  ES['mission.kind.wired-online'],
  ES['mission.kind.band-is'],
  ES['mission.kind.manual-online'],
  ES['mission.kind.device-named'],
];

interface PlacedDraft {
  deviceKind?: PlacedDeviceKind;
  room?: string;
  via?: PlacedVia;
  count?: string;
}

/** Adds one placement goal through the controls, as the teacher does it in either builder. */
async function addPlaced(
  user: User,
  goal: PlacedDraft = {},
  region: HTMLElement = builder(),
  labels: { kind: string; deviceKind: string; room: string; via: string; count: string; add: string } = {
    kind: ES['mission.fieldKind'],
    deviceKind: 'Tipo de equipo',
    room: 'Habitación',
    via: 'Condición',
    count: 'Cantidad',
    add: ES['mission.add'],
  },
): Promise<void> {
  await user.selectOptions(selectIn(region, labels.kind), 'placed');
  if (goal.deviceKind !== undefined) {
    await user.selectOptions(selectIn(region, labels.deviceKind), goal.deviceKind);
  }
  if (goal.room !== undefined) {
    await user.selectOptions(selectIn(region, labels.room), goal.room);
  }
  if (goal.via !== undefined) {
    await user.selectOptions(selectIn(region, labels.via), goal.via);
  }
  if (goal.count !== undefined) {
    const field = within(region).getByLabelText(labels.count);
    await user.clear(field);
    await user.type(field, goal.count);
  }
  await user.click(addButtonIn(region, labels.add));
}

const deviceKinds: PlacedDeviceKind[] = ['laptop', 'desktop', 'phone', 'tv', 'console', 'printer'];
const vias: PlacedVia[] = ['online', 'wired', 'wifi', '5ghz'];

/** The conditions each client kind supports (R3-001): a phone has no cable, a desktop no radio. */
const supportedViasFor = (deviceKind: PlacedDeviceKind): PlacedVia[] =>
  deviceKind === 'phone'
    ? vias.filter((via) => via !== 'wired')
    : deviceKind === 'desktop'
      ? vias.filter((via) => via !== 'wifi' && via !== '5ghz')
      : [...vias];

const distinctGoals = (count: number): { deviceKind: PlacedDeviceKind; via: PlacedVia }[] => {
  const all: { deviceKind: PlacedDeviceKind; via: PlacedVia }[] = [];
  for (const deviceKind of deviceKinds) {
    for (const via of supportedViasFor(deviceKind)) all.push({ deviceKind, via });
  }
  return all.slice(0, count);
};

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('the placement kind is offered only with a plan and rooms (D145)', () => {
  it('hides it on the example lab, on rooms without a plan and on a plan without rooms', () => {
    renderDialog({ source: example(), levelId: null });
    expect(optionTexts(selectIn(builder(), ES['mission.fieldKind']))).toEqual(SPANISH_KINDS);
    expect(optionValues(selectIn(builder(), ES['mission.fieldKind']))).not.toContain('placed');

    cleanup();
    renderDialog({ source: { ...house(), plan: undefined }, levelId: null });
    expect(optionTexts(selectIn(builder(), ES['mission.fieldKind']))).toEqual(SPANISH_KINDS);

    cleanup();
    renderDialog({ source: { ...house(), rooms: undefined, sockets: undefined }, levelId: null });
    expect(optionTexts(selectIn(builder(), ES['mission.fieldKind']))).toEqual(SPANISH_KINDS);
  });

  it('lists it last on a house plan and shows its four controls with plan rooms in plan order', async () => {
    const user = userEvent.setup();
    renderDialog();

    const kindSelect = selectIn(builder(), ES['mission.fieldKind']);
    expect(optionTexts(kindSelect)).toEqual([...SPANISH_KINDS, 'Equipo en una habitación']);
    expect(optionValues(kindSelect)).toContain('placed');

    await user.selectOptions(kindSelect, 'placed');
    const region = builder();
    expect(within(region).queryByLabelText(ES['mission.fieldDevice'])).toBeNull();

    const deviceKindsSelect = selectIn(region, 'Tipo de equipo');
    expect(optionTexts(deviceKindsSelect)).toEqual([
      'Portátil',
      'Ordenador',
      'Móvil',
      'Smart TV',
      'Consola',
      'Impresora',
    ]);
    expect(optionValues(deviceKindsSelect)).toEqual(deviceKinds);

    const roomSelect = selectIn(region, 'Habitación');
    expect(optionTexts(roomSelect)).toEqual([
      'Cocina',
      'Salón',
      'Baño',
      'Entrada',
      'Dormitorio',
      'Estudio',
    ]);
    expect(optionValues(roomSelect)).toEqual([
      'kitchen',
      'living',
      'bathroom',
      'hall',
      'bedroom',
      'study',
    ]);

    expect(optionTexts(selectIn(region, 'Condición'))).toEqual([
      'llega a Internet',
      'por cable',
      'por WiFi',
      'por WiFi en 5 GHz',
    ]);

    const count = within(region).getByLabelText('Cantidad') as HTMLInputElement;
    expect(count.value).toBe('1');
    expect(count.min).toBe('1');
    expect(count.max).toBe('9');
  });
});

describe('adding a placement goal (D145)', () => {
  it('shows the sentence the student will read and round-trips through the exported case', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addPlaced(user, { deviceKind: 'tv', room: 'kitchen', via: 'online' });
    expect(within(builder()).getByText('Una Smart TV en la cocina que llegue a Internet')).toBeTruthy();

    await addPlaced(user, { deviceKind: 'laptop', room: 'study', via: 'wired', count: '2' });
    expect(
      within(builder()).getByText('2 portátiles en el estudio conectados por cable'),
    ).toBeTruthy();

    // The warning of the tomas de pared is the one of any other goal, with the room named by the plan.
    await addPlaced(user, { deviceKind: 'desktop', room: 'bedroom', via: 'wired', count: '1' });
    expect(
      within(builder()).getByText(
        ES['mission.needsMove'].replace('{room}', ES['room.dormitorio']),
      ),
    ).toBeTruthy();

    const decoded = decodeCase(linkField());
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.data.lab.plan).toBe('la-casa-familiar');
    expect(decoded.data.mission).toEqual({
      goals: [
        { kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 },
        { kind: 'placed', deviceKind: 'laptop', roomId: 'study', via: 'wired', count: 2 },
        { kind: 'placed', deviceKind: 'desktop', roomId: 'bedroom', via: 'wired', count: 1 },
      ],
      designGoals: [],
      lockedIds: [],
    } satisfies Mission);
  });

  it('refuses a duplicate with the same device kind, room and condition, whatever the count', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addPlaced(user, { deviceKind: 'tv', room: 'kitchen', via: 'online' });
    const region = builder();

    expect(addButtonIn(region).disabled).toBe(true);
    expect(within(region).getByText(ES['mission.duplicate'])).toBeTruthy();

    const count = within(region).getByLabelText('Cantidad');
    await user.clear(count);
    await user.type(count, '3');
    expect(addButtonIn(region).disabled).toBe(true);

    // A different condition is another goal and can be added.
    await user.selectOptions(selectIn(region, 'Condición'), 'wired');
    expect(addButtonIn(region).disabled).toBe(false);
    await user.click(addButtonIn(region));

    expect(exportedMission()?.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 },
      { kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'wired', count: 3 },
    ] satisfies MissionGoal[]);
  });

  it('stops at the cap of twelve objectives', async () => {
    const user = userEvent.setup();
    renderDialog();

    for (const goal of distinctGoals(MAX_MISSION_GOALS)) {
      await addPlaced(user, { ...goal, room: 'living' });
    }

    expect(exportedMission()?.goals).toHaveLength(MAX_MISSION_GOALS);
    expect(addButtonIn(builder()).disabled).toBe(true);
  });

  it('builds placement goals of «Buen diseño» and stops at six', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addPlaced(user, { deviceKind: 'tv', room: 'kitchen', via: 'online' });
    const design = designBuilder();
    expect(selectIn(design, ES['mission.fieldKind']).disabled).toBe(false);

    for (const goal of distinctGoals(MAX_MISSION_DESIGN_GOALS)) {
      await addPlaced(user, { ...goal, room: 'living' }, design);
    }

    expect(
      within(design).getByText('Un portátil en el salón que llegue a Internet'),
    ).toBeTruthy();
    expect(exportedMission()).toEqual({
      goals: [{ kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'online', count: 1 }],
      designGoals: distinctGoals(MAX_MISSION_DESIGN_GOALS).map((goal) => ({
        kind: 'placed',
        deviceKind: goal.deviceKind,
        roomId: 'living',
        via: goal.via,
        count: 1,
      })),
      lockedIds: [],
    } satisfies Mission);
    expect(addButtonIn(design).disabled).toBe(true);
  });

  it('writes the controls and the sentence in English (D145)', async () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const user = userEvent.setup();
    renderDialog();

    const region = builder(EN['mission.goalsTitle']);
    expect(optionTexts(selectIn(region, EN['mission.fieldKind']))).toContain('Device in a room');

    await addPlaced(
      user,
      { deviceKind: 'tv', room: 'kitchen', via: 'online' },
      region,
      {
        kind: EN['mission.fieldKind'],
        deviceKind: 'Device type',
        room: 'Room',
        via: 'Condition',
        count: 'Quantity',
        add: EN['mission.add'],
      },
    );

    expect(within(region).getByText('A smart TV in the kitchen that reaches the Internet')).toBeTruthy();
    expect(within(region).getByLabelText('Device type')).toBeTruthy();
    expect(within(region).getByLabelText('Room')).toBeTruthy();
    expect(within(region).getByLabelText('Condition')).toBeTruthy();
    expect(within(region).getByLabelText('Quantity')).toBeTruthy();
  });
});

describe('the conditions a placement goal offers (R3-001)', () => {
  it('only offers the conditions the chosen device kind supports, and resets an unsupported one', async () => {
    const user = userEvent.setup();
    renderDialog();
    const region = builder();
    await user.selectOptions(selectIn(region, ES['mission.fieldKind']), 'placed');

    const deviceKinds = (): HTMLSelectElement => selectIn(region, ES['mission.fieldDeviceKind']);
    const viaSelect = (): HTMLSelectElement => selectIn(region, ES['mission.fieldVia']);

    expect(optionValues(viaSelect())).toEqual(['online', 'wired', 'wifi', '5ghz']);

    await user.selectOptions(deviceKinds(), 'desktop');
    expect(optionValues(viaSelect())).toEqual(['online', 'wired']);

    await user.selectOptions(deviceKinds(), 'phone');
    expect(optionValues(viaSelect())).toEqual(['online', 'wifi', '5ghz']);

    // Choosing a kind that cannot use the condition in the draft falls back to one it supports.
    await user.selectOptions(deviceKinds(), 'laptop');
    await user.selectOptions(viaSelect(), 'wired');
    await user.selectOptions(deviceKinds(), 'phone');
    expect(viaSelect().value).toBe('online');
    await user.click(addButtonIn(region));
    expect(exportedMission()?.goals).toEqual([
      { kind: 'placed', deviceKind: 'phone', roomId: 'kitchen', via: 'online', count: 1 },
    ]);

    await user.selectOptions(deviceKinds(), 'laptop');
    await user.selectOptions(viaSelect(), 'wifi');
    await user.selectOptions(deviceKinds(), 'desktop');
    expect(viaSelect().value).toBe('online');
  });

  it('warns that an online desktop needs the target-room socket (R3-001)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await addPlaced(user, { deviceKind: 'desktop', room: 'bedroom', via: 'online' });

    expect(
      within(builder()).getByText(
        ES['mission.needsMove'].replace('{room}', ES['room.dormitorio']),
      ),
    ).toBeTruthy();
  });
});

describe('the five existing builder kinds still behave as before (S138)', () => {
  it('offers only the five kinds on a lab without a plan and adds the online goal as before', async () => {
    const user = userEvent.setup();
    const source = example();
    renderDialog({ source, levelId: null });

    const region = builder();
    const kindSelect = selectIn(region, ES['mission.fieldKind']);
    expect(optionTexts(kindSelect)).toEqual(SPANISH_KINDS);
    expect(optionValues(kindSelect)).toEqual([
      'online',
      'wired-online',
      'band-is',
      'manual-online',
      'device-named',
    ]);

    const laptop = source.devices.find((device) => device.name === 'Portátil-1');
    if (laptop === undefined) throw new Error('the example lab has no Portátil-1');

    await user.selectOptions(kindSelect, 'online');
    await user.selectOptions(selectIn(region, ES['mission.fieldDevice']), laptop.id);
    await user.click(addButtonIn(region));

    const sentence = ES['levels.goalOnline'].replace('{name}', 'Portátil-1');
    expect(within(region).getByText(sentence)).toBeTruthy();
    expect(exportedMission()).toEqual({
      goals: [{ kind: 'online', deviceId: laptop.id }],
      designGoals: [],
      lockedIds: [],
    } satisfies Mission);
  });
});
