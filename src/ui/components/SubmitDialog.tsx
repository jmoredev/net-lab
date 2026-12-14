import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_CASE_AUTHOR, encodeCase, type CaseMeta } from '../../domain/case';
import type { Lab } from '../../domain/lab';
import { evaluateGoals } from '../../domain/levels';
import { missionStars, type Mission } from '../../domain/mission';
import { useI18n } from '../../i18n/LanguageProvider';
import { caseFileName } from '../caseLink';
import { CaseShareActions } from './CaseShareActions';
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

/**
 * The dialog a student hands a received mission in with (S145, D142): the brief to read, the
 * progress and the stars of the moment, the name of the student and the link. The mission is not a
 * field here — it travels exactly as it was received — so the dialog has none of the sections the
 * teacher builds a mission with (S143).
 *
 * The link, the copy, the download and the messages are the shared ones of a case (R2-002): a
 * submission is a case like any other, with an `entrega` block on top of its mission (D139).
 * Without a name nothing is handed in, because the teacher could not tell whose solution it is.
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
  const [student, setStudent] = useState(initialStudent);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;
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

  /** The progress and the stars of the moment, as the panel of the mission shows them (D132). */
  const states = evaluateGoals(lab, mission.goals);
  const done = states.filter((state) => state.met).length;
  const withStars = mission.designGoals.length > 0 || mission.materialLimit !== undefined;
  const stars = missionStars(mission, lab, startingIds);

  // R2-002: the link, the copy, the download and the messages are the shared ones of a case. An
  // encoding failure explains why nothing can be handed in; a missing name is the other reason.
  const actions = (
    <CaseShareActions
      payload={ready && encoded.ok ? encoded.payload : null}
      json={ready && encoded.ok ? encoded.json : null}
      failure={encoded.ok ? null : encoded.failure}
      fileName={() => caseFileName(`${meta?.titulo ?? ''} ${student}`.trim(), new Date())}
      linkId="submit-link"
      enabled={ready}
      blockedText={named ? undefined : t('submit.needName')}
      onShared={() => onSubmitted(student)}
      onClose={onClose}
    />
  );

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
              // The name is part of the payload, so the shared actions drop their stamp with it.
              setStudent(event.target.value);
            }}
          />
        </label>
      </div>

      {/* S145, D142, R2-002: the link and the two actions, shared with the export dialog. */}
      {actions}
    </dialog>
  );
}
