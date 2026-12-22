---
name: sv-infra-triage
description: 'Diagnose an unhealthy or misbehaving Sovereign instance in the right order (status, doctor, logs, then DNS, disk, migrations, image) and know when to offer rollback. Use when something on the instance is unhealthy, an app or the site is down or slow, or a deploy or command failed.'
---

# Triage this instance

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. Diagnosis is read-only and may run on its own; anything that changes the server (including `./sv rollback`)
waits for the operator's yes.

## The order of investigation

Do not skip ahead; most problems are identified by step 2 or 3.

1. **`./sv status`** — which app is unhealthy, which commit the server is on, and connection counts (an app near its limit is a
   symptom, not the cause). It says the repository is ahead after any commit, even one that only touched a skill or a guide; no
   output from this means nothing is waiting to be deployed:
   `git diff --stat <deployed-commit> HEAD -- suite.yml suite.lock secrets.age.yml overrides files`
2. **`./sv doctor`** — DNS, ports, Docker, free disk space, connections, the toolkit's version. It names what to fix. If it says a name
   does not resolve, ask the authoritative nameserver before concluding anything — a local resolver caches a missing name for up to half
   an hour: `dig +short NS <zone>`, then `dig +short A <host> @<one of those>`.
3. **`./sv logs <name>`** — the app's own words: crash loops, migration errors, refused connections, OOM. Read the last screenful,
   not just the last line. `<name>` is an app, `core`, `proxy` (certificates, routing), `database`, or `deploy`: after a failed
   deploy, read `./sv logs deploy` first. `--lines N` shows more than the last 200.
4. **`git log` / `git diff`** — did a recent change cause this? Compare what changed with when the problem started. A failure right
   after a deploy points at that deploy.

## Reading the outcomes

- **A command refuses (exit 2, "nothing changed"):** read what it says and the hint it gives, then follow the hint. Never work
  around a refusal — if the hint is unclear, tell the operator rather than trying a different route.
- **Exit 1 (failed partway):** running the command again is the documented recovery; it is safe to repeat.
- **Exit 3 (locked):** another `sv` holds the lock; wait and retry, do not force.
- **One app unhealthy, core healthy:** usually that app's image, env or database — its logs will say. Other apps are unaffected;
  say so plainly.
- **Core or the proxy unhealthy, or every name down:** bigger. Check free disk (`./sv doctor`), the `proxy` and
  `database` logs, the connection counts, and whether a deploy is mid-flight. Escalate to the operator early here; do not experiment.
- **A deploy failed midway:** `./sv logs deploy` says what failed. `./sv status` still names the last release that fully came up,
  because a failed one is not recorded. Re-running `./sv deploy` is the toolkit's documented
  recovery for a failed partway — but only after telling the operator what happened and why you want to retry.

## When to offer rollback

`./sv rollback` goes to the release before the last one the server **recorded**, and it records a release only when all of it came up.
Offer it (never run it unasked) only when the last deploy **finished**, an app it changed misbehaved afterwards, and the app's logs
point at the new version. When you offer it, say that:

- it does not undo the app's migrations, so the older version may not read data the newer one changed;
- `suite.yml` still names the new version afterwards: set the old one there and push, or the next deploy brings it back.

Do **not** offer it when:

- **the last deploy failed.** The last good release still counts as the current one, so rollback would go one further back and undo an
  earlier change as well. If re-running `./sv deploy` does not clear it, set the old image again with `./sv app update`, then push and
  deploy, with the operator's yes. The warning about migrations holds here too.
- **a core upgrade was attempted, even one that failed.** Core's migrations only go forward, and after a failed upgrade rollback may
  not refuse. `./sv restore` of the backup taken before it is the operator's alone.
- **the problem predates the last deploy.**

## Reporting

Say what is broken, what you checked, and what the evidence says — including when the evidence is thin. If nothing explains it,
say that too, and suggest the next concrete step (watch the logs for N minutes, retry the deploy, take a backup before the next
attempt). Never claim it is fixed without re-running `./sv status` and the app's logs to confirm.
