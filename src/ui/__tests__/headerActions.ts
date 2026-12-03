import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ES } from '../../i18n/es';

type User = ReturnType<typeof userEvent.setup>;

/**
 * The actions that left the top bar for the menu of D56 are reached the way a student reaches
 * them: open «Más opciones» first, then choose the option. One helper for the whole suite, so
 * a test that clicks a header action cannot keep assuming the old row of buttons.
 *
 * The labels travel as arguments because the menu is written in the language on screen (S38):
 * a test that reads English passes the English names.
 */
export async function openMoreOptions(
  user: User,
  triggerName: string = ES['header.moreOptions'],
): Promise<void> {
  await user.click(screen.getByRole('button', { name: triggerName }));
}

/** Opens the menu and chooses one of its six options, by the label on screen. */
export async function chooseMoreOption(
  user: User,
  itemName: string,
  triggerName: string = ES['header.moreOptions'],
): Promise<void> {
  await openMoreOptions(user, triggerName);
  await user.click(screen.getByRole('menuitem', { name: itemName }));
}
