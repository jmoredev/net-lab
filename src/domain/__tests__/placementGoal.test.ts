/**
 * D145: a placement goal asks for at least `count` clients of a kind whose centre falls in a room
 * and that meet a condition. Every answer comes from `evaluateGoals`, the same door a level uses.
 */
import { describe, expect, it } from 'vitest';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  type Lab,
  type Result,
} from '../lab';
import { evaluateGoals, type Goal } from '../levels';
import type { Device, DeviceKind, Room, WallSocket } from '../types';

const SALON: Room = { id: 'salon', rect: { x: 0, y: 0, width: 400, height: 400 } };
const ESTUDIO: Room = { id: 'estudio', rect: { x: 400, y: 0, width: 400, height: 400 } };
const SOCKETS: WallSocket[] = [
  { id: 'toma-salon', roomId: 'salon', x: 200, y: 0 },
  { id: 'toma-estudio', roomId: 'estudio', x: 400, y: 200 },
];

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

/** A house with two rooms, their sockets and a router on the Internet in the salon. */
function house(): { lab: Lab; routerId: string } {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 100, y: 100 }));
  const routerId = lab.devices[1].id;
  lab = unwrap(
    connectCable(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
  );
  return {
    lab: { ...lab, rooms: [SALON, ESTUDIO], sockets: SOCKETS },
    routerId,
  };
}

function addClient(lab: Lab, kind: DeviceKind, position: { x: number; y: number }): { lab: Lab; device: Device } {
  const next = unwrap(addDevice(lab, kind, position));
  return { lab: next, device: next.devices[next.devices.length - 1] };
}

function online(lab: Lab, deviceId: string): Lab {
  return unwrap(connectWifi(lab, deviceId, true));
}

function cabled(lab: Lab, deviceId: string, routerId: string, port = 'lan1'): Lab {
  return unwrap(connectCable(lab, { deviceId, portId: 'eth' }, { deviceId: routerId, portId: port }));
}

function met(lab: Lab, goal: Goal): boolean {
  const states = evaluateGoals(lab, [goal]);
  return states[0]?.met === true;
}

const placed = (
  deviceKind: Goal extends { kind: 'placed' } ? never : 'laptop' | 'desktop' | 'phone' | 'tv' | 'console' | 'printer',
  roomId: string,
  via: 'online' | 'wired' | 'wifi' | '5ghz',
  count = 1,
): Goal => ({ kind: 'placed', deviceKind, roomId, via, count });

describe('a placement goal (D145)', () => {
  it('asks for at least `count` devices of that kind in the room', () => {
    let { lab } = house();
    const first = addClient(lab, 'laptop', { x: 120, y: 220 });
    lab = online(first.lab, first.device.id);
    const second = addClient(lab, 'laptop', { x: 240, y: 220 });
    lab = online(second.lab, second.device.id);

    expect(met(lab, placed('laptop', 'salon', 'online', 1))).toBe(true);
    expect(met(lab, placed('laptop', 'salon', 'online', 2))).toBe(true);
    expect(met(lab, placed('laptop', 'salon', 'online', 3))).toBe(false);
  });

  it('counts a device whose centre is on the border of the room and not one outside every room', () => {
    let { lab } = house();
    // The box is 88 wide: x = 356 puts its centre at 400, the border of the salon.
    const edge = addClient(lab, 'laptop', { x: 356, y: 220 });
    lab = online(edge.lab, edge.device.id);
    expect(met(lab, placed('laptop', 'salon', 'online'))).toBe(true);

    // Outside every room but still inside the WiFi reach of the router.
    const outside = addClient(lab, 'laptop', { x: 50, y: 420 });
    lab = online(outside.lab, outside.device.id);
    expect(met(lab, placed('laptop', 'salon', 'online'))).toBe(true);
    expect(met(lab, placed('laptop', 'estudio', 'online'))).toBe(false);
  });

  it('checks each via: online, wired, wifi and 5 GHz', () => {
    let { lab, routerId } = house();

    // Online: a joined client in the room.
    const wifiClient = addClient(lab, 'laptop', { x: 120, y: 220 });
    lab = online(wifiClient.lab, wifiClient.device.id);
    expect(met(lab, placed('laptop', 'salon', 'online'))).toBe(true);
    expect(met(lab, placed('laptop', 'salon', 'wifi'))).toBe(true);
    expect(met(lab, placed('laptop', 'salon', '5ghz'))).toBe(true);
    expect(met(lab, placed('laptop', 'salon', 'wired'))).toBe(false);

    // Wired: the cable to the router in the other room, through both sockets.
    let wiredLab = house().lab;
    const wiredClient = addClient(wiredLab, 'laptop', { x: 500, y: 120 });
    wiredLab = cabled(wiredClient.lab, wiredClient.device.id, routerId);
    expect(met(wiredLab, placed('laptop', 'estudio', 'wired'))).toBe(true);
    expect(met(wiredLab, placed('laptop', 'estudio', 'online'))).toBe(true);
    expect(met(wiredLab, placed('laptop', 'estudio', 'wifi'))).toBe(false);

    // 5 GHz only close to the router; far away it is still WiFi on 2,4 GHz.
    let farLab = house().lab;
    const far = addClient(farLab, 'laptop', { x: 450, y: 100 });
    farLab = online(far.lab, far.device.id);
    expect(met(farLab, placed('laptop', 'estudio', 'wifi'))).toBe(true);
    expect(met(farLab, placed('laptop', 'estudio', '5ghz'))).toBe(false);
  });

  it('refuses a wrong kind, a wrong room and a lab without rooms', () => {
    const { lab } = house();
    const laptop = addClient(lab, 'laptop', { x: 120, y: 220 });
    const joined = online(laptop.lab, laptop.device.id);

    expect(met(joined, placed('desktop', 'salon', 'online'))).toBe(false);
    expect(met(joined, placed('laptop', 'estudio', 'online'))).toBe(false);
    expect(met(joined, placed('laptop', 'salon', 'online'))).toBe(true);

    const roomless = online(laptop.lab, laptop.device.id);
    expect(met({ ...roomless, rooms: undefined, sockets: undefined }, placed('laptop', 'salon', 'online'))).toBe(false);
  });
});
