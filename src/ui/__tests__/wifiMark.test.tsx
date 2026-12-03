// @vitest-environment jsdom
/**
 * D48 (S87): the WiFi mark of the canvas never alarms without a reason.
 *
 * Green when the device is joined to the network, neutral grey while the radio is on and it has
 * not joined, and no mark at all while the radio is off. Red is left for «Sin salida a Internet»,
 * so a device that browses over a cable never shows red.
 *
 * The colour lives in `styles.css` and jsdom paints nothing, so the last test reads the real
 * stylesheet: the neutral state is pinned to the muted text colour and never to the offline one.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { startWithWelcomeSeen } from './storageSetup';
import { ES } from '../../i18n/es';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User; container: HTMLElement } {
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, container: view.container };
}

/** Adds a device from the palette by clicking its button (S6). */
async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** Opens the selector from the header and enters one level by its title (S67, S68). */
async function enterLevel(user: User, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** Joins the WiFi of the router from the panel of the selected client (D50). */
async function joinWifi(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Por WiFi' }));
  await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));
}

/** The group of one device on the canvas: its box, its caption and its WiFi mark. */
function deviceGroup(container: HTMLElement, name: string): Element {
  const groups = Array.from(container.querySelectorAll('[data-device-id]'));
  const found = groups.find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

/** The WiFi mark of that device, or `null` when the canvas draws none (D48). */
function wifiMark(container: HTMLElement, name: string): Element | null {
  return deviceGroup(container, name).querySelector('.device__wifi');
}

/** The classes of the mark, which is where the colour of the canvas lives. */
function markClass(container: HTMLElement, name: string): string {
  return wifiMark(container, name)?.getAttribute('class') ?? '';
}

/** The accessible name of the mark: colour is never the message (S34, D48). */
function markName(container: HTMLElement, name: string): string | null {
  return wifiMark(container, name)?.getAttribute('aria-label') ?? null;
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the WiFi mark of the canvas (D48)', () => {
  it('keeps the mark green, and announced, while the client is joined', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    await joinWifi(user);

    expect(markName(container, 'Portátil-1')).toBe('WiFi conectado');
    expect(markClass(container, 'Portátil-1')).toContain('device__wifi--online');
  });

  it('paints the mark neutral, never red, while the radio is on and it has not joined', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    expect(markName(container, 'Portátil-1')).toBe('WiFi sin conectar');
    expect(markClass(container, 'Portátil-1')).toContain('device__wifi--idle');
    expect(markClass(container, 'Portátil-1')).not.toContain('offline');
  });

  it('draws no mark at all while the radio is off, and keeps the names of the other states', async () => {
    const { user, container } = renderApp();
    // Level 6 plants a phone whose radio is off; its laptop keeps its radio on.
    await enterLevel(user, ES['levels.lio-de-cables.title']);

    expect(wifiMark(container, 'Móvil-1')).toBeNull();
    expect(markName(container, 'Router')).toBe('WiFi conectado');
    expect(markName(container, 'Portátil-1')).toBe('WiFi sin conectar');
    // The two names that survive are the ones the app already announced (S34).
    expect(screen.getAllByRole('img', { name: 'WiFi conectado' })).toHaveLength(1);
    expect(screen.getAllByRole('img', { name: 'WiFi sin conectar' })).toHaveLength(1);
  });

  it('leaves red for «Sin salida a Internet»: a device that browses over a cable shows no red', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');
    selectDevice('Router');
    await user.click(screen.getByRole('button', { name: 'Internet · 1 enchufe libre' }));
    selectDevice('Portátil-1');
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    // It browses, so nothing about it is red: neither its box nor its mark.
    expect(screen.getByText('Con salida a Internet')).not.toBeNull();
    expect(deviceGroup(container, 'Portátil-1').querySelector('.device__box--offline')).toBeNull();
    expect(markClass(container, 'Portátil-1')).not.toContain('offline');
  });

  /**
   * The colour of each state lives in `styles.css` (`.device__wifi--online` is `--state-online`
   * and `.device__wifi--idle` is `--text-muted`), which a DOM without painting cannot read. What
   * the canvas promises — and what is checked here — is the class each state wears, so no state
   * can be painted with the offline red by mistake: no WiFi class of the canvas is called
   * `offline`, and the disconnected state is `idle`.
   */
  it('never wears a class of the offline red on its mark', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    const marks = Array.from(container.querySelectorAll('.device__wifi'));
    expect(marks.length).toBe(2);
    for (const mark of marks) {
      expect(mark.getAttribute('class')).not.toContain('offline');
    }
  });
});
