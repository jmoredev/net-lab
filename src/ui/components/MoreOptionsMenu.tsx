import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n/LanguageProvider';
import type { UiKey } from '../../i18n/types';

export interface MoreOptionsMenuProps {
  /** A packet is in flight: the actions that change the lab are offered but off (S23). */
  busy: boolean;
  onDictionary: () => void;
  onHowItWorks: () => void;
  onLoadExample: () => void;
  /** D143: opens the dialog that lists the five houses for a free project. */
  onDesignProject: () => void;
  onClearLab: () => void;
  onImportCase: () => void;
  onShareCase: () => void;
  /**
   * D141: set when the case on screen is a received mission. The share option then reads
   * «Entregar solución» and this seventh option, «Editar como misión nueva», follows it.
   */
  onEditAsMission?: () => void;
  /**
   * D148 and D149: prints the statement sheet of the level or case on screen. It is offered
   * even in the free lab, but disabled when there is no level and no case with a title or a
   * mission to print.
   */
  onPrintSheet: () => void;
  printSheetDisabled?: boolean;
}

/** One option of the menu: the catalogue key of its label, its action and whether it is off. */
interface Option {
  key: UiKey;
  run: () => void;
  disabled?: boolean;
}

/**
 * The rest of the top bar (S88, D56): a button with `aria-haspopup="menu"` that opens the six
 * options of the spec. Enter or Space open it, the arrow keys walk the options, Escape closes
 * it and gives the focus back to the button, and a click outside closes it too.
 *
 * The actions and their confirmations did not change when they moved here: each option is the
 * same callback the bar used to call, so the dialogs and the questions of S24, S50 and S55 keep
 * their behaviour.
 */
export function MoreOptionsMenu({
  busy,
  onDictionary,
  onHowItWorks,
  onLoadExample,
  onDesignProject,
  onClearLab,
  onImportCase,
  onShareCase,
  onEditAsMission,
  onPrintSheet,
  printSheetDisabled = false,
}: MoreOptionsMenuProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonId = useId();
  const menuId = useId();

  // A menu closes when the student clicks anywhere outside it (D56): nothing stays open
  // covering the canvas while the pointer is already working somewhere else.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node) === true) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // The first option carries the focus as soon as the menu opens, so it is usable with the
  // keyboard alone. The effect runs after the menu is in the document.
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
  }, [open]);

  /** The options on screen that can take the focus, in the order of D56 (off ones are skipped). */
  function items(): HTMLButtonElement[] {
    return Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
  }

  /** Closes the menu and puts the focus back where it was opened from (D56). */
  function close(): void {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function choose(run: () => void): void {
    setOpen(false);
    run();
    // The focus returns to the button even when the action opens a dialog: the dialog then
    // moves it to its own first control, so nothing is left pointing at a removed menu item.
    buttonRef.current?.focus();
  }

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    const list = items();
    if (list.length === 0) return;
    const current = list.indexOf(document.activeElement as HTMLButtonElement);

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        list[(current + 1) % list.length]?.focus();
        return;
      case 'ArrowUp':
        event.preventDefault();
        list[(current <= 0 ? list.length : current) - 1]?.focus();
        return;
      case 'Home':
        event.preventDefault();
        list[0]?.focus();
        return;
      case 'End':
        event.preventDefault();
        list[list.length - 1]?.focus();
        return;
      case 'Escape':
        event.preventDefault();
        close();
        return;
      case 'Tab':
        // Leaving the menu with Tab closes it, which is what every menu does.
        setOpen(false);
        return;
      default:
        return;
    }
  }

  const options: Option[] = [
    { key: 'dictionary.title', run: onDictionary },
    { key: 'header.menuHowItWorks', run: onHowItWorks },
    { key: 'header.loadExample', run: onLoadExample, disabled: busy },
    { key: 'header.designProject', run: onDesignProject, disabled: busy },
    { key: 'header.clearLab', run: onClearLab, disabled: busy },
    { key: 'header.importCase', run: onImportCase, disabled: busy },
    ...(onEditAsMission === undefined
      ? [{ key: 'header.shareCase' as const, run: onShareCase, disabled: busy }]
      : [
          { key: 'header.submitSolution' as const, run: onShareCase, disabled: busy },
          { key: 'header.editAsMission' as const, run: onEditAsMission, disabled: busy },
        ]),
    { key: 'print.action', run: onPrintSheet, disabled: printSheetDisabled },
  ];

  return (
    <div className="app__menu" ref={rootRef}>
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        className="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          // The arrow keys open it as well, which is what a menu button is expected to do.
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          if (!open) setOpen(true);
        }}
      >
        {t('header.moreOptions')}
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          className="menu"
          role="menu"
          aria-labelledby={buttonId}
          onKeyDown={onMenuKeyDown}
        >
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              role="menuitem"
              className="menu__item"
              disabled={option.disabled === true}
              onClick={() => choose(option.run)}
            >
              {t(option.key)}
            </button>
          ))}
          {/* D148: the line that tells the student how to turn the print dialog into a PDF. */}
          <p className="menu__hint">{t('print.hint')}</p>
        </div>
      ) : null}
    </div>
  );
}
