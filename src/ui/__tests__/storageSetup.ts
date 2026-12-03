import { WELCOME_STORAGE_KEY } from '../welcome';

/**
 * The state the suite starts from (D55). Every test but the ones of the welcome itself works
 * with the welcome already read: it is a modal dialog, and a test about the canvas, the panel
 * or the header describes the screen behind it. The tests of the welcome clear the storage
 * instead, which is what a real first visit looks like.
 *
 * One helper and not a literal per file: the key, and the fact that any value means «seen»,
 * live in `src/ui/welcome.ts`, so this seam cannot drift from the app.
 */
export function startWithWelcomeSeen(): void {
  window.localStorage.clear();
  window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
}
