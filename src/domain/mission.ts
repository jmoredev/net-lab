import type { WifiBand } from './coverage';
import { getDevice, INTERNET_ID } from './lab';
import { evaluateGoals, isLevelComplete, starsFor, type MaterialLimit, type Stars } from './levels';
import { deviceRoom, missingSocketBetween, roomSockets, roomsOf } from './rooms';
import {
  CAPABILITIES,
  type Device,
  type DeviceKind,
  type Lab,
  type PlacedDeviceKind,
  type PlacedVia,
} from './types';

/**
 * The mission of a teacher's case (S136–S139, D128): the goals the case asks the student to make
 * true, the optional goals of «buen diseño» that rate the last two stars, the optional cap of
 * material and the devices the teacher locks in place.
 *
 * A mission has no model of its own: its goals are the goals of `levels.ts`, evaluated by
 * `evaluateGoals`, and its stars come from the same `starsFor` that rates a project (D129). That
 * is why a mission needs neither a new mutation nor a second reading of the lab, and why the
 * panel of the student can show a mission with the pieces it already shows for a level.
 *
 * Of the nine goal kinds a level may ask, a mission carries the five of S138 — the ones a teacher
 * can put together in a dialog without designing a lab by hand.
 */

/** The five goal kinds the builder of S138 offers. */
export type MissionBuilderGoalKind =
  | 'online'
  | 'wired-online'
  | 'band-is'
  | 'manual-online'
  | 'device-named';

/** The goal kinds of a mission: the five of S138 and the placement goal of D145. */
export type MissionGoalKind = MissionBuilderGoalKind | 'placed';

/**
 * A goal of a mission, exactly the shape of the level goal of the same kind: a goal names a device
 * by its id, like every goal of the domain, and it is the payload that turns that id into the
 * index of `dispositivos` and back (D128).
 */
export type MissionGoal =
  | { kind: 'online'; deviceId: string }
  | { kind: 'wired-online'; deviceId: string }
  | { kind: 'band-is'; deviceId: string; band: WifiBand }
  | { kind: 'manual-online'; deviceId: string }
  | { kind: 'device-named'; deviceId: string; name: string }
  | { kind: 'placed'; deviceKind: PlacedDeviceKind; roomId: string; via: PlacedVia; count: number };

/**
 * The mission of a case (D128). `lockedIds` is the third of the extras of S139: the devices of the
 * payload the student may configure but not move or delete, like the ones of a project (D84).
 *
 * A mission always asks for at least one goal (D133): the design goals, the material and the
 * locked devices only exist on top of a mission, so the writer of a case is expected to hand over
 * `null` instead of an empty mission, and a mission with no goal is refused with
 * `esquema-invalido` rather than written down as nothing.
 */
export interface Mission {
  goals: MissionGoal[];
  designGoals: MissionGoal[];
  materialLimit?: MaterialLimit;
  lockedIds: string[];
}

/** How many goals a mission may ask (D128), so a case payload stays small and readable. */
export const MAX_MISSION_GOALS = 12;

/** How many goals of «buen diseño» a mission may ask (D128). */
export const MAX_MISSION_DESIGN_GOALS = 6;

/**
 * The cap of each kind of material of a mission (D128): an integer from zero to twenty switches
 * or repeaters. Twenty is the number of user devices the payload admits at all (S47), so no cap
 * can ask for more material than the lab can hold.
 */
export const MIN_MISSION_MATERIAL = 0;
export const MAX_MISSION_MATERIAL = 20;

/** The five kinds, in the order the dialog offers them (S138). */
export const MISSION_GOAL_KINDS: readonly MissionBuilderGoalKind[] = [
  'online',
  'wired-online',
  'band-is',
  'manual-online',
  'device-named',
];

/**
 * Whether that string is one of the five kinds of S138. `decodeCase` asks it before it reads the
 * rest of a goal, so a payload with `router-network` in a mission is a schema failure and not a
 * goal of a level that slipped into a case.
 */
export function isMissionGoalKind(value: string): value is MissionGoalKind {
  return value === 'placed' || (MISSION_GOAL_KINDS as readonly string[]).includes(value);
}

/**
 * The devices a goal kind never accepts (D131): the Internet node — which has no entry in
 * `dispositivos` at all —, the router, the switches and the repeaters. The four client goals ask
 * about navigation or about the configuration of a client, so no infrastructure device can answer
 * them.
 */
const INFRASTRUCTURE_KINDS: readonly DeviceKind[] = ['internet', 'router', 'switch', 'repeater'];

/**
 * Whether a goal of that kind accepts that device (D131).
 *
 * The rule is read from `CAPABILITIES`, the one table that already says what a device has, so the
 * dialog and the codec can never disagree: `wired-online` asks for the Ethernet port, `band-is` for
 * the radio and `manual-online` for an address of its own. `device-named` is the exception and says
 * so: it accepts any device but the Internet node, because naming the router is exactly what the
 * level 10 challenge asks and what a teacher may want to keep as well.
 *
 * The flags of the device on screen are not read on purpose: D131 is about the kind of device, so
 * a laptop whose radio is switched off still admits a `band-is` goal, which the student then has to
 * make true again.
 */
export function goalAcceptsDevice(kind: MissionGoalKind, device: Device): boolean {
  if (kind === 'placed') return false;
  if (kind === 'device-named') return device.kind !== 'internet';
  if (INFRASTRUCTURE_KINDS.includes(device.kind)) return false;

  const capabilities = CAPABILITIES[device.kind];
  if (kind === 'online') return true;
  if (kind === 'wired-online') return capabilities.ports.includes('eth');
  if (kind === 'band-is') return capabilities.wifi;
  return capabilities.addressable;
}

/**
 * The devices of the lab that the dialog may offer for a goal of that kind (D131, D133), in the
 * order they were added. It is `goalAcceptsDevice` read over a lab, so the two can never drift.
 */
export function eligibleDevicesFor(kind: MissionGoalKind, lab: Lab): Device[] {
  return lab.devices.filter((device) => goalAcceptsDevice(kind, device));
}

/**
 * Whether the student has done everything the mission asks (D129): the same question
 * `isLevelComplete` answers for a level, over the same `evaluateGoals`, so a mission with no goal
 * is never complete — which is also why such a mission is never written (D133).
 */
export function missionIsComplete(mission: Mission, lab: Lab): boolean {
  return isLevelComplete(evaluateGoals(lab, mission.goals));
}

/**
 * The stars of a mission against the lab on screen (S139, D129): the same three steps a project
 * rates, computed by the same `starsFor` that rates a level, so the two can never disagree.
 *
 * `startingIds` are the devices the teacher handed over with the case: the material the student is
 * counted for is what is not one of them, exactly as a project counts only what is not in its
 * `startLab` (D92).
 */
export function missionStars(mission: Mission, lab: Lab, startingIds: readonly string[]): Stars {
  return starsFor(mission, lab, startingIds);
}

/**
 * What the rule of the wall sockets says about one goal of a mission (S142, D137).
 *
 * `ok` means «the wall-socket rule has no objection», which is not the same as «a goal the lab can
 * satisfy»: it is also the answer when the rule has nothing to judge at all, as it does in a lab
 * with no rooms, in a lab with no router or no Internet node, and in a goal whose device the lab
 * does not have. `needs-move` is a goal the rule refuses but a move of a device could still fix;
 * `impossible` a goal it refuses with every device involved fixed. A socket refusal carries the id of the
 * room — or `OUTSIDE_ROOMS` — that has no wall socket, and the dialog turns it into a name with
 * `roomName` (D120, D44); an `impossible` goal with `reason: 'unsupported-via'` is a placement
 * goal whose client kind cannot use its condition at all (R3-001).
 */
export type GoalFeasibility =
  | { status: 'ok' }
  | { status: 'needs-move' | 'impossible'; room: string }
  | { status: 'impossible'; reason: 'unsupported-via' };

/** The answer of a goal there is nothing to object to. */
const FEASIBLE: GoalFeasibility = { status: 'ok' };

/**
 * Whether a placement goal of that client kind may ask for that condition (R3-001, D145): the
 * same `CAPABILITIES` table `goalAcceptsDevice` reads. A wired condition needs an Ethernet port,
 * a WiFi condition needs a radio, and reaching the Internet needs one of the two links.
 */
export function placedViaSupported(deviceKind: PlacedDeviceKind, via: PlacedVia): boolean {
  const capabilities = CAPABILITIES[deviceKind];
  if (via === 'wired') return capabilities.ports.includes('eth');
  if (via === 'wifi' || via === '5ghz') return capabilities.wifi;
  return capabilities.wifi || capabilities.ports.includes('eth');
}

/**
 * Whether a goal can be met at all, read with the rule of the wall sockets (S142, D137, D120).
 *
 * A goal is judged against the plan of the lab and the devices the teacher fixed, never against
 * the goal itself, and the answer is the room that would have to be fixed:
 *
 * - A lab with no rooms gives `ok`: the classic challenges and the free lab have no plan, and their
 *   cables cross no wall (D117). So does a lab with no router or no Internet node, because there is
 *   then nothing the rule can judge, and a goal whose device the lab does not have, which is the
 *   case of a goal left over from a deleted device (the note of T2).
 * - `device-named` gives `ok`: naming a device needs no Internet (D137).
 * - Every goal that reaches the Internet needs the router's room to have a socket, because the
 *   fibre enters the house by the socket of that room (S132). The question is asked with
 *   `missingSocketBetween` and the Internet node, so the rule of the fibre has one source only.
 *   Only the router answers for that socket: no move of the goal device can put a socket in another
 *   room, so a fixed router is what makes such a goal impossible (R3-001).
 * - `wired-online`, and `online` or `manual-online` on a device whose kind has no radio, also need
 *   the cable between the device and the router: either both stand in the same room, or both rooms
 *   have a socket (D120). The radio of the device on screen is not read: what the rule asks about is
 *   the kind of device, exactly like `goalAcceptsDevice` reads `CAPABILITIES` (D131). A `band-is`
 *   goal never asks for that cable, and the coverage of the WiFi is not checked either: with
 *   repeaters almost anything has a fix (D137).
 *
 * A goal that fails is `impossible` when every device the failure involves is in `lockedIds`, and
 * `needs-move` otherwise, because the student could move the one that is free. Which devices those
 * are depends on what failed: the missing socket of the fibre is the socket of the router's room, so
 * only the router is involved and a fixed router is already `impossible`, while the cable of the
 * device to the router involves both ends (R3-001). The room of the answer is the one
 * `missingSocketBetween` blames, so the sentence of the dialog names the wall that is missing and
 * not just the goal.
 */
export function goalFeasibility(
  goal: MissionGoal,
  lab: Lab,
  lockedIds: readonly string[],
): GoalFeasibility {
  if (roomsOf(lab).length === 0) return FEASIBLE;
  if (goal.kind === 'device-named') return FEASIBLE;
  if (goal.kind === 'placed') return placedFeasibility(goal, lab, lockedIds);

  const device = getDevice(lab, goal.deviceId);
  if (device === undefined) return FEASIBLE;

  const router = lab.router === null ? undefined : getDevice(lab, lab.router.deviceId);
  const internet = getDevice(lab, INTERNET_ID);
  if (router === undefined || internet === undefined) return FEASIBLE;

  // S132: the fibre enters the house by the socket of the room of the router, and no move of the
  // goal device can put a socket there: only the router is involved, so a fixed router is enough
  // (R3-001).
  const fibre = missingSocketBetween(lab, router, internet);
  if (fibre !== null) return verdict(fibre, [router.id], lockedIds);

  if (!needsCableToRouter(goal, device)) return FEASIBLE;

  // D120: the cable of the device to the router, through the socket of each room.
  const cable = missingSocketBetween(lab, device, router);
  if (cable !== null) return verdict(cable, [device.id, router.id], lockedIds);

  return FEASIBLE;
}

/**
 * What the wall-socket rule says about a placement goal (D145).
 *
 * The fibre enters through the socket of the room of the router, exactly as in the goals that reach
 * the Internet, so every placement goal needs that socket. A `wired` goal also needs a socket in
 * the target room, unless the target room is the one of the router (the cable never crosses a
 * wall). When the target room lacks its socket, the only device that could move to fix it is the
 * router — the placed device does not exist yet and the goal pins its room — so a locked router is
 * `impossible` and a free one is `needs-move`, naming the target room.
 */
function placedFeasibility(
  goal: Extract<MissionGoal, { kind: 'placed' }>,
  lab: Lab,
  lockedIds: readonly string[],
): GoalFeasibility {
  if (!placedViaSupported(goal.deviceKind, goal.via)) {
    return { status: 'impossible', reason: 'unsupported-via' };
  }

  const router = lab.router === null ? undefined : getDevice(lab, lab.router.deviceId);
  const internet = getDevice(lab, INTERNET_ID);
  if (router === undefined || internet === undefined) return FEASIBLE;

  const fibre = missingSocketBetween(lab, router, internet);
  if (fibre !== null) return verdict(fibre, [router.id], lockedIds);

  const needsCable = goal.via === 'wired' || !CAPABILITIES[goal.deviceKind].wifi;
  if (!needsCable) return FEASIBLE;
  if (!roomsOf(lab).some((room) => room.id === goal.roomId)) return FEASIBLE;
  if (deviceRoom(lab, router)?.id === goal.roomId) return FEASIBLE;
  if (roomSockets(lab, goal.roomId).length === 0) {
    return verdict(goal.roomId, [router.id], lockedIds);
  }
  return FEASIBLE;
}

/**
 * Whether the goal can only be met with a cable between the device and the router (D137):
 * `wired-online` always, and `online` or `manual-online` on a kind with no radio, like a desktop.
 */
function needsCableToRouter(goal: MissionGoal, device: Device): boolean {
  if (goal.kind === 'wired-online') return true;
  if (goal.kind === 'band-is') return false;
  return !CAPABILITIES[device.kind].wifi;
}

/** The verdict of a goal the rule refused: impossible only when no involved device can move. */
function verdict(
  room: string,
  involved: readonly string[],
  lockedIds: readonly string[],
): GoalFeasibility {
  return { status: involved.every((id) => lockedIds.includes(id)) ? 'impossible' : 'needs-move', room };
}
