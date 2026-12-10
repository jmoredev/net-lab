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
import type { Device } from '../../domain/types';
import { EN } from '../../i18n/en';
import { ES } from '../../i18n/es';
import {
  ROOM_NAME_FONT,
  ROOM_NAME_INSET,
  floorPlanOf,
  roomNamePosition,
  type FloorPlanRect,
  type FloorPlanRoom,
  type RoomNameKey,
} from '../floorPlans';
import { CANVAS, DEVICE_CAPTION_FONT, DEVICE_SIZE, STATUS_TAG_FONT, renderPosition } from '../geometry';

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

/**
 * T5 of S125 (D85): the name of a room is under nothing.
 *
 * The plan draws the name of a room in a corner of it and the start devices of the five houses do
 * not move, so a device that stands on that corner hides the word: the walk found the printer on
 * the «Oficina» of the house with an office and the «Salón» of the grandparents under their own
 * router. Every name is measured here against the icon of every device of its house and against
 * the caption and the status tag the canvas writes under it, and two rules keep it readable: the
 * name may not touch a device and it may not run out of its room.
 *
 * The width of a name is the worst case of the 600-weight 20-unit font of `.floor-plan__room-name`
 * (0.65 em per character) plus its 0.04 em tracking, and the Spanish and English words are both
 * measured, because the name on screen is the longest of the two. The position is the one the
 * component draws: `roomNamePosition` of `src/ui/floorPlans.ts`.
 */
const ROOM_NAME_LETTER_SPACING = 0.04; // styles.css, `.floor-plan__room-name`
/** Advance of one character of a room name, in viewBox units. */
const ROOM_NAME_ADVANCE = ROOM_NAME_FONT * 0.65 + ROOM_NAME_FONT * ROOM_NAME_LETTER_SPACING;

/** Room between the box of a device and its caption, and between the caption and the tag (`LabCanvas`). */
const CAPTION_GAP = 28;
const STATUS_TAG_GAP = 20;

/** The longest word of the two catalogues for one room: the name on screen is one of the two. */
function longestName(name: RoomNameKey): string {
  const spanish = ES[name];
  const english = EN[name];
  return english.length > spanish.length ? english : spanish;
}

/** The box the plan really paints for a name, from the position the component draws it at. */
function nameBox(room: FloorPlanRoom, text: string): FloorPlanRect {
  const { x, y, textAnchor } = roomNamePosition(room);
  const width = text.length * ROOM_NAME_ADVANCE;
  return {
    x: textAnchor === 'end' ? x - width : x,
    y: y - ROOM_NAME_FONT,
    width,
    height: ROOM_NAME_FONT,
  };
}

/** The icon of a device, which is the 88-unit box the canvas draws at its position. */
function iconBox(device: Device): FloorPlanRect {
  const { x, y } = renderPosition(device);
  return { x, y, width: DEVICE_SIZE, height: DEVICE_SIZE };
}

/**
 * The band the canvas writes under a device: the 22-unit caption and, for every device but the
 * Internet node, the 18-unit status tag 20 units below it. Each line is centred on the box and as
 * wide as its own text, so they are two boxes and not one.
 */
function captionBoxes(device: Device, caption: string): FloorPlanRect[] {
  const { x, y } = renderPosition(device);
  const centre = x + DEVICE_SIZE / 2;
  const line = (texts: readonly string[], baseline: number, size: number): FloorPlanRect => {
    const width = Math.max(...texts.map((text) => text.length)) * CHARACTER_WIDTH;
    return { x: centre - width / 2, y: baseline - size, width, height: size };
  };

  const captionY = y + DEVICE_SIZE + CAPTION_GAP;
  const boxes = [line([caption], captionY, DEVICE_CAPTION_FONT)];
  // D60: the Internet node has no state to announce, so it writes no tag.
  if (device.kind !== 'internet') {
    boxes.push(
      line([ES['canvas.tagOnline'], ES['canvas.tagOffline']], captionY + STATUS_TAG_GAP, STATUS_TAG_FONT),
    );
  }
  return boxes;
}

/** Whether two boxes share any area: touching edges is not a clash. */
function overlaps(a: FloorPlanRect, b: FloorPlanRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('the names of the rooms of the five houses (T5, S125)', () => {
  it('leaves every name clear of every starting device and of the caption under it (T5)', () => {
    const problems: string[] = [];
    for (const id of HOUSES) {
      const level = levelOf(id);
      const plan = floorPlanOf(id);
      if (plan === undefined) throw new Error(`${id} has no plan`);
      const statuses = computeStatus(level.startLab);

      for (const room of plan.rooms) {
        const text = longestName(room.name);
        const box = nameBox(room, text);

        // A name that does not fit between the two insets of its room runs out of it.
        if (box.width > room.rect.width - ROOM_NAME_INSET * 2) problems.push(`${id}/${room.id}: wide`);

        for (const device of level.startLab.devices) {
          const caption = captionOf(device.name, statuses[device.id]?.ip ?? null);
          if (overlaps(box, iconBox(device))) problems.push(`${id}/${room.id}: icon ${device.name}`);
          for (const text of captionBoxes(device, caption)) {
            if (overlaps(box, text)) problems.push(`${id}/${room.id}: caption ${device.name}`);
          }
        }
      }
    }
    expect(problems, 'T5').toEqual([]);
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
