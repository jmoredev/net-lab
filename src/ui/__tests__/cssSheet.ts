import { readFileSync } from 'node:fs';

/**
 * Reader for the real stylesheet (D61, D62).
 *
 * jsdom has no layout engine: nothing in it has a width, a height or a wrapped line, so a test
 * cannot measure a pixel of the page. What it can do, and what these two decisions are checked
 * with, is read the rules the browser will apply: this helper parses `src/styles.css` into
 * `selector -> declarations` pairs, the later rule of a selector overriding the earlier one,
 * which is the slice of the cascade the tests need. `@media` blocks are flattened to their
 * inner rules.
 *
 * What no test here can prove is the result on a screen: that the bar really fits in one row of
 * a 1366 px viewport, that the canvas really shows 22 viewBox units at 14 px, or that nothing
 * scrolls. Those are the browser checks the spec leaves to the user.
 */

const ROOT_FONT_SIZE = 16;

// The sheet is read from disk: `import.meta.url` is an http URL inside the jsdom environment of
// vitest, so the path is resolved from the root of the project, which is where the runner starts.
const SHEET = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');

interface Rule {
  selectors: string[];
  declarations: Map<string, string>;
}

function parse(text: string): Rule[] {
  const withoutComments = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]
      .split(',')
      .map((selector) => selector.replace(/\s+/g, ' ').trim())
      .filter((selector) => selector !== '');
    const declarations = new Map<string, string>();
    for (const part of match[2].split(';')) {
      const colon = part.indexOf(':');
      if (colon === -1) continue;
      declarations.set(part.slice(0, colon).trim().toLowerCase(), part.slice(colon + 1).trim());
    }
    if (selectors.length > 0) rules.push({ selectors, declarations });
  }
  return rules;
}

const RULES = parse(SHEET);

/** Every declaration `selector` ends up with, in the order the sheet applies them. */
export function declarationsOf(selector: string): Map<string, string> {
  const merged = new Map<string, string>();
  for (const rule of RULES) {
    if (!rule.selectors.includes(selector)) continue;
    for (const [property, value] of rule.declarations) merged.set(property, value);
  }
  return merged;
}

/** One property of one selector, or `undefined` when the sheet does not declare it. */
export function propertyOf(selector: string, property: string): string | undefined {
  return declarationsOf(selector).get(property);
}

/** Every selector of the sheet that declares `property` with one of the given values. */
export function selectorsDeclaring(property: string, values: string[]): string[] {
  const found: string[] = [];
  for (const rule of RULES) {
    const value = rule.declarations.get(property);
    if (value === undefined || !values.includes(value)) continue;
    for (const selector of rule.selectors) if (!found.includes(selector)) found.push(selector);
  }
  return found;
}

/** A length of the sheet in pixels: `1rem`, `0.9375rem`, `16px`, `2em`. Throws on anything else. */
export function pixelsOf(value: string): number {
  const match = /^(-?[\d.]+)(px|rem|em)$/.exec(value.trim());
  if (match === null) throw new Error(`not a length: ${value}`);
  const number = Number(match[1]);
  return match[2] === 'px' ? number : number * ROOT_FONT_SIZE;
}

/** The pixel lengths inside a shorthand such as `flex: 0 0 200px` or `padding: 8px 12px`. */
export function pxIn(value: string): number[] {
  return Array.from(value.matchAll(/(-?[\d.]+)px/g)).map((match) => Number(match[1]));
}
