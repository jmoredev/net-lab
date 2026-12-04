/**
 * The levels as data (S72, S74, D71): every level starts unsolved, is solvable with the plain
 * domain mutators — the same ones the student has —, cannot be dodged with DHCP where it teaches
 * manual addressing, cannot be bought by moving a device the level pins in place, and round-trips
 * through the case codec without being healed, so a level is a lab like any other (S70).
 */
import { describe, expect, it } from 'vitest';
import { decodeCase, encodeCase, type CaseData } from '../case';
import { WIFI_RANGE, isCovered, repeaterUplink } from '../coverage';
import { computeStatus } from '../diagnostics';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  moveDevice,
  renameDevice,
  setAddressing,
  setDhcpRange,
  setRouterLanIp,
  setWifiEnabled,
  type Lab,
  type Result,
} from '../lab';
import { LEVEL_IDS, evaluateGoals, isLevelComplete, levelsIn, type Level } from '../levels';
import { CAPABILITIES } from '../types';

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the fixture has no device named ${name}`);
  return device.id;
}

function level(id: string): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no level with id ${id}`);
  return found;
}

describe('the levels (S72, S74, D71)', () => {
  it('has eleven levels with unique ids and orders one to eleven', () => {
    expect(LEVELS).toHaveLength(11);
    expect(new Set(LEVELS.map((entry) => entry.id)).size).toBe(11);
    expect(LEVELS.map((entry) => entry.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('carries exactly the ids of the LevelId union, in the same order (R2-004)', () => {
    // The union is what the compiler checks the catalogue mapping against, so the data and the
    // union have to be the same ids: one list without the other is a level nobody can type.
    expect(LEVELS.map((entry) => entry.id)).toEqual([...LEVEL_IDS]);
    expect(new Set(LEVEL_IDS).size).toBe(LEVEL_IDS.length);
  });

  it('starts with every goal unmet in the ten levels that ask for a change', () => {
    for (const entry of LEVELS) {
      // D71: level 11 is the one level whose rule — «siguen en su sitio» — is true the moment it
      // starts, because the level has only just placed both devices. The test below says, on
      // purpose and out loud, that the level is unsolved all the same.
      if (entry.id === 'el-movil-del-fondo') continue;
      const states = evaluateGoals(entry.startLab, entry.goals);
      expect(states.some((state) => state.met), entry.id).toBe(false);
      expect(isLevelComplete(states), entry.id).toBe(false);
    }
  });

  it('starts level 11 unsolved, with the phone out of coverage and its rule already true', () => {
    const eleventh = level('el-movil-del-fondo');
    const states = evaluateGoals(eleventh.startLab, eleventh.goals);

    // The phone of the back of the classroom is outside both circles, and that is the fault (D66).
    const phoneId = idOf(eleventh.startLab, 'Smartphone-1');
    expect(computeStatus(eleventh.startLab)[phoneId]?.reason?.code).toBe('out-of-coverage');

    // Only the «siguen en su sitio» rule is green: it is the frame of the level, not its answer.
    const staysPut = states.filter((state) => state.goal.kind === 'stays-put');
    expect(staysPut).toHaveLength(1);
    expect(staysPut[0].met).toBe(true);
    expect(states.some((state) => !state.met)).toBe(true);
    expect(isLevelComplete(states)).toBe(false);
  });

  /**
   * S98 and D71: the radii are 450 and 270, and the phone of the eleventh level has to be out of
   * reach *and* reachable by a single repeater. A repeater joins the router while its centre is
   * inside 450 of it and serves any client inside 450 of itself, so a level solved with one hop
   * needs a router-to-phone distance between 540 and 900; with margin on both sides the window is
   * about 570 to 860, and the level sits at 805.
   */
  it('places the phone of level 11 within reach of one repeater, and not of the router (S98, D71)', () => {
    const start = level('el-movil-del-fondo').startLab;
    const positionOf = (kind: string) => {
      const device = start.devices.find((candidate) => candidate.kind === kind);
      if (device === undefined) throw new Error(`level 11 has no ${kind}`);
      return device.position;
    };
    const router = positionOf('router');
    const phone = positionOf('phone');
    const distance = Math.hypot(phone.x - router.x, phone.y - router.y);

    // Out of both circles, with margin above the big one.
    expect(distance).toBeGreaterThan(WIFI_RANGE['2.4'] * 1.2);
    // And near enough for a repeater halfway to be inside both circles with margin.
    expect(distance).toBeLessThan(WIFI_RANGE['2.4'] * 2 * 0.95);

    // The midpoint of the two is what the level teaches: it joins the router and covers the phone.
    const middle = { x: (router.x + phone.x) / 2, y: (router.y + phone.y) / 2 };
    const withRepeater = unwrap(addDevice(start, 'repeater', middle));
    const repeater = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, repeater)).not.toBeNull();
    expect(isCovered(withRepeater, phone)).toBe(true);
    expect(isCovered(start, phone)).toBe(false);
  });

  it('is not solved by moving the phone or the router (D71)', () => {
    const eleventh = level('el-movil-del-fondo');
    const start = eleventh.startLab;
    const phoneId = idOf(start, 'Smartphone-1');
    const routerId = idOf(start, 'Router');

    // Dragging the phone next to the router does give it the Internet, and the level stays red:
    // the devices the level pins are part of the answer, not an obstacle to walk around.
    const phoneDragged = unwrap(connectWifi(moveDevice(start, phoneId, { x: 220, y: 260 }), phoneId, true));
    expect(computeStatus(phoneDragged)[phoneId]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(phoneDragged, eleventh.goals))).toBe(false);

    // The other way round: the router walks to the back of the classroom, with the same result.
    const routerDragged = unwrap(connectWifi(moveDevice(start, routerId, { x: 1040, y: 480 }), phoneId, true));
    expect(computeStatus(routerDragged)[phoneId]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(routerDragged, eleventh.goals))).toBe(false);
  });

  it('keeps every WiFi client of every start lab inside the radii of L9 (S98, D63)', () => {
    // The levels of the walk were laid out for radii of 700 and 420; with 450 and 270 each client
    // that is meant to be reachable — every one except the phone of level 11 — has to stand inside
    // the big circle with room to spare, or a level would teach a WiFi that cannot reach its own
    // devices.
    for (const entry of LEVELS) {
      const router = entry.startLab.devices.find((device) => device.kind === 'router');
      if (router === undefined) continue;
      for (const device of entry.startLab.devices) {
        if (!CAPABILITIES[device.kind].wifi || device.kind === 'router' || device.kind === 'repeater') continue;
        if (entry.id === 'el-movil-del-fondo') continue;
        const distance = Math.hypot(
          device.position.x - router.position.x,
          device.position.y - router.position.y,
        );
        expect(distance, `${entry.id}: ${device.name}`).toBeLessThanOrEqual(WIFI_RANGE['2.4'] - 30);
      }
    }
  });

  it('starts the two levels of S74 with a classroom that already works', () => {
    // Level 9 and 10 ask for a configuration, not for a cable: nothing is broken in them, so
    // every client of the start lab reaches the Internet and only the goals are red (S74).
    for (const id of ['la-red-del-otro-aula', 'el-aula-rotulada']) {
      const start = level(id).startLab;
      const statuses = computeStatus(start);
      for (const device of start.devices) {
        if (device.kind === 'laptop' || device.kind === 'desktop') {
          expect(statuses[device.id]?.hasInternet, `${id}: ${device.name}`).toBe(true);
        }
      }
    }
  });

  it('is solvable: the domain mutators take every level to all goals met', () => {
    expect(isLevelComplete(evaluateGoals(solveLevel1(), level('enchufa-portatil').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel2(), level('falta-cable-internet').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel3(), level('wifi-sin-enganchar').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel4(), level('switch-del-aula').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel5(), level('ip-puesta-a-mano').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel6(), level('lio-de-cables').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel7(), level('monta-el-aula').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel8(), level('reparto-de-direcciones').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel9(), level('la-red-del-otro-aula').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel10(), level('el-aula-rotulada').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel11(), level('el-movil-del-fondo').goals))).toBe(true);
  });

  it('does not let DHCP dodge the levels that teach manual addressing', () => {
    const fifth = level('ip-puesta-a-mano');
    const dodged = unwrap(setAddressing(fifth.startLab, idOf(fifth.startLab, 'Laptop-1'), { mode: 'dhcp' }));
    const fifthStates = evaluateGoals(dodged, fifth.goals);
    expect(fifthStates[0].met).toBe(false);

    const eighth = level('reparto-de-direcciones');
    const dodgedFirst = unwrap(setAddressing(eighth.startLab, idOf(eighth.startLab, 'Laptop-1'), { mode: 'dhcp' }));
    const eighthStates = evaluateGoals(dodgedFirst, eighth.goals);
    expect(eighthStates[0].met).toBe(false);

    // Level 9 asks for one exact address too, so automatic addressing is not an answer (S73).
    const ninth = level('la-red-del-otro-aula');
    const moved = unwrap(setRouterLanIp(ninth.startLab, '192.168.5.1'));
    const ranged = unwrap(setDhcpRange(moved, 100, 200));
    const dodgedNinth = unwrap(setAddressing(ranged, idOf(ninth.startLab, 'Laptop-1'), { mode: 'dhcp' }));
    const ninthStates = evaluateGoals(dodgedNinth, ninth.goals);
    expect(ninthStates[1].met).toBe(false);
  });

  it('round-trips every start lab through the case codec without healing it', () => {
    for (const entry of LEVELS) {
      const encoded = encodeCase({ meta: null, lab: entry.startLab } satisfies CaseData);
      expect(encoded.ok, entry.id).toBe(true);
      if (!encoded.ok) continue;
      const decoded = decodeCase(encoded.payload);
      expect(decoded.ok, entry.id).toBe(true);
      if (!decoded.ok) continue;

      expect(decoded.data.lab.devices, entry.id).toHaveLength(entry.startLab.devices.length);
      // The codec carries the lab as it is: a broken level stays broken and a working one —
      // level 9 and 10 start with their classroom running — stays working (S70, S74).
      const before = computeStatus(entry.startLab);
      const statuses = computeStatus(decoded.data.lab);
      for (const device of decoded.data.lab.devices) {
        if (device.kind === 'laptop' || device.kind === 'desktop' || device.kind === 'phone') {
          expect(Boolean(statuses[device.id]?.hasInternet), `${entry.id}: ${device.name}`).toBe(
            Boolean(before[device.id]?.hasInternet),
          );
        }
      }
    }
  });
});

/**
 * S75: the difficulty of a level is data, fixed by what the level asks for and never by its
 * position in the suggested order. The mapping is the one the spec fixes, so a swap of two
 * numbers or a level left without its tier fails here instead of on a card.
 */
describe('the declared difficulty (S75)', () => {
  /** The mapping of S75, green, orange and red, one entry per level of S72 and S74. */
  const DIFFICULTY: [string, string][] = [
    ['enchufa-portatil', 'easy'],
    ['falta-cable-internet', 'easy'],
    ['wifi-sin-enganchar', 'easy'],
    ['switch-del-aula', 'medium'],
    ['ip-puesta-a-mano', 'hard'],
    ['lio-de-cables', 'medium'],
    ['monta-el-aula', 'medium'],
    ['reparto-de-direcciones', 'hard'],
    ['la-red-del-otro-aula', 'hard'],
    ['el-aula-rotulada', 'easy'],
    // D71: the eleventh, orange, because it asks for a repeater and nothing else.
    ['el-movil-del-fondo', 'medium'],
  ];

  it('gives every level one of the three difficulties', () => {
    for (const entry of LEVELS) {
      expect(['easy', 'medium', 'hard'], entry.id).toContain(entry.difficulty);
    }
  });

  it('carries the mapping of the spec, level by level', () => {
    expect(LEVELS.map((entry) => [entry.id, entry.difficulty])).toEqual(DIFFICULTY);
  });
});

/** Level 1: one cable from the laptop to a LAN port of the router. */
function solveLevel1(): Lab {
  const start = level('enchufa-portatil').startLab;
  return unwrap(
    connectCable(start, { deviceId: idOf(start, 'Laptop-1'), portId: 'eth' }, { deviceId: idOf(start, 'Router'), portId: 'lan1' }),
  );
}

/** Level 2: the WAN cable from the router to the Internet node. */
function solveLevel2(): Lab {
  const start = level('falta-cable-internet').startLab;
  return unwrap(
    connectCable(start, { deviceId: idOf(start, 'Router'), portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
  );
}

/** Level 3: join the WiFi network. */
function solveLevel3(): Lab {
  const start = level('wifi-sin-enganchar').startLab;
  return unwrap(connectWifi(start, idOf(start, 'Laptop-1'), true));
}

/** Level 4: three PCs into the switch, and the switch into the router. */
function solveLevel4(): Lab {
  const start = level('switch-del-aula').startLab;
  const switchToRouter = unwrap(
    connectCable(start, { deviceId: idOf(start, 'Switch-1'), portId: 'p1' }, { deviceId: idOf(start, 'Router'), portId: 'lan1' }),
  );
  const first = unwrap(
    connectCable(switchToRouter, { deviceId: idOf(start, 'PC-1'), portId: 'eth' }, { deviceId: idOf(start, 'Switch-1'), portId: 'p2' }),
  );
  const second = unwrap(
    connectCable(first, { deviceId: idOf(start, 'PC-2'), portId: 'eth' }, { deviceId: idOf(start, 'Switch-1'), portId: 'p3' }),
  );
  return unwrap(
    connectCable(second, { deviceId: idOf(start, 'PC-3'), portId: 'eth' }, { deviceId: idOf(start, 'Switch-1'), portId: 'p4' }),
  );
}

/** Level 5: the same manual mode, in the network of the router this time. */
function solveLevel5(): Lab {
  const start = level('ip-puesta-a-mano').startLab;
  return unwrap(
    setAddressing(start, idOf(start, 'Laptop-1'), { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }),
  );
}

/** Level 6: one cable, one radio, one address. */
function solveLevel6(): Lab {
  const start = level('lio-de-cables').startLab;
  const pc = unwrap(
    connectCable(start, { deviceId: idOf(start, 'PC-1'), portId: 'eth' }, { deviceId: idOf(start, 'Router'), portId: 'lan2' }),
  );
  const radioOn = unwrap(setWifiEnabled(pc, idOf(start, 'Smartphone-1'), true));
  const joined = unwrap(connectWifi(radioOn, idOf(start, 'Smartphone-1'), true));
  return unwrap(
    setAddressing(joined, idOf(start, 'Laptop-1'), { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }),
  );
}

/** Level 7: the whole classroom, WAN line included, laptop over WiFi. */
function solveLevel7(): Lab {
  const start = level('monta-el-aula').startLab;
  const online = unwrap(
    connectCable(start, { deviceId: idOf(start, 'Router'), portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
  );
  const switchToRouter = unwrap(
    connectCable(online, { deviceId: idOf(start, 'Switch-1'), portId: 'p1' }, { deviceId: idOf(start, 'Router'), portId: 'lan1' }),
  );
  const first = unwrap(
    connectCable(switchToRouter, { deviceId: idOf(start, 'PC-1'), portId: 'eth' }, { deviceId: idOf(start, 'Switch-1'), portId: 'p2' }),
  );
  const second = unwrap(
    connectCable(first, { deviceId: idOf(start, 'PC-2'), portId: 'eth' }, { deviceId: idOf(start, 'Switch-1'), portId: 'p3' }),
  );
  return unwrap(connectWifi(second, idOf(start, 'Laptop-1'), true));
}

/** Level 8: two manual addresses in the right network, and a phone that joins. */
function solveLevel8(): Lab {
  const start = level('reparto-de-direcciones').startLab;
  const first = unwrap(
    setAddressing(start, idOf(start, 'Laptop-1'), { mode: 'manual', manualIp: '192.168.1.50', manualGateway: '192.168.1.1' }),
  );
  const second = unwrap(
    setAddressing(first, idOf(start, 'Laptop-2'), { mode: 'manual', manualIp: '192.168.1.60', manualGateway: '192.168.1.1' }),
  );
  return unwrap(connectWifi(second, idOf(start, 'Smartphone-1'), true));
}

/** Level 9: the other classroom network, and the laptop on the exact address it asks for. */
function solveLevel9(): Lab {
  const start = level('la-red-del-otro-aula').startLab;
  const moved = unwrap(setRouterLanIp(start, '192.168.5.1'));
  const ranged = unwrap(setDhcpRange(moved, 100, 200));
  return unwrap(
    setAddressing(ranged, idOf(start, 'Laptop-1'), {
      mode: 'manual',
      manualIp: '192.168.5.10',
      manualGateway: '192.168.5.1',
    }),
  );
}

/** Level 10: two devices labelled the way the classroom asks. */
function solveLevel10(): Lab {
  const start = level('el-aula-rotulada').startLab;
  const router = unwrap(renameDevice(start, idOf(start, 'Router'), 'Router-2B'));
  return unwrap(renameDevice(router, idOf(start, 'PC-1'), 'PC-Docente'));
}

/**
 * Level 11: a repeater between the router and the phone, and the phone joining through it (D71).
 * The point is the middle of the way, where both circles reach: 402 units from each end.
 */
function solveLevel11(): Lab {
  const start = level('el-movil-del-fondo').startLab;
  const withRepeater = unwrap(addDevice(start, 'repeater', { x: 500, y: 380 }));
  return unwrap(connectWifi(withRepeater, idOf(withRepeater, 'Smartphone-1'), true));
}
