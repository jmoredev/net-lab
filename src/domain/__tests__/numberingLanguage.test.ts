/**
 * D44: the numbering of default names when a lab holds names of both languages. A number
 * another language already uses for the same kind is never reused, and otherwise the
 * numbering is the same as before D44: the lowest free number, so a deleted device's number
 * comes back and a hand-written name does not push the count.
 */
import { describe, expect, it } from 'vitest';
import { deviceNames } from '../../i18n';
import { addDevice, createLab, deleteDevice, renameDevice, type Lab } from '../lab';
import { DEFAULT_LABELS, type DeviceKind, type Result } from '../types';

const ESPANOL = deviceNames('es');
const INGLES = deviceNames('en');

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

const lastOf = (lab: Lab, kind: DeviceKind): string => {
  const devices = lab.devices.filter((device) => device.kind === kind);
  return devices[devices.length - 1].name;
};

describe('D44: the numbering never repeats across languages', () => {
  it('gives the next English laptop the number after the Spanish ones', () => {
    let lab = createLab();
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    const english = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, INGLES));
    expect(lastOf(english, 'laptop')).toBe('Laptop-3');
  });

  it('gives the next Spanish phone the number after the English one', () => {
    const lab = unwrap(addDevice(createLab(), 'phone', { x: 0, y: 0 }, INGLES));
    const spanish = unwrap(addDevice(lab, 'phone', { x: 0, y: 0 }, ESPANOL));
    expect(lastOf(spanish, 'phone')).toBe('Móvil-2');
  });

  it('gives the next Spanish repeater the number after the English one', () => {
    const lab = unwrap(addDevice(createLab(), 'repeater', { x: 0, y: 0 }, INGLES));
    expect(lastOf(lab, 'repeater')).toBe('Repeater-1');
    const spanish = unwrap(addDevice(lab, 'repeater', { x: 0, y: 0 }, ESPANOL));
    expect(lastOf(spanish, 'repeater')).toBe('Repetidor-2');
  });

  it('declares every default label the catalogue uses, for every kind and language', () => {
    for (const names of [ESPANOL, INGLES]) {
      // The kinds are the ones the domain declares; `DeviceNames` also carries the odd word a
      // project compounds a name with (`office`, D93), which is not a kind and has no label.
      for (const kind of Object.keys(DEFAULT_LABELS) as DeviceKind[]) {
        expect(DEFAULT_LABELS[kind]).toContain(names[kind]);
      }
    }
  });
});

describe('D44: the numbering inside one language is the one it always was', () => {
  it('reuses the number of a deleted laptop, as before', () => {
    let lab = createLab();
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    const first = lab.devices.find((device) => device.name === 'Portátil-1');
    if (first === undefined) throw new Error('expected the first laptop');
    lab = unwrap(deleteDevice(lab, first.id));
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    expect(lastOf(lab, 'laptop')).toBe('Portátil-1');
  });

  it('does not let a hand-written number push the count, as before', () => {
    let lab = unwrap(addDevice(createLab(), 'switch', { x: 0, y: 0 }, INGLES));
    lab = unwrap(renameDevice(lab, lab.devices[lab.devices.length - 1].id, 'Switch-8'));
    const next = unwrap(addDevice(lab, 'switch', { x: 0, y: 0 }, INGLES));
    expect(lastOf(next, 'switch')).toBe('Switch-1');
  });

  it('still skips a name a device already wears in other letter case', () => {
    let lab = unwrap(addDevice(createLab(), 'laptop', { x: 0, y: 0 }, INGLES));
    lab = unwrap(renameDevice(lab, lab.devices[lab.devices.length - 1].id, 'LAPTOP-1'));
    const next = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, INGLES));
    expect(lastOf(next, 'laptop')).toBe('Laptop-2');
  });
});
