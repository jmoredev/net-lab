/**
 * D86: the three devices of S107 — the smart TV, the console and the printer.
 *
 * They are clients like the laptop: one cable socket, a radio and an address of their own, so
 * the domain needs nothing beyond their entry in the capabilities table. Everything here goes
 * through the public operations and never through the shape of `Device`: what is fixed is what
 * a student can do with them, what the diagnosis says afterwards and what a case carries.
 */
import { describe, expect, it } from 'vitest';
import { deviceNames } from '../../i18n';
import { decodeCase, encodeCase } from '../case';
import { computeStatus } from '../diagnostics';
import { INTERNET_ID, addDevice, createLab, type Lab, type Result } from '../lab';
import { findHops } from '../path';
import { CAPABILITIES, DEFAULT_DEVICE_NAMES, DEFAULT_LABELS } from '../types';
import { scene } from './helpers';

/** The three kinds of D86, in the order the spec names them. */
const NEW_KINDS = ['tv', 'console', 'printer'] as const;

const SPANISH = deviceNames('es');
const ENGLISH = deviceNames('en');

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

/** The kinds and names of every device, in the order the lab holds them. */
function inventory(lab: Lab): { kind: string; name: string }[] {
  return lab.devices.map((device) => ({ kind: device.kind, name: device.name }));
}

describe('D86: the capabilities of the three new kinds', () => {
  it('gives each of them one cable socket, WiFi and an address of their own', () => {
    for (const kind of NEW_KINDS) {
      expect(CAPABILITIES[kind].ports).toEqual(['eth']);
      expect(CAPABILITIES[kind].wifi).toBe(true);
      expect(CAPABILITIES[kind].addressable).toBe(true);
    }
  });

  it('adds them as any other client: no router, no switch and no limit of one each', () => {
    let lab = createLab();
    for (const kind of NEW_KINDS) lab = unwrap(addDevice(lab, kind, { x: 0, y: 0 }));

    expect(lab.router).toBeNull();
    expect(lab.devices.map((device) => device.kind)).toEqual(['internet', ...NEW_KINDS]);

    // A house can hold two consoles: nothing about the new kinds is taken by the first one.
    lab = unwrap(addDevice(lab, 'console', { x: 10, y: 10 }));
    expect(lab.devices.filter((device) => device.kind === 'console')).toHaveLength(2);
  });
});

describe('D86: the default names of the three new kinds', () => {
  it('names them in Spanish', () => {
    let lab = createLab();
    for (const kind of NEW_KINDS) lab = unwrap(addDevice(lab, kind, { x: 0, y: 0 }, SPANISH));

    expect(lab.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Smart TV-1',
      'Consola-1',
      'Impresora-1',
    ]);
  });

  it('names them in English', () => {
    let lab = createLab();
    for (const kind of NEW_KINDS) lab = unwrap(addDevice(lab, kind, { x: 0, y: 0 }, ENGLISH));

    expect(lab.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Smart TV-1',
      'Console-1',
      'Printer-1',
    ]);
  });

  it('takes the lowest free number across both languages, like every other kind', () => {
    let lab = unwrap(addDevice(createLab(), 'console', { x: 0, y: 0 }, SPANISH));
    lab = unwrap(addDevice(lab, 'console', { x: 10, y: 0 }, ENGLISH));
    lab = unwrap(addDevice(lab, 'console', { x: 20, y: 0 }, SPANISH));

    expect(lab.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Consola-1',
      'Console-2',
      'Consola-3',
    ]);
  });

  it('declares every word its default name may start with, and the name with no language', () => {
    expect(DEFAULT_LABELS.tv).toEqual(['Smart TV']);
    expect(DEFAULT_LABELS.console).toEqual(expect.arrayContaining(['Console', 'Consola']));
    expect(DEFAULT_LABELS.printer).toEqual(expect.arrayContaining(['Printer', 'Impresora']));

    // Without a language the domain names them as the English set always did.
    expect(DEFAULT_DEVICE_NAMES.tv).toBe('Smart TV');
    expect(DEFAULT_DEVICE_NAMES.console).toBe('Console');
    expect(DEFAULT_DEVICE_NAMES.printer).toBe('Printer');
  });
});

describe('D86: the three new kinds connect like any other client', () => {
  it('takes a DHCP address from the router through a switch and reaches the Internet', () => {
    for (const kind of NEW_KINDS) {
      const wiring = scene();
      const router = wiring.router();
      const networkSwitch = wiring.add('switch');
      const client = wiring.add(kind);
      wiring.plugWan();
      wiring.cable(router, 'lan1', networkSwitch, 'p1');
      wiring.cable(networkSwitch, 'p2', client, 'eth');

      const status = wiring.status(client);
      expect(status.hasInternet).toBe(true);
      expect(status.inNetwork).toBe(true);
      expect(status.ip).toBe('192.168.1.2');
      expect(status.gateway).toBe('192.168.1.1');
      expect(status.reason).toBeNull();
      expect(findHops(wiring.lab, client, INTERNET_ID)).not.toBeNull();
    }
  });

  it('joins the WiFi and browses', () => {
    for (const kind of NEW_KINDS) {
      const wireless = scene();
      wireless.router();
      const client = wireless.add(kind);
      wireless.plugWan();
      wireless.wifi(client);

      const status = wireless.status(client);
      expect(status.hasInternet).toBe(true);
      expect(status.ip).not.toBeNull();
      expect(status.gateway).toBe('192.168.1.1');
      expect(findHops(wireless.lab, client, INTERNET_ID)).not.toBeNull();
    }
  });

  it('says why it does not browse when its cable is not plugged in yet', () => {
    for (const kind of NEW_KINDS) {
      const unplugged = scene();
      unplugged.router();
      const client = unplugged.add(kind);
      unplugged.plugWan();

      const status = unplugged.status(client);
      expect(status.hasInternet).toBe(false);
      expect(status.reason?.code).toBe('not-connected');
    }
  });
});

describe('D86: a case carries the three new kinds', () => {
  it('exports and imports them as one more value of the kind', () => {
    const before = scene();
    before.router();
    before.plugWan();
    const ids = NEW_KINDS.map((kind) => before.add(kind));
    for (const id of ids) before.wifi(id);

    const statuses = new Map(
      before.lab.devices.map((device) => [device.name, computeStatus(before.lab)[device.id]]),
    );

    const encoded = encodeCase({ meta: null, lab: before.lab });
    if (!encoded.ok) throw new Error(`expected ok, got: ${encoded.failure.code}`);

    const decoded = decodeCase(encoded.payload);
    if (!decoded.ok) throw new Error(`expected ok, got: ${decoded.failure.code}`);

    expect(inventory(decoded.data.lab)).toEqual(inventory(before.lab));

    // The imported lab diagnoses exactly the same: the three kinds are clients there too.
    const after = computeStatus(decoded.data.lab);
    for (const device of decoded.data.lab.devices) {
      expect(after[device.id], `${device.name} came back broken`).toEqual(statuses.get(device.name));
    }
  });
});
