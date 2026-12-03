/**
 * The slice of the Node API the tests of D61 and D62 use.
 *
 * The project has no `@types/node` and adds none for a test: reading one file of the repository
 * is the whole surface these two tests need, and this declaration keeps that surface small
 * enough to be read at a glance. Anything else a test asks for fails to compile.
 */
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

declare const process: {
  cwd(): string;
};
