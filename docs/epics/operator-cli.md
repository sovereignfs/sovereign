# Epic 13: Operator CLI

> An operator goes from an empty folder to a running instance, adds apps, and keeps up with upstream, with one command
> line.

## Status

⏳ In Progress. [RFC 0002](../rfcs/0002-deployment-strategies.md) is accepted

## Overview

`@sovereignfs/create` makes a small repository the operator owns, which pins the toolkit. `./sv`, run from it, changes only
its files. `sv apply` runs on the
server and makes it match them. `sovereign-admin`, in core's image, registers apps. This epic follows the RFC's rollout,
and the hardest part, `sv apply`, comes before the commands that drive it.

## Related

- [docs/rfcs/0002-deployment-strategies.md](../rfcs/0002-deployment-strategies.md): the design, the alternatives, the open questions
- [docs/specs/operator-cli.md](../specs/operator-cli.md): what the CLI must do, and where every task below is checked
- [contracts/suite.md](../../contracts/suite.md) and [contracts/app-manifest.md](../../contracts/app-manifest.md): the files it reads
- [docs/specs/core-app.md](../specs/core-app.md): §3.5, §3.7.4, §3.15, §3.16
- [contracts/env.md](../../contracts/env.md): the rules an app's variables follow
- Epic 12 releases the image that this epic deploys
- [docs/workstreams/0001-operator-workflow.md](../workstreams/0001-operator-workflow.md): the order 13.13–13.19 are built in, and the decisions behind them
- [docs/workstreams/0002-test-instances.md](../workstreams/0002-test-instances.md): 13.20–13.21, and the decisions behind them
- [docs/research/0003-database-connections.md](../research/0003-database-connections.md): why 13.22–13.26, and in that order
- [docs/rfcs/0003-apps-of-their-own.md](../rfcs/0003-apps-of-their-own.md): 13.27–13.30, and the SDK's 14.11
- [docs/rfcs/0011-hosting-other-apps.md](../rfcs/0011-hosting-other-apps.md) and
  [workstream 0013](../workstreams/0013-hosting-other-apps.md): 13.37–13.39

## Tasks

#### ✅ 13.1 — The specifications

**Goal:** What the CLI must do, what an instance repository holds and what an app must provide are written down before any
of it is built.

**Priority:** 1.

**Deliverables:**

- `docs/specs/operator-cli.md`: every command, the steps of `sv apply`, deploying, secrets, upgrades and recovery
- `contracts/suite.md` and `contracts/app-manifest.md`, with JSON Schemas under `contracts/schemas/`, and a test that holds the documents'
  examples to them
- The RFC's outcome in core's spec: `sovereign-admin`, the managed key and the system actor (§3.7.4)
- The shared variable names apps are given, in `contracts/env.md`

**Dependencies:** 12.4

**Spec reference:** §3.7.4, §3.15; RFC 0002

**Review checklist:**

- No app is named
- Every field has one meaning, and a rule for what happens when the schema version changes
- Every failure of `sv apply` has a stated result, and running it again is defined at every step

#### ✅ 13.2 — `sovereign-admin` in the image

**Goal:** Something inside the container can register an app, under every rule the Console follows.

**Priority:** 2.

**Deliverables:**

- A `system` actor for `ClientRegistry`, and an architecture test that only this command's entry point builds one
- A managed key on clients, in a migration on all three databases, and the Console's note on managed apps
- `sovereign-admin apps ensure|list|rotate-secret|remove`, bundled into the image
- `pnpm docker:smoke` runs it

**Dependencies:** 13.1

**Spec reference:** §3.7

**Review checklist:**

- Every write goes through `ClientRegistry`, and each is logged
- `ensure` run twice changes nothing and makes one client
- The image gains no package manager and no `tsx`

#### ✅ 13.3 — `sv apply`: the base

**Goal:** A hand-written `suite.yml` becomes a running core behind a proxy, and running it again changes nothing.

**Priority:** 3.

**Deliverables:**

- `tools/cli`, in the workspace and CI's change classification, with its licence
- Steps 1 to 5, 8 and 9 of the RFC's `sv apply`: checks, a lock, rendering, networks, PostgreSQL, Caddy, core, verifying,
  releases and `state.json`
- Generated secrets on the server, and the refusals of operator-cli §6.5
- Certificates in both `tls` modes, `per-host` and `internal`
- `overrides/` for core, the proxy and the database (`contracts/suite.md` §5)
- A small test app, with a manifest, for this task and 13.4 to deploy
- A CI job that runs it against real Docker, twice, and stops it after each step and resumes

**Dependencies:** 12.3, 13.1

**Spec reference:** operator-cli §6, §7, §9.2; core-app §3.15

**Review checklist:**

- A second run changes nothing
- A run stopped after any step finishes when run again
- No secret reaches a log or the release directory's world-readable files

#### ✅ 13.4 — `sv apply`: apps

**Goal:** Listing an app in `suite.yml` gives it a sign-in, and a hosted one a subdomain and a database.

**Priority:** 4.

**Deliverables:**

- Steps 6 and 7 of `sv apply`: database and role, client, environment, container, health check, proxy entry
- One network per app, with every public name aliased to the proxy
- External apps, which get only a client
- Reading the manifest from an image's label, or a given address
- Purging: `--purge`, its typed confirmation, and step 7 deleting the app's data after backing it up (operator-cli §6.2)
- `overrides/` for each app
- The two-app acceptance test: two apps and an external one up together, kept apart, a failing one stopping only itself, removal and purge, against real Docker (the sign-in half, moving between apps with no second password and signing out of core ending both, needs an app that signs in and is done by hand on the first real instance, operator-cli §13)

**Dependencies:** 13.2, 13.3

**Spec reference:** operator-cli §6.1, §6.2, §6.4; `contracts/app-manifest.md`; core-app §3.6.5, §3.7.4

**Review checklist:**

- An app cannot reach another app's container or database
- A failing app stops only itself
- Removing an app keeps its data, and only a purge deletes it
- A run stopped between making a client and saving its secret gives the app a new secret

#### ✅ 13.5 — Commands on the operator's machine

**Goal:** An operator never edits `suite.yml` by hand unless they want to.

**Priority:** 5.

**Deliverables:**

- `@sovereignfs/create`: `instance <dir>`, `git init`, `--remote`, the toolkit pinned and installed, the `./sv` script
- `sv setup`, `sv app add|update|remove|list`, `sv secret set|remove|list|rekey`, `sv push`
- Secrets encrypted to the operator's key and the server's, and a plain text check on push
- `--json` on read commands, and the exit codes of operator-cli §11

**Dependencies:** 13.1

**Spec reference:** operator-cli §2, §3, §4, §9.1; `contracts/suite.md`

**Review checklist:**

- These commands change only files
- `./sv` never fetches anything but what the lockfile names

**Not here:** `app <dir>`, the Next.js app template (13.11), and the server's own key as a recipient, which `sv server bootstrap` adds (13.6).

- A plain value never reaches the disk or the command history
- `sv push` stages only known files

#### ✅ 13.6 — Deploying over SSH `[parallel]`

**Goal:** `sv deploy` works from a laptop to a server on a home network, with no GitHub.

**Priority:** 6.

**Deliverables:**

- `sv server bootstrap`: Docker, directories, the server's key, a deployment key limited with `command=`, address pools
- `sv deploy --ssh`: refuses unpushed work, sends the commit as an archive, runs `sv apply` from the pinned image
- `sv status`, `sv logs`, `sv doctor`, `sv app show`, `sv secret rotate`
- The toolkit as an image (`tools/cli/Dockerfile`), which is what the server runs; publishing it is 13.7

**Not verified here:** following the guide on a new virtual machine, and Docker's installation on one. The checklist's last item is done by hand on the first real instance (operator-cli §13).

**Dependencies:** 13.4

**Spec reference:** operator-cli §7, §8.1, §8.3, §9.3

**Review checklist:**

- The deployment key gives no shell
- The server holds no credential for the repository
- Following the guide on a new virtual machine reaches a healthy instance

#### ✅ 13.7 — Publishing and upgrading

**Goal:** An operator starts from `npm create`, and takes an update with one reviewed change.

**Priority:** 7.

**Deliverables:**

- A `cli-vX.Y.Z` tag publishes `@sovereignfs/cli`, `@sovereignfs/create` and `ghcr.io/sovereignfs/cli`, by the same guards
  as core
- `suite.lock`, holding the image digest that matches the pinned toolkit
- `sv upgrade`, including rewriting `suite.yml` when its schema changes
- A CI job that deploys the previous release and upgrades it

**Not done here:** the CI job that deploys the previous release and upgrades it needs a published release to start from; it is added with the first release (12.3). The workflow itself, the package rules for a tool, and `sv upgrade` are tested; the publish has not run.

**Dependencies:** 13.6

**Spec reference:** operator-cli §5, §10.1; `contracts/suite.md` §2, §4

**Review checklist:**

- Images run by digest
- Every past schema version upgrades cleanly

#### ✅ 13.8 — Backup, restore and rollback

**Goal:** A lost server is a recovery, not a rebuild from nothing, and a bad deployment can be undone.

**Priority:** 8.

**Deliverables:**

- `sv backup` and `sv restore`: every database and the server's secrets, encrypted to the operator's key. `sv restore` runs
  `sovereign-admin instance restored` before core starts for people, and fails if it does not succeed (operator-cli §10.2)
- `sv rollback`, refusing when core's version would go backward
- A backup before any deployment that changes core or the database server

**Dependencies:** 13.6

**Spec reference:** operator-cli §10.2, §10.3

**Verified here:** against real Docker, an instance with an app holding data in its database and a volume is backed up, lost with every container, volume and the state directory, and restored on a fresh state directory: the app's data, its client and its secret come back, and what was written after the backup does not. People staying signed in to their apps is not tried: a restore ends every session by design (core-app §4.4).

**Review checklist:**

- A backup restored to a new machine gives a working instance, with people still signed in to their apps
- A backup cannot be read with what the server holds

#### ✅ 13.9 — Deploying from GitHub `[parallel]`

**Goal:** A push can deploy without the operator's machine, and without GitHub holding a secret that decrypts anything.

**Priority:** 9.

**Deliverables:**

- A reusable workflow in this repository, pinned by the CLI's version, and the thin one `@sovereignfs/create` writes
- `sv deploy --github`

**Not verified here:** a run on a GitHub runner against a real server. The workflow is tested for what it holds and how it is pinned, and `sv deploy --ci` against a fake server, with the key and the host key written to files that are gone afterwards.

**Dependencies:** 13.7

**Spec reference:** operator-cli §8.2

**Review checklist:**

- A runner decrypts nothing
- Every action is pinned to a commit

#### ✅ 13.10 — The operator's guide

**Goal:** Someone who has not seen this repository can run an instance from the documents alone.

**Priority:** 10.

**Deliverables:**

- `docs/operating.md`: from an empty folder to two apps, updating, backing up, and what to do when a deployment fails
- `docs/deploying.md` points to it, and keeps the plain Compose route

**Not verified here:** the guide has not been walked through on a new machine. It was written from the commands as built, and its commands, flags and promises were checked against them. Walking it is the first thing to do with the first release.

**Dependencies:** 13.8

**Spec reference:** operator-cli §13

**Review checklist:**

- Walked through as written on a new machine

#### ✅ 13.11 — The app template

**Goal:** `npm create @sovereignfs app <dir>` makes a Next.js app that can be hosted as it stands.

**Priority:** 11.

**Deliverables:**

- Its design, in `docs/specs/operator-cli.md`, replacing the line that reserves it. `support/sovereign-plugin-template` is a possible
  starting point, though it was built for the plugin model
- A template that meets `contracts/app-manifest.md`: sign-in through the SDK, `@sovereignfs/ui`, a health route, a back-channel logout
  route, its own migrations, an image, and the manifest label
- CI that creates an app from it, builds it, and hosts it with `sv apply`

**Verified:** a generated app was installed against this repository's packages, type-checked and built with Next.js. The test that builds its image and hosts it with `sv apply` (`app-template.docker.test.ts`) is run by CI. It also found that `@sovereignfs/ui`'s published bundle imported a CSS file that is not in `dist/` (fixed in `ui` 0.89.1, with a build check), and that a Server Component cannot import the bundle directly (the template re-exports it from a client module).

**Dependencies:** 13.4, 14.3

**Spec reference:** operator-cli §2, §2.2; `contracts/app-manifest.md`

**Review checklist:**

- A new app is hosted with no change to what the template made
- The template stays in step with the manifest and the SDK, by that CI job

#### ✅ 13.12 — The specification for the operator workflow

**Goal:** What an operator needs after the first deployment, adding apps from their repositories, upgrading them, rolling back to a
chosen release, and backing up to somewhere other than their own machine, is written down before any of it is built.

**Priority:** 12.

**Deliverables:**

- `docs/specs/operator-cli.md`: apps from git and app upgrades (§4.2.1), the app template's publish workflow (§2.2), a backup before an
  app changes version (§6.1), scheduled backups (§6.4.3), destinations and one-app backups (§10.2.2), rollback to a named release
  (§10.3), the newest published core in `sv upgrade` (§10.1), more commands from GitHub and servers its runners cannot reach (§8.2), and
  the acceptance items that go with them (§13)
- `contracts/suite.md`: an app's `source` (§1.7) and `backup` (§1.8)
- Tasks 13.13–13.19, and [workstream 0001](../workstreams/0001-operator-workflow.md), which orders them

**Dependencies:** 13.11

**Spec reference:** operator-cli §2.2, §4.2.1, §6.1, §6.4.3, §8.2, §10; `contracts/suite.md` §1.7, §1.8

**Review checklist:**

- `sv server bootstrap`, `sv push` and `sv deploy` stay three commands
- The server still builds nothing and holds no credential for a repository, and a runner still decrypts nothing
- Every new command says what it changes, and what it refuses

#### 📋 13.13 — The SSH path, walked on a server

**Goal:** `docs/operating.md` is followed as written, over SSH, to a running core that people can sign up to, and what it finds is fixed.

**Priority:** 13.

**Deliverables:**

- A walk from an empty folder with the published toolkit: `npm create`, `sv setup`, `sv server bootstrap`, `sv push`, `sv deploy`,
  `sv doctor`, `sv status` and `sv logs`, on a machine that is not the operator's (a virtual machine, or a server in a container with
  `/var/lib/containerd` as a volume), as a user who is not root
- `environment: development` with Mailpit: an account signed up and verified through `sv mail`
- A second `sv deploy` that changes nothing, and a reboot that core comes back from
- A fix for each finding, and the guide corrected where it is wrong

**Dependencies:** 13.12

**Spec reference:** operator-cli §13 (1, 2); `docs/operating.md`

**Review checklist:**

- Every command was run as the guide says, and its output read
- Each finding has a fix, or a reason it is not one, in the pull request

#### 📋 13.14 — Upgrades for core and apps

**Goal:** An operator moves core to its newest release, and an app to its next, with one command each, and can review the change before
it is deployed.

**Priority:** 14.

**Deliverables:**

- `sv upgrade` takes core to the newest published release within the toolkit's range, never older than `newestCore` and never backward
- `sv app upgrade [NAME | --all] [--to X.Y.Z]`: the newest release of each app's image whose manifest accepts the instance's core, with
  versions and scopes shown, and files written for review
- `sv apply` takes a backup before an app's version changes

**Dependencies:** 13.13

**Spec reference:** operator-cli §4.2.1, §6.1, §10.1

**Review checklist:**

- Nothing moves backward
- An app whose manifest excludes the instance's core is refused, naming the core it needs
- A scope an upgrade adds is shown and asked about

#### 📋 13.15 — Apps from git

**Goal:** An app's repository publishes its own image, and an operator adds the app by naming the repository.

**Priority:** 15.

**Deliverables:**

- `.github/workflows/publish.yml` in the app template: linux/amd64 and linux/arm64 images on `vX.Y.Z` tags, with the manifest label,
  published to `ghcr.io/<owner>/<repository>`
- `sv app add NAME --git URL [--tag X.Y.Z]`, which resolves the image and then does what `--image` does, and records `source`
- `sv app upgrade` follows `source`

**Dependencies:** 13.14

**Spec reference:** operator-cli §2.2, §4.2.1; `contracts/suite.md` §1.7

**Review checklist:**

- An app made from the template, tagged once, is hosted with `sv app add --git` and nothing else
- A repository with no published image is refused, and told how to publish one
- The server pulls by digest and holds no credential for the repository

#### 📋 13.16 — Rollback to a chosen release `[parallel]`

**Goal:** A bad deployment can be undone to any release the server still keeps, not only the last one.

**Priority:** 16.

**Deliverables:**

- `sv rollback --list`, with each kept release's commit, date, and the versions of core and each app it ran
- `sv rollback --to RELEASE`, with the refusals of §10.3, and for an app that goes back, the backup taken before its version changed

**Dependencies:** 13.13

**Spec reference:** operator-cli §10.3

**Review checklist:**

- A release with an older core is refused, and the refusal points to `sv restore`
- Rolling an app back says, before it runs, that its migrations stay

#### 📋 13.17 — Scheduled backups to S3, and one app's backup

**Goal:** Backups leave the server on their own, on a schedule, to storage the operator chooses, and one app can be backed up and
restored alone.

**Priority:** 17.

**Deliverables:**

- `backup` in `suite.yml` and its schema; `sv-backup`, run by `sv apply` when a schedule is set; retention by `keep`
- The `s3` destination, with its credentials as operator secrets under `backup`
- `sv backups` and `sv restore --from BACKUP` (one app's backup is 13.31)
- A failed scheduled backup in `sv status` and `sv doctor`

**Dependencies:** 13.13

**Spec reference:** operator-cli §6.4.3, §10.2.2; `contracts/suite.md` §1.8, §3

**Review checklist:**

- What reaches the destination cannot be read with what the server holds
- `sv restore --from` reads the destination with the operator's own access, never the server's
- `keep: 0` needs no permission to delete

#### 📋 13.18 — Backups to git and SFTP `[parallel]`

**Goal:** A git repository or a machine reached over SSH can be the destination as well as S3.

**Priority:** 18.

**Deliverables:**

- The `git` destination: one parentless commit per backup on `backup/<timestamp>`, parts of at most 95 MB with their SHA-256,
  retention by deleting branches, and `sv push` refusing the instance's own repository
- The `sftp` destination, with its host key pinned

**Dependencies:** 13.17

**Spec reference:** operator-cli §10.2.2; `contracts/suite.md` §1.8

**Review checklist:**

- A backup over 100 MB reaches a GitHub repository and is restored from it
- Deleting old backups frees what they held

#### 📋 13.19 — More from GitHub, and servers its runners cannot reach

**Goal:** An operator deploys, rolls back and backs up from GitHub Actions, to a server on the internet or on a private network, with
the runner still holding nothing that decrypts.

**Priority:** 19.

**Deliverables:**

- Manual commands in the thin workflow: `deploy`, `rollback`, `backup`, and `app-upgrade`, which opens a pull request
- The deployment key allowing exactly `version`, `deploy`, `rollback` and `backup`
- A self-hosted runner (the workflow takes its labels) and a Tailscale step, documented in `docs/operating.md`
- The first run on a GitHub runner against a real server, which 13.9 could not do

**Dependencies:** 13.16, 13.17

**Spec reference:** operator-cli §8.2, §8.3

**Review checklist:**

- A runner decrypts nothing, and receives no backup
- Bootstrap and restore cannot be run from GitHub
- Every action is pinned to a commit

#### ✅ 13.20 — Core knows what the instance is for

**Goal:** Core is told whether it is a development, staging or production instance, so that what only a test instance may do can be refused anywhere else, and a mistake cannot read as a permission.

**Priority:** 20.

**Deliverables:**

- `SV_ENVIRONMENT` in core's configuration: `development`, `staging` or `production`, `production` when unset, and any other value a start-up error. Declared in `apps/core/.env.example` and in core-app §3.15's table
- `sv apply` gives core `SV_ENVIRONMENT` from `environment` in `suite.yml`; `core.env` cannot set it (the schema and `suiteProblems` refuse it, as they refuse the other names the deployment provides)
- The spec's "not built yet" notes for this removed

**Dependencies:** 13.12

**Spec reference:** core-app §3.15.1; operator-cli §6.4; `contracts/suite.md` §1.1.1, §1.2

**Review checklist:**

- An instance with no `environment` is told `production`
- A value that is not one of the three stops core, naming the three
- `core.env` setting `SV_ENVIRONMENT` is refused, with or without `_FILE`

#### ✅ 13.21 — Seeding development and staging instances

**Goal:** A development or staging instance can be tried at once, with accounts to sign in as and an app to sign in from, and a production instance can never be seeded.

**Priority:** 21.

**Deliverables:**

- `sovereign-admin seed [--json]`: an owner, an admin and an ordinary person at `@sovereign.local`, and one public sample app made through the registry as the system actor; idempotent; refused when `SV_ENVIRONMENT` is not `development` or `staging`, and when any account that is not a seed account exists
- Passwords by environment: one documented password on `development` (`SEED_PASSWORD` to change it), a random one of at least 24 characters per account on `staging`, written once to the command's output and never logged or shown again
- `pnpm seed` moved onto the same code, keeping its rule that core's address must be on the machine
- `sv seed [--json]`: refused on production before it connects, not available to the deployment key, and the passwords never written to a file
- `docs/operating.md`: how to seed and sign in; the "not built yet" notes removed from the specs

**Verified here:** `sovereign-admin seed`, built as the image builds it and run with plain Node on a SQLite file, is refused on production and on an unset environment (exit 3), makes the accounts with random passwords and the sample app on staging, and keeps what is there when run again; `pnpm seed` does the same on a development address and refuses an instance that holds a real account. `sv seed` is tested against a fake server, and the server's side against a fake Docker.

**Not verified here:** `sv seed` against a real server over SSH, which needs a published core that has the seed, and the seeded sample app signing a person in.

**Dependencies:** 13.20

**Spec reference:** core-app §3.15.1, §3.7.4; operator-cli §4.4; `contracts/suite.md` §1.1.1

**Review checklist:**

- Each of the two checks refuses on its own: the environment alone, and an existing real account alone
- Running it twice makes nothing the second time
- A staging password cannot be read back from anywhere after it is shown
- The sample app's redirect is settled against core-app §3.7.3 and holds on a development machine and on a server

#### ✅ 13.22 — Connection guardrails

**Goal:** No app can take every connection the database server has, and core, which everyone signs in through, always has its own.

**Priority:** 22.

**Deliverables:**

- `suite.yml`: `database.maxConnections` (default 100), `database.connections.core` (default 20) and `.app` (default 10), and
  `apps.<name>.connections`, in the spec and the schema
- `sv apply` sets `max_connections` on the database server only when it is not 100, saying before it does that a change restarts it;
  sets each role's `CONNECTION LIMIT` on every deployment, to its pool size plus 2; and gives each pool its size
  (`SV_POSTGRES_POOL_MAX`, `<PREFIX>_POSTGRES_POOL_MAX`)
- The app template reads `<PREFIX>_POSTGRES_POOL_MAX` instead of its fixed 10
- A budget check: limits that add up to more than the server allows, less the superuser's reserve, are refused by `sv apply` when the
  operator set them, and warned about when they did not (the manifests, which say which apps have a database, are read there)

**Verified here:** the limits, the pool variables, the server's setting, the restart notice and the budget are tested against a fake Docker, and the
new tests were seen to fail without the change. A real PostgreSQL 18 was run with `max_connections` given by command, a role limited
to 3, and three connections held: the fourth was refused ("too many connections for role"), and lowering the limit ended none of the three.

**Not verified here:** a deployment of this to a real server, and the default numbers: what an app holds under load was not measured,
so 10 and 10 stay what core's and the template's pools already are.

**Dependencies:** 13.20

**Spec reference:** operator-cli §6.4; `contracts/suite.md` §1.3, §1.7; `contracts/app-manifest.md` §3; `contracts/env.md` §2

**Review checklist:**

- An instance that sets nothing behaves as today: the limits are at least what each pool already uses
- A changed limit takes effect on the next deployment, and a lower one does not cut connections in use
- The budget is refused before anything is written

#### ✅ 13.23 — Configuring and seeing the database from sv

**Goal:** An operator sets the database's limits with `sv`, never by editing a file, and can see how close the instance is to them.

**Priority:** 23.

**Deliverables:**

- `sv database`: the server's version, `maxConnections`, every limit and the budget left
- `sv database set [--max-connections N] [--core N] [--app N]` and `sv app update NAME --connections N`, which write `suite.yml`,
  check the budget and refresh `suite.lock`, and change nothing on the server
- `sv doctor` and `sv status`: the connections each role holds against its limit, and the server's total against `max_connections`,
  answered by a request the server already takes
- `docs/operating.md`: when and how to change them

**Verified here:** the commands, the refusals and the displays are tested with a fake server, and the new tests were seen to fail against the
old code. The query that counts the connections was run against a real PostgreSQL 18 with two limited roles holding three connections:
it returned `max_connections`, the three open (not counting itself), and each role's use against its limit, and left the superuser out.

**Not verified here:** `sv status` and `sv doctor` against a real server over SSH, which needs a published toolkit that has this.

**Dependencies:** 13.22

**Spec reference:** operator-cli §4.1, §4.2, §4.4

**Review checklist:**

- No limit can be set that the budget refuses
- The connection counts are read without a password leaving the server

#### ✅ 13.24 — A new lock on an older server `[parallel]`

**Goal:** A release that adds to `suite.lock` deploys to a server bootstrapped by an older toolkit, and a hand-edited `suite.yml` cannot
leave the lock behind. Both stopped the first real deployment.

**Priority:** 24.

**Deliverables:**

- `sv deploy` brings the server's toolkit to the one `suite.lock` pins before it sends the commit, over the operator's own access, as
  `sv server bootstrap` installs it; a runner's deployment key, which cannot, is told to bootstrap
- `sv push` refreshes a lock that no longer matches `suite.yml` (resolving what changed, keeping what did not), as the spec says `sv`
  must, instead of refusing it with no way out; `sv upgrade --finish` counts an image added to the lock as a change
- A refused lock says what to do, once (it is printed twice today), and `sv doctor`'s note that the next deployment updates the
  server's toolkit becomes true

**Verified here:** the tests were seen to fail against the old code. `sv push` writes a stale lock again, keeping the digest of what did not
change and asking the registry only for what did, and writes nothing when another check then fails; a lock that is not valid is not
rewritten. `sv upgrade --finish` counts an image added or removed as a change. `sv deploy` asks `doctor` which toolkit the server runs and,
when it is not the pinned one, runs a short script as root (`sudo -n` for another user), before it sends anything; a runner does not, and is
told to bootstrap or deploy from the operator's machine. The refusal is said once. The script is checked to be a program a shell reads and to
take only an image by digest.

**Not verified here:** the script on a real server, with Docker pulling the image, and a deployment over SSH to a server whose toolkit is
older, which needs a published toolkit and a machine.

**Dependencies:** none

**Spec reference:** operator-cli §4.5, §5, §8.1, §8.3, §8.4, §10.1

**Review checklist:**

- A lock with an image the server's toolkit does not know deploys without running bootstrap by hand
- Nothing the deployment key may do widens

#### ✅ 13.25 — Apps that can be pooled `[parallel]`

**Goal:** An app can say it works through a transaction pooler, and the app template does, so that turning a pooler on changes nothing
for an app that has not said so.

**Priority:** 25.

**Deliverables:**

- The app manifest gains `database.pooling: transaction` (absent means the app needs a session), in the contract and its schema
- Every app with a database is also given `<PREFIX>_POSTGRES_DIRECT_URL`, the server itself, in the contract and `contracts/env.md`
- The template uses a small direct pool for its migrations and its token-refresh lock, everything else through
  `<PREFIX>_POSTGRES_URL`, and declares `transaction`
- `sv app add` and `sv app upgrade` show whether an app can be pooled (`sv app upgrade` is task 13.14, not built yet: it shows it when it is)

**Verified here:** the tests were seen to fail against the old code. The schema takes `database` as a boolean or `{ pooling: transaction }` and
refuses anything else; `hasDatabase` and `canPool` are the only readers of it, so an app whose database is an object is budgeted and given its
role like any other. `sv apply` gives every app with a database both addresses as secret files, the same address while no pooler runs, and
neither to an app with none. `sv app add` says whether an app can be pooled from its manifest alone. The template's migrations and token lock take
their connections from a direct pool of two, which comes out of the app's own pool size so its role's limit still holds, and the template falls
back to the pooled address when an older instance gives no direct one.

**Not verified here:** the template built into an image and hosted by `sv apply` against real Docker (`pnpm test:docker`), and a real
PostgreSQL behind a pooler, which is the next task.

**Dependencies:** 13.22

**Spec reference:** `contracts/app-manifest.md` §2, §3; `contracts/env.md` §2; operator-cli §2.2

**Review checklist:**

- An app made before this keeps working, with no change to it
- No session-scoped statement in the template is left on the pooled address

#### ✅ 13.26 — An optional PgBouncer

**Goal:** An operator with many apps turns on a connection pooler with one command, and off again, and the guardrails still hold.

**Priority:** 26.

**Deliverables:**

- `ghcr.io/sovereignfs/pgbouncer`, built from Alpine's package, for linux/amd64 and linux/arm64, released with the toolkit and pinned
  by digest in `suite.lock` (`images.pooler`)
- `database.pooler` in `suite.yml`; `sv database pooler enable [--pool-size N] [--max-clients N]` and `sv database pooler disable`
- `sv apply` runs `sv-pooler` in transaction mode on the database server's network and each app's, with an `auth_file` in `secrets/`
  made from the role passwords it generated (SCRAM); points an app's `<PREFIX>_POSTGRES_URL` at it only when the app's manifest says
  `transaction`; never routes core through it; keeps each app's pool within its role's limit; and removes it when it is turned off
- `sv status` shows the pooler's pools; `docs/operating.md` says when to turn it on

**Built as:** the image is `tools/pgbouncer`, published by the toolkit's own release job at the toolkit's version; the budget counts a pooled app
at what the pooler may open for it plus the direct address and the headroom, so more apps fit, and refuses pooled apps that may open more
connections than `maxClients`; an app's container carries a label only while it is pooled, so a change of route recreates it and an
instance that never turns the pooler on is not touched.

**Verified here:** the tests were seen to fail against the old code. `sv apply` against the fake Docker: the pooler's files from the generated
role passwords, its networks (core's and each pooled app's, no other), no published port, a reload when its files change and none when they do not,
removal with its files when it is turned off, and the same password back when it is turned on again; core and unpooled apps never routed through
it; role limits; the refusal for too many clients. `sv database pooler`, `sv database` and `sv status` with a fake server. The image was built
and run against a real PostgreSQL 18 with the files `sv apply` writes: SCRAM through the pooler worked, a wrong password, another app's role and the
console over the network were refused, twelve clients at once held three server connections, `SHOW POOLS` read as `sv status` parses it, the
healthcheck passed, a reload after an in-place edit took the new pool size, and a role limited to nine refused the tenth connection. The build
found that Alpine's package makes no `pgbouncer` account, which the Dockerfile now makes.

**Not verified here:** the published image on both architectures, and a deployment over SSH to a real server.

**Dependencies:** 13.23, 13.24, 13.25

**Spec reference:** operator-cli §4, §6.4; `contracts/suite.md` §1.3, §2

**Review checklist:**

- An app that has not declared `transaction` connects directly, pooler or not
- The pooler holds no credential the server did not generate, and publishes no port
- Turning it off and on again loses nothing

#### ✅ 13.27 — Apps of their own: the specifications

**Goal:** What an app is, how its manifest is kept, and what manifest 2 and the SDK's notice verifiers promise are written down, and the
documents' tests hold them, before any of it is built.

**Priority:** 1.

**Deliverables:**

- `contracts/app-manifest.md`: the manifest is the file `sovereign.manifest.json` at the app's source root and the image label is made from it; `PORT`
  is given to every app and an app listens on it; manifest 2 (a lower-case `prefix` that is the default app name, an optional `signIn`, sized
  `generate` entries); manifest 1 as a short list of differences (§5.1)
- `contracts/schemas/app-manifest-v2.schema.json`
- `contracts/env.md` §1, `contracts/suite.md` §1.7, operator-cli §2.2, §4.2, §6.1, §6.4.1 and sdk §9.2, as [RFC 0003](../rfcs/0003-apps-of-their-own.md) says
- `scripts/__tests__/operator-specs.test.ts` holds the examples to the schemas, the rules to the schema, and §5.1 to manifest 1

**Built as:** an app with no `signIn` has no client and no launcher entry, so `icon` and `launch` are refused for it rather than ignored; the
schema says so with `if`/`then`/`else`. `generate` names are checked once each by the toolkit, since a schema cannot say it across two forms of an entry.

**Dependencies:** RFC 0003 accepted, 13.26

**Spec reference:** RFC 0003; `contracts/app-manifest.md` §1–§5; operator-cli §2.2, §4.2

**Review checklist:**

- No app is named
- Manifest 1 still means what it did, and its schema is unchanged
- Every rule the prose states is refused by the schema, and a test says so

#### ✅ 13.28 — `@sovereignfs/manifest`, and `PORT`

**Goal:** One package says what a valid manifest is for the toolkit and for an app's build, and every hosted app listens where the proxy looks.

**Priority:** 2.

**Deliverables:**

- `packages/manifest` (`@sovereignfs/manifest`, MPL-2.0): every schema version, `validate`, `normalise`, and `sovereign-manifest check | label |
docker-args`
- `tools/cli` validates through it, replacing its own copy of the schema; `sv` gives every hosted app `PORT` from the manifest's `port`
- The app template: `ARG PORT` in the Dockerfile, no copy of the manifest and no `scripts/manifest.mjs`, `sovereign-manifest check` as its check, and
  `.github/workflows/publish.yml` building with `docker-args` (operator-cli §2.2)
- Published on its own tag, `manifest-vX.Y.Z`, like the other libraries, and checked by `pnpm packages:check` (`docs/releasing.md`)

**Built as:** the package reads manifest 1 only, and holds the structure for more (`schemas`, `supportedVersions`, `normalise`), so 13.29 adds a
version and not a mechanism. `RELEASE.manifests` is its `supportedVersions`, so the toolkit reads what the package does. The toolkit's one
copy of the manifest schema went with it; `Manifest` in `tools/cli` is the package's type. `validate` also holds a rule the toolkit never
checked, that a `generate` name begins with the app's prefix (§2.5), which `contracts/env.md` §1 always said. The command's `docker-args` is
one quoted line for `eval`, or with `--format github` the two lines `docker/build-push-action` takes as `labels` and `build-args`. The
Dockerfile stops a build without the port, saying how to build, so an image cannot listen where the instance does not look. The template stays on
manifest 1, with its upper-case prefix, until 13.29. `scripts/lib/package-check.ts` now holds a library's `bin` to a tool's rules.

**Verified here:** the package's tests and the toolkit's, `create`'s, and the packaging check (`pnpm packages:check` packs and dry-run publishes
the package). `sovereign-manifest` was run from its build on a good and a bad manifest, and its `eval` output was passed to a stand-in for
`docker` with a name holding `'`, `"` and `$HOME`, which arrived as single arguments. The template's image test (`pnpm test:docker`) builds the app with the
command and checks the label, the exposed port and the refusal of a build with no port.

**Not verified here:** the publish workflow the template carries (it runs only on a pushed tag), and a published `@sovereignfs/manifest`: until
`manifest-v0.1.0` is tagged, `npm create @sovereignfs app` cannot resolve the app's lockfile.

**Dependencies:** 13.27

**Spec reference:** `contracts/app-manifest.md` §1, §3, §4; operator-cli §2.2, §6.4.1

**Review checklist:**

- The label of an image built the template's way equals the file, and the image listens on the manifest's port
- A manifest 1 image is still hosted, and now given `PORT`
- Nothing in `tools/cli` knows the schema but through the package

#### ✅ 13.29 — Manifest 2

**Goal:** An app can name itself in lower case, be hosted without signing people in through core, and ask for a secret of the size it needs.

**Priority:** 3.

**Deliverables:**

- `@sovereignfs/manifest` and the toolkit read manifest 2 beside manifest 1; `sv app add [NAME]` takes the prefix as the name; an app with no `signIn` gets
  no client, no `CORE_*` variables and no launcher entry, and `sv apply` makes secrets of the size `generate` says
- The app template moves to manifest 2

**Built as:** `@sovereignfs/manifest` has both schemas, and a test holds `supportedVersions` to the schema files under `contracts/schemas`, so a
version cannot be added without being read. `validate` takes a `generate` entry as a name or an object, and refuses a name that does not begin with the
app's variable prefix or is named twice in either form. `variablePrefix` and `secretsOf` are the two things the toolkit needs of a manifest whatever
its version, so it keeps the manifest as written and asks them. `sv apply` registers a client only for an app with `signIn`, gives it no
`CORE_*` variables otherwise, removes the client of an app whose newer release no longer signs people in (and asks core nothing on later runs), makes each secret the size
it asks for, and refuses a `launcher` for an app that has no launcher entry. `sv app add [NAME]` takes the manifest's `prefix` as the name, and asks for
one when the manifest is version 1 or the prefix is not a name an instance accepts. A secret's size applies when it is first made: one that
exists is kept, as every generated secret is. The template's manifest is `"manifest": 2` with `"prefix": "<name without hyphens>"`.

**Not as planned:** the contract said a secret was base64 and the toolkit has always made URL-safe base64, so the contract now says that. Neither
form is wrong to an app that reads both, as Fjord Web's key reader does.

**Verified here:** the new tests were seen to fail when the code that removes a dropped client, and the code that withholds core's settings from an app without
a client, were broken. The package's and the toolkit's tests, `create`'s, the template's image test (`pnpm test:docker`, which hosts the template's manifest 2 app
with a real core, registry stand-in and database), and the packaging check.

**Dependencies:** 13.28

**Spec reference:** `contracts/app-manifest.md` §2.3–§2.5, §5.1; `contracts/suite.md` §1.7; operator-cli §4.2, §6.1

**Review checklist:**

- A manifest 1 app is added, applied and upgraded as before
- An app without `signIn` has no client at core after `sv apply`, and a removed one leaves none behind
- A secret of 32 bytes decodes to 32 bytes

#### ✅ 13.30 — Retire the plugin template `[parallel]`

**Goal:** Nobody starts from `sovereign-plugin-template`, which describes a model this repository no longer has.

**Priority:** 5.

**Deliverables:**

- That repository's README says the plugin model is gone, and points to `npm create @sovereignfs app`, `contracts/app-manifest.md` and `docs/using-the-sdk.md`
- The owner archives the repository on GitHub

**Dependencies:** 13.27

**Spec reference:** RFC 0003

**Built as:** the repository's README now says the plugin model is gone, what replaced it (apps with a manifest of their own, `npm create @sovereignfs app`,
`contracts/app-manifest.md`, `docs/using-the-sdk.md`, `docs/connecting-an-app.md` and RFC 0003) and where the old guide can still be read (its last commit
before the change). It is no longer a GitHub template, its description says it is retired, and it is archived.

**Released as:** `@sovereignfs/sdk` 2.1.0 and `@sovereignfs/manifest` 0.1.0 (the first release of that package), then the toolkit, `@sovereignfs/cli` and
`@sovereignfs/create` 0.5.0, which read manifests 1 and 2. A scaffold from the published `create` is a valid manifest 2 under the published package's `check`.

**Review checklist:**

- No page in this repository sends a reader to it

#### ✅ 13.31 — Backups kept in the instance, by scope `[parallel]`

**Goal:** An operator takes a backup of the whole instance, of core alone or of one app, keeps it in the instance's folder out of git,
can have a plain copy when they ask for one, and cannot lose every backup by losing one key.

**Priority:** 9.

**Deliverables:**

- `sv backup [--all | --core | --app NAME …] [--unencrypted] [--to PATH]`, saving to `.backups/` (encrypted) or `.backups/unsafe/`
  (a plain tar, decrypted on the operator's machine, after a confirmation); `.backups/` is git-ignored
- `backup.json` at the head of every archive, naming what it holds
- `sv restore PATH [--core | --app NAME …]`, from an encrypted or a plain archive, touching only what it names
- `sv backup` refuses an archive the operator's key cannot open
- `sv key recovery [--remove]`, an offline recovery key among the recipients; `--key FILE` on `sv restore` and `sv backup --unencrypted`

**Dependencies:** 13.8

**Spec reference:** operator-cli §4.6, §9.1, §9.4, §10.2; `contracts/suite.md` §2

**Review checklist:**

- The server never writes or sends a backup in the clear, and its own key is never a recipient
- An app's restore leaves core and its client secret as they are; a core restore runs `instance restored` and keeps deletions
- A recovery key's private half is shown once and never written inside the repository

#### ✅ 13.32 — Manifest 3, and each app's folder of files

**Goal:** An app says it keeps files, and the instance gives it a folder of its own in one shared volume, which no other app can see.

**Priority:** 10.

**Deliverables:**

- Manifest 3 with `"storage": true`, its schema, and `@sovereignfs/manifest` reading it
- `sv apply`: the `sovereign-data` volume; `s3/<app>` made before the app starts, owned by the user its image runs as, and mounted with
  `subpath` at `/data/s3/<app>`; core's `s3/core`; the `_STORAGE_*` variables, with the defaults 204800 MB and 1000 files, and the
  generated signing key
- Purging an app deletes its folder after the backup; `sv status` shows how much each folder holds
- The minimum Docker Engine raised to 26, refused by `sv apply` and `sv doctor` below it

**Dependencies:** 15.9

**Spec reference:** RFC 0004 §5, §6; operator-cli §6.2, §6.4, §6.5, §7; app-manifest §2, §5; `contracts/env.md`

**Review checklist:**

- A container cannot see another app's folder (a Docker test)
- An app's folder is writable by the user its image runs as, and by no one else's container

#### ✅ 13.33 — Files in backups and restores

**Goal:** `sv backup` and `sv restore` carry people's files, whole and by scope, and an app restored alone loses no deletion.

**Priority:** 11.

**Deliverables:**

- `files/<app>.tar` for core and each `fs` app, by `--all`, `--core` and `--app`, in the encrypted archive and with `--unencrypted`
- `backup.json` format 2, with `files` and `elsewhere`; `sv backup` naming the apps whose files are kept in `s3` or `git`
- `sv receive` streaming a restore to disk, checking free space first, with no 1 GiB limit
- Folders put back before the apps start, owned by the app's user on this server, with their usage records removed
- `sovereign-admin instance deletions resend --app CLIENT --since TIME`, run after an app is restored alone, and a warning when the
  backup is older than the 90 days core keeps deletions

**Dependencies:** 13.32, 13.31

**Spec reference:** RFC 0004 §6; operator-cli §10.2; core-app §4.5

**Review checklist:**

- An archive over 1 GiB is restored
- A person deleted after the backup does not come back in an app restored alone
- A format 1 archive still restores; a format 2 archive is refused by a toolkit that reads only 1

#### ✅ 13.34 — The template keeps files, and has a Docker setup of its own `[parallel]`

**Goal:** A new app keeps people's files the suite's way without its author writing it, and runs on its own with Docker.

**Priority:** 12.

**Deliverables:**

- Manifest 3 with `"storage": true`; `@sovereignfs/storage` and `lib/files.ts`
- `POST`, `GET` and `DELETE` under `/api/files`, for the signed-in person only, with refusals a person can act on
- The account-deleted handler removing the person's files before it answers
- `compose.yml` with the app, PostgreSQL and a volume at `/data/s3/<app>`; the `Dockerfile` making that folder; `.env.example` with the
  storage variables

**Dependencies:** 15.9, 13.32

**Spec reference:** RFC 0004 §7; app-manifest §4

**Review checklist:**

- A scaffold builds, starts with `docker compose up`, uploads a file and serves it to its owner only
- A scaffold is a valid manifest 3 under the published `@sovereignfs/manifest`

#### ✅ 13.35 — The template makes an app of its own

**Goal:** A new app signs people in through core, with accounts of its own, or both, and runs with no instance at all.

**Deliverables:**

- `tools/create`'s template on `@sovereignfs/auth`: thin `app/sign-in`, `app/sign-up` and `app/security` pages, the account migrations,
  both ways in from the environment, on PostgreSQL (the other two database forms are 13.36); a scaffold that signs in through core, with a
  local account, and both, in a browser (17.5's browser proof)
- the template off the SDK's `nextAuth`; `building-an-app` §6 and §15 rewritten for one shape

**Dependencies:** 17.5, 2.6, 2.7

**Spec reference:** RFC 0007 §9; app-manifest §2.3, §4

**Review checklist:**

- A scaffold signs in with a local account and no `CORE_*` settings, and through core with them
- A scaffold is a valid manifest under the published `@sovereignfs/manifest`

**Done:** the template's sign-in is `@sovereignfs/auth`: `lib/sign-in.ts` reads the ways in (`resolveWaysIn`) and makes the preset on
the app's own pool (`@sovereignfs/auth/postgres`, the database package's adapter, so no second pool), with core as a way in when
`<P>_CORE_URL` is set; `lib/session.ts` is the guard, checking a session from core against it at most hourly. The salt of the sign-in
value is the app's vault id. With core the only way in, the sign-in page sends a person straight on to it. An app made with
`--encryption` keeps the SDK's `nextAuth` until the package carries encryption's key secret: the overlay's `_skip` names the base files
it leaves out, and it does not depend on the package. A scaffold, built from the packed packages, was signed up and in locally,
refused a wrong password and a second sign-up, and signed in through a local core and out of both, in a browser.

#### ✅ 13.36 — The template on sqld and a SQLite file

**Goal:** An app made from the template runs on any of the three database forms, as Tusk does.

**Deliverables:**

- the template's database, migrations and SDK token store for sqld and a SQLite file as well as PostgreSQL, chosen by `<P>_DB_DIALECT`,
  the token store encrypted and written conditionally on each
- `@sovereignfs/auth` given a SQLite and sqld database through a published entry, as `./postgres` gives PostgreSQL (research 0014
  §4; leg 3 of [workstream 0011](../workstreams/0011-suite-alignment.md))
- `building-an-app` §15's line on the template removed

**Dependencies:** 13.35

**Spec reference:** RFC 0007 §9; research 0004 step 3

**Review checklist:**

- A scaffold signs in and keeps notes on each of the three

**Done as (0.136.0):** `@sovereignfs/auth/database` (`openDatabase`, `runMigrations`, `readMigrations`) bundles the database package core
runs on, so an app gives its prefix and gets the form its `<PREFIX>_DB_DIALECT` names. The template has one `Database` for everything (its
tables, the SDK's, the sign-in's), `?` placeholders throughout, and migrations in `migrations/postgres` and `migrations/sqlite`, the
encrypted overlay's too (its notes as base64url text). The refresh token's lock is a lease on its row, the same on all three and behind a
pooler; the push outbox is claimed by conditional updates, which still share the work between runners (the conformance suite, now run on
each form); the sign-in's migrations moved onto the direct address with the app's. A generated app, installed from packed tarballs, signed
up, kept a note and read it back after a reload on a SQLite file, sqld and PostgreSQL; both variants type-check and build. The image's
Alpine needs libsql's musl build in the lockfile: a pnpm app now gets a `pnpm-workspace.yaml` naming the platforms, a yarn app its
`.yarnrc.yml`. The encrypted variant was not run, as it needs a core.

#### ✅ 13.37 — Hosting other apps: the specification

**Goal:** What the toolkit does with software that was not built for the suite is written down before any of it is built.

**Deliverables:**

- [RFC 0011](../rfcs/0011-hosting-other-apps.md)
- `docs/specs/operator-cli.md`: container apps, from the repository to backups (§6.4.7)
- `contracts/suite.md` §1.7 and §6, `suite-v1.schema.json` and `suite-lock-v1.schema.json`, with a test that holds the documents'
  examples to them
- [Workstream 0013](../workstreams/0013-hosting-other-apps.md)

**Dependencies:** 13.34

**Spec reference:** operator-cli §6.4.7, §12; RFC 0011

**Review checklist:**

- No app is named
- Every rule a schema cannot express is listed for the toolkit to check
- An instance with no container app means what it did

#### ✅ 13.38 — Container apps in `suite.yml` and the commands

**Goal:** The toolkit reads, checks, locks and changes a container app.

**Deliverables:**

- `suite.yml`'s third kind: its types, the rules the schema cannot say, the lock of each service, the connection budget
- `files/` in the instance repository: known to `sv push`, sent by `sv deploy`, received by the server
- `sv app add --container`, `update`, `list` and `show`; `sv secret set` for a listed name; `sv doctor`'s hosts and ports;
  `sv status`, `sv database` and `sv upgrade`

**Dependencies:** 13.37

**Spec reference:** operator-cli §2.1, §4, §6.4.7; contracts/suite.md §1.7, §2, §3, §6

**Review checklist:**

- Every rule of contracts/suite.md §1.7 is refused, with a test
- A repository with no container app passes and locks as it did

**Done as:** `tools/cli/src/suite/container.ts` holds the model's rules; wherever a manifest is read the toolkit now asks whether an
app is hosted, not whether it is not external. Two rules were added to the contract: a service's container name is at most 63
characters, since the proxy looks it up by it, and a variable is given from one place. A file under `files/` that git ignores, or
whose name the server would refuse, stops `sv push`.

#### ✅ 13.39 — Deploying a container app

**Goal:** `sv apply` runs a container app, keeps it, and removes it.

**Deliverables:**

- its Compose project, network, files, variables, secrets, database, published ports, health and routes
- removal and purging by Compose project; `sv logs`; backups that say which volumes they leave out
- a test against real Docker with an app of two services, and the operator's guide

**Dependencies:** 13.38

**Spec reference:** operator-cli §6, §6.4.7, §10.2; RFC 0011

**Review checklist:**

- Two services answer on their own host, their paths divided, one over `h2c`
- A second deployment changes nothing, and a changed file recreates its service
- No secret is in a release
- Removing or purging one app touches no other

**Done as (0.147.0):** `tools/cli/src/apply/containers.ts`, with apps that are running found by their Compose project. A service
is named to the proxy by its container, not its service name, since the proxy is on several networks. `sv restore --app` refuses a
container app, as `sv backup --app` does. `containers.docker.test.ts` ran against a real engine: two services behind one host, `h2c`,
a changed file, secrets read back as written, a database, a published UDP port, removal and purging.

#### ✅ 13.40 — Skills for an agent, kept by the toolkit

**Goal:** An AI agent an operator hands an instance to follows procedures that match the toolkit it runs.

**Deliverables:**

- `tools/cli/skills/`: the procedures, about any instance, in the npm package
- `sv skills [--check]`; `sv upgrade` refreshes them; `sv push` commits them; `npm create @sovereignfs instance` starts with them
- the instance's `AGENTS.md` lists them, and names only commands that are built

**Dependencies:** 13.39

**Spec reference:** operator-cli §2.1, §2.4, §10.1

**Review checklist:**

- A skill the operator changed, or wrote, is never overwritten or removed
- A repository that never took the skills gets none from an upgrade
- No skill names an app, host or provider of one instance, or a command that is not built

**Done as (0.149.0, toolkit 0.32.0):** written from the procedures of a production instance. A digest in each file's last line, and no list beside
them, tells what is the toolkit's, so moving or deleting files cannot put the two out of step. Three faults of `sv` that the skills now work around are left
for tasks of their own: a rollback after a failed deployment goes one release too far (the failed one is not recorded), `sv app update` drops
the comments inside the entry it changes, and `sv status` calls the server behind when only files it never receives have changed.
