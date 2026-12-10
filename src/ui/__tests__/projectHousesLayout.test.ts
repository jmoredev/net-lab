/**
 * T4 of S125 (D110, D111): what the walk in the browser found on the canvas of the five houses.
 *
 * The plan of a house is decoration (D85), but the words it draws are read, so two things are
 * checked here and nowhere else. First, no caption leaves the canvas: the caption of a device is
 * written centred on its box (`LabCanvas`), so a device standing too close to an edge is cut by
 * it — the router of the house of the grandparents had its «Router · 192.168.1.1» starting at
 * x = −3,83 before the walk found it. Second, two rooms of the same house may not carry the same
 * word: the far bedroom of the lesson and the empty room of the bottom row were both
 * «Dormitorio», and a student could aim at the wrong one.
 *
 * The width of a caption is measured with the worst-case advance of the 22-unit font of D59 and
 * the address is the one the lab really gives the router, never a literal.
 */
import { describe, expect, it } from 'vitest';
import { computeStatus } from '../../domain/diagnostics';
import { levelsIn, type Level, type LevelId } from '../../domain/levels';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import { floorPlanOf } from '../floorPlans';
import { CANVAS, DEVICE_SIZE, renderPosition } from '../geometry';

/** The five houses of «Proyectos» (D87, S109, D109), the only levels with a plan. */
const HOUSES: readonly LevelId[] = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
];

/**
 * Advance of one character of a device caption, in viewBox units: the widest glyph of the
 * 22-unit font of D59 (S17) plus its tracking, so a caption that fits here fits on screen.
 */
const CHARACTER_WIDTH = 12;

/** The caption the canvas writes under a device (`deviceLabel` of `src/ui/format.ts`). */
function captionOf(name: string, ip: string | null): string {
  return ip === null ? name : `${name} · ${ip}`;
}

function levelOf(id: LevelId): Level {
  const level = levelsIn().find((candidate) => candidate.id === id);
  if (level === undefined) throw new Error(`${id} is not a level`);
  return level;
}

describe('the captions of the five houses (T4, S125)', () => {
  it('keeps every caption of every house inside the canvas', () => {
    for (const id of HOUSES) {
      const level = levelOf(id);
      const statuses = computeStatus(level.startLab);

      for (const device of level.startLab.devices) {
        const caption = captionOf(device.name, statuses[device.id]?.ip ?? null);
        const width = caption.length * CHARACTER_WIDTH;
        const centre = renderPosition(device).x + DEVICE_SIZE / 2;
        const left = centre - width / 2;
        const right = centre + width / 2;

        // The canvas cuts whatever it does not hold, so both ends have to be on it.
        expect(left, `${id}: «${caption}» starts at x = ${left}`).toBeGreaterThanOrEqual(0);
        expect(right, `${id}: «${caption}» ends at x = ${right}`).toBeLessThanOrEqual(CANVAS.width);
      }
    }
  });

  it('names the router with its real address, which is the caption the walk found clipped (T4)', () => {
    const statuses = computeStatus(levelOf('la-casa-de-los-abuelos').startLab);
    const router = levelOf('la-casa-de-los-abuelos').startLab.devices.find(
      (device) => device.kind === 'router',
    );
    if (router === undefined) throw new Error('the house of the grandparents has no router');

    // The caption of the test is the caption of the screen: the name the level gave the router
    // and the address the lab hands it, `192.168.1.1` unless a level changes it.
    expect(statuses[router.id]?.ip).toBe('192.168.1.1');
    expect(captionOf(router.name, statuses[router.id]?.ip ?? null)).toBe('Router · 192.168.1.1');

    // And it is the widest caption of the house, which is why it is the one that was cut: 20
    // characters are 240 units on a box of 88, so the router needs 76 units of room to its left.
    const width = 'Router · 192.168.1.1'.length * CHARACTER_WIDTH;
    expect(width).toBe(240);
    expect(renderPosition(router).x + DEVICE_SIZE / 2 - width / 2).toBeGreaterThanOrEqual(0);
  });
});

describe('the rooms of the house of the grandparents (T4, D111)', () => {
  it('names the bedroom of the lesson and the guest room differently, once each', () => {
    const plan = floorPlanOf('la-casa-de-los-abuelos');
    if (plan === undefined) throw new Error('the house of the grandparents has no plan');

    // Only one «Dormitorio»: the far bedroom of the lesson, at the end of the top row, which is
    // the room the brief sends the student to.
    const bedrooms = plan.rooms.filter((room) => room.name === 'room.dormitorio');
    expect(bedrooms).toHaveLength(1);
    expect(bedrooms[0].rect.y).toBeLessThan(360);

    // The empty room of the bottom row is the room of guests, with a word of its own in both
    // languages, so nobody aims at it thinking it is the bedroom of the lesson.
    const guestRooms = plan.rooms.filter((room) => room.name === 'room.invitados');
    expect(guestRooms).toHaveLength(1);
    expect(guestRooms[0].rect.y).toBeGreaterThanOrEqual(360);
    expect(ES['room.invitados']).toBe('Cuarto de invitados');
    expect(EN['room.invitados']).toBe('Guest room');
    expect(ES['room.invitados']).not.toBe(ES['room.dormitorio']);

    // The brief keeps sending the student to the bedroom, and there is only one of those.
    expect(ES['levels.la-casa-de-los-abuelos.brief']).toContain('Lleva la red al dormitorio');
  });
});
