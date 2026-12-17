import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_CASE_AUTHOR,
  MAX_CASE_BRIEF,
  MAX_CASE_TITLE,
  encodeCase,
  type CaseMeta,
} from '../../domain/case';
import {
  buildStudentLab,
  derivePlacementRequirements,
  type PlacementDerivation,
} from '../../domain/emptyHouse';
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
import { caseFileName } from '../caseLink';
import { CaseShareActions } from './CaseShareActions';
import { MissionBuilder, sameMissionGoal } from './MissionBuilder';
import { PrintSheet } from './PrintSheet';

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

/** D147: what the teacher decides for one device of the empty house. */
type PlacementChoice = 'stay' | 'student';

/** Routers stay by default; every other device is placed by the student (D147). */
function defaultChoice(device: Lab['devices'][number]): PlacementChoice {
  return device.kind === 'router' ? 'stay' : 'student';
}

function choiceOf(
  device: Lab['devices'][number],
  choices: Record<string, PlacementChoice>,
): PlacementChoice {
  return choices[device.id] ?? defaultChoice(device);
}

/** Whether a goal can travel with the lab that has `presentIds` (D147, D133). */
function goalPresent(goal: MissionGoal, presentIds: ReadonlySet<string>): boolean {
  return goal.kind === 'placed' || presentIds.has(goal.deviceId);
}

/** The identity D145 gives two placement goals: kind, room and via, never the count. */
function placedIdentity(goal: MissionGoal): string | null {
  return goal.kind === 'placed'
    ? `${goal.deviceKind}\u0000${goal.roomId}\u0000${goal.via}`
    : null;
}

/** The goal a builder removed: the first position where the new list stops matching the old. */
function removedGoal(before: readonly MissionGoal[], after: readonly MissionGoal[]): MissionGoal | undefined {
  const index = before.findIndex((goal, position) => after[position] !== goal);
  return index === -1 ? undefined : before[index];
}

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
  const [fields, setFields] = useState<CaseMeta>(() => initialMeta ?? EMPTY_META);
  /** The four extras of S139, as the teacher has them on screen right now. */
  const [goals, setGoals] = useState<MissionGoal[]>([]);
  const [designGoals, setDesignGoals] = useState<MissionGoal[]>([]);
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [switches, setSwitches] = useState('');
  const [repeaters, setRepeaters] = useState('');
  /** D148 and D149: the sheet is mounted when the student asks for the printable statement. */
  const [printRequest, setPrintRequest] = useState(0);
  /** How many goals of the case in force talked about a device this lab no longer has (D133). */
  const [dropped, setDropped] = useState(0);
  /** D147: whether the case hands the house over empty with placement requirements. */
  const [emptyHouse, setEmptyHouse] = useState(false);
  /** The device-by-device choice of the empty house, keyed by device id. */
  const [choices, setChoices] = useState<Record<string, PlacementChoice>>({});
  /** Derived requirements the teacher removed by hand in this dialog. */
  const [removedDerived, setRemovedDerived] = useState<string[]>([]);

  // The modal itself: `showModal()` when the element has it, the attribute when it does not.
  // The component renders nothing while closed, so the brief of a closed dialog is never on
  // screen — not in a browser and not in a DOM that has no user-agent stylesheet.
  useEffect(() => {
    if (!open) {
      setPrintRequest(0);
      return;
    }
    const dialog = dialogRef.current;
    if (dialog === null) return;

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
    setEmptyHouse(false);
    setChoices({});
    setRemovedDerived([]);

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    titleRef.current?.focus();
  }, [open]);

  /** D147: the devices the student places in the empty house, read from their choices. */
  const placedIds = useMemo(
    () =>
      emptyHouse
        ? lab.devices
            .filter(
              (device) => device.kind !== 'internet' && choiceOf(device, choices) === 'student',
            )
            .map((device) => device.id)
        : [],
    [emptyHouse, lab, choices],
  );
  /**
   * D147: the lab the student receives. Without the checkbox it is the teacher's lab, untouched,
   * so every export without the empty house stays byte-identical to the one of today.
   */
  const effectiveLab = useMemo(
    () => (emptyHouse ? buildStudentLab(lab, placedIds) : lab),
    [emptyHouse, lab, placedIds],
  );
  /** D147: the derived placement requirements, read from the teacher's own solution. */
  const derivation = useMemo<PlacementDerivation>(
    () =>
      emptyHouse
        ? derivePlacementRequirements(lab, placedIds)
        : { goals: [], warnings: [] },
    [emptyHouse, lab, placedIds],
  );
  const presentIds = useMemo(
    () => new Set(effectiveLab.devices.map((device) => device.id)),
    [effectiveLab],
  );
  /** D147: the teacher's own goals that name a device still in the student's lab. */
  const visibleBaseGoals = useMemo(
    () => (emptyHouse ? goals.filter((goal) => goalPresent(goal, presentIds)) : goals),
    [emptyHouse, goals, presentIds],
  );
  const visibleBaseDesignGoals = useMemo(
    () => (emptyHouse ? designGoals.filter((goal) => goalPresent(goal, presentIds)) : designGoals),
    [emptyHouse, designGoals, presentIds],
  );
  /** D147 and D145: the builder's list with the derived requirements, capped at twelve goals. */
  const mergedGoals = useMemo(() => {
    if (!emptyHouse) return { goals: visibleBaseGoals, overflow: 0 };
    const list = [...visibleBaseGoals];
    let overflow = 0;
    for (const derived of derivation.goals) {
      if (removedDerived.includes(placedIdentity(derived) ?? '')) continue;
      if (list.some((goal) => sameMissionGoal(goal, derived))) continue;
      if (list.length >= MAX_MISSION_GOALS) {
        overflow += 1;
        continue;
      }
      list.push(derived);
    }
    return { goals: list, overflow };
  }, [emptyHouse, visibleBaseGoals, derivation, removedDerived]);
  const visibleGoals = mergedGoals.goals;
  const effectiveLockedIds = useMemo(
    () => (emptyHouse ? lockedIds.filter((id) => presentIds.has(id)) : lockedIds),
    [emptyHouse, lockedIds, presentIds],
  );
  const droppedTotal =
    dropped +
    (emptyHouse
      ? [...goals, ...designGoals].filter(
          (goal) => goal.kind !== 'placed' && !presentIds.has(goal.deviceId),
        ).length
      : 0);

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
      visibleGoals.length === 0
        ? null
        : {
            goals: visibleGoals,
            designGoals: visibleBaseDesignGoals,
            ...(materialLimit === undefined ? {} : { materialLimit }),
            lockedIds: effectiveLockedIds,
          },
    [visibleGoals, visibleBaseDesignGoals, materialLimit, effectiveLockedIds],
  );
  const encoded = useMemo(
    () => encodeCase({ meta, lab: effectiveLab, mission }),
    [meta, effectiveLab, mission],
  );

  // D149: the sheet of the dialog prints the mission being edited, without exporting anything.
  // The effect runs after the sheet is in the document, so `window.print` finds it prepared.
  useEffect(() => {
    if (printRequest === 0) return;
    window.print();
  }, [printRequest]);

  /**
   * Editing a field changes the link on screen, and the shared actions drop their stamp with it:
   * the link that was copied or downloaded is not the one on screen any more (S52). The mission is
   * one more field of the same form and ages the stamp the same way.
   */
  function edit(field: keyof CaseMeta, value: string): void {
    setFields((current) => ({ ...current, [field]: value }));
  }

  /**
   * D147: the builder edits the visible list, which also carries the derived requirements. An added
   * goal joins the teacher's own list; removing a derived requirement suppresses that identity for
   * this empty house until a device choice recalculates the derived ones.
   */
  function editGoals(next: MissionGoal[]): void {
    if (!emptyHouse) {
      setGoals(next);
      return;
    }
    if (next.length > visibleGoals.length) {
      const added = next[next.length - 1];
      if (added !== undefined) setGoals((current) => [...current, added]);
      return;
    }
    if (next.length < visibleGoals.length) {
      const removed = removedGoal(visibleGoals, next);
      if (removed === undefined) return;
      if (goals.includes(removed)) {
        setGoals((current) => {
          const index = current.indexOf(removed);
          return index === -1 ? current : current.filter((_, position) => position !== index);
        });
        return;
      }
      const identity = placedIdentity(removed);
      if (identity !== null) {
        setRemovedDerived((current) =>
          current.includes(identity) ? current : [...current, identity],
        );
      }
    }
  }

  function editDesignGoals(next: MissionGoal[]): void {
    if (!emptyHouse) {
      setDesignGoals(next);
      return;
    }
    if (next.length > visibleBaseDesignGoals.length) {
      const added = next[next.length - 1];
      if (added !== undefined) setDesignGoals((current) => [...current, added]);
      return;
    }
    if (next.length < visibleBaseDesignGoals.length) {
      const removed = removedGoal(visibleBaseDesignGoals, next);
      if (removed === undefined || !designGoals.includes(removed)) return;
      setDesignGoals((current) => {
        const index = current.indexOf(removed);
        return index === -1 ? current : current.filter((_, position) => position !== index);
      });
    }
  }

  /** D147: checking starts from the default choices; unchecking restores today's dialog. */
  function toggleEmptyHouse(checked: boolean): void {
    setEmptyHouse(checked);
    setRemovedDerived([]);
    setChoices(
      checked
        ? Object.fromEntries(
            lab.devices
              .filter((device) => device.kind !== 'internet')
              .map((device) => [device.id, defaultChoice(device)]),
          )
        : {},
    );
  }

  /** Changing one device's choice recalculates the derived requirements from scratch (D147). */
  function setChoice(deviceId: string, choice: PlacementChoice): void {
    setChoices((current) => ({ ...current, [deviceId]: choice }));
    setRemovedDerived([]);
  }

  function toggleLocked(deviceId: string, locked: boolean): void {
    setLockedIds((current) =>
      locked ? [...current, deviceId] : current.filter((id) => id !== deviceId),
    );
  }

  // R2-002: the link, the copy, the download and the status line are the shared ones of a case.
  // This dialog says which case it has, what it reports back and how the file is called.
  const actions = (
    <CaseShareActions
      payload={encoded.ok ? encoded.payload : null}
      json={encoded.ok ? encoded.json : null}
      failure={encoded.ok ? null : encoded.failure}
      fileName={() => caseFileName(meta?.titulo ?? '', new Date())}
      linkId="export-link"
      enabled={encoded.ok}
      onShared={() => onExported(meta, mission)}
      onClose={onClose}
      onPrintSheet={() => setPrintRequest((count) => count + 1)}
    />
  );

  if (!open) return null;

  return (
    <>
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

      {/* D147: «Entregar la casa vacía», only with a house plan. Unchecked, nothing of this
          section exists on screen and the dialog behaves exactly as it did before. */}
      {lab.plan === undefined ? null : (
        <section className="mission-builder empty-house" aria-label={t('emptyHouse.sectionLabel')}>
          <label className="toggle" htmlFor="export-empty-house">
            <input
              id="export-empty-house"
              className="toggle__input"
              type="checkbox"
              checked={emptyHouse}
              onChange={(event) => toggleEmptyHouse(event.target.checked)}
            />
            <span className="toggle__label">{t('emptyHouse.checkbox')}</span>
          </label>
          {!emptyHouse ? null : (
            <>
              <p className="mission-builder__hint">{t('emptyHouse.hint')}</p>
              <ul className="empty-house__choices">
                {lab.devices
                  .filter((device) => device.kind !== 'internet')
                  .map((device) => {
                    const choice = choiceOf(device, choices);
                    return (
                      <li key={device.id}>
                        <fieldset className="empty-house__choice">
                          <legend className="empty-house__legend">{device.name}</legend>
                          <label className="toggle">
                            <input
                              className="toggle__input"
                              type="radio"
                              name={`export-empty-house-${device.id}`}
                              checked={choice === 'stay'}
                              onChange={() => setChoice(device.id, 'stay')}
                            />
                            <span className="toggle__label">{t('emptyHouse.stay')}</span>
                          </label>
                          <label className="toggle">
                            <input
                              className="toggle__input"
                              type="radio"
                              name={`export-empty-house-${device.id}`}
                              checked={choice === 'student'}
                              onChange={() => setChoice(device.id, 'student')}
                            />
                            <span className="toggle__label">{t('emptyHouse.place')}</span>
                          </label>
                        </fieldset>
                      </li>
                    );
                  })}
              </ul>
              {derivation.warnings.map((warning) => {
                const name =
                  lab.devices.find((device) => device.id === warning.deviceId)?.name ??
                  t('canvas.unknownDevice');
                return (
                  <p
                    key={`${warning.kind}-${warning.deviceId}`}
                    className="mission-builder__warning"
                    role="note"
                  >
                    {warning.kind === 'offline'
                      ? t('emptyHouse.offlineWarning', { name })
                      : t('emptyHouse.outsideWarning', { name })}
                  </p>
                );
              })}
              {mergedGoals.overflow === 0 ? null : (
                <p className="dialog__note" role="note">
                  {mergedGoals.overflow === 1
                    ? t('emptyHouse.overCapOne', { max: MAX_MISSION_GOALS })
                    : t('emptyHouse.overCapMany', {
                        count: mergedGoals.overflow,
                        max: MAX_MISSION_GOALS,
                      })}
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* D133 and S137–S139: the mission of the case, below título, consigna y autor, in the
          order the spec fixes: los objetivos, el buen diseño, los equipos fijos y el material. */}
      <MissionBuilder
        title={t('mission.goalsTitle')}
        hint={t('mission.goalsHint')}
        goals={visibleGoals}
        max={MAX_MISSION_GOALS}
        lab={effectiveLab}
        lockedIds={effectiveLockedIds}
        levelId={levelId}
        onChange={editGoals}
      />

      {/* S141 and D133: a goal whose device the lab no longer has cannot be exported, and the
          teacher is told instead of finding a case that does not open (the risk note of T2). */}
      {droppedTotal === 0 ? null : (
        <p className="dialog__note">
          {droppedTotal === 1
            ? t('mission.droppedOne')
            : t('mission.droppedMany', { count: droppedTotal })}
        </p>
      )}

      {/* D133: the extras only exist on top of an objective, so with no objective they stay on
          screen — the teacher sees what a mission can carry — and neither works. */}
      {visibleGoals.length === 0 ? <p className="dialog__note">{t('mission.needGoal')}</p> : null}

      <MissionBuilder
        title={t('mission.designTitle')}
        hint={t('mission.designHint')}
        goals={visibleBaseDesignGoals}
        max={MAX_MISSION_DESIGN_GOALS}
        lab={effectiveLab}
        lockedIds={effectiveLockedIds}
        levelId={levelId}
        disabled={visibleGoals.length === 0}
        onChange={editDesignGoals}
      />

      <section className="mission-builder" aria-label={t('mission.lockedTitle')}>
        <h3 className="mission-builder__title">{t('mission.lockedTitle')}</h3>
        <p className="mission-builder__hint">{t('mission.lockedHint')}</p>
        <ul className="mission-builder__checks">
          {/* S139: one checkbox per device, and the Internet node is never a device of a case. */}
          {effectiveLab.devices
            .filter((device) => device.kind !== 'internet')
            .map((device) => (
              <li key={device.id}>
                <label className="toggle" htmlFor={`export-locked-${device.id}`}>
                  <input
                    id={`export-locked-${device.id}`}
                    className="toggle__input"
                    type="checkbox"
                    checked={effectiveLockedIds.includes(device.id)}
                    disabled={visibleGoals.length === 0}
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
              disabled={visibleGoals.length === 0}
              onChange={(event) => {
                setSwitches(readCount(event.target.value));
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
              disabled={visibleGoals.length === 0}
              onChange={(event) => {
                setRepeaters(readCount(event.target.value));
              }}
            />
          </label>
        </div>
      </section>

      {/* S49–S52, R2-002: the link, the two actions and the stamp, shared with the delivery
          dialog so the clipboard fallback and the messages can only be fixed once. */}
      {actions}
      </dialog>

      {/* D148: the print-only sheet of the mission as the dialog holds it right now. */}
      {printRequest === 0 ? null : (
        <PrintSheet meta={meta} mission={mission} lab={effectiveLab} levelId={levelId} />
      )}
    </>
  );
}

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
 * deleted a device would otherwise get a case that never encodes. A placement goal whose room the
 * lab no longer has � or any placement goal in a lab with no plan � is dropped and counted the
 * same way (R3-002).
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
  // D145 and R3-002: a placement goal names a room of a lab with a plan, so a goal of a room that
  // no longer exists (or of a lab with no plan) goes just like a goal of a deleted device.
  const hasPlan = lab.plan !== undefined;
  const roomIds = new Set((lab.rooms ?? []).map((room) => room.id));
  const kept = (goal: MissionGoal): boolean =>
    goal.kind === 'placed'
      ? hasPlan && roomIds.has(goal.roomId)
      : present.has(goal.deviceId);
  const goals = mission.goals.filter(kept);
  const designGoals = mission.designGoals.filter(kept);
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
