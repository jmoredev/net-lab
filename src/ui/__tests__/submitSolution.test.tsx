// @vitest-environment jsdom
/**
 * S144–S147, D141 and D142: a student who received a mission hands in the solution without seeing
 * the fields that build a mission, and the teacher who opens it reads whose solution it is.
 *
 * Everything goes through the app the way a classroom uses it: a `#c=` link or the import dialog
 * puts the mission on screen, the menu «Más opciones» hands it in, and the link of the dialog is
 * decoded with the public codec.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { decodeCase, encodeCase, type CaseData } from '../../domain/case';
import { deleteDevice } from '../../domain/lab';
import type { Mission } from '../../domain/mission';
import { ES } from '../../i18n/es';
import { CASE_STORAGE_KEY } from '../caseStorage';
import { downloadText } from '../download';
import { chooseMoreOption, openMoreOptions } from './headerActions';
import { MISSION_META, idOf, missionCase, missionLab } from './missionCase';
import { startWithWelcomeSeen } from './storageSetup';

// The download cannot be observed in jsdom (the manual checklist covers the real one).
vi.mock('../download', () => ({ downloadText: vi.fn() }));

const lab = missionLab();
const laptopId = idOf(lab, 'Portátil-1');
const routerId = idOf(lab, 'Router');
const mission: Mission = {
  goals: [{ kind: 'online', deviceId: laptopId }],
  designGoals: [{ kind: 'wired-online', deviceId: laptopId }],
  materialLimit: { switch: 0, repeater: 0 },
  lockedIds: [routerId],
};

function submissionCase(student: string): string {
  const encoded = encodeCase({ meta: MISSION_META, lab, mission, submission: { student } });
  if (!encoded.ok) throw new Error(`expected ok, got ${encoded.failure.code}`);
  return encoded.payload;
}

/** Puts a fake clipboard on the instance, shadowing anything jsdom may add later. */
function stubClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(writeText) },
  });
}

function menuItems(): string[] {
  return screen.getAllByRole('menuitem').map((item) => item.textContent ?? '');
}

function decodedLink(): CaseData {
  const link = (screen.getByLabelText(ES['export.linkLabel']) as HTMLTextAreaElement).value;
  const result = decodeCase(link.split('#c=')[1] ?? '');
  if (!result.ok) throw new Error(`the link does not decode: ${result.failure.code}`);
  return result.data;
}

/** A caption of the canvas, which is an SVG `<text>` and not a paragraph (S29). */
function canvasCaption(name: string): Element {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  return caption;
}

async function openByImport(user: ReturnType<typeof userEvent.setup>, payload: string): Promise<void> {
  await chooseMoreOption(user, ES['header.importCase']);
  fireEvent.change(screen.getByLabelText(ES['import.fieldLabel']), { target: { value: payload } });
  await user.click(screen.getByRole('button', { name: ES['import.action'] }));
  await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));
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
});

describe('a received mission is handed in, not edited (S144, S145, D141, D142)', () => {
  it('turns «Compartir caso» into «Entregar solución» and offers «Editar como misión nueva»', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${missionCase(mission)}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    await openMoreOptions(user);
    const items = menuItems();
    expect(items).toContain(ES['header.submitSolution']);
    expect(items).toContain(ES['header.editAsMission']);
    expect(items).not.toContain(ES['header.shareCase']);
  });

  it('opens a dialog with no field of the mission, that needs the name of the student', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${missionCase(mission)}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    await chooseMoreOption(user, ES['header.submitSolution']);
    const dialog = screen.getByRole('dialog', { name: ES['submit.title'] });

    // The brief is there to read; nothing of the mission can be edited.
    expect(within(dialog).getByText(MISSION_META.titulo)).toBeTruthy();
    expect(within(dialog).queryByLabelText(ES['export.fieldTitle'])).toBeNull();
    expect(within(dialog).queryByLabelText(ES['export.fieldBrief'])).toBeNull();
    expect(within(dialog).queryByText(ES['mission.goalsTitle'])).toBeNull();
    expect(within(dialog).queryByText(ES['mission.lockedTitle'])).toBeNull();
    expect(within(dialog).queryByText(ES['mission.materialTitle'])).toBeNull();
    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0);

    // Without a name nothing is handed in.
    const copy = within(dialog).getByRole('button', { name: ES['export.actionCopy'] });
    const download = within(dialog).getByRole('button', { name: ES['export.actionDownload'] });
    expect((copy as HTMLButtonElement).disabled).toBe(true);
    expect((download as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText(ES['submit.needName'])).toBeTruthy();

    await user.type(within(dialog).getByLabelText(ES['submit.fieldStudent']), 'Juan');
    expect((copy as HTMLButtonElement).disabled).toBe(false);

    // The link carries the mission exactly as it was received, plus the student.
    const data = decodedLink();
    expect(data.submission).toEqual({ student: 'Juan' });
    expect(data.meta).toEqual(MISSION_META);
    expect(data.mission).toEqual(mission);
  });

  it('remembers the submission and shows whose solution it is (S147)', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${missionCase(mission)}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    await chooseMoreOption(user, ES['header.submitSolution']);
    const dialog = screen.getByRole('dialog', { name: ES['submit.title'] });
    await user.type(within(dialog).getByLabelText(ES['submit.fieldStudent']), 'Juan');
    await user.click(within(dialog).getByRole('button', { name: ES['export.actionCopy'] }));
    await user.click(within(dialog).getByRole('button', { name: ES['dialog.close'] }));

    const panel = screen.getByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByText(ES['submit.panelBy'].replace('{student}', 'Juan'))).toBeTruthy();
    const stored = JSON.parse(window.localStorage.getItem(CASE_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    expect(stored.origen).toBe('recibido');
    expect(stored.entrega).toEqual({ alumno: 'Juan' });

    // Reopening the dialog starts from the name already handed in.
    await chooseMoreOption(user, ES['header.submitSolution']);
    const again = screen.getByRole('dialog', { name: ES['submit.title'] });
    expect((within(again).getByLabelText(ES['submit.fieldStudent']) as HTMLInputElement).value).toBe('Juan');
  });

  it('treats a mission opened from a file like one opened from a link', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openByImport(user, missionCase(mission));

    await openMoreOptions(user);
    expect(menuItems()).toContain(ES['header.submitSolution']);
  });

  it('shows «Entrega de X» when the teacher opens a submission (S147)', async () => {
    window.location.hash = `#c=${submissionCase('Lucía')}`;
    render(<App />);

    const panel = await screen.findByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).getByText(ES['submit.panelBy'].replace('{student}', 'Lucía'))).toBeTruthy();
  });
});

/**
 * The sentence the dialog owes the student (D142): the failure `encodeCase` really reports for the
 * lab without the laptop, said through the catalogue instead of hardcoded here (S57).
 */
function refusedReason(): string {
  const after = deleteDevice(lab, laptopId);
  if (!after.ok) throw new Error(`the laptop cannot be deleted: ${after.code}`);
  const refused = encodeCase({ meta: MISSION_META, lab: after.value, mission, submission: { student: 'Juan' } });
  if (refused.ok) throw new Error('expected the hand-in to be refused');
  const { code, params } = refused.failure;
  return Object.entries(params ?? {}).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, String(value)),
    ES[code],
  );
}

describe('the delivery dialog shares the actions of a case (R2-002)', () => {
  it('stamps the copy, ages it with the name, and downloads the payload as a .json', async () => {
    const user = userEvent.setup();
    stubClipboard(() => Promise.resolve());
    window.location.hash = `#c=${missionCase(mission)}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    await chooseMoreOption(user, ES['header.submitSolution']);
    const dialog = screen.getByRole('dialog', { name: ES['submit.title'] });
    await user.type(within(dialog).getByLabelText(ES['submit.fieldStudent']), 'Juan');

    await user.click(within(dialog).getByRole('button', { name: ES['export.actionCopy'] }));
    await waitFor(() =>
      expect(within(dialog).getByRole('status').textContent).toBe(ES['export.copied']),
    );

    // The name travels in the link, so typing it ages the stamp the copy left (S52).
    await user.type(within(dialog).getByLabelText(ES['submit.fieldStudent']), 'a');
    expect(within(dialog).getByRole('status').textContent).toBe('');

    await user.click(within(dialog).getByRole('button', { name: ES['export.actionDownload'] }));
    const [file, text] = vi.mocked(downloadText).mock.calls[0];
    // The file is the solution handed in: the student is in its name and in its `entrega` block.
    expect(file).toMatch(/^netlab-.+juana-\d{4}-\d{2}-\d{2}\.json$/);
    const decoded = decodeCase(text);
    expect(decoded.ok && decoded.data.submission).toEqual({ student: 'Juana' });
    expect(within(dialog).getByRole('status').textContent).toBe(
      ES['export.downloaded'].replace('{file}', file),
    );
  });
});

describe('a lab that no longer answers the mission cannot be handed in (D142)', () => {
  it('disables copy and download and says the reason when a goal lost its device (R3-002)', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${missionCase(mission)}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    // The student deletes the laptop the first goal names, which is not a fixed device.
    fireEvent.click(canvasCaption('Portátil-1'));
    await user.click(screen.getByRole('button', { name: ES['action.deleteDevice'] }));

    await chooseMoreOption(user, ES['header.submitSolution']);
    const dialog = screen.getByRole('dialog', { name: ES['submit.title'] });
    const copy = within(dialog).getByRole('button', { name: ES['export.actionCopy'] });
    const download = within(dialog).getByRole('button', { name: ES['export.actionDownload'] });

    // The name is what the student came to write, so the reason is read with it already there.
    await user.type(within(dialog).getByLabelText(ES['submit.fieldStudent']), 'Juan');
    expect((copy as HTMLButtonElement).disabled).toBe(true);
    expect((download as HTMLButtonElement).disabled).toBe(true);

    // The sentence is the one the catalogue gives for the failure the codec really reports.
    const reason = refusedReason();
    expect(within(dialog).getByRole('status').textContent).toBe(reason);
  });
});

describe('«Editar como misión nueva» goes back to the editor (S146, D141)', () => {
  it('opens the dialog of the teacher with the mission and makes the case own', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${submissionCase('Lucía')}`;
    render(<App />);
    await screen.findByRole('region', { name: ES['mission.panelTitle'] });

    await chooseMoreOption(user, ES['header.editAsMission']);
    const dialog = screen.getByRole('dialog', { name: ES['export.title'] });
    expect((within(dialog).getByLabelText(ES['export.fieldTitle']) as HTMLInputElement).value).toBe(
      MISSION_META.titulo,
    );
    expect(within(dialog).getByText(ES['mission.goalsTitle'])).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: ES['dialog.close'] }));

    // The case is the teacher's now: the panel no longer names a student and the menu shares it.
    const panel = screen.getByRole('region', { name: ES['mission.panelTitle'] });
    expect(within(panel).queryByText(ES['submit.panelBy'].replace('{student}', 'Lucía'))).toBeNull();
    await openMoreOptions(user);
    const items = menuItems();
    expect(items).toContain(ES['header.shareCase']);
    expect(items).not.toContain(ES['header.submitSolution']);
    expect(items).not.toContain(ES['header.editAsMission']);
  });
});

describe('an own case keeps the menu of today (S144)', () => {
  it('shares, and offers no hand-in, in the free editor', async () => {
    const user = userEvent.setup();
    render(<App />);

    await openMoreOptions(user);
    const items = menuItems();
    expect(items).toContain(ES['header.shareCase']);
    expect(items).not.toContain(ES['header.submitSolution']);
    expect(items).not.toContain(ES['header.editAsMission']);
  });

  it('a received case with no mission is shared as today', async () => {
    const user = userEvent.setup();
    window.location.hash = `#c=${missionCase(null)}`;
    render(<App />);
    await screen.findByText(MISSION_META.titulo);

    await openMoreOptions(user);
    expect(menuItems()).toContain(ES['header.shareCase']);
    expect(menuItems()).not.toContain(ES['header.submitSolution']);
  });
});
