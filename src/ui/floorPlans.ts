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
 * The three houses that fill this map are T3; until then `floorPlanOf` answers nothing for every
 * level, and a level without a plan draws no layer at all.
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
 * The plans, by level (D85). Empty on purpose in this delivery: the houses of T3 fill it, one
 * entry per project level, and every other level — the seventeen classic challenges — keeps
 * drawing a bare canvas exactly as before.
 */
const FLOOR_PLANS: Readonly<Partial<Record<LevelId, FloorPlan>>> = {};

/** The plan of a level, or `undefined` when that level is played on a bare canvas (D85). */
export function floorPlanOf(levelId: LevelId): FloorPlan | undefined {
  return FLOOR_PLANS[levelId];
}
