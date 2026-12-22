---
name: sv-infra-restore
description: 'Prepare a restore of this Sovereign instance from a backup, for the operator to run: choose the backup and the scope, say what is replaced and lost, get the repository ready, hand over the command, verify afterwards. Use when data was lost or damaged, a core upgrade went bad, or the operator asks to restore a backup.'
---

# Prepare a restore

**The operator runs `./sv restore`; an agent never does, even when asked.** It replaces live data. The
agent's part is everything around it: choosing, explaining, preparing and checking.

## 1. Is a restore the answer?

It loses everything people did since the backup. Look first (`sv-infra-triage`):

- An app broke when its version changed and its data is sound: go back to the old image (`sv-infra-app-update`, step 5).
- A deployment failed partway: read `./sv logs deploy`, then run it again.
- Data is lost or damaged, or a core upgrade cannot be made to work: a restore is right.

## 2. Choose the backup and the scope

```bash
ls -lt .backups/
```

`./sv restore` takes a file on this machine. The copy a deployment made before a core upgrade is on the server, under
`/var/lib/sovereign/backups/`, and no `sv` command fetches it: if that is the one needed, the operator copies it here.

Prefer the smallest scope that fixes the problem:

| Command                        | Replaces                                                               | Leaves                  |
| ------------------------------ | ---------------------------------------------------------------------- | ----------------------- |
| `./sv restore PATH --app NAME` | That app's database, data, uploaded files and secrets                  | Core and the other apps |
| `./sv restore PATH --core`     | Core's database, files and secrets; **everyone is signed out**         | The apps                |
| `./sv restore PATH`            | All that the backup holds; for a whole one, **everyone is signed out** | Container apps' volumes |

`--app` can be repeated, and a part can be taken from a whole backup. Container apps cannot be restored alone. After a whole restore
their volumes are as they were, so an app's database may be older than its volume.

## 3. Tell the operator what it costs

- The time the backup was taken, and that everything after it in that scope is lost.
- Who is signed out, and that core's secrets rotated since then go back to what they were.
- People who deleted their accounts since may come back. `sv` tells the apps of those deletions again, but core remembers them for 90
  days only, and the command warns when it could not read them. Any such warning must reach the operator.
- What is there now is backed up **on the server** first. If the server still answers, suggest `./sv backup` as well, so that a copy is
  here too.

## 4. Prepare the repository

A restore also deploys: it runs the versions in the **pushed commit**, with the backup's data. So the commit must be the one wanted.

```bash
git status --short
git log --oneline -5
git diff --stat <deployed-commit> HEAD -- suite.yml suite.lock secrets.age.yml overrides files   # the commit is in ./sv status
```

- Uncommitted or unpushed changes to those files make it refuse.
- **An app's versions:** the image should be the one that ran when the backup was taken, or newer. `git log -- suite.yml` shows it.
- **After a bad core upgrade:** the commit still names the new core, which would migrate the restored data and could fail the same way.
  Undo the upgrade commit with `git revert --no-edit <commit>`, which puts back `suite.yml`, `suite.lock` and the toolkit's version
  together, run `npm ci --ignore-scripts`, and show the operator the diff. With their yes, `./sv push`. Do **not** run `./sv deploy`:
  it refuses to take core back, and only a restore may.

## 5. Hand over

Give the operator the exact command, with the real path and scope, to run in their own terminal. It says what it will replace and asks;
they answer it themselves. Do not suggest `--yes`. If the backup is encrypted to another of their keys, they add `--key FILE`.

## 6. Verify

When the operator says it has finished:

```bash
./sv status
./sv logs deploy
./sv logs <name>    # core, and each app that was restored
./sv doctor
```

Then ask the operator to sign in and look for something they know was in the backup: healthy containers do not prove the right data
came back. If it failed partway, read `./sv logs deploy` and tell them what it says; running the same restore again is the toolkit's
documented recovery, and theirs to run. Suggest a fresh `./sv backup` once all is well, and offer to write down what happened
wherever this repository keeps its history.

## Hard stops

- Never run `./sv restore`, with or without `--yes`.
- Never open, decrypt or unpack a backup, and never read an age key.
- Never offer `./sv rollback` in place of a restore after an attempted core upgrade.
- Never delete the backup that was restored, or the copy made before it.
