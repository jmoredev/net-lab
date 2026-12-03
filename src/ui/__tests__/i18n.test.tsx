// @vitest-environment jsdom
/**
 * Language tier: the switcher of S36, the Spanish default of S37, the full coverage of S38,
 * the memory of S39 and the English content of S42, driven through the real application.
 *
 * Every query goes through what the student can see or read, and every assertion uses the
 * exact wording of the catalogue: the Spanish side is frozen, the English side is content.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { openMoreOptions } from './headerActions';
import { startWithWelcomeSeen } from './storageSetup';
import { ANALOGIES } from '../analogies';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import type { UiKey } from '../../i18n/types';

type User = ReturnType<typeof userEvent.setup>;

/** A fresh app in the DOM, with a user that clicks and types like a student (S36). */
function renderApp(): { user: User; view: ReturnType<typeof render> } {
  const user = userEvent.setup();
  return { user, view: render(<App />) };
}

/** Adds a device from the palette by clicking its button (S6). */
async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** Router and laptop joined from the panel, with the target button of D52 (S13). */
async function cableRouterAndLaptop(user: User): Promise<void> {
  await addDevice(user, 'Router');
  await addDevice(user, 'Portátil');
  await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));
}

/** Selects a device on the canvas by its caption, which may carry its address (S29). */
function selectDeviceByCaption(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** The switcher is the only way the language changes (S36). */
async function switchLanguage(user: User, label: 'ES' | 'ENG'): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** Everything the student can read on the page, joined the way a screen reader reads it. */
function pageText(): string {
  return document.body.textContent ?? '';
}

beforeEach(() => {
  // Every test starts with nothing stored: Spanish by default (S37) and the welcome of D55
  // already read, which every test but the ones of the welcome itself takes for granted.
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/* ------------------------------------------------------------------------------------
 * 1-2. Spanish by default and the switch to English (S36, S37, S38)
 * ---------------------------------------------------------------------------------- */

describe('the language switcher', () => {
  it('opens in Spanish and marks the whole document as Spanish', async () => {
    const { user } = renderApp();
    await openMoreOptions(user);

    expect(screen.getByRole('menuitem', { name: 'Cargar ejemplo' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Portátil' })).not.toBeNull();
    expect(document.documentElement.lang).toBe('es');
    expect(document.title).toBe(ES['app.title']);
  });

  it('switches the actions, the palette and the open panel to English', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    expect(screen.getByText('Configuración')).not.toBeNull();
    // The concepts are one of the closed disclosures of the panel (D46): the test opens it
    // so the didactic text of the router is really on screen in both languages.
    await user.click(screen.getByText(ES['panel.allConcepts']));

    await switchLanguage(user, 'ENG');
    // The actions of the lab and of the case live behind the menu now (D56), in English too.
    await openMoreOptions(user, EN['header.moreOptions']);

    expect(screen.getByRole('menuitem', { name: 'Load example' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Laptop' })).not.toBeNull();
    expect(screen.getByRole('complementary', { name: 'Device palette' })).not.toBeNull();
    expect(screen.getByRole('complementary', { name: 'Selected device panel' })).not.toBeNull();
    // The panel that was open is still open, and it is now in English.
    expect(screen.getByText('Settings')).not.toBeNull();
    expect(screen.queryByText('Configuración')).toBeNull();
    // The didactic content is English content too, not the Spanish text left in place (S42).
    expect(pageText()).toContain(ANALOGIES.en.router.explanation);
    expect(pageText()).toContain(ANALOGIES.en.gateway.analogy);
    expect(pageText()).not.toContain(ANALOGIES.es.router.explanation);
    expect(pageText()).not.toContain(ANALOGIES.es.gateway.analogy);
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe(EN['app.title']);
  });
});

/* ------------------------------------------------------------------------------------
 * 3. A diagnostic keeps its values in English (S38, S22 row 6)
 * ---------------------------------------------------------------------------------- */

describe('diagnostics in English', () => {
  it('writes the subnet diagnosis with its interpolated values, never a Spanish sentence', async () => {
    const { user } = renderApp();
    await cableRouterAndLaptop(user);

    await user.selectOptions(screen.getByLabelText('Dirección IP'), 'manual');
    const manualIp = screen.getByLabelText('IP manual');
    await user.clear(manualIp);
    await user.type(manualIp, '10.0.0.5{Enter}');
    // The diagnosis is behind the quiz now (S76), so the risk comes before the sentence.
    await user.click(screen.getByRole('button', { name: ES['quiz.option.ip-outside-subnet'] }));
    // The same row, first in Spanish, so the switch below is the only thing that changes.
    expect(screen.getByText('La IP 10.0.0.5 no pertenece a la subred 192.168.1.0.')).not.toBeNull();

    await switchLanguage(user, 'ENG');

    expect(screen.getByText('IP 10.0.0.5 is not in the subnet 192.168.1.0.')).not.toBeNull();
    expect(screen.queryByText(/no pertenece a la subred/)).toBeNull();
    // A placeholder the catalogue failed to fill would print itself or `undefined`.
    expect(pageText()).not.toContain('undefined');
    expect(pageText()).not.toContain('{ip}');
    expect(pageText()).not.toContain('{network}');
  });
});

/* ------------------------------------------------------------------------------------
 * 4. A validation message in English (S38, S40)
 * ---------------------------------------------------------------------------------- */

describe('validation messages in English', () => {
  it('shows the duplicate-name banner in English after the switch', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');
    await switchLanguage(user, 'ENG');

    const nameField = screen.getByLabelText('Name');
    await user.clear(nameField);
    await user.type(nameField, 'Router{Enter}');

    expect(screen.getByRole('status').textContent).toContain(
      'A device called Router already exists.',
    );
    expect(screen.queryByText(/Ya hay un dispositivo llamado/)).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * 5-6. The choice is remembered, and a broken value does not break the app (S39)
 * ---------------------------------------------------------------------------------- */

describe('remembering the choice', () => {
  it('keeps English after unmounting and rendering again', async () => {
    const { user, view } = renderApp();
    await switchLanguage(user, 'ENG');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('en');

    view.unmount();
    const second = renderApp();
    await openMoreOptions(second.user, EN['header.moreOptions']);

    expect(screen.getByRole('menuitem', { name: 'Load example' })).not.toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Cargar ejemplo' })).toBeNull();
    expect(document.documentElement.lang).toBe('en');
  });

  it('falls back to Spanish without throwing when the stored value is not a language', async () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'fr');

    expect(() => renderApp()).not.toThrow();

    await openMoreOptions(userEvent.setup());
    expect(screen.getByRole('menuitem', { name: 'Cargar ejemplo' })).not.toBeNull();
    expect(document.documentElement.lang).toBe('es');
  });
});

/* ------------------------------------------------------------------------------------
 * 7. The switcher is a pair of toggle buttons with names (S36, D24)
 * ---------------------------------------------------------------------------------- */

describe('switcher accessibility', () => {
  it('exposes both languages as buttons and marks which one is pressed', async () => {
    const { user } = renderApp();
    const spanish = screen.getByRole('button', { name: 'ES' });
    const english = screen.getByRole('button', { name: 'ENG' });

    expect(spanish.getAttribute('aria-pressed')).toBe('true');
    expect(english.getAttribute('aria-pressed')).toBe('false');

    await user.click(english);

    expect(spanish.getAttribute('aria-pressed')).toBe('false');
    expect(english.getAttribute('aria-pressed')).toBe('true');
  });
});

/* ------------------------------------------------------------------------------------
 * 8. No screen shows two languages at once (S38)
 * ---------------------------------------------------------------------------------- */

/** Keys the screen shows at once with the router panel open, in both languages. */
const ONE_SCREEN: UiKey[] = [
  'header.loadExample',
  'header.clearLab',
  'palette.title',
  'palette.hint',
  'palette.taken',
  'panel.configuration',
  'panel.details',
  'panel.send',
  'panel.allConcepts',
  'field.routerLanIp',
  'field.dhcpStart',
  // The send controls live inside «Enviar un paquete de prueba», which the test opens (D47.7).
  'field.destination',
  'action.send',
  'action.deleteDevice',
  // D41: en el laboratorio libre el cable WAN que falta se ve directo, así que el quiz de ese
  // mismo router roto solo se abre dentro de un nivel (S76, D41): el nivel 2 lo entrega igual.
  'quiz.question',
  'quiz.hintAction',
  'quiz.option.router-no-wan',
  'quiz.option.not-connected',
  'quiz.option.dead-end-cable',
  'quiz.option.router-wifi-off',
];

describe('one language on one screen', () => {
  it('leaves no Spanish sentence behind after the switch', async () => {
    const { user } = renderApp();
    // A level, because the quiz of a missing WAN cable only opens there (D41).
    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.falta-cable-internet.title']) }),
    );
    selectDeviceByCaption('Router');
    // The send is one of the closed disclosures of the panel (D47.7): opening it puts its
    // controls on screen, which is what this list has to check in both languages.
    await user.click(screen.getByText(ES['panel.send']));

    // Two of the sentences of the list are options of the menu of D56: it is opened here
    // instead of being taken for granted.
    await openMoreOptions(user);

    // The list is only worth asserting if every sentence is really on screen in Spanish.
    for (const key of ONE_SCREEN) expect(pageText()).toContain(ES[key]);

    // The switch is outside the menu, so choosing a language closes it: it is opened again.
    await switchLanguage(user, 'ENG');
    await openMoreOptions(user, EN['header.moreOptions']);

    for (const key of ONE_SCREEN) {
      expect(pageText()).not.toContain(ES[key]);
      expect(pageText()).toContain(EN[key]);
    }
  });
});
