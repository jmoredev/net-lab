/**
 * T4: every source file under `src/` is valid UTF-8.
 *
 * The repository once carried Windows-1252 files that broke the build. The second test proves
 * the guard catches them, using the exact Windows-1252 bytes that commit 452aaab carried for
 * «la condición» in `src/i18n/es.ts`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = process.cwd();
const SRC = `${ROOT}/src`;
const EXTENSIONS = ['.ts', '.tsx', '.css'] as const;

/** `la condición` as Windows-1252: the 0xf3 of `ó` is not valid UTF-8 on its own. */
const WINDOWS_1252_SAMPLE = Uint8Array.from([
  108, 97, 32, 99, 111, 110, 100, 105, 99, 105, 243, 110,
]);

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (entry.isFile() && EXTENSIONS.some((extension) => entry.name.endsWith(extension))) {
      files.push(path);
    }
  }
  return files;
}

function relativeToRoot(path: string): string {
  return path.slice(ROOT.length + 1).split('\\').join('/');
}

describe('source encoding (T4)', () => {
  it('decodes every .ts, .tsx and .css file under src/ as valid UTF-8', () => {
    const files = sourceFiles(SRC).sort();
    expect(files.length).toBeGreaterThan(0);

    const offending: string[] = [];
    for (const file of files) {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      try {
        decoder.decode(readFileSync(file));
      } catch {
        offending.push(relativeToRoot(file));
      }
    }

    expect(offending, `Files with invalid UTF-8: ${offending.join(', ')}`).toEqual([]);
  });

  it('rejects the Windows-1252 bytes of src/i18n/es.ts at 452aaab', () => {
    const decoder = new TextDecoder('utf-8', { fatal: true });

    expect(() => decoder.decode(WINDOWS_1252_SAMPLE)).toThrow();
  });
});
