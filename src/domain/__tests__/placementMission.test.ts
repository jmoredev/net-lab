/**
 * D145: a placement goal inside a mission â€” feasibility with the wall-socket rule, and its stored
 * block with the device ids of the lab.
 */
import { describe, expect, it } from 'vitest';
import { readStoredMission, writeStoredMission } from '../case';
import { addDevice, createLab, type Lab, type Result } from '../lab';
import { levelsIn, type Level } from '../levels';
import { goalFeasibility, isMissionGoalKind, type Mission, type MissionGoal } from '../mission';
import type { Room } from '../types';

const LEVELS = levelsIn();

function house(id: Level['id']): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

function flat(): Lab {
  return structuredClone(house('el-piso-de-estudiantes').startLab);
}

function withoutSocket(lab: Lab, roomId: string): Lab {
  return { ...lab, sockets: (lab.sockets ?? []).filter((socket) => socket.roomId !== roomId) };
}

function placed(
  roomId: string,
  via: 'online' | 'wired' | 'wifi' | '5ghz',
  deviceKind: 'laptop' | 'desktop' | 'phone' | 'tv' | 'console' | 'printer' = 'laptop',
  count = 1,
): MissionGoal {
  return { kind: 'placed', deviceKind, roomId, via, count };
}

const routers = (lab: Lab): string[] => (lab.router === null ? [] : [lab.router.deviceId]);

describe('the feasibility of a placement goal (D145)', () => {
  it('needs the router-room socket like online, for every via', () => {
    const lab = withoutSocket(flat(), 'hall');
    const locked = [...routers(lab)];
    for (const via of ['online', 'wired', 'wifi', '5ghz'] as const) {
      expect(goalFeasibility(placed('kitchen', via), lab, locked), via).toEqual({
        status: 'impossible',
        room: 'hall',
      });
      expect(goalFeasibility(placed('kitchen', via), lab, []), via).toEqual({
        status: 'needs-move',
        room: 'hall',
      });
    }
  });

  it('needs a socket in the target room for wired, unless it is the router room', () => {
    const lab = flat();
    const locked = [...routers(lab)];

    // The bedroom has no socket and is not the router room.
    expect(goalFeasibility(placed('bedroom-front', 'wired'), lab, locked)).toEqual({
      status: 'impossible',
      room: 'bedroom-front',
    });
    expect(goalFeasibility(placed('bedroom-front', 'wired'), lab, [])).toEqual({
      status: 'needs-move',
      room: 'bedroom-front',
    });

    // The living room has a socket; the hall is the room of the router.
    expect(goalFeasibility(placed('living', 'wired'), lab, locked)).toEqual({ status: 'ok' });
    expect(goalFeasibility(placed('hall', 'wired'), lab, locked)).toEqual({ status: 'ok' });

    // The other vias do not need a socket in the target room.
    expect(goalFeasibility(placed('bedroom-front', 'wifi'), lab, locked)).toEqual({ status: 'ok' });
  });

  it('treats online on a kind without radio like wired for the target-room socket (R3-001)', () => {
    const lab = flat();
    const locked = [...routers(lab)];

    // The bedroom has no socket and the router is in the hall: a desktop needs a cable out.
    expect(goalFeasibility(placed('bedroom-front', 'online', 'desktop'), lab, [])).toEqual({
      status: 'needs-move',
      room: 'bedroom-front',
    });
    expect(goalFeasibility(placed('bedroom-front', 'online', 'desktop'), lab, locked)).toEqual({
      status: 'impossible',
      room: 'bedroom-front',
    });

    // The living room has a socket, and a cable inside the router room crosses no wall.
    expect(goalFeasibility(placed('living', 'online', 'desktop'), lab, locked)).toEqual({ status: 'ok' });
    expect(goalFeasibility(placed('hall', 'online', 'desktop'), lab, locked)).toEqual({ status: 'ok' });

    // A laptop has a radio, so «online» does not ask for a target-room socket.
    expect(goalFeasibility(placed('bedroom-front', 'online', 'laptop'), lab, locked)).toEqual({
      status: 'ok',
    });
  });

  it('reports impossible a condition the device kind cannot use (R3-001)', () => {
    const lab = flat();
    const unsupported = { status: 'impossible', reason: 'unsupported-via' } as const;
    for (const locked of [[], routers(lab)]) {
      expect(goalFeasibility(placed('living', 'wifi', 'desktop'), lab, locked)).toEqual(unsupported);
      expect(goalFeasibility(placed('living', '5ghz', 'desktop'), lab, locked)).toEqual(unsupported);
      expect(goalFeasibility(placed('living', 'wired', 'phone'), lab, locked)).toEqual(unsupported);
    }
    // The conditions a kind does support are not refused for that reason.
    expect(goalFeasibility(placed('living', 'online', 'phone'), lab, routers(lab))).toEqual({
      status: 'ok',
    });
    expect(goalFeasibility(placed('living', 'wifi', 'phone'), lab, routers(lab))).toEqual({
      status: 'ok',
    });
    expect(goalFeasibility(placed('living', 'wired', 'desktop'), lab, routers(lab))).toEqual({
      status: 'ok',
    });
  });

  it('says ok when there is no plan to judge or the room does not exist', () => {
    const lab = flat();
    expect(goalFeasibility(placed('bedroom-front', 'wired'), { ...lab, rooms: undefined, sockets: undefined }, [])).toEqual({
      status: 'ok',
    });
    expect(goalFeasibility(placed('no-existe', 'wired'), lab, [])).toEqual({ status: 'ok' });
  });
});

describe('the placement goal in a stored mission (D145, D146)', () => {
  const ROOM: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };

  function roomLab(): Lab {
    return { ...createLab(), rooms: [ROOM] };
  }

  it('is a mission goal kind', () => {
    expect(isMissionGoalKind('placed')).toBe(true);
    expect(isMissionGoalKind('equipo')).toBe(false);
  });

  it('writes and reads the equipo block with the room of the lab', () => {
    const goal = placed('salon', 'wired', 'laptop', 2);
    const mission: Mission = { goals: [goal], designGoals: [], lockedIds: [] };

    expect(writeStoredMission(mission)).toEqual({
      objetivos: [{ k: 'equipo', tipo: 'laptop', hab: 'salon', via: 'wired', n: 2 }],
    });
    expect(readStoredMission(writeStoredMission(mission), roomLab())).toEqual(mission);
  });

  it('drops a stored placement goal whose room the lab does not have', () => {
    const block = { objetivos: [{ k: 'equipo', tipo: 'laptop', hab: 'salon', via: 'online', n: 1 }] };

    expect(readStoredMission(block, createLab())).toBeNull();
  });

  it('keeps the room check of a hand-written goal', () => {
    const lab = roomLab();
    const withLaptop = unwrap(addDevice(lab, 'laptop', { x: 100, y: 150 }));

    expect(
      readStoredMission(
        { objetivos: [{ k: 'equipo', tipo: 'laptop', hab: 'salon', via: 'online', n: 1 }] },
        withLaptop,
      ),
    ).not.toBeNull();
  });
});
