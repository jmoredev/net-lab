// @vitest-environment jsdom
/**
 * D50 (S87): one single WiFi control on a client.
 *
 * The «WiFi» checkbox and the separate «Conectar a la WiFi» button are gone. Inside «¿Cómo se
 * conecta?» there is one action: «Conectar por WiFi», which turns the radio on if it was off and
 * joins the router network in one step of the history, and «Desconectar de la WiFi», which only
 * leaves the network. The cable keeps its switch, labelled «Cable activado».
 *
 * D51 (S87): a failure caused by an action of the panel is shown inside the panel, in the
 * section of that action and with `role="status"`; the top banner stays for the canvas, the
 * header and the dialogs, and its wording never changes.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { startWithWelcomeSeen } from './storageSetup';
import { ES } from '../../i18n/es';
import { addDevice as addLabDevice, createLab, type Lab } from '../../domain/lab';
import { STORAGE_KEY, serialize } from '../storage';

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

/** The panel of the selected device. */
function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: ES['panel.label'] });
}

/** The block the panel marks with that name (D47). */
function block(name: string): HTMLElement {
  const found = panel().querySelector(`[data-block="${name}"]`);
  if (found === null) throw new Error(`the panel has no block ${name}`);
  return found as HTMLElement;
}

/** The WiFi mark of one device on the canvas, by the accessible name of its state (D48). */
function wifiMarkOf(name: string): string | null {
  const groups = Array.from(document.querySelectorAll('[data-device-id]'));
  const group = groups.find((candidate) => {
    const caption = candidate.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  return group?.querySelector('.device__wifi')?.getAttribute('aria-label') ?? null;
}

/** Chooses one of the two media of «¿Cómo se conecta?» (D52). */
async function chooseMedium(user: User, label: 'Con cable' | 'Por WiFi'): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** A lab of the domain, ready to be opened by the app as its stored document (S31). */
function unwrap(result: { ok: true; value: Lab } | { ok: false; error: string }): Lab {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/**
 * Opens the app with a router and a laptop far apart: 1081 viewBox units, outside both circles
 * of D63. The free lab can build that state by dragging, and the stored document the app reads
 * on start is the shortest door to it.
 */
function startWithFarLaptop(): void {
  const withRouter = unwrap(addLabDevice(createLab(), 'router', { x: 100, y: 100 }));
  window.localStorage.setItem(STORAGE_KEY, serialize(unwrap(addLabDevice(withRouter, 'laptop', { x: 1000, y: 700 }))));
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('one single WiFi control per client (D50)', () => {
  it('drops the WiFi checkbox and the separate join button of the client', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    // No checkbox of the radio and no second action: the old two controls are gone (S87).
    expect(screen.queryByLabelText(ES['field.wifi'])).toBeNull();
    expect(screen.queryByRole('button', { name: 'Conectar a la WiFi' })).toBeNull();

    await chooseMedium(user, 'Por WiFi');

    expect(screen.getByRole('button', { name: 'Conectar por WiFi' })).not.toBeNull();
    // The label that said «WiFi» on the checkbox is not a toggle of the client any more.
    expect(screen.queryByLabelText(ES['field.wifi'])).toBeNull();
  });

  it('joins the network, turning the radio on, in one single step of the history', async () => {
    const { user } = renderApp();
    // Level 6 plants a phone with its radio off: the only way back is the one button (D50).
    await enterLevel(user, ES['levels.lio-de-cables.title']);
    selectDevice('Móvil-1');
    expect(wifiMarkOf('Móvil-1')).toBeNull();

    // A phone has no cable, so its panel goes straight to the one WiFi action (D52).
    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));

    expect(wifiMarkOf('Móvil-1')).toBe('WiFi conectado');
    expect(screen.getByRole('button', { name: 'Desconectar de la WiFi' })).not.toBeNull();

    // One step back undoes the radio and the join together: the button offers the join again
    // and the canvas draws no mark, because the radio is off again (D48, S81).
    await user.click(screen.getByRole('button', { name: ES['action.undo'] }));

    expect(screen.getByRole('button', { name: 'Conectar por WiFi' })).not.toBeNull();
    expect(wifiMarkOf('Móvil-1')).toBeNull();
  });

  it('leaves the network without turning the radio off', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');
    await chooseMedium(user, 'Por WiFi');
    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));
    expect(wifiMarkOf('Portátil-1')).toBe('WiFi conectado');

    await user.click(screen.getByRole('button', { name: 'Desconectar de la WiFi' }));

    // Not joined but still on: the neutral mark, not the missing one (D48, D50).
    expect(wifiMarkOf('Portátil-1')).toBe('WiFi sin conectar');
    expect(screen.getByRole('button', { name: 'Conectar por WiFi' })).not.toBeNull();
  });

  it('keeps the switch of the cable, labelled «Cable activado», next to the cable option', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    const cable = within(block('connections'));
    expect(cable.getByLabelText('Cable activado')).not.toBeNull();
    expect(cable.getByRole('button', { name: 'Con cable' })).not.toBeNull();
    // The old label of the switch, «Ethernet», is gone with the vocabulary of the panel.
    expect(screen.queryByLabelText('Ethernet')).toBeNull();
  });

  it('keeps the WiFi switch of the router exactly as it was (D50)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    const wifi = screen.getByLabelText(ES['field.wifi']) as HTMLInputElement;
    expect(wifi.checked).toBe(true);
    await user.click(wifi);
    expect(wifi.checked).toBe(false);
  });
});

describe('the errors of the panel appear next to their button (D51)', () => {
  it('explains that there is no router yet inside the panel, not in the top banner', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Portátil');
    await chooseMedium(user, 'Por WiFi');

    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));

    const failure = within(block('connections')).getByRole('status');
    expect(failure.textContent).toBe('Todavía no hay ningún router en el laboratorio.');
    expect(container.querySelector('.banner')).toBeNull();
  });

  it('explains that the WiFi of the router is off, in the same place', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await user.click(screen.getByLabelText(ES['field.wifi']));
    await addDevice(user, 'Portátil');
    await chooseMedium(user, 'Por WiFi');

    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));

    expect(within(block('connections')).getByRole('status').textContent).toBe(
      'El WiFi del router está desactivado.',
    );
    expect(container.querySelector('.banner')).toBeNull();
  });

  /**
   * D64: the join is still an action, and a device that is outside both circles of D63 cannot
   * join. The reason appears next to the button that failed (D51), not in the top banner.
   */
  it('explains that a device outside the coverage cannot join, next to its button', async () => {
    startWithFarLaptop();
    const { user, container } = renderApp();
    selectDevice('Laptop-1');
    await chooseMedium(user, 'Por WiFi');

    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));

    expect(within(block('connections')).getByRole('status').textContent).toBe(
      'Este dispositivo está fuera de la cobertura WiFi.',
    );
    expect(container.querySelector('.banner')).toBeNull();
  });

  it('shows a failure of an address field inside «Su dirección en la red»', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    await user.selectOptions(screen.getByLabelText(ES['field.ipAddress']), 'manual');
    const manualIp = screen.getByLabelText(ES['field.manualIp']);
    await user.clear(manualIp);
    await user.type(manualIp, '10.0.0.300{Enter}');

    expect(within(block('address')).getByRole('status').textContent).toBe(
      'Escribe una dirección IPv4 válida, por ejemplo 192.168.1.20.',
    );
    expect(container.querySelector('.banner')).toBeNull();
  });

  it('shows a failure of the router configuration inside its own section', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');

    const lanIp = screen.getByLabelText(ES['field.routerLanIp']);
    await user.clear(lanIp);
    await user.type(lanIp, '192.168.1.0{Enter}');

    expect(within(block('configuration')).getByRole('status').textContent).toBe(
      'La dirección del router no puede terminar en .0 ni en .255.',
    );
    expect(container.querySelector('.banner')).toBeNull();
  });

  it('shows a rejected name next to the name field of the panel', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    const name = screen.getByLabelText(ES['field.name']);
    await user.clear(name);
    await user.type(name, 'Router{Enter}');

    expect(within(block('type')).getByRole('status').textContent).toBe(
      'Ya hay un dispositivo llamado Router.',
    );
    expect(container.querySelector('.banner')).toBeNull();
  });

  it('forgets the failure as soon as the student fixes it', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');
    await chooseMedium(user, 'Por WiFi');
    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));
    expect(within(block('connections')).getByRole('status')).not.toBeNull();

    // A router arrives: the reason is gone, and the same button now works.
    await addDevice(user, 'Router');
    selectDevice('Portátil-1');
    await chooseMedium(user, 'Por WiFi');
    expect(within(block('connections')).queryByRole('status')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));
    expect(wifiMarkOf('Portátil-1')).toBe('WiFi conectado');
  });
});

describe('the free lab still completes its WiFi level (D50)', () => {
  it('solves the level of the laptop that never joined', async () => {
    const { user } = renderApp();
    await enterLevel(user, ES['levels.wifi-sin-enganchar.title']);
    expect(within(screen.getByRole('region', { name: ES['levels.panelTitle'] })).queryByRole('status')).toBeNull();

    selectDevice('Portátil-1');
    await chooseMedium(user, 'Por WiFi');
    await user.click(screen.getByRole('button', { name: 'Conectar por WiFi' }));

    expect(
      within(screen.getByRole('region', { name: ES['levels.panelTitle'] })).getByRole('status')
        .textContent,
    ).toBe(ES['levels.done']);
  });
});
