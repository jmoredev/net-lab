/**
 * D147 and T4: the teacher's lab is isolated from the empty house.
 *
 * With the router of `el-piso-de-estudiantes` on the fibre and two TVs in the living room — one
 * wired, one on WiFi — the requirements split them by via, and neither deriving them nor building
 * the student's lab changes the teacher's lab. The student's lab carries copies of the plan, the
 * walls and the sockets, so mutating them deeply never reaches the teacher's lab.
 */
import { describe, expect, it } from 'vitest';
import { buildStudentLab, derivePlacementRequirements } from '../emptyHouse';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  type Lab,
  type Result,
} from '../lab';
import { emptyHouseLab, levelsIn } from '../levels';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

function house(): Lab {
  const level = levelsIn().find((candidate) => candidate.id === 'el-piso-de-estudiantes');
  if (level === undefined) throw new Error('there is no level el-piso-de-estudiantes');
  const base = emptyHouseLab(level);
  const routerId = base.router?.deviceId ?? '';
  return unwrap(
    connectCable(
      base,
      { deviceId: routerId, portId: 'wan' },
      { deviceId: INTERNET_ID, portId: 'wan' },
    ),
  );
}

function addTv(lab: Lab, position: { x: number; y: number }): { lab: Lab; id: string } {
  const next = unwrap(addDevice(lab, 'tv', position));
  const device = next.devices[next.devices.length - 1];
  return { lab: next, id: device.id };
}

describe('the empty house isolation (D147)', () => {
  it('splits two TVs in the same room by via and leaves the teacher lab untouched', () => {
    const start = house();
    const routerId = start.router?.deviceId ?? '';
    const wiredTv = addTv(start, { x: 480, y: 260 });
    const wired = unwrap(
      connectCable(
        wiredTv.lab,
        { deviceId: wiredTv.id, portId: 'eth' },
        { deviceId: routerId, portId: 'lan1' },
      ),
    );
    const wifiTv = addTv(wired, { x: 560, y: 260 });
    const lab = unwrap(connectWifi(wifiTv.lab, wifiTv.id, true));
    const before = JSON.stringify(lab);

    const derived = derivePlacementRequirements(lab, [wiredTv.id, wifiTv.id]);

    expect(JSON.stringify(lab)).toBe(before);
    expect(derived.warnings).toEqual([]);
    expect(derived.goals).toEqual([
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wired', count: 1 },
      { kind: 'placed', deviceKind: 'tv', roomId: 'living', via: 'wifi', count: 1 },
    ]);

    const student = buildStudentLab(lab, [wiredTv.id, wifiTv.id]);

    expect(JSON.stringify(lab)).toBe(before);
    expect(student.devices.map((device) => device.id)).toEqual([INTERNET_ID, routerId]);
    expect(student.devices.map((device) => device.kind)).toEqual(['internet', 'router']);
  });

  it('keeps the teacher plan, walls and sockets isolated from deep student mutations', () => {
    const start = house();
    const routerId = start.router?.deviceId ?? '';
    const wiredTv = addTv(start, { x: 480, y: 260 });
    const wired = unwrap(
      connectCable(
        wiredTv.lab,
        { deviceId: wiredTv.id, portId: 'eth' },
        { deviceId: routerId, portId: 'lan1' },
      ),
    );
    const wifiTv = addTv(wired, { x: 560, y: 260 });
    const lab = unwrap(connectWifi(wifiTv.lab, wifiTv.id, true));
    const before = JSON.stringify(lab);

    const student = buildStudentLab(lab, [wiredTv.id, wifiTv.id]);

    const rooms = student.rooms ?? [];
    const sockets = student.sockets ?? [];
    const walls = student.walls ?? [];
    expect(rooms.length).toBeGreaterThan(0);
    expect(sockets.length).toBeGreaterThan(0);
    expect(walls.length).toBeGreaterThan(0);

    rooms[0].id = 'changed';
    rooms[0].rect.x = -1;
    rooms.push({ id: 'extra', rect: { x: 0, y: 0, width: 1, height: 1 } });
    sockets[0].roomId = 'changed';
    sockets[0].x = -1;
    sockets.push({ id: 'extra', roomId: 'living', x: 0, y: 0 });
    walls[0].x1 = -1;
    walls.push({ x1: 0, y1: 0, x2: 1, y2: 1 });

    expect(JSON.stringify(lab)).toBe(before);
  });
});
