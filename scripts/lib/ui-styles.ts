/**
 * Compiles the design system's Tailwind classes (RFC 0013): `packages/ui/tailwind.css` and the `ui:` classes in `packages/ui/src` in,
 * a stylesheet out, and the table the tests find clashing classes with. Both are committed, so core, the playground and an app need no Tailwind, and
 * `scripts/__tests__/ui-styles.test.ts` fails when they are out of date.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ui = fileURLToPath(new URL('../../packages/ui', import.meta.url));
const bin = (name: string) => path.join(ui, 'node_modules/.bin', name);
const run = promisify(execFile);

export const STYLESHEET = path.join(ui, 'src/tokens/components.css');
export const TABLES = path.join(ui, 'src/__tests__/cn-tables.ts');

const stylesheetArgs = (input: string, output: string) => ['-i', input, '-o', output];

/** The stylesheet that `input` (by default the package's own) and the classes it names a source for come to. */
export async function compileStyles(output: string, input = path.join(ui, 'tailwind.css')) {
  await run(bin('tailwindcss'), stylesheetArgs(input, output), { cwd: ui });
}

/** The table of which class overrides which, for the classes the package uses, which only the tests read (`checked-cn.ts`). */
export async function compileTables(output: string) {
  await run(
    bin('cn'),
    [
      'build',
      ...['--content', 'src/**/*.{ts,tsx}'],
      ...['--css', 'tailwind.css', '--config', 'cn.config.mjs', '--out', output, '--quiet'],
    ],
    { cwd: ui },
  );
}

/** Keeps the stylesheet current while a development server runs beside it. */
export function watchStyles(): ChildProcess {
  return spawn(
    bin('tailwindcss'),
    [...stylesheetArgs('tailwind.css', STYLESHEET), '--watch=always'],
    { cwd: ui, stdio: 'ignore' },
  );
}
