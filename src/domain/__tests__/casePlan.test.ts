/**
 * D144 and D146: `casa` in the case payload and the version 2 of a case. A case that uses neither
 * the house plan nor a placement goal is written exactly as version 1 was; the reader accepts
 * both versions and refuses an unknown house or a broken placement goal as `esquema-invalido`.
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
import { createLab, type Lab } from '../lab';
import { levelsIn } from '../levels';
import type { Mission, MissionGoal } from '../mission';
import type { Room } from '../types';

const META: CaseMeta = {
  titulo: 'Red del aula',
  consigna: 'Conecta los equipos',
  autor: 'Profa. Ruiz',
};

/** The exact link of the example lab with that metadata, before version 2 existed. */
const V1_PAYLOAD =
  'eyJ2IjoxLCJjYXNvIjp7InRpdHVsbyI6IlJlZCBkZWwgYXVsYSIsImNvbnNpZ25hIjoiQ29uZWN0YSBsb3MgZXF1aXBvcyIsImF1dG9yIjoiUHJvZmEuIFJ1aXoifSwibGFiIjp7InJvdXRlciI6eyJsYW5JcCI6IjE5Mi4xNjguMS4xIiwid2FuSXAiOiIyMDMuMC4xMTMuMiIsInNzaWQiOiJOZXQtTGFiIiwiZGhjcCI6eyJkZXNkZSI6MiwiaGFzdGEiOjEwMH19LCJkaXNwb3NpdGl2b3MiOlt7ImsiOiJyb3V0ZXIiLCJuIjoiUm91dGVyIiwieCI6NTYwLCJ5IjoxNjAsImV0aCI6dHJ1ZSwid2lmaSI6dHJ1ZSwiYXNvYyI6ZmFsc2V9LHsiayI6InN3aXRjaCIsIm4iOiJTd2l0Y2gtMSIsIngiOjU2MCwieSI6MzYwLCJldGgiOnRydWUsIndpZmkiOmZhbHNlLCJhc29jIjpmYWxzZX0seyJrIjoibGFwdG9wIiwibiI6IkxhcHRvcC0xIiwieCI6MzAwLCJ5Ijo0ODAsImV0aCI6dHJ1ZSwid2lmaSI6dHJ1ZSwiYXNvYyI6ZmFsc2V9LHsiayI6ImxhcHRvcCIsIm4iOiJMYXB0b3AtMiIsIngiOjc0MCwieSI6MzQwLCJldGgiOnRydWUsIndpZmkiOnRydWUsImFzb2MiOnRydWV9LHsiayI6InBob25lIiwibiI6IlNtYXJ0cGhvbmUtMSIsIngiOjg1MCwieSI6NDUwLCJldGgiOmZhbHNlLCJ3aWZpIjp0cnVlLCJhc29jIjp0cnVlfV0sImNhYmxlcyI6W3siYSI6WzAsIndhbiJdLCJiIjpbImludGVybmV0Iiwid2FuIl19LHsiYSI6WzAsImxhbjEiXSwiYiI6WzEsInAxIl19LHsiYSI6WzIsImV0aCJdLCJiIjpbMSwicDIiXX1dfX0';

const ROOM: Room = { id: 'salon', rect: { x: 40, y: 100, width: 400, height: 300 } };

function unwrap(result: ReturnType<typeof encodeCase>): { payload: string; json: string } {
  if (!result.ok) throw new Error(`expected ok, got ${result.failure.code} at ${String(result.failure.params?.campo)}`);
  return result;
}

function decode(text: string): CaseData {
  const result = decodeCase(text);
  if (!result.ok) throw new Error(`expected ok, got ${result.failure.code}`);
  return result.data;
}

function failureOf(text: string): CaseFailure {
  const result = decodeCase(text);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('unreachable: the case was accepted');
  return result.failure;
}

function payloadFor(body: unknown): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(body))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function readPayload(text: string): Record<string, unknown> {
  const standard = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function house(id: string) {
  const found = levelsIn().find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

function roomLab(): Lab {
  return { ...createLab(), rooms: [ROOM] };
}

const placedGoal: MissionGoal = {
  kind: 'placed',
  deviceKind: 'laptop',
  roomId: 'salon',
  via: 'online',
  count: 1,
};

function placedMission(goal: MissionGoal = placedGoal): Mission {
  return { goals: [goal], designGoals: [], lockedIds: [] };
}

describe('the version of the case (D146)', () => {
  it('writes a case with no plan and no placement goal byte for byte as version 1', () => {
    const encoded = unwrap(encodeCase({ meta: META, lab: createExampleLab() }));

    expect(encoded.payload).toBe(V1_PAYLOAD);
    expect(readPayload(encoded.payload).v).toBe(1);
    expect(CASE_VERSION).toBe(1);
    expect(decode(encoded.payload).meta).toEqual(META);
  });

  it('writes version 2 when the lab carries a plan, with casa next to the lab', () => {
    const lab = house('la-casa-familiar').startLab;
    const encoded = unwrap(encodeCase({ meta: null, lab }));

    const payload = readPayload(encoded.payload);
    expect(payload.v).toBe(2);
    expect(payload.casa).toBe('la-casa-familiar');
    expect('plan' in (payload.lab as Record<string, unknown>)).toBe(false);
    expect(decode(encoded.payload).lab.plan).toBe('la-casa-familiar');
    expect(decode(encoded.json).lab.plan).toBe('la-casa-familiar');
  });

  it('writes version 2 when a mission carries a placement goal, without needing a plan', () => {
    const encoded = unwrap(encodeCase({ meta: null, lab: roomLab(), mission: placedMission() }));

    const payload = readPayload(encoded.payload);
    expect(payload.v).toBe(2);
    expect('casa' in payload).toBe(false);
    expect(payload.mision).toEqual({
      objetivos: [{ k: 'equipo', tipo: 'laptop', hab: 'salon', via: 'online', n: 1 }],
    });
    expect(decode(encoded.payload).mission).toEqual(placedMission());
  });

  it('round-trips the placement goal through the link and through the file', () => {
    const lab = { ...house('la-casa-familiar').startLab };
    const mission = placedMission({ kind: 'placed', deviceKind: 'tv', roomId: 'kitchen', via: 'wired', count: 2 });
    const data: CaseInput = { meta: META, lab, mission };

    const encoded = unwrap(encodeCase(data));
    expect(decode(encoded.payload).mission).toEqual(mission);
    expect(decode(encoded.json).mission).toEqual(mission);
    expect(decode(encoded.payload).lab.plan).toBe('la-casa-familiar');
  });

  it('reads a version 2 case without casa or placement goals exactly like version 1', () => {
    const data = decode(payloadFor({ v: 2, lab: { dispositivos: [], cables: [] } }));

    expect(data.lab.plan).toBeUndefined();
    expect(data.mission).toBeNull();
    expect(data.lab.devices.map((device) => device.kind)).toEqual(['internet']);
  });

  it('still reads an old version 1 case with a device and a cable', () => {
    const data = decode(
      payloadFor({
        v: 1,
        lab: {
          dispositivos: [{ k: 'laptop', n: 'Laptop-1', x: 100, y: 100, eth: true, wifi: true, asoc: false }],
          cables: [],
        },
      }),
    );

    expect(data.lab.devices[1]).toMatchObject({ kind: 'laptop', name: 'Laptop-1' });
    expect(data.lab.plan).toBeUndefined();
  });
});

describe('the validation of casa and placement goals (D146)', () => {
  const baseLab = { dispositivos: [], cables: [], habitaciones: [{ id: 'salon', rect: [40, 100, 400, 300] }] };

  it('refuses an unknown or non-house casa as esquema-invalido', () => {
    for (const casa of ['no-existe', 'enchufa-portatil', 7]) {
      const failure = failureOf(payloadFor({ v: 2, casa, lab: baseLab }));
      expect(failure).toMatchObject({ code: 'esquema-invalido', params: { campo: 'casa' } });
    }
  });

  it('refuses an unknown placement kind, room, via or count', () => {
    const withGoal = (goal: Record<string, unknown>) =>
      payloadFor({
        v: 2,
        lab: baseLab,
        mision: { objetivos: [{ k: 'equipo', tipo: 'laptop', hab: 'salon', via: 'online', n: 1, ...goal }] },
      });

    expect(failureOf(withGoal({ tipo: 'router' }))).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'mision.objetivos[0].tipo' },
    });
    expect(failureOf(withGoal({ hab: 'no-existe' }))).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'mision.objetivos[0].hab' },
    });
    expect(failureOf(withGoal({ via: 'bluetooth' }))).toMatchObject({
      code: 'esquema-invalido',
      params: { campo: 'mision.objetivos[0].via' },
    });
    for (const n of [0, 10, 1.5, '2']) {
      expect(failureOf(withGoal({ n }))).toMatchObject({
        code: 'esquema-invalido',
        params: { campo: 'mision.objetivos[0].n' },
      });
    }
  });

  it('keeps the self-read check of encodeCase: an invalid case is refused when encoding', () => {
    const badPlan = encodeCase({
      meta: null,
      lab: { ...createLab(), plan: 'no-existe' as never },
    });
    expect(badPlan.ok).toBe(false);
    if (!badPlan.ok) {
      expect(badPlan.failure).toMatchObject({ code: 'esquema-invalido', params: { campo: 'casa' } });
    }

    const badCount = encodeCase({
      meta: null,
      lab: roomLab(),
      mission: placedMission({ ...placedGoal, count: 10 } as MissionGoal),
    });
    expect(badCount.ok).toBe(false);
    if (!badCount.ok) {
      expect(badCount.failure).toMatchObject({
        code: 'esquema-invalido',
        params: { campo: 'mision.objetivos[0].n' },
      });
    }
  });
});
