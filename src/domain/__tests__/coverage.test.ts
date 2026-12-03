/**
 * The WiFi coverage of D63–D65, away from the canvas: the two radii, the band a client gets,
 * the emitter list T3 will extend, and the join that D64 turns into an action with a failure.
 *
 * Coverage and band are derived: every assertion here goes through the public functions of the
 * domain, and none of them reads or writes a new field of `Device` or `Lab`.
 */
import { describe, expect, it } from 'vitest';
import { WIFI_RANGE, bestWifiLink, isCovered, wifiEmitters, wifiLinkFor, type WifiEmitter } from '../coverage';
import { computeStatus } from '../diagnostics';
import { connectWifi, getDevice } from '../lab';
import { scene } from './helpers';

/** An emitter written by hand: the tie rules of D65 are decided on these, not on the router. */
function emitter(deviceId: string, kind: 'router' | 'repeater', x: number): WifiEmitter {
  return { deviceId, kind, position: { x, y: 0 } };
}

describe('coverage: the radius of each band (D63)', () => {
  it('keeps the two agreed radii, in viewBox units', () => {
    expect(WIFI_RANGE).toEqual({ '2.4': 700, '5': 420 });
  });
});

describe('coverage: the band a client gets (D65)', () => {
  const router = [emitter('router-1', 'router', 0)];

  it('gives 5 GHz to a device well inside the small circle', () => {
    expect(bestWifiLink(router, { x: 300, y: 0 })).toEqual({ emitterId: 'router-1', band: '5' });
  });

  it('counts the 5 GHz edge itself as inside', () => {
    expect(bestWifiLink(router, { x: WIFI_RANGE['5'], y: 0 })).toEqual({ emitterId: 'router-1', band: '5' });
  });

  it('falls back to 2,4 GHz just outside the small circle', () => {
    expect(bestWifiLink(router, { x: WIFI_RANGE['5'] + 1, y: 0 })).toEqual({
      emitterId: 'router-1',
      band: '2.4',
    });
  });

  it('counts the 2,4 GHz edge itself as inside', () => {
    expect(bestWifiLink(router, { x: WIFI_RANGE['2.4'], y: 0 })).toEqual({
      emitterId: 'router-1',
      band: '2.4',
    });
  });

  it('leaves a device past the big circle without any link', () => {
    expect(bestWifiLink(router, { x: WIFI_RANGE['2.4'] + 1, y: 0 })).toBeNull();
  });

  it('measures the distance from the emitter in both axes', () => {
    // 600 and 300 are 670,8 apart: outside 5 GHz, inside 2,4 GHz.
    expect(bestWifiLink(router, { x: 600, y: 300 })).toEqual({ emitterId: 'router-1', band: '2.4' });
  });

  it('prefers 5 GHz even when the 2,4 GHz emitter is the router', () => {
    const emitters = [emitter('router-1', 'router', 500), emitter('repeater-1', 'repeater', 100)];
    expect(bestWifiLink(emitters, { x: 0, y: 0 })).toEqual({ emitterId: 'repeater-1', band: '5' });
  });

  it('gives a tie inside one band to the router, even from farther away', () => {
    const emitters = [emitter('repeater-1', 'repeater', 100), emitter('router-1', 'router', 300)];
    expect(bestWifiLink(emitters, { x: 0, y: 0 })).toEqual({ emitterId: 'router-1', band: '5' });
  });

  it('gives a tie between two repeaters to the nearest one', () => {
    const emitters = [emitter('repeater-far', 'repeater', 300), emitter('repeater-near', 'repeater', 100)];
    expect(bestWifiLink(emitters, { x: 0, y: 0 })).toEqual({ emitterId: 'repeater-near', band: '5' });
  });
});

describe('coverage: the emitters of a lab (the seam T3 extends)', () => {
  it('lists the router while its WiFi is on, with its position', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 400, 300);

    expect(wifiEmitters(s.lab)).toEqual([{ deviceId: router, kind: 'router', position: { x: 400, y: 300 } }]);
  });

  it('lists nothing while the WiFi of the router is off (D69)', () => {
    const s = scene();
    s.router();
    s.routerWifi(false);

    expect(wifiEmitters(s.lab)).toEqual([]);
    expect(isCovered(s.lab, { x: 0, y: 0 })).toBe(false);
  });
});

describe('coverage: whether a position is covered at all', () => {
  it('is covered up to the big circle and uncovered one unit past it', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);

    expect(isCovered(s.lab, { x: 100 + WIFI_RANGE['2.4'], y: 100 })).toBe(true);
    expect(isCovered(s.lab, { x: 100 + WIFI_RANGE['2.4'] + 1, y: 100 })).toBe(false);
  });

  it('is not covered without any emitter', () => {
    const s = scene();
    expect(isCovered(s.lab, { x: 0, y: 0 })).toBe(false);
  });
});

describe('coverage: the link of one client (D65)', () => {
  it('reports the band and the emitter a covered phone would use', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);
    const phone = s.add('phone');
    s.place(phone, 300, 100);

    const device = getDevice(s.lab, phone)!;
    expect(wifiLinkFor(s.lab, device)).toEqual({ emitterId: router, band: '5' });
  });

  it('reports no link for a device outside every circle', () => {
    const s = scene();
    const router = s.router();
    s.place(router, 100, 100);
    const laptop = s.add('laptop');
    s.place(laptop, 900, 700);

    expect(wifiLinkFor(s.lab, getDevice(s.lab, laptop)!)).toBeNull();
  });

  it('reports no link for a device whose radio is off', () => {
    const s = scene();
    s.router();
    const laptop = s.add('laptop');
    s.deviceWifi(laptop, false);

    expect(wifiLinkFor(s.lab, getDevice(s.lab, laptop)!)).toBeNull();
  });

  it('reports no link for a kind without WiFi', () => {
    const s = scene();
    s.router();
    const desktop = s.add('desktop');

    expect(wifiLinkFor(s.lab, getDevice(s.lab, desktop)!)).toBeNull();
  });

  it('never links the emitter to itself', () => {
    const s = scene();
    const router = s.router();

    // The router is a WiFi-capable device standing in its own circle, and still has no link.
    expect(wifiLinkFor(s.lab, getDevice(s.lab, router)!)).toBeNull();
  });
});

describe('coverage: joining the WiFi is still an action (D64)', () => {
  it('joins a device that is inside the coverage', () => {
    const s = scene();
    s.router();
    const laptop = s.add('laptop');
    s.place(laptop, 400, 0);

    const result = connectWifi(s.lab, laptop, true);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(getDevice(result.value, laptop)?.wifiAssociated).toBe(true);
  });

  it('refuses to join a device outside every circle, with the new code', () => {
    const s = scene();
    s.router();
    const laptop = s.add('laptop');
    s.place(laptop, 900, 0);
    const before = s.lab;

    const result = connectWifi(s.lab, laptop, true);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('out-of-coverage');
    expect(result.error).toBe('Este dispositivo está fuera de la cobertura WiFi.');
    expect(result.params).toBeUndefined();
    // The failure changes nothing: the lab that was handed over is the one that comes back.
    expect(s.lab).toBe(before);
    expect(getDevice(s.lab, laptop)?.wifiAssociated).toBe(false);
  });

  it('keeps the remembered network when a joined device is dragged out (D64)', () => {
    const s = scene();
    s.router();
    const laptop = s.add('laptop');
    s.wifi(laptop);
    s.place(laptop, 900, 0);

    expect(getDevice(s.lab, laptop)?.wifiAssociated).toBe(true);
    expect(computeStatus(s.lab)[laptop].hasInternet).toBe(false);
  });

  it('always lets a device leave the network, covered or not', () => {
    const s = scene();
    s.router();
    const laptop = s.add('laptop');
    s.wifi(laptop);
    s.place(laptop, 900, 0);

    const result = connectWifi(s.lab, laptop, false);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(getDevice(result.value, laptop)?.wifiAssociated).toBe(false);
  });
});
