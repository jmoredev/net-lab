import { useEffect, useId, useRef, useState } from 'react';
import type { Lab } from '../../domain/lab';
import {
  LEVEL_IDS,
  evaluateGoals,
  isLevelComplete,
  isProjectLevel,
  starsOf,
  type Goal,
  type Level,
  type MaterialLimit,
  type Stars,
} from '../../domain/levels';
import { useI18n } from '../../i18n/LanguageProvider';
import type { MessageKey, MessageParams, UiKey } from '../../i18n/types';
import type { LevelProgress } from '../levelProgress';
import { roomPhrase } from '../roomNames';
import { levelTextKey, difficultyBadgeClass, difficultyTextKey } from './LevelsDialog';
import { StarsMark } from './StarsMark';

/**
 * The catalogue sentence of one goal, with the name the device has right now (S69, S73, D71).
 *
 * Every kind resolves its own template: the two connectivity goals and the exact address name a
 * device, the router goal names a network and its range, the naming goal says the current name and
 * the one the level asks for, `stays-put` names every device it holds in place, `band-is` names
 * the device and the band, and `wifi-via` names the device and the emitter that serves it. A goal whose device is gone falls back to the unknown-device word, so a
 * broken level reads as a sentence and never as a crash.
 *
 * Exported for the mission panel of a teacher's case (D132): the goals of a mission are the goals of
 * a level, so they read with the same sentences and nothing of the level's panel changes for it.
 */
export function goalSentence(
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
    case 'placed':
      // D145: the device, the room and the condition, each in its own phrase of the catalogue.
      return t('levels.goalPlaced', {
        device: placedDevicePhrase(t, goal),
        room: roomPhrase(t, null, goal.roomId, lab.plan ?? null),
        condition: t(placedConditionKey(goal)),
      });
  }
}

/** The device of a placement goal, with its article or its count: «una Smart TV», «2 portátiles». */
function placedDevicePhrase(
  t: (key: MessageKey, params?: MessageParams) => string,
  goal: Extract<Goal, { kind: 'placed' }>,
): string {
  const number = goal.count === 1 ? 'one' : 'many';
  const key = `placed.device.${goal.deviceKind}.${number}` as UiKey;
  return t(key, goal.count === 1 ? undefined : { count: goal.count });
}

/** The condition of a placement goal, agreeing in gender and number in Spanish (D145). */
function placedConditionKey(goal: Extract<Goal, { kind: 'placed' }>): UiKey {
  const number = goal.count === 1 ? 'one' : 'many';
  if (goal.via === 'online') return `placed.via.online.${number}` as UiKey;
  const feminine = goal.deviceKind === 'tv' || goal.deviceKind === 'console' || goal.deviceKind === 'printer';
  return `placed.via.${goal.via}.${number}.${feminine ? 'f' : 'm'}` as UiKey;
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

/**
 * The material a house allows on top of what it hands over, as the sentence the student reads
 * (S112, D94): «Como mucho 1 switch y 1 repetidor» / "At most 1 switch and 1 repeater".
 *
 * Every case is stated, the zero of a kind included (R3-001): house 19 allows no switch and one
 * repeater, and its line reads «Sin switches y como mucho 1 repetidor» / "No switches and at most
 * 1 repeater" instead of dropping the zero, because D94 asks the line for how much material each
 * house admits. A house that allows none of either keeps its «Sin switches ni repetidores». The
 * conjunction is the one the catalogue already has for lists (D22).
 *
 * Exported with `goalSentence` for the mission panel (D132): the cap of a teacher's case is the cap
 * of a house, written with the same words.
 */
export function materialSentence(
  t: (key: MessageKey, params?: MessageParams) => string,
  limit: MaterialLimit,
): string {
  const switches = quantitySentence(t, limit.switch, 'levels.materialSwitchOne', 'levels.materialSwitches');
  const repeaters = quantitySentence(
    t,
    limit.repeater,
    'levels.materialRepeaterOne',
    'levels.materialRepeaters',
  );

  if (switches === null) {
    return repeaters === null
      ? t('levels.materialNone')
      : t('levels.materialWithoutSwitches', { material: repeaters });
  }
  if (repeaters === null) return t('levels.materialWithoutRepeaters', { material: switches });
  return t('levels.materialLine', { material: namesWithAnd(t, [switches, repeaters]) });
}

/**
 * The cap of one kind as its own phrase — «1 switch», «2 repetidores» — with its singular and its
 * plural, or `null` when the house allows none of that kind: the caller states that zero with the
 * words the catalogue has for it, so it is never silently left out of the sentence (R3-001).
 */
function quantitySentence(
  t: (key: MessageKey, params?: MessageParams) => string,
  count: number,
  one: MessageKey,
  many: MessageKey,
): string | null {
  if (count <= 0) return null;
  return count === 1 ? t(one) : t(many, { count });
}

/**
 * One goal of the level: a chip of a single line, with the sentence and the word of its state,
 * and the number of a step of the walk or without it. The goals of «buen diseño» have no number —
 * they are not a step the student has to take to finish the level (S111) — but they answer with
 * the same words the mandatory ones do, and with the same `data-met` the stylesheet and the tests
 * read (D58).
 *
 * D95 keeps every piece of the line the student already had (the step, the sentence and the state
 * word) and only changes where they sit: the chip is one row of the band, so four goals share a
 * row across the whole width instead of stacking four rows on the left half.
 *
 * Exported for the mission panel (D132), which draws the goals of a teacher's case with exactly
 * this line, so a goal reads the same in a level and in a mission.
 */
export function GoalLine({
  sentence,
  stateWord,
  met,
  tone,
  step,
}: {
  sentence: string;
  stateWord: string;
  met: boolean;
  tone: 'met' | 'now' | 'pending';
  step?: number;
}) {
  return (
    <li
      className={`goals__item goals__item--${tone}${step === undefined ? ' goals__item--design' : ''}`}
      // The colour is the student's state; this attribute is the same answer for CSS and for the
      // tests, which never have to read a style to know a goal is met.
      data-met={met ? 'true' : 'false'}
      // Green or red is invisible to a screen reader, so the line announces the state as a word
      // too, like the WiFi marks of the canvas carry theirs (S34, S69).
      aria-label={`${sentence} — ${stateWord}`}
    >
      {step === undefined ? null : (
        <span className="goals__step" aria-hidden="true">
          {step}
        </span>
      )}
      <span className="goals__text">{sentence}</span>
      <span className="goals__state">{stateWord}</span>
    </li>
  );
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
  /**
   * Called when a project earns more stars than the parent has stored for it (S112, D94). The
   * parent keeps the best mark, so this panel never reads nor writes the progress by itself.
   */
  onStars: (levelId: string, stars: Stars) => void;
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
export function GoalsPanel({
  level,
  lab,
  progress,
  onNext,
  onBackToLevels,
  onCompleted,
  onStars,
}: GoalsPanelProps) {
  const { t } = useI18n();
  const states = evaluateGoals(lab, level.goals);
  const complete = isLevelComplete(states);
  /**
   * D89: only the projects of «Proyectos» carry design goals and stars. The question is asked
   * through the domain's `isProjectLevel`, the same definition the saved progress uses to accept
   * a mark, so the band and the record cannot disagree about what a project is (R3-003). It is
   * what keeps a classic challenge's band exactly as it was: no section, no material line, no stars.
   */
  const isProject = isProjectLevel(level);
  /** The design goals answered fresh on every render, like the mandatory ones (S69, S111). */
  const designStates = isProject ? evaluateGoals(lab, level.designGoals ?? []) : [];
  /** How good the project is right now out of three (S112, D92). */
  const stars = isProject ? starsOf(level, lab) : 0;
  /** Everything the second star asks for is done: what is left for the third is the material. */
  const designMet = designStates.every((state) => state.met);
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

  /**
   * D95: the two folds of the panel. Both are the state of the visit and never of the progress
   * (S66): the brief opens on entering a level and closes on request, and folding the panel is
   * not remembered either. Entering another level opens the brief and unfolds the panel again,
   * and that is done on the render that lands on the new level — the id of the level the state
   * belongs to travels next to the state — so no frame shows a new level closed.
   */
  const [briefOpen, setBriefOpen] = useState(true);
  const [folded, setFolded] = useState(false);
  const [shownLevelId, setShownLevelId] = useState(level.id);
  if (shownLevelId !== level.id) {
    setShownLevelId(level.id);
    setBriefOpen(true);
    setFolded(false);
  }
  /** The two regions the buttons announce, each with an id of its own (D95). */
  const briefId = useId();
  const bodyId = useId();
  /** How many mandatory goals are already done, which is the chip of the header (D95). */
  const done = states.filter((state) => state.met).length;

  useEffect(() => {
    if (!complete || reported.current === level.id) return;
    reported.current = level.id;
    onCompleted(level.id);
  }, [complete, level.id, onCompleted]);

  /**
   * D94: the best mark of a project is raised as soon as the lab on screen earns more stars than
   * the stored one, and never lowered. The panel does not keep the record — the parent stores it,
   * as it stores every other mark of the progress — and the guard means a re-render of an equal or
   * smaller rating writes nothing (S66).
   */
  useEffect(() => {
    if (!isProject || stars === 0) return;
    if (stars <= (progress.mejores?.[level.id] ?? 0)) return;
    onStars(level.id, stars);
  }, [isProject, stars, level.id, progress, onStars]);

  return (
    <section className="goals" aria-label={t('levels.panelTitle')}>
      {/* D95: one row carries everything the student reads at a glance — the title, the tier,
          the project tag, the progress of the mandatory goals, the stars and the two folds — so
          the height it does not take is height the canvas gets. */}
      <div className="goals__header">
        <h2 className="goals__title">{t(levelTextKey(level.id, 'title'))}</h2>
        {/* The same badge as the selector card, next to the title (S75). It is a sibling of
            the heading and not part of it, so the title reads as the title alone. */}
        <span className={difficultyBadgeClass(level.difficulty)}>
          {t(difficultyTextKey(level.difficulty))}
        </span>
        {/* D88: a house says it is a project, next to the tier it declares. */}
        {isProject ? <span className="goals__project">{t('levels.projectTag')}</span> : null}
        {/* D95: how many of the mandatory goals are done: «2/4 objetivos» / "2/4 goals". */}
        <p className="goals__progress">{t('levels.progress', { done, total: states.length })}</p>
        {/* D94: the stars of the moment, symbol and text, never a symbol alone. D89: only the
            projects have them, and they stay in the row when the panel folds. */}
        {isProject ? <StarsMark stars={stars} /> : null}
        <div className="goals__tools">
          {/* R2-001 and R3-002: folding unmounts the body, and with it the disclosure the brief
              button names. The button goes away with it, so no control ever announces a region
              that is not on screen; unfolding brings it back with the state the student left it
              in, because `briefOpen` is not touched by the fold (D95). */}
          {folded ? null : (
            <button
              type="button"
              className="goals__toggle"
              aria-expanded={briefOpen}
              aria-controls={briefId}
              onClick={() => setBriefOpen((open) => !open)}
            >
              {t(briefOpen ? 'levels.hideBrief' : 'levels.showBrief')}
            </button>
          )}
          <button
            type="button"
            className="goals__toggle"
            aria-expanded={!folded}
            aria-controls={bodyId}
            onClick={() => setFolded((isFolded) => !isFolded)}
          >
            {t(folded ? 'levels.expand' : 'levels.collapse')}
          </button>
        </div>
      </div>

      {/* The body of the panel: everything under the header, which «Plegar» folds away. The
          wrapper is always here, so the button that controls it always names a real element,
          and its children are `:empty` while they hold nothing, so a folded panel has no line
          left on screen. */}
      <div className="goals__body" id={bodyId}>
        {folded ? null : (
          <>
            {/* S71 and D58: the brief of the level and what it practises, behind «Ver
                enunciado». It opens on entering a level and is never stored (D95). */}
            <div className="goals__disclosure" id={briefId}>
              {briefOpen ? (
                <>
                  <p className="goals__brief">{t(levelTextKey(level.id, 'brief'))}</p>
                  <p className="goals__learn">
                    {t('levels.learnLine', { text: t(levelTextKey(level.id, 'learn')) })}
                  </p>
                </>
              ) : null}
            </div>

            {/* D95: the chips of the level and, in a project, the «Buen diseño» ones with the
                material line, side by side on the whole width instead of stacked on the left
                half. Each zone wraps on its own, so no row leaves the right half empty. */}
            <div className="goals__area">
              <ol className="goals__list">
                {states.map((state, index) => {
                  // The name is the one the lab shows now: renaming a device renames the goal (S69),
                  // and a goal that names several devices — `stays-put` — names each of them as it is.
                  const sentence = goalSentence(t, state.goal, lab);
                  // The word of the state is text on screen, and the same word is what the goal
                  // chip announces: colour alone is not an answer for the eye or for a reader (D58).
                  const stateWord = state.met
                    ? t('levels.goalMet')
                    : index === firstPending
                      ? t('levels.goalNow')
                      : t('levels.goalPending');
                  const tone = state.met ? 'met' : index === firstPending ? 'now' : 'pending';
                  return (
                    // The goals are data with a fixed order: the index is their identity in the list.
                    <GoalLine
                      key={index}
                      sentence={sentence}
                      stateWord={stateWord}
                      met={state.met}
                      tone={tone}
                      // The number is what makes the goals a walk; the word says where it starts.
                      step={index + 1}
                    />
                  );
                })}
              </ol>

              {/* S111 and D94: the design goals, apart and marked optional. They never block the
                  level; they are the second star, and the material line of the third lives in the
                  same zone, under the same small title (D95). */}
              {isProject ? (
                <section className="goals__design" aria-label={t('levels.designTitle')}>
                  <div className="goals__design-heading">
                    <h3 className="goals__subtitle">{t('levels.designTitle')}</h3>
                    <span className="goals__optional">{t('levels.designOptional')}</span>
                  </div>
                  <ul className="goals__list goals__list--design">
                    {designStates.map((state, index) => {
                      // No «Estás aquí» here: the student is never stuck on an optional goal, so
                      // the two words are «Conseguido» and «Pendiente».
                      const stateWord = state.met ? t('levels.goalMet') : t('levels.goalPending');
                      return (
                        <GoalLine
                          key={index}
                          sentence={goalSentence(t, state.goal, lab)}
                          stateWord={stateWord}
                          met={state.met}
                          tone={state.met ? 'met' : 'pending'}
                        />
                      );
                    })}
                  </ul>
                  {level.materialLimit === undefined ? null : (
                    <p className="goals__material">{materialSentence(t, level.materialLimit)}</p>
                  )}
                </section>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* R3-001: the news that the level is over, and the two ways out of it, live outside the
          foldable body. Folding hides the brief and the chips, never the answer to the level: a
          student who solves the last goal with the panel folded reads the banner, hears it
          announced by `role="status"` and can still go to the next level without unfolding
          (S69, D95). The banner never unfolds the panel nor reopens the brief by itself. */}
      {complete ? (
        <>
          <p className="goals__banner" role="status">
            {/* D94: a project says the stars it earned; a classic level keeps its word. */}
            {isProject
              ? t('levels.doneStars', { stars: t('levels.starsLabel', { stars }) })
              : t('levels.done')}
          </p>
          {/* Below three stars, what is missing for the next one: the design goals, or the
              material the house does not allow (S112). With three there is nothing left. */}
          {isProject && stars < 3 ? (
            <p className="goals__next-star">
              {designMet ? t('levels.nextStarMaterial') : t('levels.nextStarDesign')}
            </p>
          ) : null}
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
