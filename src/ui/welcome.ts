import { readCaseFromHash } from './startup';

/**
 * The welcome of S88/D55, under its own key: it is a fact about this browser (the student has
 * already read the three steps), not part of the lab and not part of the language. Emptying
 * the lab or switching language leaves it alone, exactly like the level progress (S66).
 */
export const WELCOME_STORAGE_KEY = 'net-lab:bienvenida:v1';

/** Any stored value means «already seen». A browser that refuses to read counts as unseen. */
export function welcomeSeen(storage?: Storage): boolean {
  const target = resolveStorage(storage);
  if (target === null) return false;
  try {
    return target.getItem(WELCOME_STORAGE_KEY) !== null;
  } catch {
    // A browser with storage disabled shows the welcome, because it cannot remember it (D55).
    return false;
  }
}

/** Remembers the welcome. Losing the write only costs a second visit, so it never throws. */
export function markWelcomeSeen(storage?: Storage): void {
  const target = resolveStorage(storage);
  if (target === null) return;
  try {
    target.setItem(WELCOME_STORAGE_KEY, '1');
  } catch {
    // Same as above: a broken storage must never break the app.
  }
}

/**
 * Whether this start shows the welcome (D55): only the first visit, and never when the app is
 * opened from a case link — the student came for that case, not for the tour (S58).
 *
 * `hash` is the URL fragment as it was at mount, before the case effect clears it: `.split`
 * happens nowhere else, so the rule of S58 and this one read the same marker.
 */
export function shouldShowWelcome(hash: string, storage?: Storage): boolean {
  return readCaseFromHash(hash) === null && !welcomeSeen(storage);
}

function resolveStorage(storage: Storage | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
