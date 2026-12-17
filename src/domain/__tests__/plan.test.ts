/**
 * D144: the plan travels with the lab. The five houses of «Proyectos» carry their own id in
 * `lab.plan`; a classic challenge carries no field at all; the shared validator keeps a known
 * house and drops anything else instead of rejecting the whole lab, because a stored lab must
 * keep opening with its walls, rooms and devices.
 */
import { describe, expect, it } from 'vitest';
import { evaluateGoals, levelsIn, type LevelId } from '../levels';
import { validateLab } from '../labSchema';
import { createLab, type Lab } from '../lab';

const LEVELS = levelsIn();

const HOUSES: readonly LevelId[] = [
  'el-piso-de-estudiantes',
  'la-casa-familiar',
  'la-casa-con-oficina',
  'la-casa-de-los-abuelos',
  'el-piso-compartido',
];

describe('the plan of the lab (D144)', () => {
  it('gives each house its own plan id and no classic challenge one', () => {
    for (const level of LEVELS) {
      if (HOUSES.includes(level.id)) {
        expect(level.startLab.plan, level.id).toBe(level.id);
      } else {
        expect('plan' in level.startLab, level.id).toBe(false);
      }
    }
  });

  it('keeps a known house plan through the shared validator', () => {
    for (const id of HOUSES) {
      const level = LEVELS.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`there is no level ${id}`);
      const result = validateLab(level.startLab);
      expect(result.ok, id).toBe(true);
      if (result.ok) expect(result.lab.plan, id).toBe(id);
    }
  });

  it('drops an unknown or non-house plan on read instead of rejecting the lab', () => {
    const base = createLab();
    const withUnknown = validateLab({ ...base, plan: 'no-existe' });
    expect(withUnknown.ok).toBe(true);
    if (withUnknown.ok) expect('plan' in withUnknown.lab).toBe(false);

    // A known id that is not a house is not a plan either.
    const withClassic = validateLab({ ...base, plan: 'enchufa-portatil' });
    expect(withClassic.ok).toBe(true);
    if (withClassic.ok) expect('plan' in withClassic.lab).toBe(false);

    const withNumber = validateLab({ ...base, plan: 7 });
    expect(withNumber.ok).toBe(true);
    if (withNumber.ok) expect('plan' in withNumber.lab).toBe(false);
  });

  it('keeps a lab without a plan byte for byte as it was written', () => {
    const lab: Lab = createLab();
    const written = JSON.stringify(lab);
    const result = validateLab(JSON.parse(written));
    expect(result.ok).toBe(true);
    if (result.ok) expect(JSON.stringify(result.lab)).toBe(written);
  });

  it('does not change how the houses evaluate their goals', () => {
    for (const id of HOUSES) {
      const level = LEVELS.find((candidate) => candidate.id === id);
      if (level === undefined) throw new Error(`there is no level ${id}`);
      const states = evaluateGoals(level.startLab, level.goals);
      expect(states.some((state) => state.met), id).toBe(false);
    }
  });
});
