// @vitest-environment jsdom
/**
 * T1 — el botón «Enunciado en PDF» de «Compartir caso» (S152, D149).
 *
 * The dialog prints the mission as it is being edited — its draft fields and goals — without
 * exporting or downloading anything, and leaves its own form on screen. The previous export
 * (the `.json` download and its report to the parent) keeps working as before.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseMeta } from '../../domain/case';
import type { Mission } from '../../domain/mission';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ExportDialog } from '../components/ExportDialog';
import { downloadText } from '../download';
import { idOf, missionLab } from './missionCase';
import { startWithWelcomeSeen } from './storageSetup';

vi.mock('../download', () => ({ downloadText: vi.fn() }));

let printSpy: ReturnType<typeof vi.spyOn>;

const MISSION_META: CaseMeta = {
  titulo: 'Red del aula 2.ºB',
  consigna: 'Conecta todos los equipos',
  autor: 'Profa. Ruiz',
};

function onlineSentence(name: string): string {
  return ES['levels.goalOnline'].replace('{name}', name);
}

function bandSentence(name: string, band: string): string {
  return ES['levels.goalBandIs'].replace('{name}', name).replace('{band}', band);
}

/** A mission on the level-3 lab: two goals, a design goal and a cap of material. */
function missionFixture(): Mission {
  const lab = missionLab();
  const laptopId = idOf(lab, 'Portátil-1');
  const routerId = idOf(lab, 'Router');
  return {
    goals: [
      { kind: 'online', deviceId: laptopId },
      { kind: 'band-is', deviceId: laptopId, band: '2.4' },
    ],
    designGoals: [{ kind: 'wired-online', deviceId: laptopId }],
    materialLimit: { switch: 0, repeater: 1 },
    lockedIds: [routerId],
  };
}

function sheet(): HTMLElement {
  return screen.getByRole('region', { name: ES['print.sheetLabel'] });
}

function numberedGoals(region: HTMLElement): string[] {
  const list = region.querySelector('ol');
  if (list === null) throw new Error('the sheet has no ordered list of goals');
  return within(list).getAllByRole('listitem').map((item) => item.textContent ?? '');
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
  printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.mocked(downloadText).mockClear();
  printSpy.mockRestore();
  window.localStorage.clear();
});

describe('the «Enunciado en PDF» button of «Compartir caso» (D149)', () => {
  it('prints the mission being edited in the dialog, with its edits, without exporting it', async () => {
    const user = userEvent.setup();
    const lab = missionLab();
    const mission = missionFixture();
    const onExported = vi.fn();
    render(
      <LanguageProvider>
        <ExportDialog
          open
          lab={lab}
          initialMeta={MISSION_META}
          initialMission={mission}
          onClose={vi.fn()}
          onExported={onExported}
        />
      </LanguageProvider>,
    );

    const title = screen.getByLabelText(ES['export.fieldTitle']);
    await user.clear(title);
    await user.type(title, 'Título en borrador');

    expect(screen.getByText(ES['print.hint'])).toBeTruthy();
    await user.click(screen.getByRole('button', { name: ES['print.action'] }));

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(onExported).not.toHaveBeenCalled();
    expect(vi.mocked(downloadText)).not.toHaveBeenCalled();

    const printed = sheet();
    expect(within(printed).getByRole('heading', { name: 'Título en borrador' })).toBeTruthy();
    expect(
      within(printed).getByText(ES['case.by'].replace('{author}', MISSION_META.autor)),
    ).toBeTruthy();
    expect(within(printed).getByText(MISSION_META.consigna)).toBeTruthy();
    expect(numberedGoals(printed)).toEqual([
      onlineSentence('Portátil-1'),
      bandSentence('Portátil-1', ES['band.24']),
    ]);
    const design = within(printed).getByRole('region', { name: ES['mission.designTitle'] });
    expect(within(design).getByText(ES['levels.goalWiredOnline'].replace('{name}', 'Portátil-1'))).toBeTruthy();
    // The dialog's own form is still there, not replaced by a print screen.
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('the previous export of «Compartir caso» still behaves (D149)', () => {
  it('downloads the .json and reports the exported case to the parent', async () => {
    const user = userEvent.setup();
    const meta: CaseMeta = { titulo: 'Caso anterior', consigna: '', autor: 'Docente' };
    const onExported = vi.fn();
    render(
      <LanguageProvider>
        <ExportDialog
          open
          lab={missionLab()}
          initialMeta={meta}
          initialMission={null}
          onClose={vi.fn()}
          onExported={onExported}
        />
      </LanguageProvider>,
    );

    await user.click(screen.getByRole('button', { name: ES['export.actionDownload'] }));
    expect(vi.mocked(downloadText)).toHaveBeenCalledTimes(1);
    expect(onExported).toHaveBeenCalledWith(meta, null);
  });
});
