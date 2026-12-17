// @vitest-environment jsdom
/**
 * T3b and D147: «Entregar la casa vacía» in «Compartir caso».
 *
 * The teacher mounts a solution in one of the five houses, marks the checkbox and every device
 * except the Internet node chooses between staying and being placed by the student. The placed
 * clients become placement goals, the exported case carries the plan, the walls, the rooms, the
 * sockets, the Internet node and the kept devices with their cables pruned, and the teacher's lab
 * on screen is never touched.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeCase, encodeCase, type CaseMeta } from '../../domain/case';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  createLab,
  type Lab,
  type Result,
} from '../../domain/lab';
import { emptyHouseLab, levelsIn } from '../../domain/levels';
import type { Mission } from '../../domain/mission';
import { deviceNames } from '../../i18n';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { caseLink } from '../caseLink';
import { ExportDialog } from '../components/ExportDialog';
import { downloadText } from '../download';
import { startWithWelcomeSeen } from './storageSetup';

vi.mock('../download', () => ({ downloadText: vi.fn() }));

const NAMES = deviceNames('es');

const META: CaseMeta = {
  titulo: 'La casa vacía',
  consigna: 'Coloca los equipos donde pide la misión',
  autor: 'Profa. Ruiz',
};

const CHECKBOX = 'Entregar la casa vacía';
const STAY = 'Se queda';
const PLACED = 'Lo coloca el alumno';
const TV_SENTENCE = 'Una Smart TV en el salón conectada por cable';
const LAPTOP_SENTENCE = 'Un portátil en el salón que llegue a Internet';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

interface HouseFixture {
  lab: Lab;
  routerId: string;
  tvId: string;
  laptopId: string;
}

function houseLevel() {
  const level = levelsIn(NAMES).find((candidate) => candidate.id === 'el-piso-de-estudiantes');
  if (level === undefined) throw new Error('there is no house 18');
  return level;
}

/** The free house with a wired Smart TV and an offline laptop in the living room. */
function houseWithClients(): HouseFixture {
  const base = emptyHouseLab(houseLevel());
  const routerId = base.router?.deviceId ?? '';
  const online = unwrap(
    connectCable(
      base,
      { deviceId: routerId, portId: 'wan' },
      { deviceId: INTERNET_ID, portId: 'wan' },
    ),
  );
  const tvLab = unwrap(addDevice(online, 'tv', { x: 480, y: 260 }, NAMES));
  const tv = tvLab.devices[tvLab.devices.length - 1];
  const wired = unwrap(
    connectCable(tvLab, { deviceId: tv.id, portId: 'eth' }, { deviceId: routerId, portId: 'lan1' }),
  );
  const laptopLab = unwrap(addDevice(wired, 'laptop', { x: 620, y: 260 }, NAMES));
  const laptop = laptopLab.devices[laptopLab.devices.length - 1];
  return { lab: laptopLab, routerId, tvId: tv.id, laptopId: laptop.id };
}

function renderDialog(options: {
  lab: Lab;
  meta?: CaseMeta | null;
  mission?: Mission | null;
}): ReturnType<typeof vi.fn> {
  const onExported = vi.fn();
  render(
    <LanguageProvider>
      <ExportDialog
        open
        lab={options.lab}
        initialMeta={options.meta === undefined ? META : options.meta}
        initialMission={options.mission ?? null}
        onClose={vi.fn()}
        onExported={onExported}
      />
    </LanguageProvider>,
  );
  return onExported;
}

function checkbox(): HTMLInputElement {
  return screen.getByRole('checkbox', { name: CHECKBOX }) as HTMLInputElement;
}

function deviceGroup(name: string): HTMLElement {
  return screen.getByRole('group', { name });
}

function choose(name: string, label: string): Promise<void> {
  return userEvent.setup().click(within(deviceGroup(name)).getByRole('radio', { name: label }));
}

function builder(): HTMLElement {
  return screen.getByRole('region', { name: ES['mission.goalsTitle'] });
}

function deviceOptions(): string[] {
  const select = within(builder()).getByLabelText(ES['mission.fieldDevice']) as HTMLSelectElement;
  return Array.from(select.options).map((option) => option.textContent ?? '');
}

function linkField(): string {
  return (screen.getByLabelText(ES['export.linkLabel']) as HTMLTextAreaElement).value;
}

function decodedCase() {
  const decoded = decodeCase(linkField());
  if (!decoded.ok) throw new Error(`expected a readable case, got ${decoded.failure.code}`);
  return decoded.data;
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.mocked(downloadText).mockClear();
  vi.restoreAllMocks();
  delete (window.navigator as unknown as Record<string, unknown>).clipboard;
});

describe('the «Entregar la casa vacía» checkbox (D147)', () => {
  it('is hidden when the lab has no plan', () => {
    renderDialog({ lab: createLab() });

    expect(screen.queryByRole('checkbox', { name: CHECKBOX })).toBeNull();
  });

  it('defaults the router to stay and every other device to the student, with no Internet choice', async () => {
    const user = userEvent.setup();
    const { lab } = houseWithClients();
    renderDialog({ lab });

    expect(checkbox().checked).toBe(false);
    await user.click(checkbox());

    expect(
      (within(deviceGroup('Router')).getByRole('radio', { name: STAY }) as HTMLInputElement).checked,
    ).toBe(true);
    for (const name of ['Smart TV-1', 'Portátil-1']) {
      expect(
        (within(deviceGroup(name)).getByRole('radio', { name: PLACED }) as HTMLInputElement).checked,
      ).toBe(true);
      expect(
        (within(deviceGroup(name)).getByRole('radio', { name: STAY }) as HTMLInputElement).checked,
      ).toBe(false);
    }
    expect(screen.queryByRole('group', { name: 'Internet' })).toBeNull();
    // The kept router is still offered in «Equipos fijos»; the placed devices are gone from it.
    expect(screen.queryByRole('checkbox', { name: 'Router' })).not.toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Smart TV-1' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Portátil-1' })).toBeNull();
  });

  it('keeps today’s export byte-identical without the checkbox and restores it when unchecked', async () => {
    const user = userEvent.setup();
    const { lab, tvId } = houseWithClients();
    const mission: Mission = {
      goals: [{ kind: 'online', deviceId: tvId }],
      designGoals: [],
      lockedIds: [tvId],
    };
    const encoded = encodeCase({ meta: META, lab, mission });
    if (!encoded.ok) throw new Error(`expected ok, got ${encoded.failure.code}`);
    const expected = caseLink(
      encoded.payload,
      window.location.origin,
      window.location.pathname,
    );
    renderDialog({ lab, mission });

    expect(linkField()).toBe(expected);

    await user.click(checkbox());
    await user.click(checkbox());

    expect(linkField()).toBe(expected);
  });
});

describe('derived placement requirements (D145, D147)', () => {
  it('enters the goal list, can be removed like any goal, and is recomputed on a choice change', async () => {
    const user = userEvent.setup();
    const { lab } = houseWithClients();
    renderDialog({ lab, meta: null });

    await user.click(checkbox());

    expect(within(builder()).getByText(TV_SENTENCE)).not.toBeNull();
    expect(within(builder()).getByText(LAPTOP_SENTENCE)).not.toBeNull();
    expect(decodedCase().mission?.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'laptop', roomId: 'living', via: 'online', count: 1 },
    ]);

    await user.click(
      screen.getByRole('button', { name: `${ES['mission.remove']} — ${TV_SENTENCE}` }),
    );
    expect(within(builder()).queryByText(TV_SENTENCE)).toBeNull();
    expect(decodedCase().mission?.goals).toEqual([
      { kind: 'placed', deviceKind: 'laptop', roomId: 'living', via: 'online', count: 1 },
    ]);

    await choose('Portátil-1', STAY);
    expect(within(builder()).queryByText(TV_SENTENCE)).not.toBeNull();
    expect(within(builder()).queryByText(LAPTOP_SENTENCE)).toBeNull();
    expect(decodedCase().mission?.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
    ]);
    expect(deviceOptions()).toEqual(['Portátil-1']);
    expect(screen.queryByRole('checkbox', { name: 'Portátil-1' })).not.toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Smart TV-1' })).toBeNull();
  });
});

describe('the empty house in the dialog (D147)', () => {
  it('leaves out goals naming a removed device with the visible dropped-goal notice', async () => {
    const user = userEvent.setup();
    const { lab, routerId, laptopId } = houseWithClients();
    const mission: Mission = {
      goals: [
        { kind: 'online', deviceId: laptopId },
        { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      ],
      designGoals: [],
      lockedIds: [],
    };
    renderDialog({ lab, mission });

    expect(within(builder()).getByText('Portátil-1 llega a Internet')).not.toBeNull();

    await user.click(checkbox());

    expect(screen.getByText(ES['mission.droppedOne'])).not.toBeNull();
    expect(within(builder()).queryByText('Portátil-1 llega a Internet')).toBeNull();
    expect(within(builder()).getByText('Router pasa a llamarse Router-2B')).not.toBeNull();
    expect(decodedCase().mission?.goals).toEqual([
      { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'laptop', roomId: 'living', via: 'online', count: 1 },
    ]);

    await choose('Portátil-1', STAY);
    expect(screen.queryByText(ES['mission.droppedOne'])).toBeNull();
    expect(within(builder()).getByText('Portátil-1 llega a Internet')).not.toBeNull();
  });

  it('warns once per placed device that does not reach the Internet in the teacher setup', async () => {
    const user = userEvent.setup();
    const { lab } = houseWithClients();
    renderDialog({ lab });

    await user.click(checkbox());

    expect(screen.getByText('En tu montaje, Portátil-1 no llega a Internet.')).not.toBeNull();
    expect(screen.queryByText('En tu montaje, Smart TV-1 no llega a Internet.')).toBeNull();

    await choose('Portátil-1', STAY);
    expect(screen.queryByText('En tu montaje, Portátil-1 no llega a Internet.')).toBeNull();
  });

  it('leaves derived requirements out at the 12-goal cap and says so clearly', async () => {
    const user = userEvent.setup();
    const { lab, routerId } = houseWithClients();
    const goals = Array.from({ length: 12 }, (_, index) => ({
      kind: 'device-named' as const,
      deviceId: routerId,
      name: `Router-${index + 1}`,
    }));
    const mission: Mission = { goals, designGoals: [], lockedIds: [] };
    renderDialog({ lab, mission });

    await user.click(checkbox());

    expect(
      screen.getByText(
        'Se han omitido 2 requisitos derivados: la misión ya tiene el máximo de 12 objetivos.',
      ),
    ).not.toBeNull();
    expect(decodedCase().mission?.goals).toHaveLength(12);
    expect(decodedCase().mission?.goals).toEqual(goals);
  });
});

describe('the exported empty house (D147)', () => {
  it('encodes the student lab with the requirements in the link and the file, and keeps casa', async () => {
    const user = userEvent.setup();
    const { lab } = houseWithClients();
    const onExported = renderDialog({ lab });

    await user.click(checkbox());
    await user.click(screen.getByRole('button', { name: ES['export.actionDownload'] }));

    const decodedFromLink = decodedCase();
    expect(decodedFromLink.lab.plan).toBe('el-piso-de-estudiantes');
    expect(decodedFromLink.lab.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Router',
    ]);
    expect(decodedFromLink.lab.links).toHaveLength(1);
    expect(decodedFromLink.lab.rooms).toHaveLength(6);
    expect(decodedFromLink.lab.walls).toHaveLength(14);
    expect(decodedFromLink.lab.sockets).toHaveLength(2);
    expect(decodedFromLink.lab.devices.some((device) => device.id === INTERNET_ID)).toBe(true);
    expect(decodedFromLink.mission?.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'laptop', roomId: 'living', via: 'online', count: 1 },
    ]);

    expect(vi.mocked(downloadText)).toHaveBeenCalledTimes(1);
    const text = vi.mocked(downloadText).mock.calls[0][1];
    const document = JSON.parse(text) as { v: number; casa?: string };
    expect(document.v).toBe(2);
    expect(document.casa).toBe('el-piso-de-estudiantes');
    expect(decodeCase(text).ok).toBe(true);
    expect(onExported).toHaveBeenCalledWith(META, decodedFromLink.mission);
  });

  it('prints the same mission from «Enunciado en PDF»', async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const { lab } = houseWithClients();
    renderDialog({ lab });

    await user.click(checkbox());
    await user.click(screen.getByRole('button', { name: ES['print.action'] }));

    expect(printSpy).toHaveBeenCalledTimes(1);
    const sheet = screen.getByRole('region', { name: ES['print.sheetLabel'] });
    expect(within(sheet).getByText(TV_SENTENCE)).not.toBeNull();
    expect(within(sheet).getByText(LAPTOP_SENTENCE)).not.toBeNull();
  });

  it('writes the empty house controls and warning in English too', async () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const user = userEvent.setup();
    const { lab } = houseWithClients();
    renderDialog({ lab });

    const english = screen.getByRole('checkbox', { name: EN['emptyHouse.checkbox'] }) as HTMLInputElement;
    await user.click(english);

    expect(within(deviceGroup('Router')).getByRole('radio', { name: EN['emptyHouse.stay'] })).toBeTruthy();
    expect(
      within(deviceGroup('Smart TV-1')).getByRole('radio', { name: EN['emptyHouse.place'] }),
    ).toBeTruthy();
    expect(
      screen.getByText('In your setup, Portátil-1 does not reach the Internet.'),
    ).toBeTruthy();
  });
});
