// @vitest-environment jsdom
/**
 * T1 — la hoja del enunciado de un nivel o un caso (S152, D148).
 *
 * The sheet is read through its public roles and text: the title, the badge, the brief, the
 * numbered goals with the sentences of the panel, «Buen diseño (opcional)» with its material
 * line and the rooms of the house. It is a print-only component, so it is rendered as the app
 * renders it, with the active language of the provider.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CaseMeta } from '../../domain/case';
import { levelsIn, type Goal, type Level } from '../../domain/levels';
import type { Mission } from '../../domain/mission';
import { deviceNames } from '../../i18n';
import { ES } from '../../i18n/es';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { PrintSheet } from '../components/PrintSheet';
import { idOf, missionLab } from './missionCase';
import { startWithWelcomeSeen } from './storageSetup';

function levelOf(id: string): Level {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === id);
  if (level === undefined) throw new Error(`there is no level ${id}`);
  return level;
}

function sheet(): HTMLElement {
  return screen.getByRole('region', { name: ES['print.sheetLabel'] });
}

/** The numbered goals of the sheet: an ordered list with one sentence per goal. */
function numberedGoals(region: HTMLElement): string[] {
  const list = region.querySelector('ol');
  if (list === null) throw new Error('the sheet has no ordered list of goals');
  return within(list).getAllByRole('listitem').map((item) => item.textContent ?? '');
}

function onlineSentence(name: string): string {
  return ES['levels.goalOnline'].replace('{name}', name);
}

function wiredSentence(name: string): string {
  return ES['levels.goalWiredOnline'].replace('{name}', name);
}

function manualSentence(name: string): string {
  return ES['levels.goalManualOnline'].replace('{name}', name);
}

function bandSentence(name: string, band: string): string {
  return ES['levels.goalBandIs'].replace('{name}', name).replace('{band}', band);
}

const MISSION_META: CaseMeta = {
  titulo: 'Red del aula 2.ºB',
  consigna: 'Conecta todos los equipos',
  autor: 'Profa. Ruiz',
};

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

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('PrintSheet: the statement of a level (D148)', () => {
  it('prints a classic level: title, badge, brief, learn line and numbered goals', () => {
    const level = levelOf('enchufa-portatil');
    render(
      <LanguageProvider>
        <PrintSheet level={level} lab={level.startLab} />
      </LanguageProvider>,
    );

    const printed = sheet();
    expect(
      within(printed).getByRole('heading', { name: ES['levels.enchufa-portatil.title'] }),
    ).toBeTruthy();
    expect(within(printed).getByText(ES['levels.difficultyEasy'])).toBeTruthy();
    expect(within(printed).getByText(ES['levels.enchufa-portatil.brief'])).toBeTruthy();
    expect(
      within(printed).getByText(
        ES['levels.learnLine'].replace('{text}', ES['levels.enchufa-portatil.learn']),
      ),
    ).toBeTruthy();
    expect(numberedGoals(printed)).toEqual([onlineSentence('Portátil-1')]);
    // A classic challenge has neither design goals nor material nor rooms.
    expect(within(printed).queryByText(ES['mission.designTitle'])).toBeNull();
    expect(within(printed).queryByRole('region', { name: ES['print.roomsTitle'] })).toBeNull();
  });

  it('prints a project house: design goals, material line and the rooms of the house', () => {
    const level = levelOf('la-casa-familiar');
    render(
      <LanguageProvider>
        <PrintSheet level={level} lab={level.startLab} />
      </LanguageProvider>,
    );

    const printed = sheet();
    expect(
      within(printed).getByRole('heading', { name: ES['levels.la-casa-familiar.title'] }),
    ).toBeTruthy();
    expect(within(printed).getByText(ES['levels.projectTag'])).toBeTruthy();

    const nameOf = (deviceId: string): string =>
      level.startLab.devices.find((device) => device.id === deviceId)?.name ?? '';
    const nameOfGoal = (goal: Goal): string => {
      if (!('deviceId' in goal)) throw new Error(`the house has a goal with no device: ${goal.kind}`);
      return nameOf(goal.deviceId);
    };
    const designGoals = level.designGoals ?? [];
    expect(numberedGoals(printed)).toEqual(
      level.goals.map((goal) => onlineSentence(nameOfGoal(goal))),
    );

    const design = within(printed).getByRole('region', { name: ES['mission.designTitle'] });
    expect(within(design).getByText(ES['mission.designTitle'])).toBeTruthy();
    expect(within(design).getByText(wiredSentence(nameOfGoal(designGoals[0])))).toBeTruthy();
    expect(within(design).getByText(manualSentence(nameOfGoal(designGoals[1])))).toBeTruthy();
    expect(
      within(design).getByText(bandSentence(nameOfGoal(designGoals[2]), ES['band.5'])),
    ).toBeTruthy();
    expect(
      within(design).getByText(
        ES['levels.materialWithoutSwitches'].replace(
          '{material}',
          ES['levels.materialRepeaterOne'],
        ),
      ),
    ).toBeTruthy();

    const rooms = within(printed).getByRole('region', { name: ES['print.roomsTitle'] });
    for (const key of [
      'room.cocina',
      'room.salon',
      'room.bano',
      'room.entrada',
      'room.dormitorio',
      'room.estudio',
    ] as const) {
      expect(within(rooms).getByText(ES[key])).toBeTruthy();
    }
  });

  it('names the rooms from the plan the lab carries when no level is open (D144, D148)', () => {
    const level = levelOf('la-casa-familiar');
    render(
      <LanguageProvider>
        <PrintSheet
          meta={{ titulo: 'Mi proyecto', consigna: 'Monta la red', autor: '' } as CaseMeta}
          lab={{ ...level.startLab, plan: 'la-casa-familiar' }}
        />
      </LanguageProvider>,
    );

    const rooms = within(sheet()).getByRole('region', { name: ES['print.roomsTitle'] });
    expect(within(rooms).getByText(ES['room.cocina'])).toBeTruthy();
    expect(within(rooms).getByText(ES['room.estudio'])).toBeTruthy();
  });
});

describe('PrintSheet: the statement of a case (D148)', () => {
  it('prints a case with a mission: author, brief, goals, design and material', () => {
    const lab = missionLab();
    render(
      <LanguageProvider>
        <PrintSheet meta={MISSION_META} mission={missionFixture()} lab={lab} />
      </LanguageProvider>,
    );

    const printed = sheet();
    expect(within(printed).getByRole('heading', { name: MISSION_META.titulo })).toBeTruthy();
    expect(
      within(printed).getByText(ES['case.by'].replace('{author}', MISSION_META.autor)),
    ).toBeTruthy();
    expect(within(printed).getByText(MISSION_META.consigna)).toBeTruthy();
    expect(numberedGoals(printed)).toEqual([
      onlineSentence('Portátil-1'),
      bandSentence('Portátil-1', ES['band.24']),
    ]);

    const design = within(printed).getByRole('region', { name: ES['mission.designTitle'] });
    expect(within(design).getByText(wiredSentence('Portátil-1'))).toBeTruthy();
    expect(
      within(design).getByText(
        ES['levels.materialWithoutSwitches'].replace(
          '{material}',
          ES['levels.materialRepeaterOne'],
        ),
      ),
    ).toBeTruthy();
    expect(within(printed).queryByRole('region', { name: ES['print.roomsTitle'] })).toBeNull();
  });
});
