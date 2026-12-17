/**
 * T4: the source tree is UTF-8.
 *
 * Commit 452aaab left five files encoded as Windows-1252, which broke the build with invalid
 * UTF-8. This guard reads the raw bytes of every source file under `src/` and refuses any that
 * do not decode as UTF-8, naming every offending path, and proves itself against the Windows-1252
 * bytes that commit carried in `src/i18n/es.ts`.
 */
declare module 'node:fs' {
  export interface Dirent {
    readonly name: string;
    isDirectory(): boolean;
    isFile(): boolean;
  }
  export function readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  export function readFileSync(path: string): Uint8Array;
}
