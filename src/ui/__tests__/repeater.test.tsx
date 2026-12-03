// @vitest-environment jsdom
/**
 * The WiFi repeater on screen (S94, S97, D67, D68): the palette adds it, its panel says what it
 * is and nothing that it cannot do — no cable section, no address, no send — and a packet
 * served by it is drawn with two dashed WiFi legs.
 *
 * The circles of the canvas and the band line of T4 are not part of this suite.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { addDevice, connectWifi, createLab, type Lab } from '../../domain/lab';
import type { Result } from '../../domain/types';
import { routeSegments } from '../animation';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User; container: HTMLElement } {
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, container: view.container };
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/** The line under the label a screen reader announces as the description of the button (D45). */
function descriptionOf(label: string): string | null {
  const button = screen.getByRole('button', { name: label });
  const id = button.getAttribute('aria-describedby');
  if (id === null) return null;
  return document.getElementById(id)?.textContent ?? null;
}

/** The group of one device on the canvas, found by the caption it draws. */
function deviceGroup(container: HTMLElement, name: string): Element {
  const groups = Array.from(container.querySelectorAll('[data-device-id]'));
  const found = groups.find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

/** The blocks of the panel, in the order they are drawn (D47). */
function blocks(): string[] {
  const panel = screen.getByRole('complementary', { name: 'Panel del dispositivo seleccionado' });
  return Array.from(panel.querySelectorAll('[data-block]')).map(
    (element) => element.getAttribute('data-block') ?? '',
  );
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the repeater in the palette (S94, D67)', () => {
  it('offers «Repetidor WiFi» with the line that says what it is for', () => {
    renderApp();

    expect(screen.getByRole('button', { name: 'Repetidor WiFi' })).toBeTruthy();
    expect(descriptionOf('Repetidor WiFi')).toBe(
      'Amplía la WiFi del router hasta donde no llega.',
    );
  });

  it('adds it with its default name and no complaint from the domain', async () => {
    const { user, container } = renderApp();

    await user.click(screen.getByRole('button', { name: 'Repetidor WiFi' }));

    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Repetidor-1');
    expect(deviceGroup(container, 'Repetidor-1')).toBeTruthy();
    // Nothing of the panel tells it to plug a cable.
    expect(screen.queryByText('¿A qué equipo lo enchufas?')).toBeNull();
  });

  it('shows it joined to the router as soon as it is placed inside the coverage (S97)', async () => {
    const { user, container } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Router' }));
    await user.click(screen.getByRole('button', { name: 'Repetidor WiFi' }));

    const mark = deviceGroup(container, 'Repetidor-1').querySelector('.device__wifi');
    expect(mark?.getAttribute('aria-label')).toBe('WiFi conectado');
    expect(mark?.getAttribute('class')).toContain('device__wifi--online');
  });
});

describe('the panel of a repeater (D47, D67)', () => {
  it('shows its type, its name and its state, and no connections, address or send', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Router' }));
    await user.click(screen.getByRole('button', { name: 'Repetidor WiFi' }));

    expect(blocks()).toEqual(['type', 'status', 'technical', 'delete', 'concepts']);
    expect(screen.queryByText('¿Cómo se conecta?')).toBeNull();
    expect(screen.queryByText('Su dirección en la red')).toBeNull();
    expect(screen.queryByLabelText('Dirección IP')).toBeNull();
    expect(screen.queryByText('Enviar un paquete de prueba')).toBeNull();
  });

  it('keeps the MAC in «Detalles técnicos» and offers no port', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Repetidor WiFi' }));
    await user.click(screen.getByText('Detalles técnicos'));

    const technical = screen.getByText('Detalles técnicos').closest('details');
    expect(technical?.textContent).toContain('MAC');
    expect(technical?.textContent).not.toContain('Puertos');
    expect(technical?.textContent).not.toContain('Cables');
  });
});

describe('the route through a repeater (D68)', () => {
  it('draws two WiFi legs, client to repeater and repeater to router', () => {
    let lab: Lab = unwrap(addDevice(createLab(), 'router', { x: 0, y: 0 }));
    const router = lab.devices[1].id;
    lab = unwrap(addDevice(lab, 'repeater', { x: 700, y: 0 }));
    lab = unwrap(addDevice(lab, 'phone', { x: 1400, y: 0 }));
    const phone = lab.devices[3].id;
    lab = unwrap(connectWifi(lab, phone, true));

    const segments = routeSegments(lab, phone, router);
    expect(segments).toHaveLength(2);
    expect(segments?.map((segment) => segment.medium)).toEqual(['wifi', 'wifi']);
    // Both legs end where the boxes are: the client, the repeater and the router.
    expect(segments?.[0].from).toEqual({ x: 1444, y: 44 });
    expect(segments?.[0].to).toEqual({ x: 744, y: 44 });
    expect(segments?.[1].to).toEqual({ x: 44, y: 44 });
  });
});
