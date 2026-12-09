import type { Stars } from '../../domain/levels';
import { useI18n } from '../../i18n/LanguageProvider';

/** The three symbols of a rating, filled up to the stars earned (S112, D94). */
export function starsSymbols(stars: Stars): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

export interface StarsMarkProps {
  stars: Stars;
}

/**
 * The rating of a project: the three symbols and, next to them, the same answer in words
 * («2 de 3 estrellas» / "2 of 3 stars"), in both languages (S112, D94).
 *
 * The symbols are hidden from assistive technology and the sentence is real text, not an
 * `aria-label` on a picture: the panel and the selector card write the same mark, and the words are
 * on screen — a shape alone is never the only channel, as with the state words of the goals (D58).
 */
export function StarsMark({ stars }: StarsMarkProps) {
  const { t } = useI18n();

  return (
    <span className="stars">
      <span className="stars__symbols" aria-hidden="true">
        {starsSymbols(stars)}
      </span>
      <span className="stars__text">{t('levels.starsLabel', { stars })}</span>
    </span>
  );
}
