/**
 * The fixtures of the mission tests of the student side (T2, D132): the lab of level 3 in Spanish —
 * a router on the Internet and a laptop that is not joined — its two device ids and the payload of
 * a case that carries a mission. One fixture and not a copy per file, so a test that reads the
 * sentence of a goal and a test that solves it cannot drift.
 */
import { encodeCase, type CaseMeta } from '../../domain/case';
import { levelsIn } from '../../domain/levels';
import type { Lab } from '../../domain/lab';
import type { Mission } from '../../domain/mission';
import { deviceNames } from '../../i18n';

export const MISSION_META: CaseMeta = {
  titulo: 'Red del aula 2.ºB',
  consigna: 'Conecta todos los equipos',
  autor: 'Profa. Ruiz',
};

/** The lab of level 3 in Spanish: `d1` is the router and `d2` the laptop. */
export function missionLab(): Lab {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'wifi-sin-enganchar');
  if (level === undefined) throw new Error('there is no level 3');
  return level.startLab;
}

/** The id of the device with that name, which is how every test names a device of the case. */
export function idOf(lab: Lab, name: string): string {
  const device = lab.devices.find((candidate) => candidate.name === name);
  if (device === undefined) throw new Error(`the lab has no device named ${name}`);
  return device.id;
}

/** The payload of a case, exactly as the export dialog of the app would write it (S43, D128). */
export function missionCase(
  mission: Mission | null,
  options: { lab?: Lab; meta?: CaseMeta | null } = {},
): string {
  const lab = options.lab ?? missionLab();
  const meta = options.meta === undefined ? MISSION_META : options.meta;
  const encoded = encodeCase({ meta, lab, mission });
  if (!encoded.ok) {
    throw new Error(
      `expected ok, got ${encoded.failure.code} at ${String(encoded.failure.params?.campo)}`,
    );
  }
  return encoded.payload;
}
