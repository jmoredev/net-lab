import { useEffect, useRef } from 'react';
import type { Lab } from '../../domain/lab';
import { levelsIn, type Level, type LevelDifficulty, type LevelId } from '../../domain/levels';
import { deviceNames } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import type { UiKey } from '../../i18n/types';
import { needsReplaceConfirmation } from '../labComparison';
import type { LevelProgress } from '../levelProgress';

export interface LevelsDialogProps {
  open: boolean;
  /** The lab on screen: only used to decide whether entering has to ask first (S68). */
  lab: Lab;
  /** `superados` and `ultimo`, the two marks a card carries (S66). */
  progress: LevelProgress;
  onClose: () => void;
  /** Called with the level the student chose: the parent loads it and remembers it (S68). */
  onEnter: (level: Level) => void;
}

/**
 * The catalogue keys of the title, the brief and the line of what is practised in every level
 * (S71, D58). Typed as a `Record` over
 * `LevelId`, so a level whose id is in the union without an entry here fails to compile, and
 * every value has to be an existing `UiKey`: the catalogue guarantee is the compiler's again,
 * instead of a cast over an arbitrary string (R2-004).
 */
const LEVEL_TEXT_KEYS: Record<LevelId, { title: UiKey; brief: UiKey; learn: UiKey }> = {
  'enchufa-portatil': {
    title: 'levels.enchufa-portatil.title',
    brief: 'levels.enchufa-portatil.brief',
    learn: 'levels.enchufa-portatil.learn',
  },
  'falta-cable-internet': {
    title: 'levels.falta-cable-internet.title',
    brief: 'levels.falta-cable-internet.brief',
    learn: 'levels.falta-cable-internet.learn',
  },
  'wifi-sin-enganchar': {
    title: 'levels.wifi-sin-enganchar.title',
    brief: 'levels.wifi-sin-enganchar.brief',
    learn: 'levels.wifi-sin-enganchar.learn',
  },
  'switch-del-aula': {
    title: 'levels.switch-del-aula.title',
    brief: 'levels.switch-del-aula.brief',
    learn: 'levels.switch-del-aula.learn',
  },
  'ip-puesta-a-mano': {
    title: 'levels.ip-puesta-a-mano.title',
    brief: 'levels.ip-puesta-a-mano.brief',
    learn: 'levels.ip-puesta-a-mano.learn',
  },
  'lio-de-cables': {
    title: 'levels.lio-de-cables.title',
    brief: 'levels.lio-de-cables.brief',
    learn: 'levels.lio-de-cables.learn',
  },
  'monta-el-aula': {
    title: 'levels.monta-el-aula.title',
    brief: 'levels.monta-el-aula.brief',
    learn: 'levels.monta-el-aula.learn',
  },
  'reparto-de-direcciones': {
    title: 'levels.reparto-de-direcciones.title',
    brief: 'levels.reparto-de-direcciones.brief',
    learn: 'levels.reparto-de-direcciones.learn',
  },
  'la-red-del-otro-aula': {
    title: 'levels.la-red-del-otro-aula.title',
    brief: 'levels.la-red-del-otro-aula.brief',
    learn: 'levels.la-red-del-otro-aula.learn',
  },
  'el-aula-rotulada': {
    title: 'levels.el-aula-rotulada.title',
    brief: 'levels.el-aula-rotulada.brief',
    learn: 'levels.el-aula-rotulada.learn',
  },
  'el-movil-del-fondo': {
    title: 'levels.el-movil-del-fondo.title',
    brief: 'levels.el-movil-del-fondo.brief',
    learn: 'levels.el-movil-del-fondo.learn',
  },
  'la-wifi-apagada': {
    title: 'levels.la-wifi-apagada.title',
    brief: 'levels.la-wifi-apagada.brief',
    learn: 'levels.la-wifi-apagada.learn',
  },
  'mas-rapido-en-5ghz': {
    title: 'levels.mas-rapido-en-5ghz.title',
    brief: 'levels.mas-rapido-en-5ghz.brief',
    learn: 'levels.mas-rapido-en-5ghz.learn',
  },
  'dos-con-la-misma-ip': {
    title: 'levels.dos-con-la-misma-ip.title',
    brief: 'levels.dos-con-la-misma-ip.brief',
    learn: 'levels.dos-con-la-misma-ip.learn',
  },
  'el-repetidor-mal-puesto': {
    title: 'levels.el-repetidor-mal-puesto.title',
    brief: 'levels.el-repetidor-mal-puesto.brief',
    learn: 'levels.el-repetidor-mal-puesto.learn',
  },
  'se-acabaron-las-direcciones': {
    title: 'levels.se-acabaron-las-direcciones.title',
    brief: 'levels.se-acabaron-las-direcciones.brief',
    learn: 'levels.se-acabaron-las-direcciones.learn',
  },
  'la-casa-con-tres-averias': {
    title: 'levels.la-casa-con-tres-averias.title',
    brief: 'levels.la-casa-con-tres-averias.brief',
    learn: 'levels.la-casa-con-tres-averias.learn',
  },
};

/**
 * The catalogue key of a level's title or brief (S71), read from the typed table above. This is
 * the single seam between `LEVELS` and the dictionaries, and both catalogues carry all seventeen
 * ids.
 */
export function levelTextKey(id: LevelId, part: 'title' | 'brief' | 'learn'): UiKey {
  return LEVEL_TEXT_KEYS[id][part];
}

/**
 * The catalogue word of a declared difficulty (S75). The badge always writes it: the colour
 * is reinforcement for the eye, never the only channel, so a screen reader gets the tier too.
 */
export function difficultyTextKey(difficulty: LevelDifficulty): UiKey {
  switch (difficulty) {
    case 'easy':
      return 'levels.difficultyEasy';
    case 'medium':
      return 'levels.difficultyMedium';
    case 'hard':
      return 'levels.difficultyHard';
  }
}

/**
 * The classes of the difficulty badge: one shared block for the selector and the panel, and
 * one modifier per tier that only changes the colour. Both consumers render the same badge,
 * so the word, the shape and the three colours cannot drift apart between them.
 */
export function difficultyBadgeClass(difficulty: LevelDifficulty): string {
  return `difficulty-badge difficulty-badge--${difficulty}`;
}

/**
 * The level selector (S67, S68): the seventeen levels of S72, S74, D71 and D75 as a grid ordered
 * by `order`, with the difficulty each level declares (S75), the completed badge and the «seguir
 * por aquí» mark of the stored progress, and no lock of any kind — the order is a suggestion,
 * never a requirement.
 *
 * Built on the native `<dialog>` exactly like `ImportDialog` and `ExportDialog`: `showModal()`
 * when the element has it and the `open` attribute as the fallback for a DOM that does not
 * implement it (jsdom). Escape closes through the same door as the button, so the parent owns
 * every state change.
 *
 * Entering a level replaces the lab on screen, so the rule of S55 applies unchanged: with
 * work of the student's own to lose, the dialog asks first and a decline keeps the selector
 * open with nothing loaded (S68).
 */
export function LevelsDialog({ open, lab, progress, onClose, onEnter }: LevelsDialogProps) {
  const { t, lang } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstCardRef = useRef<HTMLButtonElement>(null);

  // The modal itself: `showModal()` when the element has it, the attribute when it does not.
  // The component renders nothing while closed, so nothing of it is ever on screen.
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    firstCardRef.current?.focus();
  }, [open]);

  if (!open) return null;

  // `order` is a visual suggestion (S67), so it decides the grid and nothing else. The data
  // is copied before sorting, and it is the set of the language on screen: entering a level
  // loads the lab of that language, with its names (D44).
  const levels = [...levelsIn(deviceNames(lang))].sort((a, b) => a.order - b.order);

  /** Enters a level, asking first when that would throw away work of the student's own (S68). */
  function enter(level: Level): void {
    if (needsReplaceConfirmation(lab) && !window.confirm(t('import.confirmReplace'))) return;
    onEnter(level);
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--levels"
      aria-labelledby="levels-dialog-title"
      onCancel={(event) => {
        // Escape closes through the same door as the button, so the parent owns the state.
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="levels-dialog-title">
        {t('levels.selectorTitle')}
      </h2>
      <p className="dialog__hint">{t('levels.selectorHint')}</p>

      <ul className="levels">
        {levels.map((level, index) => {
          const completed = progress.superados.includes(level.id);
          // The last level opened, wherever it is in the suggested order (S66).
          const resume = progress.ultimo === level.id;
          return (
            <li key={level.id} className="levels__item">
              <button
                type="button"
                className="level-card"
                ref={index === 0 ? firstCardRef : undefined}
                onClick={() => enter(level)}
              >
                <span className="level-card__order">{level.order}</span>
                <span className="level-card__title">{t(levelTextKey(level.id, 'title'))}</span>
                {/* D58: what this level practises, in the card that offers it. */}
                <span className="level-card__learn">
                  {t('levels.learnLine', { text: t(levelTextKey(level.id, 'learn')) })}
                </span>
                <span className={difficultyBadgeClass(level.difficulty)}>
                  {t(difficultyTextKey(level.difficulty))}
                </span>
                {completed ? (
                  <span className="level-card__badge">{t('levels.completedBadge')}</span>
                ) : null}
                {resume ? <span className="level-card__resume">{t('levels.resume')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="dialog__actions">
        <button type="button" className="button" onClick={onClose}>
          {t('dialog.close')}
        </button>
      </div>
    </dialog>
  );
}
