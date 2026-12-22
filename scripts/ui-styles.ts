/**
 * `pnpm generate:ui-styles` compiles the design system's Tailwind classes once (scripts/lib/ui-styles.ts).
 * With a command after `--`, it runs that command and keeps the stylesheet current for as long as it runs: what
 * `pnpm playground` and `pnpm storybook` do, so an edit shows as it is saved.
 */
import { spawn } from 'node:child_process';
import { compileStyles, compileTables, STYLESHEET, TABLES, watchStyles } from './lib/ui-styles';

await Promise.all([compileStyles(STYLESHEET), compileTables(TABLES)]);

const separator = process.argv.indexOf('--');
const [command, ...args] = separator === -1 ? [] : process.argv.slice(separator + 1);

if (command === undefined) {
  console.log(
    '[ui-styles] wrote packages/ui/src/tokens/components.css and src/__tests__/cn-tables.ts',
  );
} else {
  const styles = watchStyles();
  const server = spawn(command, args, { stdio: 'inherit' });
  const stop = (signal: NodeJS.Signals) => () => {
    styles.kill();
    server.kill(signal);
  };
  process.on('SIGINT', stop('SIGINT'));
  process.on('SIGTERM', stop('SIGTERM'));
  server.on('exit', (code) => {
    styles.kill();
    // A class added while the server ran may be missing from the table.
    void compileTables(TABLES).finally(() => process.exit(code ?? 0));
  });
}
