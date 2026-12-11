/**
 * The levels as data (S72, S74, D71): every level starts unsolved, is solvable with the plain
 * domain mutators — the same ones the student has —, cannot be dodged with DHCP where it teaches
 * manual addressing, cannot be bought by moving a device the level pins in place, and round-trips
 * through the case codec without being healed, so a level is a lab like any other (S70).
 */
import { describe, expect, it } from 'vitest';
import { decodeCase, encodeCase, type CaseInput } from '../case';
import { WIFI_RANGE, isCovered, repeaterUplink, wifiLinkFor } from '../coverage';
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
import { CAPABILITIES, type Device, type DeviceKind, type Point } from '../types';

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

/** The six levels of D75, the ones this tramo added after level 11. */
const NEW_LEVELS = [
  'la-wifi-apagada',
  'mas-rapido-en-5ghz',
  'dos-con-la-misma-ip',
  'el-repetidor-mal-puesto',
  'se-acabaron-las-direcciones',
  'la-casa-con-tres-averias',
] as const;

/**
 * The devices that the levels place out of the coverage on purpose, by level and by the name the
 * level gave them: the repeater challenge of D71, the two of D78 and D80, whose whole point is
 * that the router does not reach that far, the back bedroom of the family house and the garden of
 * the house with an office (S109). Naming the device and not the level keeps the rest of every
 * house under the rule, and the test below proves each of them really is out of reach — by its
 * distance, in the classic challenges, or by its distance or its walls in the houses (D103,
 * D107): the phone of the family bedroom is inside the 2,4 GHz radius and behind a wall.
 */
const OUT_OF_COVERAGE_DEVICES: Readonly<Record<string, readonly string[]>> = {
  'el-movil-del-fondo': ['Smartphone-1'],
  'el-repetidor-mal-puesto': ['Smartphone-1'],
  'la-casa-con-tres-averias': ['Smartphone-1'],
  'la-casa-familiar': ['Laptop-1', 'Smartphone-1'],
  'la-casa-con-oficina': ['Smartphone-2'],
  // D111: the far bedroom of the long house. The laptop is out because of the walls — inside the
  // 2,4 GHz radius and behind the wall of the living room — and the phone by its distance too.
  'la-casa-de-los-abuelos': ['Laptop-1', 'Smartphone-1'],
};

/** The one device of a kind a level puts on the canvas. */
function deviceOfKind(lab: Lab, kind: DeviceKind): Device {
  const device = lab.devices.find((candidate) => candidate.kind === kind);
  if (device === undefined) throw new Error(`the lab has no ${kind}`);
  return device;
}

/** The distance coverage is measured with: between positions, both axes at once (D63). */
function away(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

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
  it('has twenty-two levels with unique ids and orders one to twenty-two (S72, D109)', () => {
    expect(LEVELS).toHaveLength(22);
    expect(new Set(LEVELS.map((entry) => entry.id)).size).toBe(22);
    expect(LEVELS.map((entry) => entry.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
    ]);
  });

  it('carries exactly the ids of the LevelId union, in the same order (R2-004)', () => {
    // The union is what the compiler checks the catalogue mapping against, so the data and the
    // union have to be the same ids: one list without the other is a level nobody can type.
    expect(LEVELS.map((entry) => entry.id)).toEqual([...LEVEL_IDS]);
    expect(new Set(LEVEL_IDS).size).toBe(LEVEL_IDS.length);
  });

  it('starts with every goal unmet in the levels that ask for nothing but a change', () => {
    for (const entry of LEVELS) {
      // D71, D77, D78 and D80: the levels with a «siguen en su sitio» rule are green on it the
      // moment they start, because the level has only just placed those devices. The rule is the
      // frame of the level, not its answer, and the tests below say out loud that the level is
      // unsolved all the same.
      if (entry.goals.some((goal) => goal.kind === 'stays-put')) continue;
      // D79: level 16 plants two faults and leaves the first two computers working, which is the
      // point of the level — the range is not exhausted for everyone. Its own test below pins
      // that partial state, goal by goal.
      if (entry.id === 'se-acabaron-las-direcciones') continue;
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

  /**
   * D76: level 12 starts with the radio of the router off, which is exactly what unplugs every
   * client (D64), and switching it back on is only half of the answer: the associations are gone.
   */
  it('starts level 12 with the router radio off, and the radio alone does not solve it (D76)', () => {
    const twelfth = level('la-wifi-apagada');
    const start = twelfth.startLab;
    const statuses = computeStatus(start);

    for (const name of ['Laptop-1', 'Smartphone-1']) {
      expect(statuses[idOf(start, name)]?.reason?.code, name).toBe('router-wifi-off');
    }
    expect(isLevelComplete(evaluateGoals(start, twelfth.goals))).toBe(false);

    // Switching the radio on gives nobody the network back: turning it off dropped both joins.
    const radioOn = unwrap(setWifiEnabled(start, idOf(start, 'Router'), true));
    expect(isLevelComplete(evaluateGoals(radioOn, twelfth.goals))).toBe(false);

    const rejoined = unwrap(
      connectWifi(
        unwrap(connectWifi(radioOn, idOf(start, 'Laptop-1'), true)),
        idOf(start, 'Smartphone-1'),
        true,
      ),
    );
    expect(isLevelComplete(evaluateGoals(rejoined, twelfth.goals))).toBe(true);
  });

  /**
   * D77: level 13 asks for the band, not for the Internet — the laptop already navigates when it
   * starts — and the answer is derived from the positions on every read, so closing in changes it
   * with no action in between.
   */
  it('starts level 13 on 2,4 GHz and meets the 5 GHz goal by closing in (D77)', () => {
    const thirteenth = level('mas-rapido-en-5ghz');
    const start = thirteenth.startLab;
    const laptopId = idOf(start, 'Laptop-1');
    const bandGoal = thirteenth.goals.find((goal) => goal.kind === 'band-is');
    expect(bandGoal).toEqual({ kind: 'band-is', deviceId: laptopId, band: '5' });

    // It navigates, and it does so on the slow band: that is the fault of this level.
    expect(computeStatus(start)[laptopId]?.hasInternet).toBe(true);
    expect(wifiLinkFor(start, deviceOfKind(start, 'laptop'))?.band).toBe('2.4');
    expect(evaluateGoals(start, thirteenth.goals)[0].met).toBe(false);

    const closer = moveDevice(start, laptopId, { x: 700, y: 320 });
    expect(wifiLinkFor(closer, deviceOfKind(closer, 'laptop'))?.band).toBe('5');
    expect(evaluateGoals(closer, thirteenth.goals)[0].met).toBe(true);
    expect(isLevelComplete(evaluateGoals(closer, thirteenth.goals))).toBe(true);

    // A device with no link has no band either: the goal needs the WiFi to work.
    const radioOff = unwrap(setWifiEnabled(closer, laptopId, false));
    expect(evaluateGoals(radioOff, thirteenth.goals)[0].met).toBe(false);
  });

  it('does not let level 13 be bought by moving the router closer (D77)', () => {
    const thirteenth = level('mas-rapido-en-5ghz');
    const start = thirteenth.startLab;

    // Walking the router to the laptop does give 5 GHz, and the level stays red: the router has to
    // stay where the level put it, which is the whole point of the level.
    const moved = moveDevice(start, idOf(start, 'Router'), { x: 820, y: 300 });
    expect(wifiLinkFor(moved, deviceOfKind(moved, 'laptop'))?.band).toBe('5');
    expect(isLevelComplete(evaluateGoals(moved, thirteenth.goals))).toBe(false);
  });

  it('starts level 14 with the same address on two computers, and one free one fixes it (D75)', () => {
    const fourteenth = level('dos-con-la-misma-ip');
    const start = fourteenth.startLab;
    const statuses = computeStatus(start);

    for (const name of ['PC-1', 'PC-2']) {
      expect(statuses[idOf(start, name)]?.reason?.code, name).toBe('ip-duplicate');
    }
    expect(isLevelComplete(evaluateGoals(start, fourteenth.goals))).toBe(false);

    // Either repair of S103 is a repair: automatic addressing takes the address off the clash.
    const automatic = unwrap(setAddressing(start, idOf(start, 'PC-2'), { mode: 'dhcp' }));
    expect(isLevelComplete(evaluateGoals(automatic, fourteenth.goals))).toBe(true);

    const freeAddress = unwrap(
      setAddressing(start, idOf(start, 'PC-2'), {
        mode: 'manual',
        manualIp: '192.168.1.60',
        manualGateway: '192.168.1.1',
      }),
    );
    expect(isLevelComplete(evaluateGoals(freeAddress, fourteenth.goals))).toBe(true);
  });

  /**
   * D78: level 15 starts with the repeater outside the circles of the router — so it repeats
   * nothing — and the phone at the back with its join remembered and no network. The router and
   * the phone may not move, so the repeater is the only piece that can be put right.
   */
  it('starts level 15 with the repeater out of reach and the phone without network (D78)', () => {
    const fifteenth = level('el-repetidor-mal-puesto');
    const start = fifteenth.startLab;
    const statuses = computeStatus(start);

    expect(statuses[idOf(start, 'Smartphone-1')]?.reason?.code).toBe('out-of-coverage');
    expect(statuses[deviceOfKind(start, 'repeater').id]?.reason?.code).toBe('out-of-coverage');
    expect(isLevelComplete(evaluateGoals(start, fifteenth.goals))).toBe(false);

    // Moving the repeater to the middle of the way is the whole answer: the phone was joined.
    const moved = moveDevice(start, deviceOfKind(start, 'repeater').id, { x: 610, y: 380 });
    expect(isLevelComplete(evaluateGoals(moved, fifteenth.goals))).toBe(true);
  });

  /**
   * D78: the numbers of level 15. The router and the phone are 616 units apart, far above the
   * 450 of 2,4 GHz and inside the 900 that one repeater can bridge; the repeater starts 580 from
   * the router, 130 beyond the big circle; and the middle of the way is 308 from each end, 142
   * inside both circles, with margin against the boundary of the level.
   */
  it('places the repeater of level 15 out of the router and the phone inside one hop (D78)', () => {
    const start = level('el-repetidor-mal-puesto').startLab;
    const router = deviceOfKind(start, 'router').position;
    const phone = deviceOfKind(start, 'phone').position;
    const repeater = deviceOfKind(start, 'repeater').position;

    // The phone is out of the circles, with 166 units of margin above the big one...
    expect(away(router, phone)).toBeGreaterThan(WIFI_RANGE['2.4'] + 100);
    // ...and near enough for one repeater: less than 900, with margin on both sides.
    expect(away(router, phone)).toBeLessThan(WIFI_RANGE['2.4'] * 2 - 100);
    // The repeater starts beyond the circles, with margin: 580 against the 450 of the radius.
    expect(away(router, repeater)).toBeGreaterThan(WIFI_RANGE['2.4'] + 100);

    expect(isCovered(start, phone)).toBe(false);
    expect(repeaterUplink(start, deviceOfKind(start, 'repeater'))).toBeNull();

    // A valid spot exists: the middle of the way, inside both circles with room to spare.
    const middle = { x: (router.x + phone.x) / 2, y: (router.y + phone.y) / 2 };
    const withRepeater = unwrap(addDevice(start, 'repeater', middle));
    // The level already has a repeater of its own: the one this line placed is the last device.
    const joined = withRepeater.devices[withRepeater.devices.length - 1];
    expect(repeaterUplink(withRepeater, joined)).not.toBeNull();
    expect(isCovered(withRepeater, phone)).toBe(true);
  });

  it('does not let level 15 be bought by moving the phone or the router (D78)', () => {
    const fifteenth = level('el-repetidor-mal-puesto');
    const start = fifteenth.startLab;
    const phoneId = idOf(start, 'Smartphone-1');
    const routerId = idOf(start, 'Router');

    // The phone was joined: walking it next to the router does give it the Internet...
    const phoneNear = moveDevice(start, phoneId, { x: 400, y: 300 });
    expect(computeStatus(phoneNear)[phoneId]?.hasInternet).toBe(true);
    // ...and the level stays red, because the phone has to stay where the level put it.
    expect(isLevelComplete(evaluateGoals(phoneNear, fifteenth.goals))).toBe(false);

    const routerNear = moveDevice(start, routerId, { x: 900, y: 560 });
    expect(computeStatus(routerNear)[phoneId]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(routerNear, fifteenth.goals))).toBe(false);
  });

  /**
   * D79: the range has two usable addresses for the three devices that ask for one, and the
   * laptop wears a manual address of another network, so two different faults are on screen at
   * the same time and the level needs two distinct repairs.
   */
  it('starts level 16 with a missing lease and an address outside the subnet at once (D79)', () => {
    const sixteenth = level('se-acabaron-las-direcciones');
    const start = sixteenth.startLab;
    const statuses = computeStatus(start);

    expect(start.router?.dhcpStart).toBe(10);
    expect(start.router?.dhcpEnd).toBe(11);
    const codes = start.devices.map((device) => statuses[device.id]?.reason?.code ?? null);
    expect(codes.filter((code) => code === 'no-lease')).toHaveLength(1);
    expect(statuses[idOf(start, 'Laptop-1')]?.reason?.code).toBe('ip-outside-subnet');
    expect(isLevelComplete(evaluateGoals(start, sixteenth.goals))).toBe(false);

    // Widening the range alone leaves the other fault on screen, and the way round.
    const wider = unwrap(setDhcpRange(start, 10, 30));
    expect(isLevelComplete(evaluateGoals(wider, sixteenth.goals))).toBe(false);
    const fixed = unwrap(
      setAddressing(wider, idOf(start, 'Laptop-1'), {
        mode: 'manual',
        manualIp: '192.168.1.50',
        manualGateway: '192.168.1.1',
      }),
    );
    expect(isLevelComplete(evaluateGoals(fixed, sixteenth.goals))).toBe(true);
  });

  /**
   * D80: three faults, one from each theme. The radio of the router is off, so the phone reads
   * the radio first and the distance only once the radio is back; the PC wears a gateway that is
   * not the router's; and the router and the phone may not move, so the repeater is the answer.
   */
  it('starts level 17 with three faults, one from each theme (D80)', () => {
    const seventeenth = level('la-casa-con-tres-averias');
    const start = seventeenth.startLab;
    const statuses = computeStatus(start);
    const phoneId = idOf(start, 'Smartphone-1');

    expect(statuses[phoneId]?.reason?.code).toBe('router-wifi-off');
    expect(statuses[idOf(start, 'PC-1')]?.reason?.code).toBe('gateway-wrong');
    expect(isLevelComplete(evaluateGoals(start, seventeenth.goals))).toBe(false);

    // The distance was there from the first second: it comes into view once the radio is back.
    const radioOn = unwrap(setWifiEnabled(start, idOf(start, 'Router'), true));
    expect(computeStatus(radioOn)[phoneId]?.reason?.code).toBe('out-of-coverage');

    const router = deviceOfKind(start, 'router').position;
    const phone = deviceOfKind(start, 'phone').position;
    // Out of the 2,4 GHz circle with 134 units of margin, and inside the 900 of one repeater.
    expect(away(router, phone)).toBeGreaterThan(WIFI_RANGE['2.4'] + 100);
    expect(away(router, phone)).toBeLessThan(WIFI_RANGE['2.4'] * 2 - 100);
  });

  it('does not let level 17 be bought by moving the phone or the router (D80)', () => {
    const seventeenth = level('la-casa-con-tres-averias');
    const start = seventeenth.startLab;
    const phoneId = idOf(start, 'Smartphone-1');
    const routerId = idOf(start, 'Router');

    // The radio has to be on for the phone to navigate at all, and then it is only the distance.
    const radioOn = unwrap(setWifiEnabled(start, routerId, true));
    const phoneNear = unwrap(connectWifi(moveDevice(radioOn, phoneId, { x: 400, y: 300 }), phoneId, true));
    expect(computeStatus(phoneNear)[phoneId]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(phoneNear, seventeenth.goals))).toBe(false);

    const routerNear = unwrap(connectWifi(moveDevice(radioOn, routerId, { x: 980, y: 620 }), phoneId, true));
    expect(computeStatus(routerNear)[phoneId]?.hasInternet).toBe(true);
    expect(isLevelComplete(evaluateGoals(routerNear, seventeenth.goals))).toBe(false);
  });

  it('places every device of the six new levels inside the canvas and without overlaps (D75)', () => {
    for (const id of NEW_LEVELS) {
      const start = level(id).startLab;
      const placed = start.devices.filter((device) => device.kind !== 'internet');

      for (const device of placed) {
        expect(device.position.x, `${id}: ${device.name}`).toBeGreaterThanOrEqual(0);
        expect(device.position.y, `${id}: ${device.name}`).toBeGreaterThanOrEqual(0);
        expect(device.position.x + 88, `${id}: ${device.name}`).toBeLessThanOrEqual(1240);
        expect(device.position.y + 88, `${id}: ${device.name}`).toBeLessThanOrEqual(800);
      }

      for (const [index, device] of placed.entries()) {
        for (const other of placed.slice(index + 1)) {
          const gapX = Math.abs(device.position.x - other.position.x);
          const gapY = Math.abs(device.position.y - other.position.y);
          expect(Math.max(gapX, gapY), `${id}: ${device.name} / ${other.name}`).toBeGreaterThanOrEqual(88);
        }
      }
    }
  });

  it('keeps every WiFi client of every start lab inside the radii of L9 (S98, D63)', () => {
    // The levels of the walk were laid out for radii of 700 and 420; with 450 and 270 each client
    // that is meant to be reachable has to stand inside the big circle with room to spare, or a
    // level would teach a WiFi that cannot reach its own devices. The devices whose fault is the
    // distance are the exception, and they are named one by one above (D71, D78, D80, S109).
    for (const entry of LEVELS) {
      const router = entry.startLab.devices.find((device) => device.kind === 'router');
      if (router === undefined) continue;
      const outside = OUT_OF_COVERAGE_DEVICES[entry.id] ?? [];
      for (const device of entry.startLab.devices) {
        if (!CAPABILITIES[device.kind].wifi || device.kind === 'router' || device.kind === 'repeater') continue;
        if (outside.includes(device.name)) continue;
        const distance = Math.hypot(
          device.position.x - router.position.x,
          device.position.y - router.position.y,
        );
        expect(distance, `${entry.id}: ${device.name}`).toBeLessThanOrEqual(WIFI_RANGE['2.4'] - 30);
      }
    }
  });

  it('puts every device of the out-of-coverage list out of the reach of the router (D71, D78, D80, S109)', () => {
    // The exception list is honest: a device is only on it while the router really does not reach
    // it, so a house cannot hide a client that the layout leaves without WiFi by accident. The
    // question is the one the diagnosis asks — the reach of the router after the walls of the lab
    // (D103, D107) — which for the classic challenges, with no walls, is the bare distance: the
    // walls of the houses leave a client out of reach without it being far away.
    for (const [id, names] of Object.entries(OUT_OF_COVERAGE_DEVICES)) {
      const entry = level(id);
      const router = entry.startLab.devices.find((device) => device.kind === 'router');
      if (router === undefined) throw new Error(`${id} has no router`);
      for (const name of names) {
        const device = entry.startLab.devices.find((candidate) => candidate.name === name);
        if (device === undefined) throw new Error(`${id} has no device named ${name}`);
        expect(isCovered(entry.startLab, device.position), `${id}: ${name}`).toBe(false);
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
    expect(isLevelComplete(evaluateGoals(solveLevel12(), level('la-wifi-apagada').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel13(), level('mas-rapido-en-5ghz').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel14(), level('dos-con-la-misma-ip').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel15(), level('el-repetidor-mal-puesto').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel16(), level('se-acabaron-las-direcciones').goals))).toBe(true);
    expect(isLevelComplete(evaluateGoals(solveLevel17(), level('la-casa-con-tres-averias').goals))).toBe(true);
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
      const encoded = encodeCase({ meta: null, lab: entry.startLab } satisfies CaseInput);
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
  /** The mapping of S75, green, orange and red, one entry per level of S72, S74, D71 and D75. */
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
    // D75: two of each tier, the six of S103.
    ['la-wifi-apagada', 'easy'],
    ['mas-rapido-en-5ghz', 'easy'],
    ['dos-con-la-misma-ip', 'medium'],
    ['el-repetidor-mal-puesto', 'medium'],
    ['se-acabaron-las-direcciones', 'hard'],
    ['la-casa-con-tres-averias', 'hard'],
    // D87, S109 and D109: the houses of «Proyectos», appended after the seventeen.
    ['el-piso-de-estudiantes', 'easy'],
    ['la-casa-familiar', 'medium'],
    ['la-casa-con-oficina', 'hard'],
    ['la-casa-de-los-abuelos', 'medium'],
    // D109: the big shared flat, medium like the family house (D112).
    ['el-piso-compartido', 'medium'],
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

/**
 * Level 12 (D76): the radio of the router back on and the two devices joined again, because
 * switching it off dropped both associations and switching it on does not bring them back.
 */
function solveLevel12(): Lab {
  const start = level('la-wifi-apagada').startLab;
  const radioOn = unwrap(setWifiEnabled(start, idOf(start, 'Router'), true));
  const laptop = unwrap(connectWifi(radioOn, idOf(start, 'Laptop-1'), true));
  return unwrap(connectWifi(laptop, idOf(start, 'Smartphone-1'), true));
}

/** Level 13 (D77): the laptop walks in from 354 to 213 units — from 2,4 GHz to 5 GHz. */
function solveLevel13(): Lab {
  const start = level('mas-rapido-en-5ghz').startLab;
  return moveDevice(start, idOf(start, 'Laptop-1'), { x: 700, y: 320 });
}

/** Level 14: one of the two clashing addresses goes back to automatic, as S103 offers. */
function solveLevel14(): Lab {
  const start = level('dos-con-la-misma-ip').startLab;
  return unwrap(setAddressing(start, idOf(start, 'PC-2'), { mode: 'dhcp' }));
}

/** Level 15 (D78): the repeater moves to the middle of the way, 308 from each end. */
function solveLevel15(): Lab {
  const start = level('el-repetidor-mal-puesto').startLab;
  return moveDevice(start, deviceOfKind(start, 'repeater').id, { x: 610, y: 380 });
}

/** Level 16 (D79): the range widens and the laptop gets an address of the right network. */
function solveLevel16(): Lab {
  const start = level('se-acabaron-las-direcciones').startLab;
  const wider = unwrap(setDhcpRange(start, 10, 30));
  return unwrap(
    setAddressing(wider, idOf(start, 'Laptop-1'), {
      mode: 'manual',
      manualIp: '192.168.1.50',
      manualGateway: '192.168.1.1',
    }),
  );
}

/**
 * Level 17 (D80): the three faults, one by one — the radio of the router, a repeater where both
 * circles reach and the phone joining through it, and the gateway of the PC.
 */
function solveLevel17(): Lab {
  const start = level('la-casa-con-tres-averias').startLab;
  const radioOn = unwrap(setWifiEnabled(start, idOf(start, 'Router'), true));
  const withRepeater = unwrap(addDevice(radioOn, 'repeater', { x: 630, y: 380 }));
  const joined = unwrap(connectWifi(withRepeater, idOf(withRepeater, 'Smartphone-1'), true));
  return unwrap(
    setAddressing(joined, idOf(joined, 'PC-1'), {
      mode: 'manual',
      manualIp: '192.168.1.60',
      manualGateway: '192.168.1.1',
    }),
  );
}
