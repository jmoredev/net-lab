import { useEffect, useState } from 'react';
import type { Lab } from '../domain/lab';
import {
  EMPTY_STORED_CASE,
  clearCase,
  loadCase,
  saveCase,
  type StoredCase,
} from './caseStorage';

/**
 * The case of the lab on screen, persisted under its own key (D32). It is deliberately not part
 * of `labReducer`: the lab is what the student edits, the case is what the teacher sent, and a
 * reload has to keep both.
 *
 * Since D130 the case carries its mission and the devices it handed over, and both are read
 * against the lab the app restored: the mission names its devices by id, and those ids are the
 * ones the stored lab keeps.
 */
export function useStoredCase(lab: Lab): [StoredCase, (next: StoredCase) => void] {
  const [stored, setStored] = useState<StoredCase>(() => loadCase(lab) ?? EMPTY_STORED_CASE);

  useEffect(() => {
    if (stored.meta === null && stored.mission === null) clearCase();
    else saveCase(stored);
  }, [stored]);

  return [stored, setStored];
}

export { EMPTY_STORED_CASE, type StoredCase };
