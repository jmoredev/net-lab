// @vitest-environment jsdom
/**
 * S135 and D127 on the screen: the notice of a house saved before the sockets.
 *
 * The student opens the app, and the lab of a project house that the version before the sockets
 * stored in their browser comes back with the rooms, the wall sockets and the cables of its house,
 * and without the cables the rule of D120 refuses. When one of them went, the banner of the canvas
 * says how many, in the language on screen and with the singular of «1 cable»; the next load finds
 * the upgraded lab and says nothing.
 *
 * Everything here is checked as the student sees it: the banner, the plates and the cables of the
 * canvas, and the payload the browser ends up holding.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { encodeCase } from '../../domain/case';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab } from '../../domain/lab';
import { levelsIn, type Level, type LevelId } from '../../domain/levels';
import type { Device, DeviceKind, PortRef } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { saveLang } from '../../i18n/storage';
import { STORAGE_KEY, serialize } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

const LEVELS = levelsIn();

function levelOf(id: LevelId): Level {
  const level = LEVELS.find((candidate) => candidate.id === id);
  if (level === undefined) throw new Error(`${id} is not a level`);
  return level;
}

/** The start lab of a house as the version before the sockets left it in the browser: no plan. */
function beforeSockets(id: LevelId): Lab {
  const { rooms: _rooms, sockets: _sockets, plan: _plan, ...rest } = levelOf(id).startLab;
  return rest;
}

function deviceOf(lab: Lab, kind: DeviceKind, index = 0): Device {
  const found = lab.devices.filter((device) => device.kind === kind)[index];
  if (found === undefined) throw new Error(`the lab has no ${kind} in position ${index}`);
  return found;
}

function cable(lab: Lab, a: PortRef, b: PortRef): Lab {
  const result = connectCable(lab, a, b);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function added(lab: Lab, kind: DeviceKind, position: { x: number; y: number }): Lab {
  const result = addDevice(lab, kind, position, deviceNames('es'));
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** House 19 of the report (L7): PC-1 to the router, the laptop of the back row and the fibre. */
function house19BeforeSockets(): Lab {
  const lab = beforeSockets('la-casa-familiar');
  const router = deviceOf(lab, 'router');
  const pc = deviceOf(lab, 'desktop');
  const laptop = deviceOf(lab, 'laptop');
  const withPc = cable(lab, { deviceId: pc.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' });
  const withLaptop = cable(withPc, { deviceId: laptop.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan2' });
  return cable(withLaptop, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
}

/** The lab of the free editor: a router, a desktop and their cable, and no plan of any kind. */
function freeLab(): Lab {
  const withRouter = added(createLab(), 'router', { x: 100, y: 100 });
  const lab = added(withRouter, 'desktop', { x: 400, y: 100 });
  return cable(
    lab,
    { deviceId: deviceOf(lab, 'desktop').id, portId: 'eth' },
    { deviceId: deviceOf(lab, 'router').id, portId: 'lan1' },
  );
}

/** Stores a lab the way the version before the sockets would have left it in the browser. */
function store(lab: Lab): string {
  const raw = serialize(lab);
  window.localStorage.setItem(STORAGE_KEY, raw);
  return raw;
}

function stored(): string | null {
  return window.localStorage.getItem(STORAGE_KEY);
}

function bannerText(container: HTMLElement): string | null | undefined {
  return container.querySelector('.banner__text')?.textContent;
}

function renderApp(): HTMLElement {
  return render(<App />).container;
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('the sentence of the notice, pinned (D127)', () => {
  it('writes the Spanish singular and plural exactly as the specification fixes them', () => {
    expect(ES['banner.cablesRemovedOne']).toBe(
      'Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.',
    );
    expect(ES['banner.cablesRemovedMany']).toBe(
      'Se han quitado {count} cables que no pueden pasar entre habitaciones sin toma.',
    );
  });

  it('writes the English singular and plural the same way', () => {
    expect(EN['banner.cablesRemovedOne']).toBe(
      '1 cable was removed because it cannot pass between rooms without a wall socket.',
    );
    expect(EN['banner.cablesRemovedMany']).toBe(
      '{count} cables were removed because they cannot pass between rooms without a wall socket.',
    );
  });
});

describe('a house saved before the sockets opens with its plan (S135, D127)', () => {
  it('shows the house 19 plan, loses only the refused cable and says it in the singular', () => {
    const lab = house19BeforeSockets();
    const house = levelOf('la-casa-familiar').startLab;
    const laptop = deviceOf(lab, 'laptop');
    const refused = lab.links.find(
      (link) => link.a.deviceId === laptop.id || link.b.deviceId === laptop.id,
    );
    const kept = lab.links.filter((link) => link.id !== refused?.id);
    store(lab);

    const container = renderApp();

    // The banner of the canvas, with the exact sentence of D127 and no name in it.
    expect(bannerText(container)).toBe('Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.');

    // The plan of its house reaches the screen: the plates of the living room and the study, and
    // the two cables that stay, the fibre included.
    expect(container.querySelectorAll('.socket')).toHaveLength(house.sockets?.length ?? 0);
    expect(container.querySelectorAll('.cable__hit')).toHaveLength(2);

    // The browser keeps the upgraded lab: the plan of the house and only the allowed cables.
    const payload = JSON.parse(stored() ?? '{}') as { version: number; lab: Lab };
    expect(payload.version).toBe(1);
    expect(payload.lab.rooms).toEqual(house.rooms);
    expect(payload.lab.sockets).toEqual(house.sockets);
    expect(payload.lab.links).toEqual(kept);
    // Whatever the notice removed never touched the rest of the lab.
    expect(payload.lab.devices).toEqual(lab.devices);
    expect(payload.lab.router?.wanIp).toBe('203.0.113.2');
  });

  it('says nothing the second time, because the upgraded lab is what the browser holds', () => {
    store(house19BeforeSockets());

    const first = renderApp();
    expect(bannerText(first)).toBe('Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.');
    const afterUpgrade = stored();
    cleanup();

    const second = renderApp();

    expect(bannerText(second)).toBeUndefined();
    expect(second.querySelector('.banner')).toBeNull();
    // One upgrade, one payload: the second load writes the very same text.
    expect(stored()).toBe(afterUpgrade);
  });

  // R3-001 of review-a107043b2a120c45: a link that carries a case decides first, so the stored
  // house is not upgraded, rewritten or announced behind a case the student may still accept.
  it('leaves the stored house alone while a link brings a case, and upgrades it on the next open', () => {
    const raw = store(house19BeforeSockets());
    const encoded = encodeCase({ meta: null, lab: freeLab() });
    if (!encoded.ok) throw new Error('expected the case to encode');
    window.location.hash = `#c=${encoded.payload}`;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    const declined = renderApp();

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(bannerText(declined)).toBeUndefined();
    expect(stored()).toBe(raw);
    confirm.mockRestore();
    cleanup();

    const reopened = renderApp();

    expect(bannerText(reopened)).toBe('Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.');
    expect(stored()).not.toBe(raw);
  });

  it('says the plural with the count of the cables it removed', () => {
    // House 18: both laptops live in bedrooms with no socket (S131), so both cables are refused.
    const lab = beforeSockets('el-piso-de-estudiantes');
    const router = deviceOf(lab, 'router');
    const [front, back] = lab.devices.filter((device) => device.kind === 'laptop');
    const withFront = cable(lab, { deviceId: front.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' });
    const withBack = cable(withFront, { deviceId: back.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan2' });
    const withFibre = cable(withBack, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
    store(withFibre);

    const container = renderApp();

    expect(bannerText(container)).toBe('Se han quitado 2 cables que no pueden pasar entre habitaciones sin toma.');
    const payload = JSON.parse(stored() ?? '{}') as { lab: Lab };
    // Only the fibre stays: the router of house 18 stands in the hall, which has a socket.
    expect(payload.lab.links.map((link) => link.a.portId)).toEqual(['wan']);
  });

  it('says it in English too, singular and plural', () => {
    saveLang('en');

    store(house19BeforeSockets());
    const singular = renderApp();
    expect(bannerText(singular)).toBe(
      '1 cable was removed because it cannot pass between rooms without a wall socket.',
    );
    cleanup();

    // The house 18 lab, with its two refused cables.
    const lab = beforeSockets('el-piso-de-estudiantes');
    const router = deviceOf(lab, 'router');
    const [front, back] = lab.devices.filter((device) => device.kind === 'laptop');
    const wired = cable(
      cable(lab, { deviceId: front.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' }),
      { deviceId: back.id, portId: 'eth' },
      { deviceId: router.id, portId: 'lan2' },
    );
    store(wired);

    const plural = renderApp();
    expect(bannerText(plural)).toBe(
      '2 cables were removed because they cannot pass between rooms without a wall socket.',
    );
  });
});

describe('a lab that is not a house saved before the sockets (D127)', () => {
  const unchanged: { name: string; lab: () => Lab }[] = [
    { name: 'the free editor', lab: freeLab },
    {
      name: 'a classic challenge',
      lab: () => levelOf('lio-de-cables').startLab,
    },
    { name: 'a house that already has its plan', lab: () => levelOf('la-casa-familiar').startLab },
    {
      name: 'a house whose walls are not the ones of any house',
      lab: () => ({
        ...beforeSockets('la-casa-familiar'),
        walls: (levelOf('la-casa-familiar').startLab.walls ?? []).slice(1),
      }),
    },
  ];

  for (const { name, lab } of unchanged) {
    it(`leaves ${name} exactly as it was, with no banner and no write`, () => {
      const raw = store(lab());
      const container = renderApp();

      expect(container.querySelector('.banner')).toBeNull();
      // Byte for byte the same text: the startup load wrote nothing.
      expect(stored()).toBe(raw);
    });
  }
});
