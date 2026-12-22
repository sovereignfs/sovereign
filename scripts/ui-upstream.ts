/**
 * What the design system took from shadcn/ui, and what shadcn has changed since (RFC 0013 §6). Each original is kept in
 * `packages/ui/upstream/` as it was, since what is copied does not update itself.
 *
 *   pnpm ui:upstream                  shows the difference between each original kept and shadcn's file today; changes nothing
 *   pnpm ui:upstream add <name>...    keeps the original of a component, before it is worked into one of ours
 *   pnpm ui:upstream accept <name>... keeps today's file as the original, once its changes have been judged
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STYLE = 'base-nova';
const address = (name: string) => `https://ui.shadcn.com/r/styles/${STYLE}/${name}.json`;
const dir = fileURLToPath(new URL('../packages/ui/upstream', import.meta.url));
const indexFile = path.join(dir, 'index.json');

type Index = { style: string; components: Record<string, { taken: string }> };
const index: Index = existsSync(indexFile)
  ? (JSON.parse(readFileSync(indexFile, 'utf8')) as Index)
  : { style: STYLE, components: {} };

async function sourceOf(name: string): Promise<string> {
  const response = await fetch(address(name), { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${address(name)} answered ${String(response.status)}`);
  const item = (await response.json()) as { files?: { content?: string }[] };
  const content = item.files?.[0]?.content;
  if (!content) throw new Error(`${address(name)} holds no source`);
  return content.endsWith('\n') ? content : `${content}\n`;
}

const [action, ...names] = process.argv.slice(2);

if (action === 'add' || action === 'accept') {
  if (names.length === 0) throw new Error(`Name the components: pnpm ui:upstream ${action} button`);
  for (const name of names) {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`"${name}" is not the name of a component`);
    if (action === 'add' && index.components[name]) {
      throw new Error(`${name} is kept already; "accept" replaces it`);
    }
    writeFileSync(path.join(dir, `${name}.tsx`), await sourceOf(name));
    index.components[name] = { taken: new Date().toISOString().slice(0, 10) };
    console.log(`[ui-upstream] kept ${name}`);
  }
  index.components = Object.fromEntries(
    Object.entries(index.components).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
} else if (action === undefined) {
  const work = mkdtempSync(path.join(tmpdir(), 'sv-upstream-'));
  let changed = 0;
  try {
    for (const [name, { taken }] of Object.entries(index.components)) {
      const now = path.join(work, `${name}.tsx`);
      writeFileSync(now, await sourceOf(name));
      const diff = spawnSync('git', ['diff', '--no-index', path.join(dir, `${name}.tsx`), now], {
        encoding: 'utf8',
      });
      if (diff.status === 0) continue;
      changed += 1;
      console.log(`\n${name}: changed since ${taken}\n${diff.stdout}`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const count = Object.keys(index.components).length;
  console.log(`[ui-upstream] ${String(changed)} of ${String(count)} changed in shadcn/ui`);
} else {
  throw new Error(`Unknown action "${action}": nothing, "add" or "accept"`);
}
