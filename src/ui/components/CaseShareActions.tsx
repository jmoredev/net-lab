import { useEffect, useMemo, useRef, useState } from 'react';
import type { CaseFailure } from '../../domain/case';
import { useI18n } from '../../i18n/LanguageProvider';
import type { MessageKey, MessageParams } from '../../i18n/types';
import { caseLink } from '../caseLink';
import { copyText } from '../clipboard';
import { downloadText } from '../download';

const MIME_JSON = 'application/json';

/** What the last action did, so the status line can say it and a screen reader can read it. */
export type Status = { kind: 'copied' } | { kind: 'manual' } | { kind: 'downloaded'; file: string };

/** The bound `t` of the provider, so the helpers below cannot reach another language. */
export type Translate = (key: MessageKey, params?: MessageParams) => string;

export interface CaseShareActionsProps {
  /**
   * The payload of the case as it would travel, or `null` when there is nothing to share yet or
   * `encodeCase` refused it. The link is built here, from the origin and path the app is served
   * from (S43, S50), so neither dialog can hardcode a base.
   */
  payload: string | null;
  /** The indented JSON document of the download, or `null` when the case does not encode (S50). */
  json: string | null;
  /** Why the case cannot be shared, or `null` when it can (S57). */
  failure: CaseFailure | null;
  /** The name of the `.json` file, asked for only when the student downloads it (S50). */
  fileName: () => string;
  /** The id of the read-only textarea, which is the one each dialog has always used (S63). */
  linkId: string;
  /**
   * True when the two actions may act: the case encodes and the dialog has what it needs, which
   * for a submission includes the name of the student (D142).
   */
  enabled: boolean;
  /**
   * What to say while the dialog cannot act yet for a reason of its own — a submission with no
   * name — or nothing, when the status line is all that is left to say.
   */
  blockedText?: string;
  /** Called before copying or downloading, so the dialog records the case it has just shared. */
  onShared: () => void;
  onClose: () => void;
  /** D149: prints the mission being edited in the dialog, when the dialog offers that action. */
  onPrintSheet?: () => void;
}

/**
 * The link of a shared case and the three actions that go with it (S49–S52): the read-only
 * textarea, copy, download and close, and the one status line that tells the truth about them.
 *
 * The export dialog and the delivery dialog are built on it (R2-002): a submission is a case like
 * any other — a payload, a link and a `.json` file — so a fix to the clipboard fallback or to the
 * stamp cannot land in only one of the two.
 *
 * Nothing here throws: an `encodeCase` failure disables both actions and shows the reason through
 * the catalogue, and the link stays visible so a student can always copy it by hand when the
 * clipboard refuses (S52).
 */
export function CaseShareActions({
  payload,
  json,
  failure,
  fileName,
  linkId,
  enabled,
  blockedText,
  onShared,
  onClose,
  onPrintSheet,
}: CaseShareActionsProps) {
  const { t } = useI18n();
  const linkRef = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState<Status | null>(null);

  // Same origin and path the app is served from, never a hardcoded base (S43, S50).
  const base = useMemo<{ origin: string; pathname: string }>(
    () =>
      typeof window === 'undefined'
        ? { origin: '', pathname: '' }
        : { origin: window.location.origin, pathname: window.location.pathname },
    [],
  );
  const link = payload === null ? '' : caseLink(payload, base.origin, base.pathname);

  /**
   * A stamp is about the link that was on screen, so a link that changed is a stamp that has to go
   * (S52): editing a field, a goal or the name of the student clears it. Reopening clears it too,
   * because the dialog it belongs to renders nothing while closed and this state goes with it.
   */
  useEffect(() => {
    setStatus(null);
  }, [link]);

  async function copy(): Promise<void> {
    if (!enabled) return;
    // The case is shared as soon as the student asks for it, even if the clipboard refuses: the
    // text is on screen and the panel above the canvas is what the case promises (S49).
    onShared();
    if (await copyText(link)) {
      setStatus({ kind: 'copied' });
      return;
    }
    // Selecting copies nothing: the text stays selected and the message says Ctrl+C (S52).
    linkRef.current?.select();
    setStatus({ kind: 'manual' });
  }

  function download(): void {
    if (!enabled || json === null) return;
    onShared();
    // The file carries the indented JSON document, never the base64 code of the link (S50): a
    // `.json` must open in an editor, be correctable by hand and go back in through the analyser.
    // The link keeps the compact form, because there every byte costs a URL character.
    const file = fileName();
    downloadText(file, json, MIME_JSON);
    setStatus({ kind: 'downloaded', file });
  }

  // An encoding failure wins over any earlier message: it is why both actions are disabled.
  const message =
    failure !== null
      ? failureText(t, failure)
      : blockedText !== undefined && blockedText !== ''
        ? blockedText
        : statusText(t, status);

  return (
    <>
      <label className="field" htmlFor={linkId}>
        <span className="field__label">{t('export.linkLabel')}</span>
        <textarea
          id={linkId}
          ref={linkRef}
          className="field__input dialog__link"
          readOnly
          rows={3}
          value={link}
        />
      </label>

      <div className="dialog__actions">
        <button type="button" className="button" disabled={!enabled} onClick={() => void copy()}>
          {t('export.actionCopy')}
        </button>
        <button type="button" className="button" disabled={!enabled} onClick={download}>
          {t('export.actionDownload')}
        </button>
        {onPrintSheet === undefined ? null : (
          <button type="button" className="button" onClick={onPrintSheet}>
            {t('print.action')}
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {t('dialog.close')}
        </button>
      </div>

      {/* D148: the line next to the buttons that turns the browser print into a PDF. */}
      {onPrintSheet === undefined ? null : <p className="dialog__hint">{t('print.hint')}</p>}

      <p
        className={failure === null ? 'dialog__status' : 'dialog__status dialog__status--error'}
        role="status"
      >
        {message}
      </p>
    </>
  );
}

/** The failure of `encodeCase` in the language on screen, never a raw message (S57). */
export function failureText(t: Translate, { code, params, detail }: CaseFailure): string {
  if (detail === undefined) return t(code, params);
  // A cable failure reuses the sentence the domain already knows how to say (S57, D33), so the
  // student reads exactly what they would get by trying that cable in the app.
  return t(code, { ...params, detalle: t(detail.code, detail.params) });
}

export function statusText(t: Translate, status: Status | null): string {
  if (status === null) return '';
  if (status.kind === 'copied') return t('export.copied');
  if (status.kind === 'manual') return t('export.copyManual');
  return t('export.downloaded', { file: status.file });
}
