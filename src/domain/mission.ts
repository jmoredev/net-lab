import type { WifiBand } from './coverage';
import { evaluateGoals, isLevelComplete, starsFor, type MaterialLimit, type Stars } from './levels';
import { CAPABILITIES, type Device, type DeviceKind, type Lab } from './types';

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

/** The five goal kinds of a mission (S138), a subset of the ones a level may ask. */
export type MissionGoalKind = 'online' | 'wired-online' | 'band-is' | 'manual-online' | 'device-named';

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
  | { kind: 'device-named'; deviceId: string; name: string };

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
export const MISSION_GOAL_KINDS: readonly MissionGoalKind[] = [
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
  return (MISSION_GOAL_KINDS as readonly string[]).includes(value);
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
