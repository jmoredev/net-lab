/**
 * S55 with D44: the example is recognised in whichever language it was built, so replacing
 * an untouched example never asks for confirmation, and a lab of the student still does.
 */
import { describe, expect, it } from 'vitest';
import { decodeCase, encodeCase } from '../../domain/case';
import { createExampleLab } from '../../domain/example';
import { deviceNames } from '../../i18n';
import type { Lang } from '../../i18n/types';
import { isExampleLab, needsReplaceConfirmation } from '../labComparison';

const LANGS: Lang[] = ['es', 'en'];

describe('the example is recognised in the language it was built in (S55, D44)', () => {
  for (const lang of LANGS) {
    it(`does not ask before replacing the ${lang} example`, () => {
      const example = createExampleLab(deviceNames(lang));
      expect(isExampleLab(example)).toBe(true);
      expect(needsReplaceConfirmation(example)).toBe(false);
    });
  }

  it('still recognises the Spanish example after the round trip through a payload', () => {
    const encoded = encodeCase({ meta: null, lab: createExampleLab(deviceNames('es')) });
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const decoded = decodeCase(encoded.payload);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(isExampleLab(decoded.data.lab)).toBe(true);
    expect(needsReplaceConfirmation(decoded.data.lab)).toBe(false);
  });

  it('still stops for a lab of the student that only looks like the example', () => {
    const example = createExampleLab(deviceNames('es'));
    const renamed = {
      ...example,
      devices: example.devices.map((device, index) =>
        index === 3 ? { ...device, name: 'Equipo de Ana' } : device,
      ),
    };
    expect(isExampleLab(renamed)).toBe(false);
    expect(needsReplaceConfirmation(renamed)).toBe(true);
  });
});
