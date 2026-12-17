// @vitest-environment jsdom
/**
 * T1 — el botón «Enunciado en PDF» de «Más opciones» (S152, S153, D149).
 *
 * The menu option is enabled with any level open or a case with a title or a mission, disabled
 * in the free lab without a case, and keeps the keyboard walk of D56. Printing calls
 * `window.print` with the sheet already in the document.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { encodeCase, type CaseMeta } from '../../domain/case';
import type { Mission } from '../../domain/mission';
import { ES } from '../../i18n/es';
import { chooseMoreOption } from './headerActions';
import { idOf, missionCase, missionLab } from './missionCase';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

let printSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
  printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  printSpy.mockRestore();
  window.localStorage.clear();
});

/** Opens the selector from the header and enters one level by its title (S67, S68). */
async function enterLevel(user: User, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

/** Opens a case through the import dialog, pasting its payload, and closes the dialog (S53). */
async function openCase(user: User, payload: string): Promise<void> {
  await chooseMoreOption(user, ES['header.importCase']);
  fireEvent.change(screen.getByLabelText(ES['import.fieldLabel']), { target: { value: payload } });
  await user.click(screen.getByRole('button', { name: ES['import.action'] }));
  await user.click(screen.getByRole('button', { name: ES['dialog.close'] }));
}

function printItem(): HTMLButtonElement {
  return screen.getByRole('menuitem', { name: ES['print.action'] }) as HTMLButtonElement;
}

function missionFixture(): Mission {
  const lab = missionLab();
  const laptopId = idOf(lab, 'Portátil-1');
  const routerId = idOf(lab, 'Router');
  return {
    goals: [{ kind: 'online', deviceId: laptopId }],
    designGoals: [],
    lockedIds: [routerId],
  };
}

describe('the «Enunciado en PDF» entry of «Más opciones» (D149)', () => {
  it('is disabled in the free lab without a case, and does not print', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));

    expect(printItem().disabled).toBe(true);
    expect(screen.getByText(ES['print.hint'])).toBeTruthy();
    await user.click(printItem());
    expect(printSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: ES['print.sheetLabel'] })).toBeNull();
  });

  it('is enabled with any level open and prints its statement', async () => {
    const user = userEvent.setup();
    render(<App />);
    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));

    expect(printItem().disabled).toBe(false);
    await user.click(printItem());

    expect(printSpy).toHaveBeenCalledTimes(1);
    const printed = screen.getByRole('region', { name: ES['print.sheetLabel'] });
    expect(
      within(printed).getByRole('heading', { name: ES['levels.enchufa-portatil.title'] }),
    ).toBeTruthy();
  });

  it('keeps the menu keyboard walk on its enabled items', async () => {
    const user = userEvent.setup();
    render(<App />);
    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));

    const items = within(screen.getByRole('menu')).getAllByRole('menuitem') as HTMLButtonElement[];
    expect(items.every((candidate) => !candidate.disabled)).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    items[items.length - 1].focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[0]);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(items[items.length - 1]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('is enabled by a case with a title, and by a case with a mission even without a title', async () => {
    const user = userEvent.setup();
    const lab = missionLab();
    const withTitle = encodeCase({
      meta: { titulo: 'Solo título', consigna: '', autor: '' },
      lab,
      mission: null,
    });
    if (!withTitle.ok) throw new Error(withTitle.failure.code);
    render(<App />);
    await openCase(user, withTitle.payload);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
    expect(printItem().disabled).toBe(false);
    await user.keyboard('{Escape}');

    // A fresh app for the mission without a title.
    cleanup();
    startWithWelcomeSeen();
    const missionOnly = encodeCase({ meta: null, lab, mission: missionFixture() });
    if (!missionOnly.ok) throw new Error(missionOnly.failure.code);
    render(<App />);
    await openCase(user, missionOnly.payload);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));
    expect(printItem().disabled).toBe(false);
  });

  it('keeps the previous menu options in order before the print entry', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: ES['header.moreOptions'] }));

    const labels = within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(labels).toEqual([
      ES['dictionary.title'],
      ES['header.menuHowItWorks'],
      ES['header.loadExample'],
      ES['header.designProject'],
      ES['header.clearLab'],
      ES['header.importCase'],
      ES['header.shareCase'],
      ES['print.action'],
    ]);
  });
});

describe('a case with a title or a mission still opens its statement (D149)', () => {
  it('prints the title of a case that has a mission too', async () => {
    const user = userEvent.setup();
    const lab = missionLab();
    const meta: CaseMeta = {
      titulo: 'Red del aula 2.ºB',
      consigna: 'Conecta todos los equipos',
      autor: 'Profa. Ruiz',
    };
    render(<App />);
    await openCase(user, missionCase(missionFixture(), { lab, meta }));

    await chooseMoreOption(user, ES['print.action']);

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(
      within(screen.getByRole('region', { name: ES['print.sheetLabel'] })).getByRole('heading', {
        name: meta.titulo,
      }),
    ).toBeTruthy();
  });
});
