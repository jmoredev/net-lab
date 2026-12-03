// @vitest-environment jsdom
/**
 * D60 (S87, S89): the state of a device on the canvas is written in words.
 *
 * Under every client and under the router there is a tag: «✓ Navega» in green or «✕ Sin Internet»
 * in red, symbol and word always together; the Internet node carries none. The accessible name of
 * the device carries the state too, so colour is never the only answer.
 *
 * jsdom paints nothing, so the colour is pinned through the class of the tag (`.device__tag--online`
 * and `.device__tag--offline`, whose fills are `--state-online` and `--state-offline`); what is
 * read here is the text the student sees and the name a screen reader announces.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { startWithWelcomeSeen } from './storageSetup';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): User {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

async function addDevice(user: User, label: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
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

/** The status tag under a device, with its symbol, or `null` when the canvas draws none (D60). */
function tagOf(container: HTMLElement, name: string): string | null {
  return deviceGroup(container, name).querySelector('.device__tag')?.textContent ?? null;
}

/** The class of the tag, which is where the green and the red live. */
function tagClass(container: HTMLElement, name: string): string {
  return deviceGroup(container, name).querySelector('.device__tag')?.getAttribute('class') ?? '';
}

/** Selects a device on the canvas, which opens its panel (S29); no pointer, no drag. */
function selectDevice(name: string): void {
  const captions = Array.from(document.querySelectorAll('svg .device__caption'));
  const caption = captions.find(
    (node) => node.textContent === name || node.textContent?.startsWith(`${name} · `) === true,
  );
  if (caption === undefined) throw new Error(`the canvas shows no caption ${name}`);
  fireEvent.click(caption);
}

/** Cables the router to the Internet node through the panel of D52, in the language on screen. */
async function cableRouterToInternet(user: User, socket: string = ES['panel.freeSocketOne']): Promise<void> {
  selectDevice('Router');
  await user.click(screen.getByRole('button', { name: `Internet · ${socket}` }));
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the status of a device on the canvas (D60)', () => {
  it('writes «✓ Navega» or «✕ Sin Internet», symbol and word together', async () => {
    const user = renderApp();
    const container = document.body;
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);

    // Nothing reaches the Internet yet: the router has no WAN cable and the laptop no cable.
    expect(tagOf(container, 'Router')).toBe('✕ Sin Internet');
    expect(tagOf(container, 'Portátil-1')).toBe('✕ Sin Internet');
    expect(tagClass(container, 'Router')).toContain('device__tag--offline');
    expect(tagClass(container, 'Router')).not.toContain('device__tag--online');
  });

  it('updates the tag of the router the moment it gains Internet', async () => {
    const user = renderApp();
    const container = document.body;
    await addDevice(user, ES['kind.router']);
    expect(tagOf(container, 'Router')).toBe('✕ Sin Internet');

    await cableRouterToInternet(user);

    expect(tagOf(container, 'Router')).toBe('✓ Navega');
    expect(tagClass(container, 'Router')).toContain('device__tag--online');
  });

  it('updates the tag of a client when its cable makes it browse', async () => {
    const user = renderApp();
    const container = document.body;
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);
    await cableRouterToInternet(user);
    expect(tagOf(container, 'Portátil-1')).toBe('✕ Sin Internet');

    selectDevice('Portátil-1');
    await user.click(screen.getByRole('button', { name: 'Router · 4 enchufes libres' }));

    expect(tagOf(container, 'Portátil-1')).toBe('✓ Navega');
  });

  it('gives the Internet node no tag at all', async () => {
    const user = renderApp();
    const container = document.body;
    await addDevice(user, ES['kind.router']);

    const internet = deviceGroup(container, 'Internet');
    expect(internet.querySelector('.device__tag')).toBeNull();
    // Its accessible name is its name, with no state to add.
    expect(internet.getAttribute('aria-label')).toBe('Internet');
  });

  it('carries the state in the accessible name of the device', async () => {
    const user = renderApp();
    await addDevice(user, ES['kind.router']);
    await addDevice(user, ES['kind.laptop']);

    expect(screen.getByRole('group', { name: 'Router, sin Internet' })).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Portátil-1, sin Internet' })).not.toBeNull();

    await cableRouterToInternet(user);

    expect(screen.getByRole('group', { name: 'Router, navega' })).not.toBeNull();
  });

  it('says the same in English', async () => {
    const user = renderApp();
    const container = document.body;
    await user.click(screen.getByRole('button', { name: ES['lang.en'] }));
    await addDevice(user, 'Router');

    expect(tagOf(container, 'Router')).toBe('✕ No Internet');
    expect(screen.getByRole('group', { name: 'Router, no Internet' })).not.toBeNull();

    await cableRouterToInternet(user, EN['panel.freeSocketOne']);

    expect(tagOf(container, 'Router')).toBe('✓ Online');
    expect(screen.getByRole('group', { name: 'Router, online' })).not.toBeNull();
  });
});
