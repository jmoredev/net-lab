/**
 * S55 with S98: lowering the WiFi radii moved three clients of the example, and a browser that
 * stored the example of an earlier version keeps exactly that lab. It is still the example — the
 * student edited nothing — so an import must not ask before replacing it, and the recognition of
 * the old layout is what this file pins.
 *
 * The old example is written here by hand, position by position, because `createExampleLab` only
 * builds the current one: a test that asked the domain for it would move with the code and would
 * prove nothing.
 */
import { describe, expect, it } from 'vitest';
import { decodeCase, encodeCase } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { deviceNames } from '../../i18n';
import type { Lang } from '../../i18n/types';
import type { Lab } from '../../domain/lab';
import { isExampleLab, needsReplaceConfirmation } from '../labComparison';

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

describe('the example of an earlier version is still the example (S55, S98)', () => {
  it('recognises the example with the old positions of the three moved clients', () => {
    const legacy = exampleBeforeL9();
    const at = (kind: string) => legacy.devices.find((device) => device.kind === kind && device.kind !== 'router');

    expect(at('phone')?.position).toEqual({ x: 980, y: 680 });
    expect(at('laptop')?.position).toEqual({ x: 200, y: 600 });
    expect(isExampleLab(legacy)).toBe(true);
    expect(needsReplaceConfirmation(legacy)).toBe(false);
  });

  it('keeps recognising it after the round trip through a payload', () => {
    const encoded = encodeCase({ meta: null, lab: exampleBeforeL9() });
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const decoded = decodeCase(encoded.payload);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(isExampleLab(decoded.data.lab)).toBe(true);
    expect(needsReplaceConfirmation(decoded.data.lab)).toBe(false);
  });

  it('recognises the old example in English too, where the names are the same', () => {
    const langs: Lang[] = ['es', 'en'];
    for (const lang of langs) {
      expect(isExampleLab(exampleBeforeL9(lang)), lang).toBe(true);
    }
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
