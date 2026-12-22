---
name: sv-infra-core-upgrade
description: "Move core and the toolkit to a newer release on this Sovereign instance: sv upgrade, review the diff, explain the backup, push, deploy, verify. Use when the operator asks to upgrade core, the toolkit, or the instance's release."
---

# Upgrade core or the toolkit

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. Core's database migrations only go forward. `./sv push` publishes and `./sv deploy` touches the server — only
when the operator has said yes, each time.

This is a different procedure from an app update (see the `sv-infra-app-update` skill): here the deploy **does** take a backup
automatically when core's version changes, and rollback is not a way back from that. Do not follow the app-update steps for this.

## 1. Look first

- `./sv status` — core's version, and which commit the server is on. It says the repository is ahead after any commit, even one that
  only touched a skill or a guide; no output from this means nothing is waiting to be deployed:
  `git diff --stat <deployed-commit> HEAD -- suite.yml suite.lock secrets.age.yml overrides files`
- `./sv doctor` — a clean baseline before moving anything.
- `git status --short` — no other change in flight.
- Read the release notes (`api.github.com/repos/sovereignfs/sovereign/releases`) for every version in between. One list holds them all:
  core's are tagged `vX.Y.Z`, the toolkit's `cli-vX.Y.Z`, among those of other packages, so page through it. Look for migration notes,
  schema changes, or anything that says "before upgrading". If there are requirements, stop and tell the operator before staging.

## 2. Stage the upgrade (repository only)

```bash
./sv upgrade              # the newest toolkit
./sv upgrade --to vX.Y.Z  # a specific toolkit version, not a core version
```

It moves the toolkit, then core to the newest published version that toolkit can deploy; `--to` does not choose core's version. If the
operator wants a particular core, or the toolkit alone, stop and settle that with them before pushing. It also migrates `suite.yml`'s
schema if needed. It does **not** move app versions, which move with the app-update procedure, one at a time, or `database.version`,
which cannot be changed on a running instance: the toolkit refuses.

Then review before showing anything:

```bash
git diff
```

Check: only expected files changed (`package.json`, `package-lock.json`, `suite.yml`, `suite.lock`, the
deployment workflow if there is one, and the toolkit's skills, named `sv-infra-…`), the schema migration it reports is
the one the release notes describe, and nothing unexpected (no app images moved, no secrets touched). Then see **whether `core.version`
in `suite.yml` changed**, since the rest depends on it. Show the operator the diff and say what will happen on the server: if core
moves, it restarts on the new version, its migrations run, and **the deploy backs up first**; if only the toolkit moves, no backup is
taken.

## 3. The backup — automatic only when core moves

A deploy that changes core's version takes a pre-change backup by itself. If only the toolkit moves, say there is none and offer `./sv
backup`. If core moves, still tell the operator:

- the backup stays **on the server**, and `./sv restore` only takes a file on this machine, with no `sv` command to fetch that one. So
  recommend `./sv backup` before the deploy, which keeps one in `.backups/`, and say when the last local one was taken (there may never have been one);
- `./sv rollback` is **not** a way back once a core upgrade has been attempted, because migrations only go forward. Do not count on it
  refusing: it checks the last version recorded, which after a failed deploy is still the old one, so it could start old core on a
  migrated database. Recovery means `./sv restore`, which is the operator's alone; `sv-infra-restore`
  prepares it.

## 4. Push and deploy

```bash
./sv push -m "Move core to <version> and the toolkit to <version>, for <why>"
./sv deploy
```

If core moves, the output says "Backed up to …, because core or the database server is changing version". The deploy does not pause
there, so that line is a record and not a chance to stop: settle the backup in step 3. If core moved and the line is missing, tell
the operator at once.

## 5. Verify

```bash
./sv status          # core healthy at the new version, all apps healthy
./sv doctor          # nothing regressed
./sv logs core       # started clean, migrations applied
```

Then spot-check the apps that talk to core most (sign-in through core). If core is unhealthy or an app
broke: say so plainly, read `./sv logs deploy`, do not experiment, and lay out the options — re-run the deploy (documented recovery
for failed partway), or the operator restores from the backup. Never claim it is fixed without `./sv status` and the logs to confirm.

## Hard stops

- Never `./sv restore` or handle a backup's contents — the operator runs those.
- Never run or offer `./sv rollback` after an attempted core upgrade, even a failed one.
- Never deploy app versions in the same commit as a core upgrade; versions move one at a time.
- Never rewrite a pushed commit; the server deploys from it.
