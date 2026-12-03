// @vitest-environment jsdom
/**
 * D44 on the real app: the language on screen decides the name a device is born with — from
 * the palette, from the example and from a level — and an existing device is never renamed,
 * not even when the language changes under it.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { chooseMoreOption } from './headerActions';
import { startWithWelcomeSeen } from './storageSetup';
import { ES } from '../../i18n/es';
import { PALETTE_MIME } from '../palette';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): { user: User } {
  const user = userEvent.setup();
  render(<App />);
  return { user };
}

/**
 * Every caption of the canvas that carries that name, which is how a student sees a device:
 * the canvas writes `name · IP` once the device has an address (S17).
 */
function canvasCaptions(name: string): Element[] {
  return Array.from(document.querySelectorAll('svg text')).filter(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

async function switchLanguage(user: User, label: 'ES' | 'ENG'): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the default names of the palette (D44)', () => {
  it('names a Spanish device in Spanish', async () => {
    const { user } = renderApp();

    await addDevice(user, 'Portátil');

    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Portátil-1');
  });

  it('never renames a device that already exists when the language changes', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');
    await addDevice(user, 'Ordenador');

    await switchLanguage(user, 'ENG');

    // The two devices keep the names they were born with, in a panel that is now English.
    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect(canvasCaptions('Ordenador-1')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Laptop' })).toBeTruthy();
  });

  it('keeps the numbering growing when both languages have named devices', async () => {
    const { user } = renderApp();
    await addDevice(user, 'Portátil');
    await addDevice(user, 'Portátil');

    await switchLanguage(user, 'ENG');
    await addDevice(user, 'Laptop');

    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect(canvasCaptions('Portátil-2')).toHaveLength(1);
    // No duplicate and no restart of the counting (D44).
    expect(canvasCaptions('Laptop-1')).toHaveLength(0);
    expect(canvasCaptions('Laptop-3')).toHaveLength(1);
  });
});

describe('the default names of the example and the levels (D44)', () => {
  it('loads the example with Spanish names', async () => {
    const { user } = renderApp();

    await chooseMoreOption(user, 'Cargar ejemplo');

    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect(canvasCaptions('Portátil-2')).toHaveLength(1);
    expect(canvasCaptions('Móvil-1')).toHaveLength(1);
    expect(canvasCaptions('Laptop-1')).toHaveLength(0);
  });

  it('builds the lab of a level with Spanish names', async () => {
    const { user } = renderApp();

    await user.click(screen.getByRole('button', { name: ES['levels.action'] }));
    await user.click(
      screen.getByRole('button', { name: new RegExp(ES['levels.enchufa-portatil.title']) }),
    );

    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect(canvasCaptions('Laptop-1')).toHaveLength(0);
  });

  it('builds the lab of a level with English names when the app is in English', async () => {
    const { user } = renderApp();
    await switchLanguage(user, 'ENG');

    await user.click(screen.getByRole('button', { name: 'Challenges' }));
    await user.click(screen.getByRole('button', { name: /Plug in the laptop/ }));

    expect(canvasCaptions('Laptop-1')).toHaveLength(1);
    expect(canvasCaptions('Portátil-1')).toHaveLength(0);
  });
});

describe('D44 when the device is dragged from the palette (review R3-001)', () => {
  /** A drop of one palette kind on the canvas, as the palette's drag start writes it. */
  function dropOnCanvas(kind: string): void {
    const canvas = document.querySelector('svg.canvas');
    if (canvas === null) throw new Error('expected the canvas');
    // jsdom has no SVG geometry: without a screen matrix the drop lands at the origin.
    if (!('getScreenCTM' in canvas)) {
      Object.defineProperty(canvas, 'getScreenCTM', { value: () => null });
    }
    const data: Record<string, string> = { [PALETTE_MIME]: kind, 'text/plain': kind };
    fireEvent.drop(canvas, {
      clientX: 300,
      clientY: 300,
      dataTransfer: { getData: (type: string) => data[type] ?? '' },
    });
  }

  it('names a dropped laptop in Spanish while the app is in Spanish', () => {
    renderApp();
    dropOnCanvas('laptop');
    expect(canvasCaptions('Portátil-1')).toHaveLength(1);
    expect(canvasCaptions('Laptop-1')).toHaveLength(0);
  });

  it('names a dropped laptop in English while the app is in English', async () => {
    const { user } = renderApp();
    await switchLanguage(user, 'ENG');
    dropOnCanvas('laptop');
    expect(canvasCaptions('Laptop-1')).toHaveLength(1);
    expect(canvasCaptions('Portátil-1')).toHaveLength(0);
  });
});
