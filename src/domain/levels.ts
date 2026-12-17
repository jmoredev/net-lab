import { computeStatus, effectiveMode } from './diagnostics';
import { wifiLinkFor, type WifiBand } from './coverage';
import { findHops } from './path';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  dhcpRangeIsValidFor,
  getDevice,
  moveDevice,
  setAddressing,
  setDhcpRange,
  setWifiEnabled,
  type Lab,
  type Result,
} from './lab';
import { isHostIp } from './subnet';
import { deviceRoom } from './rooms';
import {
  DEFAULT_DEVICE_NAMES,
  type Device,
  type DeviceKind,
  type DeviceNames,
  type PlacedDeviceKind,
  type PlacedVia,
  type Point,
  type Room,
  type Wall,
  type WallSocket,
} from './types';

/**
 * One thing a level asks the student to make true (S65, S73, D71). Two kinds cover reaching the
 * Internet — with DHCP and with a manual address put in by hand, which DHCP cannot satisfy on
 * purpose, because dodging the reasoning by switching back to automatic is not solving the
 * level. The next three ask for a concrete configuration: one exact address, the network of
 * the router with its DHCP range, and the name of a device (S73). All of them are questions the
 * domain already answers, so a goal needs no new model and no new mutation (S65).
 *
 * `stays-put` is the sixth, added by D71 for level 11: it asks that the devices the level placed
 * are still exactly where the level put them. It is a goal and not a pinned device, on purpose.
 * A pin would have to travel in the device and therefore in the saved lab and in the case payload
 * (D70 keeps the payload without new fields), and it would forbid the drag silently. A goal is
 * data of the level alone: the student keeps every control — dragging still works, and dragging
 * is exactly how the trick of «acércalo» is tried — while the panel says out loud, from the first
 * second, that the router and the phone have to stay where they are. The level teaches that a
 * repeater is the answer, instead of hiding the question.
 *
 * `band-is` is the seventh, added by D77 for level 13: it asks about the band a device navigates
 * on, not about its way out of the lab, because the laptop of that level already navigates when
 * it starts — on the slow band. The band is derived from the positions by `wifiLinkFor`, the same
 * answer the panel and the circles read (D65), so this goal needs neither a new model field nor a
 * new mutation either.
 *
 * `wifi-via` is the eighth, added by D82 after the native review of levels 12 and 15: it asks who
 * serves a device on the WiFi, again through `wifiLinkFor`. Level 12 names the router, so a cable
 * is not an answer, and level 15 names the repeater it already has, so a second one is not either.
 *
 * `wired-online` is the ninth, added by D90 for the design goals of «Proyectos» (S113): it asks
 * that a device navigates **and** that its way out of the lab starts with a cable, because latency
 * is what a cable is for. When the device is cabled and joined at once, the goal follows the path
 * the domain really uses — `findHops` to the Internet node, with the cables and the joins of the
 * same lab — so a device cabled straight to the router counts as wired even while joined, and one
 * whose cable takes more hops than its radio counts as wireless.
 */
export type Goal =
  | { kind: 'online'; deviceId: string }
  | { kind: 'manual-online'; deviceId: string }
  | { kind: 'address-is'; deviceId: string; ip: string; gateway: string }
  | { kind: 'router-network'; lanIp: string; dhcpStart: number; dhcpEnd: number }
  | { kind: 'device-named'; deviceId: string; name: string }
  | { kind: 'stays-put'; devices: readonly StaysPutDevice[] }
  | { kind: 'band-is'; deviceId: string; band: WifiBand }
  | { kind: 'wifi-via'; deviceId: string; emitterId: string }
  | { kind: 'wired-online'; deviceId: string }
  // D145: at least `count` clients of a kind whose centre is in a room and meet a condition.
  | {
      kind: 'placed';
      deviceKind: PlacedDeviceKind;
      roomId: string;
      via: PlacedVia;
      count: number;
    };

/**
 * One device a `stays-put` goal holds in place: which device, and the point the level wrote into
 * its start lab. The coordinates are the goal's own copy, so the goal keeps answering the same
 * thing even if the level data is never read again.
 */
export interface StaysPutDevice {
  deviceId: string;
  position: Point;
}

/**
 * The ids of the levels, in the order they were added: the eight of S72, the two of S74, the one
 * of D71, the six of D75, the three houses of D87, the house of the grandparents and the big shared
 * flat of D109.
 *
 * This tuple is the source of `LevelId`, and `Level.id` is typed with that union, so a level
 * whose id is not here does not compile. The selector's id→catalogue-key table is typed over
 * the same union, so a new level without keys fails to compile instead of rendering the raw key
 * (S71, R2-004). The data and this list are kept in step by construction and pinned by a test.
 */
export const LEVEL_IDS = [
  'enchufa-portatil',
  'falta-cable-internet',
  'wifi-sin-enganchar',
  'switch-del-aula',
  'ip-puesta-a-mano',
  'lio-de-cables',
  'monta-el-aula',
  'reparto-de-direcciones',
  'la-red-del-otro-aula',
  'el-aula-rotulada',
  // D71: the challenge of the repeater, added after the ten of S72 and S74, which keep their
  // number: the eleven levels are one walk and the new one is its last step.
  'el-movil-del-fondo',
  // D75: the six of S103, two of each tier, added at the end and in its order. The eleven that
  // were here before keep both their id and their number, and so does their stored progress.
  'la-wifi-apagada',
  'mas-rapido-en-5ghz',
  'dos-con-la-misma-ip',
  'el-repetidor-mal-puesto',
  'se-acabaron-las-direcciones',
  'la-casa-con-tres-averias',
  // D87 and S109: the three houses of «Proyectos», appended after the seventeen of the walk and
  // the only levels with `category` (D83). The seventeen before them keep their id and number.
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  // D109: the fourth house, the one of S125 with many walls and the router at one end. It is
  // appended after the three of S109, which keep their id and their number.
  'la-casa-de-los-abuelos',
  // D109 and D112: the fifth house, the big shared flat of S125, appended after the house of the
  // grandparents, which keeps its id and its number. The two new houses are the twenty-first and
  // the twenty-second levels (D116).
  'el-piso-compartido',
] as const;

/**
 * The twenty-two ids a level can have (S72, S74, D71, D75, D87, D109), as a union the compiler
 * checks.
 */
export type LevelId = (typeof LEVEL_IDS)[number];

/** Whether that string is the id of a level: an id nobody defines is not progress (S66). */
export function isLevelId(value: string): value is LevelId {
  return (LEVEL_IDS as readonly string[]).includes(value);
}

/**
 * How much a level asks for (S75). The tier is fixed by the requirements that complete it —
 * one cable, a whole classroom, a manual address — and never by its position in the order.
 */
export type LevelDifficulty = 'easy' | 'medium' | 'hard';

/** A level as the domain sees it: where it starts and what the student owes. */
export interface Level {
  id: LevelId;
  /** Visual suggestion only: it orders the selector and never locks anything (S67). */
  order: number;
  /** Declared for the badge of the selector and the panel; it never blocks anything (S75). */
  difficulty: LevelDifficulty;
  /**
   * D83: the levels of «Proyectos», whose devices the student may configure but not move (S104).
   * It is optional on purpose: a level without it is a classic challenge, so the seventeen
   * levels before this change are exactly as they were, and the difficulty — `easy`, `medium`,
   * `hard` — stays a field of every level, the projects included. The «Proyectos» filter of the
   * selector is the other reader of this field (T3).
   */
  category?: 'project';
  /** A regular `Lab`, built with the same mutators as the example: no new schema (S70). */
  startLab: Lab;
  /**
   * What the student owes to solve the level (S69, S111).
   */
  goals: Goal[];
  /**
   * D91: the goals of «buen diseño» of a project (S111, S113). They are optional and they are
   * evaluated by `evaluateGoals` like every other goal, but completing the level does not need
   * them: they are the second star (D92), never a wall. A classic challenge declares none (D89),
   * so its panel, its card and its progress stay exactly as they were.
   */
  designGoals?: Goal[];
  /**
   * D91: how many switches and repeaters the student may add without going over (S112). Also
   * optional and also a project's alone (D89): without it, there is no cap to exceed.
   */
  materialLimit?: MaterialLimit;
}

/**
 * D91: the material a project allows on top of what it hands over. The cables are not material
 * and are not counted anywhere (S112): only these two kinds of device are (D92).
 */
export interface MaterialLimit {
  switch: number;
  repeater: number;
}

/**
 * The devices of a level that cannot move (D84, S104): every device it hands over, the node of
 * the Internet and the router included, and nothing more — what the student adds keeps moving.
 *
 * The list is derived from the level and not stored in the lab, so `labSchema`, `case.ts` and
 * storage are untouched, and the ids it returns are the ones on screen: entering a level clones
 * its `startLab` and a clone keeps them. Outside a project level — and with no level at all —
 * the list is empty, which is what leaves the classic challenges exactly as they were.
 */
export function lockedDeviceIds(level: Level | null): string[] {
  if (level === null || level.category !== 'project') return [];
  return level.startLab.devices.map((device) => device.id);
}

/** The answer to one goal, in the order the level asked them (S69). */
export interface GoalState {
  goal: Goal;
  met: boolean;
}

/**
 * Answers every goal against the lab, without touching it. A goal naming a device the
 * lab does not have is an authoring error of the level, not of the student: the goal
 * fails red instead of throwing, so a broken level is visible instead of explosive.
 */
export function evaluateGoals(lab: Lab, goals: Goal[]): GoalState[] {
  const statuses = computeStatus(lab);
  return goals.map((goal) => ({ goal, met: isGoalMet(lab, statuses, goal) }));
}

function isGoalMet(
  lab: Lab,
  statuses: ReturnType<typeof computeStatus>,
  goal: Goal,
): boolean {
  // The goals that ask about the lab and not about one device never look one up.
  if (goal.kind === 'router-network') return routerNetworkIsMet(lab, goal);
  if (goal.kind === 'stays-put') return staysPutIsMet(lab, goal);
  if (goal.kind === 'placed') return placedIsMet(lab, statuses, goal);

  const device = getDevice(lab, goal.deviceId);
  if (device === undefined) return false;
  if (goal.kind === 'device-named') return device.name === goal.name;

  const status = statuses[goal.deviceId];
  if (status === undefined) return false;
  if (goal.kind === 'online') return status.hasInternet;
  if (goal.kind === 'manual-online') return status.hasInternet && effectiveMode(device) === 'manual';
  // D77: the band is the one `wifiLinkFor` derives from the positions right now, and it only
  // counts while the device really navigates: a link on a device with no way out is not a band.
  if (goal.kind === 'band-is') return status.hasInternet && wifiLinkFor(lab, device)?.band === goal.band;
  // D82: the same link, read for the emitter that serves it instead of its band. `wifiLinkFor` only
  // reads coverage, so the device also has to be joined: a cabled laptop in range is not on the WiFi.
  if (goal.kind === 'wifi-via') {
    return (
      status.hasInternet && device.wifiAssociated && wifiLinkFor(lab, device)?.emitterId === goal.emitterId
    );
  }
  // D90: the device navigates and its way out starts with a cable. When it is cabled and joined at
  // once, the answer is the route the domain really uses, never the one the student may hope for.
  if (goal.kind === 'wired-online') return status.hasInternet && wiredToInternet(lab, device.id);
  // The address has to be exactly the one asked for, put in by hand, and it has to work.
  return (
    status.hasInternet &&
    effectiveMode(device) === 'manual' &&
    device.manualIp === goal.ip &&
    device.manualGateway === goal.gateway
  );
}

/**
 * The network of the router and its DHCP range, asked with the same rules the editor enforces:
 * a range of usable hosts of that /24, never inverted, and never containing the router itself.
 * The rules live in `dhcpRangeIsValidFor`, the one place the mutator and this goal share, so a
 * level asking for a range the domain would refuse stays red even if the stored numbers match
 * (S73, R2-002).
 */
function routerNetworkIsMet(lab: Lab, goal: { lanIp: string; dhcpStart: number; dhcpEnd: number }): boolean {
  const router = lab.router;
  if (router === null) return false;
  if (router.lanIp !== goal.lanIp) return false;
  if (router.dhcpStart !== goal.dhcpStart || router.dhcpEnd !== goal.dhcpEnd) return false;

  // A goal can name any address as the network of the classroom, so the address itself has to
  // be one a router could carry before the range rules mean anything.
  return isHostIp(goal.lanIp) && dhcpRangeIsValidFor(goal.lanIp, goal.dhcpStart, goal.dhcpEnd);
}

/**
 * Whether the devices the level placed are still where the level put them (D71). A device the
 * student deleted fails the goal — it is not in its place either — and the comparison is by
 * coordinates, not by object identity, so a lab read back from storage or from a case answers
 * the same as the one that was on screen.
 */
function staysPutIsMet(lab: Lab, goal: { devices: readonly StaysPutDevice[] }): boolean {
  return goal.devices.every(({ deviceId, position }) => {
    const device = getDevice(lab, deviceId);
    return device !== undefined && device.position.x === position.x && device.position.y === position.y;
  });
}

/**
 * Whether the first step of the way out of a device is a cable (D90). The route is the one
 * `findHops` finds to the Internet node — cables and WiFi joins mixed, in the order the domain
 * travels them — so a device cabled straight to the router counts as wired even when it is joined
 * too, and one whose cable takes two hops while its radio takes one counts as wireless, because
 * that is the path the lab really uses. A device with no route at all is not wired.
 */
function wiredToInternet(lab: Lab, deviceId: string): boolean {
  const hops = findHops(lab, deviceId, INTERNET_ID);
  return hops !== null && hops.length > 0 && hops[0].via === 'link';
}

/**
 * Whether a placement goal is met (D145): at least `count` devices of the kind stand with their
 * centre in the room and meet the condition. Without rooms no device is in the room, so the goal
 * fails instead of matching by accident.
 */
function placedIsMet(
  lab: Lab,
  statuses: ReturnType<typeof computeStatus>,
  goal: Extract<Goal, { kind: 'placed' }>,
): boolean {
  let found = 0;
  for (const device of lab.devices) {
    if (device.kind !== goal.deviceKind) continue;
    if (deviceRoom(lab, device)?.id !== goal.roomId) continue;
    if (!placedViaIsMet(lab, device, statuses[device.id], goal.via)) continue;
    found += 1;
    if (found >= goal.count) return true;
  }
  return false;
}

/** Whether one placed client reaches the network the way the goal asks (D145). */
function placedViaIsMet(
  lab: Lab,
  device: Device,
  status: ReturnType<typeof computeStatus>[string] | undefined,
  via: PlacedVia,
): boolean {
  if (status === undefined || !status.hasInternet) return false;
  if (via === 'online') return true;
  if (via === 'wired') return wiredToInternet(lab, device.id);
  const link = wifiLinkFor(lab, device);
  if (!device.wifiAssociated || link === null) return false;
  return via === 'wifi' || link.band === '5';
}

/** A level is complete when it asked for something and all of it is met (S69). */
export function isLevelComplete(states: GoalState[]): boolean {
  return states.length > 0 && states.every((state) => state.met);
}

/**
 * How good a project is out of three (S112, D92): the same answer as ★, ★★ and ★★★, kept as the
 * number so the panel, the banner and the stored progress all read the same thing.
 */
export type Stars = 0 | 1 | 2 | 3;

/**
 * The stars of one level against the lab on screen, read fresh on every call (S112, D92).
 *
 * The three steps accumulate: the first star is the level itself — every mandatory goal met, the
 * same question `isLevelComplete` answers — the second adds the goals of «buen diseño» (S111), and
 * the third adds that the student did not leave material over the cap of the house (S112). A
 * level that declares no design goals has nothing to add to the second step, and one that declares
 * no `materialLimit` declares no cap.
 *
 * D89 lives here and not only in the panel (R2-002): a level that is not one of the projects has no
 * stars at all, however solved it is, so a classic challenge never rates three from the domain just
 * because it declares no design goals and no material limit. Zero is the domain's answer for it.
 *
 * The rating itself is `starsFor` (D129), so a mission of a teacher's case — which is not a level
 * and has no `id` — rates exactly like a project does.
 */
export function starsOf(level: Level, lab: Lab): Stars {
  if (!isProjectLevel(level)) return 0;
  return starsFor(level, lab, level.startLab.devices.map((device) => device.id));
}

/**
 * The work a rating is read from (D129): what must be met, what rates the second star and the cap
 * of the third. A level and a mission both have these three pieces, so both are rated here.
 */
export interface StarredWork {
  goals: Goal[];
  designGoals?: Goal[];
  materialLimit?: MaterialLimit;
}

/**
 * How good a piece of work is out of three (S112, S139, D129), whether it is a project or a mission
 * of a teacher's case: the same three accumulating steps as ★, ★★ and ★★★.
 *
 * `startingIds` are the devices the work handed over. Only the switches and repeaters that are not
 * among them are material the student brought (D92); cables are not material at all (S112).
 *
 * Nothing here asks what kind of work it is: a classic challenge asks for no stars through
 * `starsOf`, which is the one place that decides a level of the walk has none (D89).
 */
export function starsFor(work: StarredWork, lab: Lab, startingIds: readonly string[]): Stars {
  if (!isLevelComplete(evaluateGoals(lab, work.goals))) return 0;
  if (!evaluateGoals(lab, work.designGoals ?? []).every((state) => state.met)) return 1;
  return materialFits(work.materialLimit, startingIds, lab) ? 3 : 2;
}

/**
 * Whether the switches and repeaters the student added stay within the cap (D92, D129). Only what
 * is not in the starting lab is counted — a switch the level or the teacher gave away is not
 * material the student brought — and cables are not counted at all (S112).
 */
function materialFits(limit: MaterialLimit | undefined, startingIds: readonly string[], lab: Lab): boolean {
  if (limit === undefined) return true;

  const starting = new Set(startingIds);
  let switches = 0;
  let repeaters = 0;
  for (const device of lab.devices) {
    if (starting.has(device.id)) continue;
    if (device.kind === 'switch') switches += 1;
    else if (device.kind === 'repeater') repeaters += 1;
  }
  return switches <= limit.switch && repeaters <= limit.repeater;
}

/**
 * Whether that level is one of the projects of «Proyectos» (D89, D94): the only ones that carry
 * design goals, stars and a material limit. It is the one definition of what a project is — the
 * panel asks it about the level on screen and `isProjectLevelId` asks it about a stored id — so
 * the band and the saved progress can never disagree about it (R3-003).
 */
export function isProjectLevel(level: Level): boolean {
  return level.category === 'project';
}

/**
 * Whether that string is the id of one of the projects (D89, D94): the only levels that carry
 * design goals and stars, and therefore the only ones whose best mark means anything. The saved
 * progress uses it to drop a mark that belongs to a classic challenge, so a level of the walk can
 * never wear a rating it does not have. It answers through `isProjectLevel`, never by its own
 * reading of `category`.
 */
export function isProjectLevelId(value: string): value is LevelId {
  return levelsIn().some((level) => level.id === value && isProjectLevel(level));
}

/**
 * Positions on the 1240x800 canvas, at least 100px apart, as the example lab does.
 *
 * L9 lowered the WiFi radii to 450 and 270 (S98, D63), so the bottom row of the old classroom —
 * 447 to 568 units from the router — left the circles. The four anchors moved up and inwards
 * until every WiFi client of every level stands inside 2,4 GHz with room to spare:
 *
 * | anchor | before | after | from the router |
 * | --- | --- | --- | --- |
 * | left | 200,600 | 300,480 | 412 |
 * | middleLeft | 420,600 | 480,520 | 369 |
 * | middleRight | 640,600 | 700,500 | 368 |
 * | right | 880,560 | 880,400 | 400 |
 *
 * The cabled devices that share those anchors moved with them and keep their layout: the wired
 * PC of level 2 still stands at the lower left, the switch stays under the router and nothing
 * overlaps (the closest pair is 140 units apart, more than the 88-unit box).
 */
const AT = {
  router: { x: 560, y: 160 },
  switchDevice: { x: 560, y: 360 },
  left: { x: 300, y: 480 },
  middleLeft: { x: 480, y: 520 },
  middleRight: { x: 700, y: 500 },
  right: { x: 880, y: 400 },
  // D71: the two ends of level 11, 805 units apart. That is outside the 450-unit circle of
  // 2,4 GHz (D63) and far enough that a repeater halfway — 402 from each end — covers both with
  // its own circles. A single repeater, never two.
  farRouter: { x: 140, y: 200 },
  farPhone: { x: 860, y: 560 },
  // D75 and D77: the laptop of level 13 starts 354 units from the router — 84 above the 270 of
  // 5 GHz and 96 below the 450 of 2,4 GHz — so it navigates on the slow band. Dragged to
  // { x: 700, y: 320 } — the point the solvability test drags it to — it stands 213 units away,
  // 57 inside the small circle, and the goal turns green with no other action.
  slowLaptop: { x: 820, y: 400 },
  // D75 and D78: level 15, the misplaced repeater. The router sits at the left of the classroom
  // and the phone at the back — 616 units away, out of the 450 circle and inside the 900 that one
  // repeater bridges — while the repeater stands at the right edge, 580 from the router and
  // therefore joined to nothing. The middle of the way, 308 from each end, is the spot that works.
  repeaterRoomRouter: { x: 360, y: 200 },
  misplacedRepeater: { x: 940, y: 200 },
  // D75 and D80: level 17, the house with three faults. The same idea as level 15 with its own
  // numbers — the phone is 584 units from the router, 134 above 2,4 GHz and well inside the 900
  // of one repeater — and a PC under the router, out of the way of everything.
  houseRouter: { x: 400, y: 200 },
  housePc: { x: 200, y: 480 },
  //
  // D87, S109 and D107: the three houses of «Proyectos». Their layout is the lesson, so the
  // numbers are written here with the distances AND the walls that make each lesson true,
  // measured from device position to device position — every box is 88 units, so that is also
  // the distance between their centres (D63). The rooms are drawn in `src/ui/floorPlans.ts`
  // between the same walls, and every device stands in its room. Each house is a corridor with
  // the rooms on both sides, so the signal of a room only pays for the walls it really crosses:
  // a wall the segment cuts costs a fifth of the reach on 2,4 GHz and more than a third on
  // 5 GHz, and an open door costs nothing (D103).
  //
  // 18 «El piso de estudiantes». The router sits in the hall, the corridor between the top row
  // and the bedrooms. With the walls of `FLAT_WALLS` every client is still inside the 2,4 GHz
  // reach and no repeater and no switch are needed: the TV of the living room at 300 units
  // through one wall (2,4 GHz arrives at 360), the phone of the kitchen at 252 through two
  // (arrives at 288) and the two laptops at 316 and 385 with their signal going through the
  // doors of their bedrooms, so nothing stands in the way. The phone is the one device the walls
  // really change: without them it would be a 5 GHz client and with them only 2,4 GHz arrives.
  flatRouter: { x: 560, y: 420 },
  flatTv: { x: 800, y: 240 },
  flatPhone: { x: 350, y: 280 },
  flatLaptopFront: { x: 300, y: 600 },
  flatLaptopBack: { x: 900, y: 600 },
  // 19 «La casa familiar». Router in the living room, with the TV (163) and the console (144)
  // inside the 5 GHz reach and with no wall between, so the TV keeps its band and the design goal
  // of D93 stays reachable. The printer of the study is 301 away through one wall (2,4 GHz
  // arrives at 360) and the two desktops have no radio and go by cable. The back bedroom is the
  // lesson: the laptop is 572 away, beyond both circles, and the phone is 422 away but behind the
  // wall of the living room, where 2,4 GHz only arrives at 360 — the distance or the wall, the
  // two ways a house takes the WiFi away. The repeater of `familyRepeater`, in the hall, joins the
  // router (256, one wall) and covers the two of them (319 and 230, one wall each).
  familyRouter: { x: 720, y: 280 },
  familyTv: { x: 830, y: 160 },
  familyConsole: { x: 600, y: 200 },
  familyPrinter: { x: 700, y: 580 },
  familyDesktopFirst: { x: 1000, y: 600 },
  familyDesktopSecond: { x: 1120, y: 600 },
  familyLaptop: { x: 260, y: 620 },
  familyPhone: { x: 500, y: 640 },
  familyRepeater: { x: 500, y: 410 },
  // 20 «La casa con oficina». Five desktops and only four LAN ports, so the switch is not a
  // decoration; the garden phone is 525 away, out of both circles, so the repeater is needed as
  // well. The living room holds the TV (374) and the console (361) with no wall in between; the
  // printer of the office is 256 away through the office wall and is the device the walls change,
  // because without them it would take the 5 GHz band; the laptop of the bedroom is 400 away with
  // its signal going through the doors of the hall, and the phone of the back bedroom 330 through
  // one wall (2,4 GHz arrives at 360). The five desktops have no radio and go by cable: 220 to
  // 528 away, which is the office and the two bedrooms. The repeater of `officeRepeater`, in the
  // hall, joins the router (291, one wall) and puts the garden phone on the network (234).
  //
  // T5 of S125: the printer of the office stood on the top-left corner of its room and the PC-1 on
  // the top-right one, so «Oficina» was written under the printer. The PC-1 slid 22 units down the
  // same column — 132, the first y whose box clears the 20 units of the name below the 18 of the
  // inset — and the room keeps its word in the free top-right corner: it is 357 away from the
  // router now, through the same office wall, and it goes by cable exactly as before, because a
  // desktop has no radio (D103, D107).
  officeRouter: { x: 480, y: 240 },
  officeTv: { x: 120, y: 140 },
  officeConsole: { x: 120, y: 270 },
  officePrinter: { x: 700, y: 110 },
  officeDesktopFirst: { x: 820, y: 132 },
  officeDesktopSecond: { x: 820, y: 240 },
  officeDesktopThird: { x: 700, y: 240 },
  officeDesktopBedroom: { x: 60, y: 560 },
  officeDesktopSecondBedroom: { x: 420, y: 560 },
  officeLaptop: { x: 240, y: 560 },
  officePhone: { x: 560, y: 560 },
  officeGardenPhone: { x: 880, y: 580 },
  officeRepeater: { x: 700, y: 430 },
  // 21 «La casa de los abuelos» (D109, D111). A long house with the fibre at its left end, where
  // the router stands in the living room. The bedroom at the end of the row is the lesson: the
  // laptop is 370 away — inside the 450 of 2,4 GHz, so the distance alone would reach it — and its
  // signal pays for two walls of the row, which leave 288, so the walls are what take the WiFi
  // away and not the distance. The phone of the same bedroom is 562 away, out by its distance as
  // well. The desktop of the living room has no radio at all and goes by cable, and the TV, 125
  // away, is a WiFi client the student may choose to cable (D90, D113). The repeater of
  // `grandparentsRepeater`, in the kitchen, is the documented spot that works: it joins the router
  // through one wall (250) and covers the bedroom through one more (120 to the laptop and 314 to
  // the phone). At the back of the house it joins nothing and next to the router it stops short,
  // which is what the tests of this house pin (D111).
  //
  // T4 of S125: the router stood at x = 48 and the caption the canvas writes under it
  // («Router · 192.168.1.1», 20 characters at 12 units) is 240 wide and centred on its box, so it
  // left the canvas and the left edge cut it. It moved 32 units to the right — 76 is the first x
  // whose caption starts at 0, and it keeps 4 units of margin — and down to the free half of the
  // living room, because the 22 units of the caption and the 18 of its status tag no longer fit
  // between the two rows of the room. The desktop took the place the router left, and the distances
  // of the lesson are the ones written above with the new position.
  //
  // T5 of S125: the living room was packed in three corners — the desktop on the top-left one, the
  // TV on the top-right one and the caption of the router across the bottom — so «Salón» was drawn
  // under them. The 88 units of a box and the 152 of the English «Living room» need the whole
  // 122–142 band of the room free, so the two clients take the row under it and the router clears
  // that row: the desktop 23 units down, the TV 13 and the router 15. The distances of the lesson
  // are the ones written above with the new positions — 94 to the desktop, 125 to the TV, 370 to
  // the laptop through its two walls and 562 to the phone — and the kitchen repeater still joins
  // the router (250 through one wall) and still covers both devices of the far bedroom.
  grandparentsRouter: { x: 80, y: 231 },
  grandparentsTv: { x: 170, y: 143 },
  grandparentsDesktop: { x: 48, y: 143 },
  grandparentsPrinter: { x: 300, y: 110 },
  grandparentsLaptop: { x: 450, y: 220 },
  grandparentsPhone: { x: 640, y: 180 },
  grandparentsRepeater: { x: 330, y: 230 },
  // 22 «El piso compartido grande» (D109, D112). A living room with the fibre, five computers of
  // the flatmates in two rows — 240 to 416 units from the router and with no radio at all, so
  // they go by cable — the smart TV (251) and the shared printer (156) next to the router, and
  // three bedrooms on the right, all of them on the WiFi. The four sockets of the router are not
  // enough for the five computers, so the switch of the lesson is the answer, and no repeater is
  // needed: every client of the flat is inside the reach of the router with the walls of
  // `SHARED_FLAT_WALLS`. The console of the first bedroom is 256 away — inside the 270 of 5 GHz
  // by distance — and behind the wall of its bedroom, so only 2,4 GHz arrives: the device the
  // walls change (D103). The laptop of the middle bedroom stands 162 away behind a solid piece of
  // the same wall and keeps 5 GHz; the laptop and the phone of the third bedroom pay for one wall
  // each, at 189 and 313, and stay on 2,4 GHz.
  //
  // T5 of S125: the laptop of the middle bedroom stood at the top-left corner of its room, with
  // its caption and its status tag written over the top of the bedroom below, so the «Dormitorio»
  // of the third bedroom had no free corner. It moved 16 units left and 44 up, to the top of its
  // own room, and both bedrooms write their name in the top-right corner: the box of the laptop
  // clears that corner of its own room, and its caption and its tag end 16 units above the word of
  // the bedroom below (522 against 538). The laptop is 162 away from the router through the same
  // solid piece of the wall, still on 5 GHz (D103, D112).
  sharedFlatRouter: { x: 620, y: 460 },
  sharedFlatDesktopFirst: { x: 280, y: 220 },
  sharedFlatDesktopSecond: { x: 400, y: 220 },
  sharedFlatDesktopThird: { x: 520, y: 220 },
  sharedFlatDesktopFourth: { x: 620, y: 220 },
  sharedFlatDesktopFifth: { x: 280, y: 340 },
  sharedFlatTv: { x: 400, y: 340 },
  sharedFlatPrinter: { x: 520, y: 340 },
  sharedFlatConsole: { x: 780, y: 260 },
  sharedFlatLaptopFirst: { x: 764, y: 386 },
  sharedFlatLaptopSecond: { x: 780, y: 560 },
  sharedFlatPhone: { x: 900, y: 600 },
} satisfies Record<string, Point>;

/**
 * The walls of the flat of students (D107, S122), in the viewBox units of the canvas (D102).
 *
 * The four outer walls of the house, and the walls between its rooms cut where a door lets the
 * signal through: the kitchen and the living room open onto the hall, and the hall opens onto the
 * two bedrooms and the bathroom. The two bedrooms are behind their own wall, which is why their
 * laptops need a door in the way and the phone of the kitchen pays for two walls (D103).
 */
const FLAT_WALLS: Wall[] = [
  // The outer walls of the flat.
  { x1: 24, y1: 104, x2: 1216, y2: 104 },
  { x1: 24, y1: 776, x2: 1216, y2: 776 },
  { x1: 24, y1: 104, x2: 24, y2: 776 },
  { x1: 1216, y1: 104, x2: 1216, y2: 776 },
  // The wall of the top row, with the door of the kitchen and the door of the living room.
  { x1: 24, y1: 380, x2: 150, y2: 380 },
  { x1: 240, y1: 380, x2: 640, y2: 380 },
  { x1: 730, y1: 380, x2: 1216, y2: 380 },
  // The wall of the bottom row, with the doors of the two bedrooms and of the bathroom.
  { x1: 24, y1: 540, x2: 340, y2: 540 },
  { x1: 430, y1: 540, x2: 540, y2: 540 },
  { x1: 630, y1: 540, x2: 730, y2: 540 },
  { x1: 820, y1: 540, x2: 1216, y2: 540 },
  // The wall between the kitchen and the living room, and the two of the bottom row.
  { x1: 470, y1: 104, x2: 470, y2: 380 },
  { x1: 470, y1: 540, x2: 470, y2: 776 },
  { x1: 690, y1: 540, x2: 690, y2: 776 },
];

/**
 * The walls of the family house (D107, S122): the outer walls, the two of the top row and the two
 * of the bottom row, each with the door that lets the signal through. The wall of the living room
 * is what leaves the phone of the back bedroom out of reach, and the wall of the corridor is the
 * one the repeater of the hall pays for (D103).
 */
const FAMILY_WALLS: Wall[] = [
  { x1: 24, y1: 104, x2: 1216, y2: 104 },
  { x1: 24, y1: 776, x2: 1216, y2: 776 },
  { x1: 24, y1: 104, x2: 24, y2: 776 },
  { x1: 1216, y1: 104, x2: 1216, y2: 776 },
  // The wall of the top row, with the doors of the kitchen, the living room and the bathroom.
  { x1: 24, y1: 380, x2: 150, y2: 380 },
  { x1: 240, y1: 380, x2: 420, y2: 380 },
  { x1: 510, y1: 380, x2: 1000, y2: 380 },
  { x1: 1090, y1: 380, x2: 1216, y2: 380 },
  // The wall of the bottom row, with the doors of the back bedroom and of the study.
  { x1: 24, y1: 540, x2: 520, y2: 540 },
  { x1: 610, y1: 540, x2: 660, y2: 540 },
  { x1: 750, y1: 540, x2: 1216, y2: 540 },
  // The walls between the rooms of each row.
  { x1: 420, y1: 104, x2: 420, y2: 380 },
  { x1: 940, y1: 104, x2: 940, y2: 380 },
  { x1: 620, y1: 540, x2: 620, y2: 776 },
];

/**
 * The walls of the house with an office (D107, S122): the outer walls, the walls of the two rows
 * with the door of every room, and the walls between the rooms. The office wall is the one that
 * takes the 5 GHz band away from the printer, and the wall of the corridor one of the two the
 * repeater of the hall pays for (D103).
 */
const OFFICE_WALLS: Wall[] = [
  { x1: 40, y1: 90, x2: 1160, y2: 90 },
  { x1: 40, y1: 770, x2: 1160, y2: 770 },
  { x1: 40, y1: 90, x2: 40, y2: 770 },
  { x1: 1160, y1: 90, x2: 1160, y2: 770 },
  // The wall of the top row, with the doors of the living room, the office and the kitchen.
  { x1: 40, y1: 360, x2: 340, y2: 360 },
  { x1: 430, y1: 360, x2: 700, y2: 360 },
  { x1: 790, y1: 360, x2: 1000, y2: 360 },
  { x1: 1090, y1: 360, x2: 1160, y2: 360 },
  // The wall of the bottom row, with the doors of the two bedrooms and of the garden.
  { x1: 40, y1: 520, x2: 230, y2: 520 },
  { x1: 320, y1: 520, x2: 520, y2: 520 },
  { x1: 610, y1: 520, x2: 760, y2: 520 },
  { x1: 850, y1: 520, x2: 1160, y2: 520 },
  // The walls between the rooms of each row.
  { x1: 680, y1: 90, x2: 680, y2: 360 },
  { x1: 980, y1: 90, x2: 980, y2: 360 },
  { x1: 400, y1: 520, x2: 400, y2: 770 },
  { x1: 700, y1: 520, x2: 700, y2: 770 },
];

/**
 * The walls of the house of the grandparents (D109, D111), a long house with a row of rooms and a
 * corridor across the middle. The wall of the living room is the first one the signal of the far
 * bedroom pays for, and the wall of that bedroom the second one: the first alone leaves 360 of the
 * 450 units of 2,4 GHz, less than the 370 the laptop stands at (D103). The wall between the living
 * room and the kitchen is the one the repeater of the kitchen pays for its uplink, and the wall of
 * the far bedroom the one it pays for its own coverage.
 */
const GRANDPARENTS_WALLS: Wall[] = [
  { x1: 24, y1: 104, x2: 1216, y2: 104 },
  { x1: 24, y1: 776, x2: 1216, y2: 776 },
  { x1: 24, y1: 104, x2: 24, y2: 776 },
  { x1: 1216, y1: 104, x2: 1216, y2: 776 },
  // The wall of the row of rooms, with the doors of the living room, the kitchen, the far bedroom
  // and the bathroom. The living-room door is at the left end, so the signal of the router does not
  // walk through it towards the bedroom.
  { x1: 24, y1: 360, x2: 150, y2: 360 },
  { x1: 230, y1: 360, x2: 330, y2: 360 },
  { x1: 410, y1: 360, x2: 560, y2: 360 },
  { x1: 640, y1: 360, x2: 900, y2: 360 },
  { x1: 980, y1: 360, x2: 1216, y2: 360 },
  // The wall of the bottom row, with the doors of the guest room and of the utility room.
  { x1: 24, y1: 520, x2: 240, y2: 520 },
  { x1: 320, y1: 520, x2: 820, y2: 520 },
  { x1: 900, y1: 520, x2: 1216, y2: 520 },
  // The walls between the rooms of the row: the living room, the kitchen and the far bedroom.
  { x1: 280, y1: 104, x2: 280, y2: 360 },
  { x1: 440, y1: 104, x2: 440, y2: 360 },
  { x1: 760, y1: 104, x2: 760, y2: 360 },
  // The wall between the two rooms of the bottom row.
  { x1: 620, y1: 520, x2: 620, y2: 776 },
];

/**
 * The walls of the big shared flat (D109, D112): the outer walls, the wall of the kitchen and the
 * walls of the three bedrooms, each with the door that lets the signal through.
 *
 * The living room is the big room on the left, with the fibre, the five computers, the smart TV and
 * the printer; the kitchen waits below it and the three bedrooms share the right column. The three
 * bedrooms open onto the living room, and their doors are cut where the doors of the plan are, so
 * the signal of every bedroom crosses exactly one wall — the one that leaves the console on
 * 2,4 GHz — and the doors never have to be crossed twice.
 */
const SHARED_FLAT_WALLS: Wall[] = [
  // The outer walls of the flat.
  { x1: 260, y1: 200, x2: 1020, y2: 200 },
  { x1: 260, y1: 700, x2: 1020, y2: 700 },
  { x1: 260, y1: 200, x2: 260, y2: 700 },
  { x1: 1020, y1: 200, x2: 1020, y2: 700 },
  // The wall between the living room and the kitchen, with its door in the middle.
  { x1: 260, y1: 560, x2: 400, y2: 560 },
  { x1: 490, y1: 560, x2: 760, y2: 560 },
  // The two walls between the bedrooms of the right column, with no door: each bedroom opens onto
  // the living room, never onto another bedroom.
  { x1: 760, y1: 380, x2: 1020, y2: 380 },
  { x1: 760, y1: 520, x2: 1020, y2: 520 },
  // The wall of the living room, cut where the three bedroom doors are.
  { x1: 760, y1: 200, x2: 760, y2: 300 },
  { x1: 760, y1: 380, x2: 760, y2: 440 },
  { x1: 760, y1: 520, x2: 760, y2: 620 },
];

/** A copy of the walls of a house, so every start lab owns the ones it carries (D101). */
function wallsOfHouse(walls: readonly Wall[]): Wall[] {
  return walls.map((wall) => ({ ...wall }));
}

/*
 * The rooms and the wall sockets of the five houses (D117, D124, S131).
 *
 * A room of the lab is the same rectangle as the room of the plan that `src/ui/floorPlans.ts` draws
 * — the domain may not import that file, so the two lists are written twice and a test of the
 * interface, which may read both, keeps them in step. The ids are the ones of the plan, they are
 * data of the level and they never touch `lab.seq`.
 *
 * The sockets are the ones the cable solution of each house crosses (D124): S130 gives them to the
 * house, so the student only decides between the cable and the WiFi. All of them stand on a segment
 * of a wall of their own room — a door is a gap in a wall, and a plate is never put in one — and
 * none of them under the box of a device. There is at most one socket per room, so the socket a
 * device uses is the socket of its room (D122) and the drawing of a cable is unambiguous.
 */

/**
 * 18 «El piso de estudiantes»: the living room, where the design goal wants the TV on a cable, and
 * the hall of the router. The kitchen, the bathroom and the two bedrooms have no socket, so the two
 * laptops of the bedrooms — the only devices there, and the only ones that could be cabled — can
 * only join over the WiFi (S131).
 */
const FLAT_ROOMS: Room[] = [
  { id: 'kitchen', rect: { x: 24, y: 104, width: 446, height: 276 } },
  { id: 'living', rect: { x: 470, y: 104, width: 746, height: 276 } },
  { id: 'hall', rect: { x: 24, y: 380, width: 1192, height: 160 } },
  { id: 'bedroom-front', rect: { x: 24, y: 540, width: 446, height: 236 } },
  { id: 'bathroom', rect: { x: 470, y: 540, width: 220, height: 236 } },
  { id: 'bedroom-back', rect: { x: 690, y: 540, width: 526, height: 236 } },
];

const FLAT_SOCKETS: WallSocket[] = [
  // The wall the living room shares with the hall, under the smart TV (its box ends at y = 328),
  // which is the way the cable of the design goal of house 18 leaves the room.
  { id: 'socket-living', roomId: 'living', x: 844, y: 380 },
  // The same wall, over the router (its box starts at y = 420), in the hall.
  { id: 'socket-hall', roomId: 'hall', x: 600, y: 380 },
];

/**
 * 19 «La casa familiar»: the living room of the router and the study of the two desktops, which is
 * the cable the house already asks for. The bedroom of the back row has no socket, so its laptop is
 * left to the WiFi — which is exactly the lesson of the house and the reason of its one repeater —
 * and the kitchen and the bathroom have no device at all.
 */
const FAMILY_ROOMS: Room[] = [
  { id: 'kitchen', rect: { x: 24, y: 104, width: 396, height: 276 } },
  { id: 'living', rect: { x: 420, y: 104, width: 520, height: 276 } },
  { id: 'bathroom', rect: { x: 940, y: 104, width: 276, height: 276 } },
  { id: 'hall', rect: { x: 24, y: 380, width: 1192, height: 160 } },
  { id: 'bedroom', rect: { x: 24, y: 540, width: 596, height: 236 } },
  { id: 'study', rect: { x: 620, y: 540, width: 596, height: 236 } },
];

const FAMILY_SOCKETS: WallSocket[] = [
  // The wall of the living room with the hall, right of the router and clear of the TV.
  { id: 'socket-living', roomId: 'living', x: 880, y: 380 },
  // The wall of the study with the hall, halfway between the printer and the two desktops.
  { id: 'socket-study', roomId: 'study', x: 900, y: 540 },
];

/**
 * 20 «La casa con oficina»: every room whose devices go by cable, which is every room with one of
 * the five desktops — the hall of the switch, the living room of the router, the office of the
 * three PCs and the two bedrooms of the other two. The kitchen and the garden keep none: the only
 * device of the garden is a phone, and a phone has no cable at all (S127). D124 asks for a room
 * with a cable-ready client and no socket, and this house cannot have one: a desktop is a mandatory
 * goal, it has no radio, and a cable that stayed inside its own room would never reach the router
 * of another, so a room without a socket would leave its desktop offline for ever.
 */
const OFFICE_ROOMS: Room[] = [
  { id: 'living', rect: { x: 40, y: 90, width: 640, height: 270 } },
  { id: 'office', rect: { x: 680, y: 90, width: 300, height: 270 } },
  { id: 'kitchen', rect: { x: 980, y: 90, width: 180, height: 270 } },
  { id: 'hall', rect: { x: 40, y: 360, width: 1120, height: 160 } },
  { id: 'bedroom-office', rect: { x: 40, y: 520, width: 360, height: 250 } },
  { id: 'bedroom-back', rect: { x: 400, y: 520, width: 300, height: 250 } },
  { id: 'garden', rect: { x: 700, y: 520, width: 460, height: 250 } },
];

const OFFICE_SOCKETS: WallSocket[] = [
  // The wall of the living room with the office, level with the router.
  { id: 'socket-living', roomId: 'living', x: 680, y: 284 },
  // The wall of the office with the kitchen, right of the row of the three PCs.
  { id: 'socket-office', roomId: 'office', x: 980, y: 176 },
  // The corridor, on its left outer wall, beside the place the switch is dropped in.
  { id: 'socket-hall', roomId: 'hall', x: 40, y: 470 },
  // The wall of the bedroom with the corridor, between the desktop and the laptop.
  { id: 'socket-bedroom-office', roomId: 'bedroom-office', x: 180, y: 520 },
  // The wall of the second bedroom with the corridor, over its desktop.
  { id: 'socket-bedroom-back', roomId: 'bedroom-back', x: 470, y: 520 },
];

/**
 * 21 «La casa de los abuelos»: the living room of the router and the kitchen of the printer, the two
 * rooms a cable would join. Nothing of the house needs one — its desktop and its TV stand with the
 * router — so the pair is what makes the rule visible: the printer may be cabled and its design goal
 * does not need the cable. The far bedroom has no socket, so its laptop — 370 units away and behind
 * two walls, which is the lesson of D111 — can only join over the WiFi and the repeater.
 */
const GRANDPARENTS_ROOMS: Room[] = [
  { id: 'living', rect: { x: 24, y: 104, width: 256, height: 256 } },
  { id: 'kitchen', rect: { x: 280, y: 104, width: 160, height: 256 } },
  { id: 'bedroom', rect: { x: 440, y: 104, width: 320, height: 256 } },
  { id: 'bathroom', rect: { x: 760, y: 104, width: 456, height: 256 } },
  { id: 'corridor', rect: { x: 24, y: 360, width: 1192, height: 160 } },
  { id: 'guest-room', rect: { x: 24, y: 520, width: 596, height: 256 } },
  { id: 'utility', rect: { x: 620, y: 520, width: 596, height: 256 } },
];

const GRANDPARENTS_SOCKETS: WallSocket[] = [
  // The wall the living room shares with the kitchen: one plate on each side, so the hidden stretch
  // of the cable runs inside that very wall (S128).
  { id: 'socket-living', roomId: 'living', x: 280, y: 240 },
  { id: 'socket-kitchen', roomId: 'kitchen', x: 280, y: 160 },
];

/**
 * 22 «El piso compartido grande»: the living room, where the fibre, the switch and the five
 * computers are, and the far bedroom, the one at the end of the column. The console of the first
 * bedroom and the laptop of the middle one are left without a socket, and both are WiFi clients
 * whose lessons live on the radio — the console only arrives on 2,4 GHz because of the wall it
 * crosses, and the laptop of the middle bedroom is the one that keeps 5 GHz (D112).
 */
const SHARED_FLAT_ROOMS: Room[] = [
  { id: 'living', rect: { x: 260, y: 200, width: 500, height: 360 } },
  { id: 'kitchen', rect: { x: 260, y: 560, width: 500, height: 140 } },
  { id: 'bedroom-front', rect: { x: 760, y: 200, width: 260, height: 180 } },
  { id: 'bedroom-middle', rect: { x: 760, y: 380, width: 260, height: 140 } },
  { id: 'bedroom-back', rect: { x: 760, y: 520, width: 260, height: 180 } },
];

const SHARED_FLAT_SOCKETS: WallSocket[] = [
  // The wall of the living room with the far bedroom, right of the router (its box ends at x = 708).
  { id: 'socket-living', roomId: 'living', x: 760, y: 540 },
  // The wall of the far bedroom with the middle one, over the laptop and its phone.
  { id: 'socket-bedroom-back', roomId: 'bedroom-back', x: 824, y: 520 },
];

/** A copy of the rooms of a house, so every start lab owns the ones it carries (D117). */
function roomsOfHouse(rooms: readonly Room[]): Room[] {
  return rooms.map((room) => ({ id: room.id, rect: { ...room.rect } }));
}

/** A copy of the sockets of a house, so every start lab owns the ones it carries (D117, S130). */
function socketsOfHouse(sockets: readonly WallSocket[]): WallSocket[] {
  return sockets.map((socket) => ({ ...socket }));
}

/** Level 1: the router works and the laptop has no cable at all. */
function cablelessLaptop(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  return withInternet(add('laptop', router.lab, AT.left, names).lab, router.id);
}

/** Level 2: the LAN is perfect and the WAN cable to the Internet node is missing. */
function labWithoutWanCable(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const pc = add('desktop', labSwitch.lab, AT.left, names);
  const toSwitch = connect(pc.lab, { deviceId: pc.id, portId: 'eth' }, { deviceId: labSwitch.id, portId: 'p2' });
  return connect(toSwitch, { deviceId: labSwitch.id, portId: 'p1' }, { deviceId: router.id, portId: 'lan1' });
}

/** Level 3: the router broadcasts and the laptop never joined the network. */
function unassociatedLaptop(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  return withInternet(add('laptop', router.lab, AT.left, names).lab, router.id);
}

/** Level 4: the switch and the three PCs exist, but nobody is wired to anything. */
function disconnectedClassroom(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const first = add('desktop', labSwitch.lab, AT.left, names);
  const second = add('desktop', first.lab, AT.middleLeft, names);
  return withInternet(add('desktop', second.lab, AT.middleRight, names).lab, router.id);
}

/** Level 5: the laptop is wired, but its manual address belongs to another network. */
function wrongManualAddress(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const laptop = add('laptop', router.lab, AT.left, names);
  const wired = withInternet(
    connect(laptop.lab, { deviceId: laptop.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' }),
    router.id,
  );
  return manually(wired, laptop.id, '192.168.2.50');
}

/**
 * Level 6: three different failures, one per device, exactly as the diagnosis panel
 * reads them — a PC with no cable, a phone whose radio is off, and a laptop whose
 * manual address belongs to another network.
 */
function mixedFailures(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const laptop = add('laptop', router.lab, AT.left, names);
  const wired = withInternet(
    connect(laptop.lab, { deviceId: laptop.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' }),
    router.id,
  );
  const misAddressed = manually(wired, laptop.id, '192.168.2.50');
  const withPhone = add('phone', misAddressed, AT.right, names);
  return unwrap(setWifiEnabled(add('desktop', withPhone.lab, AT.middleLeft, names).lab, withPhone.id, false));
}

/** Level 7: a whole classroom to build from nothing, including the line to the Internet. */
function scatteredClassroom(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const first = add('desktop', labSwitch.lab, AT.left, names);
  const second = add('desktop', first.lab, AT.middleLeft, names);
  return add('laptop', second.lab, AT.middleRight, names).lab;
}

/** Level 8: two laptops with manual addresses in wrong networks, and a phone that never joined. */
function misplacedManualAddresses(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const first = add('laptop', router.lab, AT.left, names);
  const second = add('laptop', first.lab, AT.middleLeft, names);
  const withPhone = add('phone', second.lab, AT.right, names);
  const wiredFirst = connect(withPhone.lab, { deviceId: first.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan1' });
  const wiredSecond = connect(wiredFirst, { deviceId: second.id, portId: 'eth' }, { deviceId: router.id, portId: 'lan2' });
  const base = withInternet(wiredSecond, router.id);
  return manually(manually(base, first.id, '192.168.2.50'), second.id, '192.168.3.50');
}

/**
 * Level 9: a classroom working in `192.168.1.x` — router on the Internet, a switch, two PCs
 * and a laptop with a manual address — while the other classroom uses `192.168.5.x`. Nothing
 * is broken here: everything is simply in the wrong network, so both goals start red.
 */
function classroomInAnotherNetwork(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const first = add('desktop', labSwitch.lab, AT.left, names);
  const second = add('desktop', first.lab, AT.middleLeft, names);
  const laptop = add('laptop', second.lab, AT.right, names);

  const wiredSwitch = connect(
    laptop.lab,
    { deviceId: labSwitch.id, portId: 'p1' },
    { deviceId: router.id, portId: 'lan1' },
  );
  const wiredFirst = connect(
    wiredSwitch,
    { deviceId: first.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p2' },
  );
  const wiredSecond = connect(
    wiredFirst,
    { deviceId: second.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p3' },
  );
  const wiredLaptop = connect(
    wiredSecond,
    { deviceId: laptop.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan2' },
  );
  return manually(withInternet(wiredLaptop, router.id), laptop.id, '192.168.1.50', '192.168.1.1');
}

/** Level 10: a running classroom whose devices still carry the names they were born with. */
function unnamedClassroom(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const pc = add('desktop', labSwitch.lab, AT.left, names);

  const wiredSwitch = connect(
    pc.lab,
    { deviceId: labSwitch.id, portId: 'p1' },
    { deviceId: router.id, portId: 'lan1' },
  );
  const wiredPc = connect(
    wiredSwitch,
    { deviceId: pc.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p2' },
  );
  return withInternet(wiredPc, router.id);
}

/**
 * Level 11 (D71): the router on one side of the classroom, with its line to the Internet, and the
 * phone at the back — 805 units from the router, outside both circles — with its WiFi on and not
 * joined. One repeater in between is enough for the phone to join and navigate; that is the only
 * way out, because the level asks the two of them to stay where it put them.
 */
function phoneAtTheBack(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.farRouter, names);
  return add('phone', withInternet(router.lab, router.id), AT.farPhone, names).lab;
}

/**
 * Level 12 (D76): the radio of the router is off and, because that is exactly what the switch
 * does, both clients lost the association they had — neither of them navigates, and turning the
 * radio back on does not bring the joins back.
 */
function wifiSwitchedOff(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const laptop = add('laptop', router.lab, AT.left, names);
  const phone = add('phone', laptop.lab, AT.right, names);
  const joined = associate(associate(withInternet(phone.lab, router.id), laptop.id), phone.id);
  return unwrap(setWifiEnabled(joined, router.id, false));
}

/**
 * Level 13 (D77): the laptop navigates — it is joined and the router reaches it — but it does so
 * 354 units away, where only the 2,4 GHz circle arrives.
 */
function laptopOnTheSlowBand(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const laptop = add('laptop', router.lab, AT.slowLaptop, names);
  return associate(withInternet(laptop.lab, router.id), laptop.id);
}

/**
 * Level 14: two computers wired to the router and both carrying the same hand-set address, so
 * neither of them navigates until one of the two gives it up (S103).
 */
function duplicateAddresses(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const first = add('desktop', router.lab, AT.left, names);
  const second = add('desktop', first.lab, AT.middleLeft, names);
  const wiredFirst = connect(
    second.lab,
    { deviceId: first.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan1' },
  );
  const wiredBoth = connect(
    wiredFirst,
    { deviceId: second.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan2' },
  );
  const online = withInternet(wiredBoth, router.id);
  return manually(manually(online, first.id, '192.168.1.50'), second.id, '192.168.1.50');
}

/**
 * Level 15 (D78): the phone at the back, joined once — back then, when it still stood under the
 * router — and then carried out of reach, and a repeater at the wrong end of the classroom, 580
 * units from the router and therefore joined to nothing. Moving the repeater is the answer, so
 * the repeater is the only device the level leaves free to move.
 */
function misplacedRepeater(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.repeaterRoomRouter, names);
  const phone = add('phone', router.lab, AT.middleLeft, names);
  const joined = associate(phone.lab, phone.id);
  const carriedToTheBack = moveDevice(joined, phone.id, AT.farPhone);
  const repeater = add('repeater', carriedToTheBack, AT.misplacedRepeater, names);
  return withInternet(repeater.lab, router.id);
}

/**
 * Level 16 (D79): three computers on automatic addressing, a laptop with a hand-set address of
 * another network, and a DHCP range of two addresses — 10 and 11 — for the three that ask for
 * one. Two different faults on screen at once, and two repairs needed.
 */
function exhaustedRange(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.router, names);
  const labSwitch = add('switch', router.lab, AT.switchDevice, names);
  const first = add('desktop', labSwitch.lab, AT.left, names);
  const second = add('desktop', first.lab, AT.middleLeft, names);
  const third = add('desktop', second.lab, AT.middleRight, names);
  const laptop = add('laptop', third.lab, AT.right, names);

  const wiredSwitch = connect(
    laptop.lab,
    { deviceId: labSwitch.id, portId: 'p1' },
    { deviceId: router.id, portId: 'lan1' },
  );
  const wiredFirst = connect(
    wiredSwitch,
    { deviceId: first.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p2' },
  );
  const wiredSecond = connect(
    wiredFirst,
    { deviceId: second.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p3' },
  );
  const wiredThird = connect(
    wiredSecond,
    { deviceId: third.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p4' },
  );
  const wiredLaptop = connect(
    wiredThird,
    { deviceId: laptop.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan2' },
  );
  const ranged = unwrap(setDhcpRange(withInternet(wiredLaptop, router.id), 10, 11));
  return manually(ranged, laptop.id, '192.168.2.50');
}

/**
 * Level 17 (D80): the three faults of the house, one per theme. The radio of the router is off —
 * and that is what dropped the join of the phone, which then stood, and still stands, 584 units
 * away, out of reach of the router and inside the reach of one repeater — while the PC carries a
 * gateway that is not the router's. The router and the phone may not move: the repeater is the
 * answer to the distance.
 */
function houseWithThreeFaults(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.houseRouter, names);
  const phone = add('phone', router.lab, AT.middleLeft, names);
  const joined = associate(phone.lab, phone.id);
  const carriedToTheBack = moveDevice(joined, phone.id, AT.farPhone);
  const pc = add('desktop', carriedToTheBack, AT.housePc, names);
  const wiredPc = connect(
    pc.lab,
    { deviceId: pc.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan1' },
  );
  const wrongGateway = manually(wiredPc, pc.id, '192.168.1.60', '192.168.1.254');
  return unwrap(setWifiEnabled(withInternet(wrongGateway, router.id), router.id, false));
}

/**
 * Level 18 (D87, S109, D107): the flat of students. The fibre reaches the hall, where the router
 * stands, and nothing else is plugged in: the TV of the living room, one laptop in each bedroom and
 * the phone of the kitchen carry their radio on and are not joined to anything. Every one of the
 * four is still inside the 2,4 GHz reach of the router with the walls of `FLAT_WALLS` (D103), so
 * the answer is the WAN cable and four joins: no repeater and no switch (S109).
 */
function studentsFlat(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.flatRouter, names);
  const tv = add('tv', router.lab, AT.flatTv, names);
  const phone = add('phone', tv.lab, AT.flatPhone, names);
  const frontLaptop = add('laptop', phone.lab, AT.flatLaptopFront, names);
  const lab = add('laptop', frontLaptop.lab, AT.flatLaptopBack, names).lab;
  // The plan travels with the lab (D117): after the walls, so a saved lab keeps its field order.
  return {
    ...lab,
    walls: wallsOfHouse(FLAT_WALLS),
    rooms: roomsOfHouse(FLAT_ROOMS),
    sockets: socketsOfHouse(FLAT_SOCKETS),
    plan: 'el-piso-de-estudiantes',
  };
}

/**
 * Level 19 (D87, S109, D107): the family house. The router shares the living room with the TV and
 * the console; the study holds two desktops — cable only, so they cannot dodge the distance — and
 * the printer; the back bedroom is out of reach of both bands, by its distance and by the wall of
 * the living room (D103), so a repeater halfway is the only way to bring the laptop and the phone
 * in. One repeater, which is what the house allows.
 */
function familyHouse(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.familyRouter, names);
  const tv = add('tv', router.lab, AT.familyTv, names);
  const consoleDevice = add('console', tv.lab, AT.familyConsole, names);
  const printer = add('printer', consoleDevice.lab, AT.familyPrinter, names);
  const firstDesktop = add('desktop', printer.lab, AT.familyDesktopFirst, names);
  const secondDesktop = add('desktop', firstDesktop.lab, AT.familyDesktopSecond, names);
  const laptop = add('laptop', secondDesktop.lab, AT.familyLaptop, names);
  const lab = add('phone', laptop.lab, AT.familyPhone, names).lab;
  // D117: the living room and the study have a socket, the bedroom of the back row does not (S131).
  return {
    ...lab,
    walls: wallsOfHouse(FAMILY_WALLS),
    rooms: roomsOfHouse(FAMILY_ROOMS),
    sockets: socketsOfHouse(FAMILY_SOCKETS),
    plan: 'la-casa-familiar',
  };
}

/**
 * Level 20 (D87, S109, D107): the house with an office. Five desktops — three in the office, one in
 * each bedroom — against four LAN ports, so the switch the student adds is not a decoration; and
 * the garden phone stands 525 units away, out of both circles even with the walls (D103), so a
 * repeater is needed as well. The living room holds the router, the TV and the console, the printer
 * waits in the office and the laptop in one of the bedrooms.
 */
function houseWithOffice(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.officeRouter, names);
  const tv = add('tv', router.lab, AT.officeTv, names);
  const consoleDevice = add('console', tv.lab, AT.officeConsole, names);
  const printer = add('printer', consoleDevice.lab, AT.officePrinter, names);
  const first = add('desktop', printer.lab, AT.officeDesktopFirst, names);
  const second = add('desktop', first.lab, AT.officeDesktopSecond, names);
  const third = add('desktop', second.lab, AT.officeDesktopThird, names);
  const bedroom = add('desktop', third.lab, AT.officeDesktopBedroom, names);
  const secondBedroom = add('desktop', bedroom.lab, AT.officeDesktopSecondBedroom, names);
  const laptop = add('laptop', secondBedroom.lab, AT.officeLaptop, names);
  const phone = add('phone', laptop.lab, AT.officePhone, names);
  const lab = add('phone', phone.lab, AT.officeGardenPhone, names).lab;
  // D124: a socket wherever a desktop is cabled away from the router, and none in the kitchen nor
  // in the garden.
  return {
    ...lab,
    walls: wallsOfHouse(OFFICE_WALLS),
    rooms: roomsOfHouse(OFFICE_ROOMS),
    sockets: socketsOfHouse(OFFICE_SOCKETS),
    plan: 'la-casa-con-oficina',
  };
}

/**
 * Level 21 (D109, S111, D111): the house of the grandparents. The fibre arrives at the living
 * room, at the left end of a long house, and the router stands there with the TV and the desktop.
 * The bedroom at the end of the row is the lesson: its laptop is inside the 2,4 GHz radius and
 * behind the walls of the row, and its phone is out by its distance too, so one repeater halfway —
 * and never at either end — is the only way to bring the two of them in (D103). One repeater, which
 * is what the house allows, and no switch at all.
 */
function grandparentsHouse(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.grandparentsRouter, names);
  const tv = add('tv', router.lab, AT.grandparentsTv, names);
  const desktopDevice = add('desktop', tv.lab, AT.grandparentsDesktop, names);
  const printer = add('printer', desktopDevice.lab, AT.grandparentsPrinter, names);
  const laptop = add('laptop', printer.lab, AT.grandparentsLaptop, names);
  const lab = add('phone', laptop.lab, AT.grandparentsPhone, names).lab;
  // D124: the living room and the kitchen, the pair a cable could cross; the far bedroom stays
  // without a socket and its laptop on the WiFi (S131).
  return {
    ...lab,
    walls: wallsOfHouse(GRANDPARENTS_WALLS),
    rooms: roomsOfHouse(GRANDPARENTS_ROOMS),
    sockets: socketsOfHouse(GRANDPARENTS_SOCKETS),
    plan: 'la-casa-de-los-abuelos',
  };
}

/**
 * Level 22 (D109, D112): the big shared flat. The router shares the living room with the five
 * computers of the flatmates — no radio at all, so five cables — the smart TV and the shared
 * printer, while the three bedrooms hold a console, two laptops and a phone and live on the WiFi.
 * The four LAN sockets of the router cannot feed five computers, so a switch is the answer of the
 * living room; the bedrooms join the router, the console of the first one on 2,4 GHz because of the
 * wall it crosses; and no device of the flat needs a repeater, which is why the house allows none.
 */
function sharedFlat(names: DeviceNames): Lab {
  const router = add('router', createLab(), AT.sharedFlatRouter, names);
  const firstDesktop = add('desktop', router.lab, AT.sharedFlatDesktopFirst, names);
  const secondDesktop = add('desktop', firstDesktop.lab, AT.sharedFlatDesktopSecond, names);
  const thirdDesktop = add('desktop', secondDesktop.lab, AT.sharedFlatDesktopThird, names);
  const fourthDesktop = add('desktop', thirdDesktop.lab, AT.sharedFlatDesktopFourth, names);
  const fifthDesktop = add('desktop', fourthDesktop.lab, AT.sharedFlatDesktopFifth, names);
  const tv = add('tv', fifthDesktop.lab, AT.sharedFlatTv, names);
  const printer = add('printer', tv.lab, AT.sharedFlatPrinter, names);
  const consoleDevice = add('console', printer.lab, AT.sharedFlatConsole, names);
  const firstLaptop = add('laptop', consoleDevice.lab, AT.sharedFlatLaptopFirst, names);
  const secondLaptop = add('laptop', firstLaptop.lab, AT.sharedFlatLaptopSecond, names);
  const lab = add('phone', secondLaptop.lab, AT.sharedFlatPhone, names).lab;
  // D124: the living room of the switch and the far bedroom; the other two bedrooms keep no
  // socket, so their console and their laptop go on the WiFi (S131).
  return {
    ...lab,
    walls: wallsOfHouse(SHARED_FLAT_WALLS),
    rooms: roomsOfHouse(SHARED_FLAT_ROOMS),
    sockets: socketsOfHouse(SHARED_FLAT_SOCKETS),
    plan: 'el-piso-compartido',
  };
}

/**
 * D143: the free lab of a house for «Diseñar proyecto» — its walls, rooms, sockets and plan, with
 * the Internet node and the router at the place of the level, and no other device. Everything is
 * copied so the teacher's edits never touch the cached level.
 */
export function emptyHouseLab(level: Level): Lab {
  const base = level.startLab;
  const devices = base.devices
    .filter((device) => device.kind === 'internet' || device.kind === 'router')
    .map((device) => ({ ...device, position: { ...device.position } }));
  const kept = new Set(devices.map((device) => device.id));
  const links = base.links
    .filter((link) => kept.has(link.a.deviceId) && kept.has(link.b.deviceId))
    .map((link) => ({ id: link.id, a: { ...link.a }, b: { ...link.b } }));
  return {
    ...base,
    devices,
    links,
    router: base.router === null ? null : { ...base.router },
    ...(base.walls === undefined ? {} : { walls: base.walls.map((wall) => ({ ...wall })) }),
    ...(base.rooms === undefined
      ? {}
      : { rooms: base.rooms.map((room) => ({ id: room.id, rect: { ...room.rect } })) }),
    ...(base.sockets === undefined ? {} : { sockets: base.sockets.map((socket) => ({ ...socket })) }),
  };
}

/**
 * Every start lab and every goal of one language, built once and cached per language (D44):
 * `deviceNames('es')` and `deviceNames('en')` are stable objects, so the twenty-two levels of the
 * language on screen are built the first time they are asked for and reused afterwards.
 */
const CACHE = new WeakMap<DeviceNames, Level[]>();

/**
 * The levels of S72, S74, D71 and D75, as data, each with the difficulty it declares (S75). Every
 * start lab is built with the plain domain mutators — the same ones the student will use to
 * fix it — so a level is a lab the app itself could have produced, and every mistake in it is
 * a mistake the app allows. Titles and briefs live in the i18n catalogues (S71); the domain
 * carries only ids.
 *
 * The names of the devices are the ones of the language the level is built in (D44), and the
 * goals of a level are written while that same lab is being built (R2-001): `born(kind, n)`
 * spells the name the builder just gave the device, `idOf` looks that name up in the lab of this
 * very build, and the goal keeps the id it finds. So a goal never reads a name again: renaming a
 * device after the level is entered does not touch it. What a goal does depend on is the build
 * that created it — the default names of that language — which is why the two languages build
 * two sets of levels, and why a level is only asked about the lab the app handed over. The
 * `device-named` goals are the exception, and say so: they compare the name on screen with the
 * literal target the level asks for (`Router-2B`, `PC-Docente`), in any language.
 */
export function levelsIn(names: DeviceNames = DEFAULT_DEVICE_NAMES): Level[] {
  const cached = CACHE.get(names);
  if (cached !== undefined) return cached;

  const built = buildLevels(names);
  CACHE.set(names, built);
  return built;
}

function buildLevels(names: DeviceNames): Level[] {
  /** The name a device of `kind` was born with in this build (D44). */
  const born = (kind: DeviceKind, n: number) => `${names[kind]}-${n}`;

  const LAB_1 = cablelessLaptop(names);
  const LAB_2 = labWithoutWanCable(names);
  const LAB_3 = unassociatedLaptop(names);
  const LAB_4 = disconnectedClassroom(names);
  const LAB_5 = wrongManualAddress(names);
  const LAB_6 = mixedFailures(names);
  const LAB_7 = scatteredClassroom(names);
  const LAB_8 = misplacedManualAddresses(names);
  const LAB_9 = classroomInAnotherNetwork(names);
  const LAB_10 = unnamedClassroom(names);
  const LAB_11 = phoneAtTheBack(names);
  const LAB_12 = wifiSwitchedOff(names);
  const LAB_13 = laptopOnTheSlowBand(names);
  const LAB_14 = duplicateAddresses(names);
  const LAB_15 = misplacedRepeater(names);
  const LAB_16 = exhaustedRange(names);
  const LAB_17 = houseWithThreeFaults(names);
  const LAB_18 = studentsFlat(names);
  const LAB_19 = familyHouse(names);
  const LAB_20 = houseWithOffice(names);
  const LAB_21 = grandparentsHouse(names);
  const LAB_22 = sharedFlat(names);

  return [
    { id: 'enchufa-portatil', order: 1, difficulty: 'easy', startLab: LAB_1, goals: [online(LAB_1, born('laptop', 1))] },
    {
      id: 'falta-cable-internet',
      order: 2,
      difficulty: 'easy',
      startLab: LAB_2,
      goals: [online(LAB_2, born('desktop', 1))],
    },
    {
      id: 'wifi-sin-enganchar',
      order: 3,
      difficulty: 'easy',
      startLab: LAB_3,
      goals: [online(LAB_3, born('laptop', 1))],
    },
    {
      id: 'switch-del-aula',
      order: 4,
      difficulty: 'medium',
      startLab: LAB_4,
      goals: [
        online(LAB_4, born('desktop', 1)),
        online(LAB_4, born('desktop', 2)),
        online(LAB_4, born('desktop', 3)),
      ],
    },
    {
      id: 'ip-puesta-a-mano',
      order: 5,
      difficulty: 'hard',
      startLab: LAB_5,
      goals: [{ kind: 'manual-online', deviceId: idOf(LAB_5, born('laptop', 1)) }],
    },
    {
      id: 'lio-de-cables',
      order: 6,
      difficulty: 'medium',
      startLab: LAB_6,
      goals: [
        online(LAB_6, born('desktop', 1)),
        online(LAB_6, born('phone', 1)),
        online(LAB_6, born('laptop', 1)),
      ],
    },
    {
      id: 'monta-el-aula',
      order: 7,
      difficulty: 'medium',
      startLab: LAB_7,
      goals: [
        online(LAB_7, born('desktop', 1)),
        online(LAB_7, born('desktop', 2)),
        online(LAB_7, born('laptop', 1)),
      ],
    },
    {
      id: 'reparto-de-direcciones',
      order: 8,
      difficulty: 'hard',
      startLab: LAB_8,
      goals: [
        { kind: 'manual-online', deviceId: idOf(LAB_8, born('laptop', 1)) },
        { kind: 'manual-online', deviceId: idOf(LAB_8, born('laptop', 2)) },
        online(LAB_8, born('phone', 1)),
      ],
    },
    // S74: two challenges of concrete configuration, added after the eight of S72 and leaving
    // them exactly as they were. Level 9 asks for the network of the classroom and one exact
    // address; level 10, for the names of two devices.
    {
      id: 'la-red-del-otro-aula',
      order: 9,
      difficulty: 'hard',
      startLab: LAB_9,
      goals: [
        { kind: 'router-network', lanIp: '192.168.5.1', dhcpStart: 100, dhcpEnd: 200 },
        {
          kind: 'address-is',
          deviceId: idOf(LAB_9, born('laptop', 1)),
          ip: '192.168.5.10',
          gateway: '192.168.5.1',
        },
      ],
    },
    {
      id: 'el-aula-rotulada',
      order: 10,
      difficulty: 'easy',
      startLab: LAB_10,
      goals: [
        { kind: 'device-named', deviceId: idOf(LAB_10, names.router), name: 'Router-2B' },
        { kind: 'device-named', deviceId: idOf(LAB_10, born('desktop', 1)), name: 'PC-Docente' },
      ],
    },
    // D71: the eleventh, orange, added after the ten of S72 and S74 without touching them. The
    // phone has to reach the Internet and the router and the phone have to stay where the level
    // put them, which leaves the repeater as the only answer. The goal of «siguen en su sitio»
    // starts green on purpose: it is the frame of the level, not its answer.
    {
      id: 'el-movil-del-fondo',
      order: 11,
      difficulty: 'medium',
      startLab: LAB_11,
      goals: [
        online(LAB_11, born('phone', 1)),
        {
          kind: 'stays-put',
          devices: [
            { deviceId: idOf(LAB_11, names.router), position: { ...AT.farRouter } },
            { deviceId: idOf(LAB_11, born('phone', 1)), position: { ...AT.farPhone } },
          ],
        },
      ],
    },
    // D75 and D76: the six of S103, two of each tier. Level 12 asks for the radio of the router
    // back — and for the two devices to join again — because switching it off dropped them.
    {
      id: 'la-wifi-apagada',
      order: 12,
      difficulty: 'easy',
      startLab: LAB_12,
      // D82: through the WiFi of the router, so cabling the laptop does not count as joining it.
      goals: [
        { kind: 'wifi-via', deviceId: idOf(LAB_12, born('laptop', 1)), emitterId: idOf(LAB_12, names.router) },
        { kind: 'wifi-via', deviceId: idOf(LAB_12, born('phone', 1)), emitterId: idOf(LAB_12, names.router) },
      ],
    },
    // D77: the laptop already navigates; what it does not do is use the fast band. The router may
    // not move, so the only way is to walk the laptop in.
    {
      id: 'mas-rapido-en-5ghz',
      order: 13,
      difficulty: 'easy',
      startLab: LAB_13,
      goals: [
        { kind: 'band-is', deviceId: idOf(LAB_13, born('laptop', 1)), band: '5' },
        {
          kind: 'stays-put',
          devices: [{ deviceId: idOf(LAB_13, names.router), position: { ...AT.router } }],
        },
      ],
    },
    // The two computers of level 14 wear the same address and both goals are red until one of the
    // two gives it up: automatic addressing or a free address are the two repairs of S103.
    {
      id: 'dos-con-la-misma-ip',
      order: 14,
      difficulty: 'medium',
      startLab: LAB_14,
      goals: [online(LAB_14, born('desktop', 1)), online(LAB_14, born('desktop', 2))],
    },
    // D78: the repeater is the only device free to move, and moving it into the coverage of the
    // router is the whole answer — the phone was joined before it was carried to the back.
    {
      id: 'el-repetidor-mal-puesto',
      order: 15,
      difficulty: 'medium',
      startLab: LAB_15,
      goals: [
        // D82: through the repeater the level already has, so adding a second one is not the answer.
        {
          kind: 'wifi-via',
          deviceId: idOf(LAB_15, born('phone', 1)),
          emitterId: idOf(LAB_15, born('repeater', 1)),
        },
        {
          kind: 'stays-put',
          devices: [
            { deviceId: idOf(LAB_15, names.router), position: { ...AT.repeaterRoomRouter } },
            { deviceId: idOf(LAB_15, born('phone', 1)), position: { ...AT.farPhone } },
          ],
        },
      ],
    },
    // D79: every computer has to navigate, which takes the two repairs of the level: the range of
    // the DHCP and the address that does not belong to the subnet.
    {
      id: 'se-acabaron-las-direcciones',
      order: 16,
      difficulty: 'hard',
      startLab: LAB_16,
      goals: [
        online(LAB_16, born('desktop', 1)),
        online(LAB_16, born('desktop', 2)),
        online(LAB_16, born('desktop', 3)),
        online(LAB_16, born('laptop', 1)),
      ],
    },
    // D80: three faults, one per theme. The phone and the PC have to navigate and the router and
    // the phone have to stay where the level put them, which leaves the repeater as the answer to
    // the distance and the gateway as the third repair.
    {
      id: 'la-casa-con-tres-averias',
      order: 17,
      difficulty: 'hard',
      startLab: LAB_17,
      goals: [
        online(LAB_17, born('phone', 1)),
        online(LAB_17, born('desktop', 1)),
        {
          kind: 'stays-put',
          devices: [
            { deviceId: idOf(LAB_17, names.router), position: { ...AT.houseRouter } },
            { deviceId: idOf(LAB_17, born('phone', 1)), position: { ...AT.farPhone } },
          ],
        },
      ],
    },
    // D87 and S109: the three houses of «Proyectos», appended after the seventeen of the walk.
    // They start plugged into nothing — no WAN cable, the radio of the router on, every client on
    // its radio and joined to nothing — and the goal is always the same one: every connectable
    // device of the house navigates. What changes between them is the layout, which is the lesson.
    //
    // D93: each house also declares its goals of «buen diseño» (S113) and the material it allows.
    // The three sets are proven together in `levelSolvability.test.ts`, with the devices where the
    // level put them: every goal of a house is reachable at once within its cap.
    {
      id: 'el-piso-de-estudiantes',
      order: 18,
      difficulty: 'easy',
      category: 'project',
      startLab: LAB_18,
      goals: [
        online(LAB_18, born('tv', 1)),
        online(LAB_18, born('phone', 1)),
        online(LAB_18, born('laptop', 1)),
        online(LAB_18, born('laptop', 2)),
      ],
      // D93: the TV by cable, because the living room sits 304 units from the router — inside the
      // 5 GHz circle, so a cable is a choice and not a trick — and the two laptops with names of
      // their own, spelled with the word for a laptop in the language of this build (D44).
      designGoals: [
        { kind: 'wired-online', deviceId: idOf(LAB_18, born('tv', 1)) },
        { kind: 'device-named', deviceId: idOf(LAB_18, born('laptop', 1)), name: `${names.laptop}-Ana` },
        { kind: 'device-named', deviceId: idOf(LAB_18, born('laptop', 2)), name: `${names.laptop}-Leo` },
      ],
      materialLimit: { switch: 0, repeater: 0 },
    },
    {
      id: 'la-casa-familiar',
      order: 19,
      difficulty: 'medium',
      category: 'project',
      startLab: LAB_19,
      goals: [
        online(LAB_19, born('tv', 1)),
        online(LAB_19, born('console', 1)),
        online(LAB_19, born('printer', 1)),
        online(LAB_19, born('desktop', 1)),
        online(LAB_19, born('desktop', 2)),
        online(LAB_19, born('laptop', 1)),
        online(LAB_19, born('phone', 1)),
      ],
      // D93: the console by cable, the shared printer with a manual address and the TV on 5 GHz —
      // it stands 169 units from the router, so the fast band is the one `wifiLinkFor` gives it.
      // The cap allows the one repeater the back bedroom needs and not a switch.
      designGoals: [
        { kind: 'wired-online', deviceId: idOf(LAB_19, born('console', 1)) },
        { kind: 'manual-online', deviceId: idOf(LAB_19, born('printer', 1)) },
        { kind: 'band-is', deviceId: idOf(LAB_19, born('tv', 1)), band: '5' },
      ],
      materialLimit: { switch: 0, repeater: 1 },
    },
    {
      id: 'la-casa-con-oficina',
      order: 20,
      difficulty: 'hard',
      category: 'project',
      startLab: LAB_20,
      goals: [
        online(LAB_20, born('tv', 1)),
        online(LAB_20, born('console', 1)),
        online(LAB_20, born('printer', 1)),
        online(LAB_20, born('desktop', 1)),
        online(LAB_20, born('desktop', 2)),
        online(LAB_20, born('desktop', 3)),
        online(LAB_20, born('desktop', 4)),
        online(LAB_20, born('desktop', 5)),
        online(LAB_20, born('laptop', 1)),
        online(LAB_20, born('phone', 1)),
        online(LAB_20, born('phone', 2)),
      ],
      // D93: the console by cable, the printer of the office with a manual address and with a name
      // of its own — spelled with the word for an office in the language of this build (D44) — and
      // the one switch and one repeater the house needs as its cap.
      designGoals: [
        { kind: 'wired-online', deviceId: idOf(LAB_20, born('console', 1)) },
        { kind: 'manual-online', deviceId: idOf(LAB_20, born('printer', 1)) },
        {
          kind: 'device-named',
          deviceId: idOf(LAB_20, born('printer', 1)),
          name: `${names.printer}-${names.office}`,
        },
      ],
      materialLimit: { switch: 1, repeater: 1 },
    },
    // D109 and D111: the fourth house, the one of S125 with many walls and the router at one end.
    // Its lesson is the walls of the long row, which take the WiFi away from a bedroom that the
    // distance alone would reach, and the two ways out that are not WiFi: the cable of the desktop
    // without a radio and the cable of the TV, which is a choice of design.
    {
      id: 'la-casa-de-los-abuelos',
      order: 21,
      difficulty: 'medium',
      category: 'project',
      startLab: LAB_21,
      goals: [
        online(LAB_21, born('tv', 1)),
        online(LAB_21, born('desktop', 1)),
        online(LAB_21, born('printer', 1)),
        online(LAB_21, born('laptop', 1)),
        online(LAB_21, born('phone', 1)),
      ],
      // D113: the TV by cable — it stands 125 units from the router, inside the 5 GHz circle, so
      // the cable is a choice and not the only way out — the printer with a manual address and the
      // laptop with a name of its own, spelled with the word for a laptop in the language of this
      // build (D44). The cap allows the one repeater the far bedroom needs and not a switch (D111).
      designGoals: [
        { kind: 'wired-online', deviceId: idOf(LAB_21, born('tv', 1)) },
        { kind: 'manual-online', deviceId: idOf(LAB_21, born('printer', 1)) },
        {
          kind: 'device-named',
          deviceId: idOf(LAB_21, born('laptop', 1)),
          name: `${names.laptop}-Marta`,
        },
      ],
      materialLimit: { switch: 0, repeater: 1 },
    },
    // D109 and D112: the big shared flat, appended after the house of the grandparents. Many rooms
    // and many devices: a switch for the living room, the WiFi for the bedrooms and no repeater.
    {
      id: 'el-piso-compartido',
      order: 22,
      difficulty: 'medium',
      category: 'project',
      startLab: LAB_22,
      goals: [
        online(LAB_22, born('tv', 1)),
        online(LAB_22, born('console', 1)),
        online(LAB_22, born('printer', 1)),
        online(LAB_22, born('desktop', 1)),
        online(LAB_22, born('desktop', 2)),
        online(LAB_22, born('desktop', 3)),
        online(LAB_22, born('desktop', 4)),
        online(LAB_22, born('desktop', 5)),
        online(LAB_22, born('laptop', 1)),
        online(LAB_22, born('laptop', 2)),
        online(LAB_22, born('phone', 1)),
      ],
      // D113: the smart TV of the living room by cable — it stands next to the router, so the cable
      // is a choice and not a trick — the near bedroom on the fast band, which is the band its wall
      // still allows, and the shared printer with an address of its own. The cap is the one switch
      // the lesson needs and no repeater, because no device of the flat needs one (D112).
      designGoals: [
        { kind: 'wired-online', deviceId: idOf(LAB_22, born('tv', 1)) },
        { kind: 'band-is', deviceId: idOf(LAB_22, born('laptop', 1)), band: '5' },
        { kind: 'manual-online', deviceId: idOf(LAB_22, born('printer', 1)) },
      ],
      materialLimit: { switch: 1, repeater: 0 },
    },
  ];
}

/** An `online` goal for the device a level's lab named at build time. */
function online(lab: Lab, name: string): Goal {
  return { kind: 'online', deviceId: idOf(lab, name) };
}

/** The id a device got when its level was built, so goals read by role and not by index. */
function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the level has no device named ${name}`);
  return device.id;
}

/**
 * Adds one device and returns its id. `addDevice` appends the new device and returns the lab it
 * produced, so the device this call created is the last of the returned lab: reading it there is
 * how a builder learns the id of the device it just added, instead of guessing a name the data
 * of the level may change later (R2-003).
 */
function add(
  kind: DeviceKind,
  lab: Lab,
  position: Point,
  names: DeviceNames,
): { lab: Lab; id: string } {
  const next = unwrap(addDevice(lab, kind, position, names));
  const created = next.devices[next.devices.length - 1];
  return { lab: next, id: created.id };
}

function connect(lab: Lab, a: { deviceId: string; portId: string }, b: { deviceId: string; portId: string }): Lab {
  return unwrap(connectCable(lab, a, b));
}

/** The WAN line of the router: present in every level except the two that ask for it. */
function withInternet(lab: Lab, routerId: string): Lab {
  return connect(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
}

/** A client joined to the WiFi of the router: the join a level needs before it breaks something else. */
function associate(lab: Lab, deviceId: string): Lab {
  return unwrap(connectWifi(lab, deviceId, true));
}

/** A manual address in another network: the student has to read it and see why it fails. */
function manually(lab: Lab, deviceId: string, ip: string, gateway = '192.168.1.1'): Lab {
  return unwrap(setAddressing(lab, deviceId, { mode: 'manual', manualIp: ip, manualGateway: gateway }));
}

/** A broken builder chain is a programming error, never a state the student can reach. */
function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(`no se pudo construir un nivel: ${result.error}`);
  return result.value;
}
