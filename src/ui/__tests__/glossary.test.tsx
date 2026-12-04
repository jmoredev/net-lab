// @vitest-environment jsdom
/**
 * The glossary of D46: a «?» next to every term that has an analogy, which opens and closes
 * the explanation that already exists, only one at a time, and the concepts of the end of the
 * panel folded into a «Todos los conceptos» that starts closed.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';
import { ANALOGIES } from '../analogies';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User } {
  const user = userEvent.setup();
  render(<App />);
  return { user };
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** The «?» of a term, found by the accessible name D46 pins. */
function question(term: string): HTMLElement {
  return screen.getByRole('button', { name: `¿Qué es ${term}?` });
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the «?» of the panel (D46)', () => {
  it('opens the explanation and the analogy of its term and folds them again', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    const button = question('DHCP');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(ANALOGIES.es.dhcp.explanation)).toBeNull();

    await user.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(ANALOGIES.es.dhcp.explanation)).toBeTruthy();
    expect(screen.getByText(ANALOGIES.es.dhcp.analogy)).toBeTruthy();

    await user.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(ANALOGIES.es.dhcp.explanation)).toBeNull();
    expect(screen.queryByText(ANALOGIES.es.dhcp.analogy)).toBeNull();
  });

  it('keeps only one explanation open at a time', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    await user.click(question('DHCP'));
    expect(screen.getByText(ANALOGIES.es.dhcp.analogy)).toBeTruthy();

    await user.click(question('la WiFi'));

    expect(question('la WiFi').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(ANALOGIES.es.wifi.analogy)).toBeTruthy();
    // The first one closed itself: the panel never shows two glossaries at once.
    expect(question('DHCP').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(ANALOGIES.es.dhcp.analogy)).toBeNull();
  });

  it('sits next to IP, gateway, WiFi and cable on a client, and next to the MAC in its details', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    // The panel opens with the cable, so its «?» rides with its switch (D50, D52).
    for (const term of ['la IP', 'la puerta de enlace', 'el cable frente a la WiFi']) {
      expect(question(term)).toBeTruthy();
    }
    // The WiFi keeps its «?» inside its own medium, one press away (D46, D50).
    expect(screen.queryByRole('button', { name: '¿Qué es la WiFi?' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Por WiFi' }));
    expect(question('la WiFi')).toBeTruthy();
    // The client panel also explains DHCP, the mode of its address (D47).
    expect(question('DHCP')).toBeTruthy();

    // The MAC is technical detail, so its «?» lives inside «Detalles técnicos» (D46, D47.6).
    expect(screen.queryByRole('button', { name: '¿Qué es la MAC?' })).toBeNull();
    await user.click(screen.getByText('Detalles técnicos'));
    expect(question('la MAC')).toBeTruthy();
  });

  it('announces the «?» of a closed term and where its explanation will appear', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    const button = question('la IP');
    const target = button.getAttribute('aria-controls');
    expect(target).not.toBeNull();
    expect(document.getElementById(target!)).toBeNull();

    await user.click(button);
    const panel = document.getElementById(target!);
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain(ANALOGIES.es.ip.explanation);
  });

  it('opens a term that carries no pros and cons exactly as it did, with no lists (D73)', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');

    const button = question('la IP');
    await user.click(button);

    const panel = document.getElementById(button.getAttribute('aria-controls')!);
    expect(panel).not.toBeNull();
    expect(within(panel!).getByText(ANALOGIES.es.ip.explanation)).toBeTruthy();
    expect(within(panel!).getByText(ANALOGIES.es.ip.analogy)).toBeTruthy();
    expect(within(panel!).queryByRole('list')).toBeNull();
    expect(within(panel!).queryByText(ES['analogy.pros'])).toBeNull();
    expect(within(panel!).queryByText(ES['analogy.cons'])).toBeNull();
  });
});

describe('the concepts of the panel (D46, D47)', () => {
  /** The `<details>` the summary belongs to. */
  function detailsOf(summaryText: string): HTMLDetailsElement {
    const summary = screen.getByText(summaryText);
    const details = summary.closest('details');
    expect(details).not.toBeNull();
    return details as HTMLDetailsElement;
  }

  it('folds every concept into a closed «Todos los conceptos»', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    const details = detailsOf('Todos los conceptos');
    expect(details.hasAttribute('open')).toBe(false);
    // A closed disclosure renders nothing: no hidden explanations behind the student's back.
    expect(screen.queryByText(ANALOGIES.es.nat.explanation)).toBeNull();

    await user.click(screen.getByText('Todos los conceptos'));

    expect(details.hasAttribute('open')).toBe(true);
    expect(screen.getByText(ANALOGIES.es.nat.explanation)).toBeTruthy();
  });

  it('closes them again with a second click', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');

    await user.click(screen.getByText('Todos los conceptos'));
    await user.click(screen.getByText('Todos los conceptos'));

    expect(detailsOf('Todos los conceptos').hasAttribute('open')).toBe(false);
    expect(screen.queryByText(ANALOGIES.es.nat.explanation)).toBeNull();
  });
});
