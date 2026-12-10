/**
 * D83 and D84: the `category` of a level and the devices a project level fixes in place.
 *
 * The field is optional, so the seventeen classic challenges declare nothing and keep behaving
 * exactly as they did, while the five houses of «Proyectos» (S109, D109) declare it and take the
 * lock from it. The lock is derived from the level — every device of its `startLab`, the Internet
 * node and the router included — and never stored in the lab, so nothing of the save format and of
 * the case payload changes.
 */
import { describe, expect, it } from 'vitest';
import { INTERNET_ID } from '../lab';
import { LEVEL_IDS, isProjectLevel, isProjectLevelId, levelsIn, lockedDeviceIds, type Level } from '../levels';

const LEVELS = levelsIn();

function levelOf(id: string): Level {
  const found = LEVELS.find((level) => level.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

describe('the project category (D83)', () => {
  it('is declared by the five houses and by no classic challenge', () => {
    const projects = LEVELS.filter((level) => level.category === 'project').map((level) => level.id);
    expect(projects).toEqual([
      'el-piso-de-estudiantes',
      'la-casa-familiar',
      'la-casa-con-oficina',
      'la-casa-de-los-abuelos',
      'el-piso-compartido',
    ]);
    // The seventeen challenges before the houses keep behaving exactly as they did (D83, D87).
    for (const level of LEVELS.filter((level) => level.category !== 'project')) {
      expect(level.category, level.id).toBeUndefined();
      expect(level.order, level.id).toBeLessThanOrEqual(17);
    }
    for (const level of LEVELS.filter((level) => level.category === 'project')) {
      expect(level.order, level.id).toBeGreaterThanOrEqual(18);
    }
    // They are the last five ids of the union, appended after the seventeen of the walk (D109).
    expect(LEVEL_IDS.slice(-5)).toEqual(projects);
  });

  it('tells a project from a classic challenge in one shared place (D89, R3-003)', () => {
    // The panel asks about a `Level`; the saved progress and the card ask about an id. Both doors
    // answer from the same definition, so the two can never disagree about what a project is.
    const projects = LEVELS.filter((level) => isProjectLevel(level)).map((level) => level.id);
    expect(projects).toEqual(LEVELS.filter((level) => level.category === 'project').map((each) => each.id));
    for (const level of LEVELS) {
      expect(isProjectLevelId(level.id), level.id).toBe(isProjectLevel(level));
    }
  });

  it('does not replace the difficulty: a project declares one too', () => {
    const project: Level = { ...levelOf('la-casa-con-tres-averias'), category: 'project' };

    expect(project.category).toBe('project');
    expect(project.difficulty).toBe('hard');
  });
});

describe('the fixed devices of a level (D84)', () => {
  it('fixes every device of the start lab of a project, the Internet node and the router included', () => {
    const classic = levelOf('el-repetidor-mal-puesto');
    const project: Level = { ...classic, category: 'project' };

    const locked = lockedDeviceIds(project);

    expect(locked).toEqual(classic.startLab.devices.map((device) => device.id));
    // D84 names both: the node of the Internet and the router are fixed too.
    expect(locked).toContain(INTERNET_ID);
    expect(locked).toContain(
      classic.startLab.devices.find((device) => device.kind === 'router')?.id,
    );
  });

  it('fixes nothing in a classic challenge, and nothing when there is no level at all', () => {
    expect(lockedDeviceIds(levelOf('monta-el-aula'))).toEqual([]);
    expect(lockedDeviceIds(null)).toEqual([]);
  });
});
