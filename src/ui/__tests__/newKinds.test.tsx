// @vitest-environment jsdom
/**
 * D86 on the real app: the three devices of S107 live in the palette, each one with its help
 * text, and a click adds it with the default name of the language on screen. The same file
 * checks that the lab storage gives them back whole, because a saved lab is the interface's
 * promise (`src/ui/storage.ts` reads the shared validator of the domain).
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { computeStatus } from '../../domain/diagnostics';
import { addDevice, createLab, type Lab, type Result } from '../../domain/lab';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { parseLab, serialize } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

/** The three kinds of D86 with the words the catalogue gives them, in both languages. */
const NEW_KINDS = [
  { kind: 'tv', es: ES['kind.tv'], en: EN['kind.tv'], bornEs: 'Smart TV-1', bornEn: 'Smart TV-1' },
  { kind: 'console', es: ES['kind.console'], en: EN['kind.console'], bornEs: 'Consola-1', bornEn: 'Console-1' },
  { kind: 'printer', es: ES['kind.printer'], en: EN['kind.printer'], bornEs: 'Impresora-1', bornEn: 'Printer-1' },
] as const;

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

function renderApp(): User {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

/** Every caption of the canvas that carries that name, which is how a student sees a device. */
function canvasCaptions(name: string): Element[] {
  return Array.from(document.querySelectorAll('svg text')).filter(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
}

/** The line under the label a screen reader announces as the description of the button. */
function descriptionOf(label: string): string | null {
  const button = screen.getByRole('button', { name: label });
  const id = button.getAttribute('aria-describedby');
  if (id === null) return null;
  return document.getElementById(id)?.textContent ?? null;
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('D86: the three new kinds in the palette', () => {
  it('adds each of them with the default name of the Spanish catalogue', async () => {
    const user = renderApp();

    for (const entry of NEW_KINDS) {
      await user.click(screen.getByRole('button', { name: entry.es }));
      expect(canvasCaptions(entry.bornEs), `${entry.es} was not added`).toHaveLength(1);
    }
  });

  it('adds each of them with the default name of the English catalogue', async () => {
    const user = renderApp();
    await user.click(screen.getByRole('button', { name: 'ENG' }));

    for (const entry of NEW_KINDS) {
      await user.click(screen.getByRole('button', { name: entry.en }));
      expect(canvasCaptions(entry.bornEn), `${entry.en} was not added`).toHaveLength(1);
    }
  });

  it('says under each label what the device is for, in both languages', async () => {
    renderApp();

    for (const entry of NEW_KINDS) {
      expect(descriptionOf(entry.es), `${entry.es} carries no help line`).not.toBeNull();
    }
    expect(descriptionOf(ES['kind.tv'])).toBe(ES['palette.aboutTv']);
    expect(descriptionOf(ES['kind.console'])).toBe(ES['palette.aboutConsole']);
    expect(descriptionOf(ES['kind.printer'])).toBe(ES['palette.aboutPrinter']);

    cleanup();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'ENG' }));

    expect(descriptionOf(EN['kind.tv'])).toBe(EN['palette.aboutTv']);
    expect(descriptionOf(EN['kind.console'])).toBe(EN['palette.aboutConsole']);
    expect(descriptionOf(EN['kind.printer'])).toBe(EN['palette.aboutPrinter']);
  });
});

describe('D86: a lab with the three new kinds is saved and loaded whole', () => {
  it('gives back the same kinds, the same names and the same diagnosis', () => {
    let lab: Lab = createLab();
    lab = unwrap(addDevice(lab, 'router', { x: 100, y: 100 }));
    for (const [index, entry] of NEW_KINDS.entries()) {
      lab = unwrap(addDevice(lab, entry.kind, { x: 200 + index * 40, y: 300 }));
    }

    const reloaded = parseLab(serialize(lab));
    expect(reloaded).not.toBeNull();
    if (reloaded === null) return;

    expect(reloaded.devices.map((device) => [device.kind, device.name])).toEqual(
      lab.devices.map((device) => [device.kind, device.name]),
    );

    const before = computeStatus(lab);
    const after = computeStatus(reloaded);
    for (const device of reloaded.devices) {
      expect(after[device.id], `${device.name} came back different`).toEqual(before[device.id]);
    }
  });
});
