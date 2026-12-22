import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { USAGE } from '../cli.js';
import { RELEASE } from '../release.js';
import { isUntouched, marked, shippedSkills, SKILL_FOLDERS } from '../suite/skills.js';
import { setUpWorld, sv } from '../testing/commands.js';
import { makeWorld, type World } from '../testing/world.js';

let world: World;
afterEach(() => world?.cleanup());

const at = (file: string) => path.join(world.root, file);
const read = (file: string) => readFileSync(at(file), 'utf8');
const write = (file: string, text: string) => {
  mkdirSync(path.dirname(at(file)), { recursive: true });
  writeFileSync(at(file), text);
};
const TRIAGE = '.claude/skills/sv-infra-triage/SKILL.md';
/** A skill as an earlier release would have written it. */
const EARLIER = marked('---\nname: sv-infra-triage\n---\n\n# As it was\n');

describe('sv skills', () => {
  it('writes every skill where each agent looks, the same in both, and then has nothing to do', async () => {
    world = makeWorld();
    const names = [...(await shippedSkills()).keys()];
    expect((await sv(world, 'skills')).code).toBe(0);
    for (const folder of SKILL_FOLDERS) expect(readdirSync(at(folder)).sort()).toEqual(names);
    for (const name of names) {
      const [one, other] = SKILL_FOLDERS.map((folder) => read(`${folder}/${name}/SKILL.md`));
      expect(one).toBe(other);
      expect(isUntouched(one as string)).toBe(true);
    }
    const again = await sv(world, 'skills');
    expect(again.code).toBe(0);
    expect(again.text).toContain('Nothing to change');
  });

  it('brings one it wrote before up to date, whatever git did to its line endings', async () => {
    world = makeWorld();
    await sv(world, 'skills');
    const current = read(TRIAGE);
    write(TRIAGE, EARLIER.replaceAll('\n', '\r\n'));
    const done = await sv(world, 'skills');
    expect(done.text).toContain('skill sv-infra-triage: updated');
    expect(read(TRIAGE)).toBe(current);
    write(TRIAGE, current.replaceAll('\n', '\r\n'));
    expect((await sv(world, 'skills')).text).toContain('Nothing to change');
  });

  it('leaves one the operator changed, or wrote under the toolkit’s name, and says how to take the toolkit’s', async () => {
    world = makeWorld();
    await sv(world, 'skills');
    const edited = read(TRIAGE).replace('# Triage', '# Our triage');
    expect(edited).not.toBe(read(TRIAGE));
    const claimed = '# Written by hand\n';
    write(TRIAGE, edited);
    write('.agents/skills/sv-infra-backup/SKILL.md', claimed);
    const done = await sv(world, 'skills');
    expect(done.code).toBe(0);
    expect(done.text).toContain(TRIAGE);
    expect(done.text).toContain('.agents/skills/sv-infra-backup/SKILL.md');
    expect(done.text).toContain('delete the file and run sv skills');
    expect(read(TRIAGE)).toBe(edited);
    expect(read('.agents/skills/sv-infra-backup/SKILL.md')).toBe(claimed);
    rmSync(at(TRIAGE));
    await sv(world, 'skills');
    expect(isUntouched(read(TRIAGE))).toBe(true);
  });

  it('removes one it wrote that this release no longer has, but not what the operator put beside it', async () => {
    world = makeWorld();
    write('.claude/skills/sv-infra-gone/SKILL.md', EARLIER);
    write('.agents/skills/sv-infra-gone/SKILL.md', EARLIER);
    write('.agents/skills/sv-infra-gone/notes.md', 'mine');
    const done = await sv(world, 'skills');
    expect(done.text).toContain('skill sv-infra-gone: removed');
    expect(existsSync(at('.claude/skills/sv-infra-gone'))).toBe(false);
    expect(readdirSync(at('.agents/skills/sv-infra-gone'))).toEqual(['notes.md']);
  });

  it('never touches a skill under another name', async () => {
    world = makeWorld();
    write('.claude/skills/our-vpn/SKILL.md', EARLIER);
    await sv(world, 'skills');
    expect(read('.claude/skills/our-vpn/SKILL.md')).toBe(EARLIER);
  });

  it('with --check writes nothing, and fails only when there is something to write', async () => {
    world = makeWorld();
    const missing = await sv(world, 'skills', '--check');
    expect(missing.code).toBe(1);
    expect(existsSync(at('.claude'))).toBe(false);
    await sv(world, 'skills');
    expect((await sv(world, 'skills', '--check')).code).toBe(0);
    // A skill made the operator's own is a choice, not drift.
    write(TRIAGE, '# Ours\n');
    expect((await sv(world, 'skills', '--check')).code).toBe(0);
  });
});

describe('sv upgrade --finish and the skills', () => {
  const ready = async () => {
    world = makeWorld();
    await setUpWorld(world, '--deploy', 'ssh');
    write(
      'package.json',
      JSON.stringify({ name: 'x', dependencies: { '@sovereignfs/cli': RELEASE.version } }),
    );
  };

  it('brings them up to date, even when nothing else changes', async () => {
    await ready();
    await sv(world, 'skills');
    const current = read(TRIAGE);
    write(TRIAGE, EARLIER);
    const done = await sv(world, 'upgrade', '--finish');
    expect(done.code).toBe(0);
    expect(done.text).toContain('skill sv-infra-triage: updated');
    expect(read(TRIAGE)).toBe(current);
    expect((await sv(world, 'upgrade', '--finish')).text).toContain('Nothing to change');
  });

  it('adds none to a repository that never took them, even one with skills of its own under those names', async () => {
    await ready();
    expect((await sv(world, 'upgrade', '--finish')).code).toBe(0);
    expect(existsSync(at('.claude'))).toBe(false);
    write(TRIAGE, '# Written by hand\n');
    expect((await sv(world, 'upgrade', '--finish')).code).toBe(0);
    expect(read(TRIAGE)).toBe('# Written by hand\n');
    // Nor when the upgrade has other work to do, and so gets as far as writing.
    write('suite.lock', read('suite.lock').replace(`cli:${RELEASE.version}`, 'cli:0.0.9'));
    const done = await sv(world, 'upgrade', '--finish');
    expect(done.text).toContain('toolkit: 0.0.9');
    expect(read(TRIAGE)).toBe('# Written by hand\n');
    expect(existsSync(at('.agents'))).toBe(false);
  });
});

describe('the skills the toolkit ships', () => {
  it('each have a name that is their folder’s and a description, in YAML any agent can read', async () => {
    const shipped = await shippedSkills();
    expect(shipped.size).toBeGreaterThan(0);
    for (const [name, text] of shipped) {
      const front = parse(text.split(/^---$/m)[1] as string) as Record<string, string>;
      expect(front.name, name).toBe(name);
      expect(front.description?.length, name).toBeGreaterThan(80);
      // The limit agents hold a description to.
      expect(front.description?.length, name).toBeLessThanOrEqual(1024);
    }
  });

  it('name only skills that are shipped, and commands the toolkit has', async () => {
    const shipped = await shippedSkills();
    const commands = new Set([...USAGE.matchAll(/^ {2}([a-z]+)/gm)].map((m) => m[1]));
    for (const word of ['status', 'logs', 'doctor']) commands.add(word);
    for (const [name, text] of shipped) {
      for (const [, other] of text.matchAll(/\b(sv-infra-[a-z-]*[a-z])/g))
        expect(shipped.has(other as string), `${name} names ${other}`).toBe(true);
      for (const [, command] of text.matchAll(/\.\/sv ([a-z]+)/g))
        expect(commands.has(command), `${name} runs sv ${command}`).toBe(true);
      // Specified, and not built (operator-cli §4.2, §10.2.2, §10.3).
      expect(text, name).not.toMatch(/sv (backups|app upgrade|rollback --)/);
    }
  });

  it('are for any agent: none names one, or a folder or feature of one', async () => {
    for (const [name, text] of await shippedSkills())
      expect(text, name).not.toMatch(
        /claude|codex|copilot|gemini|cursor|anthropic|openai|\.agents|slash command/i,
      );
  });

  it('are about any instance: no app, host or provider of one', async () => {
    for (const [name, text] of await shippedSkills()) {
      expect(text, name).not.toMatch(
        /openfs|sentinel|watcher|netbird|porkbun|hetzner|tusk|fjord|plainwrite|waymark|shopper/i,
      );
      // Example addresses only: no public IPv4 address of a real machine.
      expect(text, name).not.toMatch(
        /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b(?<!127\.0\.0\.1|0\.0\.0\.0)/,
      );
    }
  });
});
