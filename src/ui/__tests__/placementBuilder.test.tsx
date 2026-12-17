// @vitest-environment jsdom
/**
 * D145: dedup of placement goals by device kind, room and via, and the list of a builder that
 * already carries one — the builder UI to add them is T3, but the types and the list stay sound.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelsIn } from '../../domain/levels';
import type { MissionGoal } from '../../domain/mission';
import { deviceNames } from '../../i18n';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import { ES } from '../../i18n/es';
import { MissionBuilder, sameMissionGoal } from '../components/MissionBuilder';

function houseLab() {
  const level = levelsIn(deviceNames('es')).find((candidate) => candidate.id === 'el-piso-de-estudiantes');
  if (level === undefined) throw new Error('there is no house 18');
  return level.startLab;
}

const goal = (over: Partial<Extract<MissionGoal, { kind: 'placed' }>> = {}): MissionGoal => ({
  kind: 'placed',
  deviceKind: 'laptop',
  roomId: 'living',
  via: 'online',
  count: 1,
  ...over,
});

afterEach(cleanup);

describe('the identity of a placement goal (D145)', () => {
  it('deduplicates by device kind, room and via, whatever the count', () => {
    expect(sameMissionGoal(goal({ count: 1 }), goal({ count: 2 }))).toBe(true);
    expect(sameMissionGoal(goal(), goal({ deviceKind: 'phone' }))).toBe(false);
    expect(sameMissionGoal(goal(), goal({ roomId: 'kitchen' }))).toBe(false);
    expect(sameMissionGoal(goal(), goal({ via: 'wifi' }))).toBe(false);
    expect(sameMissionGoal(goal(), { kind: 'online', deviceId: 'd1' })).toBe(false);
  });
});

describe('a placement goal already in the list (D145)', () => {
  it('reads its sentence and its warning and can be removed', async () => {
    const user = userEvent.setup();
    const lab = houseLab();
    const onChange = vi.fn();
    const built: MissionGoal = {
      kind: 'placed',
      deviceKind: 'laptop',
      roomId: 'bedroom-front',
      via: 'wired',
      count: 1,
    };
    const routerId = lab.router?.deviceId ?? '';

    render(
      <LanguageProvider>
        <MissionBuilder
          title={ES['mission.goalsTitle']}
          hint={ES['mission.goalsHint']}
          goals={[built]}
          max={12}
          lab={lab}
          lockedIds={[routerId]}
          levelId={null}
          onChange={onChange}
        />
      </LanguageProvider>,
    );

    const sentence = 'Un portátil en el dormitorio conectado por cable';
    expect(screen.getByText(sentence)).not.toBeNull();
    expect(
      screen.getByText(`No se puede cumplir: ${ES['room.dormitorio']} no tiene toma de pared.`),
    ).not.toBeNull();

    await user.click(screen.getByRole('button', { name: `${ES['mission.remove']} — ${sentence}` }));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

describe('a placement goal whose kind cannot use its condition (R3-001)', () => {
  it('reports it impossible with its own message', () => {
    const lab = houseLab();
    const built: MissionGoal = {
      kind: 'placed',
      deviceKind: 'desktop',
      roomId: 'living',
      via: 'wifi',
      count: 1,
    };
    render(
      <LanguageProvider>
        <MissionBuilder
          title={ES['mission.goalsTitle']}
          hint={ES['mission.goalsHint']}
          goals={[built]}
          max={12}
          lab={lab}
          lockedIds={[]}
          levelId={null}
          onChange={vi.fn()}
        />
      </LanguageProvider>,
    );
    expect(
      screen.getByText('No se puede cumplir: ese tipo de equipo no admite esa condición.'),
    ).not.toBeNull();
  });
});
