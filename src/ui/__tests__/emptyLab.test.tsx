// @vitest-environment jsdom
/**
 * D49 (S87, S88): an honest empty state.
 *
 * While the lab holds nothing but the Internet node the canvas no longer says the lab is empty.
 * It says what there is, what to do first, and it never names dragging as the only way.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { startWithWelcomeSeen } from './storageSetup';
import { ES } from '../../i18n/es';
import { EN } from '../../i18n/en';

type User = ReturnType<typeof userEvent.setup>;

function renderApp(): User {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

/** The two lines of the empty state, as the canvas draws them (S27). */
function emptyLines(): string[] {
  return Array.from(document.querySelectorAll('.canvas__empty text')).map(
    (node) => node.textContent ?? '',
  );
}

beforeEach(() => {
  startWithWelcomeSeen();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the empty state of the canvas (D49)', () => {
  it('says only the Internet node is there, and what to do first', () => {
    renderApp();

    expect(screen.getByText('Solo está Internet: monta tu red.')).not.toBeNull();
    expect(
      screen.getByText(
        'Pulsa «Router» en «Añadir» para empezar; después añade un portátil y conéctalo.',
      ),
    ).not.toBeNull();
    // The old line, which was not true, is gone (S87).
    expect(screen.queryByText('El laboratorio está vacío.')).toBeNull();
  });

  it('never names dragging as the only way to start', () => {
    renderApp();

    const text = emptyLines().join(' ');
    expect(text).not.toContain('Arrastra');
    expect(text).toContain('«Router»');
    expect(text).toContain('«Añadir»');
  });

  it('says the same in English (D49)', async () => {
    const user = renderApp();
    await user.click(screen.getByRole('button', { name: ES['lang.en'] }));

    expect(screen.getByText(EN['canvas.emptyTitle'])).not.toBeNull();
    expect(screen.getByText(EN['canvas.emptyHint'])).not.toBeNull();
    expect(screen.queryByText('El laboratorio está vacío.')).toBeNull();
  });

  it('disappears as soon as a device lands on the canvas', async () => {
    const user = renderApp();
    await user.click(screen.getByRole('button', { name: 'Portátil' }));

    expect(emptyLines()).toHaveLength(0);
  });
});
