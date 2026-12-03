import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/LanguageProvider';
import { ANALOGIES, ANALOGY_KEYS, type AnalogyKey } from '../analogies';

export interface DictionaryDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * The dictionary of S86/S88 and D57: every analogy of `src/ui/analogies.ts` — the same table
 * the «?» of the panel and «Todos los conceptos» read — one folded `<details>` per concept and
 * in the language on screen.
 *
 * The native toggle is prevented and replayed in React, exactly like the disclosures of the
 * panel: what is folded is really out of the document, so a closed entry is neither announced
 * nor found by a search of the page. One entry is open at a time, as in the glossary of D46.
 */
export function DictionaryDialog({ open, onClose }: DictionaryDialogProps) {
  const { t, lang } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstTermRef = useRef<HTMLElement>(null);
  /** The concept the student opened; `null` when every entry is folded. */
  const [openTerm, setOpenTerm] = useState<AnalogyKey | null>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    firstTermRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--dictionary"
      aria-labelledby="dictionary-dialog-title"
      onCancel={(event) => {
        // Escape closes through the same door as the button, so the parent owns the state.
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="dictionary-dialog-title">
        {t('dictionary.title')}
      </h2>

      <ul className="dictionary">
        {ANALOGY_KEYS.map((key, index) => {
          const entry = ANALOGIES[lang][key];
          const expanded = openTerm === key;
          return (
            <li key={key} className="dictionary__item">
              <details className="dictionary__entry" open={expanded}>
                <summary
                  className="dictionary__term"
                  ref={index === 0 ? firstTermRef : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    setOpenTerm(expanded ? null : key);
                  }}
                >
                  {entry.term}
                </summary>
                {expanded ? (
                  <div className="dictionary__body">
                    <p className="dictionary__explanation">{entry.explanation}</p>
                    <p className="dictionary__analogy">{entry.analogy}</p>
                  </div>
                ) : null}
              </details>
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
