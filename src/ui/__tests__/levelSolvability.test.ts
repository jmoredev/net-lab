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
import { evaluateGoals, isLevelComplete, levelsIn, type Level } from '../../domain/levels';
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
});
