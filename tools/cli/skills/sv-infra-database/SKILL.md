---
name: sv-infra-database
description: "Look into and change how database connections are shared out on this Sovereign instance: pools, role limits, the server's maximum, the pooler. Use when logs say too many connections, status or doctor warns that a limit is near, a deploy is refused for its connection budget, or an app that needs a database is to be added and few connections are left."
---

# Database connections

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. Looking is free; `./sv push` and `./sv deploy` only when the operator has said yes, each time.

## 1. How it works

Each app has a database role with a limit of its **pool size plus 2**, and `sv` gives the app that pool size. That assumes one pool for
each app, and **some software opens several, each of the full size**. So a burst can go over the limit even though no pool is full, and
queries fail with `too many connections for role "…"`. Raising `connections` alone does not cure it: every pool grows with the limit.

Core and any app can be like this. To know, read the source at the version that runs: look for where a pool is made (`new pg.Pool`, `new Pool`) and
for what opens the stores at start; a bundler can also load one module more than once, and each copy makes its own. Count again when a version
changes. `overrides/compose/` shows what has been done about it here already.

## 2. Look

```bash
./sv database      # each pool and limit, and how many are left to share out
./sv status        # what is open at this moment
# refusals by hour (UTC) and role; the first line is how far back the log goes
./sv logs database --lines 3000 | sed -nE '1p; s/^([0-9-]+ [0-9]{2}):.*too many connections for role "([^"]+)".*/\1h \2/p' | uniq -c
```

Bursts last seconds, so `status` nearly always looks fine: trust the log. Then find the trigger in the app's own log at that minute.
It may be a job at a fixed hour, or many requests at once.

## 3. Choose the change

**An app with several pools** (the usual case): make each smaller, so that pools × size fits `connections`. In
`overrides/compose/<app>.yml`, with a comment saying why:

```yaml
services:
  app: # `core` for core
    environment:
      NOTES_POSTGRES_POOL_MAX: '4' # 3 pools of 4, within connections: 12
```

`SV_POSTGRES_POOL_MAX` for core; an app's README or `.env.example` says what its own is called. Software that has no such setting can only be
given a limit high enough. Do not go under 2. Requests then wait for a connection instead of failing; if they wait long, raise both
numbers together. When the app is fixed to share one pool, delete the override.

**The limits:**

```bash
./sv app update NAME --connections N     # one app; its role may then hold N + 2
./sv database set --core N               # core
./sv database set --max-connections N    # the server's total
```

`sv` refuses what does not fit the server. Changing the total **restarts the database server**, and every app loses it for a moment: do
it at a quiet hour. More connections take more memory, which `sv` does not report on: ask how much the machine has, and go up in steps, 150 to
200 and not to 500. `./sv app update` drops comments inside the entry it changes: put them back.

**The pooler** (`./sv database pooler enable`) serves only apps whose manifest declares `database.pooling: transaction`.
The command says which would go through it; it only changes `suite.yml`, so
`./sv database pooler disable` undoes it before a push.

## 4. Push, deploy, verify

Show `git diff` and `./sv database`, and say which containers restart (for core, a short break in signing in everywhere) and that no
backup is taken. Afterwards run step 2 again. No refusals right after a deployment proves little: say when the next burst would be due,
and look again after it.

## Hard stops

- Never change `database.version`: the toolkit refuses it on a running instance.
- Never connect to the database, or run SQL.
- Never lower a limit to make room without checking that app's pools against it.
