import type { CaseMeta, Submission } from '../../domain/case';
import type { Lab } from '../../domain/lab';
import { evaluateGoals, isLevelComplete } from '../../domain/levels';
import { missionStars, type Mission } from '../../domain/mission';
import { useI18n } from '../../i18n/LanguageProvider';
import { CasePanel } from './CasePanel';
import { GoalLine, goalSentence, materialSentence } from './GoalsPanel';
import { StarsMark } from './StarsMark';

export interface MissionPanelProps {
  /** The brief the case carries, or `null` when the teacher wrote none (S51, D130). */
  meta: CaseMeta | null;
  /** The mission of the case on screen: the goals, the design goals, the cap and the locks (D128). */
  mission: Mission;
  /** The lab on screen: every render answers the goals against it, never against a cache (S69). */
  lab: Lab;
  /**
   * The ids of the devices the case handed over, which is what the material cap counts against
   * (D129): a switch the teacher gave away is not material the student brought.
   */
  startingIds: readonly string[];
  /** The student who handed this mission in, when it is a submission (S147, D142). */
  submission?: Submission | null;
}

/**
 * The panel of a teacher's mission (S140, D132): the brief of the case, its goals with the
 * sentences of the levels and their progress, the goals of «buen diseño» with the stars and the
 * line of material, and the notice of a mission well done.
 *
 * Nothing here is a second model. The goals are answered by `evaluateGoals`, the same function the
 * panel of a level uses; the stars come from `missionStars`, which is `starsFor` — the rating of a
 * project — over a mission; and the three pieces the panel draws are the pieces of `GoalsPanel`
 * (`CasePanel`, `goalSentence`, `GoalLine`, `materialSentence`), exported for this panel so the two
 * cannot say the same goal in two ways. A level's own DOM is untouched by that sharing (D132).
 *
 * The stars are the ones of the moment and are never stored (S141): a mission has no best mark, so
 * undoing a cable lowers the rating as it would in a house.
 */
export function MissionPanel({ meta, mission, lab, startingIds, submission = null }: MissionPanelProps) {
  const { t } = useI18n();

  /** The mandatory goals answered against the lab on screen, and the progress they give (S69). */
  const states = evaluateGoals(lab, mission.goals);
  const complete = isLevelComplete(states);
  const done = states.filter((state) => state.met).length;
  /** The first goal still pending is where the student stands, as in a level (D58). */
  const firstPending = states.findIndex((state) => !state.met);

  /** The goals of «buen diseño» and the rating of the moment (S139, D129). */
  const designStates = evaluateGoals(lab, mission.designGoals);
  const stars = missionStars(mission, lab, startingIds);
  /**
   * D132 and R3-002: the stars belong to the design of the mission — a design goal, a cap of
   * material, or both — as they belong to a project (D89). A mission that asks for neither starts
   * at one star and never changes it, so its panel says the notice without a rating instead of a
   * mark that means nothing. A mission that only caps the material does carry a rating: the cap is
   * what the third star is about (D129), so the mark and the notice with stars are shown.
   */
  const withStars = mission.designGoals.length > 0 || mission.materialLimit !== undefined;
  /** The design zone: the design goals, the cap of material, or both (S139). */
  const withDesign = withStars || mission.materialLimit !== undefined;

  return (
    <section className="goals" aria-label={t('mission.panelTitle')}>
      {/* The brief of the case: title, consigna and author, which are user data and never
          translated (S45, S62). */}
      {meta === null ? null : <CasePanel meta={meta} />}

      {/* S147: whose solution this is, which is user data like the author of the case. */}
      {submission === null ? null : (
        <p className="goals__submission">{t('submit.panelBy', { student: submission.student })}</p>
      )}

      {/* The row of the band: the progress of the mandatory goals and the rating, which stays in
          the row while the body is folded, exactly as in a level (D95). */}
      <div className="goals__header">
        <p className="goals__progress">{t('levels.progress', { done, total: states.length })}</p>
        {withStars ? <StarsMark stars={stars} /> : null}
      </div>

      <div className="goals__body">
        <div className="goals__area">
          <ol className="goals__list">
            {states.map((state, index) => {
              const sentence = goalSentence(t, state.goal, lab);
              const stateWord = state.met
                ? t('levels.goalMet')
                : index === firstPending
                  ? t('levels.goalNow')
                  : t('levels.goalPending');
              const tone = state.met ? 'met' : index === firstPending ? 'now' : 'pending';
              return (
                <GoalLine
                  key={index}
                  sentence={sentence}
                  stateWord={stateWord}
                  met={state.met}
                  tone={tone}
                  step={index + 1}
                />
              );
            })}
          </ol>

          {/* S139: the goals of «buen diseño» and the cap of material, apart and marked optional,
              with the same words a project uses (S111, S112, D94, D95). */}
          {withDesign ? (
            <section className="goals__design" aria-label={t('levels.designTitle')}>
              <div className="goals__design-heading">
                <h3 className="goals__subtitle">{t('levels.designTitle')}</h3>
                <span className="goals__optional">{t('levels.designOptional')}</span>
              </div>
              <ul className="goals__list goals__list--design">
                {designStates.map((state, index) => (
                  <GoalLine
                    key={index}
                    sentence={goalSentence(t, state.goal, lab)}
                    stateWord={state.met ? t('levels.goalMet') : t('levels.goalPending')}
                    met={state.met}
                    tone={state.met ? 'met' : 'pending'}
                  />
                ))}
              </ul>
              {mission.materialLimit === undefined ? null : (
                <p className="goals__material">{materialSentence(t, mission.materialLimit)}</p>
              )}
            </section>
          ) : null}
        </div>
      </div>

      {/* S140: the notice of a mission well done, outside the foldable body like the banner of a
          level (R3-001). With stars it says them, as a project does (D94, D132). */}
      {complete ? (
        <p className="goals__banner" role="status">
          {withStars
            ? t('mission.doneStars', { stars: t('levels.starsLabel', { stars }) })
            : t('mission.done')}
        </p>
      ) : null}
    </section>
  );
}
