// @vitest-environment jsdom
/**
 * What the student reads about walls (S120, D106).
 *
 * The band row of the panel says how many walls the signal goes through — «, a través de 2
 * paredes» / ", through 2 walls" — counted with the same geometry as the reach (`wallsBetween`,
 * D103), with the singular for one and nothing at all for none. The «?» of each band says in its
 * advantages and disadvantages which one goes through walls better and which one loses more on
 * each wall.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { addDevice, connectWifi, createLab, type Lab } from '../../domain/lab';
import type { Point, Result, Wall } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { ANALOGIES } from '../analogies';
import { saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/** A vertical wall the signal towards +x cuts through, at that x of the canvas. */
const uprightWall = (x: number): Wall => ({ x1: x, y1: 40, x2: x, y2: 160 });

/** The id of the first device of the lab whose kind is that one. */
function idOf(lab: Lab, kind: string): string {
  const device = lab.devices.find((candidate) => candidate.kind === kind);
  if (device === undefined) throw new Error(`the lab holds no ${kind}`);
  return device.id;
}

/** A router at that point, a joined laptop at the other, and the walls the test asks for. */
function withLaptop(walls: Wall[] | undefined, at: Point = { x: 280, y: 100 }): Lab {
  const names = deviceNames('es');
  const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 100 }, names));
  const withClient = unwrap(addDevice(withRouter, 'laptop', at, names));
  const joined = unwrap(connectWifi(withClient, idOf(withClient, 'laptop'), true));
  return walls === undefined ? joined : { ...joined, walls };
}

/** A router at that point, a repeater joined to it, and the walls the test asks for. */
function withRepeater(walls: Wall[], repeaterX: number): Lab {
  const names = deviceNames('es');
  const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 100 }, names));
  const withDevice = unwrap(addDevice(withRouter, 'repeater', { x: repeaterX, y: 100 }, names));
  return { ...withDevice, walls };
}

/** The panel of the selected device, named in the language of the test. */
function panel(lang: 'es' | 'en' = 'es'): HTMLElement {
  return screen.getByRole('complementary', { name: lang === 'en' ? EN['panel.label'] : ES['panel.label'] });
}

/** Clicks a caption of the canvas, which is how a student selects a device (S29). */
function selectDevice(name: string): void {
  const caption = Array.from(document.querySelectorAll('svg text')).find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (!caption) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the band row counts the walls of the signal (D106)', () => {
  it('says nothing about walls when the lab has no plan', () => {
    saveLab(withLaptop(undefined, { x: 500, y: 100 }));
    render(<App />);
    selectDevice('Portátil-1');

    expect(within(panel()).getByText('Conectado por 2,4 GHz al Router')).toBeTruthy();
    expect(within(panel()).queryByText(/pared/)).toBeNull();
  });

  it('says nothing about walls when none stands between the router and the client', () => {
    saveLab(withLaptop([uprightWall(900)], { x: 500, y: 100 }));
    render(<App />);
    selectDevice('Portátil-1');

    expect(within(panel()).getByText('Conectado por 2,4 GHz al Router')).toBeTruthy();
    expect(within(panel()).queryByText(/pared/)).toBeNull();
  });

  it('says «a través de 1 pared» with one wall in between', () => {
    saveLab(withLaptop([uprightWall(200)], { x: 300, y: 100 }));
    render(<App />);
    selectDevice('Portátil-1');

    expect(
      within(panel()).getByText('Conectado por 2,4 GHz al Router, a través de 1 pared'),
    ).toBeTruthy();
  });

  it('says «a través de 2 paredes» with two walls in between', () => {
    saveLab(withLaptop([uprightWall(150), uprightWall(200)], { x: 280, y: 100 }));
    render(<App />);
    selectDevice('Portátil-1');

    expect(
      within(panel()).getByText('Conectado por 2,4 GHz al Router, a través de 2 paredes'),
    ).toBeTruthy();
  });

  it('counts them in the join row of a repeater too', () => {
    saveLab(withRepeater([uprightWall(150)], 300));
    render(<App />);
    selectDevice('Repetidor-1');

    expect(within(panel()).getByText('Unido al Router por 2,4 GHz, a través de 1 pared')).toBeTruthy();
    cleanup();

    saveLab(withRepeater([uprightWall(120), uprightWall(150)], 300));
    render(<App />);
    selectDevice('Repetidor-1');

    expect(within(panel()).getByText('Unido al Router por 2,4 GHz, a través de 2 paredes')).toBeTruthy();
  });

  it('counts them in English, singular and plural', () => {
    window.localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const names = deviceNames('en');
    const withRouter = unwrap(addDevice(createLab(), 'router', { x: 100, y: 100 }, names));
    const withClient = unwrap(addDevice(withRouter, 'laptop', { x: 280, y: 100 }, names));
    const joined = unwrap(connectWifi(withClient, idOf(withClient, 'laptop'), true));
    saveLab({ ...joined, walls: [uprightWall(150), uprightWall(200)] });
    render(<App />);
    selectDevice('Laptop-1');

    expect(within(panel('en')).getByText('Connected on 2.4 GHz to Router, through 2 walls')).toBeTruthy();
    cleanup();

    saveLab({ ...joined, walls: [uprightWall(200)] });
    render(<App />);
    selectDevice('Laptop-1');

    expect(within(panel('en')).getByText('Connected on 2.4 GHz to Router, through 1 wall')).toBeTruthy();
  });
});

describe('the «?» of the bands explains what walls cost (D106)', () => {
  it('says that 2,4 GHz goes through walls better and 5 GHz loses more, in both languages', () => {
    const es24 = (ANALOGIES.es.band24.pros ?? []).join(' ');
    const es5 = (ANALOGIES.es.band5.cons ?? []).join(' ');
    const en24 = (ANALOGIES.en.band24.pros ?? []).join(' ');
    const en5 = (ANALOGIES.en.band5.cons ?? []).join(' ');

    expect(es24).toMatch(/pared/);
    expect(es24).toMatch(/20\s?%/);
    expect(es5).toMatch(/pared/);
    expect(es5).toMatch(/35\s?%/);
    expect(en24).toMatch(/walls?/);
    expect(en24).toMatch(/20\s?%/);
    expect(en5).toMatch(/walls?/);
    expect(en5).toMatch(/35\s?%/);
  });

  it('reads it in the panel when the «?» of the band is opened', () => {
    saveLab(withLaptop([uprightWall(200)], { x: 300, y: 100 }));
    render(<App />);
    selectDevice('Portátil-1');

    fireEvent.click(within(panel()).getByRole('button', { name: '¿Qué es la banda de 2,4 GHz?' }));

    const wallsLine = (ANALOGIES.es.band24.pros ?? []).find((line) => /pared/.test(line));
    expect(wallsLine).toBeDefined();
    expect(within(panel()).getByText(wallsLine!)).toBeTruthy();
  });
});
