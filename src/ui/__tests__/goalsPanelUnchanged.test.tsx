// @vitest-environment jsdom
/**
 * D132 and S141: the panel of a level does not change.
 *
 * T2 shares the pieces of `GoalsPanel` — `goalSentence`, `GoalLine`, `materialSentence` — with the
 * mission panel of a teacher's case, and adds nothing to what a level renders. This test pins that:
 * the five panels below (level 1, level 10, the three houses 18, 19 and 22) are hashed exactly as
 * they were rendered by the tree of base `40b2217` — the commit before T2 — and the fingerprints
 * were captured from that tree with the differential script of the task, in both languages, with the
 * current language of the app and the start lab of each level.
 *
 * A fingerprint and not a whole document: the same check, one line per level, and a failure prints
 * the HTML that no longer matches, so whoever breaks it reads the panel and not a diff of 400 lines.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { levelsIn } from '../../domain/levels';
import { deviceNames } from '../../i18n';
import { LANG_STORAGE_KEY } from '../../i18n/storage';
import { LanguageProvider } from '../../i18n/LanguageProvider';
import type { Lang } from '../../i18n/types';
import { GoalsPanel } from '../components/GoalsPanel';
import { emptyLevelProgress } from '../levelProgress';

/**
 * The panels of base `40b2217`, read from the tree before T2 and hashed with `fingerprint` below:
 * key `levelId/language`, value the FNV-1a of the `innerHTML` of the panel.
 */
const FINGERPRINTS: Record<string, string> = {
  'enchufa-portatil/es': 'f22927b4',
  'el-aula-rotulada/es': 'fcb93e44',
  'el-piso-de-estudiantes/es': '3f355b81',
  'la-casa-familiar/es': 'a439d398',
  'el-piso-compartido/es': 'e7e508ab',
  'enchufa-portatil/en': 'e28254ed',
  'el-aula-rotulada/en': 'd920801f',
  'el-piso-de-estudiantes/en': '992eb9c8',
  'la-casa-familiar/en': '8ed4512c',
  'el-piso-compartido/en': 'd971cf22',
};

/** FNV-1a over the UTF-16 units of the HTML: stable, dependency-free and short in a failure. */
function fingerprint(html: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < html.length; index += 1) {
    hash ^= html.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function panelHtml(levelId: string, lang: Lang): string {
  window.localStorage.clear();
  window.localStorage.setItem(LANG_STORAGE_KEY, lang);

  const level = levelsIn(deviceNames(lang)).find((candidate) => candidate.id === levelId);
  if (level === undefined) throw new Error(`there is no level ${levelId}`);

  const { container, unmount } = render(
    <LanguageProvider>
      <GoalsPanel
        level={level}
        lab={level.startLab}
        progress={emptyLevelProgress()}
        onNext={null}
        onBackToLevels={() => {}}
        onCompleted={() => {}}
        onStars={() => {}}
      />
    </LanguageProvider>,
  );
  const html = container.innerHTML;
  unmount();
  return html;
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('the goals panel of a level is the panel of before T2 (D132, S141)', () => {
  it('renders exactly the HTML of base 40b2217 for five levels in both languages', () => {
    for (const [label, expected] of Object.entries(FINGERPRINTS)) {
      const [levelId, lang] = label.split('/') as [string, Lang];
      const html = panelHtml(levelId, lang);
      expect(fingerprint(html), `${label}: ${html}`).toBe(expected);
    }
  });

  it('draws no part of a mission in the panel of a level', () => {
    const html = panelHtml('la-casa-familiar', 'es');

    // The mission panel's name and the notice of «¡Misión cumplida!» never reach a level.
    expect(html).not.toContain('misión');
    expect(html).not.toContain('Misión');
    // A project keeps its own banner and its own words (S69, D94).
    expect(html).toContain('Buen diseño');
    expect(html).toContain('0/7 objetivos');
  });
});
