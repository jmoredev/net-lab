// @vitest-environment jsdom
/**
 * D143: «Diseñar proyecto» in «Más opciones» lists the five houses and loads the chosen one as a
 * free lab — walls, rooms, sockets and plan, with the Internet node and the router only. Choosing
 * asks the same question as «Cargar ejemplo», and the router can be moved and deleted.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { levelsIn } from '../../domain/levels';
import { addDevice, createLab, type Lab, type Result } from '../../domain/lab';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { installCanvasLayout, restoreCanvasLayout } from './canvasFrame';
import { createFakes, installPointerFakes } from './domFakes';
import { chooseMoreOption } from './headerActions';
import { STORAGE_KEY, saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

interface Point {
  x: number;
  y: number;
}

const fakes = createFakes();

beforeAll(() => {
  installPointerFakes(fakes);
  installCanvasLayout();
});

afterAll(() => {
  fakes.restore();
  restoreCanvasLayout();
});

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function ownLab(): Lab {
  return unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
}

function houseTitles(label: Record<string, string> = ES): string[] {
  return levelsIn()
    .filter((level) => level.category === 'project')
    .sort((a, b) => a.order - b.order)
    .map((level) => label[`levels.${level.id}.title`]);
}

function dialog(title: string = ES['project.dialogTitle']): HTMLElement {
  return screen.getByRole('dialog', { name: title });
}

function houseCards(title: string = ES['project.dialogTitle']): HTMLElement[] {
  return within(dialog(title))
    .getAllByRole('button')
    .filter((button) => button.classList.contains('level-card'));
}

function deviceGroup(container: HTMLElement, name: string): Element {
  const found = Array.from(container.querySelectorAll('[data-device-id]')).find((group) => {
    const caption = group.querySelector('.device__caption')?.textContent ?? '';
    return caption === name || caption.startsWith(`${name} · `);
  });
  if (found === undefined) throw new Error(`the canvas draws no device group for ${name}`);
  return found;
}

function canvasOrigin(group: Element): Point {
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(group.getAttribute('transform') ?? '');
  if (match === null) throw new Error('the device group carries no translation');
  return { x: Number(match[1]), y: Number(match[2]) };
}

function pointer(step: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, at: Point): void {
  fireEvent[step](target, {
    clientX: at.x,
    clientY: at.y,
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    buttons: step === 'pointerUp' ? 0 : 1,
    isPrimary: true,
  });
}

function dragDevice(group: Element, by: Point): void {
  const origin = canvasOrigin(group);
  const from = { x: origin.x + 44, y: origin.y + 44 };
  const to = { x: from.x + by.x, y: from.y + by.y };
  pointer('pointerDown', group, from);
  pointer('pointerMove', group, to);
  pointer('pointerUp', group, to);
}

describe('«Diseñar proyecto» (D143)', () => {
  it('lists the five houses, asks like «Cargar ejemplo» and loads the empty house', async () => {
    const user = userEvent.setup();
    saveLab(ownLab());
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<App />);

    await chooseMoreOption(user, ES['header.designProject']);

    expect(houseCards().map((button) => button.querySelector('.level-card__title')?.textContent)).toEqual(
      houseTitles(),
    );

    // A decline keeps the lab on screen and the dialog open.
    await user.click(houseCards()[0]);
    expect(confirm).toHaveBeenCalledWith(ES['confirm.loadExample']);
    expect(dialog()).not.toBeNull();
    expect(container.querySelector('.floor-plan')).toBeNull();

    // Accepting loads the free lab of that house.
    confirm.mockReturnValue(true);
    await user.click(houseCards()[0]);

    expect(screen.queryByRole('dialog', { name: ES['project.dialogTitle'] })).toBeNull();
    expect(container.querySelector('.floor-plan')).not.toBeNull();
    expect(screen.getByText(ES['room.cocina'])).not.toBeNull();
    expect(screen.getByText(ES['room.salon'])).not.toBeNull();
    expect(screen.queryByRole('region', { name: ES['levels.panelTitle'] })).toBeNull();
    expect(screen.queryAllByRole('img', { name: ES['canvas.fixed'] })).toHaveLength(0);

    await waitFor(() => {
      const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as {
        lab: Lab;
      } | null;
      expect(stored?.lab.plan).toBe('el-piso-de-estudiantes');
      expect(stored?.lab.devices.map((device) => device.kind).sort()).toEqual(['internet', 'router']);
    });
  });

  it('lets the router of the free lab be moved and deleted', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await chooseMoreOption(user, ES['header.designProject']);
    await user.click(houseCards()[0]);

    await waitFor(() => expect(container.querySelector('.floor-plan')).not.toBeNull());
    const router = deviceGroup(container, 'Router');
    const start = canvasOrigin(router);

    dragDevice(router, { x: 120, y: 80 });
    expect(canvasOrigin(deviceGroup(container, 'Router'))).toEqual({
      x: start.x + 120,
      y: start.y + 80,
    });

    fireEvent.click(deviceGroup(container, 'Router'));
    await user.click(screen.getByRole('button', { name: ES['action.deleteDevice'] }));

    expect(Array.from(container.querySelectorAll('[data-device-id]')).some((group) =>
      (group.querySelector('.device__caption')?.textContent ?? '').startsWith('Router'),
    )).toBe(false);
  });

  it('reads the option and the dialog in English too', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    render(<App />);

    await chooseMoreOption(user, EN['header.designProject'], EN['header.moreOptions']);

    expect(dialog(EN['project.dialogTitle'])).not.toBeNull();
    expect(
      houseCards(EN['project.dialogTitle']).map(
        (button) => button.querySelector('.level-card__title')?.textContent,
      ),
    ).toEqual(houseTitles(EN));
  });
});
