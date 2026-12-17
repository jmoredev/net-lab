// @vitest-environment jsdom
/**
 * The top bar of the artboard 05 (S88, D56): «Desafíos» as the one primary action, undo and
 * redo next to it, and everything else behind «Más opciones» — a menu that opens with Enter or
 * Space, walks with the arrow keys and gives the focus back to its button on Escape.
 *
 * The actions themselves did not change: each option has to reach the same door, with the same
 * question, as when it was a button of its own.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { createExampleLab } from '../../domain/example';
import { addDevice, createLab, type Lab } from '../../domain/lab';
import type { Result } from '../../domain/types';
import { ES } from '../../i18n/es';
import { STORAGE_KEY, saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The seven options of the menu, in the order the spec names them (D56, D149). */
const OPTIONS = [
  'dictionary.title',
  'header.menuHowItWorks',
  'header.loadExample',
  'header.designProject',
  'header.clearLab',
  'header.importCase',
  'header.shareCase',
  'print.action',
] as const;

function trigger(): HTMLElement {
  return screen.getByRole('button', { name: ES['header.moreOptions'] });
}

function menu(): HTMLElement | null {
  return screen.queryByRole('menu');
}

async function openMenu(user: User): Promise<HTMLElement> {
  await user.click(trigger());
  const opened = menu();
  if (opened === null) throw new Error('the menu did not open');
  return opened;
}

async function choose(user: User, key: (typeof OPTIONS)[number]): Promise<void> {
  await openMenu(user);
  await user.click(screen.getByRole('menuitem', { name: ES[key] }));
}

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** Work of the student's own, so the questions of the lab really have something to ask about. */
function ownLab(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
}

/** The captions of the canvas, which are SVG `<text>` and not paragraphs (S29). */
function canvasCaptions(name: string): Element[] {
  return Array.from(document.querySelectorAll('svg text')).filter(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the header of the artboard 05 (D56)', () => {
  it('keeps «Desafíos» as the one primary action of the bar', () => {
    render(<App />);

    const challenges = screen.getByRole('button', { name: ES['levels.action'] });

    // Filled with the accent colour, as the artboard draws it, and never behind the menu.
    expect(challenges.classList.contains('button--primary')).toBe(true);
    expect(challenges.hasAttribute('disabled')).toBe(false);
    expect(menu()).toBeNull();

    // The history of S83 and the language switch of S36 stayed where they were.
    const lab = screen.getByRole('group', { name: ES['header.labGroup'] });
    expect(within(lab).getByRole('button', { name: ES['action.undo'] })).not.toBeNull();
    expect(within(lab).getByRole('button', { name: ES['action.redo'] })).not.toBeNull();
    expect(screen.getByRole('group', { name: ES['lang.switcher'] })).not.toBeNull();
  });

  it('offers the seven options of the menu, in the order of the spec, and nothing more', async () => {
    const user = userEvent.setup();
    render(<App />);

    const button = trigger();
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(menu()).toBeNull();

    const opened = await openMenu(user);

    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(opened)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(OPTIONS.map((key) => ES[key]));
  });

  it('opens with Enter, walks with the arrows and closes with Escape back on the button', async () => {
    const user = userEvent.setup();
    render(<App />);

    const button = trigger();
    button.focus();
    await user.keyboard('{Enter}');

    const items = within(menu() as HTMLElement).getAllByRole('menuitem') as HTMLButtonElement[];
    // The first option carries the focus, so the menu is usable without the pointer.
    expect(document.activeElement).toBe(items[0]);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[1]);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(items[0]);
    // The walk wraps around its enabled options, as a menu does; the print option is disabled
    // in the free lab without a case (D149), so the last enabled one is the previous share item.
    const enabled = items.filter((item) => !item.disabled);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(enabled[enabled.length - 1]);

    await user.keyboard('{Escape}');

    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens with Space too, and closes when the student clicks outside it', async () => {
    const user = userEvent.setup();
    render(<App />);

    trigger().focus();
    await user.keyboard(' ');
    expect(menu()).not.toBeNull();

    await user.click(screen.getByRole('heading', { name: ES['app.title'] }));

    expect(menu()).toBeNull();
  });
});

describe('every option reaches the door it named (D56)', () => {
  it('«Diccionario de redes» opens the dictionary of D57', async () => {
    const user = userEvent.setup();
    render(<App />);

    await choose(user, 'dictionary.title');

    expect(menu()).toBeNull();
    expect(screen.getByRole('dialog', { name: ES['dictionary.title'] })).not.toBeNull();
  });

  it('«Cómo funciona» opens the welcome again, as its note promises (D55)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await choose(user, 'header.menuHowItWorks');

    expect(menu()).toBeNull();
    expect(screen.getByRole('dialog', { name: ES['welcome.title'] })).not.toBeNull();
  });

  it('«Cargar ejemplo» asks the same question and loads the example', async () => {
    const user = userEvent.setup();
    saveLab(ownLab());
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await choose(user, 'header.loadExample');

    expect(confirm).toHaveBeenCalledWith(ES['confirm.loadExample']);
    // The example of S24 is on screen, with the names of the language of the moment (D44).
    expect(canvasCaptions('Switch-1')).toHaveLength(1);
    expect(canvasCaptions('Router')).toHaveLength(1);
  });

  it('«Vaciar laboratorio» asks the same question and empties the lab', async () => {
    const user = userEvent.setup();
    saveLab(createExampleLab());
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await choose(user, 'header.clearLab');

    expect(confirm).toHaveBeenCalledWith(ES['confirm.clearLab']);
    expect(canvasCaptions('Router')).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('«Abrir caso» and «Compartir caso» open the two dialogs of the case', async () => {
    const user = userEvent.setup();
    render(<App />);

    await choose(user, 'header.importCase');
    expect(screen.getByRole('dialog', { name: ES['import.title'] })).not.toBeNull();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: ES['dialog.close'] }));

    await choose(user, 'header.shareCase');
    expect(screen.getByRole('dialog', { name: ES['export.title'] })).not.toBeNull();
  });
});
