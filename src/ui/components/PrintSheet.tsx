import type { CaseMeta } from '../../domain/case';
import type { Lab } from '../../domain/lab';
import type { Level, LevelId, MaterialLimit } from '../../domain/levels';
import type { Mission } from '../../domain/mission';
import type { Goal } from '../../domain/levels';
import { useI18n } from '../../i18n/LanguageProvider';
import type { MessageKey, MessageParams } from '../../i18n/types';
import { floorPlanOf } from '../floorPlans';
import { goalSentence, materialSentence } from './GoalsPanel';
import { difficultyBadgeClass, difficultyTextKey, levelTextKey } from './LevelsDialog';

export interface PrintSheetProps {
  /** The active level, when a level is on screen (D148). */
  level?: Level | null;
  /** The brief of a case, when a case is on screen. */
  meta?: CaseMeta | null;
  /** The mission of a case, when it carries one. */
  mission?: Mission | null;
  /** The lab of the moment: the sentences name its devices as they are now. */
  lab: Lab;
  /**
   * The level whose floor plan names the rooms of the house (D148). It is the active level for
   * now; `Lab.plan` (D144) will extend `namedRooms` below when it arrives.
   */
  levelId?: LevelId | null;
}

type Translate = (key: MessageKey, params?: MessageParams) => string;

/**
 * The rooms of the house, named for the sheet (D148).
 *
 * The room source lives in this one function: today it is the plan of the active level, read
 * through `floorPlanOf`, and the lab has to carry the rooms of that house. When the lab owns
 * its own `plan` (D144), only this function changes.
 */
function namedRooms(t: Translate, lab: Lab, levelId: LevelId | null): string[] {
  if ((lab.rooms?.length ?? 0) === 0) return [];
  const plan = levelId === null ? undefined : floorPlanOf(levelId);
  if (plan === undefined) return [];

  const names: string[] = [];
  for (const room of plan.rooms) {
    const name = t(room.name);
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** One section of «Buen diseño (opcional)»: its goals and, when declared, the material line. */
function designOf(
  level: Level | null,
  mission: Mission | null,
): { goals: Goal[]; materialLimit?: MaterialLimit } {
  if (level !== null) {
    return {
      goals: level.designGoals ?? [],
      ...(level.materialLimit === undefined ? {} : { materialLimit: level.materialLimit }),
    };
  }
  if (mission === null) return { goals: [] };
  return {
    goals: mission.designGoals,
    ...(mission.materialLimit === undefined ? {} : { materialLimit: mission.materialLimit }),
  };
}

/**
 * The print-only sheet of a statement (S152, D148): the title, the badge or «Proyecto», the
 * author of a case, the brief or consigna, «Qué vas a practicar», the numbered goals with the
 * sentences of the panel, «Buen diseño (opcional)», the material line and the rooms of the house.
 *
 * It is hidden on screen by the stylesheet and only shown under `@media print`, where every other
 * part of the app is hidden. Nothing here is a second model: the goals and the cap read the same
 * `goalSentence` and `materialSentence` the panels use.
 */
export function PrintSheet({
  level = null,
  meta = null,
  mission = null,
  lab,
  levelId = null,
}: PrintSheetProps) {
  const { t } = useI18n();

  const isLevel = level !== null;
  const title = isLevel
    ? t(levelTextKey(level.id, 'title'))
    : meta === null
      ? null
      : meta.titulo.trim() !== ''
        ? meta.titulo
        : t('case.untitled');
  const brief = isLevel
    ? t(levelTextKey(level.id, 'brief'))
    : meta !== null && meta.consigna.trim() !== ''
      ? meta.consigna
      : null;
  const author = !isLevel && meta !== null && meta.autor.trim() !== '' ? meta.autor : null;
  const learn = isLevel
    ? t('levels.learnLine', { text: t(levelTextKey(level.id, 'learn')) })
    : null;
  const goals = level !== null ? level.goals : (mission?.goals ?? []);
  const design = designOf(level, mission);
  const roomNames = namedRooms(t, lab, level?.id ?? levelId);
  const showDesign = design.goals.length > 0 || design.materialLimit !== undefined;

  return (
    <section className="print-sheet" aria-label={t('print.sheetLabel')}>
      <header className="print-sheet__header">
        {title === null ? null : <h1 className="print-sheet__title">{title}</h1>}
        {level === null ? null : (
          <p className="print-sheet__meta">
            <span className={difficultyBadgeClass(level.difficulty)}>
              {t(difficultyTextKey(level.difficulty))}
            </span>
            {level.category === 'project' ? (
              <span className="print-sheet__project">{t('levels.projectTag')}</span>
            ) : null}
          </p>
        )}
        {author === null ? null : (
          <p className="print-sheet__author">{t('case.by', { author })}</p>
        )}
      </header>

      {brief === null ? null : <p className="print-sheet__brief">{brief}</p>}
      {learn === null ? null : <p className="print-sheet__learn">{learn}</p>}

      {goals.length === 0 ? null : (
        <ol className="print-sheet__goals">
          {goals.map((goal, index) => (
            <li key={index}>{goalSentence(t, goal, lab)}</li>
          ))}
        </ol>
      )}

      {!showDesign ? null : (
        <section className="print-sheet__design" aria-label={t('mission.designTitle')}>
          <h2 className="print-sheet__subtitle">{t('mission.designTitle')}</h2>
          {design.goals.length === 0 ? null : (
            <ul className="print-sheet__design-goals">
              {design.goals.map((goal, index) => (
                <li key={index}>{goalSentence(t, goal, lab)}</li>
              ))}
            </ul>
          )}
          {design.materialLimit === undefined ? null : (
            <p className="print-sheet__material">
              {materialSentence(t, design.materialLimit)}
            </p>
          )}
        </section>
      )}

      {roomNames.length === 0 ? null : (
        <section className="print-sheet__rooms" aria-label={t('print.roomsTitle')}>
          <h2 className="print-sheet__subtitle">{t('print.roomsTitle')}</h2>
          <ul className="print-sheet__room-list">
            {roomNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
