/**
 * D146: the stored case keeps a placement goal too, in the same `equipo` block as the payload.
 */
import { describe, expect, it } from 'vitest';
import type { Mission } from '../../domain/mission';
import { createLab } from '../../domain/lab';
import type { Room } from '../../domain/types';
import { parseCase, serializeCase, type StoredCase } from '../caseStorage';

const ROOM: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };
const lab = { ...createLab(), rooms: [ROOM] };

const mission: Mission = {
  goals: [{ kind: 'placed', deviceKind: 'tv', roomId: 'salon', via: 'online', count: 1 }],
  designGoals: [],
  lockedIds: [],
};

const stored: StoredCase = { meta: null, mission, startingIds: [] };

describe('the stored placement goal (D146)', () => {
  it('serializes it in the equipo block and reads it back', () => {
    const text = serializeCase(stored);

    expect(JSON.parse(text)).toEqual({
      version: 1,
      mision: { objetivos: [{ k: 'equipo', tipo: 'tv', hab: 'salon', via: 'online', n: 1 }] },
    });
    expect(parseCase(text, lab)).toEqual(stored);
  });

  it('drops the mission when the room is not in the lab, and keeps the brief', () => {
    const text = serializeCase({ ...stored, meta: { titulo: 'Casa', consigna: '', autor: '' } });

    expect(parseCase(text, createLab())).toEqual({
      meta: { titulo: 'Casa', consigna: '', autor: '' },
      mission: null,
      startingIds: [],
    });
  });
});
