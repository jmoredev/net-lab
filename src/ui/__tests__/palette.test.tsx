// @vitest-environment jsdom
/**
 * The palette of D45.
 *
 * The note when the lab is full (S47, D29): the number in the sentence is the number of
 * devices the lab really holds, not the cap: a lab saved by a build without the cap keeps
 * loading (D30, L10), and telling its owner "20 devices" while the drawer shows 21 would be a
 * lie about their own work.
 *
 * And the palette of the artboard 05 (D45): the title «Añadir», the Spanish labels of the
 * classroom vocabulary, one line under each label saying what the device is for, the disabled
 * router saying «Ya hay uno» instead of the old red note, and the same palette in English.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDevice, createLab, type Lab } from '../../domain/lab';
import { MAX_DEVICES, type Result } from '../../domain/types';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { DevicePalette } from '../components/DevicePalette';
import { labStateWith, type LabState } from '../labReducer';

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** The lab of the app at the cap: twenty user devices plus the implicit Internet node. */
function atTheCap(): Lab {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 0, y: 0 }));
  for (let index = 1; index < MAX_DEVICES; index += 1) {
    lab = unwrap(addDevice(lab, 'laptop', { x: index, y: index }));
  }
  return lab;
}

/** A lab from a build without the cap: the twenty-first device only exists in storage. */
function overTheCap(): Lab {
  const lab = atTheCap();
  const legacy = { ...lab.devices[2], id: 'legacy', name: 'Laptop-vieja', mac: '02:00:00:00:00:99' };
  return { ...lab, devices: [...lab.devices, legacy] };
}

function stateOf(lab: Lab): LabState {
  return labStateWith(lab);
}

function renderPalette(lab: Lab): void {
  render(
    <LanguageProvider>
      <DevicePalette state={stateOf(lab)} dispatch={vi.fn()} busy={false} draggingId={null} />
    </LanguageProvider>,
  );
}

/** A palette with a router already on the canvas, which disables the router button (D45). */
function withRouter(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 0, y: 0 }));
}

/** The line under the label a screen reader announces as the description of the button (D45). */
function descriptionOf(label: string): string | null {
  const button = screen.getByRole('button', { name: label });
  const id = button.getAttribute('aria-describedby');
  if (id === null) return null;
  return document.getElementById(id)?.textContent ?? null;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('DevicePalette: the note of a full lab (S47, D29)', () => {
  it('says how many devices the lab really holds when an old lab is over the cap', () => {
    renderPalette(overTheCap());

    // 21 user devices, so the sentence says 21 and not the cap it passed.
    expect(screen.getByText('El laboratorio ya tiene 21 dispositivos.')).toBeTruthy();
  });

  it('keeps the sentence of a lab at the cap as it was', () => {
    renderPalette(atTheCap());

    expect(screen.getByText(`El laboratorio ya tiene ${MAX_DEVICES} dispositivos.`)).toBeTruthy();
  });
});

describe('DevicePalette: the palette of the artboard 05 (D45)', () => {
  it('titles itself «Añadir» and labels every kind in Spanish of Spain', () => {
    renderPalette(createLab());

    expect(screen.getByText('Añadir')).toBeTruthy();
    for (const label of ['Router', 'Switch', 'Portátil', 'Ordenador', 'Móvil', 'Repetidor WiFi']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    // The old vocabulary is gone from the palette (S86).
    expect(screen.queryByRole('button', { name: 'Laptop' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'PC' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Smartphone' })).toBeNull();
  });

  it('says under each label what the device is for', () => {
    renderPalette(createLab());

    expect(descriptionOf('Switch')).toBe('Más enchufes de cable');
    expect(descriptionOf('Portátil')).toBe('Cable o WiFi');
    expect(descriptionOf('Ordenador')).toBe('Solo por cable');
    expect(descriptionOf('Móvil')).toBe('Solo por WiFi');
    expect(descriptionOf('Repetidor WiFi')).toBe('Amplía la WiFi del router hasta donde no llega.');
  });

  it('replaces the red router note with «Ya hay uno» on the disabled button', () => {
    renderPalette(withRouter());

    const router = screen.getByRole('button', { name: 'Router' }) as HTMLButtonElement;
    expect(router.disabled).toBe(true);
    expect(descriptionOf('Router')).toBe('Ya hay uno');
    // The note of the old palette is gone (S87, D45).
    expect(screen.queryByText('Ya hay un router en el laboratorio.')).toBeNull();
  });

  it('says the same in English, with the English names of the kinds', () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    renderPalette(withRouter());

    expect(screen.getByText('Add')).toBeTruthy();
    for (const label of ['Router', 'Switch', 'Laptop', 'PC', 'Smartphone', 'WiFi repeater']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    expect(descriptionOf('Switch')).toBe('More cable sockets');
    expect(descriptionOf('Laptop')).toBe('Cable or WiFi');
    expect(descriptionOf('PC')).toBe('Cable only');
    expect(descriptionOf('Smartphone')).toBe('WiFi only');
    expect(descriptionOf('WiFi repeater')).toBe(
      'Extends the router WiFi where it does not reach.',
    );
    expect(descriptionOf('Router')).toBe('There is one already');
  });
});
