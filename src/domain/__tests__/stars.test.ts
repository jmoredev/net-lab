/**
 * S111, S112, S113 and D89–D93: the `wired-online` goal, the optional `designGoals` and
 * `materialLimit` of a level, and the pure `starsOf` that rates a project out of three.
 *
 * The three stars accumulate (D92): one for every mandatory goal, one more for the design goals,
 * and the third for not leaving switches and repeaters over. The only material counted is the one
 * the student added — what the level itself placed is not theirs — and cables never count.
 */
import { describe, expect, it } from 'vitest';
import { deviceNames } from '../../i18n';
import { computeStatus } from '../diagnostics';
import {
  INTERNET_ID,
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  moveDevice,
  renameDevice,
  setAddressing,
  type Lab,
  type Result,
} from '../lab';
import { evaluateGoals, isLevelComplete, levelsIn, starsOf, type Level } from '../levels';
import type { DeviceKind, Point } from '../types';

/** The levels as the domain builds them with no language at hand, which is English (D44). */
const LEVELS = levelsIn();

/** The five houses of «Proyectos», in the order they were appended (S109, D109). */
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

function unwrap(result: Result<Lab>): Lab {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function add(lab: Lab, kind: DeviceKind, position: Point): { lab: Lab; id: string } {
  const next = unwrap(addDevice(lab, kind, position));
  return { lab: next, id: next.devices[next.devices.length - 1].id };
}

function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

function routerIdOf(lab: Lab): string {
  const router = lab.devices.find((device) => device.kind === 'router');
  if (router === undefined) throw new Error('the lab has no router');
  return router.id;
}

function cable(lab: Lab, a: { deviceId: string; portId: string }, b: { deviceId: string; portId: string }): Lab {
  return unwrap(connectCable(lab, a, b));
}

function join(lab: Lab, deviceId: string): Lab {
  return unwrap(connectWifi(lab, deviceId, true));
}

/** The WAN line of the router: the only way anything in the lab navigates. */
function withInternet(lab: Lab): Lab {
  return cable(lab, { deviceId: routerIdOf(lab), portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' });
}

/**
 * One lab that has every way out at once: a router on the Internet, a desktop cabled straight to
 * it, a switch cabled to another port, a laptop cabled through that switch and joined to the WiFi,
 * a second laptop both cabled straight and joined, and a phone that only joined.
 */
interface Fixture {
  lab: Lab;
  desktopId: string;
  /** Cabled straight to the router, and joined too: the cable is the shorter of the two. */
  directLaptopId: string;
  /** Cabled through the switch, and joined: the WiFi is the shorter route out. */
  switchedLaptopId: string;
  phoneId: string;
}

function fixture(): Fixture {
  const router = add(createLab(), 'router', { x: 560, y: 160 });
  const online = withInternet(router.lab);

  const desktop = add(online, 'desktop', { x: 300, y: 480 });
  const wiredDesktop = cable(
    desktop.lab,
    { deviceId: desktop.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan1' },
  );

  const labSwitch = add(wiredDesktop, 'switch', { x: 560, y: 360 });
  const wiredSwitch = cable(
    labSwitch.lab,
    { deviceId: labSwitch.id, portId: 'p1' },
    { deviceId: router.id, portId: 'lan2' },
  );

  const switchedLaptop = add(wiredSwitch, 'laptop', { x: 480, y: 520 });
  const wiredSwitched = cable(
    switchedLaptop.lab,
    { deviceId: switchedLaptop.id, portId: 'eth' },
    { deviceId: labSwitch.id, portId: 'p2' },
  );

  const directLaptop = add(wiredSwitched, 'laptop', { x: 880, y: 400 });
  const wiredDirect = cable(
    directLaptop.lab,
    { deviceId: directLaptop.id, portId: 'eth' },
    { deviceId: router.id, portId: 'lan3' },
  );

  const phone = add(wiredDirect, 'phone', { x: 700, y: 500 });
  let lab = join(phone.lab, directLaptop.id);
  lab = join(lab, switchedLaptop.id);
  lab = join(lab, phone.id);

  return {
    lab,
    desktopId: desktop.id,
    directLaptopId: directLaptop.id,
    switchedLaptopId: switchedLaptop.id,
    phoneId: phone.id,
  };
}

/** The one goal of a `wired-online` case, answered against the lab it is given. */
function wiredGoalMet(lab: Lab, deviceId: string): boolean {
  return evaluateGoals(lab, [{ kind: 'wired-online', deviceId }])[0].met;
}

describe('the wired-online goal (D90, S113)', () => {
  it('is met by a device whose way out is a cable', () => {
    const { lab, desktopId } = fixture();

    expect(computeStatus(lab)[desktopId]?.hasInternet).toBe(true);
    expect(wiredGoalMet(lab, desktopId)).toBe(true);
  });

  it('is not met by a device that only navigates over the WiFi', () => {
    const { lab, phoneId } = fixture();

    // The phone navigates and its way out is the radio, so the goal is about the path, not
    // about reaching the Internet.
    expect(computeStatus(lab)[phoneId]?.hasInternet).toBe(true);
    expect(wiredGoalMet(lab, phoneId)).toBe(false);
  });

  it('is met by a device both cabled and joined when the cable is the way out the domain uses', () => {
    const { lab, directLaptopId } = fixture();
    const laptop = lab.devices.find((device) => device.id === directLaptopId);

    expect(laptop?.wifiAssociated).toBe(true);
    expect(computeStatus(lab)[directLaptopId]?.hasInternet).toBe(true);
    expect(wiredGoalMet(lab, directLaptopId)).toBe(true);
  });

  it('is not met by a device both cabled and joined when the WiFi is the shorter way out', () => {
    const { lab, switchedLaptopId } = fixture();
    const laptop = lab.devices.find((device) => device.id === switchedLaptopId);

    // Two cables to the router, one hop over the radio: the path of `path.ts` is the radio, and
    // that is the one the domain really uses (D90).
    expect(laptop?.wifiAssociated).toBe(true);
    expect(computeStatus(lab)[switchedLaptopId]?.hasInternet).toBe(true);
    expect(wiredGoalMet(lab, switchedLaptopId)).toBe(false);
  });

  it('is not met by a cabled device of a lab with no line to the Internet', () => {
    const router = add(createLab(), 'router', { x: 560, y: 160 });
    const desktop = add(router.lab, 'desktop', { x: 300, y: 480 });
    const lab = cable(
      desktop.lab,
      { deviceId: desktop.id, portId: 'eth' },
      { deviceId: router.id, portId: 'lan1' },
    );

    expect(computeStatus(lab)[desktop.id]?.hasInternet).toBe(false);
    expect(wiredGoalMet(lab, desktop.id)).toBe(false);
  });

  it('is not met by a device the lab does not have, instead of throwing (S65)', () => {
    const { lab } = fixture();

    expect(wiredGoalMet(lab, 'd404')).toBe(false);
  });
});

/**
 * The flat of students, solved with the actions of the panel: every client joined and the WAN
 * cable in, which meets the mandatory goals and none of the design ones.
 */
function flatOnline(): Lab {
  let lab = withInternet(level('el-piso-de-estudiantes').startLab);
  for (const name of ['Smart TV-1', 'Smartphone-1', 'Laptop-1', 'Laptop-2']) {
    lab = join(lab, idOf(lab, name));
  }
  return lab;
}

/** The same flat with the design goals of D93 done: the TV by cable and the two clear names. */
function flatWellDesigned(): Lab {
  let lab = flatOnline();
  lab = cable(
    lab,
    { deviceId: idOf(lab, 'Smart TV-1'), portId: 'eth' },
    { deviceId: routerIdOf(lab), portId: 'lan1' },
  );
  lab = unwrap(renameDevice(lab, idOf(lab, 'Laptop-1'), 'Laptop-Ana'));
  return unwrap(renameDevice(lab, idOf(lab, 'Laptop-2'), 'Laptop-Leo'));
}

describe('starsOf (D92, S112)', () => {
  it('gives no star to a project whose mandatory goals are not met', () => {
    for (const id of HOUSES) expect(starsOf(level(id), level(id).startLab), id).toBe(0);
  });

  it('gives one star when every mandatory goal is met, with the design goals pending', () => {
    const flat = level('el-piso-de-estudiantes');
    const online = flatOnline();

    expect(online.links.length).toBeGreaterThan(0);
    expect(starsOf(flat, online)).toBe(1);
  });

  it('gives two stars when the design goals are met but the material is over the limit', () => {
    const flat = level('el-piso-de-estudiantes');
    const designed = flatWellDesigned();

    // The flat asks for no added switch and no added repeater at all (D93).
    const extra = add(designed, 'switch', { x: 160, y: 420 });
    expect(evaluateGoals(extra.lab, flat.designGoals ?? []).every((state) => state.met)).toBe(true);
    expect(starsOf(flat, extra.lab)).toBe(2);

    const repeater = add(designed, 'repeater', { x: 460, y: 440 });
    expect(starsOf(flat, repeater.lab)).toBe(2);
  });

  it('gives three stars when everything is met and nothing is over', () => {
    const flat = level('el-piso-de-estudiantes');
    const designed = flatWellDesigned();

    // The TV by cable and the two names, with no switch and no repeater added: the cables that
    // make it work are not material (D92).
    expect(designed.links.length).toBe(2);
    expect(starsOf(flat, designed)).toBe(3);
  });

  it('asks for nothing more than the first star when the design goals are pending and one mandatory goal is missing', () => {
    const flat = level('el-piso-de-estudiantes');
    const designed = flatWellDesigned();
    const laptopId = idOf(designed, 'Laptop-Ana');

    // The two steps are cumulative: a design goal cannot pay for a mandatory one.
    const unjoined = unwrap(connectWifi(designed, laptopId, false));
    expect(
      evaluateGoals(unjoined, flat.designGoals ?? []).every((state) => state.met),
      'the design goals are still met',
    ).toBe(true);
    expect(starsOf(flat, unjoined)).toBe(0);
  });

  it('gives no star at all to a level that is not a project, however solved it is (D89)', () => {
    // Level 3 has its line to the Internet already: joining the laptop solves it. A solved classic
    // challenge is still not a project, and D89 gives stars to the projects alone.
    const classic = level('wifi-sin-enganchar');
    const solved = join(classic.startLab, idOf(classic.startLab, 'Laptop-1'));
    expect(isLevelComplete(evaluateGoals(solved, classic.goals))).toBe(true);
    expect(starsOf(classic, solved)).toBe(0);

    // The seventeen challenges of the walk answer zero, from their start lab and once solved.
    for (const each of LEVELS.filter((candidate) => candidate.category !== 'project')) {
      expect(starsOf(each, each.startLab), each.id).toBe(0);
    }
  });

  it('does not count the switches and repeaters the level itself placed', () => {
    const misplaced = level('el-repetidor-mal-puesto');
    const repeaterId =
      misplaced.startLab.devices.find((device) => device.kind === 'repeater')?.id ?? '';
    const moved = moveDevice(misplaced.startLab, repeaterId, { x: 610, y: 380 });

    // The synthetic level asks for no material at all, and the repeater the level placed is not
    // the student's: only what is not in the start lab is counted (D92).
    const rated: Level = {
      ...misplaced,
      category: 'project',
      designGoals: [],
      materialLimit: { switch: 0, repeater: 0 },
    };
    expect(evaluateGoals(moved, rated.goals).every((state) => state.met)).toBe(true);
    expect(starsOf(rated, moved)).toBe(3);
  });

  it('counts a switch and a repeater the student adds, one per kind', () => {
    const flat = level('el-piso-de-estudiantes');
    const labSwitch = add(flatWellDesigned(), 'switch', { x: 160, y: 420 });
    const repeater = add(labSwitch.lab, 'repeater', { x: 460, y: 440 });

    const oneOfEach: Level = { ...flat, materialLimit: { switch: 1, repeater: 1 } };
    expect(starsOf(oneOfEach, repeater.lab)).toBe(3);
    expect(starsOf({ ...flat, materialLimit: { switch: 0, repeater: 1 } }, repeater.lab)).toBe(2);
    expect(starsOf({ ...flat, materialLimit: { switch: 1, repeater: 0 } }, repeater.lab)).toBe(2);
  });
});

describe('the design goals and the material limit of a level (D89, D91)', () => {
  it('leaves the seventeen classic challenges without design goals and without a limit', () => {
    for (const classic of LEVELS.filter((candidate) => candidate.category !== 'project')) {
      expect(classic.designGoals, classic.id).toBeUndefined();
      expect(classic.materialLimit, classic.id).toBeUndefined();
    }
  });

  it('gives the five houses the design goals and the limit of D93, D111 and D112', () => {
    const [flat, family, office, grandparents, shared] = HOUSES.map((id) => level(id));

    expect(flat.designGoals?.map((goal) => goal.kind)).toEqual([
      'wired-online',
      'device-named',
      'device-named',
    ]);
    expect(flat.designGoals?.map((goal) => (goal.kind === 'device-named' ? goal.name : null))).toEqual([
      null,
      'Laptop-Ana',
      'Laptop-Leo',
    ]);
    expect(flat.materialLimit).toEqual({ switch: 0, repeater: 0 });

    expect(family.designGoals?.map((goal) => goal.kind)).toEqual([
      'wired-online',
      'manual-online',
      'band-is',
    ]);
    expect(family.materialLimit).toEqual({ switch: 0, repeater: 1 });

    expect(office.designGoals?.map((goal) => goal.kind)).toEqual([
      'wired-online',
      'manual-online',
      'device-named',
    ]);
    expect(office.materialLimit).toEqual({ switch: 1, repeater: 1 });

    // D111: the long house of the grandparents asks for the TV by cable and the printer with a
    // manual address, and allows the one repeater its far bedroom needs and no switch at all.
    expect(grandparents.designGoals?.map((goal) => goal.kind)).toEqual([
      'wired-online',
      'manual-online',
      'device-named',
    ]);
    expect(grandparents.designGoals?.map((goal) => (goal.kind === 'device-named' ? goal.name : null))).toEqual([
      null,
      null,
      'Laptop-Marta',
    ]);
    expect(grandparents.materialLimit).toEqual({ switch: 0, repeater: 1 });

    // D112 and D113: the big shared flat asks the living room for a cable on the switch, the near
    // bedroom for the fast band and the shared printer for an address of its own, and allows the
    // one switch its lesson needs and no repeater at all.
    expect(shared.designGoals?.map((goal) => goal.kind)).toEqual([
      'wired-online',
      'band-is',
      'manual-online',
    ]);
    expect(shared.materialLimit).toEqual({ switch: 1, repeater: 0 });
  });

  it('reads the design goals of the flat in the language the level is built in', () => {
    const spanish = levelsIn({
      router: 'Router',
      switch: 'Switch',
      laptop: 'Portátil',
      desktop: 'Ordenador',
      phone: 'Móvil',
      repeater: 'Repetidor',
      tv: 'Smart TV',
      console: 'Consola',
      printer: 'Impresora',
      internet: 'Internet',
      office: 'Despacho',
    }).find((candidate) => candidate.id === 'el-piso-de-estudiantes');

    // The target is the name the level asks for, spelled with the words of its build (D44).
    expect(
      spanish?.designGoals
        ?.filter((goal) => goal.kind === 'device-named')
        .map((goal) => (goal.kind === 'device-named' ? goal.name : '')),
    ).toEqual(['Portátil-Ana', 'Portátil-Leo']);
  });

  /**
   * D93: the office of house 20 is a word of the language the level is built in, never a literal
   * of the domain. The domain compounds the word it is handed — `printer` plus `office` — so
   * Spanish reads «Impresora-Oficina» and English reads "Printer-Office", while the two laptops of
   * the flat keep their own suffix, the same in both languages.
   */
  it('spells the office of house 20 with the word of the language it is built in (D93)', () => {
    const targetsOf = (levels: Level[], id: Level['id']): string[] =>
      (levels.find((candidate) => candidate.id === id)?.designGoals ?? [])
        .filter((goal) => goal.kind === 'device-named')
        .map((goal) => (goal.kind === 'device-named' ? goal.name : ''));

    expect(targetsOf(levelsIn(deviceNames('en')), 'la-casa-con-oficina')).toEqual(['Printer-Office']);
    expect(targetsOf(levelsIn(deviceNames('es')), 'la-casa-con-oficina')).toEqual(['Impresora-Oficina']);

    // The two names of the flat are unchanged in both languages.
    expect(targetsOf(levelsIn(deviceNames('en')), 'el-piso-de-estudiantes')).toEqual([
      'Laptop-Ana',
      'Laptop-Leo',
    ]);
    expect(targetsOf(levelsIn(deviceNames('es')), 'el-piso-de-estudiantes')).toEqual([
      'Portátil-Ana',
      'Portátil-Leo',
    ]);

    // And the word really comes from the names it is handed, not from a catalogue of its own.
    const invented = levelsIn({ ...deviceNames('en'), printer: 'Printer', office: 'Bureau' });
    expect(targetsOf(invented, 'la-casa-con-oficina')).toEqual(['Printer-Bureau']);
  });

  it('evaluates the design goals with the same answer as any other goal', () => {
    const family = level('la-casa-familiar');
    const printer = idOf(family.startLab, 'Printer-1');

    const online = unwrap(
      setAddressing(join(withInternet(family.startLab), printer), printer, {
        mode: 'manual',
        manualIp: '192.168.1.50',
        manualGateway: '192.168.1.1',
      }),
    );

    const states = evaluateGoals(online, [{ kind: 'manual-online', deviceId: printer }]);
    expect(states).toEqual([{ goal: { kind: 'manual-online', deviceId: printer }, met: true }]);
  });
});
