/** Prints what pages download from `@sovereignfs/ui` and fails over a limit (scripts/lib/ui-size.ts). Needs the package built. */
import { PAGES, pageSizeKb } from './lib/ui-size';

const sizes = await Promise.all(PAGES.map((page) => pageSizeKb(page.components)));
let over = false;
for (const [at, page] of PAGES.entries()) {
  const size = sizes[at] ?? Number.POSITIVE_INFINITY;
  if (size > page.limitKb) over = true;
  console.log(
    `[ui-size] ${page.name}: ${size.toFixed(1)} KB of ${String(page.limitKb)}${size > page.limitKb ? '  OVER' : ''}`,
  );
}
process.exit(over ? 1 : 0);
