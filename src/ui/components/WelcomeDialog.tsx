import { useEffect, useRef } from 'react';
import { levelsIn, type Level } from '../../domain/levels';
import { deviceNames } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import type { UiKey } from '../../i18n/types';
import { difficultyBadgeClass, difficultyTextKey, levelTextKey } from './LevelsDialog';

/** The three steps of the artboard, each with its title and the line under it (D55). */
const STEPS: [UiKey, UiKey][] = [
  ['welcome.step1', 'welcome.step1Text'],
  ['welcome.step2', 'welcome.step2Text'],
  ['welcome.step3', 'welcome.step3Text'],
];

export interface WelcomeDialogProps {
  open: boolean;
  /** The level the strip offers: the first one of the walk, by `order` (S67, D55). */
  firstLevel: Level;
  /** «Empezar el nivel 1»: the parent asks whatever has to be asked before replacing (S68). */
  onStartLevel: () => void;
  /** «Ver todos los desafíos»: the selector of S67. */
  onSeeLevels: () => void;
  /** «Prefiero montar mi red libremente» and Escape: the free editor, with nothing replaced. */
  onClose: () => void;
}

/**
 * The welcome of the first visit (S88, D55): what the app is for, the three steps of the
 * artboard 04, the first challenge with its difficulty and the way in, which carries the
 * focus. It is a native `<dialog>` like the other dialogs of the app: no library, no portal,
 * `showModal()` when the element has it and the `open` attribute when it does not (jsdom).
 *
 * The dialog never decides whether it should be on screen: the parent owns the stored flag
 * and the rule of the case link, so this component only draws and reports.
 */
export function WelcomeDialog({
  open,
  firstLevel,
  onStartLevel,
  onSeeLevels,
  onClose,
}: WelcomeDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    // The way in of the artboard carries the initial focus, so Enter starts the walk (D55).
    startRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--welcome"
      aria-labelledby="welcome-dialog-title"
      onCancel={(event) => {
        // Escape closes through the same door as the button, so the parent owns the state.
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="welcome-dialog-title">
        {t('welcome.title')}
      </h2>
      <p className="welcome__lead">{t('welcome.lead')}</p>

      <ol className="welcome__steps">
        {STEPS.map(([title, text]) => (
          <li key={title} className="welcome__step">
            <strong className="welcome__step-title">{t(title)}</strong>
            <p className="welcome__step-text">{t(text)}</p>
          </li>
        ))}
      </ol>

      {/* The strip of the artboard: the first challenge, with the difficulty it declares (S75). */}
      <p className="welcome__first">
        <span>{t('welcome.firstChallenge', { title: t(levelTextKey(firstLevel.id, 'title')) })}</span>
        <span className={difficultyBadgeClass(firstLevel.difficulty)}>
          {t(difficultyTextKey(firstLevel.difficulty))}
        </span>
      </p>

      <div className="dialog__actions">
        <button ref={startRef} type="button" className="button button--primary" onClick={onStartLevel}>
          {t('welcome.startLevel1')}
        </button>
        <button type="button" className="button" onClick={onSeeLevels}>
          {t('welcome.seeAllLevels')}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {t('welcome.freeLab')}
        </button>
      </div>

      <p className="welcome__note">{t('welcome.note')}</p>
    </dialog>
  );
}

/**
 * The first level of the walk, in the language on screen: the same list of S67 the selector
 * shows, ordered by `order`, of which the welcome offers the first one (D55).
 */
export function firstLevelIn(lang: 'es' | 'en'): Level {
  return [...levelsIn(deviceNames(lang))].sort((a, b) => a.order - b.order)[0];
}
