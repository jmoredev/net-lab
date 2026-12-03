// @vitest-environment jsdom
/**
 * D52 (S87, S90; artboard 05): cabling with clicks.
 *
 * Choosing «Con cable» asks «¿A qué equipo lo enchufas?» and offers one big button per device
 * that still has a compatible free socket, saying its name and how many sockets it has. Pressing
 * it plugs into the first free socket, and the same place shows «Enchufado a {equipo} · {puerto}»
 * with «Desenchufar». The router offers «Internet» for its WAN that way, and the choice of a
 * concrete socket moves into «Detalles técnicos».
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

/** The goals panel of the level on screen. */
function goalsPanel(): HTMLElement {
  return screen.getByRole('region', { name: ES['levels.panelTitle'] });
}

/** Opens a disclosure of the panel by its summary text (D46, D47). */
async function openDisclosure(user: User, title: string): Promise<void> {
  const summary = screen.getByText(title);
  const details = summary.closest('details');
  if (details?.hasAttribute('open') !== true) await user.click(summary);
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('cabling with clicks (D52)', () => {
  it('asks which device to plug into and names the free sockets of each one', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    const connections = block('connections');
    expect(within(connections).getByText('¿A qué equipo lo enchufas?')).not.toBeNull();

    // One button for the router, with its name and the sockets it still has free: four LAN.
    const target = within(connections).getByRole('button', { name: 'Router · 4 enchufes libres' });
    expect(target).not.toBeNull();
    // A single socket is written in the singular.
    selectDevice('Router');
    expect(within(block('connections')).getByRole('button', { name: 'Internet · 1 enchufe libre' })).not.toBeNull();
  });

  it('plugs into the first free socket of that device when the button is pressed', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    // The same place says where the cable went, and offers to take it out.
    expect(within(block('connections')).getByText('Enchufado a Router · LAN 1')).not.toBeNull();
    expect(within(block('connections')).getByRole('button', { name: 'Desenchufar' })).not.toBeNull();
    // One cable on the canvas, plugged into the laptop, so the pair is one single edit (S81).
    expect(container.querySelectorAll('line.cable')).toHaveLength(1);
    expect(within(block('technical')).queryByText('Puertos')).toBeNull();
  });

  it('takes the cable out from the same place', async () => {
    const { user, container } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    await user.click(within(block('connections')).getByRole('button', { name: 'Desenchufar' }));

    expect(container.querySelectorAll('line.cable')).toHaveLength(0);
    expect(within(block('connections')).queryByText(/Enchufado a/)).toBeNull();
    expect(within(block('connections')).getByText('¿A qué equipo lo enchufas?')).not.toBeNull();
  });

  it('offers «Internet» to the router for its WAN', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    expect(block('status').textContent).toContain('Sin salida a Internet');

    await user.click(screen.getByRole('button', { name: 'Internet · 1 enchufe libre' }));

    expect(within(block('connections')).getByText('Enchufado a Internet · WAN')).not.toBeNull();
    expect(block('status').textContent).toContain('Con salida a Internet');
  });

  it('moves the choice of a concrete socket into «Detalles técnicos»', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    // The old list of socket buttons is not part of the connections block any more (D52).
    expect(within(block('connections')).queryByRole('button', { name: 'LAN 3' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'LAN 3' })).toBeNull();

    await openDisclosure(user, ES['panel.details']);
    await user.click(screen.getByRole('button', { name: 'LAN 3' }));

    expect(within(block('connections')).getByText('Enchufado a Router · LAN 3')).not.toBeNull();
  });

  it('opens the sockets of the cable option only when «Con cable» is chosen', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    await user.click(screen.getByRole('button', { name: 'Por WiFi' }));
    expect(within(block('connections')).queryByText('¿A qué equipo lo enchufas?')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Con cable' }));
    expect(within(block('connections')).getByText('¿A qué equipo lo enchufas?')).not.toBeNull();
  });

  it('keeps saying that a phone takes no cable', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Móvil');

    expect(within(block('connections')).getByText('Un móvil no admite cable: solo se conecta por WiFi.')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Con cable' })).toBeNull();
  });
});

describe('the cable levels are still solvable with clicks (D52)', () => {
  it('solves the level of the laptop with no cable at all', async () => {
    const { user } = renderApp();
    await enterLevel(user, ES['levels.enchufa-portatil.title']);
    expect(within(goalsPanel()).queryByRole('status')).toBeNull();

    selectDevice('Portátil-1');
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });

  it('solves the level of the missing line to the Internet with the router panel', async () => {
    const { user } = renderApp();
    await enterLevel(user, ES['levels.falta-cable-internet.title']);
    expect(within(goalsPanel()).queryByRole('status')).toBeNull();

    selectDevice('Router');
    await user.click(screen.getByRole('button', { name: 'Internet · 1 enchufe libre' }));

    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });

  it('solves the classroom of the switch by plugging every PC into it', async () => {
    const { user } = renderApp();
    await enterLevel(user, ES['levels.switch-del-aula.title']);

    for (const name of ['Ordenador-1', 'Ordenador-2', 'Ordenador-3']) {
      selectDevice(name);
      await user.click(screen.getByRole('button', { name: /^Switch-1 · \d+ enchufes? libres?$/ }));
    }

    // The level already has its line to the Internet: what is missing is the switch at the router.
    selectDevice('Switch-1');
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    expect(within(goalsPanel()).getByRole('status').textContent).toBe(ES['levels.done']);
  });
});
