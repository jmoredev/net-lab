import { OUTSIDE_ROOMS } from '../domain/rooms';
import type { LevelId } from '../domain/levels';
import type { MessageParams } from '../domain/types';
import type { UiKey } from '../i18n/types';
import { floorPlanOf, type RoomNameKey } from './floorPlans';

/** D145: the catalogue key of the phrase «en la cocina» / "in the kitchen" of each room. */
const ROOM_PHRASE_KEYS: Record<RoomNameKey, UiKey> = {
  'room.entrada': 'placed.room.entrada',
  'room.salon': 'placed.room.salon',
  'room.cocina': 'placed.room.cocina',
  'room.dormitorio': 'placed.room.dormitorio',
  'room.estudio': 'placed.room.estudio',
  'room.oficina': 'placed.room.oficina',
  'room.bano': 'placed.room.bano',
  'room.jardin': 'placed.room.jardin',
  'room.pasillo': 'placed.room.pasillo',
  'room.galeria': 'placed.room.galeria',
  'room.invitados': 'placed.room.invitados',
};

/**
 * The name of a room, on screen (D120).
 *
 * A refusal of the domain travels as data: `cable-no-socket` carries the **id** of the room that
 * has no wall socket — or the sentinel of «outside every room» — and never a word, because the
 * domain may not read the catalogue of the language on screen (D44). The name of a room lives in
 * the plan of its level (`floorPlans.ts`, `room.*`), so this is the one place that turns that id
 * into the word the student reads: the panel and the banner both come here, and switching
 * language rewrites the sentence with the name of the other language.
 *
 * The fallbacks are the words the interface can always say: «esa habitación» / "that room" while
 * the plan of the house is not on screen — an imported case, a lab loaded in the free editor — and
 * «el exterior» / "the outside" for a device that stands outside every room (D119).
 */

/** The one function of the catalogue these helpers need, so they never build a sentence. */
type Translate = (key: UiKey, params?: MessageParams) => string;

/**
 * The name of a room: the word of the plan of its level, or a fallback that still reads as a
 * sentence.
 *
 * `levelId` is the level on screen, which is the only thing that knows the plan (`floorPlanOf`).
 * It is read, never copied: the plan belongs to `floorPlans.ts` and to another task of this
 * change.
 */
export function roomName(
  t: Translate,
  levelId: LevelId | null,
  roomId: string,
  plan: LevelId | null = null,
): string {
  if (roomId === OUTSIDE_ROOMS) return t('cables.outsideRooms');
  const planId = levelId ?? plan;
  const rooms = planId === null ? undefined : floorPlanOf(planId)?.rooms;
  const room = rooms?.find((candidate) => candidate.id === roomId);
  return room === undefined ? t('cables.unknownRoom') : t(room.name);
}

/**
 * The params of a domain message, with `room` written as its name (D120).
 *
 * Only a message that carries a room is touched, and a message that carries none keeps the very
 * object it arrived with, so no other sentence of the app changes by passing through here.
 */
/**
 * The phrase of a room inside a sentence (D145): «en la cocina» / "in the kitchen". It reads the
 * plan of the active level first, then the plan of the lab, and falls back to the unknown-room
 * phrase when neither knows the room.
 */
export function roomPhrase(
  t: Translate,
  levelId: LevelId | null,
  roomId: string,
  plan: LevelId | null = null,
): string {
  const planId = levelId ?? plan;
  const rooms = planId === null ? undefined : floorPlanOf(planId)?.rooms;
  const room = rooms?.find((candidate) => candidate.id === roomId);
  return room === undefined ? t('placed.room.unknown') : t(ROOM_PHRASE_KEYS[room.name]);
}

export function withRoomName(
  t: Translate,
  levelId: LevelId | null,
  params: MessageParams | undefined,
  plan: LevelId | null = null,
): MessageParams | undefined {
  if (params === undefined) return undefined;
  const room = params.room;
  if (typeof room !== 'string') return params;
  return { ...params, room: roomName(t, levelId, room, plan) };
}
