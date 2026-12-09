/**
 * D83 and D84: the `category` of a level and the devices a project level fixes in place.
 *
 * The field is optional, so the seventeen challenges of this delivery declare nothing and keep
 * behaving exactly as they did. The lock is derived from the level — every device of its
 * `startLab`, the Internet node and the router included — and never stored in the lab, so
 * nothing of the save format and of the case payload changes.
 */
import { describe, expect, it } from 'vitest';
import { INTERNET_ID } from '../lab';
import { LEVEL_IDS, levelsIn, lockedDeviceIds, type Level } from '../levels';

const LEVELS = levelsIn();

function levelOf(id: string): Level {
  const found = LEVELS.find((level) => level.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

describe('the project category (D83)', () => {
  it('is absent from the seventeen levels of this delivery, which stay classic challenges', () => {
    for (const id of LEVEL_IDS) expect(levelOf(id).category).toBeUndefined();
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
