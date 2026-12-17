/**
 * S138, S139, D128, D129 and D131: the mission of a teacher's case, its five goal kinds, the
 * devices each kind admits, and the stars a mission rates out of three.
 *
 * The goals are the ones of `levels.ts`, so their phrases and their evaluation are the ones the
 * student already knows; this file fixes which devices each kind may name (D131) and that the
 * stars of a mission come out of the same function the levels use (D129).
 */
import { describe, expect, it } from 'vitest';
import { computeStatus } from '../diagnostics';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  type Lab,
} from '../lab';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  MAX_MISSION_MATERIAL,
  MIN_MISSION_MATERIAL,
  eligibleDevicesFor,
  goalAcceptsDevice,
  missionIsComplete,
  missionStars,
  type Mission,
  type MissionGoal,
  type MissionGoalKind,
} from '../mission';
import {
  evaluateGoals,
  levelsIn,
  starsFor,
  starsOf,
  type Goal,
  type Level,
} from '../levels';
import { CAPABILITIES, type Device, type DeviceKind, type Result } from '../types';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

/** The five houses of «Proyectos» (S109, D109), the only levels with design goals and material. */
const HOUSES = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
] as const;

function level(id: Level['id']): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

/** One device of each kind, so a table can ask each goal kind about all of them at once. */
const ALL_KINDS: DeviceKind[] = [
  'router',
  'switch',
  'laptop',
  'desktop',
  'phone',
  'repeater',
  'tv',
  'console',
  'printer',
  'internet',
];

function deviceOfKind(kind: DeviceKind): Device {
  const capabilities = CAPABILITIES[kind];
  return {
    id: `probe-${kind}`,
    kind,
    name: capabilities.label,
    mac: null,
    position: { x: 0, y: 0 },
    ethernetEnabled: capabilities.ports.length > 0,
    wifiEnabled: capabilities.wifi,
    wifiAssociated: false,
    addressing: capabilities.addressable ? 'dhcp' : 'manual',
    manualIp: null,
    manualGateway: null,
  };
}

/** A lab with one device of every kind, which is what `eligibleDevicesFor` is asked about. */
function everyKindLab(): Lab {
  let lab = createLab();
  for (const [index, kind] of ALL_KINDS.entries()) {
    if (kind === 'internet') continue;
    lab = unwrap(addDevice(lab, kind, { x: 100 + index * 20, y: 100 + index * 20 }));
  }
  return lab;
}

describe('the limits of a mission (D128)', () => {
  it('pins the number of goals, the number of design goals and the material we accept', () => {
    expect([MAX_MISSION_GOALS, MAX_MISSION_DESIGN_GOALS]).toEqual([12, 6]);
    expect([MIN_MISSION_MATERIAL, MAX_MISSION_MATERIAL]).toEqual([0, 20]);
  });
});

describe('the devices each goal kind admits (D131)', () => {
  const ADMITTED: Record<MissionGoalKind, DeviceKind[]> = {
    // A client: never the Internet node, the router, a switch or a repeater.
    online: ['laptop', 'desktop', 'phone', 'tv', 'console', 'printer'],
    // A client with an Ethernet port.
    'wired-online': ['laptop', 'desktop', 'tv', 'console', 'printer'],
    // A client with a radio.
    'band-is': ['laptop', 'phone', 'tv', 'console', 'printer'],
    // A client that can hold an address of its own.
    'manual-online': ['laptop', 'desktop', 'phone', 'tv', 'console', 'printer'],
    // Any device but the Internet node, which is the one that never travels in any payload.
    'device-named': ['router', 'switch', 'laptop', 'desktop', 'phone', 'repeater', 'tv', 'console', 'printer'],
    // D145: a placement goal names no device of the lab, so it accepts none.
    placed: [],
  };

  it('accepts exactly the devices of its column, for every kind and every device', () => {
    for (const [kind, admitted] of Object.entries(ADMITTED) as [MissionGoalKind, DeviceKind[]][]) {
      for (const deviceKind of ALL_KINDS) {
        const expected = admitted.includes(deviceKind);
        expect(goalAcceptsDevice(kind, deviceOfKind(deviceKind)), `${kind} / ${deviceKind}`).toBe(expected);
      }
    }
  });

  it('offers, in the lab, exactly the devices it accepts', () => {
    const lab = everyKindLab();
    for (const [kind, admitted] of Object.entries(ADMITTED) as [MissionGoalKind, DeviceKind[]][]) {
      const offered = eligibleDevicesFor(kind, lab);
      expect(offered.map((device) => device.kind), kind).toEqual(
        lab.devices.filter((device) => admitted.includes(device.kind)).map((device) => device.kind),
      );
      // The Internet node is never on a list, because it is not in `lab.devices` as a candidate.
      expect(offered.some((device) => device.id === INTERNET_ID), kind).toBe(false);
    }
  });

  it('names a router, which is what the level 10 challenge asks for', () => {
    const lab = everyKindLab();
    const router = lab.devices.find((device) => device.kind === 'router');
    expect(router).toBeDefined();
    expect(goalAcceptsDevice('device-named', router as Device)).toBe(true);
    expect(goalAcceptsDevice('online', router as Device)).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------
 * A mission is met, and rated, with the pieces of the levels (D129)
 * ---------------------------------------------------------------------------------- */

interface Online {
  lab: Lab;
  routerId: string;
  laptopId: string;
}

/** A router with its line to the Internet and a laptop joined to it: the smallest lab online. */
function onlineLaptop(): Online {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
  const routerId = lab.devices[1].id;
  lab = unwrap(connectCable(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 300, y: 480 }));
  const laptopId = lab.devices[2].id;
  lab = unwrap(connectWifi(lab, laptopId, true));
  return { lab, routerId, laptopId };
}

/** A mission with the shapes D128 gives it: goals, design goals, material and locked devices. */
function mission(overrides: Partial<Mission> = {}): Mission {
  return {
    goals: [{ kind: 'online', deviceId: 'd2' }],
    designGoals: [],
    lockedIds: [],
    ...overrides,
  };
}

/** The ids of the lab the teacher handed over: its own devices are not the student's material. */
function startingIds(lab: Lab): string[] {
  return lab.devices.map((device) => device.id);
}

describe('missionIsComplete (D129)', () => {
  it('is met when every mandatory goal is met, and not before', () => {
    const { lab, laptopId } = onlineLaptop();
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];

    expect(missionIsComplete(mission({ goals }), lab)).toBe(true);

    // The same lab once the radio is off: the goal is answered by the domain, not by the caller.
    const unjoined = unwrap(connectWifi(lab, laptopId, false));
    expect(computeStatus(unjoined)[laptopId].hasInternet).toBe(false);
    expect(missionIsComplete(mission({ goals }), unjoined)).toBe(false);
  });

  it('is not met by a mission with no goal at all, because such a mission is not written', () => {
    const { lab } = onlineLaptop();
    expect(missionIsComplete(mission({ goals: [] }), lab)).toBe(false);
  });
});

describe('missionStars (D129, S139)', () => {
  it('gives no star while a mandatory goal is pending', () => {
    const { lab, laptopId } = onlineLaptop();
    const unjoined = unwrap(connectWifi(lab, laptopId, false));
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];

    expect(missionStars(mission({ goals }), unjoined, startingIds(unjoined))).toBe(0);
  });

  it('gives one star with the mission met and the design goals pending', () => {
    const { lab, laptopId } = onlineLaptop();
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];
    const design: MissionGoal[] = [{ kind: 'device-named', deviceId: laptopId, name: 'Laptop-Ana' }];

    expect(missionStars(mission({ goals, designGoals: design }), lab, startingIds(lab))).toBe(1);
  });

  it('gives two stars when the design is done but the material is over the limit', () => {
    const { lab, laptopId } = onlineLaptop();
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];
    const design: MissionGoal[] = [{ kind: 'device-named', deviceId: laptopId, name: laptopName(lab, laptopId) }];
    const withSwitch = unwrap(addDevice(lab, 'switch', { x: 120, y: 120 }));

    expect(
      missionStars(
        mission({ goals, designGoals: design, materialLimit: { switch: 0, repeater: 0 } }),
        withSwitch,
        startingIds(lab),
      ),
    ).toBe(2);

    const withRepeater = unwrap(addDevice(lab, 'repeater', { x: 460, y: 440 }));
    expect(
      missionStars(
        mission({ goals, designGoals: design, materialLimit: { switch: 0, repeater: 0 } }),
        withRepeater,
        startingIds(lab),
      ),
    ).toBe(2);
  });

  it('gives three stars when everything is met and nothing is over', () => {
    const { lab, laptopId } = onlineLaptop();
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];
    const design: MissionGoal[] = [{ kind: 'device-named', deviceId: laptopId, name: laptopName(lab, laptopId) }];

    expect(
      missionStars(
        mission({ goals, designGoals: design, materialLimit: { switch: 1, repeater: 1 } }),
        lab,
        startingIds(lab),
      ),
    ).toBe(3);
  });

  it('rates a mission with no extra like a project with no extra, which is three stars (D92)', () => {
    const { lab, laptopId } = onlineLaptop();
    const goals: MissionGoal[] = [{ kind: 'online', deviceId: laptopId }];

    // Nothing to add to the second step and no cap to exceed: the same vacuous answer `starsOf`
    // gives a project that declares no design goal and no material limit.
    expect(missionStars(mission({ goals }), lab, startingIds(lab))).toBe(3);
  });
});

function laptopName(lab: Lab, deviceId: string): string {
  const found = lab.devices.find((device) => device.id === deviceId);
  if (found === undefined) throw new Error(`the lab has no device ${deviceId}`);
  return found.name;
}

/* ------------------------------------------------------------------------------------
 * The levels keep their own stars, through the same generalised function (D129)
 * ---------------------------------------------------------------------------------- */

describe('starsOf keeps its answer through starsFor (D129, S141)', () => {
  /** Every client joined, which is how a house is met with no design goal done. */
  function joined(lab: Lab): Lab {
    let current = lab;
    for (const device of [...lab.devices]) {
      if (!CAPABILITIES[device.kind].wifi || !CAPABILITIES[device.kind].addressable) continue;
      const result = connectWifi(current, device.id, true);
      if (result.ok) current = result.value;
    }
    return current;
  }

  function withWan(lab: Lab): Lab {
    const router = lab.devices.find((device) => device.kind === 'router');
    if (router === undefined) return lab;
    const wired = connectCable(lab, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
    return wired.ok ? wired.value : lab;
  }

  it('rates every project level the same way through both doors', () => {
    for (const id of HOUSES) {
      const house = level(id);
      const starting = house.startLab.devices.map((device) => device.id);
      const labs = [house.startLab, withWan(house.startLab), joined(withWan(house.startLab))];
      for (const lab of labs) {
        expect(starsOf(house, lab), id).toBe(starsFor(house, lab, starting));
      }
    }
  });

  it('gives a classic challenge no stars through either door', () => {
    for (const levelOfWalk of LEVELS.filter((candidate) => candidate.category !== 'project')) {
      const starting = levelOfWalk.startLab.devices.map((device) => device.id);
      expect(starsOf(levelOfWalk, levelOfWalk.startLab), levelOfWalk.id).toBe(0);
      expect(starsFor(levelOfWalk, levelOfWalk.startLab, starting), levelOfWalk.id).toBe(0);
    }
  });
});

/**
 * The level's own goals are the same objects the mission uses, so a mission can carry a whole
 * level: this pins that a mission built out of a level's goals rates like the level does.
 */
describe('a mission built from a level rates like the level (D129)', () => {
  it('matches the flat of students over its start lab and its solved shapes', () => {
    const flat = level('el-piso-de-estudiantes');
    const starting = flat.startLab.devices.map((device) => device.id);
    // Every goal of the flat — four `online` and three of «buen diseño» — is one of the five kinds
    // of S138, which is why the levels are the same vocabulary the mission uses (D128).
    const asMission: Mission = {
      goals: flat.goals as MissionGoal[],
      designGoals: (flat.designGoals ?? []) as MissionGoal[],
      materialLimit: flat.materialLimit,
      lockedIds: [],
    };

    const labs = [flat.startLab, withInternet(flat.startLab), flatOnline(flat), flatDesigned(flat)];
    for (const lab of labs) {
      expect(starsOf(flat, lab)).toBe(missionStars(asMission, lab, starting));
    }
  });

  function withInternet(lab: Lab): Lab {
    const router = lab.devices.find((device) => device.kind === 'router');
    if (router === undefined) return lab;
    const wired = connectCable(lab, { deviceId: router.id, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
    return wired.ok ? wired.value : lab;
  }

  function byName(lab: Lab, name: string): string {
    const found = lab.devices.find((device) => device.name === name);
    if (found === undefined) throw new Error(`the lab has no device named ${name}`);
    return found.id;
  }

  function routerOf(lab: Lab): string {
    const found = lab.devices.find((device) => device.kind === 'router');
    if (found === undefined) throw new Error('the lab has no router');
    return found.id;
  }

  function flatOnline(flat: Level): Lab {
    let lab = withInternet(flat.startLab);
    for (const name of ['Smart TV-1', 'Smartphone-1', 'Laptop-1', 'Laptop-2']) {
      lab = unwrap(connectWifi(lab, byName(lab, name), true));
    }
    return lab;
  }

  function flatDesigned(flat: Level): Lab {
    let lab = flatOnline(flat);
    lab = unwrap(
      connectCable(
        lab,
        { deviceId: byName(lab, 'Smart TV-1'), portId: 'eth' },
        { deviceId: routerOf(lab), portId: 'lan1' },
      ),
    );
    return lab;
  }
});

/** A mission goal is a goal of a level (D128): the compiler checks it, and this pins the shape. */
function asLevelGoal(goal: MissionGoal): Goal {
  return goal;
}

describe('the mission goals are the goals of the levels (D128)', () => {
  it('hands a mission goal to the level machinery unchanged', () => {
    const goal: MissionGoal = { kind: 'band-is', deviceId: 'd2', band: '5' };

    expect(asLevelGoal(goal)).toEqual({ kind: 'band-is', deviceId: 'd2', band: '5' });
    // The lab has no `d2`, so the goal fails red instead of throwing, as any level goal does (S65).
    expect(evaluateGoals(createLab(), [asLevelGoal(goal)])[0].met).toBe(false);
  });
});
