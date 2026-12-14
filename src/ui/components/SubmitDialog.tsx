import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_CASE_AUTHOR, encodeCase, type CaseMeta } from '../../domain/case';
import type { Lab } from '../../domain/lab';
import { evaluateGoals } from '../../domain/levels';
import { missionStars, type Mission } from '../../domain/mission';
import { useI18n } from '../../i18n/LanguageProvider';
import { caseFileName, caseLink } from '../caseLink';
import { copyText } from '../clipboard';
import { downloadText } from '../download';
import { failureText, statusText, type Status } from './ExportDialog';
import { StarsMark } from './StarsMark';

export interface SubmitDialogProps {
  open: boolean;
  /** The lab on screen, which is the solution being handed in. */
  lab: Lab;
  /** The brief of the received case, shown and sent exactly as it arrived (S145). */
  meta: CaseMeta | null;
  /** The received mission, sent exactly as it arrived: nothing here edits it (S145, D142). */
  mission: Mission;
  /** The devices the case handed over, which the stars count material against (D129). */
  startingIds: readonly string[];
  /** The name of the last submission, so handing in again starts from it. */
  initialStudent: string;
  onClose: () => void;
  /** Called with the name of the student every time the solution is copied or downloaded. */
  onSubmitted: (student: string) => void;
}

const MIME_JSON = 'application/json';

/**
 * The dialog a student hands a received mission in with (S145, D142): the brief to read, the
 * progress and the stars of the moment, the name of the student and the link. The mission is not a
 * field here — it travels exactly as it was received — so the dialog has none of the sections the
 * teacher builds a mission with (S143).
 *
 * The link, the copy, the download and the messages are the ones of the export dialog: a submission
 * is a case like any other, with an `entrega` block on top of its mission (D139). Without a name
 * nothing is handed in, because the teacher could not tell whose solution it is.
 */
export function SubmitDialog({
  open,
  lab,
  meta,
  mission,
  startingIds,
  initialStudent,
  onClose,
  onSubmitted,
}: SubmitDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLTextAreaElement>(null);
  const [student, setStudent] = useState(initialStudent);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;
    setStatus(null);
    setStudent(initialStudent);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    nameRef.current?.focus();
  }, [open]);

  const named = student.trim() !== '';
  const encoded = useMemo(
    () => encodeCase({ meta, lab, mission, submission: named ? { student } : null }),
    [meta, lab, mission, student, named],
  );
  const ready = named && encoded.ok;

  const base = useMemo<{ origin: string; pathname: string }>(
    () =>
      typeof window === 'undefined'
        ? { origin: '', pathname: '' }
        : { origin: window.location.origin, pathname: window.location.pathname },
    [],
  );
  const link = ready && encoded.ok ? caseLink(encoded.payload, base.origin, base.pathname) : '';

  /** The progress and the stars of the moment, as the panel of the mission shows them (D132). */
  const states = evaluateGoals(lab, mission.goals);
  const done = states.filter((state) => state.met).length;
  const withStars = mission.designGoals.length > 0 || mission.materialLimit !== undefined;
  const stars = missionStars(mission, lab, startingIds);

  async function copy(): Promise<void> {
    if (!ready) return;
    onSubmitted(student);
    if (await copyText(link)) {
      setStatus({ kind: 'copied' });
      return;
    }
    linkRef.current?.select();
    setStatus({ kind: 'manual' });
  }

  function download(): void {
    if (!ready || !encoded.ok) return;
    onSubmitted(student);
    const file = caseFileName(`${meta?.titulo ?? ''} ${student}`.trim(), new Date());
    downloadText(file, encoded.json, MIME_JSON);
    setStatus({ kind: 'downloaded', file });
  }

  // An encoding failure explains why nothing can be handed in; then a missing name does.
  const message = !encoded.ok
    ? failureText(t, encoded.failure)
    : named
      ? statusText(t, status)
      : t('submit.needName');

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--export"
      aria-labelledby="submit-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="submit-dialog-title">
        {t('submit.title')}
      </h2>
      <p className="dialog__hint">{t('submit.hint')}</p>

      {/* The brief of the received case, to read and never to edit (S145). */}
      {meta === null ? null : (
        <div className="dialog__summary">
          {meta.titulo === '' ? null : <p className="dialog__summary-title">{meta.titulo}</p>}
          {meta.consigna === '' ? null : <p className="dialog__summary-brief">{meta.consigna}</p>}
        </div>
      )}

      <div className="goals__header">
        <p className="goals__progress">{t('levels.progress', { done, total: states.length })}</p>
        {withStars ? <StarsMark stars={stars} /> : null}
      </div>

      <div className="dialog__fields">
        <label className="field" htmlFor="submit-field-student">
          <span className="field__label">{t('submit.fieldStudent')}</span>
          <input
            id="submit-field-student"
            ref={nameRef}
            className="field__input"
            type="text"
            maxLength={MAX_CASE_AUTHOR}
            value={student}
            onChange={(event) => {
              setStudent(event.target.value);
              setStatus(null);
            }}
          />
        </label>
      </div>

      <label className="field" htmlFor="submit-link">
        <span className="field__label">{t('export.linkLabel')}</span>
        <textarea
          id="submit-link"
          ref={linkRef}
          className="field__input dialog__link"
          readOnly
          rows={3}
          value={link}
        />
      </label>

      <div className="dialog__actions">
        <button type="button" className="button" disabled={!ready} onClick={() => void copy()}>
          {t('export.actionCopy')}
        </button>
        <button type="button" className="button" disabled={!ready} onClick={download}>
          {t('export.actionDownload')}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {t('dialog.close')}
        </button>
      </div>

      <p
        className={encoded.ok ? 'dialog__status' : 'dialog__status dialog__status--error'}
        role="status"
      >
        {message}
      </p>
    </dialog>
  );
}
