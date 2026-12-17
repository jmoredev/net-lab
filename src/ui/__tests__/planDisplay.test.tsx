// @vitest-environment jsdom
/**
 * D144: the plan of the lab draws the floor plan and names the rooms when no level is active.
 * The active level still wins when it has a plan; a classic challenge without one draws nothing.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { levelsIn } from '../../domain/levels';
import { translate } from '../../i18n';
import { ES } from '../../i18n/es';
import { roomName } from '../roomNames';
import { saveLab } from '../storage';
import { startWithWelcomeSeen } from './storageSetup';

const tEs = (key: keyof typeof ES, params?: Record<string, string | number>): string =>
  translate('es', key, params);

function house(id: string) {
  const found = levelsIn().find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`there is no level ${id}`);
  return found;
}

beforeEach(() => {
  startWithWelcomeSeen();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('the floor plan of the lab (D144)', () => {
  it('draws the plan of the stored lab when no level is active', () => {
    saveLab(house('el-piso-de-estudiantes').startLab);
    const { container } = render(<App />);

    expect(container.querySelector('.floor-plan')).not.toBeNull();
    expect(screen.getByText(ES['room.cocina'])).not.toBeNull();
    expect(screen.getByText(ES['room.salon'])).not.toBeNull();
    expect(container.querySelectorAll('[data-furniture]').length).toBeGreaterThan(0);
  });

  it('names a room from the lab plan when no level is active, and from the active level first', () => {
    expect(roomName(tEs, null, 'kitchen', 'el-piso-de-estudiantes')).toBe(ES['room.cocina']);
    // The active level wins over the lab plan.
    expect(roomName(tEs, 'la-casa-familiar', 'study', 'el-piso-de-estudiantes')).toBe(
      ES['room.estudio'],
    );
    // No plan at all keeps the fallback word of D120.
    expect(roomName(tEs, null, 'kitchen', null)).toBe(ES['cables.unknownRoom']);
  });
});
