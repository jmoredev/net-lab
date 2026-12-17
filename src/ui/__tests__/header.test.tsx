// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { openMoreOptions } from './headerActions';
import { startWithWelcomeSeen } from './storageSetup';

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});
afterEach(cleanup);

/**
 * The top bar after D56: «Desafíos» is the one primary action, the history of the lab stays
 * next to it, and the rest of the gestures — the lab setup and the case file — live inside
 * «Más opciones», where they are still two named kinds of gesture and not six loose buttons.
 */
describe('header: the challenges first, and the rest behind the menu', () => {
  it('keeps the challenges and the two history buttons in the lab group', () => {
    render(<App />);

    const lab = screen.getByRole('group', { name: ES['header.labGroup'] });

    expect(within(lab).getByRole('button', { name: ES['levels.action'] })).not.toBeNull();
    expect(within(lab).getByRole('button', { name: ES['action.undo'] })).not.toBeNull();
    expect(within(lab).getByRole('button', { name: ES['action.redo'] })).not.toBeNull();
    // The lab and the case actions are not in the bar any more: the menu owns them (D56).
    expect(within(lab).queryByRole('button', { name: ES['header.loadExample'] })).toBeNull();
    expect(within(lab).queryByRole('button', { name: ES['header.clearLab'] })).toBeNull();
    expect(within(lab).queryByRole('button', { name: ES['header.importCase'] })).toBeNull();
    expect(within(lab).queryByRole('button', { name: ES['header.shareCase'] })).toBeNull();
  });

  it('puts the whole menu behind one button, and none of its actions in the bar', () => {
    render(<App />);

    // Nothing of the menu is on screen until the student asks for it.
    expect(screen.queryByRole('menu')).toBeNull();
    for (const name of [
      ES['header.loadExample'],
      ES['header.clearLab'],
      ES['header.importCase'],
      ES['header.shareCase'],
      ES['dictionary.title'],
      ES['header.menuHowItWorks'],
    ]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.getByRole('button', { name: ES['header.moreOptions'] })).not.toBeNull();
  });

  it('keeps the two history buttons off while there is no history (S83)', () => {
    render(<App />);

    const lab = screen.getByRole('group', { name: ES['header.labGroup'] });
    const undo = within(lab).getByRole('button', { name: ES['action.undo'] });
    const redo = within(lab).getByRole('button', { name: ES['action.redo'] });

    // The gesture and its shortcut are the same action, and the shortcut is announced (S83).
    expect(undo.getAttribute('aria-keyshortcuts')).toBe('Control+Z');
    expect(redo.getAttribute('aria-keyshortcuts')).toBe('Control+Y');
    // Visible but dim: the first render has no step to walk in either direction.
    expect(undo.hasAttribute('disabled')).toBe(true);
    expect(redo.hasAttribute('disabled')).toBe(true);
  });

  it('keeps the lab next to the history and the language outside both', () => {
    render(<App />);

    const header = screen.getByRole('banner');

    expect(
      within(header)
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual([ES['header.labGroup'], ES['lang.switcher']]);
  });

  it('reads the eight options of the menu in the order of D56, D143 and D149', async () => {
    const user = userEvent.setup();
    render(<App />);

    await openMoreOptions(user);

    expect(
      within(screen.getByRole('menu'))
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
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
