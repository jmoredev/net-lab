import { useEffect, useRef } from 'react';
import type { Lab } from '../../domain/lab';
import { LEVEL_IDS, evaluateGoals, isLevelComplete, type Goal, type Level } from '../../domain/levels';
import { useI18n } from '../../i18n/LanguageProvider';
import type { MessageKey, MessageParams } from '../../i18n/types';
import type { LevelProgress } from '../levelProgress';
import { levelTextKey, difficultyBadgeClass, difficultyTextKey } from './LevelsDialog';

/**
 * The catalogue sentence of one goal, with the name the device has right now (S69, S73, D71).
 *
 * Every kind resolves its own template: the two connectivity goals and the exact address name a
 * device, the router goal names a network and its range, the naming goal says the current name and
 * the one the level asks for, `stays-put` names every device it holds in place, `band-is` names
 * the device and the band, and `wifi-via` names the device and the emitter that serves it. A goal whose device is gone falls back to the unknown-device word, so a
 * broken level reads as a sentence and never as a crash.
 */
function goalSentence(
  t: (key: MessageKey, params?: MessageParams) => string,
  goal: Goal,
  lab: Lab,
): string {
  const nameOf = (deviceId: string): string =>
    lab.devices.find((candidate) => candidate.id === deviceId)?.name ?? t('canvas.unknownDevice');

  switch (goal.kind) {
    case 'online':
      return t('levels.goalOnline', { name: nameOf(goal.deviceId) });
    case 'manual-online':
      return t('levels.goalManualOnline', { name: nameOf(goal.deviceId) });
    case 'address-is':
      return t('levels.goalAddressIs', {
        name: nameOf(goal.deviceId),
        ip: goal.ip,
        gateway: goal.gateway,
      });
    case 'router-network':
      return t('levels.goalRouterNetwork', {
        ip: goal.lanIp,
        start: goal.dhcpStart,
        end: goal.dhcpEnd,
      });
    case 'device-named':
      return t('levels.goalDeviceNamed', { name: nameOf(goal.deviceId), target: goal.name });
    case 'stays-put':
      return t('levels.goalStaysPut', { names: namesWithAnd(t, goal.devices.map((held) => nameOf(held.deviceId))) });
    case 'band-is':
      // D77: the band is one of the two words the catalogue already has for the circles (D69), so
      // Spanish reads «5 GHz» and «2,4 GHz» and English reads its own two.
      return t('levels.goalBandIs', {
        name: nameOf(goal.deviceId),
        band: t(goal.band === '5' ? 'band.5' : 'band.24'),
      });
    case 'wifi-via':
      // D82: both ends are devices, so both read their name as it is right now.
      return t('levels.goalWifiVia', { name: nameOf(goal.deviceId), emitter: nameOf(goal.emitterId) });
    case 'wired-online':
      // D90: the design goal of «por cable», with the name the device has right now.
      return t('levels.goalWiredOnline', { name: nameOf(goal.deviceId) });
  }
}

/**
 * The names of a `stays-put` goal, joined the way the language on screen writes a list (D22):
 * the conjunction is a catalogue key, never a literal in the component, so Spanish reads «Router
 * y Móvil-1» and English reads «Router and Smartphone-1».
 */
function namesWithAnd(
  t: (key: MessageKey, params?: MessageParams) => string,
  names: string[],
): string {
  return names.reduce((joined, name) =>
    joined === '' ? name : t('levels.namesJoin', { names: joined, next: name }),
  '');
}

export interface GoalsPanelProps {
  level: Level;
  /** The lab on screen: every render answers the goals against it, never against a cache (S69). */
  lab: Lab;
  /**
   * `superados` and `ultimo`: the walk is over only when every one of the twenty levels is
   * completed, and that is a question about the progress, not about standing on the last one
   * (R3-001).
   */
  progress: LevelProgress;
  /** How to enter the next level, or `null` on the last one, which offers going back (S69). */
  onNext: (() => void) | null;
  onBackToLevels: () => void;
  /** Called once per visit when every goal is met, so the parent stores the completion (S69). */
  onCompleted: (levelId: string) => void;
}

/**
 * The live goals panel (S69): the band of the level on screen, with the consigna it declares
 * (S75), the steps numbered with the word of their state (D58), and the banner of a level well
 * done.
 *
 * The goals are derived from the lab of the moment on every render, which is what makes the
 * panel live: a cable, a manual address or a WiFi association changes the answer, and nothing
 * stale survives a change. The completion is reported once per visit — the ref below is the
 * guard, so a re-render of an already completed level saves nothing.
 *
 * Leaving the level never touches the lab: both actions are navigation, and the editor below
 * stays exactly as the student left it (S70).
 */
export function GoalsPanel({ level, lab, progress, onNext, onBackToLevels, onCompleted }: GoalsPanelProps) {
  const { t } = useI18n();
  const states = evaluateGoals(lab, level.goals);
  const complete = isLevelComplete(states);
  /**
   * The first goal still pending is where the student stands, and the band says so in words
   * (D58): the colour is reinforcement, never the only channel. `-1` when everything is done.
   */
  const firstPending = states.findIndex((state) => !state.met);
  /** The level already reported as completed in this visit: a re-render does not report it twice. */
  const reported = useRef<string | null>(null);
  /**
   * The sentence «lo has completado todo» is about the seventeen levels, never about being on the
   * sixteenth: the free jump of S67 lets a student land on the last level with sixteen still
   * pending, and S69 marks each level on its own. So it needs every id of the walk in `superados`,
   * and those ids do not depend on the language the levels are built in (D44).
   */
  const allLevelsCompleted = LEVEL_IDS.every((id) => progress.superados.includes(id));

  useEffect(() => {
    if (!complete || reported.current === level.id) return;
    reported.current = level.id;
    onCompleted(level.id);
  }, [complete, level.id, onCompleted]);

  return (
    <section className="goals" aria-label={t('levels.panelTitle')}>
      <div className="goals__heading">
        <h2 className="goals__title">{t(levelTextKey(level.id, 'title'))}</h2>
        {/* The same badge as the selector card, next to the title (S75). It is a sibling of
            the heading and not part of it, so the title reads as the title alone. */}
        <span className={difficultyBadgeClass(level.difficulty)}>
          {t(difficultyTextKey(level.difficulty))}
        </span>
      </div>
      <p className="goals__brief">{t(levelTextKey(level.id, 'brief'))}</p>
      {/* D58: what this level practises, in one line, in the band and in its card. */}
      <p className="goals__learn">
        {t('levels.learnLine', { text: t(levelTextKey(level.id, 'learn')) })}
      </p>

      <h3 className="goals__subtitle">{t('levels.panelTitle')}</h3>
      <ol className="goals__list">
        {states.map((state, index) => {
          // The name is the one the lab shows now: renaming a device renames the goal (S69), and
          // a goal that names several devices — `stays-put` — names each of them just as it is.
          const sentence = goalSentence(t, state.goal, lab);          // The word of the state is text on screen, and the same word is what the goal line
          // announces: colour alone is not an answer for the eye or for a screen reader (D58).
          const stateWord = state.met
            ? t('levels.goalMet')
            : index === firstPending
              ? t('levels.goalNow')
              : t('levels.goalPending');
          const tone = state.met ? 'met' : index === firstPending ? 'now' : 'pending';
          return (
            <li
              // The goals are data with a fixed order: the index is their identity in the list.
              key={index}
              className={`goals__item goals__item--${tone}`}
              // The colour is the student's state; this attribute is the same answer for CSS
              // and for the tests, which never have to read a style to know a goal is met.
              data-met={state.met ? 'true' : 'false'}
              // Green or red is invisible to a screen reader, so the line announces the state
              // as a word too, like the WiFi marks of the canvas carry theirs (S34, S69).
              aria-label={`${sentence} — ${stateWord}`}
            >
              {/* The number is what makes the goals a walk; the word says where it starts. */}
              <span className="goals__step" aria-hidden="true">
                {index + 1}
              </span>
              <span className="goals__text">{sentence}</span>
              <span className="goals__state">{stateWord}</span>
            </li>
          );
        })}
      </ol>

      {complete ? (
        <>
          <p className="goals__banner" role="status">
            {t('levels.done')}
          </p>
          <div className="goals__actions">
            {onNext === null ? (
              <>
                {allLevelsCompleted ? (
                  <p className="goals__finished">{t('levels.finishedAll')}</p>
                ) : null}
                <button type="button" className="button" onClick={onBackToLevels}>
                  {t('levels.backToLevels')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="button" onClick={onNext}>
                  {t('levels.next')}
                </button>
                <button type="button" className="button" onClick={onBackToLevels}>
                  {t('levels.backToLevels')}
                </button>
              </>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
