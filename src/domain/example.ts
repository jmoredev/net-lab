import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  moveDevice,
  setWifiEnabled,
  type Lab,
  type Point,
  type Result,
} from './lab';
import { DEFAULT_DEVICE_NAMES, type DeviceKind, type DeviceNames } from './types';

/**
 * Positions of the example lab on the 1240x800 canvas with 88px boxes: the router on
 * top, the switch under it, the wired laptop to its left and the wireless pair (laptop and
 * phone) to the right, below the router. Every pair is at least 100px apart.
 *
 * Every client with a radio stands inside the 2,4 GHz circle of L9 with room to spare — 412, 254
 * and 410 units from the router, against the 450 it reaches — because a laptop left outside the
 * circles would stop being able to join the WiFi the moment its cable is unplugged, which is
 * exactly the lesson of the example (S98, D63).
 */
const AT: Record<string, Point> = {
  router: { x: 560, y: 160 },
  switchDevice: { x: 560, y: 360 },
  wiredLaptop: { x: 300, y: 480 },
  wirelessLaptop: { x: 740, y: 340 },
  phone: { x: 850, y: 450 },
};

/**
 * The positions every moved client had before L9 lowered the WiFi radii to 450 and 270 (S98,
 * D63). The wireless pair stood 477 and 668 units from the router — inside the old 700-unit
 * circle and well outside the new 450 one — and the cabled laptop stood 568. A browser that
 * stored the example of an earlier version still holds exactly that lab.
 */
const LEGACY_POSITIONS: readonly { kind: DeviceKind; associated: boolean; position: Point }[] = [
  { kind: 'laptop', associated: false, position: { x: 200, y: 600 } },
  { kind: 'laptop', associated: true, position: { x: 820, y: 560 } },
  { kind: 'phone', associated: true, position: { x: 980, y: 680 } },
];

/**
 * The preconfigured lab of S24: a router with WiFi and `192.168.1.1` cabled to the
 * Internet node, a switch on `lan1`, a wired laptop on `p2` and a laptop and a phone
 * joined by WiFi. Every client takes its address from DHCP (`.2`, `.3`, `.4` in device
 * order) and all of them reach the Internet.
 *
 * The names of the devices are the ones of the language on screen when the example is loaded
 * (D44): the app passes `deviceNames(lang)` and this module never reads a dictionary.
 */
export function createExampleLab(names: DeviceNames = DEFAULT_DEVICE_NAMES): Lab {
  const base = createLab();
  const router = create('router', base, AT.router, names);
  const netSwitch = create('switch', router.lab, AT.switchDevice, names);
  const wiredLaptop = create('laptop', netSwitch.lab, AT.wiredLaptop, names);
  const wirelessLaptop = create('laptop', wiredLaptop.lab, AT.wirelessLaptop, names);
  const phone = create('phone', wirelessLaptop.lab, AT.phone, names);

  let lab = phone.lab;
  lab = unwrap(setWifiEnabled(lab, router.id, true));
  lab = unwrap(connectCable(lab, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
  lab = unwrap(connectCable(lab, { deviceId: router.id, portId: 'lan1' }, { deviceId: netSwitch.id, portId: 'p1' }));
  lab = unwrap(connectCable(lab, { deviceId: wiredLaptop.id, portId: 'eth' }, { deviceId: netSwitch.id, portId: 'p2' }));
  lab = unwrap(connectWifi(lab, wirelessLaptop.id, true));
  lab = unwrap(connectWifi(lab, phone.id, true));
  return lab;
}

/**
 * The example as versions before L9 built it, in the same language (S55, S98): the current
 * example with its three moved clients back where they stood, and everything else untouched.
 *
 * It is written by moving them, not by rebuilding the lab, because with the radii of L9 the old
 * positions of the wireless pair are outside the circles and `connectWifi` would refuse to join
 * them — the very association the old lab remembers is what makes it the example. `isExampleLab`
 * treats these labs as the example, so a browser that kept one never loses its recognition.
 */
export function legacyExampleLabs(names: DeviceNames = DEFAULT_DEVICE_NAMES): Lab[] {
  let lab = createExampleLab(names);
  for (const { kind, associated, position } of LEGACY_POSITIONS) {
    // The example holds exactly one client of each of those kind/association pairs.
    const device = lab.devices.find(
      (candidate) => candidate.kind === kind && candidate.wifiAssociated === associated,
    );
    if (device === undefined) throw new Error(`no se pudo reconstruir el ejemplo anterior: falta ${kind}`);
    lab = moveDevice(lab, device.id, position);
  }
  return [lab];
}

/** Adds one device and keeps its id, so the links below read by role and not by index. */
function create(
  kind: DeviceKind,
  lab: Lab,
  position: Point,
  names: DeviceNames,
): { lab: Lab; id: string } {
  const next = unwrap(addDevice(lab, kind, position, names));
  const created = next.devices[next.devices.length - 1];
  return { lab: next, id: created.id };
}

/** A broken mutator chain is a programming error, never a state the student can reach. */
function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(`no se pudo construir el laboratorio de ejemplo: ${result.error}`);
  return result.value;
}
