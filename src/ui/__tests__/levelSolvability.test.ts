/**
 * Every level of the walk is still solvable with the controls of this tramo (D50, D52).
 *
 * The sequence of each level is exactly what the new buttons dispatch: «Conectar por WiFi» is
 * `join-wifi` — the radio and the join in one step — and the button of «¿A qué equipo lo
 * enchufas?» is `connect-cable` into the first free socket. The levels plant their faults with
 * the same mutators, so this file is the guarantee that no level was left without a way out.
 */
import { describe, expect, it } from 'vitest';
import { computeStatus } from '../../domain/diagnostics';
import { evaluateGoals, isLevelComplete, levelsIn, starsOf, type Level } from '../../domain/levels';
import type { Lab } from '../../domain/lab';
import { labReducer, labStateWith, type LabAction, type LabState } from '../labReducer';

/** The levels as the app builds them by default, with the English names of the domain suite. */
const LEVELS = levelsIn();

function level(id: Level['id']): Level {
  const found = LEVELS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no level ${id}`);
  return found;
}

/** The state a level starts in, as entering it leaves the app (S68). */
function start(id: Level['id']): LabState {
  return labStateWith(structuredClone(level(id).startLab));
}

/** The id of a device of the lab on screen, by the name the level gave it. */
function idOf(state: LabState, name: string): string {
  const device = state.lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

/** The first socket of a device that is still free, in the order the panel offers them. */
function freeSocket(state: LabState, name: string, exclude: string[] = []): string {
  const device = state.lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  const ports = freePortsOf(device.kind).filter((portId) => !exclude.includes(portId));
  const taken = state.lab.links;
  const free = ports.find(
    (portId) =>
      !taken.some(
        (link) =>
          (link.a.deviceId === device.id && link.a.portId === portId) ||
          (link.b.deviceId === device.id && link.b.portId === portId),
      ),
  );
  if (free === undefined) throw new Error(`${name} has no free socket`);
  return free;
}

function freePortsOf(kind: string): string[] {
  switch (kind) {
    case 'router':
      return ['wan', 'lan1', 'lan2', 'lan3', 'lan4'];
    case 'switch':
      return ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
    case 'internet':
      return ['wan'];
    default:
      return ['eth'];
  }
}

function run(state: LabState, actions: LabAction[]): LabState {
  return actions.reduce(labReducer, state);
}

/** The single edit a press of «Conectar por WiFi» dispatches (D50). */
function join(state: LabState, name: string): LabState {
  return run(state, [{ type: 'join-wifi', id: idOf(state, name) }]);
}

/**
 * The single edit a press of a target button dispatches: the first free socket of each side. The
 * WAN socket is skipped unless the Internet node is one of the two ends, exactly as the panel
 * does: its target list only offers the router there (D52).
 */
function cable(state: LabState, from: string, to: string): LabState {
  const pair = from === 'Internet' || to === 'Internet';
  const skip = pair ? [] : ['wan'];
  return run(state, [
    {
      type: 'connect-cable',
      a: { deviceId: idOf(state, from), portId: freeSocket(state, from, skip) },
      b: { deviceId: idOf(state, to), portId: freeSocket(state, to, skip) },
    },
  ]);
}

function cablePorts(state: LabState, from: string, fromPort: string, to: string, toPort: string): LabState {
  return run(state, [
    {
      type: 'connect-cable',
      a: { deviceId: idOf(state, from), portId: fromPort },
      b: { deviceId: idOf(state, to), portId: toPort },
    },
  ]);
}

/** The id of a device by its kind, for the switch and the repeater the student adds (D87). */
function idOfKind(state: LabState, kind: string): string {
  const device = state.lab.devices.find((candidate) => candidate.kind === kind);
  if (device === undefined) throw new Error(`the lab has no ${kind}`);
  return device.id;
}

/** The ids of every device of the lab whose kind is that one. */
function idsOfKind(state: LabState, kind: string): string[] {
  return state.lab.devices.filter((candidate) => candidate.kind === kind).map((device) => device.id);
}

function manual(state: LabState, name: string, ip: string, gateway: string): LabState {
  return run(state, [
    { type: 'set-addressing', id: idOf(state, name), patch: { mode: 'manual', manualIp: ip, manualGateway: gateway } },
  ]);
}

function completed(state: LabState, id: Level['id']): boolean {
  return isLevelComplete(evaluateGoals(state.lab, level(id).goals));
}

function lab(state: LabState): Lab {
  return state.lab;
}

/** How many of the three stars the project on screen has right now (S112, D92). */
function stars(state: LabState, id: Level['id']): number {
  return starsOf(level(id), lab(state));
}

describe('every level is still solvable through the new controls (D50, D52)', () => {
  it('1 — a laptop with no cable is plugged into the router', () => {
    const state = cable(start('enchufa-portatil'), 'Laptop-1', 'Router');
    expect(completed(state, 'enchufa-portatil')).toBe(true);
  });

  it('2 — the missing line to the Internet is plugged into the router WAN', () => {
    // «Internet» is the first target of the router, and the WAN socket is the one it uses.
    const state = cablePorts(start('falta-cable-internet'), 'Router', 'wan', 'Internet', 'wan');
    expect(completed(state, 'falta-cable-internet')).toBe(true);
  });

  it('3 — the laptop that never joined joins with one press', () => {
    const state = join(start('wifi-sin-enganchar'), 'Laptop-1');
    expect(completed(state, 'wifi-sin-enganchar')).toBe(true);
  });

  it('4 — the classroom of the switch is cabled and reaches the Internet', () => {
    let state = start('switch-del-aula');
    state = cable(state, 'PC-1', 'Switch-1');
    state = cable(state, 'PC-2', 'Switch-1');
    state = cable(state, 'PC-3', 'Switch-1');
    state = cable(state, 'Switch-1', 'Router');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    expect(completed(state, 'switch-del-aula')).toBe(true);
  });

  it('5 — the hand-written address is corrected, without going back to DHCP', () => {
    const state = manual(start('ip-puesta-a-mano'), 'Laptop-1', '192.168.1.50', '192.168.1.1');
    expect(completed(state, 'ip-puesta-a-mano')).toBe(true);
  });

  it('6 — the three failures of the tangle are fixed with the panel controls', () => {
    let state = start('lio-de-cables');
    state = cable(state, 'PC-1', 'Router');
    state = join(state, 'Smartphone-1');
    state = manual(state, 'Laptop-1', '192.168.1.50', '192.168.1.1');
    expect(completed(state, 'lio-de-cables')).toBe(true);
  });

  it('7 — the whole classroom is built from nothing', () => {
    let state = start('monta-el-aula');
    state = cable(state, 'PC-1', 'Switch-1');
    state = cable(state, 'PC-2', 'Switch-1');
    state = cable(state, 'Switch-1', 'Router');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = join(state, 'Laptop-1');
    expect(completed(state, 'monta-el-aula')).toBe(true);
  });

  it('8 — the two hand-written addresses and the phone that never joined', () => {
    let state = start('reparto-de-direcciones');
    state = manual(state, 'Laptop-1', '192.168.1.50', '192.168.1.1');
    state = manual(state, 'Laptop-2', '192.168.1.60', '192.168.1.1');
    state = join(state, 'Smartphone-1');
    expect(completed(state, 'reparto-de-direcciones')).toBe(true);
  });

  it('9 — the network of the other classroom, written in the router panel', () => {
    // A student cannot move the router inside its own DHCP range, so the range goes first.
    let state = run(start('la-red-del-otro-aula'), [{ type: 'set-dhcp-range', start: 100, end: 200 }]);
    state = run(state, [{ type: 'set-router-ip', ip: '192.168.5.1' }]);
    state = manual(state, 'Laptop-1', '192.168.5.10', '192.168.5.1');
    expect(completed(state, 'la-red-del-otro-aula')).toBe(true);
  });

  it('10 — the two names of the labelled classroom', () => {
    let state = start('el-aula-rotulada');
    state = run(state, [
      { type: 'rename-device', id: idOf(state, 'Router'), name: 'Router-2B' },
    ]);
    state = run(state, [
      { type: 'rename-device', id: idOf(state, 'PC-1'), name: 'PC-Docente' },
    ]);
    expect(completed(state, 'el-aula-rotulada')).toBe(true);
    // Nothing was added or removed: the level only asks for two names.
    expect(lab(state).devices.filter((device) => device.kind !== 'internet')).toHaveLength(3);
  });

  it('11 — the phone at the back reaches the WiFi through a repeater, without moving anything', () => {
    let state = start('el-movil-del-fondo');

    // Joining is not an option from the back of the classroom: the phone is out of coverage, so
    // «Conectar por WiFi» fails and the level stays exactly as it was (D64, D66).
    const tooFar = join(state, 'Smartphone-1');
    expect(completed(tooFar, 'el-movil-del-fondo')).toBe(false);
    expect(tooFar.lab).toEqual(state.lab);

    // The palette drops the repeater where the student pressed: halfway, with both circles in reach.
    state = run(state, [{ type: 'add-device', kind: 'repeater', position: { x: 500, y: 380 } }]);
    expect(lab(state).devices.filter((device) => device.kind === 'repeater')).toHaveLength(1);

    state = join(state, 'Smartphone-1');
    expect(completed(state, 'el-movil-del-fondo')).toBe(true);
  });

  it('11 — is not solved by dragging the phone or the router closer', () => {
    const first = start('el-movil-del-fondo');
    const phoneId = idOf(first, 'Smartphone-1');
    const routerId = idOf(first, 'Router');

    // The phone walks to the router and does navigate — and the level is still red, because the
    // level asked the two of them to stay where it put them (D71).
    const phoneNear = join(
      run(first, [{ type: 'move-device', id: phoneId, position: { x: 220, y: 260 } }]),
      'Smartphone-1',
    );
    expect(computeStatus(lab(phoneNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(phoneNear, 'el-movil-del-fondo')).toBe(false);

    const routerNear = join(
      run(first, [{ type: 'move-device', id: routerId, position: { x: 1040, y: 480 } }]),
      'Smartphone-1',
    );
    expect(computeStatus(lab(routerNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(routerNear, 'el-movil-del-fondo')).toBe(false);
  });

  it('12 — the WiFi of the router comes back on and both devices join again (D76)', () => {
    let state = start('la-wifi-apagada');

    // A press of the WiFi switch of the router is not the answer on its own: the joins are gone.
    state = run(state, [{ type: 'set-wifi', id: idOf(state, 'Router'), enabled: true }]);
    expect(completed(state, 'la-wifi-apagada')).toBe(false);

    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    expect(completed(state, 'la-wifi-apagada')).toBe(true);
  });

  it('12 — is not solved by cabling the laptop instead of joining it again (D76, D82)', () => {
    let state = start('la-wifi-apagada');
    const laptopId = idOf(state, 'Laptop-1');

    state = run(state, [{ type: 'set-wifi', id: idOf(state, 'Router'), enabled: true }]);
    state = cable(state, 'Laptop-1', 'Router');
    state = join(state, 'Smartphone-1');

    // The laptop navigates through the cable, and the level is still red: it asked for the WiFi.
    expect(computeStatus(lab(state))[laptopId]?.hasInternet).toBe(true);
    expect(completed(state, 'la-wifi-apagada')).toBe(false);
  });

  it('13 — the laptop walks in from 2,4 GHz to 5 GHz (D77)', () => {
    let state = start('mas-rapido-en-5ghz');

    // Nothing else is needed: the join is remembered and the band is read from the distance.
    state = run(state, [
      { type: 'move-device', id: idOf(state, 'Laptop-1'), position: { x: 700, y: 320 } },
    ]);
    expect(completed(state, 'mas-rapido-en-5ghz')).toBe(true);
  });

  it('14 — one of the two repeated addresses goes back to automatic', () => {
    let state = start('dos-con-la-misma-ip');
    state = run(state, [
      { type: 'set-addressing', id: idOf(state, 'PC-2'), patch: { mode: 'dhcp' } },
    ]);
    expect(completed(state, 'dos-con-la-misma-ip')).toBe(true);
  });

  it('15 — the repeater is dragged into the coverage and the phone navigates (D78)', () => {
    const first = start('el-repetidor-mal-puesto');
    const repeaterId = first.lab.devices.find((device) => device.kind === 'repeater')?.id;
    expect(repeaterId).toBeDefined();

    const state = run(first, [
      { type: 'move-device', id: repeaterId as string, position: { x: 610, y: 380 } },
    ]);
    expect(completed(state, 'el-repetidor-mal-puesto')).toBe(true);
  });

  it('15 — is not solved by dragging the phone or the router closer (D78)', () => {
    const first = start('el-repetidor-mal-puesto');
    const phoneId = idOf(first, 'Smartphone-1');
    const routerId = idOf(first, 'Router');

    const phoneNear = run(first, [{ type: 'move-device', id: phoneId, position: { x: 400, y: 300 } }]);
    expect(computeStatus(lab(phoneNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(phoneNear, 'el-repetidor-mal-puesto')).toBe(false);

    const routerNear = run(first, [{ type: 'move-device', id: routerId, position: { x: 900, y: 560 } }]);
    expect(computeStatus(lab(routerNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(routerNear, 'el-repetidor-mal-puesto')).toBe(false);
  });

  it('15 — is not solved by a second repeater that leaves the misplaced one where it was (D78, D82)', () => {
    const first = start('el-repetidor-mal-puesto');
    const phoneId = idOf(first, 'Smartphone-1');

    // A new repeater on the spot that works serves the phone, but the level asked to move the one
    // that was already there.
    const state = run(first, [{ type: 'add-device', kind: 'repeater', position: { x: 610, y: 380 } }]);
    expect(lab(state).devices.filter((device) => device.kind === 'repeater')).toHaveLength(2);
    expect(computeStatus(lab(state))[phoneId]?.hasInternet).toBe(true);
    expect(completed(state, 'el-repetidor-mal-puesto')).toBe(false);
  });

  it('16 — the range widens and the manual address moves into the network (D79)', () => {
    let state = start('se-acabaron-las-direcciones');
    state = run(state, [{ type: 'set-dhcp-range', start: 10, end: 30 }]);
    // One fault down, one to go: the two repairs of the level are two separate steps.
    expect(completed(state, 'se-acabaron-las-direcciones')).toBe(false);

    state = manual(state, 'Laptop-1', '192.168.1.50', '192.168.1.1');
    expect(completed(state, 'se-acabaron-las-direcciones')).toBe(true);
  });

  it('17 — the three faults of the house, one by one (D80)', () => {
    let state = start('la-casa-con-tres-averias');
    state = run(state, [{ type: 'set-wifi', id: idOf(state, 'Router'), enabled: true }]);
    state = run(state, [{ type: 'add-device', kind: 'repeater', position: { x: 630, y: 380 } }]);
    state = join(state, 'Smartphone-1');
    // Two of the three are done and the PC still has the wrong gateway.
    expect(completed(state, 'la-casa-con-tres-averias')).toBe(false);

    state = manual(state, 'PC-1', '192.168.1.60', '192.168.1.1');
    expect(completed(state, 'la-casa-con-tres-averias')).toBe(true);
  });

  it('17 — is not solved by dragging the phone or the router closer (D80)', () => {
    const first = start('la-casa-con-tres-averias');
    const phoneId = idOf(first, 'Smartphone-1');
    const routerId = idOf(first, 'Router');

    let phoneNear = run(first, [{ type: 'set-wifi', id: routerId, enabled: true }]);
    phoneNear = run(phoneNear, [{ type: 'move-device', id: phoneId, position: { x: 400, y: 300 } }]);
    phoneNear = join(phoneNear, 'Smartphone-1');
    expect(computeStatus(lab(phoneNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(phoneNear, 'la-casa-con-tres-averias')).toBe(false);

    let routerNear = run(first, [{ type: 'set-wifi', id: routerId, enabled: true }]);
    routerNear = run(routerNear, [{ type: 'move-device', id: routerId, position: { x: 980, y: 620 } }]);
    routerNear = join(routerNear, 'Smartphone-1');
    expect(computeStatus(lab(routerNear))[phoneId]?.hasInternet).toBe(true);
    expect(completed(routerNear, 'la-casa-con-tres-averias')).toBe(false);
  });

  it('18 — the flat of students: the fibre cable and the WiFi of the whole flat (S109)', () => {
    let state = start('el-piso-de-estudiantes');
    expect(completed(state, 'el-piso-de-estudiantes')).toBe(false);

    // The router has no line to the Internet yet: nothing navigates until it is plugged in.
    expect(lab(state).links).toHaveLength(0);
    state = join(state, 'Smart TV-1');
    expect(completed(state, 'el-piso-de-estudiantes')).toBe(false);

    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = join(state, 'Smart TV-1');
    state = join(state, 'Smartphone-1');
    state = join(state, 'Laptop-1');
    expect(completed(state, 'el-piso-de-estudiantes')).toBe(false);

    state = join(state, 'Laptop-2');
    expect(completed(state, 'el-piso-de-estudiantes')).toBe(true);
    // The flat is solved with the two controls of the panel and nothing else.
    expect(idsOfKind(state, 'repeater')).toHaveLength(0);
  });

  it('19 — the family house: cable in the study and one repeater for the back bedroom (S109)', () => {
    let state = start('la-casa-familiar');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = cable(state, 'PC-1', 'Router');
    state = cable(state, 'PC-2', 'Router');
    state = join(state, 'Smart TV-1');
    state = join(state, 'Console-1');
    state = join(state, 'Printer-1');
    // The living room and the study are done and the back bedroom is still out of reach.
    expect(completed(state, 'la-casa-familiar')).toBe(false);

    const tooFar = join(state, 'Laptop-1');
    expect(completed(tooFar, 'la-casa-familiar')).toBe(false);
    expect(tooFar.lab).toEqual(state.lab);
    tooFar.lab.devices
      .filter((device) => device.name === 'Laptop-1' || device.name === 'Smartphone-1')
      .forEach((device) => expect(device.wifiAssociated).toBe(false));

    // The palette drops one repeater in the hall, where it joins the router through one wall and
    // covers the whole back bedroom (D103, D107).
    state = run(state, [{ type: 'add-device', kind: 'repeater', position: { x: 500, y: 410 } }]);
    expect(idsOfKind(state, 'repeater')).toHaveLength(1);
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    expect(completed(state, 'la-casa-familiar')).toBe(true);
  });

  it('19 — leaves the back bedroom without network while there is no repeater (S109)', () => {
    let state = start('la-casa-familiar');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = cable(state, 'PC-1', 'Router');
    state = cable(state, 'PC-2', 'Router');
    state = join(state, 'Smart TV-1');
    state = join(state, 'Console-1');
    state = join(state, 'Printer-1');

    const laptopId = idOf(state, 'Laptop-1');
    const phoneId = idOf(state, 'Smartphone-1');
    // Out of coverage: the join is refused and the lab does not move a single bit (D64).
    const refused = join(state, 'Laptop-1');
    expect(refused.lab).toEqual(state.lab);
    const tooFarStatuses = computeStatus(lab(refused));
    expect(tooFarStatuses[laptopId]?.hasInternet).toBe(false);
    expect(tooFarStatuses[laptopId]?.reason?.code).toBe('out-of-coverage');
    expect(tooFarStatuses[phoneId]?.hasInternet).toBe(false);
    expect(completed(refused, 'la-casa-familiar')).toBe(false);

    // Cabling the laptop is no way out either (D120, D124): the back bedroom of the house has no
    // wall socket, so the cable is refused with «cable-no-socket» and the lab does not move. The
    // repeater is the only way to reach the back bedroom, and the phone of the same room cannot
    // even be cabled (it has no port at all).
    const wired = cable(state, 'Laptop-1', 'Router');
    expect(wired.lab).toEqual(state.lab);
    expect(computeStatus(lab(wired))[laptopId]?.hasInternet).toBe(false);
    expect(completed(wired, 'la-casa-familiar')).toBe(false);
    let solved = run(wired, [{ type: 'add-device', kind: 'repeater', position: { x: 500, y: 410 } }]);
    solved = join(solved, 'Laptop-1');
    solved = join(solved, 'Smartphone-1');
    expect(completed(solved, 'la-casa-familiar')).toBe(true);
  });

  it('20 — the house with an office: a switch for the five desktops and a repeater for the garden (S109)', () => {
    let state = start('la-casa-con-oficina');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');

    // A switch under the house multiplies the four sockets of the router.
    state = run(state, [{ type: 'add-device', kind: 'switch', position: { x: 160, y: 420 } }]);
    const switchId = idOfKind(state, 'switch');
    state = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: switchId, portId: 'p1' },
        b: { deviceId: idOf(state, 'Router'), portId: 'lan1' },
      },
    ]);
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4', 'PC-5'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: switchId, portId: `p${index + 2}` },
        },
      ]);
    }

    state = join(state, 'Smart TV-1');
    state = join(state, 'Console-1');
    state = join(state, 'Printer-1');
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    expect(completed(state, 'la-casa-con-oficina')).toBe(false);

    // One repeater in the hall reaches the garden; without it, nothing does (D103, D107).
    const tooFar = join(state, 'Smartphone-2');
    expect(tooFar.lab).toEqual(state.lab);
    state = run(state, [{ type: 'add-device', kind: 'repeater', position: { x: 700, y: 430 } }]);
    state = join(state, 'Smartphone-2');

    expect(completed(state, 'la-casa-con-oficina')).toBe(true);
    // The router, the five desktops, the four clients of the house and two phones, plus the switch
    // and the repeater the student added: fourteen devices, well under the cap of D29.
    expect(lab(state).devices.filter((device) => device.kind !== 'internet')).toHaveLength(14);
  });

  it('20 — the five desktops cannot all browse without a switch (S109)', () => {
    let state = start('la-casa-con-oficina');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: idOf(state, 'Router'), portId: `lan${index + 1}` },
        },
      ]);
    }
    state = run(state, [{ type: 'add-device', kind: 'repeater', position: { x: 700, y: 430 } }]);
    state = join(state, 'Smart TV-1');
    state = join(state, 'Console-1');
    state = join(state, 'Printer-1');
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    state = join(state, 'Smartphone-2');

    // Everything else navigates and the fifth desktop still has nowhere to plug in.
    const statuses = computeStatus(lab(state));
    for (const pc of ['PC-1', 'PC-2', 'PC-3', 'PC-4']) {
      expect(statuses[idOf(state, pc)]?.hasInternet, pc).toBe(true);
    }
    expect(statuses[idOf(state, 'PC-5')]?.hasInternet).toBe(false);
    expect(completed(state, 'la-casa-con-oficina')).toBe(false);

    // The four LAN sockets of the router are taken, and a fifth cable has nowhere to go: the
    // switch of the solvability test above is what gives the fifth desktop its socket.
    const routerId = idOf(state, 'Router');
    const usedLanPorts = lab(state).links.filter(
      (link) =>
        (link.a.deviceId === routerId && link.a.portId.startsWith('lan')) ||
        (link.b.deviceId === routerId && link.b.portId.startsWith('lan')),
    );
    expect(usedLanPorts).toHaveLength(4);
    const refused = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: idOf(state, 'PC-5'), portId: 'eth' },
        b: { deviceId: routerId, portId: 'lan1' },
      },
    ]);
    expect(refused.lab).toEqual(state.lab);
    expect(completed(refused, 'la-casa-con-oficina')).toBe(false);
  });

  it('21 — the grandparents house: the living room by cable and one repeater halfway (D109, D111)', () => {
    let state = start('la-casa-de-los-abuelos');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    // The desktop of the living room has no radio: its only way out is the cable.
    state = cable(state, 'PC-1', 'Router');
    state = join(state, 'Smart TV-1');
    state = join(state, 'Printer-1');
    // The living room and the kitchen are done and the far bedroom is still out of reach.
    expect(completed(state, 'la-casa-de-los-abuelos')).toBe(false);

    // Out of coverage: the join is refused and the lab does not move a single bit (D64).
    const tooFar = join(state, 'Laptop-1');
    expect(tooFar.lab).toEqual(state.lab);
    expect(completed(tooFar, 'la-casa-de-los-abuelos')).toBe(false);

    // The palette drops one repeater in the kitchen, halfway: it joins the router through the wall
    // of the living room and covers the two devices of the far bedroom (D111).
    state = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 330, y: 230 } },
    ]);
    expect(idsOfKind(state, 'repeater')).toHaveLength(1);
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    expect(completed(state, 'la-casa-de-los-abuelos')).toBe(true);
    // The house allows no switch at all: the one repeater is all the material it needs.
    expect(idsOfKind(state, 'switch')).toHaveLength(0);
  });

  it('21 — a repeater at the back of the house is not enough (D111)', () => {
    let state = start('la-casa-de-los-abuelos');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = cable(state, 'PC-1', 'Router');
    for (const name of ['Smart TV-1', 'Printer-1']) state = join(state, name);

    // Inside the far bedroom the repeater stands more than one reach away and behind two walls:
    // it never joins the router, so the far bedroom stays without a network.
    const inside = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 540, y: 280 } },
    ]);
    expect(idsOfKind(inside, 'repeater')).toHaveLength(1);
    expect(join(inside, 'Laptop-1').lab).toEqual(inside.lab);
    expect(join(inside, 'Smartphone-1').lab).toEqual(inside.lab);
    expect(completed(inside, 'la-casa-de-los-abuelos')).toBe(false);

    // The corridor under the living room does join, and still stops short of the bedroom.
    const near = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 100, y: 400 } },
    ]);
    expect(join(near, 'Laptop-1').lab).toEqual(near.lab);
    expect(join(near, 'Smartphone-1').lab).toEqual(near.lab);
    expect(completed(near, 'la-casa-de-los-abuelos')).toBe(false);
  });

  it('22 — the big shared flat: a switch for the living room and the WiFi for the bedrooms (D112)', () => {
    let state = start('el-piso-compartido');
    expect(completed(state, 'el-piso-compartido')).toBe(false);

    // The fibre reaches the router and nothing else is plugged in.
    expect(lab(state).links).toHaveLength(0);
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');

    // Five computers and four sockets: the switch of the living room is the answer of D112.
    state = run(state, [{ type: 'add-device', kind: 'switch', position: { x: 620, y: 340 } }]);
    const switchId = idOfKind(state, 'switch');
    state = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: switchId, portId: 'p1' },
        b: { deviceId: idOf(state, 'Router'), portId: 'lan1' },
      },
    ]);
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4', 'PC-5'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: switchId, portId: `p${index + 2}` },
        },
      ]);
    }
    // The living room is wired and the bedrooms are still dark.
    expect(completed(state, 'el-piso-compartido')).toBe(false);

    // The bedrooms go on the WiFi: the console of the first one only arrives on 2,4 GHz
    // because of the wall it crosses, and it arrives all the same (D112, D103).
    for (const name of ['Console-1', 'Laptop-1', 'Laptop-2', 'Smartphone-1']) {
      state = join(state, name);
    }
    expect(completed(state, 'el-piso-compartido')).toBe(false);

    // The smart TV by cable — it stands next to the router in the living room — and the shared
    // printer on the network.
    state = cablePorts(state, 'Smart TV-1', 'eth', 'Router', 'lan2');
    state = join(state, 'Printer-1');
    expect(completed(state, 'el-piso-compartido')).toBe(true);

    // One switch and no repeater is what the house allows, and what the lesson needs (D112).
    expect(idsOfKind(state, 'switch')).toHaveLength(1);
    expect(idsOfKind(state, 'repeater')).toHaveLength(0);
  });

  it('22 — the living room cannot be fully wired without a switch (D112)', () => {
    let state = start('el-piso-compartido');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: idOf(state, 'Router'), portId: `lan${index + 1}` },
        },
      ]);
    }
    // Every other device of the flat navigates over the WiFi, and the fifth computer does not.
    for (const name of ['Smart TV-1', 'Console-1', 'Laptop-1', 'Laptop-2', 'Smartphone-1', 'Printer-1']) {
      state = join(state, name);
    }
    const statuses = computeStatus(lab(state));
    for (const pc of ['PC-1', 'PC-2', 'PC-3', 'PC-4']) {
      expect(statuses[idOf(state, pc)]?.hasInternet, pc).toBe(true);
    }
    expect(statuses[idOf(state, 'PC-5')]?.hasInternet).toBe(false);
    expect(completed(state, 'el-piso-compartido')).toBe(false);

    // The four LAN sockets of the router are taken and a fifth cable has nowhere to go.
    const routerId = idOf(state, 'Router');
    const usedLanPorts = lab(state).links.filter(
      (link) =>
        (link.a.deviceId === routerId && link.a.portId.startsWith('lan')) ||
        (link.b.deviceId === routerId && link.b.portId.startsWith('lan')),
    );
    expect(usedLanPorts).toHaveLength(4);
    const refused = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: idOf(state, 'PC-5'), portId: 'eth' },
        b: { deviceId: routerId, portId: 'lan1' },
      },
    ]);
    expect(refused.lab).toEqual(state.lab);
    expect(completed(refused, 'el-piso-compartido')).toBe(false);
  });
});

describe('the design goals and the stars of the houses (S111–S113, D92, D93)', () => {
  it('18 — reaches three stars with the TV by cable and the two clear names, adding nothing', () => {
    let state = start('el-piso-de-estudiantes');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    for (const name of ['Smart TV-1', 'Smartphone-1', 'Laptop-1']) state = join(state, name);
    // The second laptop is not joined yet: no star without every mandatory goal.
    expect(stars(state, 'el-piso-de-estudiantes')).toBe(0);

    state = join(state, 'Laptop-2');
    // Everything navigates and the design of the flat is still pending: the first star only.
    expect(stars(state, 'el-piso-de-estudiantes')).toBe(1);

    state = cablePorts(state, 'Smart TV-1', 'eth', 'Router', 'lan1');
    state = run(state, [
      { type: 'rename-device', id: idOf(state, 'Laptop-1'), name: 'Laptop-Ana' },
    ]);
    // One of the two names is still the one the laptop was born with.
    expect(stars(state, 'el-piso-de-estudiantes')).toBe(1);

    state = run(state, [
      { type: 'rename-device', id: idOf(state, 'Laptop-2'), name: 'Laptop-Leo' },
    ]);
    expect(stars(state, 'el-piso-de-estudiantes')).toBe(3);

    // The flat asks for no added switch and no added repeater: one repeater nobody needs takes
    // the third star away (S112, D92).
    const wasted = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 460, y: 440 } },
    ]);
    expect(stars(wasted, 'el-piso-de-estudiantes')).toBe(2);
  });

  it('19 — reaches three stars with the console by cable, the printer on a manual IP and the TV on 5 GHz', () => {
    let state = start('la-casa-familiar');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = cablePorts(state, 'PC-1', 'eth', 'Router', 'lan1');
    state = cablePorts(state, 'PC-2', 'eth', 'Router', 'lan2');
    for (const name of ['Smart TV-1', 'Console-1', 'Printer-1']) state = join(state, name);
    // The back bedroom is out of reach: the mandatory goals are not met yet.
    expect(stars(state, 'la-casa-familiar')).toBe(0);

    state = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 500, y: 410 } },
    ]);
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    // Everything navigates; the console is on the WiFi and the printer on DHCP.
    expect(stars(state, 'la-casa-familiar')).toBe(1);

    state = manual(state, 'Printer-1', '192.168.1.50', '192.168.1.1');
    expect(stars(state, 'la-casa-familiar')).toBe(1);

    // Cabled and joined at once: the cable is the shorter way out, so it browses over a cable (D90).
    state = cablePorts(state, 'Console-1', 'eth', 'Router', 'lan3');
    expect(stars(state, 'la-casa-familiar')).toBe(3);

    // The house allows one repeater and no switch: a switch nobody needs takes the third star.
    const wasted = run(state, [
      { type: 'add-device', kind: 'switch', position: { x: 160, y: 420 } },
    ]);
    expect(stars(wasted, 'la-casa-familiar')).toBe(2);
  });

  it('20 — reaches three stars with one switch, one repeater, the console by cable and the office printer', () => {
    let state = start('la-casa-con-oficina');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');

    state = run(state, [{ type: 'add-device', kind: 'switch', position: { x: 160, y: 420 } }]);
    const switchId = idOfKind(state, 'switch');
    state = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: switchId, portId: 'p1' },
        b: { deviceId: idOf(state, 'Router'), portId: 'lan1' },
      },
    ]);
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4', 'PC-5'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: switchId, portId: `p${index + 2}` },
        },
      ]);
    }

    state = cablePorts(state, 'Console-1', 'eth', 'Router', 'lan2');
    for (const name of ['Smart TV-1', 'Printer-1', 'Laptop-1', 'Smartphone-1']) {
      state = join(state, name);
    }
    state = manual(state, 'Printer-1', '192.168.1.50', '192.168.1.1');
    state = run(state, [
      // D93: the English build asks for "Printer-Office", the word of its own language.
      { type: 'rename-device', id: idOf(state, 'Printer-1'), name: 'Printer-Office' },
    ]);

    // The garden phone is out of reach of the router: the house is still unsolved.
    expect(stars(state, 'la-casa-con-oficina')).toBe(0);

    state = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 670, y: 370 } },
    ]);
    state = join(state, 'Smartphone-2');
    expect(stars(state, 'la-casa-con-oficina')).toBe(3);

    // One switch and one repeater is what the house allows: a second switch takes the third star.
    const extra = run(state, [
      { type: 'add-device', kind: 'switch', position: { x: 1000, y: 700 } },
    ]);
    expect(stars(extra, 'la-casa-con-oficina')).toBe(2);
  });

  it('21 — reaches three stars with the TV by cable, the printer on a manual IP and the laptop named', () => {
    let state = start('la-casa-de-los-abuelos');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');
    state = cablePorts(state, 'PC-1', 'eth', 'Router', 'lan1');
    state = join(state, 'Smart TV-1');
    state = join(state, 'Printer-1');
    // The far bedroom is out of reach: the mandatory goals are not met yet.
    expect(stars(state, 'la-casa-de-los-abuelos')).toBe(0);

    state = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 330, y: 230 } },
    ]);
    state = join(state, 'Laptop-1');
    state = join(state, 'Smartphone-1');
    // Everything navigates; the TV is on the WiFi and the printer on DHCP: one star.
    expect(stars(state, 'la-casa-de-los-abuelos')).toBe(1);

    state = manual(state, 'Printer-1', '192.168.1.50', '192.168.1.1');
    expect(stars(state, 'la-casa-de-los-abuelos')).toBe(1);

    // The TV by cable and joined at once: the cable is the shorter way out, so it browses over a
    // cable (D90), and the laptop with a name of its own leaves the house with three stars.
    state = cablePorts(state, 'Smart TV-1', 'eth', 'Router', 'lan2');
    expect(stars(state, 'la-casa-de-los-abuelos')).toBe(1);
    state = run(state, [
      { type: 'rename-device', id: idOf(state, 'Laptop-1'), name: 'Laptop-Marta' },
    ]);
    expect(stars(state, 'la-casa-de-los-abuelos')).toBe(3);

    // The house allows one repeater and no switch: a switch nobody needs takes the third star.
    const wasted = run(state, [
      { type: 'add-device', kind: 'switch', position: { x: 160, y: 420 } },
    ]);
    expect(stars(wasted, 'la-casa-de-los-abuelos')).toBe(2);
  });

  it('22 — reaches three stars with the TV by cable, the near bedroom on 5 GHz and the printer by hand', () => {
    let state = start('el-piso-compartido');
    state = cablePorts(state, 'Router', 'wan', 'Internet', 'wan');

    // The switch of the living room and its five computers: the router alone has four sockets.
    state = run(state, [{ type: 'add-device', kind: 'switch', position: { x: 620, y: 340 } }]);
    const switchId = idOfKind(state, 'switch');
    state = run(state, [
      {
        type: 'connect-cable',
        a: { deviceId: switchId, portId: 'p1' },
        b: { deviceId: idOf(state, 'Router'), portId: 'lan1' },
      },
    ]);
    for (const [index, pc] of ['PC-1', 'PC-2', 'PC-3', 'PC-4', 'PC-5'].entries()) {
      state = run(state, [
        {
          type: 'connect-cable',
          a: { deviceId: idOf(state, pc), portId: 'eth' },
          b: { deviceId: switchId, portId: `p${index + 2}` },
        },
      ]);
    }

    // Every client of the flat on the network: the mandatory goals are met and the design of the
    // house — the TV by cable and the printer on a manual address — is still pending.
    for (const name of ['Smart TV-1', 'Console-1', 'Laptop-1', 'Laptop-2', 'Smartphone-1', 'Printer-1']) {
      state = join(state, name);
    }
    expect(stars(state, 'el-piso-compartido')).toBe(1);

    // Cabled and joined at once: the cable is the way out the domain uses, so the TV browses
    // over its cable (D90) and the first design goal is met.
    state = cablePorts(state, 'Smart TV-1', 'eth', 'Router', 'lan2');
    expect(stars(state, 'el-piso-compartido')).toBe(1);

    // The shared printer with an address of its own, and the flat keeps its three stars.
    state = manual(state, 'Printer-1', '192.168.1.50', '192.168.1.1');
    expect(stars(state, 'el-piso-compartido')).toBe(3);

    // The flat allows one switch and no repeater: a repeater nobody needs takes the third star.
    const wasted = run(state, [
      { type: 'add-device', kind: 'repeater', position: { x: 300, y: 600 } },
    ]);
    expect(stars(wasted, 'el-piso-compartido')).toBe(2);
  });
});
