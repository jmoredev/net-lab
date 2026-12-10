import type { LevelId } from '../domain/levels';
import type { UiKey } from '../i18n/types';

/**
 * The decorative plan of a project level (D85, S104, D105, S106): interface data and nothing else.
 *
 * A plan is what the canvas draws behind the devices to show the house the student is wiring —
 * the rooms with their names and a few simple pieces of furniture. It takes no part in the
 * simulation: it changes no coverage, it is not part of the `Lab`, it is not saved and it does not
 * travel in a case, so `labSchema`, `case.ts` and storage stay as they are.
 *
 * The rooms are the spaces between the walls the lab carries (D107): the walls of the five houses
 * live in `src/domain/levels.ts`, they weaken the WiFi per band (D103) and the canvas draws them
 * over this layer (D105). A room of a plan is therefore exactly one of those spaces, which is why
 * the rectangles below share their edges with the segments of `FLAT_WALLS`, `FAMILY_WALLS`,
 * `OFFICE_WALLS`, `GRANDPARENTS_WALLS` and `SHARED_FLAT_WALLS`: a door is a gap in a wall, never a
 * room of its own.
 *
 * The five houses of S109 and D109 are the only levels with a plan; a level without one draws no
 * layer at all, which is what leaves the seventeen classic challenges exactly as they were.
 */

/** A rectangle of the canvas, in the viewBox units every other layer of the canvas uses. */
export interface FloorPlanRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The name of a room, as a key of the catalogue: the plan carries the key and the catalogue
 * writes the word, so no room is called anything in a literal (D85, D22).
 */
export type RoomNameKey = Extract<UiKey, `room.${string}`>;

/** The simple shapes a plan may place. They are drawings, not devices: nothing connects to them. */
export type FurnitureKind = 'sofa' | 'bed' | 'table' | 'desk' | 'counter' | 'bathtub' | 'tree';

/**
 * The corner of a room its name is written in (T5 of S125). The name starts at the top-left corner
 * by default, which is what every room did before the fixed devices of the houses hid a few of
 * them, and a plan moves a name to another corner only when a device stands on the first one.
 */
export type RoomNameCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** Where the name of a room is written, in viewBox units, and how it is anchored there. */
export interface RoomNamePlacement {
  x: number;
  y: number;
  textAnchor: 'start' | 'end';
}

/** Where the name of a room starts inside it, and how big it is, in viewBox units. */
export const ROOM_NAME_INSET = 18;
export const ROOM_NAME_FONT = 20;

/** One room of the plan: where it is and what it is called. */
export interface FloorPlanRoom {
  /** Stable id of the room inside its plan, used as the key of the shapes that draw it. */
  id: string;
  rect: FloorPlanRect;
  name: RoomNameKey;
  /** The corner of the room its name sits in (T5 of S125); the top-left one when it says nothing. */
  nameCorner?: RoomNameCorner;
}

/** One piece of furniture: a kind and the box it occupies. */
export interface FloorPlanFurniture {
  kind: FurnitureKind;
  rect: FloorPlanRect;
}

/** The decorative plan of one level: its rooms and its furniture, both drawn in this order. */
export interface FloorPlan {
  rooms: readonly FloorPlanRoom[];
  furniture: readonly FloorPlanFurniture[];
}

/**
 * The plans, by level (D85, S109, D107, D109). Only the five houses of «Proyectos» have one; the
 * seventeen classic challenges keep drawing a bare canvas exactly as before, and `floorPlanOf`
 * answers `undefined` for all of them.
 *
 * The plans are drawn under the devices, so the coordinates follow the walls of the lab and the
 * rooms those devices stand in (`src/domain/levels.ts` writes them with the distances of each
 * lesson): the TV of every house is in its living room, the desktops in the study or the office,
 * the beds in the bedrooms, the trees in the garden. Every device of a start lab stands inside one
 * of these rectangles, and the router of each house stands in the hall, the corridor the plan
 * gives it.
 */
const FLOOR_PLANS: Readonly<Partial<Record<LevelId, FloorPlan>>> = {
  // 18 «El piso de estudiantes»: the kitchen and the living room above, the hall across the
  // middle, and the two bedrooms with the bathroom below. The router stands in the hall, between
  // the doors of the kitchen and the living room.
  'el-piso-de-estudiantes': {
    rooms: [
      { id: 'kitchen', name: 'room.cocina', rect: { x: 24, y: 104, width: 446, height: 276 } },
      { id: 'living', name: 'room.salon', rect: { x: 470, y: 104, width: 746, height: 276 } },
      { id: 'hall', name: 'room.entrada', rect: { x: 24, y: 380, width: 1192, height: 160 } },
      { id: 'bedroom-front', name: 'room.dormitorio', rect: { x: 24, y: 540, width: 446, height: 236 } },
      { id: 'bathroom', name: 'room.bano', rect: { x: 470, y: 540, width: 220, height: 236 } },
      { id: 'bedroom-back', name: 'room.dormitorio', rect: { x: 690, y: 540, width: 526, height: 236 } },
    ],
    furniture: [
      // The living room: the sofa facing the smart TV, and a low table.
      { kind: 'sofa', rect: { x: 500, y: 140, width: 260, height: 60 } },
      { kind: 'table', rect: { x: 620, y: 200, width: 110, height: 110 } },
      // The kitchen: the wall counter and the table of the phone.
      { kind: 'counter', rect: { x: 40, y: 120, width: 340, height: 70 } },
      { kind: 'table', rect: { x: 120, y: 270, width: 140, height: 70 } },
      // The hall: the small table where the fibre arrives.
      { kind: 'table', rect: { x: 700, y: 440, width: 100, height: 70 } },
      // The two bedrooms with their bed and their desk, and the bathtub of the bathroom.
      { kind: 'bed', rect: { x: 40, y: 560, width: 150, height: 190 } },
      { kind: 'desk', rect: { x: 200, y: 700, width: 140, height: 60 } },
      { kind: 'bed', rect: { x: 1040, y: 560, width: 150, height: 180 } },
      { kind: 'desk', rect: { x: 720, y: 690, width: 150, height: 70 } },
      { kind: 'bathtub', rect: { x: 500, y: 560, width: 140, height: 180 } },
    ],
  },
  // 19 «La casa familiar»: the kitchen, the living room and the bathroom above, the hall across
  // the middle, and the back bedroom and the study below. The router, the TV and the console
  // share the living room.
  'la-casa-familiar': {
    rooms: [
      { id: 'kitchen', name: 'room.cocina', rect: { x: 24, y: 104, width: 396, height: 276 } },
      { id: 'living', name: 'room.salon', rect: { x: 420, y: 104, width: 520, height: 276 } },
      { id: 'bathroom', name: 'room.bano', rect: { x: 940, y: 104, width: 276, height: 276 } },
      { id: 'hall', name: 'room.entrada', rect: { x: 24, y: 380, width: 1192, height: 160 } },
      { id: 'bedroom', name: 'room.dormitorio', rect: { x: 24, y: 540, width: 596, height: 236 } },
      { id: 'study', name: 'room.estudio', rect: { x: 620, y: 540, width: 596, height: 236 } },
    ],
    furniture: [
      // The kitchen, with its counter and its table.
      { kind: 'counter', rect: { x: 40, y: 120, width: 300, height: 70 } },
      { kind: 'table', rect: { x: 120, y: 270, width: 120, height: 90 } },
      // The living room: the sofa facing the smart TV, and the table of the console.
      { kind: 'sofa', rect: { x: 440, y: 120, width: 240, height: 60 } },
      { kind: 'table', rect: { x: 500, y: 300, width: 120, height: 80 } },
      // The bathroom, with its bathtub.
      { kind: 'bathtub', rect: { x: 960, y: 120, width: 140, height: 180 } },
      // The back bedroom: the bed, and the desk of the laptop and the phone.
      { kind: 'bed', rect: { x: 40, y: 560, width: 150, height: 190 } },
      { kind: 'desk', rect: { x: 360, y: 680, width: 140, height: 70 } },
      // The study: one desk per PC and the table of the printer.
      { kind: 'desk', rect: { x: 960, y: 660, width: 220, height: 70 } },
      { kind: 'table', rect: { x: 680, y: 700, width: 140, height: 60 } },
    ],
  },
  // 20 «La casa con oficina»: the living room, the office and the kitchen above, the hall across
  // the middle, and the two bedrooms and the garden below. The garden phone is the one client the
  // plan leaves out of reach of the router.
  'la-casa-con-oficina': {
    rooms: [
      { id: 'living', name: 'room.salon', rect: { x: 40, y: 90, width: 640, height: 270 } },
      // T5 of S125: the printer of the room stands on the top-left corner and the PC-1 stood on the
      // top-right one, so «Oficina» writes itself at the top-right corner, under the row of the
      // PCs (the room's own move in `levels.ts` clears it).
      { id: 'office', name: 'room.oficina', rect: { x: 680, y: 90, width: 300, height: 270 }, nameCorner: 'top-right' },
      // T5 of S125: the Internet node keeps the top-right corner of the canvas, over the top-right
      // corner of the kitchen, so «Cocina» writes itself at the bottom-left one.
      { id: 'kitchen', name: 'room.cocina', rect: { x: 980, y: 90, width: 180, height: 270 }, nameCorner: 'bottom-left' },
      // T5 of S125: the caption of the console of the living room ends inside the top-left corner
      // of the hall, which keeps its name at the top-right one.
      { id: 'hall', name: 'room.entrada', rect: { x: 40, y: 360, width: 1120, height: 160 }, nameCorner: 'top-right' },
      { id: 'bedroom-office', name: 'room.dormitorio', rect: { x: 40, y: 520, width: 360, height: 250 } },
      { id: 'bedroom-back', name: 'room.dormitorio', rect: { x: 400, y: 520, width: 300, height: 250 } },
      { id: 'garden', name: 'room.jardin', rect: { x: 700, y: 520, width: 460, height: 250 } },
    ],
    furniture: [
      // The living room, with the sofa and the smart TV.
      { kind: 'sofa', rect: { x: 240, y: 110, width: 220, height: 60 } },
      { kind: 'table', rect: { x: 300, y: 240, width: 120, height: 90 } },
      // The kitchen, with its counter and its table.
      { kind: 'counter', rect: { x: 1000, y: 100, width: 140, height: 70 } },
      { kind: 'table', rect: { x: 1000, y: 260, width: 120, height: 70 } },
      // The office: the long desk of the three PCs, between the two rows of devices.
      { kind: 'desk', rect: { x: 690, y: 200, width: 230, height: 35 } },
      // The hall: the small table where the fibre arrives.
      { kind: 'table', rect: { x: 520, y: 430, width: 90, height: 70 } },
      // Both bedrooms, with their bed and their desk.
      { kind: 'bed', rect: { x: 60, y: 660, width: 150, height: 110 } },
      { kind: 'desk', rect: { x: 200, y: 660, width: 140, height: 70 } },
      { kind: 'bed', rect: { x: 420, y: 660, width: 150, height: 110 } },
      { kind: 'desk', rect: { x: 580, y: 690, width: 110, height: 70 } },
      // The garden: two trees.
      { kind: 'tree', rect: { x: 740, y: 560, width: 90, height: 90 } },
      { kind: 'tree', rect: { x: 1020, y: 620, width: 80, height: 80 } },
    ],
  },
  // 21 «La casa de los abuelos» (D109, D111): a long house with the row of rooms above and the
  // corridor across the middle. The living room, with the fibre and the router, is at the left
  // end; the kitchen follows it and the far bedroom closes the row. The bottom row holds the guest
  // room and the utility room, which the plan draws without devices. The guest room is not a
  // second «Dormitorio» (T4 of S125): the lesson sends the student to the bedroom of the top row,
  // so the empty room of the bottom row has a word of its own.
  'la-casa-de-los-abuelos': {
    rooms: [
      { id: 'living', name: 'room.salon', rect: { x: 24, y: 104, width: 256, height: 256 } },
      // T5 of S125: the printer of the far bedroom stands on the top-left corner of the kitchen, so
      // «Cocina» writes itself at the bottom-left one.
      { id: 'kitchen', name: 'room.cocina', rect: { x: 280, y: 104, width: 160, height: 256 }, nameCorner: 'bottom-left' },
      { id: 'bedroom', name: 'room.dormitorio', rect: { x: 440, y: 104, width: 320, height: 256 } },
      { id: 'bathroom', name: 'room.bano', rect: { x: 760, y: 104, width: 456, height: 256 } },
      { id: 'corridor', name: 'room.pasillo', rect: { x: 24, y: 360, width: 1192, height: 160 } },
      { id: 'guest-room', name: 'room.invitados', rect: { x: 24, y: 520, width: 596, height: 256 } },
      { id: 'utility', name: 'room.galeria', rect: { x: 620, y: 520, width: 596, height: 256 } },
    ],
    furniture: [
      // The living room: the sofa facing the smart TV, clear of the router and of its caption.
      // (T4 of S125.)
      { kind: 'sofa', rect: { x: 176, y: 250, width: 100, height: 55 } },
      // The kitchen: the counter and the table.
      { kind: 'counter', rect: { x: 290, y: 212, width: 140, height: 50 } },
      { kind: 'table', rect: { x: 300, y: 282, width: 100, height: 60 } },
      // The far bedroom: the bed, and the desk of the laptop and the phone.
      { kind: 'bed', rect: { x: 470, y: 112, width: 150, height: 96 } },
      { kind: 'desk', rect: { x: 560, y: 300, width: 110, height: 50 } },
      // The bathroom, with its bathtub and its counter.
      { kind: 'bathtub', rect: { x: 790, y: 120, width: 170, height: 190 } },
      { kind: 'counter', rect: { x: 1000, y: 120, width: 180, height: 70 } },
      // The corridor, with the small table of the telephone.
      { kind: 'table', rect: { x: 520, y: 410, width: 110, height: 70 } },
      // The guest room: the bed and the desk.
      { kind: 'bed', rect: { x: 60, y: 560, width: 150, height: 190 } },
      { kind: 'desk', rect: { x: 250, y: 660, width: 140, height: 70 } },
      // The utility room: the long counter and its table.
      { kind: 'counter', rect: { x: 660, y: 560, width: 300, height: 70 } },
      { kind: 'table', rect: { x: 1020, y: 620, width: 120, height: 80 } },
    ],
  },
  // 22 «El piso compartido grande» (D109, D112): the big living room on the left, with the five
  // computers of the flatmates, the smart TV and the shared printer, the kitchen below it and the
  // three bedrooms in the right column, each one with its bed. The router stands in the living
  // room and the switch the lesson asks for is dropped next to it.
  'el-piso-compartido': {
    rooms: [
      // T5 of S125: the three computers of the top row sit on the top-left corner of the living
      // room, so «Salón» writes itself at the bottom-left one, behind the sofa.
      { id: 'living', name: 'room.salon', rect: { x: 260, y: 200, width: 500, height: 360 }, nameCorner: 'bottom-left' },
      { id: 'kitchen', name: 'room.cocina', rect: { x: 260, y: 560, width: 500, height: 140 } },
      { id: 'bedroom-front', name: 'room.dormitorio', rect: { x: 760, y: 200, width: 260, height: 180 } },
      // T5 of S125: the laptop of this room takes the top-left corner, so its name goes right.
      { id: 'bedroom-middle', name: 'room.dormitorio', rect: { x: 760, y: 380, width: 260, height: 140 }, nameCorner: 'top-right' },
      // T5 of S125: the caption of that laptop ends over the top-left corner of this room, so its
      // name goes right as well.
      { id: 'bedroom-back', name: 'room.dormitorio', rect: { x: 760, y: 520, width: 260, height: 180 }, nameCorner: 'top-right' },
    ],
    furniture: [
      // The living room: the long desk of the five computers, the sofa facing the smart TV and the
      // low table of the flatmates.
      { kind: 'desk', rect: { x: 270, y: 312, width: 344, height: 24 } },
      { kind: 'sofa', rect: { x: 270, y: 470, width: 180, height: 60 } },
      { kind: 'table', rect: { x: 470, y: 470, width: 100, height: 70 } },
      // The kitchen: the wall counter and the table.
      { kind: 'counter', rect: { x: 270, y: 570, width: 300, height: 50 } },
      { kind: 'table', rect: { x: 600, y: 580, width: 120, height: 70 } },
      // A bed in each of the three bedrooms.
      { kind: 'bed', rect: { x: 880, y: 210, width: 120, height: 150 } },
      { kind: 'bed', rect: { x: 880, y: 390, width: 120, height: 120 } },
      { kind: 'bed', rect: { x: 880, y: 530, width: 120, height: 80 } },
    ],
  },
};

/** The plan of a level, or `undefined` when that level is played on a bare canvas (D85). */
export function floorPlanOf(levelId: LevelId): FloorPlan | undefined {
  return FLOOR_PLANS[levelId];
}

/**
 * Where the name of a room is written (T5 of S125): a corner of the rectangle, `ROOM_NAME_INSET`
 * units from its two edges, with the same inset the plan has always used at the top-left one.
 *
 * The canvas draws the names under the devices, so a fixed device standing on a corner hides the
 * word of the room; a plan moves only the names a device would cover, and the corner a room does
 * not name is the top-left one, exactly as every name was drawn before.
 */
export function roomNamePosition(room: FloorPlanRoom): RoomNamePlacement {
  const corner = room.nameCorner ?? 'top-left';
  const right = corner === 'top-right' || corner === 'bottom-right';
  const bottom = corner === 'bottom-left' || corner === 'bottom-right';
  return {
    x: right ? room.rect.x + room.rect.width - ROOM_NAME_INSET : room.rect.x + ROOM_NAME_INSET,
    // The `y` of a `<text>` is its baseline, so the top of the word sits one font below it.
    y: bottom
      ? room.rect.y + room.rect.height - ROOM_NAME_INSET
      : room.rect.y + ROOM_NAME_INSET + ROOM_NAME_FONT,
    textAnchor: right ? 'end' : 'start',
  };
}
