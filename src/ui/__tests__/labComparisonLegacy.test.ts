/**
 * S55 with S98 and review R3-001: lowering the WiFi radii moved three clients of the example, and a
 * browser that stored the example of an earlier version keeps exactly that lab, with two clients
 * outside the new circles. `loadLab` opens it as the current example; a lab the student edited is
 * left alone. This file pins both.
 *
 * The old example is written here by hand, position by position, because `createExampleLab` only
 * builds the current one: a test that asked the domain for it would move with the code and would
 * prove nothing.
 */
import { describe, expect, it } from 'vitest';
import { computeStatus } from '../../domain/diagnostics';
import { createExampleLab } from '../../domain/example';
import { deviceNames } from '../../i18n';
import type { Lang } from '../../i18n/types';
import type { Lab } from '../../domain/lab';
import { isExampleLab, needsReplaceConfirmation, upgradeLegacyExample } from '../labComparison';
import { STORAGE_KEY, loadLab, serialize } from '../storage';

/**
 * The positions of the three moved clients before L9 (S98, D63), in the order the example builds
 * them: the cabled laptop, the wireless laptop and the phone.
 */
const BEFORE_L9: { kind: 'laptop' | 'phone'; associated: boolean; position: { x: number; y: number } }[] = [
  { kind: 'laptop', associated: false, position: { x: 200, y: 600 } },
  { kind: 'laptop', associated: true, position: { x: 820, y: 560 } },
  { kind: 'phone', associated: true, position: { x: 980, y: 680 } },
];

/** The current example with its three moved clients back at the positions it had before L9. */
function exampleBeforeL9(lang: Lang = 'es'): Lab {
  const example = createExampleLab(deviceNames(lang));
  const positions = new Map<string, { x: number; y: number }>();
  for (const entry of BEFORE_L9) {
    const device = example.devices.find(
      (candidate) =>
        candidate.kind === entry.kind &&
        candidate.wifiAssociated === entry.associated &&
        !positions.has(candidate.id),
    );
    if (device === undefined) throw new Error(`the example has no ${entry.kind}`);
    positions.set(device.id, entry.position);
  }

  return {
    ...example,
    devices: example.devices.map((device) => {
      const position = positions.get(device.id);
      return position === undefined ? device : { ...device, position: { ...position } };
    }),
  };
}

/** A storage that holds one stored lab, read through the public `loadLab`. */
function storageWith(lab: Lab): Storage {
  const raw = serialize(lab);
  return { getItem: (key: string) => (key === STORAGE_KEY ? raw : null) } as unknown as Storage;
}

describe('the example of an earlier version opens as the current one (S55, S98, R3-001)', () => {
  it('upgrades the stored old example to the current example, in both languages', () => {
    const langs: Lang[] = ['es', 'en'];
    for (const lang of langs) {
      const legacy = exampleBeforeL9(lang);
      expect(legacy.devices.find((device) => device.kind === 'phone')?.position, lang).toEqual({ x: 980, y: 680 });

      const loaded = loadLab(storageWith(legacy));

      expect(loaded, lang).toEqual(createExampleLab(deviceNames(lang)));
      expect(isExampleLab(loaded as Lab), lang).toBe(true);
      expect(needsReplaceConfirmation(loaded as Lab), lang).toBe(false);
    }
  });

  it('opens it with every client of the example online, inside the new circles', () => {
    const loaded = loadLab(storageWith(exampleBeforeL9())) as Lab;
    const statuses = computeStatus(loaded);
    const clients = loaded.devices.filter((device) => device.kind === 'laptop' || device.kind === 'phone');

    expect(clients.length).toBe(3);
    for (const device of clients) {
      expect(statuses[device.id]?.hasInternet, device.name).toBe(true);
    }
  });

  it('no longer counts the old layout as the example on its own', () => {
    const legacy = exampleBeforeL9();
    expect(isExampleLab(legacy)).toBe(false);
    expect(upgradeLegacyExample(legacy)).toEqual(createExampleLab(deviceNames('es')));
  });

  it('leaves a lab the student edited exactly as it was stored', () => {
    const legacy = exampleBeforeL9();
    const renamed: Lab = {
      ...legacy,
      devices: legacy.devices.map((device, index) => (index === 3 ? { ...device, name: 'Equipo de Ana' } : device)),
    };

    expect(loadLab(storageWith(renamed))).toEqual(renamed);
  });

  it('still asks for a lab of the student that only looks like the old example', () => {
    const legacy = exampleBeforeL9();
    const renamed: Lab = {
      ...legacy,
      devices: legacy.devices.map((device, index) =>
        index === 3 ? { ...device, name: 'Equipo de Ana' } : device,
      ),
    };

    expect(isExampleLab(renamed)).toBe(false);
    expect(needsReplaceConfirmation(renamed)).toBe(true);
  });

  it('does not accept a mixture of the old and the new positions', () => {
    const current = createExampleLab();
    const moved: Lab = {
      ...current,
      devices: current.devices.map((device) =>
        device.kind === 'phone' ? { ...device, position: { x: 980, y: 680 } } : device,
      ),
    };

    expect(isExampleLab(moved)).toBe(false);
    expect(needsReplaceConfirmation(moved)).toBe(true);
  });
});
