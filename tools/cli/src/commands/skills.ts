import { parseArgs, positionals } from '../args.js';
import type { Context } from '../context.js';
import { Failed } from '../errors.js';
import { applySkills, describeSkills, keptNotice, planSkills } from '../suite/skills.js';

/**
 * `sv skills [--check]` (operator-cli §2.4): writes the toolkit's skills for an AI agent into the repository, brings those it wrote before
 * up to this release, and leaves every other alone. `--check` writes nothing, and fails when there is something to write.
 */
export async function skills(ctx: Context, argv: string[]): Promise<void> {
  const args = parseArgs(argv, { check: 'switch' });
  positionals(args, 0, 'sv skills [--check]');
  const plan = await planSkills(ctx.root);
  const kept = keptNotice(plan);
  if (kept) ctx.io.err(kept);
  if (plan.changes.length === 0) {
    ctx.io.err('The skills are those of this toolkit. Nothing to change.');
    return;
  }
  const lines = describeSkills(plan)
    .map((line) => `  ${line}`)
    .join('\n');
  if (args.switches.has('check')) {
    throw new Failed(`The skills are not those of this toolkit:\n${lines}`, 'Run sv skills.');
  }
  await applySkills(ctx.root, plan);
  ctx.io.err(`Changed:\n${lines}\nReview it with git diff, then sv push commits it.`);
}
