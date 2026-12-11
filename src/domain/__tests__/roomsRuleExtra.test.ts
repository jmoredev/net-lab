import { describe, expect, it } from 'vitest';
import { cableWaypoints } from '../cableRoute';
import { decodeCase, encodeCase } from '../case';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab, type Result } from '../lab';
import { validateLab } from '../labSchema';
import { OUTSIDE_ROOMS } from '../rooms';
import { ES } from '../../i18n/es';
import { EN } from '../../i18n/en';
import type { Room, WallSocket } from '../types';

// Pins of the T1 verification of odd/tasks/paso-de-cables.md (D118-D121).

const unwrap = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const SALON: Room = { id: 'salon', rect: { x: 100, y: 120, width: 360, height: 260 } };
const OFICINA: Room = { id: 'oficina', rect: { x: 640, y: 120, width: 300, height: 260 } };
const T_SALON: WallSocket = { id: 't-salon', roomId: 'salon', x: 460, y: 200 };
const T_OFICINA: WallSocket = { id: 't-oficina', roomId: 'oficina', x: 640, y: 200 };

function house(rooms: Room[], sockets: WallSocket[]) {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 150, y: 180 }));
  lab = unwrap(addDevice(lab, 'printer', { x: 700, y: 180 }));
  const [router, printer] = lab.devices.slice(1).map((d) => d.id);
  return { lab: { ...lab, rooms, sockets } as Lab, router, printer };
}

function withCable(lab: Lab, router: string, printer: string): Lab {
  return {
    ...lab,
    links: [
      { id: `l${lab.seq}`, a: { deviceId: router, portId: 'lan2' }, b: { deviceId: printer, portId: 'eth' } },
    ],
    seq: lab.seq + 1,
  };
}

/** The same lab with the fibre of the router written into the file as a hand edit would write it. */
function withWanCable(lab: Lab, router: string): Lab {
  return {
    ...lab,
    links: [
      { id: `l${lab.seq}`, a: { deviceId: router, portId: 'wan' }, b: { deviceId: INTERNET_ID, portId: 'wan' } },
    ],
    seq: lab.seq + 1,
  };
}

describe('the rule of D120, pinned', () => {
  it('pins the Spanish and English sentence and the sentinel of D119', () => {
    expect(ES['cable-no-socket']).toBe(
      'No se puede pasar el cable de {from} a {to}: {room} no tiene toma de pared. Conéctalo por WiFi.',
    );
    expect(EN['cable-no-socket']).toBe(
      'You cannot run a cable from {from} to {to}: {room} has no wall socket. Connect it over WiFi.',
    );
    expect(OUTSIDE_ROOMS).toBe('outside-rooms');
  });

  it('answers a broken plan before a broken cable (D118)', () => {
    const { lab } = house([SALON, { ...OFICINA, id: 'salon' }], [T_OFICINA]);
    const result = validateLab({ ...lab, links: [{ id: 'l1', a: 1, b: 2 }], seq: 2 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.path).toBe('lab.rooms[1].id');
  });

  it('rejects a loaded cable that crosses two rooms without sockets (D121, import parity)', () => {
    const { lab, router, printer } = house([SALON, OFICINA], [T_SALON]);
    const half = withCable(lab, router, printer);
    expect(connectCable(lab, { deviceId: router, portId: 'lan2' }, { deviceId: printer, portId: 'eth' }).ok).toBe(
      false,
    );
    const loaded = validateLab(JSON.parse(JSON.stringify(half)));
    expect(loaded.ok).toBe(false);
    if (!loaded.ok) {
      expect(loaded.issue.path).toBe('lab.links[0]');
      expect(loaded.issue.code).toBe('cable-no-socket');
    }
    // The writer refuses it too, so the payload is hand-edited: the cable is encoded with both
    // sockets and then the socket of the office is removed, as someone editing the file would.
    expect(encodeCase({ meta: null, lab: half }).ok).toBe(false);
    // A second house, with the ids of its own devices: `house` builds its lab from scratch, so
    // reusing the ids of the one above would be a coincidence of the counter, not a fixture.
    const bothHouse = house([SALON, OFICINA], [T_SALON, T_OFICINA]);
    const both = withCable(bothHouse.lab, bothHouse.router, bothHouse.printer);
    const encoded = encodeCase({ meta: null, lab: both });
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const document = JSON.parse(encoded.json) as { lab: { tomas: unknown[] } };
    expect(document.lab.tomas).toHaveLength(2);
    document.lab.tomas = document.lab.tomas.slice(0, 1);
    expect(decodeCase(encoded.json).ok).toBe(true);
    expect(decodeCase(JSON.stringify(document)).ok).toBe(false);
  });

  it('rejects a loaded fibre cable whose room of the router has no socket (S132)', () => {
    const { lab, router } = house([SALON, OFICINA], [T_OFICINA]);
    const fibre = withWanCable(lab, router);
    // The salon, the room of the router, has no plate: the fibre cannot enter the house.
    expect(connectCable(lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }).ok).toBe(
      false,
    );
    const loaded = validateLab(JSON.parse(JSON.stringify(fibre)));
    expect(loaded.ok).toBe(false);
    if (!loaded.ok) {
      expect(loaded.issue.path).toBe('lab.links[0]');
      expect(loaded.issue.code).toBe('cable-no-socket');
      expect(loaded.issue.params).toEqual({ from: 'Router', to: 'Internet', room: 'salon' });
    }
    expect(encodeCase({ meta: null, lab: fibre }).ok).toBe(false);

    // With the plate of the salon the very same file loads, and the fibre runs through it.
    const withSocket: Lab = { ...fibre, sockets: [T_SALON] };
    const accepted = validateLab(JSON.parse(JSON.stringify(withSocket)));
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(
      cableWaypoints(accepted.lab, { deviceId: router, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
    ).toEqual([{ x: T_SALON.x, y: T_SALON.y }]);
  });

  it('keeps loading a cable between two rooms that both have a socket', () => {
    const { lab, router, printer } = house([SALON, OFICINA], [T_SALON, T_OFICINA]);
    const full = withCable(lab, router, printer);
    const loaded = validateLab(JSON.parse(JSON.stringify(full)));
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(JSON.stringify(loaded.lab)).toBe(JSON.stringify(full));
  });
});
