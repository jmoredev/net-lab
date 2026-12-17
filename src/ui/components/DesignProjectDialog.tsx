import { useEffect, useRef } from 'react';
import { levelsIn, type Level } from '../../domain/levels';
import { deviceNames } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import type { Lab } from '../../domain/lab';
import { needsReplaceConfirmation } from '../labComparison';
import { levelTextKey } from './LevelsDialog';

/**
 * D143: the dialog behind «Diseñar proyecto». It lists the five houses of «Proyectos» and reports
 * the one chosen; the parent loads it. Choosing one asks the same question as «Cargar ejemplo»
 * when the lab on screen has work of the student's own, and a decline keeps the dialog open.
 */
export interface DesignProjectDialogProps {
  open: boolean;
  /** The lab on screen: only used to decide whether choosing has to ask first (D143). */
  lab: Lab;
  onClose: () => void;
  onDesign: (level: Level) => void;
}

export function DesignProjectDialog({ open, lab, onClose, onDesign }: DesignProjectDialogProps) {
  const { t, lang } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    firstRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const houses = levelsIn(deviceNames(lang))
    .filter((level) => level.category === 'project')
    .sort((a, b) => a.order - b.order);

  function design(level: Level): void {
    if (needsReplaceConfirmation(lab) && !window.confirm(t('confirm.loadExample'))) return;
    onDesign(level);
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--levels"
      aria-labelledby="design-project-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="design-project-title">
        {t('project.dialogTitle')}
      </h2>
      <p className="dialog__hint">{t('project.dialogHint')}</p>

      <ul className="levels">
        {houses.map((level, index) => (
          <li key={level.id} className="levels__item">
            <button
              type="button"
              className="level-card"
              ref={index === 0 ? firstRef : undefined}
              onClick={() => design(level)}
            >
              <span className="level-card__order">{level.order}</span>
              <span className="level-card__title">{t(levelTextKey(level.id, 'title'))}</span>
              <span className="level-card__learn">
                {t('levels.learnLine', { text: t(levelTextKey(level.id, 'learn')) })}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="dialog__actions">
        <button type="button" className="button" onClick={onClose}>
          {t('dialog.close')}
        </button>
      </div>
    </dialog>
  );
}
