import { useId, useState } from 'react';
import type { WifiBand } from '../../domain/coverage';
import type { Lab } from '../../domain/lab';
import type { LevelId } from '../../domain/levels';
import {
  MISSION_GOAL_KINDS,
  eligibleDevicesFor,
  goalFeasibility,
  placedViaSupported,
  type MissionBuilderGoalKind,
  type MissionGoal,
  type MissionGoalKind,
} from '../../domain/mission';
import { roomsOf } from '../../domain/rooms';
import {
  MAX_NAME_LENGTH,
  MIN_PLACED_COUNT,
  MAX_PLACED_COUNT,
  PLACED_DEVICE_KINDS,
  PLACED_VIAS,
  type PlacedDeviceKind,
  type PlacedVia,
} from '../../domain/types';
import { useI18n } from '../../i18n/LanguageProvider';
import { roomName } from '../roomNames';
import { goalSentence } from './GoalsPanel';

/**
 * The builder of the goals of a teacher's case (S137, D133): the kind, the device and the datum the
 * kind asks for, «Añadir», and the list of the goals already built, each with its «Quitar».
 *
 * The same component builds the objectives of the mission and its goals of «buen diseño» (S139), so
 * the two lists read and behave the same and the dialog owns only what is different: the title, the
 * cap and whether the section is on.
 *
 * Three rules of the domain are honoured here and nowhere else, because `encodeCase` refuses a case
 * that breaks them: only the devices `eligibleDevicesFor` offers can be chosen (D131), the list
 * never holds the same goal twice (`encodeCase` would write it twice, which says nothing) and the
 * cap of the mission cuts the list at `max` (D128). The device of a goal is named by its id, as
 * every goal of the domain is, and the codec is the one that turns it into an index (D128).
 */
export interface MissionBuilderProps {
  /** The title of the section, which is also its accessible name. */
  title: string;
  /** The line under the title: what the list is for. */
  hint: string;
  /** The goals built so far, in the order they will be read. */
  goals: MissionGoal[];
  /** How many goals the list admits (D128): twelve, or six for the goals of «buen diseño». */
  max: number;
  lab: Lab;
  /**
   * The devices the teacher fixed (S139): a goal that only the tomas de pared refuse is impossible
   * when every device involved is one of them, and only needs a move otherwise (D137).
   */
  lockedIds: string[];
  /**
   * The level on screen, which is the only thing that knows the name of a room (`roomName`, D120).
   * `null` in the free lab or in a case opened from a file: the warning then says «esa habitación».
   */
  levelId: LevelId | null;
  /**
   * True while the whole section is off: D133 exports the extras only on top of a real objective,
   * so with no objective of the mission the goals of «buen diseño» are built nowhere.
   */
  disabled?: boolean;
  onChange: (goals: MissionGoal[]) => void;
}

/** What the controls of the builder hold while a goal has not been added yet. */
interface Draft {
  kind: MissionGoalKind;
  deviceId: string;
  band: WifiBand;
  name: string;
  placedDeviceKind: PlacedDeviceKind;
  roomId: string;
  via: PlacedVia;
  count: string;
}

const DEFAULT_BAND: WifiBand = '2.4';
const DEFAULT_PLACED_DEVICE_KIND: PlacedDeviceKind = 'laptop';
const DEFAULT_PLACED_VIA: PlacedVia = 'online';
const DEFAULT_PLACED_COUNT = '1';

export function MissionBuilder({
  title,
  hint,
  goals,
  max,
  lab,
  lockedIds,
  levelId,
  disabled = false,
  onChange,
}: MissionBuilderProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<Draft>(() => draftFor('online', lab, DEFAULT_BAND));

  const rooms = roomsOf(lab);
  /**
   * D145: the placement goal only exists in a lab with a plan and rooms, so the builder offers its
   * kind only there and never lists it in the classic challenges, the free lab or the example.
   */
  const placedAvailable = lab.plan !== undefined && rooms.length > 0;
  const kinds: readonly MissionGoalKind[] = placedAvailable
    ? [...MISSION_GOAL_KINDS, 'placed']
    : MISSION_GOAL_KINDS;
  const kind: MissionGoalKind = draft.kind === 'placed' && !placedAvailable ? 'online' : draft.kind;
  const isPlaced = kind === 'placed';
  const placedRoom = isPlaced
    ? (rooms.find((candidate) => candidate.id === draft.roomId) ?? rooms[0] ?? null)
    : null;

  /**
   * The devices the kind of the draft accepts (D131), and the one the select is really on: a device
   * that left the lab — or that the teacher switched to a kind it cannot answer — falls back to the
   * first one the kind offers, so the form never shows a device it cannot add.
   */
  const eligible = isPlaced ? [] : eligibleDevicesFor(kind, lab);
  const device = eligible.find((candidate) => candidate.id === draft.deviceId) ?? eligible[0] ?? null;
  const goal =
    kind === 'placed'
      ? placedGoalOf(draft, placedRoom?.id ?? null)
      : device === null
        ? null
        : goalOf(kind, draft, device.id);
  const duplicate = goal !== null && goals.some((existing) => sameMissionGoal(existing, goal));
  const full = goals.length >= max;
  const missingName = kind === 'device-named' && draft.name.trim() === '';
  const blocked = disabled || goal === null || full || duplicate || missingName;

  const titleId = useId();
  const kindId = useId();
  const deviceId = useId();
  const bandId = useId();
  const nameId = useId();
  const placedKindId = useId();
  const roomSelectId = useId();
  const viaId = useId();
  const countId = useId();
  /**
   * The id of the warning of each goal (S142, D137). One prefix and the position of the goal: the
   * list is rebuilt on every change, so a hook per row is not an option, and the tie has to be
   * unique across the two builders of the dialog.
   */
  const warningPrefix = useId();

  /** A new kind resets the device to the first one that accepts it, and the name to its own (D131). */
  function chooseKind(next: MissionGoalKind): void {
    setDraft(draftFor(next, lab, draft.band));
  }

  /** R3-001: a condition the chosen client kind cannot use is never left in the draft. */
  function choosePlacedDeviceKind(next: PlacedDeviceKind): void {
    setDraft((current) => ({
      ...current,
      placedDeviceKind: next,
      via: placedViaSupported(next, current.via)
        ? current.via
        : (PLACED_VIAS.find((via) => placedViaSupported(next, via)) ?? current.via),
    }));
  }

  /** Choosing another device rewrites the name of a naming goal with the one it has now (D133). */
  function chooseDevice(id: string): void {
    setDraft((current) => ({
      ...current,
      deviceId: id,
      name: lab.devices.find((candidate) => candidate.id === id)?.name ?? '',
    }));
  }

  function add(): void {
    if (goal === null || blocked) return;
    onChange([...goals, goal]);
  }

  return (
    <section className="mission-builder" aria-labelledby={titleId}>
      <h3 className="mission-builder__title" id={titleId}>
        {title}
      </h3>
      <p className="mission-builder__hint">{hint}</p>

      <div className="mission-builder__form">
        <label className="field mission-builder__field" htmlFor={kindId}>
          <span className="field__label">{t('mission.fieldKind')}</span>
          <select
            id={kindId}
            className="field__input"
            value={kind}
            disabled={disabled}
            onChange={(event) => chooseKind(event.target.value as MissionGoalKind)}
          >
            {kinds.map((candidate) => (
              <option key={candidate} value={candidate}>
                {t(`mission.kind.${candidate}`)}
              </option>
            ))}
          </select>
        </label>

        {kind === 'placed' ? (
          <>
            {/* D145: the four controls of a placement goal — device kind, room, condition, count. */}
            <label className="field mission-builder__field" htmlFor={placedKindId}>
              <span className="field__label">{t('mission.fieldDeviceKind')}</span>
              <select
                id={placedKindId}
                className="field__input"
                value={draft.placedDeviceKind}
                disabled={disabled}
                onChange={(event) =>
                  choosePlacedDeviceKind(event.target.value as PlacedDeviceKind)
                }
              >
                {PLACED_DEVICE_KINDS.map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {t(`kind.${candidate}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="field mission-builder__field" htmlFor={roomSelectId}>
              <span className="field__label">{t('mission.fieldRoom')}</span>
              <select
                id={roomSelectId}
                className="field__input"
                value={placedRoom?.id ?? ''}
                disabled={disabled || rooms.length === 0}
                onChange={(event) => setDraft({ ...draft, roomId: event.target.value })}
              >
                {rooms.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {roomName(t, levelId, candidate.id, lab.plan ?? null)}
                  </option>
                ))}
              </select>
            </label>

            <label className="field mission-builder__field" htmlFor={viaId}>
              <span className="field__label">{t('mission.fieldVia')}</span>
              <select
                id={viaId}
                className="field__input"
                value={draft.via}
                disabled={disabled}
                onChange={(event) => setDraft({ ...draft, via: event.target.value as PlacedVia })}
              >
                {PLACED_VIAS.filter((candidate) =>
                  placedViaSupported(draft.placedDeviceKind, candidate),
                ).map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {t(`mission.via.${candidate}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="field mission-builder__field" htmlFor={countId}>
              <span className="field__label">{t('mission.fieldCount')}</span>
              <input
                id={countId}
                className="field__input"
                type="number"
                min={MIN_PLACED_COUNT}
                max={MAX_PLACED_COUNT}
                step={1}
                value={draft.count}
                disabled={disabled}
                onChange={(event) =>
                  setDraft({ ...draft, count: readPlacedCount(event.target.value) })
                }
              />
            </label>
          </>
        ) : (
          <label className="field mission-builder__field" htmlFor={deviceId}>
            <span className="field__label">{t('mission.fieldDevice')}</span>
            <select
              id={deviceId}
              className="field__input"
              value={device?.id ?? ''}
              disabled={disabled || eligible.length === 0}
              onChange={(event) => chooseDevice(event.target.value)}
            >
              {eligible.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* The extra datum of the kind (D131): the band of a WiFi goal, the name of a naming one. */}
        {draft.kind === 'band-is' ? (
          <label className="field mission-builder__field" htmlFor={bandId}>
            <span className="field__label">{t('mission.fieldBand')}</span>
            <select
              id={bandId}
              className="field__input"
              value={draft.band}
              disabled={disabled}
              onChange={(event) =>
                setDraft({ ...draft, band: event.target.value === '5' ? '5' : '2.4' })
              }
            >
              <option value="2.4">{t('band.24')}</option>
              <option value="5">{t('band.5')}</option>
            </select>
          </label>
        ) : null}

        {draft.kind === 'device-named' ? (
          <label className="field mission-builder__field" htmlFor={nameId}>
            <span className="field__label">{t('mission.fieldName')}</span>
            <input
              id={nameId}
              className="field__input"
              type="text"
              maxLength={MAX_NAME_LENGTH}
              value={draft.name}
              disabled={disabled}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </label>
        ) : null}

        <button
          type="button"
          className="button mission-builder__add"
          disabled={blocked}
          onClick={add}
        >
          {/* The «+» of the accepted preview of S137 is decoration: the name of the button is
              «Añadir», which is what a screen reader reads and what the tests click. */}
          <span aria-hidden="true">+ </span>
          {t('mission.add')}
        </button>
      </div>

      {/* Why the button is off, when the reason is not the cap: the cap has its own line below. */}
      {kind !== 'placed' && eligible.length === 0 ? (
        <p className="mission-builder__note">{t('mission.noEligible')}</p>
      ) : duplicate ? (
        <p className="mission-builder__note">{t('mission.duplicate')}</p>
      ) : null}

      <p className="mission-builder__cap">{t('mission.cap', { max })}</p>

      <ul className="goals__list mission-builder__list">
        {goals.map((built, index) => {
          const sentence = goalSentence(t, built, lab);
          // S142 y D137: lo que la regla de las tomas de pared dice de este objetivo, con el nombre
          // de la habitación que falla. Nunca bloquea la exportación: es solo un aviso.
          const feasibility = goalFeasibility(built, lab, lockedIds);
          const warningId = `${warningPrefix}-${index}`;
          return (
            <li
              className="goals__item mission-builder__item"
              key={`${index}-${built.kind === 'placed' ? 'placed' : built.deviceId}`}
              aria-describedby={feasibility.status === 'ok' ? undefined : warningId}
            >
              <div className="mission-builder__goal">
                <span className="goals__text">{sentence}</span>
                {feasibility.status === 'ok' ? null : (
                  <p className="mission-builder__warning" id={warningId} role="note">
                    {feasibility.status === 'needs-move'
                      ? t('mission.needsMove', {
                          room: roomName(t, levelId, feasibility.room, lab.plan ?? null),
                        })
                      : 'room' in feasibility
                        ? t('mission.impossible', {
                            room: roomName(t, levelId, feasibility.room, lab.plan ?? null),
                          })
                        : t('mission.impossibleVia')}
                  </p>
                )}
              </div>
              {/* The sentence is the accessible name because two goals can share the word
                  «Quitar» and a screen reader has to know which one it removes (D133). */}
              <button
                type="button"
                className="button mission-builder__remove"
                aria-label={`${t('mission.remove')} — ${sentence}`}
                onClick={() => onChange(goals.filter((_, position) => position !== index))}
              >
                {t('mission.remove')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The draft of a kind: the first device it accepts, the name that device has right now, and the
 * defaults of a placement goal — the first room, «llega a Internet» and one device (D145).
 */
function draftFor(kind: MissionGoalKind, lab: Lab, band: WifiBand): Draft {
  const device = eligibleDevicesFor(kind, lab)[0];
  return {
    kind,
    deviceId: device?.id ?? '',
    band,
    name: device?.name ?? '',
    placedDeviceKind: DEFAULT_PLACED_DEVICE_KIND,
    roomId: roomsOf(lab)[0]?.id ?? '',
    via: DEFAULT_PLACED_VIA,
    count: DEFAULT_PLACED_COUNT,
  };
}

/** The placement goal the draft describes, or `null` while its room or count is missing (D145). */
function placedGoalOf(draft: Draft, roomId: string | null): MissionGoal | null {
  if (roomId === null) return null;
  if (!placedViaSupported(draft.placedDeviceKind, draft.via)) return null;
  const count = placedCountOf(draft.count);
  if (count === null) return null;
  return { kind: 'placed', deviceKind: draft.placedDeviceKind, roomId, via: draft.via, count };
}

/** The count of a placement goal, or `null` outside the range of one to nine (D145). */
function placedCountOf(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < MIN_PLACED_COUNT || value > MAX_PLACED_COUNT) return null;
  return value;
}

/** The count as its input holds it: digits only and never outside the range of one to nine. */
function readPlacedCount(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
  if (digits === '') return '';
  return String(Math.min(Math.max(Number(digits), MIN_PLACED_COUNT), MAX_PLACED_COUNT));
}

/** The goal the draft describes, with only the datum its kind asks for (D128). */
function goalOf(kind: MissionBuilderGoalKind, draft: Draft, deviceId: string): MissionGoal {
  switch (kind) {
    case 'band-is':
      return { kind: 'band-is', deviceId, band: draft.band };
    case 'device-named':
      return { kind: 'device-named', deviceId, name: draft.name.trim() };
    case 'online':
    case 'manual-online':
    case 'wired-online':
      return { kind, deviceId };
  }
}

/**
 * Whether two goals ask for exactly the same thing. The list never holds it twice: a repeated goal
 * says nothing a student could do twice, and `encodeCase` would write it out without a word. D145:
 * two placement goals with the same device kind, room and via are the same goal, whatever the count.
 */
export function sameMissionGoal(one: MissionGoal, other: MissionGoal): boolean {
  if (one.kind !== other.kind) return false;
  if (one.kind === 'placed') {
    return (
      other.kind === 'placed' &&
      one.deviceKind === other.deviceKind &&
      one.roomId === other.roomId &&
      one.via === other.via
    );
  }
  if (other.kind === 'placed' || one.deviceId !== other.deviceId) return false;
  if (one.kind === 'band-is' && other.kind === 'band-is') return one.band === other.band;
  if (one.kind === 'device-named' && other.kind === 'device-named') return one.name === other.name;
  return true;
}
