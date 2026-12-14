/**
 * S147 and D139: the `entrega` block of a case payload — a student's solution of a mission.
 *
 * Everything goes through the public `encodeCase` / `decodeCase`: a submission names the student,
 * travels only alongside the mission it solves, and a case without one is byte for byte the case of
 * before this block existed, so every link already shared keeps opening the same way.
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_CASE_AUTHOR,
  decodeCase,
  encodeCase,
  type CaseData,
  type CaseFailure,
  type CaseInput,
  type CaseMeta,
} from '../case';
import { INTERNET_ID, addDevice, connectCable, createLab, type Lab, type Result } from '../lab';
import type { Mission } from '../mission';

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
  if (result.ok) throw new Error('expected a failure: the case was accepted');
  return result.failure;
}

function toBase64Url(body: unknown): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(body))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function readPayload(text: string): Record<string, unknown> {
  const standard = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function fixture(): { lab: Lab; mission: Mission } {
  let lab = unwrap(addDevice(createLab(), 'router', { x: 560, y: 160 }));
  lab = unwrap(addDevice(lab, 'laptop', { x: 300, y: 480 }));
  const [routerId, laptopId] = lab.devices.slice(1).map((device) => device.id);
  lab = unwrap(
    connectCable(lab, { deviceId: routerId, portId: 'wan' }, { deviceId: INTERNET_ID, portId: 'wan' }),
  );
  const mission: Mission = {
    goals: [{ kind: 'online', deviceId: laptopId }],
    designGoals: [],
    lockedIds: [routerId],
  };
  return { lab, mission };
}

const meta: CaseMeta = { titulo: 'Red del aula', consigna: 'Conecta el portátil', autor: 'Profa. Ruiz' };

describe('the entrega block (S147, D139)', () => {
  it('travels after the mission and comes back as the submission of the case', () => {
    const { lab, mission } = fixture();
    const text = encode({ meta, lab, mission, submission: { student: 'Juan' } });

    const payload = readPayload(text);
    expect(Object.keys(payload)).toEqual(['v', 'caso', 'lab', 'mision', 'entrega']);
    expect(payload.entrega).toEqual({ alumno: 'Juan' });

    const data = decode(text);
    expect(data.submission).toEqual({ student: 'Juan' });
    expect(data.meta).toEqual(meta);
    expect(data.mission?.goals).toEqual(mission.goals);
  });

  it('leaves a case without a submission byte for byte as it was, and decodes it as null', () => {
    const { lab, mission } = fixture();
    const before = encode({ meta, lab, mission });
    const explicit = encode({ meta, lab, mission, submission: null });

    expect(explicit).toBe(before);
    expect(Object.keys(readPayload(before))).toEqual(['v', 'caso', 'lab', 'mision']);
    expect(decode(before).submission).toBeNull();
  });

  it('decodes a case with no mission and no submission with submission null', () => {
    const { lab } = fixture();
    expect(decode(encode({ meta, lab })).submission).toBeNull();
  });

  it('refuses a submission without a mission when encoding', () => {
    const { lab } = fixture();
    const result = encodeCase({ meta, lab, submission: { student: 'Juan' } });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure).toEqual({ code: 'esquema-invalido', params: { campo: 'entrega' } });
  });

  it('accepts a student name of exactly the author cap', () => {
    const { lab, mission } = fixture();
    const student = 'a'.repeat(MAX_CASE_AUTHOR);
    expect(decode(encode({ meta, lab, mission, submission: { student } })).submission).toEqual({ student });
  });

  const malformed: { name: string; entrega: unknown; campo: string }[] = [
    { name: 'not an object', entrega: 'Juan', campo: 'entrega' },
    { name: 'an array', entrega: ['Juan'], campo: 'entrega' },
    { name: 'no alumno', entrega: {}, campo: 'entrega.alumno' },
    { name: 'alumno not a string', entrega: { alumno: 7 }, campo: 'entrega.alumno' },
    { name: 'alumno blank', entrega: { alumno: '   ' }, campo: 'entrega.alumno' },
    {
      name: 'alumno over the cap',
      entrega: { alumno: 'a'.repeat(MAX_CASE_AUTHOR + 1) },
      campo: 'entrega.alumno',
    },
  ];

  for (const candidate of malformed) {
    it(`refuses an entrega that is ${candidate.name}: esquema-invalido at ${candidate.campo}`, () => {
      const { lab, mission } = fixture();
      const valid = readPayload(encode({ meta, lab, mission }));
      const failure = failureOf(toBase64Url({ ...valid, entrega: candidate.entrega }));

      expect(failure).toEqual({ code: 'esquema-invalido', params: { campo: candidate.campo } });
    });
  }

  it('refuses an entrega in a payload with no mision', () => {
    const { lab } = fixture();
    const valid = readPayload(encode({ meta, lab }));
    const failure = failureOf(toBase64Url({ ...valid, entrega: { alumno: 'Juan' } }));

    expect(failure).toEqual({ code: 'esquema-invalido', params: { campo: 'entrega' } });
  });

  it('reads a null entrega as no submission, like an absent one', () => {
    const { lab, mission } = fixture();
    const valid = readPayload(encode({ meta, lab, mission }));
    expect(decode(toBase64Url({ ...valid, entrega: null })).submission).toBeNull();
  });
});
