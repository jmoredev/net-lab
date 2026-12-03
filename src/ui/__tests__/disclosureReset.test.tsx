// @vitest-environment jsdom
/**
 * D53 (R2-002/R3-002): the folded sections start closed again with every device.
 *
 * «Detalles técnicos», «Enviar un paquete de prueba» and «Todos los conceptos» are the three
 * disclosures of the panel (D46, D47). Opening them belongs to the device whose panel was open:
 * another device is read from the top, not from wherever the previous one was left.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { startWithWelcomeSeen } from './storageSetup';
import { ES } from '../../i18n/es';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User } {
  const user = userEvent.setup();
  render(<App />);
  return { user };
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

/** Selects a device on the canvas, which opens its panel without any drag (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** The disclosure a summary text belongs to. */
function disclosure(summaryText: string): HTMLDetailsElement {
  const summary = screen.getByText(summaryText);
  const found = summary.closest('details');
  if (found === null) throw new Error(`no <details> holds ${summaryText}`);
  return found as HTMLDetailsElement;
}

/** Opens a disclosure if it is still closed. */
async function open(user: User, summaryText: string): Promise<void> {
  if (!disclosure(summaryText).hasAttribute('open')) {
    await user.click(screen.getByText(summaryText));
  }
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the disclosures of the panel (D53)', () => {
  it('folds them again when another device is selected', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');

    for (const title of [ES['panel.details'], ES['panel.send'], ES['panel.allConcepts']]) {
      await open(user, title);
      expect(disclosure(title).hasAttribute('open'), title).toBe(true);
    }
    expect(screen.queryByLabelText(ES['field.destination'])).not.toBeNull();

    selectDevice('Router');

    for (const title of [ES['panel.details'], ES['panel.send'], ES['panel.allConcepts']]) {
      expect(disclosure(title).hasAttribute('open'), title).toBe(false);
    }
    // Nothing of the closed disclosures is on screen either: they really start from the top.
    expect(screen.queryByLabelText(ES['field.destination'])).toBeNull();
    expect(screen.queryByText('Puertos')).toBeNull();
  });

  it('folds them again when the student comes back to the first device', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Router');
    await addDevice(user, 'Portátil');
    await open(user, ES['panel.details']);
    expect(disclosure(ES['panel.details']).hasAttribute('open')).toBe(true);

    selectDevice('Router');
    selectDevice('Portátil-1');

    expect(disclosure(ES['panel.details']).hasAttribute('open')).toBe(false);
  });

  it('keeps a disclosure open while the same device stays on screen', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');
    await open(user, ES['panel.details']);

    // A change of the lab that keeps the selection is not a change of device.
    await user.selectOptions(screen.getByLabelText(ES['field.ipAddress']), 'manual');

    expect(disclosure(ES['panel.details']).hasAttribute('open')).toBe(true);
  });
});
