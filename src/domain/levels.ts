import { computeStatus, effectiveMode } from './diagnostics';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  createLab,
  dhcpRangeIsValidFor,
  getDevice,
  setAddressing,
  setWifiEnabled,
  type Lab,
  type Result,
} from './lab';
import { isHostIp } from './subnet';
import { DEFAULT_DEVICE_NAMES, type DeviceKind, type DeviceNames, type Point } from './types';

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
 */
export type Goal =
  | { kind: 'online'; deviceId: string }
  | { kind: 'manual-online'; deviceId: string }
  | { kind: 'address-is'; deviceId: string; ip: string; gateway: string }
  | { kind: 'router-network'; lanIp: string; dhcpStart: number; dhcpEnd: number }
  | { kind: 'device-named'; deviceId: string; name: string }
  | { kind: 'stays-put'; devices: readonly StaysPutDevice[] };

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
 * The ids of the levels, in the order they were added: the eight of S72, the two of S74 and the
 * one of D71.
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
] as const;

/** The eleven ids a level can have (S72, S74, D71), as a union the compiler checks (R2-004). */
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
  /** A regular `Lab`, built with the same mutators as the example: no new schema (S70). */
  startLab: Lab;
  goals: Goal[];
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
  // The two goals that ask about the lab and not about one device never look one up.
  if (goal.kind === 'router-network') return routerNetworkIsMet(lab, goal);
  if (goal.kind === 'stays-put') return staysPutIsMet(lab, goal);

  const device = getDevice(lab, goal.deviceId);
  if (device === undefined) return false;
  if (goal.kind === 'device-named') return device.name === goal.name;

  const status = statuses[goal.deviceId];
  if (status === undefined) return false;
  if (goal.kind === 'online') return status.hasInternet;
  if (goal.kind === 'manual-online') return status.hasInternet && effectiveMode(device) === 'manual';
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

/** A level is complete when it asked for something and all of it is met (S69). */
export function isLevelComplete(states: GoalState[]): boolean {
  return states.length > 0 && states.every((state) => state.met);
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
} satisfies Record<string, Point>;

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
 * Every start lab and every goal of one language, built once and cached per language (D44):
 * `deviceNames('es')` and `deviceNames('en')` are stable objects, so the eleven levels of the
 * language on screen are built the first time they are asked for and reused afterwards.
 */
const CACHE = new WeakMap<DeviceNames, Level[]>();

/**
 * The levels of S72, S74 and D71, as data, each with the difficulty it declares (S75). Every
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

/** A manual address in another network: the student has to read it and see why it fails. */
function manually(lab: Lab, deviceId: string, ip: string, gateway = '192.168.1.1'): Lab {
  return unwrap(setAddressing(lab, deviceId, { mode: 'manual', manualIp: ip, manualGateway: gateway }));
}

/** A broken builder chain is a programming error, never a state the student can reach. */
function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(`no se pudo construir un nivel: ${result.error}`);
  return result.value;
}
