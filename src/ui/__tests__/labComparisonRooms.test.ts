/**
 * The rooms and the sockets are part of what the student sees (D117, D118), so the comparison of
 * the import dialog counts them — and reads them in a canonical order, like the walls (R2-003):
 * a plan written in another order is the same plan, and two plans that differ in one room or one
 * socket are not the same lab.
 */
import { describe, expect, it } from 'vitest';
import { createExampleLab } from '../../domain/example';
import { DEVICE_BOX, type Room, type WallSocket } from '../../domain/types';
import { DEVICE_SIZE } from '../geometry';
import { canonicalRooms, canonicalSockets, isExampleLab, needsReplaceConfirmation } from '../labComparison';

const SALON: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };
const ESTUDIO: Room = { id: 'estudio', rect: { x: 600, y: 100, width: 400, height: 300 } };
const TOMA_SALON: WallSocket = { id: 'toma-salon', roomId: 'salon', x: 440, y: 200 };
const TOMA_ESTUDIO: WallSocket = { id: 'toma-estudio', roomId: 'estudio', x: 600, y: 200 };

describe('a plan compares whatever the order of its rooms and sockets (D118)', () => {
  it('reads the same rooms written in another order', () => {
    const canonical = canonicalRooms([SALON, ESTUDIO]);

    expect(canonical).toHaveLength(2);
    expect(canonicalRooms([ESTUDIO, SALON])).toEqual(canonical);
  });

  it('reads the same sockets written in another order', () => {
    const canonical = canonicalSockets([TOMA_SALON, TOMA_ESTUDIO]);

    expect(canonical).toHaveLength(2);
    expect(canonicalSockets([TOMA_ESTUDIO, TOMA_SALON])).toEqual(canonical);
  });

  it('tells different rooms and sockets apart', () => {
    expect(canonicalRooms([SALON])).not.toEqual(canonicalRooms([{ ...SALON, id: 'otra' }]));
    expect(canonicalRooms([SALON])).not.toEqual(
      canonicalRooms([{ ...SALON, rect: { ...SALON.rect, width: 401 } }]),
    );
    expect(canonicalSockets([TOMA_SALON])).not.toEqual(canonicalSockets([{ ...TOMA_SALON, x: 441 }]));
    expect(canonicalSockets([TOMA_SALON])).not.toEqual(canonicalSockets([{ ...TOMA_SALON, roomId: 'estudio' }]));
  });

  it('reads no plan as the empty plan, absent or written as an empty list', () => {
    expect(canonicalRooms(undefined)).toEqual([]);
    expect(canonicalRooms([])).toEqual([]);
    expect(canonicalSockets(undefined)).toEqual([]);
    expect(canonicalSockets([])).toEqual([]);
  });
});

describe('a lab with a plan is not the example (D117)', () => {
  it('tells the example apart from the same lab with rooms and sockets', () => {
    const example = createExampleLab();

    expect(isExampleLab(example)).toBe(true);
    expect(isExampleLab({ ...example, rooms: [SALON] })).toBe(false);
    expect(isExampleLab({ ...example, rooms: [SALON, ESTUDIO], sockets: [TOMA_SALON] })).toBe(false);
    expect(isExampleLab({ ...example, rooms: [], sockets: [] })).toBe(true);
  });

  it('asks before replacing a house, because its plan is work of its own', () => {
    const example = createExampleLab();

    // The example is replaced without a question; a house with rooms is not the example.
    expect(needsReplaceConfirmation(example)).toBe(false);
    expect(needsReplaceConfirmation({ ...example, rooms: [SALON], sockets: [TOMA_SALON] })).toBe(true);
  });
});

describe('the box of a device mirrors the geometry of the canvas (D119)', () => {
  it('keeps the box the domain measures with in step with the one the canvas draws', () => {
    expect(DEVICE_BOX).toBe(DEVICE_SIZE);
  });
});
