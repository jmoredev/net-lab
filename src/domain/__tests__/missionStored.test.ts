/**
 * D130: the mission as the stored case keeps it.
 *
 * The envelope of `caseStorage` speaks the vocabulary of the payload — `objetivos`, `diseno`,
 * `material`, `fijos` — with one difference: a goal and a fixed device name their device by id and
 * not by its index in `dispositivos`, because the lab saved next to the case keeps its ids while
 * the order of the payload may change (a device deleted before the reload closes the gap). The
 * reader is the same one that reads a payload, so the caps, the kinds and the rules of D131 cannot
 * drift, and it reads the ids against the lab it travels with: a gone device keeps its goal (D130).
 */
import { describe, expect, it } from 'vitest';
import { readStoredMission, writeStoredMission } from '../case';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab, type Result } from '../lab';
import { evaluateGoals } from '../levels';
import { MAX_MISSION_GOALS, type Mission } from '../mission';
import { MAX_NAME_LENGTH } from '../types';

/** The `ok` of a domain mutator, which is a `Result` and not an exception. */
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

/**
 * The lab the stored mission travels with: a router, a laptop, a phone and a switch, so the ids are
 * `d1` to `d4` and every kind of goal has a device that admits it.
 */
function storedLab(): {
  lab: Lab;
  routerId: string;
  laptopId: string;
  phoneId: string;
  switchId: string;
} {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 300, y: 480 }));
  lab = unwrap(addDevice(lab, 'phone', { x: 700, y: 500 }));
  lab = unwrap(addDevice(lab, 'switch', { x: 560, y: 360 }));
  const [routerId, laptopId, phoneId, switchId] = lab.devices.slice(1).map((device) => device.id);
  lab = unwrap(
    connectCable(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
  );
  return { lab, routerId, laptopId, phoneId, switchId };
}

function missionWith(goals: Mission['goals'], overrides: Partial<Mission> = {}): Mission {
  return { goals, designGoals: [], lockedIds: [], ...overrides };
}

describe('the stored mission block (D130)', () => {
  it('writes the fields of the payload, with the id of each device', () => {
    const { routerId, laptopId, phoneId } = storedLab();

    const mission: Mission = {
      goals: [
        { kind: 'online', deviceId: laptopId },
        { kind: 'wired-online', deviceId: laptopId },
        { kind: 'manual-online', deviceId: laptopId },
        { kind: 'band-is', deviceId: phoneId, band: '5' },
        { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      ],
      designGoals: [{ kind: 'wired-online', deviceId: phoneId }],
      materialLimit: { switch: 1, repeater: 0 },
      lockedIds: [routerId, laptopId],
    };

    expect(writeStoredMission(mission)).toEqual({
      objetivos: [
        { k: 'online', d: laptopId },
        { k: 'wired-online', d: laptopId },
        { k: 'manual-online', d: laptopId },
        { k: 'band-is', d: phoneId, banda: '5' },
        { k: 'device-named', d: routerId, n: 'Router-2B' },
      ],
      diseno: [{ k: 'wired-online', d: phoneId }],
      material: { switch: 1, repetidor: 0 },
      fijos: [routerId, laptopId],
    });
  });

  it('leaves out the optional parts a mission does not have', () => {
    const { laptopId } = storedLab();
    const mission = missionWith([{ kind: 'online', deviceId: laptopId }]);

    expect(writeStoredMission(mission)).toEqual({ objetivos: [{ k: 'online', d: laptopId }] });
  });

  it('reads its own block back, ids and all', () => {
    const { routerId, laptopId, phoneId, lab } = storedLab();
    const mission: Mission = {
      goals: [
        { kind: 'band-is', deviceId: phoneId, band: '2.4' },
        { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
      ],
      designGoals: [{ kind: 'manual-online', deviceId: laptopId }],
      materialLimit: { switch: 2, repeater: 1 },
      lockedIds: [routerId],
    };

    expect(readStoredMission(writeStoredMission(mission), lab)).toEqual(mission);
  });

  it('reads nothing at all as a case with no mission', () => {
    const { lab } = storedLab();

    expect(readStoredMission(undefined, lab)).toBeNull();
    expect(readStoredMission(null, lab)).toBeNull();
  });

  it('refuses a block with no goal, or with a goal of another kind', () => {
    const { lab, laptopId } = storedLab();

    expect(readStoredMission({ objetivos: [] }, lab)).toBeNull();
    expect(readStoredMission({}, lab)).toBeNull();
    expect(readStoredMission({ objetivos: 'no' }, lab)).toBeNull();
    // `router-network` is a goal of a level and never of a mission (S138).
    expect(
      readStoredMission(
        { objetivos: [{ k: 'router-network', d: laptopId, lanIp: '192.168.1.1' }] },
        lab,
      ),
    ).toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'online', d: 0 }] }, lab)).toBeNull();
  });

  it('keeps a goal on a device the lab does not have, and refuses one that does not admit it (D131)', () => {
    const { lab, routerId, laptopId } = storedLab();

    expect(readStoredMission({ objetivos: [{ k: 'online', d: 'd99' }] }, lab)).toEqual(
      missionWith([{ kind: 'online', deviceId: 'd99' }]),
    );
    // The router is infrastructure: no client goal accepts it.
    expect(readStoredMission({ objetivos: [{ k: 'online', d: routerId }] }, lab)).toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'band-is', d: routerId, banda: '5' }] }, lab)).toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'wired-online', d: routerId }] }, lab)).toBeNull();
    // …but it may be renamed, which is what a case asks for with a naming goal.
    expect(readStoredMission({ objetivos: [{ k: 'device-named', d: routerId, n: 'Router-2B' }] }, lab)).not.toBeNull();
    // The laptop has no address of its own until the student gives it one, but it is addressable.
    expect(readStoredMission({ objetivos: [{ k: 'manual-online', d: laptopId }] }, lab)).not.toBeNull();
  });

  it('applies the caps and the datums of the payload', () => {
    const { lab, laptopId, phoneId } = storedLab();
    const many = Array.from({ length: MAX_MISSION_GOALS + 1 }, () => ({ k: 'online', d: laptopId }));

    expect(readStoredMission({ objetivos: many }, lab)).toBeNull();
    expect(
      readStoredMission({ objetivos: many.slice(0, MAX_MISSION_GOALS) }, lab),
    ).not.toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'band-is', d: phoneId, banda: '6' }] }, lab)).toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'band-is', d: phoneId }] }, lab)).toBeNull();
    expect(
      readStoredMission({ objetivos: [{ k: 'device-named', d: laptopId, n: '' }] }, lab),
    ).toBeNull();
    expect(
      readStoredMission(
        { objetivos: [{ k: 'device-named', d: laptopId, n: 'x'.repeat(MAX_NAME_LENGTH + 1) }] },
        lab,
      ),
    ).toBeNull();
    expect(
      readStoredMission({ objetivos: [{ k: 'online', d: laptopId }], material: { switch: -1, repetidor: 0 } }, lab),
    ).toBeNull();
    expect(
      readStoredMission(
        { objetivos: [{ k: 'online', d: laptopId }], material: { switch: 0.5, repetidor: 0 } },
        lab,
      ),
    ).toBeNull();
  });

  it('refuses a device locked twice, reads no list as none and drops a lock on a gone device', () => {
    const { lab, routerId, laptopId } = storedLab();
    const goals = [{ k: 'online', d: laptopId }];

    expect(readStoredMission({ objetivos: goals, fijos: [] }, lab)).toEqual(
      missionWith([{ kind: 'online', deviceId: laptopId }]),
    );
    expect(
      readStoredMission({ objetivos: goals, fijos: [routerId, routerId] }, lab),
    ).toBeNull();
    // D130: a lock on a device the student deleted goes with the device, not with the mission.
    expect(readStoredMission({ objetivos: goals, fijos: ['d99'] }, lab)?.lockedIds).toEqual([]);
  });

  it('keeps the goals of the devices the student deleted, and answers them as unmet (D130)', () => {
    const { lab, routerId, laptopId } = storedLab();
    // The case was written with the laptop on the lab; the student then deletes it.
    const after = { ...lab, devices: lab.devices.filter((device) => device.id !== laptopId) };
    const block = {
      objetivos: [{ k: 'online', d: laptopId }, { k: 'band-is', d: laptopId, banda: '5' }],
      diseno: [{ k: 'wired-online', d: laptopId }],
      fijos: [laptopId, routerId],
    };

    const mission = readStoredMission(block, after);
    expect(mission).toEqual({
      goals: [{ kind: 'online', deviceId: laptopId }, { kind: 'band-is', deviceId: laptopId, band: '5' }],
      designGoals: [{ kind: 'wired-online', deviceId: laptopId }],
      lockedIds: [routerId],
    });
    // The goal is still a goal of the mission: it counts, and it is simply not met.
    const met = evaluateGoals(after, mission?.goals ?? []).map((state) => state.met);
    expect(met).toEqual([false, false]);
    // Everything else about the goal is still read, device or no device.
    expect(readStoredMission({ objetivos: [{ k: 'band-is', d: 'd99', banda: '6' }] }, lab)).toBeNull();
    expect(readStoredMission({ objetivos: [{ k: 'device-named', d: 'd99', n: '' }] }, lab)).toBeNull();
  });
});
