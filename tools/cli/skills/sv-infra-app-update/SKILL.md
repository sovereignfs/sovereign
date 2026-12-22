---
name: sv-infra-app-update
description: "Update one app's image on this Sovereign instance, whether an app made for the suite or a container app: find the new version, read its release notes, stage the change, push and deploy one at a time, verify. Use when the operator asks to update, upgrade, or move an app to a new version."
---

# Update an app on this instance

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. `./sv push` publishes the commit and `./sv deploy` touches the server — both only when the operator has said
yes, each time.

## 1. Look first

- `./sv status` — what runs now, and which commit the server is on. It says the repository is ahead after any commit, even one that
  only touched a skill or a guide. What counts is whether anything that gets deployed differs; no output means nothing is waiting:
  `git diff --stat <deployed-commit> HEAD -- suite.yml suite.lock secrets.age.yml overrides files`
- `git status --short` and `git log --oneline -5` — no other change in flight.

## 2. Find what's new

`sv` cannot tell you which versions exist (`./sv app update NAME` only says "pass the option to change"). For an image on
GitHub's registry, with `REPO` as `suite.yml` names it (`sovereignfs/notes`):

```bash
# anonymous pull token for ghcr.io
TOKEN=$(curl -s "https://ghcr.io/token?scope=repository:$REPO:pull" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
curl -s -H "Authorization: Bearer $TOKEN" "https://ghcr.io/v2/$REPO/tags/list?n=1000"
```

Then read the release notes for every version between the installed one and the newest:

```bash
curl -s "https://api.github.com/repos/$REPO/releases?per_page=50"
```

A version that was never published has no release of its own: read the app's `CHANGELOG.md` for it.

Read the notes **before** staging anything. Look for: migration steps, environment-variable changes, removed features, or anything that
says "before upgrading". If a release has such a warning, stop and tell the operator what it requires — do not deploy over it.

**A version that wants an empty database** cannot be an update. People export their data first; then the operator runs
`./sv app remove <app> --purge`, that is pushed and deployed, and the new version is added with `sv-infra-app-add`. Say that it deletes the app's data
for good, and ask who has used it.

For a container app, read [Container apps](#container-apps) below before going on: finding versions, and what can be undone, are different.

## 3. Stage the change (repository only)

One app at a time, even when several are due — so a rollback undoes one change:

```bash
./sv app update <app> --image REF    # the same image, at the new version
git diff
```

Check the diff touches only `suite.yml` and `suite.lock`, and that both name the new version for this app and no other. `sv` looks the
digest up in the registry itself; the tag list from step 2 does not show digests. Show the
operator the diff and what will happen on the server (the app's container is recreated: a few seconds of downtime for that app).

## 4. Backups: deploy will not take one

`./sv deploy` backs up only before a **core or database version change**, a restore, or a purge — never for an app image change. There is no
local backup in `.backups/` unless the operator took one.

Before pushing: say no backup is taken, offer `./sv backup` (encrypted, lands in `.backups/`, never committed), and ask. Say too that
going back to the old image does not undo the app's migrations, so a backup is the only sure way back if the new version changes its
data. For a container app, say what `./sv backup` leaves out (below). Take the operator's answer as final for this change;
if they decline, proceed.

## 5. Push, deploy, verify

```bash
./sv push -m "Move <App> to <version>, <what it fixes>"   # the message says why, not just what
./sv deploy
./sv status          # app healthy, at the new image; server on the latest commit
./sv logs <app>      # started clean, migrations applied, jobs running
```

If anything is unhealthy, say so plainly. The way back depends on how the deploy ended, and each needs the operator's yes:

- **The deploy failed** (exit 1, or it never said `Deployed`): do **not** offer `./sv rollback`. The server records a release only when
  all of it came up, so rollback would go to the one before the last good release and undo an earlier change as well. Set the old
  image again with `./sv app update`, then push and deploy.
- **The deploy finished and the app misbehaved later:** offer `./sv rollback`. Afterwards `suite.yml` still names the new version: set
  the old image there and push, or the next deploy brings the new one back.

Either way, warn that the older version may not read data the newer one migrated.

Repeat steps 3–5 for the next app only once this one is healthy.

## Container apps

Steps 1 to 5 hold, with these differences. Look first for what this instance already knows about the app: the last section of `AGENTS.md`, and any
skill of the operator's own.

**Find out four things before staging:**

1. **Where its full releases are listed.** Registries mix them with nightly, beta and pull-request builds, so ask the project, and count full
   releases only:

   ```bash
   curl -s "https://api.github.com/repos/$REPO/releases?per_page=30" | python3 -c "
   import sys, json
   for r in json.load(sys.stdin):
       if not r['prerelease'] and not r['draft']: print(r['tag_name'], r['published_at'][:10])"
   ```

   Read the notes of every release in between, and check that the image exists: it can come out later than the release, and its tag may be written
   differently (`2.4.1` for `v2.4.1`).

2. **Whether its images go together.** A server and its web page often do, and the notes of one name the version of the other. Services that go
   together are **one** change: stage each with `--service`, then deploy once.
3. **Whether it migrates its data when it starts.** Then the old image is no sure way back. A new major version is a migration and not an update: read
   its guide with the operator.
4. **What of its data is in a volume.** No backup holds that. If the update goes wrong it may be gone for good: say this, and get a yes to it in
   particular.

```bash
./sv app update <app> --service <service> --image REF
```

- **`./sv app update` drops the comments inside the entry it changes.** Put them back before showing the diff.
- `./sv deploy` calls an app with no `health:` up as soon as its container runs. Read `./sv logs <app>` to the end of a migration, and do not restart
  or redeploy in the middle.
- **If the operator reaches the server through the app itself** (a VPN, a tunnel), settle another way in first.
- Afterwards the operator signs in and does the one thing that it is for.

## Hard stops

- Never `./sv app remove --purge`, `./sv restore`, `./sv backup --unencrypted`, `./sv seed`, or anything that shows a secret's value —
  the operator runs those themselves.
- Never edit `suite.lock` by hand; only `./sv app update` writes it.
- Never reach the server around `./sv` (ssh, docker, editing its files).
- Never deploy two apps' versions in one commit (the services of one container app are one app); never rewrite a pushed commit.
