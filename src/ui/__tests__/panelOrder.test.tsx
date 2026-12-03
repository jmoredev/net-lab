// @vitest-environment jsdom
/**
 * The order of the device panel of D47 (artboard 05): what the student needs first, always in
 * the same place, and what is only for the curious folded into two closed disclosures.
 *
 * The order is read from the blocks the panel marks with `data-block`, which is the contract
 * this test pins: type and name, the Internet state, the diagnosis or the question, the
 * connections, «Su dirección en la red», «Detalles técnicos», «Enviar un paquete de prueba»,
 * «Eliminar dispositivo» and «Todos los conceptos».
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User } {
  const user = userEvent.setup();
  render(<App />);
  return { user };
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** The open panel of the selected device. */
function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Panel del dispositivo seleccionado' });
}

/** The blocks of the panel, in the order they are drawn. */
function blocks(): string[] {
  return Array.from(panel().querySelectorAll('[data-block]')).map(
    (element) => element.getAttribute('data-block') ?? '',
  );
}

/** The block the panel marks with that name. */
function block(name: string): HTMLElement {
  const found = panel().querySelector(`[data-block="${name}"]`);
  if (found === null) throw new Error(`the panel has no block ${name}`);
  return found as HTMLElement;
}

/** The disclosure a summary text belongs to. */
function details(summaryText: string): HTMLDetailsElement {
  const summary = screen.getByText(summaryText);
  const found = summary.closest('details');
  if (found === null) throw new Error(`no <details> holds ${summaryText}`);
  return found as HTMLDetailsElement;
}

/** Router and laptop joined from the laptop panel with the target button of D52 (S13). */
async function cableRouterAndLaptop(user: User): Promise<void> {
  await addDevice(user, 'Router');
  await addDevice(user, 'Portátil');
  await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the order of the client panel (D47)', () => {
  it('puts the essentials first, in the order of the artboard', async () => {
    const { user } = renderApp();
    await cableRouterAndLaptop(user);

    expect(blocks()).toEqual([
      'type',
      'status',
      'diagnosis',
      'connections',
      'address',
      'technical',
      'send',
      'delete',
      'concepts',
    ]);
  });

  it('shows the type with its icon and the editable name in the first block (D47.1)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    expect(block('type').querySelector('svg')).not.toBeNull();
    expect(block('type').textContent).toContain('Portátil');
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Portátil-1');
  });

  it('says whether it reaches the Internet before anything else (D47.2)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    expect(block('status').textContent).toContain('Sin salida a Internet');
    // Not folded into any disclosure: it is the first thing the student needs.
    expect(block('status').closest('details')).toBeNull();
  });

  it('keeps its address always visible, with the mode and the manual fields (D47.5)', async () => {
    const { user } = renderApp();
    await cableRouterAndLaptop(user);

    const address = block('address');
    expect(address.textContent).toContain('Su dirección en la red');
    expect(address.textContent).toContain('Automática (DHCP)');
    expect(address.closest('details')).toBeNull();
    // The «?» of D46 rides with the terms of this block.
    expect(screen.getByRole('button', { name: '¿Qué es la IP?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '¿Qué es la puerta de enlace?' })).toBeTruthy();
  });

  it('folds the MAC, the ports and the cables into a closed «Detalles técnicos» (D47.6)', async () => {
    const { user } = renderApp();
    await cableRouterAndLaptop(user);

    const technical = details('Detalles técnicos');
    expect(technical.hasAttribute('open')).toBe(false);
    // Nothing of the closed disclosure is on screen.
    expect(screen.queryByText('Puertos')).toBeNull();

    await user.click(screen.getByText('Detalles técnicos'));

    expect(technical.hasAttribute('open')).toBe(true);
    const content = technical.textContent ?? '';
    expect(content).toContain('MAC');
    expect(content).toContain('Puertos');
    expect(content).toContain('Cables');
    // The MAC lives here and not in the address block (D47.5).
    expect(block('technical').textContent).toMatch(/[0-9A-F]{2}:[0-9A-F]{2}:/);
    expect(block('address').textContent).not.toMatch(/[0-9A-F]{2}:[0-9A-F]{2}:/);
  });

  it('folds the send into a closed «Enviar un paquete de prueba» (D47.7)', async () => {
    const { user } = renderApp();
    await cableRouterAndLaptop(user);

    const send = details('Enviar un paquete de prueba');
    expect(send.hasAttribute('open')).toBe(false);
    expect(screen.queryByLabelText('Destino')).toBeNull();

    await user.click(screen.getByText('Enviar un paquete de prueba'));

    expect(send.hasAttribute('open')).toBe(true);
    expect(screen.getByLabelText('Destino')).toBeTruthy();
  });

  it('leaves «Eliminar dispositivo» after the disclosures and outside them (D47.8)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    const remove = screen.getByRole('button', { name: 'Eliminar dispositivo' });
    expect(block('delete').contains(remove)).toBe(true);
    expect(remove.closest('details')).toBeNull();
  });
});

describe('the order of the router panel (D47)', () => {
  it('keeps its LAN address, its DHCP range and its WiFi visible, and diagnoses before them', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    expect(blocks()).toEqual([
      'type',
      'status',
      'diagnosis',
      'configuration',
      'connections',
      'technical',
      'send',
      'delete',
      'concepts',
    ]);

    const configuration = block('configuration');
    expect(configuration.closest('details')).toBeNull();
    expect(screen.getByLabelText('Dirección LAN del router')).toBeTruthy();
    expect(screen.getByLabelText('Rango DHCP: desde')).toBeTruthy();
    // DHCP has its «?», and the diagnosis — the missing WAN cable — comes before it.
    expect(screen.getByRole('button', { name: '¿Qué es DHCP?' })).toBeTruthy();
    expect(block('diagnosis').textContent).toContain('falta el cable WAN');
  });

  it('moves the MAC and the ports of the router into «Detalles técnicos» (D47)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    expect(block('configuration').textContent).not.toContain('MAC');

    await user.click(screen.getByText('Detalles técnicos'));

    expect(block('technical').textContent).toContain('MAC');
    expect(block('technical').textContent).toContain('Puertos');
  });
});
