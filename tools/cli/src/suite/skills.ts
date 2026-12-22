import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile, rm, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Failed } from '../errors.js';
import { writeAtomically } from './files.js';

/**
 * The skills for an AI agent that the toolkit ships and keeps up to date in an instance repository (operator-cli §2.4). They describe
 * the toolkit's own commands, so they follow its version; everything particular to the instance stays in `AGENTS.md`, which is the
 * operator's.
 */

/** Where agents look: the first is the one they share, and the second a copy for Claude Code, which reads only its own. The skills themselves name no agent. */
export const SKILL_FOLDERS = ['.agents/skills', '.claude/skills'] as const;

/** Only skills named so are the toolkit's. Any other name is the operator's, and is never read, written or removed here. */
export const SKILL_PREFIX = 'sv-infra-';

const FILE = 'SKILL.md';
const MARK =
  /\n<!-- Written by sv, which replaces it at sv upgrade\. Delete this line to keep it as your own\. sha256:([0-9a-f]{64}) -->\n?$/;

/** Line endings are git's to change on some machines, and are no edit. */
const unix = (text: string) => text.replaceAll('\r\n', '\n');
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** A skill as it is written: the text, and a last line that says whose it is and holds the digest of all before it. */
export function marked(text: string): string {
  const body = unix(text);
  return `${body}\n<!-- Written by sv, which replaces it at sv upgrade. Delete this line to keep it as your own. sha256:${digest(body)} -->\n`;
}

/** Whether a file is as some release of the toolkit wrote it. One that was edited, or never was the toolkit's, is the operator's. */
export function isUntouched(text: string): boolean {
  const body = unix(text);
  const mark = MARK.exec(body);
  return mark !== null && digest(body.slice(0, mark.index)) === mark[1];
}

/** The package's `skills/` folder: beside `dist/` when installed, and beside `src/` in this repository. */
function shippedFolder(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let up = 0; up < 3; up += 1) {
    const folder = path.join(dir, 'skills');
    if (existsSync(path.join(folder, `${SKILL_PREFIX}triage`, FILE))) return folder;
    dir = path.dirname(dir);
  }
  throw new Failed(
    'The toolkit was installed without its skills.',
    'Run npm ci, then the command again.',
  );
}

/** Every skill this release ships, by name. */
export async function shippedSkills(): Promise<Map<string, string>> {
  const folder = shippedFolder();
  const names = (await readdir(folder)).filter((name) => name.startsWith(SKILL_PREFIX)).sort();
  return new Map(
    await Promise.all(
      names.map(
        async (name) => [name, await readFile(path.join(folder, name, FILE), 'utf8')] as const,
      ),
    ),
  );
}

export type SkillsPlan = {
  /** What to write or remove, by path from the repository's root. */
  changes: { path: string; what: 'add' | 'update' | 'remove'; text?: string }[];
  /** Skills under the toolkit's names that the operator has changed or written: left as they are. */
  kept: string[];
  /** Whether sv has written skills here before, changed since or not: `sv upgrade` touches no repository where it has not. */
  present: boolean;
};

/** What would make the repository's skills those of this release. It writes nothing. */
export async function planSkills(root: string): Promise<SkillsPlan> {
  const shipped = await shippedSkills();
  const plan: SkillsPlan = { changes: [], kept: [], present: false };
  for (const folder of SKILL_FOLDERS) {
    const at = path.join(root, folder);
    const here = existsSync(at)
      ? (await readdir(at)).filter((name) => name.startsWith(SKILL_PREFIX))
      : [];
    for (const name of [...new Set([...shipped.keys(), ...here])].sort()) {
      const file = `${folder}/${name}/${FILE}`;
      const text = shipped.get(name);
      const wanted = text === undefined ? undefined : marked(text);
      const absolute = path.join(root, file);
      if (!existsSync(absolute)) {
        if (wanted !== undefined) plan.changes.push({ path: file, what: 'add', text: wanted });
        continue;
      }
      const found = await readFile(absolute, 'utf8');
      if (MARK.test(unix(found))) plan.present = true;
      if (!isUntouched(found)) plan.kept.push(file);
      else if (wanted === undefined) plan.changes.push({ path: file, what: 'remove' });
      else if (unix(found) !== wanted)
        plan.changes.push({ path: file, what: 'update', text: wanted });
    }
  }
  return plan;
}

/** Writes a plan. Only a skill's own file is removed, and its folder when nothing else is in it. */
export async function applySkills(root: string, plan: SkillsPlan): Promise<void> {
  for (const change of plan.changes) {
    const file = path.join(root, change.path);
    if (change.text !== undefined) {
      await writeAtomically(file, change.text);
      continue;
    }
    await rm(file);
    if ((await readdir(path.dirname(file))).length === 0) await rmdir(path.dirname(file));
  }
}

const DONE = { add: 'added', update: 'updated', remove: 'removed' } as const;

/** A plan as the operator reads it: one line for each skill, whichever folders it is in. */
export function describeSkills(plan: SkillsPlan): string[] {
  const lines = plan.changes.map(({ path: file, what }) => `skill ${nameOf(file)}: ${DONE[what]}`);
  return [...new Set(lines)];
}

const nameOf = (file: string) => path.posix.basename(path.posix.dirname(file));

/** What to say of the skills that were left alone, or nothing. */
export function keptNotice(plan: SkillsPlan): string | undefined {
  if (plan.kept.length === 0) return undefined;
  return (
    `Left as they are, because you have changed or written them:\n${plan.kept.map((file) => `  ${file}`).join('\n')}\n` +
    'To take the toolkit’s instead, delete the file and run sv skills.'
  );
}
