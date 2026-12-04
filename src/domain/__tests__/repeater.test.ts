/**
 * The WiFi repeater of D67 (S94, S97): one new device kind, a join that needs no action and no
 * stored field, the clients it serves on the band of D65 and the route their packets take
 * through it (D68).
 *
 * Everything here reads the domain through its public API. The join is derived from the
 * positions, so no assertion needs a new field of `Device` or `Lab`, and dragging a repeater
 * out of the circles takes the join away with no action in between.
 */
import { describe, expect, it } from 'vitest';
import { deviceNames } from '../../i18n';
import {
  WIFI_RANGE,
  isCovered,
  joinedRepeaters,
  repeaterUplink,
  wifiEmitters,
  wifiLinkFor,
} from '../coverage';
import { computeLeases, computeStatus } from '../diagnostics';
import {
  addDevice,
  connectWifi,
  createLab,
  getDevice,
  setWifiEnabled,
  type Lab,
} from '../lab';
import { findHops } from '../path';
import {
  CAPABILITIES,
  DEFAULT_DEVICE_NAMES,
  DEFAULT_LABELS,
  type Device,
  type Result,
} from '../types';
import { scene } from './helpers';

const ESPANOL = deviceNames('es');
const INGLES = deviceNames('en');

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

/** The device its id names, from whatever lab a domain function answered. */
function deviceOf(result: Result<Lab>, deviceId: string): Device {
  const device = getDevice(unwrap(result), deviceId);
  if (device === undefined) throw new Error(`expected a device ${deviceId}`);
  return device;
}

/** The repeater of a lab, which every scenario builds exactly once. */
function repeaterOf(lab: Lab): Device {
  const device = lab.devices.find((candidate) => candidate.kind === 'repeater');
  if (device === undefined) throw new Error('expected a repeater in the lab');
  return device;
}

/** A router at the origin and one repeater at `distance` on the x axis. */
function pair(distance: number) {
  const s = scene();
  const router = s.router();
  s.place(router, 0, 0);
  const repeater = s.add('repeater');
  s.place(repeater, distance, 0);
  return { s, router, repeater };
}

describe('repeater: the new kind (S94, D67)', () => {
  it('has no ports, one radio, no address of its own and its own label', () => {
    expect(CAPABILITIES.repeater).toEqual({
      ports: [],
      wifi: true,
      addressable: false,
      label: 'WiFi repeater',
    });
  });

  it('is born as Repetidor-1 in Spanish and Repeater-1 in English', () => {
    let spanish = unwrap(addDevice(createLab(), 'repeater', { x: 0, y: 0 }, ESPANOL));
    spanish = unwrap(addDevice(spanish, 'repeater', { x: 10, y: 0 }, ESPANOL));

    expect(spanish.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Repetidor-1',
      'Repetidor-2',
    ]);

    const english = unwrap(addDevice(createLab(), 'repeater', { x: 0, y: 0 }, INGLES));
    expect(english.devices[1].name).toBe('Repeater-1');
  });

  it('takes the lowest free number across both languages, like every other kind', () => {
    let lab = unwrap(addDevice(createLab(), 'repeater', { x: 0, y: 0 }, ESPANOL));
    lab = unwrap(addDevice(lab, 'repeater', { x: 10, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'repeater', { x: 20, y: 0 }, INGLES));

    expect(lab.devices.map((device) => device.name)).toEqual([
      'Internet',
      'Repetidor-1',
      'Repeater-2',
      'Repeater-3',
    ]);
  });

  it('declares the two words its default name may start with', () => {
    expect(DEFAULT_LABELS.repeater).toEqual(['Repetidor', 'Repeater']);
    expect(DEFAULT_DEVICE_NAMES.repeater).toBe('Repeater');
  });

  it('is born with its radio on, nothing associated and no address', () => {
    const { s, repeater } = pair(300);

    expect(getDevice(s.lab, repeater)).toMatchObject({
      ethernetEnabled: false,
      wifiEnabled: true,
      wifiAssociated: false,
      addressing: 'manual',
      manualIp: null,
      manualGateway: null,
    });
  });
});

describe('repeater: it joins the router on its own (D67, S97)', () => {
  it('joins on 5 GHz up to the small circle', () => {
    const { s, router, repeater } = pair(WIFI_RANGE['5']);

    expect(repeaterUplink(s.lab, repeaterOf(s.lab))).toEqual({ emitterId: router, band: '5' });
    expect(joinedRepeaters(s.lab).map((join) => [join.device.id, join.uplink.band])).toEqual([
      [repeater, '5'],
    ]);
    expect(wifiEmitters(s.lab)).toEqual([
      { deviceId: router, kind: 'router', position: { x: 0, y: 0 } },
      { deviceId: repeater, kind: 'repeater', position: { x: WIFI_RANGE['5'], y: 0 } },
    ]);
  });

  it('joins on 2,4 GHz up to the big circle, and not one unit past it', () => {
    const inside = pair(WIFI_RANGE['2.4']);
    expect(repeaterUplink(inside.s.lab, repeaterOf(inside.s.lab))).toEqual({
      emitterId: inside.router,
      band: '2.4',
    });

    const outside = pair(WIFI_RANGE['2.4'] + 1);
    expect(repeaterUplink(outside.s.lab, repeaterOf(outside.s.lab))).toBeNull();
    expect(joinedRepeaters(outside.s.lab)).toEqual([]);
    // An unjoined repeater emits nothing: the list holds the router alone.
    expect(wifiEmitters(outside.s.lab)).toEqual([
      { deviceId: outside.router, kind: 'router', position: { x: 0, y: 0 } },
    ]);
  });

  it('stops being joined while the WiFi of the router is off', () => {
    const { s } = pair(300);
    s.routerWifi(false);

    expect(repeaterUplink(s.lab, repeaterOf(s.lab))).toBeNull();
    expect(wifiEmitters(s.lab)).toEqual([]);
    expect(isCovered(s.lab, { x: 300, y: 0 })).toBe(false);
  });

  it('never chains: a repeater inside another one, outside the router, stays unjoined', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const near = s.add('repeater');
    s.place(near, 300, 0);
    // 700 from the router, which is past its 450, and 400 from `near`: inside the big circle of
    // a repeater that does emit, and still not joined.
    const far = s.add('repeater');
    s.place(far, 700, 0);

    expect(repeaterUplink(s.lab, getDevice(s.lab, near)!)).toEqual({ emitterId: router, band: '2.4' });
    expect(repeaterUplink(s.lab, getDevice(s.lab, far)!)).toBeNull();
    expect(wifiEmitters(s.lab).map((emitter) => emitter.deviceId)).toEqual([router, near]);
    // The circles of `near`, the last node that really joined, reach up to 750 and no further.
    expect(isCovered(s.lab, { x: 750, y: 0 })).toBe(true);
    expect(isCovered(s.lab, { x: 751, y: 0 })).toBe(false);
  });

  it('stores nothing: the join lives in the geometry', () => {
    const { s } = pair(300);
    const repeater = repeaterOf(s.lab);

    expect(repeater.wifiAssociated).toBe(false);
    expect(repeater.addressing).toBe('manual');
    expect(repeater.manualIp).toBeNull();
  });

  it('keeps its radio and its association out of reach of the two WiFi actions', () => {
    const { s, repeater } = pair(300);

    // Documented no-ops: a repeater has no WiFi switch and no «connect» action of its own, so
    // neither can turn it into a half-joined device that the rest of the domain would believe.
    expect(deviceOf(setWifiEnabled(s.lab, repeater, false), repeater)).toMatchObject({
      wifiEnabled: true,
      wifiAssociated: false,
    });
    const joined = connectWifi(s.lab, repeater, true);
    const attempted = deviceOf(joined, repeater);
    expect(attempted).toMatchObject({ wifiEnabled: true, wifiAssociated: false });
    expect(repeaterUplink(unwrap(joined), attempted)).not.toBeNull();
  });
});

describe('repeater: the clients it serves (D65, D67)', () => {
  it('lets a phone outside the router reach the Internet with an IP from the router', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 400, 0);
    const phone = s.add('phone');
    s.place(phone, 800, 0);
    s.plugWan();
    s.wifi(phone);

    expect(wifiLinkFor(s.lab, getDevice(s.lab, phone)!)).toEqual({
      emitterId: repeater,
      band: '2.4',
    });
    expect(computeLeases(s.lab).get(phone)).toBe('192.168.1.2');
    expect(computeStatus(s.lab)[phone]).toEqual({
      inNetwork: true,
      ip: '192.168.1.2',
      gateway: '192.168.1.1',
      hasInternet: true,
      reason: null,
    });
  });

  it('prefers the 5 GHz of the repeater over the 2,4 GHz of the router', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 200, 0);
    const phone = s.add('phone');
    s.place(phone, 400, 0);
    s.wifi(phone);

    expect(wifiLinkFor(s.lab, getDevice(s.lab, phone)!)).toEqual({
      emitterId: repeater,
      band: '5',
    });
  });

  it('reports a joined repeater as in the network and online, without an address', () => {
    const { s, repeater } = pair(300);
    s.plugWan();

    expect(computeStatus(s.lab)[repeater]).toEqual({
      inNetwork: true,
      ip: null,
      gateway: null,
      hasInternet: true,
      reason: null,
    });
  });

  it('diagnoses an unjoined repeater as out of coverage, with the router broadcasting', () => {
    const { s, repeater } = pair(WIFI_RANGE['2.4'] + 1);

    expect(computeStatus(s.lab)[repeater]).toEqual({
      inNetwork: false,
      ip: null,
      gateway: null,
      hasInternet: false,
      reason: {
        code: 'out-of-coverage',
        text: 'Este dispositivo está fuera de la cobertura WiFi.',
      },
    });
  });

  it('diagnoses the radio of the router when it is off', () => {
    const { s, repeater } = pair(300);
    s.routerWifi(false);

    expect(computeStatus(s.lab)[repeater].reason).toEqual({
      code: 'router-wifi-off',
      text: 'El WiFi del router está desactivado.',
    });
  });

  it('has nothing to join while the lab has no router', () => {
    const s = scene();
    const repeater = s.add('repeater');

    expect(computeStatus(s.lab)[repeater].reason?.code).toBe('not-connected');
  });

  it('takes the WiFi away from its clients when the router stops broadcasting', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 400, 0);
    const phone = s.add('phone');
    s.place(phone, 800, 0);
    s.plugWan();
    s.wifi(phone);
    s.routerWifi(false);

    expect(computeStatus(s.lab)[phone]).toMatchObject({
      inNetwork: false,
      ip: null,
      hasInternet: false,
      reason: { code: 'router-wifi-off' },
    });
    expect(computeLeases(s.lab).get(phone)).toBeUndefined();
  });

  it('leaves a phone inside the repeater but with the repeater unjoined without a way out', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    // The repeater is out of the router circles, so it does not repeat; the phone is placed as
    // if it were, inside the circle the repeater never gets to draw.
    s.place(repeater, 900, 0);
    const phone = s.add('phone');
    s.place(phone, 1250, 0);

    expect(computeStatus(s.lab)[phone].reason?.code).toBe('out-of-coverage');
    expect(computeLeases(s.lab).get(phone)).toBeUndefined();
  });
});

describe('repeater: the packet goes through it (D68)', () => {
  it('routes a client served by a repeater through it, with two WiFi hops', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 400, 0);
    const phone = s.add('phone');
    s.place(phone, 800, 0);
    s.wifi(phone);

    expect(findHops(s.lab, phone, router)).toEqual([
      { from: phone, to: repeater, via: 'wifi' },
      { from: repeater, to: router, via: 'wifi' },
    ]);
    // The way back is the same route, mirrored.
    expect(findHops(s.lab, router, phone)).toEqual([
      { from: router, to: repeater, via: 'wifi' },
      { from: repeater, to: phone, via: 'wifi' },
    ]);
  });

  it('prefers the repeater the band rule picked over the direct hop to the router', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 200, 0);
    const phone = s.add('phone');
    s.place(phone, 400, 0);
    s.wifi(phone);

    expect(findHops(s.lab, phone, router)).toEqual([
      { from: phone, to: repeater, via: 'wifi' },
      { from: repeater, to: router, via: 'wifi' },
    ]);
  });

  it('leaves the client without a route while the repeater is not joined', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 0, 0);
    const repeater = s.add('repeater');
    s.place(repeater, 400, 0);
    const phone = s.add('phone');
    s.place(phone, 800, 0);
    s.wifi(phone);
    s.routerWifi(false);

    expect(findHops(s.lab, phone, router)).toBeNull();
  });
});
