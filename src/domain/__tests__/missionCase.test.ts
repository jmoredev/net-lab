/**
 * S138, S139, S141 and D128: the `mision` block of a case payload — written, read and validated.
 *
 * Every assertion goes through the public `encodeCase` / `decodeCase`, so what is fixed here is
 * what a shared case does: a mission travels with the goals the student already knows, each goal
 * names its device by its index in `dispositivos` (like `cables` and `tomas`), and a case with
 * no mission is byte for byte the case of today.
 */
import { describe, expect, it } from 'vitest';
import {
  CASE_VERSION,
  decodeCase,
  encodeCase,
  type CaseData,
  type CaseFailure,
  type CaseInput,
  type CaseMeta,
} from '../case';
import { createExampleLab } from '../example';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab, type Result } from '../lab';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  MAX_MISSION_MATERIAL,
  type Mission,
  type MissionGoal,
} from '../mission';
import { MAX_NAME_LENGTH } from '../types';

/* ------------------------------------------------------------------------------------
 * Fixtures and helpers
 * ---------------------------------------------------------------------------------- */

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

function encode(value: CaseInput): string {
  const result = encodeCase(value);
  if (!result.ok) {
    throw new Error(`expected ok, got: ${result.failure.code} at ${String(result.failure.params?.campo)}`);
  }
  return result.payload;
}

function decode(text: string): CaseData {
  const result = decodeCase(text);
  if (!result.ok) {
    throw new Error(`expected ok, got: ${result.failure.code} at ${String(result.failure.params?.campo)}`);
  }
  return result.data;
}

function failureOf(text: string): CaseFailure {
  const result = decodeCase(text);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('unreachable: the case was accepted');
  return result.failure;
}

/** The base64url code of an arbitrary payload, so a test can send what `encode` never writes. */
function payloadFor(body: unknown): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(body))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The JSON behind a link, read the way a curious student could read it. */
function readPayload(text: string): Record<string, unknown> {
  const standard = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

interface RawDevice {
  k: string;
  n: string;
  x: number;
  y: number;
  eth: boolean;
  wifi: boolean;
  asoc: boolean;
}

function rawDevice(k: string, n = k, overrides: Partial<RawDevice> = {}): RawDevice {
  return { k, n, x: 100, y: 100, eth: true, wifi: true, asoc: false, ...overrides };
}

/**
 * The lab every mission test starts from: a router on the Internet, a laptop, a phone and a
 * switch, so the payload indexes are fixed and readable — 0 router, 1 laptop, 2 phone, 3 switch.
 */
function missionLab(): { lab: Lab; routerId: string; laptopId: string; phoneId: string; switchId: string } {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 300, y: 480 }));
  lab = unwrap(addDevice(lab, 'phone', { x: 700, y: 500 }));
  lab = unwrap(addDevice(lab, 'switch', { x: 560, y: 360 }));
  // The devices are added before the cable on purpose: a link takes the next id, so cabling first
  // would leave the device ids with the gaps a rebuild cannot keep (S61). Here the four ids are the
  // positional ones the same case comes back with, which is what a round trip has to compare.
  const [routerId, laptopId, phoneId, switchId] = lab.devices.slice(1).map((device) => device.id);
  lab = unwrap(connectCable(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }));
  return { lab, routerId, laptopId, phoneId, switchId };
}

/** A mission with the pieces D128 gives it: the goals the test asks for and nothing else. */
function missionWith(goals: MissionGoal[], overrides: Partial<Mission> = {}): Mission {
  return { goals, designGoals: [], lockedIds: [], ...overrides };
}

/** A payload with three devices and no router, so the indexes of the goals below are 0, 1, 2. */
const PLAIN_DEVICES: RawDevice[] = [rawDevice('laptop'), rawDevice('phone'), rawDevice('switch')];

function payloadWith(missionBlock: unknown, devices: RawDevice[] = PLAIN_DEVICES): string {
  return payloadFor({ v: CASE_VERSION, lab: { dispositivos: devices, cables: [] }, mision: missionBlock });
}

/** The `campo` of an `esquema-invalido` failure, which is the path a teacher reads (S57). */
function fieldOf(failure: CaseFailure): unknown {
  return failure.code === 'esquema-invalido' ? failure.params?.campo : undefined;
}

function expectInvalid(text: string, campo: string): void {
  const failure = failureOf(text);
  expect({ code: failure.code, campo: fieldOf(failure) }).toEqual({ code: 'esquema-invalido', campo });
}

/* ------------------------------------------------------------------------------------
 * 1. The block travels (D128)
 * ---------------------------------------------------------------------------------- */

describe('case codec: the mission block', () => {
  it('writes no block for a case with no mission, and one for a case with it', () => {
    const { lab, laptopId } = missionLab();
    expect('mision' in readPayload(encode({ meta: null, lab, mission: null }))).toBe(false);

    const withMission = readPayload(
      encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) }),
    );
    expect(withMission.mision).toEqual({ objetivos: [{ k: 'online', d: 1 }] });
  });

  it('names the device of every goal kind with its index in dispositivos', () => {
    const { lab, routerId, laptopId } = missionLab();
    const goals: MissionGoal[] = [
      { kind: 'online', deviceId: laptopId },
      { kind: 'wired-online', deviceId: laptopId },
      { kind: 'manual-online', deviceId: laptopId },
      { kind: 'band-is', deviceId: laptopId, band: '5' },
      { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
    ];

    const payload = readPayload(encode({ meta: null, lab, mission: missionWith(goals) }));
    expect(payload.mision).toEqual({
      objetivos: [
        { k: 'online', d: 1 },
        { k: 'wired-online', d: 1 },
        { k: 'manual-online', d: 1 },
        { k: 'band-is', d: 1, banda: '5' },
        { k: 'device-named', d: 0, n: 'Router-2B' },
      ],
    });
  });

  it('writes the design goals, the material and the locked devices under their own names', () => {
    const { lab, routerId, laptopId } = missionLab();
    const value: CaseInput = {
      meta: null,
      lab,
      mission: missionWith(
        [{ kind: 'online', deviceId: laptopId }],
        {
        designGoals: [{ kind: 'device-named', deviceId: laptopId, name: 'Portátil-Ana' }],
        materialLimit: { switch: 2, repeater: 1 },
        lockedIds: [routerId, laptopId],
      }),
    };

    expect(readPayload(encode(value)).mision).toEqual({
      objetivos: [{ k: 'online', d: 1 }],
      diseno: [{ k: 'device-named', d: 1, n: 'Portátil-Ana' }],
      material: { switch: 2, repetidor: 1 },
      fijos: [0, 1],
    });
  });

  it('omits the optional parts it does not have, so an empty list is never written', () => {
    const { lab, laptopId } = missionLab();
    const payload = readPayload(
      encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) }),
    );
    const block = payload.mision as Record<string, unknown>;

    expect(Object.keys(block)).toEqual(['objetivos']);
    expect('diseno' in block).toBe(false);
    expect('material' in block).toBe(false);
    expect('fijos' in block).toBe(false);
  });

  it('keeps the version of the case at 1 (D128)', () => {
    const { lab, laptopId } = missionLab();
    const payload = readPayload(
      encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) }),
    );

    expect(payload.v).toBe(1);
    expect(CASE_VERSION).toBe(1);
    expect(decode(encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) })).mission).toEqual(
      missionWith([{ kind: 'online', deviceId: laptopId }]),
    );
  });

  it('maps the indexes back to the positional ids on the way in', () => {
    const { lab, routerId, switchId, phoneId } = missionLab();
    const round = decode(
      encode({
        meta: null,
        lab,
        mission: missionWith([{ kind: 'device-named', deviceId: routerId, name: 'Router-2B' }], {
          designGoals: [{ kind: 'band-is', deviceId: phoneId, band: '2.4' }],
          lockedIds: [routerId, switchId],
        }),
      }),
    );

    expect(round.mission).toEqual({
      goals: [{ kind: 'device-named', deviceId: 'd1', name: 'Router-2B' }],
      designGoals: [{ kind: 'band-is', deviceId: 'd3', band: '2.4' }],
      lockedIds: ['d1', 'd4'],
    });
    // And the ids name the devices the teacher locked, not others.
    expect(round.lab.devices.filter((device) => round.mission?.lockedIds.includes(device.id)).map((device) => device.name))
      .toEqual(['Router', 'Switch-1']);
  });

  it('reads a mission back exactly, for every goal kind', () => {
    const { lab, routerId, laptopId, phoneId } = missionLab();
    const goals: MissionGoal[] = [
      { kind: 'online', deviceId: laptopId },
      { kind: 'wired-online', deviceId: laptopId },
      { kind: 'manual-online', deviceId: phoneId },
      { kind: 'band-is', deviceId: phoneId, band: '2.4' },
      { kind: 'device-named', deviceId: routerId, name: 'Router-2B' },
    ];
    const value: CaseInput = { meta: null, lab, mission: missionWith(goals) };

    expect(decode(encode(value)).mission).toEqual(value.mission);
    expect(decode(encode(value)).lab).toEqual(value.lab);
  });

  it('leaves the lab and the metadata untouched, so an older build opens the case as always', () => {
    const { lab, laptopId } = missionLab();
    const withMission = readPayload(
      encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) }),
    );
    // What a reader that knows nothing about `mision` sees: the same payload with the block gone.
    const withoutMission: Record<string, unknown> = { ...withMission };
    delete withoutMission.mision;

    const older = decode(payloadFor(withoutMission));
    const current = decode(encode({ meta: null, lab, mission: missionWith([{ kind: 'online', deviceId: laptopId }]) }));

    expect(current.lab).toEqual(older.lab);
    expect(current.meta).toEqual(older.meta);
    expect(older.mission).toBeNull();
  });

  it('decodes the documented shape, with the mission block and the goals it carries', () => {
    const documented = {
      v: 1,
      caso: { titulo: 'Red del aula 2.ºB', consigna: 'Conecta todos los equipos', autor: 'Profe' },
      lab: { dispositivos: PLAIN_DEVICES, cables: [] },
      mision: {
        objetivos: [
          { k: 'online', d: 0 },
          { k: 'band-is', d: 1, banda: '5' },
          { k: 'device-named', d: 2, n: 'Switch-Aula' },
        ],
        diseno: [{ k: 'wired-online', d: 0 }],
        material: { switch: 1, repetidor: 0 },
        fijos: [2],
      },
    };

    const data = decode(payloadFor(documented));
    expect(data.meta).toEqual(documented.caso);
    expect(data.mission).toEqual({
      goals: [
        { kind: 'online', deviceId: 'd1' },
        { kind: 'band-is', deviceId: 'd2', band: '5' },
        { kind: 'device-named', deviceId: 'd3', name: 'Switch-Aula' },
      ],
      designGoals: [{ kind: 'wired-online', deviceId: 'd1' }],
      materialLimit: { switch: 1, repeater: 0 },
      lockedIds: ['d3'],
    });
    // A second trip writes back the same block.
    expect(readPayload(encode(data)).mision).toEqual(documented.mision);
  });
});

/* ------------------------------------------------------------------------------------
 * 2. The block is validated (D128, D131)
 * ---------------------------------------------------------------------------------- */

describe('case codec: a mission it cannot read is refused', () => {
  const cases: { name: string; block: unknown; campo: string }[] = [
    { name: 'a block that is not an object', block: 'mision', campo: 'mision' },
    { name: 'a block with no objetivos', block: {}, campo: 'mision.objetivos' },
    { name: 'objetivos that are not a list', block: { objetivos: {} }, campo: 'mision.objetivos' },
    { name: 'a mission with no goal at all', block: { objetivos: [] }, campo: 'mision.objetivos' },
    {
      name: 'more mandatory goals than the cap',
      block: { objetivos: Array.from({ length: MAX_MISSION_GOALS + 1 }, () => ({ k: 'online', d: 0 })) },
      campo: 'mision.objetivos',
    },
    {
      name: 'more design goals than the cap',
      block: {
        objetivos: [{ k: 'online', d: 0 }],
        diseno: Array.from({ length: MAX_MISSION_DESIGN_GOALS + 1 }, () => ({ k: 'online', d: 0 })),
      },
      campo: 'mision.diseno',
    },
    { name: 'a goal that is not an object', block: { objetivos: ['online'] }, campo: 'mision.objetivos[0]' },
    {
      name: 'a goal with an unknown kind',
      block: { objetivos: [{ k: 'wifi-via', d: 0 }] },
      campo: 'mision.objetivos[0].k',
    },
    {
      name: 'a goal with no kind',
      block: { objetivos: [{ d: 0 }] },
      campo: 'mision.objetivos[0].k',
    },
    {
      name: 'a goal index past the last device',
      block: { objetivos: [{ k: 'online', d: 3 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a negative goal index',
      block: { objetivos: [{ k: 'online', d: -1 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a goal index that is not an integer',
      block: { objetivos: [{ k: 'online', d: 1.5 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a goal index that is not a number',
      block: { objetivos: [{ k: 'online', d: '0' }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'online on an unreachable device kind, here a switch',
      block: { objetivos: [{ k: 'online', d: 2 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'wired-online on a device with no Ethernet port, here a phone',
      block: { objetivos: [{ k: 'wired-online', d: 1 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'band-is on a device with no radio, here a switch',
      block: { objetivos: [{ k: 'band-is', d: 2, banda: '2.4' }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'manual-online on a device that cannot hold an address, here a switch',
      block: { objetivos: [{ k: 'manual-online', d: 2 }] },
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'band-is with no band',
      block: { objetivos: [{ k: 'band-is', d: 0 }] },
      campo: 'mision.objetivos[0].banda',
    },
    {
      name: 'band-is with a band nobody broadcasts',
      block: { objetivos: [{ k: 'band-is', d: 0, banda: '6' }] },
      campo: 'mision.objetivos[0].banda',
    },
    {
      name: 'device-named with no name',
      block: { objetivos: [{ k: 'device-named', d: 0 }] },
      campo: 'mision.objetivos[0].n',
    },
    {
      name: 'device-named with an empty name',
      block: { objetivos: [{ k: 'device-named', d: 0, n: '   ' }] },
      campo: 'mision.objetivos[0].n',
    },
    {
      name: 'device-named with a name past the cap',
      block: { objetivos: [{ k: 'device-named', d: 0, n: 'x'.repeat(MAX_NAME_LENGTH + 1) }] },
      campo: 'mision.objetivos[0].n',
    },
    {
      name: 'a design goal with an index past the last device',
      block: { objetivos: [{ k: 'online', d: 0 }], diseno: [{ k: 'online', d: 7 }] },
      campo: 'mision.diseno[0].d',
    },
    {
      name: 'material that is not an object',
      block: { objetivos: [{ k: 'online', d: 0 }], material: [1, 2] },
      campo: 'mision.material',
    },
    {
      name: 'material with no switch cap',
      block: { objetivos: [{ k: 'online', d: 0 }], material: { repetidor: 0 } },
      campo: 'mision.material.switch',
    },
    {
      name: 'material with a negative cap',
      block: { objetivos: [{ k: 'online', d: 0 }], material: { switch: -1, repetidor: 0 } },
      campo: 'mision.material.switch',
    },
    {
      name: 'material with a cap that is not an integer',
      block: { objetivos: [{ k: 'online', d: 0 }], material: { switch: 1, repetidor: 0.5 } },
      campo: 'mision.material.repetidor',
    },
    {
      name: 'material past the cap of the payload',
      block: { objetivos: [{ k: 'online', d: 0 }], material: { switch: MAX_MISSION_MATERIAL + 1, repetidor: 0 } },
      campo: 'mision.material.switch',
    },
    {
      name: 'fijos that are not a list',
      block: { objetivos: [{ k: 'online', d: 0 }], fijos: 1 },
      campo: 'mision.fijos',
    },
    {
      name: 'a locked device past the last one',
      block: { objetivos: [{ k: 'online', d: 0 }], fijos: [3] },
      campo: 'mision.fijos[0]',
    },
    {
      name: 'a locked device that is not an integer',
      block: { objetivos: [{ k: 'online', d: 0 }], fijos: [0.5] },
      campo: 'mision.fijos[0]',
    },
    {
      name: 'the same device locked twice',
      block: { objetivos: [{ k: 'online', d: 0 }], fijos: [0, 2, 0] },
      campo: 'mision.fijos[2]',
    },
  ];

  for (const candidate of cases) {
    it(`${candidate.name}: esquema-invalido at ${candidate.campo}`, () => {
      const text = payloadWith(candidate.block);
      expectInvalid(text, candidate.campo);
      // Nothing of the refused payload is decoded, not even the lab: the current one stays put.
      expect(decodeCase(text).ok).toBe(false);
    });
  }

  it('accepts the caps exactly, and the empty optional lists', () => {
    const full = {
      objetivos: Array.from({ length: MAX_MISSION_GOALS }, () => ({ k: 'online', d: 0 })),
      diseno: Array.from({ length: MAX_MISSION_DESIGN_GOALS }, () => ({ k: 'online', d: 0 })),
      material: { switch: MAX_MISSION_MATERIAL, repetidor: MAX_MISSION_MATERIAL },
      fijos: [0, 1],
    };
    const data = decode(payloadWith(full));
    expect(data.mission?.goals).toHaveLength(MAX_MISSION_GOALS);
    expect(data.mission?.designGoals).toHaveLength(MAX_MISSION_DESIGN_GOALS);
    expect(data.mission?.materialLimit).toEqual({ switch: 20, repeater: 20 });

    // An empty `diseno` says nothing and is read as "no design goals"; a writer never emits it.
    const empty = decode(payloadWith({ objetivos: [{ k: 'online', d: 0 }], diseno: [] }));
    expect(empty.mission?.designGoals).toEqual([]);
    expect('diseno' in (readPayload(encode(empty)).mision as Record<string, unknown>)).toBe(false);
  });

  it('leaves an unrelated field of the payload alone, as it always did', () => {
    const text = payloadFor({ v: 1, lab: { dispositivos: PLAIN_DEVICES, cables: [] }, otraCosa: true });
    expect(decode(text).mission).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------
 * 3. The writer refuses what the reader would refuse (D128, D133)
 * ---------------------------------------------------------------------------------- */

describe('case codec: encodeCase refuses a mission it would not read back', () => {
  const cases: { name: string; build: () => CaseInput; campo: string }[] = [];
  const { lab, routerId, laptopId, phoneId, switchId } = missionLab();
  const base = (overrides: Partial<Mission>): CaseInput => ({
    meta: null,
    lab,
    mission: missionWith([{ kind: 'online', deviceId: laptopId }], overrides),
  });

  cases.push(
    { name: 'a mission with no goal at all', build: () => base({ goals: [] }), campo: 'mision.objetivos' },
    {
      name: 'more mandatory goals than the cap',
      build: () => base({ goals: Array.from({ length: MAX_MISSION_GOALS + 1 }, () => ({ kind: 'online', deviceId: laptopId })) }),
      campo: 'mision.objetivos',
    },
    {
      name: 'more design goals than the cap',
      build: () =>
        base({
          designGoals: Array.from({ length: MAX_MISSION_DESIGN_GOALS + 1 }, () => ({
            kind: 'online' as const,
            deviceId: laptopId,
          })),
        }),
      campo: 'mision.diseno',
    },
    {
      name: 'a goal that names a device the lab does not have',
      build: () => base({ goals: [{ kind: 'online', deviceId: 'd99' }] }),
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a goal that names the Internet node, which never travels',
      build: () => base({ goals: [{ kind: 'device-named', deviceId: INTERNET_ID, name: 'Internet' }] }),
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a goal the device does not admit',
      build: () => base({ goals: [{ kind: 'wired-online', deviceId: phoneId }] }),
      campo: 'mision.objetivos[0].d',
    },
    {
      name: 'a name past the cap',
      build: () =>
        base({ goals: [{ kind: 'device-named', deviceId: laptopId, name: 'x'.repeat(MAX_NAME_LENGTH + 1) }] }),
      campo: 'mision.objetivos[0].n',
    },
    {
      name: 'an empty name',
      build: () => base({ designGoals: [{ kind: 'device-named', deviceId: laptopId, name: ' ' }] }),
      campo: 'mision.diseno[0].n',
    },
    {
      name: 'a negative material cap',
      build: () => base({ materialLimit: { switch: -1, repeater: 0 } }),
      campo: 'mision.material.switch',
    },
    {
      name: 'material past the cap of the payload',
      build: () => base({ materialLimit: { switch: 0, repeater: MAX_MISSION_MATERIAL + 1 } }),
      campo: 'mision.material.repetidor',
    },
    {
      name: 'a cap that is not an integer',
      build: () => base({ materialLimit: { switch: 0.5, repeater: 0 } }),
      campo: 'mision.material.switch',
    },
    {
      name: 'a locked device the lab does not have',
      build: () => base({ lockedIds: ['d99'] }),
      campo: 'mision.fijos[0]',
    },
    {
      name: 'the same device locked twice',
      build: () => base({ lockedIds: [routerId, switchId, routerId] }),
      campo: 'mision.fijos[2]',
    },
    {
      name: 'an ineligible device inside the design goals',
      build: () => base({ designGoals: [{ kind: 'online', deviceId: switchId }] }),
      campo: 'mision.diseno[0].d',
    },
  );

  for (const candidate of cases) {
    it(`${candidate.name}: esquema-invalido at ${candidate.campo}`, () => {
      const result = encodeCase(candidate.build());
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect({ code: result.failure.code, campo: fieldOf(result.failure) }).toEqual({
        code: 'esquema-invalido',
        campo: candidate.campo,
      });
    });
  }
});

/* ------------------------------------------------------------------------------------
 * 4. A case with no mission is the case of today (S141)
 * ---------------------------------------------------------------------------------- */

/** The link `encodeCase` wrote for the example lab and its metadata before the mission existed. */
const EXAMPLE_LINK =
  'eyJ2IjoxLCJjYXNvIjp7InRpdHVsbyI6IkxhIHJlZCBubyByZXBhcnRlIGRpcmVjY2lvbmVzIiwiY29uc2lnbmEiOiJFbCBwb3J0w6F0aWwgZGUgTnXDsW8gbm8gbGxlZ2EgYSBpbnRlcm5ldC4gQXZlcmlndWEgcG9yIHF1w6kgeSBhcnLDqWdsYWxvLiIsImF1dG9yIjoiUGFyZWphIDcg4oCUIEFuYSB5IEx1aXMifSwibGFiIjp7InJvdXRlciI6eyJsYW5JcCI6IjE5Mi4xNjguMS4xIiwid2FuSXAiOiIyMDMuMC4xMTMuMiIsInNzaWQiOiJOZXQtTGFiIiwiZGhjcCI6eyJkZXNkZSI6MiwiaGFzdGEiOjEwMH19LCJkaXNwb3NpdGl2b3MiOlt7ImsiOiJyb3V0ZXIiLCJuIjoiUm91dGVyIiwieCI6NTYwLCJ5IjoxNjAsImV0aCI6dHJ1ZSwid2lmaSI6dHJ1ZSwiYXNvYyI6ZmFsc2V9LHsiayI6InN3aXRjaCIsIm4iOiJTd2l0Y2gtMSIsIngiOjU2MCwieSI6MzYwLCJldGgiOnRydWUsIndpZmkiOmZhbHNlLCJhc29jIjpmYWxzZX0seyJrIjoibGFwdG9wIiwibiI6IkxhcHRvcC0xIiwieCI6MzAwLCJ5Ijo0ODAsImV0aCI6dHJ1ZSwid2lmaSI6dHJ1ZSwiYXNvYyI6ZmFsc2V9LHsiayI6ImxhcHRvcCIsIm4iOiJMYXB0b3AtMiIsIngiOjc0MCwieSI6MzQwLCJldGgiOnRydWUsIndpZmkiOnRydWUsImFzb2MiOnRydWV9LHsiayI6InBob25lIiwibiI6IlNtYXJ0cGhvbmUtMSIsIngiOjg1MCwieSI6NDUwLCJldGgiOmZhbHNlLCJ3aWZpIjp0cnVlLCJhc29jIjp0cnVlfV0sImNhYmxlcyI6W3siYSI6WzAsIndhbiJdLCJiIjpbImludGVybmV0Iiwid2FuIl19LHsiYSI6WzAsImxhbjEiXSwiYiI6WzEsInAxIl19LHsiYSI6WzIsImV0aCJdLCJiIjpbMSwicDIiXX1dfX0';

const META: CaseMeta = {
  titulo: 'La red no reparte direcciones',
  consigna: 'El portátil de Nuño no llega a internet. Averigua por qué y arréglalo.',
  autor: 'Pareja 7 — Ana y Luis',
};

describe('case codec: a case with no mission is unchanged (S141)', () => {
  it('writes the same bytes it wrote before the mission existed', () => {
    expect(encode({ meta: META, lab: createExampleLab(), mission: null })).toBe(EXAMPLE_LINK);
    // And the same case handed over without the field at all, as every caller of today does.
    expect(encode({ meta: META, lab: createExampleLab() })).toBe(EXAMPLE_LINK);
  });

  it('reads that link and writes it back byte for byte', () => {
    const data = decode(EXAMPLE_LINK);
    expect(data.meta).toEqual(META);
    expect(data.mission).toBeNull();
    expect(encode(data)).toBe(EXAMPLE_LINK);
    expect(readPayload(EXAMPLE_LINK).v).toBe(1);
  });
});
