import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_CASE_AUTHOR,
  MAX_CASE_BRIEF,
  MAX_CASE_TITLE,
  encodeCase,
  type CaseFailure,
  type CaseMeta,
} from '../../domain/case';
import type { Lab } from '../../domain/lab';
import type { LevelId, MaterialLimit } from '../../domain/levels';
import {
  MAX_MISSION_DESIGN_GOALS,
  MAX_MISSION_GOALS,
  MAX_MISSION_MATERIAL,
  type Mission,
  type MissionGoal,
} from '../../domain/mission';
import { useI18n } from '../../i18n/LanguageProvider';
import type { MessageKey, MessageParams } from '../../i18n/types';
import { caseFileName, caseLink } from '../caseLink';
import { copyText } from '../clipboard';
import { downloadText } from '../download';
import { MissionBuilder } from './MissionBuilder';

export interface ExportDialogProps {
  open: boolean;
  lab: Lab;
  /**
   * The level on screen, which is the only thing that knows how a room is called (D120). The
   * warning of an impossible goal (S142, D137) says «esa habitación» without it, which is what a
   * house opened in the free lab gets: the plan is there, the name of its level is not.
   */
  levelId?: LevelId | null;
  initialMeta: CaseMeta | null;
  /**
   * The mission of the case in force, or `null` when it asks for nothing (D133): the dialog is
   * refilled with it every time it opens, so exporting an opened mission is editing it.
   */
  initialMission: Mission | null;
  onClose: () => void;
  /** Called with the case actually shared, or `null` when the three fields were empty. */
  onExported: (meta: CaseMeta | null, mission: Mission | null) => void;
}

/** The three fields start empty and are replaced by the case in force every time the dialog opens. */
const EMPTY_META: CaseMeta = { titulo: '', consigna: '', autor: '' };

const MIME_JSON = 'application/json';

/** What the last action did, so the status line can say it and a screen reader can read it. */
export type Status = { kind: 'copied' } | { kind: 'manual' } | { kind: 'downloaded'; file: string };

/**
 * The export dialog (S49–S52, S63): the case of the lab on screen, as a link or as a file.
 *
 * Built on the native `<dialog>` with no library and no portal. `showModal()` is used when it
 * exists — focus trap, Escape and `::backdrop` come from the browser — and the `open`
 * attribute is the fallback for a DOM that does not implement it (jsdom, older engines).
 *
 * Since D133 it is also where a teacher builds the mission of the case (S137–S139): the objectives,
 * the goals of «buen diseño», the fixed devices and the cap of material, all of them below the
 * three fields. A mission with no objective is no mission at all, so the extras travel only on top
 * of a real objective and a case without one is written exactly as it was before this dialog grew
 * its sections (S141).
 *
 * Nothing here throws: an `encodeCase` failure disables both actions and shows the reason
 * through the catalogue, and the link stays visible so a student can always copy it by hand
 * when the clipboard refuses (S52).
 */
export function ExportDialog({
  open,
  lab,
  levelId = null,
  initialMeta,
  initialMission,
  onClose,
  onExported,
}: ExportDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLTextAreaElement>(null);
  const [fields, setFields] = useState<CaseMeta>(() => initialMeta ?? EMPTY_META);
  const [status, setStatus] = useState<Status | null>(null);
  /** The four extras of S139, as the teacher has them on screen right now. */
  const [goals, setGoals] = useState<MissionGoal[]>([]);
  const [designGoals, setDesignGoals] = useState<MissionGoal[]>([]);
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [switches, setSwitches] = useState('');
  const [repeaters, setRepeaters] = useState('');
  /** How many goals of the case in force talked about a device this lab no longer has (D133). */
  const [dropped, setDropped] = useState(0);

  // The modal itself: `showModal()` when the element has it, the attribute when it does not.
  // The component renders nothing while closed, so the brief of a closed dialog is never on
  // screen — not in a browser and not in a DOM that has no user-agent stylesheet.
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog === null) return;

    // A stamp is about the link that was on screen; reopening never shows a stale one (S52).
    setStatus(null);
    // Nor does a draft that was never shared survive a visit: reopening starts from the case
    // in force, which is what D32 promises to whoever exports it again.
    setFields(initialMeta ?? EMPTY_META);

    // D133: the mission of the case in force is the starting point of its own edition. A goal
    // whose device the lab no longer has is left out, with a note, so `encodeCase` never sees a
    // goal it would refuse (T2 risk note).
    const prefilled = prefillMission(initialMission, lab);
    setGoals(prefilled.goals);
    setDesignGoals(prefilled.designGoals);
    setLockedIds(prefilled.lockedIds);
    setSwitches(prefilled.switches);
    setRepeaters(prefilled.repeaters);
    setDropped(prefilled.dropped);

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    titleRef.current?.focus();
  }, [open]);

  /** The case as the payload will carry it: three empty fields mean no case at all (S51). */
  const meta: CaseMeta | null = hasContent(fields) ? fields : null;
  /** The cap of material, or `undefined` when the teacher left both numbers empty (D133). */
  const materialLimit = useMemo(() => materialLimitOf(switches, repeaters), [switches, repeaters]);
  /**
   * The mission of the case, or `null` when it asks for no objective (D133): without one the extras
   * are not exported, which is what keeps a case without objectives exactly the case of today
   * (S141). The `goals` of the state are the ones of the builder, in the order the teacher added
   * them, so the student reads them in that order.
   */
  const mission = useMemo<Mission | null>(
    () =>
      goals.length === 0
        ? null
        : {
            goals,
            designGoals,
            ...(materialLimit === undefined ? {} : { materialLimit }),
            lockedIds,
          },
    [goals, designGoals, materialLimit, lockedIds],
  );
  const encoded = useMemo(() => encodeCase({ meta, lab, mission }), [meta, lab, mission]);

  /**
   * Editing a field invalidates the last status: the link on screen is no longer the one that was
   * copied or downloaded, so the stamp would describe something that is not in the clipboard (S52).
   * The mission is one more field of the same form and ages the stamp the same way.
   */
  function edit(field: keyof CaseMeta, value: string): void {
    setFields((current) => ({ ...current, [field]: value }));
    setStatus(null);
  }

  function editGoals(next: MissionGoal[]): void {
    setGoals(next);
    setStatus(null);
  }

  function editDesignGoals(next: MissionGoal[]): void {
    setDesignGoals(next);
    setStatus(null);
  }

  function toggleLocked(deviceId: string, locked: boolean): void {
    setLockedIds((current) =>
      locked ? [...current, deviceId] : current.filter((id) => id !== deviceId),
    );
    setStatus(null);
  }

  // Same origin and path the app is served from, never a hardcoded base (S43, S50).
  const base = useMemo<{ origin: string; pathname: string }>(
    () =>
      typeof window === 'undefined'
        ? { origin: '', pathname: '' }
        : { origin: window.location.origin, pathname: window.location.pathname },
    [],
  );
  const link = encoded.ok ? caseLink(encoded.payload, base.origin, base.pathname) : '';

  async function copy(): Promise<void> {
    if (!encoded.ok) return;
    // The case is shared as soon as the student asks for it, even if the clipboard refuses:
    // the text is on screen and the panel above the canvas is what D32 promises (S49).
    onExported(meta, mission);
    if (await copyText(link)) {
      setStatus({ kind: 'copied' });
      return;
    }
    // Selecting copies nothing: the text stays selected and the message says Ctrl+C (S52).
    linkRef.current?.select();
    setStatus({ kind: 'manual' });
  }

  function download(): void {
    if (!encoded.ok) return;
    onExported(meta, mission);
    // The file carries the indented JSON document, never the base64 code of the link (S50): a
    // `.json` must open in an editor, be correctable by hand and go back in through the analyser.
    // The link keeps the compact form, because there every byte costs a URL character.
    const file = caseFileName(meta?.titulo ?? '', new Date());
    downloadText(file, encoded.json, MIME_JSON);
    setStatus({ kind: 'downloaded', file });
  }

  // An encoding failure wins over any earlier message: it is why both actions are disabled.
  const message = encoded.ok ? statusText(t, status) : failureText(t, encoded.failure);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--export"
      aria-labelledby="export-dialog-title"
      onCancel={(event) => {
        // Escape closes through the same door as the button, so the parent owns the state.
        event.preventDefault();
        onClose();
      }}
    >
      <h2 className="dialog__title" id="export-dialog-title">
        {t('export.title')}
      </h2>
      <p className="dialog__hint">{t('export.hint')}</p>

      <div className="dialog__fields">
        <label className="field" htmlFor="export-field-title">
          <span className="field__label">{t('export.fieldTitle')}</span>
          <input
            id="export-field-title"
            ref={titleRef}
            className="field__input"
            type="text"
            maxLength={MAX_CASE_TITLE}
            value={fields.titulo}
            onChange={(event) => edit('titulo', event.target.value)}
          />
        </label>

        <label className="field" htmlFor="export-field-brief">
          <span className="field__label">{t('export.fieldBrief')}</span>
          <input
            id="export-field-brief"
            className="field__input"
            type="text"
            maxLength={MAX_CASE_BRIEF}
            value={fields.consigna}
            onChange={(event) => edit('consigna', event.target.value)}
          />
        </label>

        <label className="field" htmlFor="export-field-author">
          <span className="field__label">{t('export.fieldAuthor')}</span>
          <input
            id="export-field-author"
            className="field__input"
            type="text"
            maxLength={MAX_CASE_AUTHOR}
            value={fields.autor}
            onChange={(event) => edit('autor', event.target.value)}
          />
        </label>
      </div>

      {/* D133 and S137–S139: the mission of the case, below título, consigna y autor, in the
          order the spec fixes: los objetivos, el buen diseño, los equipos fijos y el material. */}
      <MissionBuilder
        title={t('mission.goalsTitle')}
        hint={t('mission.goalsHint')}
        goals={goals}
        max={MAX_MISSION_GOALS}
        lab={lab}
        lockedIds={lockedIds}
        levelId={levelId}
        onChange={editGoals}
      />

      {/* S141 and D133: a goal whose device the lab no longer has cannot be exported, and the
          teacher is told instead of finding a case that does not open (the risk note of T2). */}
      {dropped === 0 ? null : (
        <p className="dialog__note">
          {dropped === 1
            ? t('mission.droppedOne')
            : t('mission.droppedMany', { count: dropped })}
        </p>
      )}

      {/* D133: the extras only exist on top of an objective, so with no objective they stay on
          screen — the teacher sees what a mission can carry — and neither works. */}
      {goals.length === 0 ? <p className="dialog__note">{t('mission.needGoal')}</p> : null}

      <MissionBuilder
        title={t('mission.designTitle')}
        hint={t('mission.designHint')}
        goals={designGoals}
        max={MAX_MISSION_DESIGN_GOALS}
        lab={lab}
        lockedIds={lockedIds}
        levelId={levelId}
        disabled={goals.length === 0}
        onChange={editDesignGoals}
      />

      <section className="mission-builder" aria-label={t('mission.lockedTitle')}>
        <h3 className="mission-builder__title">{t('mission.lockedTitle')}</h3>
        <p className="mission-builder__hint">{t('mission.lockedHint')}</p>
        <ul className="mission-builder__checks">
          {/* S139: one checkbox per device, and the Internet node is never a device of a case. */}
          {lab.devices
            .filter((device) => device.kind !== 'internet')
            .map((device) => (
              <li key={device.id}>
                <label className="toggle" htmlFor={`export-locked-${device.id}`}>
                  <input
                    id={`export-locked-${device.id}`}
                    className="toggle__input"
                    type="checkbox"
                    checked={lockedIds.includes(device.id)}
                    disabled={goals.length === 0}
                    onChange={(event) => toggleLocked(device.id, event.target.checked)}
                  />
                  <span>{device.name}</span>
                </label>
              </li>
            ))}
        </ul>
      </section>

      <section className="mission-builder" aria-label={t('mission.materialTitle')}>
        <h3 className="mission-builder__title">{t('mission.materialTitle')}</h3>
        <p className="mission-builder__hint">{t('mission.materialHint')}</p>
        <div className="mission-builder__counts">
          <label className="field mission-builder__count" htmlFor="export-material-switch">
            <span className="field__label">{t('mission.materialSwitch')}</span>
            <input
              id="export-material-switch"
              className="field__input"
              type="number"
              min={0}
              max={MAX_MISSION_MATERIAL}
              step={1}
              value={switches}
              disabled={goals.length === 0}
              onChange={(event) => {
                setSwitches(readCount(event.target.value));
                setStatus(null);
              }}
            />
          </label>
          <label className="field mission-builder__count" htmlFor="export-material-repeater">
            <span className="field__label">{t('mission.materialRepeater')}</span>
            <input
              id="export-material-repeater"
              className="field__input"
              type="number"
              min={0}
              max={MAX_MISSION_MATERIAL}
              step={1}
              value={repeaters}
              disabled={goals.length === 0}
              onChange={(event) => {
                setRepeaters(readCount(event.target.value));
                setStatus(null);
              }}
            />
          </label>
        </div>
      </section>

      <label className="field" htmlFor="export-link">
        <span className="field__label">{t('export.linkLabel')}</span>
        <textarea
          id="export-link"
          ref={linkRef}
          className="field__input dialog__link"
          readOnly
          rows={3}
          value={link}
        />
      </label>

      <div className="dialog__actions">
        <button type="button" className="button" disabled={!encoded.ok} onClick={() => void copy()}>
          {t('export.actionCopy')}
        </button>
        <button type="button" className="button" disabled={!encoded.ok} onClick={download}>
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

/** The bound `t` of the provider, so the helpers below cannot reach another language. */
export type Translate = (key: MessageKey, params?: MessageParams) => string;

/** What the dialog is refilled with when it opens: the mission in force, read against the lab. */
interface Prefilled {
  goals: MissionGoal[];
  designGoals: MissionGoal[];
  lockedIds: string[];
  switches: string;
  repeaters: string;
  /** How many goals of the case in force the lab on screen can no longer answer (D133). */
  dropped: number;
}

/**
 * The mission of the case in force as the form holds it (D133), with the goals of a device the lab
 * no longer has left out and counted: `encodeCase` refuses a goal it cannot index, and a teacher who
 * deleted a device would otherwise get a case that never encodes.
 */
function prefillMission(mission: Mission | null, lab: Lab): Prefilled {
  const empty: Prefilled = {
    goals: [],
    designGoals: [],
    lockedIds: [],
    switches: '',
    repeaters: '',
    dropped: 0,
  };
  if (mission === null) return empty;

  const present = new Set(
    lab.devices.filter((device) => device.kind !== 'internet').map((device) => device.id),
  );
  const goals = mission.goals.filter((goal) => present.has(goal.deviceId));
  const designGoals = mission.designGoals.filter((goal) => present.has(goal.deviceId));
  const limit = mission.materialLimit;

  return {
    goals,
    designGoals,
    lockedIds: mission.lockedIds.filter((id) => present.has(id)),
    switches: limit === undefined ? '' : String(limit.switch),
    repeaters: limit === undefined ? '' : String(limit.repeater),
    dropped:
      mission.goals.length + mission.designGoals.length - goals.length - designGoals.length,
  };
}

/**
 * The cap of material the two numbers describe (D133): both empty is no cap at all, and a filled
 * one with the other empty caps that kind at none — a half-filled cap is not an unlimited one, and
 * the two numbers of the payload are always both written (D128).
 */
function materialLimitOf(switches: string, repeaters: string): MaterialLimit | undefined {
  if (switches === '' && repeaters === '') return undefined;
  return {
    switch: switches === '' ? 0 : Number(switches),
    repeater: repeaters === '' ? 0 : Number(repeaters),
  };
}

/**
 * One of the two numbers of the cap, as the input holds it: digits only, no leading zeros and never
 * over the maximum the payload admits (D128), or empty — which is «no cap».
 */
function readCount(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
  if (digits === '') return '';
  return String(Math.min(Number(digits), MAX_MISSION_MATERIAL));
}

/** A whitespace-only field says nothing, exactly like an empty one. */
function hasContent(meta: CaseMeta): boolean {
  return meta.titulo.trim() !== '' || meta.consigna.trim() !== '' || meta.autor.trim() !== '';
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
