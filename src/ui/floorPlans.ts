import type { LevelId } from '../domain/levels';
import type { UiKey } from '../i18n/types';

/**
 * The decorations of a project level (D85, S104, S106): interface data and nothing else.
 *
 * A plan is what the canvas draws behind the devices to show the house the student is wiring —
 * the rooms with their names and a few simple pieces of furniture. It takes no part in the
 * simulation: it changes no coverage, it is not part of the `Lab`, it is not saved and it does
 * not travel in a case, so `labSchema`, `case.ts` and storage stay as they are. The walls that
 * would attenuate the WiFi are a later PR, on purpose (S106).
 *
 * The three houses of S109 are the only levels with a plan; a level without one draws no layer at
 * all, which is what leaves the seventeen classic challenges exactly as they were.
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

/** One room of the plan: where it is and what it is called. */
export interface FloorPlanRoom {
  /** Stable id of the room inside its plan, used as the key of the shapes that draw it. */
  id: string;
  rect: FloorPlanRect;
  name: RoomNameKey;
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
 * The plans, by level (D85, S109). Only the three houses of «Proyectos» have one; the seventeen
 * classic challenges keep drawing a bare canvas exactly as before, and `floorPlanOf` answers
 * `undefined` for all of them.
 *
 * The plans are drawn under the devices, so the coordinates follow the rooms those devices stand
 * in (`src/domain/levels.ts` writes them with the distances of each lesson): the TV of every house
 * is in its living room, the desktops in the study or the office, the beds in the bedrooms, the
 * trees in the garden. Nothing here is measured by the simulation, so walls are only a drawing
 * (S106).
 */
const FLOOR_PLANS: Readonly<Partial<Record<LevelId, FloorPlan>>> = {
  // 18 «El piso de estudiantes»: three rooms on the top row, the two bedrooms and the bathroom
  // under them. The router stands in the hall, between the kitchen and the living room.
  'el-piso-de-estudiantes': {
    rooms: [
      { id: 'kitchen', name: 'room.cocina', rect: { x: 40, y: 120, width: 400, height: 350 } },
      { id: 'hall', name: 'room.entrada', rect: { x: 460, y: 120, width: 300, height: 350 } },
      { id: 'living', name: 'room.salon', rect: { x: 780, y: 120, width: 420, height: 350 } },
      { id: 'bedroom-front', name: 'room.dormitorio', rect: { x: 40, y: 490, width: 480, height: 280 } },
      { id: 'bathroom', name: 'room.bano', rect: { x: 540, y: 490, width: 180, height: 280 } },
      { id: 'bedroom-back', name: 'room.dormitorio', rect: { x: 740, y: 490, width: 460, height: 280 } },
    ],
    furniture: [
      // The living room: the sofa facing the smart TV, and a low table.
      { kind: 'sofa', rect: { x: 800, y: 140, width: 260, height: 60 } },
      { kind: 'table', rect: { x: 1060, y: 210, width: 110, height: 110 } },
      // The kitchen: the wall counter and the table the phone stands on.
      { kind: 'counter', rect: { x: 60, y: 140, width: 340, height: 70 } },
      { kind: 'table', rect: { x: 100, y: 380, width: 140, height: 70 } },
      // The hall: the small table where the fibre arrives.
      { kind: 'table', rect: { x: 640, y: 150, width: 100, height: 70 } },
      // Both bedrooms: a bed and a desk each, plus the bathtub of the bathroom.
      { kind: 'bed', rect: { x: 60, y: 540, width: 160, height: 180 } },
      { kind: 'desk', rect: { x: 260, y: 660, width: 140, height: 70 } },
      { kind: 'bed', rect: { x: 980, y: 540, width: 170, height: 180 } },
      { kind: 'desk', rect: { x: 760, y: 660, width: 150, height: 70 } },
      { kind: 'bathtub', rect: { x: 560, y: 540, width: 140, height: 180 } },
    ],
  },
  // 19 «La casa familiar»: the kitchen, the living room and the bathroom above, the back bedroom
  // and the study below. The router, the TV and the console share the living room.
  'la-casa-familiar': {
    rooms: [
      { id: 'kitchen', name: 'room.cocina', rect: { x: 40, y: 120, width: 340, height: 340 } },
      { id: 'living', name: 'room.salon', rect: { x: 400, y: 120, width: 560, height: 340 } },
      { id: 'bathroom', name: 'room.bano', rect: { x: 980, y: 120, width: 220, height: 340 } },
      { id: 'bedroom', name: 'room.dormitorio', rect: { x: 40, y: 480, width: 560, height: 290 } },
      { id: 'study', name: 'room.estudio', rect: { x: 620, y: 480, width: 580, height: 290 } },
    ],
    furniture: [
      // The kitchen, with its counter and its table.
      { kind: 'counter', rect: { x: 60, y: 140, width: 300, height: 70 } },
      { kind: 'table', rect: { x: 120, y: 340, width: 120, height: 90 } },
      // The living room: the sofa facing the smart TV, with the console beside it.
      { kind: 'sofa', rect: { x: 420, y: 140, width: 240, height: 70 } },
      { kind: 'table', rect: { x: 430, y: 330, width: 120, height: 110 } },
      // The bathroom, with its bathtub.
      { kind: 'bathtub', rect: { x: 1000, y: 140, width: 140, height: 180 } },
      // The back bedroom: the bed and the desk of the laptop and the phone.
      { kind: 'bed', rect: { x: 40, y: 520, width: 150, height: 200 } },
      { kind: 'desk', rect: { x: 240, y: 680, width: 140, height: 70 } },
      // The study: one desk per PC and the table of the printer.
      { kind: 'desk', rect: { x: 880, y: 520, width: 200, height: 70 } },
      { kind: 'desk', rect: { x: 1020, y: 520, width: 160, height: 70 } },
      { kind: 'table', rect: { x: 680, y: 660, width: 140, height: 60 } },
    ],
  },
  // 20 «La casa con oficina»: living room, kitchen and office on the top row; the two bedrooms and
  // the garden below. The garden phone is the one client the plan leaves out of reach.
  'la-casa-con-oficina': {
    rooms: [
      { id: 'living', name: 'room.salon', rect: { x: 40, y: 120, width: 380, height: 340 } },
      { id: 'kitchen', name: 'room.cocina', rect: { x: 420, y: 120, width: 220, height: 340 } },
      { id: 'office', name: 'room.oficina', rect: { x: 640, y: 120, width: 560, height: 340 } },
      { id: 'bedroom-office', name: 'room.dormitorio', rect: { x: 40, y: 480, width: 360, height: 290 } },
      { id: 'bedroom-back', name: 'room.dormitorio', rect: { x: 420, y: 480, width: 360, height: 290 } },
      { id: 'garden', name: 'room.jardin', rect: { x: 800, y: 480, width: 400, height: 290 } },
    ],
    furniture: [
      // The kitchen and the living room, with the sofa and the smart TV.
      { kind: 'counter', rect: { x: 440, y: 140, width: 180, height: 70 } },
      { kind: 'table', rect: { x: 460, y: 320, width: 140, height: 100 } },
      { kind: 'sofa', rect: { x: 160, y: 140, width: 200, height: 60 } },
      // The office: one desk per PC and the table of the printer.
      { kind: 'desk', rect: { x: 660, y: 250, width: 480, height: 70 } },
      { kind: 'desk', rect: { x: 660, y: 360, width: 300, height: 70 } },
      // Both bedrooms, with their bed and their desk.
      { kind: 'bed', rect: { x: 60, y: 560, width: 150, height: 180 } },
      { kind: 'desk', rect: { x: 240, y: 660, width: 140, height: 70 } },
      { kind: 'bed', rect: { x: 440, y: 560, width: 150, height: 180 } },
      { kind: 'desk', rect: { x: 620, y: 660, width: 140, height: 70 } },
      // The garden: two trees.
      { kind: 'tree', rect: { x: 820, y: 520, width: 90, height: 90 } },
      { kind: 'tree', rect: { x: 940, y: 680, width: 80, height: 80 } },
    ],
  },
};

/** The plan of a level, or `undefined` when that level is played on a bare canvas (D85). */
export function floorPlanOf(levelId: LevelId): FloorPlan | undefined {
  return FLOOR_PLANS[levelId];
}
