# Sovereign — operator CLI specification

|            |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status** | Draft. Specified from [RFC 0002](../rfcs/0002-deployment-strategies.md); the commands on the operator's machine and `sv apply` for core and apps, deploying over SSH, backups (whole or by part, kept in `.backups/`, with a recovery key), restores, rollbacks, publishing, upgrading and deploying from GitHub are built ([epic 13](../epics/operator-cli.md)). Apps from git, app upgrades, rollback to a chosen release, backups to a destination and more commands from GitHub are specified and not built yet ([workstream 0001](../workstreams/0001-operator-workflow.md)). Container apps ([RFC 0011](../rfcs/0011-hosting-other-apps.md), §6.4.7) are built ([workstream 0013](../workstreams/0013-hosting-other-apps.md)) |
| **Covers** | `tools/cli`: the `sv` toolkit, `sv apply`, and `@sovereignfs/create`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

This document is the single source of truth for what the operator CLI does. Where code, another document or an issue
disagrees with it, this document wins until it is changed.

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** are used as described in RFC 2119.

The files it reads have their exact shapes elsewhere: [`contracts/suite.md`](../../contracts/suite.md) for the instance repository,
[`contracts/app-manifest.md`](../../contracts/app-manifest.md) for what an app provides, and [`contracts/env.md`](../../contracts/env.md) for
variable names. `sovereign-admin`, which ships in core's image, is in [core-app §3.7.4](core-app.md). This document
describes behaviour; those define the shapes.

---

## 1. What it is

The operator CLI deploys core, with or without apps, to one machine with Docker, and keeps it running and up to date.

### 1.1 Principles

1. **Files first.** A command on the operator's machine changes files in the instance repository and nothing else, unless
   this document says it reaches the server. What the server should be is always in git.
2. **The server converges.** `sv apply` makes the server match a commit. It can be run again at any point, and a run with
   nothing to do changes nothing.
3. **No modes.** An instance with no hosted apps is the smallest case of one with many. Nothing distinguishes them, and
   adding the first app migrates nothing.
4. **Upstream owns no file in the instance repository.** What is generated from it is written on the server and never
   committed, so an update can never conflict with an operator's change.
5. **Generated secrets stay on the server.** Nothing a deployment generates is committed back, and a runner decrypts
   nothing.
6. **Nothing here names an app.** A hosted app is an image with a manifest. A container app is images and what `suite.yml` says of
   them.

### 1.2 Terminology

| Term                    | Meaning                                                                        |
| ----------------------- | ------------------------------------------------------------------------------ |
| **Instance repository** | The git repository an operator owns, holding what they chose (§2)              |
| **Toolkit**             | `@sovereignfs/cli`, pinned by the instance repository and run as `./sv`        |
| **Server**              | The one machine an instance runs on                                            |
| **Hosted app**          | An app run on the server, on a subdomain, with a database and a sign-in        |
| **External app**        | An app run elsewhere, which gets only a sign-in                                |
| **Container app**       | Images run as they are, on a host the operator chooses, with no sign-in        |
| **Operator's machine**  | Wherever an operator runs `./sv`. It needs Node, git and SSH, and never Docker |
| **Release**             | The files rendered for one commit, kept on the server (§7)                     |
| **Runner**              | A GitHub Actions job deploying the instance (§8.2)                             |

---

## 2. Creating an instance

`npm create @sovereignfs` runs `@sovereignfs/create`. It takes a word saying what to make, and a directory:

```bash
npm create @sovereignfs instance my-instance
```

- `instance <dir>` makes an instance repository in `<dir>`. `app <dir>` makes an app (§2.2).
- With no word it MUST ask, unless there is no terminal, when it MUST refuse and say what to pass.
- `--instance` and `--app` MUST be accepted in place of the word, read from the arguments or from `npm_config_instance` and
  `npm_config_app`, since npm keeps a flag before `--` for itself. The documented form is the word.
- `<dir>` MUST be empty or absent. Anything else is refused, and nothing is written.
- `--port N` (or `npm_config_port`) names the port an app listens on (§2.2), a whole number from 1024 to 65535, since the image does
  not run as root. With no port it MUST ask when there is a terminal, and otherwise use **3100**, which is clear of core's 3000 and the
  first-party apps' (Fjord 3001, Tusk 3002), so a new app runs beside them on a developer's machine. `--port` with `instance` is refused.
- `--encryption` (or `npm_config_encryption`) makes an app whose notes are encrypted in the browser (RFC 0005): manifest 4 with
  `encryption`, the notes shared between people of the instance, and `ENCRYPTION.md` saying what is protected and that it is not yet
  audited. It is written over the app's files, which are otherwise the same. `--encryption` with `instance` is refused.
- `--direct-sign-in` (or `npm_config_direct_sign_in`) makes an app whose manifest asks to show its own sign-in page for core's accounts (`contracts/app-manifest.md` §5.5). The
  page is in every app and shows only when the instance allows it. `--direct-sign-in` with `instance` is refused.
- `--package-manager pnpm|npm|yarn` (or `npm_config_package_manager`) names the package manager an app is made with (§2.2). With none it
  MUST ask when there is a terminal, and otherwise use **pnpm**, whatever tool started `create`. Yarn is Yarn 4 with its packages in
  `node_modules`. Any other value, and `--package-manager` with `instance`, is refused.

`instance` MUST, in order: write the files of §2.1 (`package.json`, the launcher, `.gitignore`, `README.md`, `AGENTS.md` and `CLAUDE.md`), run `git init`, install the toolkit from the lockfile it wrote, have that toolkit write its skills (`sv skills`, §2.4), add
`--remote URL` as `origin` if given, and make the first commit. It MUST NOT push.

### 2.2 An app

`npm create @sovereignfs app my-notes` makes a Next.js app in `my-notes` that an instance can host as it stands. The folder's name is the
app's name (it MUST be one `sv app add` accepts, and not `sv`), its manifest `prefix` is that name in lower case without hyphens (its
variable prefix is that in upper case), and its title is the name in words.

It MUST meet [`contracts/app-manifest.md`](../../contracts/app-manifest.md), and so MUST hold:

- `sovereign.manifest.json`, a manifest 3 valid against its schema, which is the one copy of the manifest, with `@sovereignfs/manifest` as a
  development dependency and a script that runs `sovereign-manifest check`; and a `Dockerfile` that holds no copy of it: it takes the port
  as `ARG PORT` and sets `ENV PORT=${PORT}` and `EXPOSE ${PORT}`, and the image's label and `PORT` build argument come from
  `sovereign-manifest docker-args` when the image is built (`contracts/app-manifest.md` §1);
- sign-in through `@sovereignfs/sdk` with its sessions and refresh tokens in the app's own database, the tokens encrypted, and routes for
  sign-in, the callback, sign-out, core's back-channel logout and core's account-deleted notice at the paths the manifest names;
- a page behind sign-in using `@sovereignfs/ui`, whose every server action asks who is calling and whose every delete names the owner;
- people's files kept the suite's way (`"storage": true`; [RFC 0004](../rfcs/0004-file-storage.md)): `@sovereignfs/storage` for the
  store, routes to upload, list, serve and delete that ask who is calling and, for what changes something, where the request came from,
  the person's files deleted with the notice that they deleted their account, and a folder in the image at `/data/s3/<name>` that the
  user it runs as owns;
- a `compose.yml` that runs the app and a PostgreSQL database for it on a developer's machine, with the files in a volume at that folder;
- a health route that answers 200 when its database does;
- its own migrations, applied once each when it starts, behind a lock, and that lock and any other held across a request taken on
  `<PREFIX>_POSTGRES_DIRECT_URL` in a small pool of its own, with everything else on `<PREFIX>_POSTGRES_URL`, so the manifest declares
  `database.pooling: transaction`;
- a `package.json` named `@sovereignfs/<name>` and marked `private`, so the name claims nothing on npm;
- an image that does not run as root, listens on `PORT` and is configured by its environment alone;
- one package manager, the one it is made with, that every file naming a command uses: the Dockerfile, the workflows, the pre-push hook,
  the scripts and the guides. pnpm and Yarn are pinned in `packageManager`, which the image and CI run through corepack; an app made with
  npm has no such field, and `app sync` reads a missing one as npm. The script that turns the hooks on is `prepare`, or `postinstall`
  for Yarn, which does not run `prepare` on an install;
- one port, the manifest's `port`, that the `dev` and `start` scripts and `<PREFIX>_URL` in `.env.example` are made with, so the app runs on
  a developer's machine where the instance will run it;
- a workflow, `.github/workflows/publish.yml`, that builds that image for linux/amd64 and linux/arm64, with the arguments
  `sovereign-manifest docker-args` prints, publishes it to `ghcr.io/<owner>/<repository>` tagged `X.Y.Z`, which is where `sv app add
--git` looks for it (§4.2.1), and makes the version's GitHub release from its `CHANGELOG.md` section; it runs on a `vX.Y.Z` tag, and
  is called by `.github/workflows/release.yml` when a promotion titled `Release vX.Y.Z` is merged;
- the shared files of §2.3, as `app sync` would write them, and `@sovereignfs/create` pinned exactly among its development dependencies,
  with its settings for them under `sovereign` in `package.json` (`tagPrefix`, `requiredChecks`, `unmanaged`).

`create` writes the files, runs `git init`, resolves the lockfile with the app's package manager (through corepack when pnpm or Yarn is not
installed), makes the first commit on `main`, and creates and checks out
`develop`, the branch work lands on (the app's `CONTRIBUTING.md`: `main` takes release pull requests). It MUST NOT install or build, and it
writes nothing outside the folder. The versions it writes are held by a test to the packages of this repository.

The words `sync`, `release`, `commits` and `settings` cannot name an app: they are the commands of §2.3.

### 2.3 An app's shared files and checks

Every app of the suite carries the same release workflows, settings and guides ([research 0007](../research/0007-what-apps-share.md)),
from the template of the `@sovereignfs/create` it pins, through commands it runs as `npm create @sovereignfs app …`:

| Command                        | Does                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app sync [--dir D]`           | Writes the app's shared files from the template, filled with its values; an `AGENTS.md` keeps all but its shared section                              |
| `app sync --check [--dir D]`   | Writes nothing; exits 1 when a shared file differs from the template (JSON by content), naming each; a file under `sovereign.unmanaged` is left alone |
| `app release check --title T`  | Holds a promotion title to the app (`[--dir D] [--prefix P] [--github-output]`): `vX.Y.Z`, or `Release vX.Y.Z` for a version not tagged, with notes   |
| `app release notes VERSION`    | Prints the version's `CHANGELOG.md` section, the GitHub release's notes                                                                               |
| `app commits check BASE..HEAD` | Exits 1 when a commit in the range carries an agent trailer that names a model                                                                        |
| `app settings apply` / `check` | Makes GitHub's settings and rulesets match `.github/repository.json` (`--prune` also removes a ruleset it lacks), or exits 1 naming each difference   |

The shared files are `.github/workflows/promotion.yml` and `release.yml`, which call `app-promotion.yml` and `app-release.yml` in
sovereignfs/sovereign at the commit this version of `create` names; `.github/workflows/sync-develop.yml`; `.github/repository.json`;
`CLAUDE.md`; the app's `Dockerfile`, `.dockerignore` and `compose.yml`, filled with its name, port and package manager, always in the
app's folder and not written in a repository of several components, which builds its images its own way; and the sections of
`CONTRIBUTING.md`, `RELEASING.md` and `AGENTS.md` between `<!-- sovereign:shared:begin -->` and
`<!-- sovereign:shared:end -->`. Workflows and settings go to the repository's root, the documents to the app's folder, so an app in a
folder of a larger repository (with a `tagPrefix` such as `web-`) is served too.

A repository that releases several things (fjord: a Rust CLI and a web app) lists them in `sovereign.json` at its root instead of an
app's `package.json`: its `name`, the `create` version it pins, its `requiredChecks` and `unmanaged` files, and its `components`, each with
a `name`, the `version` file (a `package.json`, or a `Cargo.toml`, read at `[workspace.package]` then `[package]`), a `tagPrefix`, a
`changelog` and a `publish` workflow. A promotion's title then names one or more of their versions by tag (`Release fjord-cli-v0.6.0,
web-v0.6.0`); the release tags each and calls each one's publish workflow, from a `release.yml` that `app sync` generates from the list;
the documents are at the root.

### 2.1 What an instance repository holds

```text
package.json          the pinned toolkit
package-lock.json     its exact version and integrity
sv                    the launcher (§3)
suite.yml             what the operator chose
suite.lock            the image digests those choices resolved to; generated
secrets.age.yml       secrets the operator entered, encrypted
overrides/            optional additions (contracts/suite.md)
files/                optional configuration files of container apps (contracts/suite.md §6)
.github/workflows/    a thin deployment workflow
.gitignore
README.md
AGENTS.md             the guide for an AI agent the operator asks to look after the instance
CLAUDE.md             Claude Code's way to AGENTS.md
.agents/skills/       skills for an AI agent: the toolkit's (§2.4) and the operator's own
.claude/skills/       a copy, for Claude Code, which looks only there
.backups/             backups sv backup took (§10.2); git-ignored, never committed
```

`package.json` MUST pin `@sovereignfs/cli` to an exact version. Every file here belongs to the operator, except the skills named `sv-infra-…`, which are the toolkit's (§2.4).
`.gitignore` MUST
ignore `.backups/`: `create` writes it so, and `sv backup` adds the line to a repository that lacks it.

`AGENTS.md` is written by `create`, once, like the rest: it says what each file is, how a change is made (look, change the repository,
push and deploy when the operator says so, check), and which commands an agent may run alone (those that only read), prepare for the
operator to see (those that change only the repository), run only when asked each time (those that reach the server), and never run
(those that show a secret's value, destroy data, or read an age key). `CLAUDE.md` imports it. An instance made before has neither, and
`sv push` commits them when the operator adds them.

### 2.4 Skills for an AI agent

`AGENTS.md` says what an agent may do; a skill says how one task is done, step by step: what to look at first, what a deployment does and
does not back up, how to check it worked, when to stop and ask. They describe the toolkit's own commands, so a copy that stays behind when the
toolkit moves is worse than none. That is why they are the one part of the repository the toolkit keeps.

`sv skills` writes them, one folder with a `SKILL.md` for each, in `.agents/skills/`, which agents share, and the same in
`.claude/skills/`, since Claude Code looks only there.

- **Whose is it:** the toolkit's skills are named `sv-infra-…`. It MUST NOT read, write or remove a skill under any other name.
- **What it wrote** ends with a line that says so and holds the SHA-256 digest of all before it. A file whose digest still fits is the toolkit's, to
  update, or to remove when a release no longer has that skill. **One that does not fit, or has no such line, is the operator's:** it MUST be left as it
  is, and named, with how to take the toolkit's instead (delete it and run `sv skills`). Line endings do not count.
- **`sv skills --check`** writes nothing, and exits 1 when there is something to write. A skill the operator made their own is not drift.
- **`sv upgrade`** brings them up to date with the rest (§10.1), but only where `sv` has written some before: a repository that never took them gets
  none. A single skill that was deleted comes back; to be rid of one, replace its text.
- **For any agent:** a skill MUST NOT name an agent, or need a tool or feature only one has. It is Markdown and shell commands, which an agent that does not
  load skills by itself can read as a file; `AGENTS.md` lists them for it.
- **Contents:** a skill MUST be about any instance. It names no app, host or provider of one, and points to `suite.yml` and to the last section of
  `AGENTS.md` for those. It MUST name only commands that are built, and hold to what `AGENTS.md` lets an agent do.
- They are in the npm package and not in the toolkit's image: the server has no use for them, and `sv deploy` does not send them.

---

## 3. Running the toolkit

`sv` is a small script in the instance repository's root, run as `./sv`.

- It MUST run only the toolkit in the repository's `node_modules`.
- When that is missing it MUST run `npm ci`, and nothing else that fetches a package. It MUST NOT use `npx`, which can fetch
  an unrelated package of the same name from the registry.
- With no Node, or a Node the toolkit does not support, it MUST say so and stop.
- It MUST work from any directory inside the repository, and refuse outside one.

Nothing is installed globally. Every command below is written `sv` and run as `./sv`.

---

## 4. Commands

Each command MUST state what it changed, and MUST exit as §11 says.

### 4.1 Setting up

| Command                                                      | What it does                                                                                                                                                                                                         | Reaches the server |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `sv setup`                                                   | Asks for the domain, the server, how to deploy and what the instance is for (`--environment`), and writes `suite.yml` on the newest core the toolkit supports (§5). Makes the operator's key if there is none (§9.1) | no                 |
| `sv skills [--check]`                                        | Writes the toolkit's skills for an AI agent, or brings them up to date (§2.4)                                                                                                                                        |
| `sv server bootstrap`                                        | Prepares a fresh machine (§8.3) and records its public key in `suite.yml`                                                                                                                                            | yes                |
| `sv doctor`                                                  | Checks DNS, ports, certificates, the toolkit's versions, the server's Docker and its database connections, and says what to fix. Changes nothing                                                                     | yes, read only     |
| `sv database [--json]`                                       | Shows the database server's settings and how its connections are shared out: each role's pool and limit, and what is left (below)                                                                                    | no                 |
| `sv database set [--max-connections N] [--core N] [--app N]` | Changes the limits, checks they fit, and writes `suite.yml` (below)                                                                                                                                                  | no                 |

### 4.2 Apps

| Command                           | What it does                                                                                                    | Reaches the server |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------ |
| `sv app add [NAME] --image REF`   | Adds a hosted app: reads its manifest, shows the scopes it asks for, and writes it to `suite.yml`               | no                 |
| `sv app add NAME --external ...`  | Adds an external app, with its sign-in addresses                                                                | no                 |
| `sv app add NAME --container ...` | Adds a container app of one service, from an image and the HTTP port it listens on                              | no                 |
| `sv app add [NAME] --git URL`     | Adds a hosted app from the image its repository publishes (§4.2.1)                                              | no                 |
| `sv app upgrade [NAME \| --all]`  | Moves hosted apps to a newer release of their image, for review (§4.2.1)                                        | no                 |
| `sv app update NAME [...]`        | Changes what an app runs, or its settings, including its connection pool (`--connections N`)                    | no                 |
| `sv app remove NAME [--purge]`    | Takes an app out of `suite.yml`. With `--purge`, also records that its data goes (§6.2)                         | no                 |
| `sv app list`                     | Lists the apps in `suite.yml`                                                                                   | no                 |
| `sv app show NAME [--secret]`     | Shows what the server recorded for an app: its address, client ID and state. `--secret` shows its client secret | yes                |

- `sv app add` MUST read the manifest from the image's label, without pulling the image, or from `--manifest URL`. An image
  with neither is refused, as is a manifest this toolkit cannot read or whose `core` range (when it has one) excludes the instance's
  version. It MUST read every manifest version the toolkit has ever supported (`contracts/app-manifest.md` §5), through
  `@sovereignfs/manifest`.
- `NAME` MAY be left out for a manifest 2, when the name is its `prefix` (`contracts/suite.md` §1.7). A manifest 1 has no such default, and
  `sv app add` without a name for it is a usage error.
- A manifest with no `signIn` is added with no scopes to show and no client: `sv app add` MUST say that the app is hosted without sign-in
  through core and has no launcher entry, and MUST refuse `launcher` settings for it (`sv app update`).
- `sv app add NAME --external` MUST take `--name`, at least one `--redirect`, and MAY take `--post-logout`, `--back-channel`,
  `--account-deleted`, `--export`, `--key-return`, `--scope`, `--public`, `--trusted`, `--direct-sign-in` and `--direct-return` (which needs it); `sv app update` changes each of them, and its `--core-sign-in` takes away both. An external app is untrusted unless `--trusted` is given.
- `sv app add` and `sv app upgrade` MUST say whether an app can be pooled: what its manifest says in `database.pooling`
  (`contracts/app-manifest.md` §2.2), or that it needs a session, and that an app with no database has nothing to pool. They never decide it
  from anything but the manifest.
- For an app that asks to show its own sign-in page (`signIn.direct`, `contracts/app-manifest.md` §5.5), `sv app add` MUST say that whoever controls the app could reach everything
  in a person's account, and ask. `--direct-sign-in` answers yes; `--yes` does not, and with nobody to ask the answer is no. `sv app update NAME --direct-sign-in` and
  `--core-sign-in` change it. It is refused for an app that does not ask.
- A hosted app's scopes come from its manifest and MUST be shown to the operator when it is added. A scope outside the
  manifest cannot be given to it.
- `sv app add NAME --container` MUST take `--image` and `--port`, and MAY take `--host`, `--health PATH`, `--volume`, `--publish` and
  `--env`; it writes one service, `app`, and refuses what `suite.yml` would refuse. More services, routes, files, secrets and a
  database are written in `suite.yml`, which `sv push` checks. `sv app update` changes its `--host`, `--connections`, and the `--image`
  and `--env` of one service, which `--service` MUST name when there are several.
- `--purge` MUST ask for the app's name to be typed, and with no terminal MUST need `--yes-delete-data NAME`. For a container app it
  MUST say that no backup holds the volumes it deletes (§10.2).
- `sv app show --secret` is how an operator gets the secret an external app needs. It MUST NOT be offered by the deployment
  itself, whose output may be kept in a log.

#### 4.2.1 Apps from git, and upgrading apps

An app is deployed by its image and is never built on the server, which holds no credential for an app's repository. `--git` is a way to
name that image, and only an app that carries a manifest (`contracts/app-manifest.md`) can be added either way.

- `sv app add [NAME] --git URL [--tag X.Y.Z]` MUST take a GitHub repository address (`https://github.com/OWNER/REPO`, with or without
  `.git`) and look for its image at `ghcr.io/OWNER/REPO`, lower-cased. It takes the newest tag of the form `X.Y.Z`, or the one `--tag`
  names. A repository with no such image is refused, and the refusal names the workflow the app template carries (§2.2).
- From there it MUST do exactly what `--image` does: read the manifest from the label, show the scopes, refuse what `--image` refuses,
  and pin the digest in `suite.lock`. It MUST record the repository as the app's `source` (`contracts/suite.md` §1.7) and the image it found
  as its `image`.
- `sv app upgrade [NAME | --all] [--to X.Y.Z]` MUST, for each hosted app it names, list its image's tags, take the newest `X.Y.Z`
  newer than the one in `suite.yml` (or the one `--to` names), read that release's manifest, and refuse it when its `core` range
  excludes the instance's core, naming the core it needs. It MUST NOT move an app backward: that is `sv rollback` (§10.3).
- It MUST show each change of version and every scope added or removed, ask before writing when a scope is added (or need `--yes` with
  no terminal), and write `suite.yml` and `suite.lock` only. It changes nothing on the server: `sv push` and `sv deploy` do.
- An app added with `--image` is upgraded from its image's repository, and one with a `source` from that. An external app runs
  nothing, and is not upgraded by `sv`.

#### 4.2.2 Connection limits from `sv`

The limits of §6.4.4 are set with commands and never by editing `suite.yml`, so what is written is checked and cannot be left half-done.

- `sv database` MUST show the PostgreSQL version, `max_connections` (saying when it is the default), each role's pool size and limit
  (marking an app's own), the hosted apps that have no database, and how much of what the server allows is shared out. It reads the
  files and the manifests, and does not reach the server. An app whose manifest cannot be read counts as having a database, so the
  figure is never lower than it is, and the command says which.
- `sv database set [--max-connections N] [--core N] [--app N]` takes each as a whole number in its range (`maxConnections` 20 to
  1000, a pool 2 to 100) or the word `default`, which removes the setting. It MUST refuse a value out of range, and a set of numbers whose
  limits do not fit the server, saying where the connections go, and MUST change nothing when it refuses. It writes `suite.yml` and
  refreshes `suite.lock` (which these settings do not change), changes nothing on the server, and says that a new `max_connections`
  restarts the database server when it is deployed.
- `sv app update NAME --connections N` does the same for one hosted app, with the same refusals, and is refused for an external app.
- The budget is read against the file as it would be after the change, not as it is.
- `sv database pooler enable [--pool-size N] [--max-clients N]` writes `database.pooler` and pins the pooler's image in `suite.lock`
  (`images.pooler`); `sv database pooler disable` removes both. Run again, `enable` changes the numbers it is given and keeps the rest. Both
  check the budget as it would be after the change (§6.4.5), change nothing when they refuse, change nothing on the server, and say which
  apps would go through the pooler and which would not, and why (§4.2: only what the manifest declares). `sv database` shows the pooler.

### 4.3 Secrets

| Command                             | What it does                                                                                 | Reaches the server |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ------------------ |
| `sv secret set NAME [--app APP]`    | Reads a value from a hidden prompt or standard input, and encrypts it into `secrets.age.yml` | no                 |
| `sv secret remove NAME [--app APP]` | Removes it                                                                                   | no                 |
| `sv secret list`                    | Lists names, never values                                                                    | no                 |
| `sv secret rekey`                   | Re-encrypts every value to the recipients in `suite.yml`                                     | no                 |
| `sv secret rotate APP`              | Gives an app a new client secret, on the server, and restarts it (§9.3)                      | yes                |

`sv secret set` MUST NOT take the value as an argument, where it would reach the shell's history and the process list. For a container
app it takes only a name one of its services lists in `secrets` (`contracts/suite.md` §1.7). `sv secret rotate` MUST refuse a
container app, which has no client secret.

### 4.4 Deploying

| Command                       | What it does                                                                           | Reaches the server |
| ----------------------------- | -------------------------------------------------------------------------------------- | ------------------ |
| `sv push`                     | Checks the repository (§4.5), commits its known files, and pushes                      | no                 |
| `sv deploy [--ssh\|--github]` | Runs `sv apply` on the server for the pushed commit (§8)                               | yes                |
| `sv status`                   | What is running, against what the repository says, and the database connections in use | yes, read only     |
| `sv mail [--port N]`          | Opens Mailpit's inbox on this machine, over SSH (below)                                | yes, read only     |
| `sv logs [NAME]`              | What core, an app or the last deployment printed; every service of a container app     | yes, read only     |
| `sv seed [--json]`            | Makes test accounts and a sample app on a development or staging instance (below)      | yes                |

`sv deploy` with neither flag uses `server.deploy` in `suite.yml`.

`sv mail` is for an instance whose `environment` is `development` or `staging` and that has not named its own mail server
(`contracts/suite.md` §1.1.1), and refuses any other. It MUST listen on this machine's loopback address only, reach the server's loopback
address only, run no command on the server, and stay open until the operator ends it. The inbox holds the links that verify and reset
accounts, so there MUST be no other way to it: it has no public name, and the server publishes it nowhere but its own loopback address.

`sv seed` runs `sovereign-admin seed` in core's container ([core-app §3.15.1](core-app.md); [workstream 0002](../workstreams/0002-test-instances.md)).

- It MUST refuse on a `production` instance, and exit 2, **before it connects**: the first of two checks, the second being core's own.
- Core MUST be running, and the answer is the command's: what it made and what it kept, and on `staging` each new account's password.
  `sv seed` MUST NOT write a password to a file or a log. The passwords are shown once, to the operator who asked.
- It is the operator's alone. The deployment key MUST NOT be able to run it (§8.2): a runner has no reason to seed an instance, and the
  output holds passwords.

### 4.5 What `sv push` checks

`sv push` MUST refuse, changing nothing, when:

- `suite.yml`, `suite.lock` or a manifest does not meet its schema, or `suite.lock` does not match `suite.yml`;
- a value in `secrets.age.yml` is not age ciphertext, or `suite.yml` holds a value that looks like a secret (`contracts/suite.md`);
- a file it would commit is outside the list of §2.1;
- a container app names a file that is not under `files/`, lists a secret that has no value, or has a value for a name no service
  lists.

It MUST stage only the files of §2.1. It MUST NOT stage everything. These checks are a guard, not a guarantee, and MUST NOT be
described to operators as one.

`suite.lock` that is valid but no longer matches `suite.yml` is not one of those refusals: it is what an edit to `suite.yml` leaves, and
§5 says `sv` refreshes it. `sv push` MUST write it again, keeping the digest of everything that did not change and resolving only what
did, say what it changed, and then run its checks. A `suite.lock` that does not meet its schema is never rewritten for the operator: the
digests in it are what the instance runs, so it is restored from git.

### 4.6 Updating and recovering

| Command                                                                   | What it does                                                                                                     | Reaches the server |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| `sv upgrade [--to vX.Y.Z]`                                                | Moves the repository to a newer release (§10)                                                                    | no                 |
| `sv rollback [--to RELEASE \| --list]`                                    | Returns the server to an earlier release that worked: the previous one, or one it names (§10.3)                  | yes                |
| `sv backup [--all \| --core \| --app NAME …] [--unencrypted] [--to PATH]` | Takes a backup of the instance, core or apps into `.backups/`, or sends it to the instance's destination (§10.2) | yes                |
| `sv backups`                                                              | Lists the backups at the instance's destination and those kept on the server (§10.2.2)                           | yes, read only     |
| `sv restore PATH \| --from BACKUP [--core \| --app NAME …] [--key FILE]`  | Restores a backup, or one part of it, to the server, from a file or from the destination (§10.2)                 | yes                |
| `sv key recovery [--out FILE] [--remove]`                                 | Adds a recovery key, kept offline, to the recipients, or removes it (§9.4)                                       | no                 |
| `sv key export`                                                           | Prints the recipients an owner's export is encrypted to, for the Console (§9.6)                                  | no                 |
| `sv export open FILE [--key FILE] [--out DIR]`                            | Decrypts an owner's or an app's export here, checks it, and unpacks it (§9.6)                                    | no                 |

---

## 5. Pinning

- The toolkit's version is the one in `package.json`, held by `package-lock.json`. No other field pins it.
- `suite.yml` pins core and each app by version. `suite.lock` holds the digest each resolved to, and everything that runs on
  the server MUST run by digest, so a moved tag cannot change it.
- `sv` MUST be the only thing that writes `suite.lock`, and MUST refresh it when `suite.yml` changes what runs.
- Each toolkit release states the core versions and `schema` versions it supports, and the proxy and toolkit images it uses.
- A toolkit that does not support the instance's core version or `schema` MUST refuse, and name the version that does.
- `sv setup` starts an instance on the newest published core within the range the toolkit supports, never older than the toolkit's
  `newestCore`, the core it was made for. Only a plain `X.Y.Z` tag counts. If the registry cannot be asked, setup uses `newestCore`
  and says so. The version it writes is exact, and `suite.lock` pins its digest, as for any version (§6.3).

---

## 6. `sv apply`

`sv apply` runs on the server, from the toolkit's image at the digest in `suite.lock`. It is not run by hand: `sv deploy`
starts it (§8). It takes the files of one commit.

### 6.1 The steps

Every step MUST do nothing when its result is already true. In order:

1. **Check.** Take the lock (§6.3). Validate `suite.yml`, `suite.lock` and every manifest. Refuse anything in §6.5.
2. **Look.** Check Docker, free disk space, and that DNS for each name in the instance, a container app's host among them, answers
   with this server. A problem stops the run here, with nothing changed.
3. **Back up.** When core, the database server or a hosted app would change version, take a backup (§10.2) and keep it on the
   server, and send it to the instance's destination when there is one (§10.2.2). If it fails, stop.
4. **Render.** Write the Compose files, the proxy's configuration and each environment into a new release directory (§7).
5. **Start the base.** Create the networks (§6.4), start the database server, generate any secret that does not exist yet,
   start core, and wait for its health check. Core applies its own migrations when it starts.
6. **Each app,** in `suite.yml`'s order:
   - hosted: ensure its database and role, ensure its client (`sovereign-admin apps ensure`) when its manifest has `signIn`, write its
     environment (including `PORT`), start its container, wait for its health check, and add its proxy entry;
   - external: ensure its client;
   - container: as §6.4.7 says.

   Core returns a client secret once. So `sv apply` MUST write it to `secrets/` before anything else, and a confidential
   client that already exists with no such file (a run stopped between the two) MUST be given a new secret, not left without
   one.

7. **Removed apps.** For an app in `state.json` and no longer in `suite.yml`: remove its proxy entry, stop its container, and
   remove its client, if it had one. Its database, role, data and generated secrets stay unless the commit recorded a purge (§6.2).
8. **Verify.** From inside core and each hosted app, every peer's public name answers over https with a certificate that
   verifies, and core's discovery document names the instance's issuer. Each container app's host answers from its own network
   (§6.4.7).
9. **Record.** Point `current` at this release, and write `state.json`.

### 6.2 Purging

`sv app remove --purge` records the app's name under `purge` in `suite.yml`. At step 7 `sv apply` MUST delete that app's
database, role, data volumes, folder of people's files (§6.4.6) and generated secrets, after taking a backup of that app (a container
app's volumes are in no backup, §10.2). The record is removed by the next `sv` command that writes the file. A purge of an app still listed under `apps` is refused.

### 6.3 Failing

- A failure at any step MUST stop the run, name what failed and what to do, and exit as §11 says. Nothing after the step has
  happened, and `current` has not moved.
- The exception is one app. A hosted or container app that fails at step 6 MUST NOT stop the other apps, which are still worked through;
  it is reported, the run still fails, and steps 8 and 9 are skipped. Core and other apps stay running.
- `sv apply` MUST NOT start an app's previous version by itself, because an app's migrations may already have run.
- Running `sv deploy` again MUST carry on and finish, whatever step the last run stopped at.
- One run at a time: a run that cannot take the lock MUST exit as §11 says, without waiting. A lock left by a process that has
  gone MUST NOT block the next run.

### 6.4 What it builds

- **One proxy,** Caddy, holds every public name and terminates TLS. Core and each hosted app are reachable only through it,
  and only the proxy publishes ports 80 and 443. A container app publishes, besides, only the ports it lists (§6.4.7).
- **One network for core and one for each hosted app.** Each holds that container, the proxy and the database server, and
  nothing else, so an app reaches no other app except by its public address.
- **Core's and every hosted app's public name is a network alias of the proxy on every network.** A container resolving one reaches
  the proxy, on the certificate a browser sees. No client is given an internal address. A container app's host is an alias on core's
  network and its own alone (§6.4.7).
- **Each hosted app is its own Compose project,** so it can be started, upgraded and removed alone.
- **One PostgreSQL server per instance,** with one database and one role per hosted app, and one for core. Its admin
  credential stays with `sv apply`, and is given to neither core nor an app. An app applies its own migrations.
- **Certificates** are per host by default (`contracts/suite.md`).
- **Core is told what the instance is for.** Core's `SV_ENVIRONMENT` is the `environment` of `suite.yml`, and `core.env` MUST
  NOT set it, since a deployment that can be told otherwise would let the seed run on production (`contracts/suite.md` §1.1.1).

What goes into an app's environment is in [`contracts/app-manifest.md`](../../contracts/app-manifest.md).

### 6.4.1 As built

- **Names.** Compose projects are `sovereign-proxy`, `sovereign-database`, `sovereign-core` and `sovereign-app-<name>`; containers
  `sv-proxy`, `sv-database`, `sv-core` and `sv-app-<name>`; networks `sv-net-core` and `sv-net-app-<name>`. They are fixed, so a test, `sv
status` and a person reading `docker ps` agree, and `sv apply` will not run in a way that makes two.
- **A deployment that changes nothing recreates nothing.** Each Compose file carries its environment inline and mounts only paths that do
  not change between deployments (`secrets/`, `proxy/`, `pki/`), so Compose recreates a container only when its own configuration
  differs. The proxy's `Caddyfile` is kept at `proxy/Caddyfile` for the same reason and is reloaded in place when it changes.
- **Networks.** Compose attaches each container to core's network. The proxy's public names are aliases put on its networks by `sv
apply` itself after Compose, since an alias set that changes would otherwise recreate the proxy.
- **Secrets.** `secrets/` is `0700`, and each file in it `0444`: a container's own user is not root, and reads the file Docker mounts, so
  the protection is the directory's. Each is mounted read-only at `/run/secrets/<NAME>` and named to the container by its `_FILE` form.
- **The database.** Core's role is made with its password sent to `psql` on standard input, never as an argument, and `PUBLIC` is
  denied `CONNECT` on its database. The server's administrator password is its own secret, used by `sv apply` alone.
- **`tls.mode: internal`.** The proxy makes its own authority, whose certificate `sv apply` copies to `pki/root.crt` (replacing it only when it differs) and mounts the
  `pki/` folder, not the file, into core, with `NODE_EXTRA_CA_CERTS` naming it: a file mounted alone goes stale when it is replaced. Core
  needs it since core fetches its own signing keys from its public name and must trust the certificate it finds there.
- **The look at the machine** asks Docker for its version (24 or newer, Compose 2.20 or newer), the free space under the state directory
  (1 GB), and whether each public name resolves to the server's address. A name that does not is a refusal with `per-host`
  certificates, which cannot be issued without it, and a warning with `internal`. `--skip-dns` is for a server reached by another address.
- **An app (step 6)** gets, in this order: a network of its own, which the database server and the proxy join (the proxy with every
  public name as an alias); a role and a database named for it (`app_<name>`, a hyphen made an underscore) that only that role may open;
  its client at core when its manifest has `signIn`, made by `sovereign-admin apps ensure` run inside core, whose secret is written to `secrets/` before anything else is
  done with it, and which is given a new secret if it exists with none on disk (a run stopped between the two); its environment and
  secrets by the `_FILE` form (`contracts/app-manifest.md` §3); its own Compose project; and a wait for its health path, asked from the proxy,
  which is on the app's network. The proxy answers for an app only once it is healthy, and keeps answering for those that were up while
  the others are looked at. An external app gets its client and nothing else.
- **An app taken out of `suite.yml`** (step 7) has its container removed, its client removed at core and its network removed. Its
  database, role, data volumes and secrets stay until a purge, which takes a backup first and then deletes them. What is running is
  looked at as well as `state.json`, since an app that never came up is not in it.
- **Verifying (step 8)** asks every public name, with a certificate that must verify, from inside core and from inside each hosted
  app's network namespace, using the toolkit's own image, since an app's image may have nothing to ask with.
- **A backup (step 3)** is taken before core's or the database's version changes, by the same code `sv backup` uses (§10.2): a
  `pg_dumpall` of every database, `state.json` and `secrets/`, in one archive encrypted to every recipient but the server's own.
- **The state directory** is `/var/lib/sovereign`, or `--state-dir` / `SV_STATE_DIR`. `--no-publish-ports` leaves the proxy's ports
  unpublished, for a test on a machine that has something on 80 or 443.

### 6.4.2 Mailpit

On a `development` or `staging` instance (`contracts/suite.md` §1.1.1), after the proxy and before core, `sv apply` starts Mailpit as a
Compose project of its own, `sovereign-mailpit`, container `sv-mailpit`, from the image `suite.lock` pins.

- It is on core's network. Its SMTP port is on that network and nowhere else, and takes mail without a login, since nothing outside the
  network can reach it.
- Its inbox is published on the server's loopback address, `127.0.0.1:8025`, and on no other address. It is the one port besides the
  proxy's that a container publishes, and `--no-publish-ports` leaves it unpublished too.
- Its mail is kept in a volume, so it survives a deployment, and is not part of a backup.
- When the instance becomes `production`, or the operator names a mail server, the next deployment removes the container and leaves the
  volume. `sv logs mailpit` shows what it printed.

### 6.4.3 Scheduled backups

When `backup.schedule` is set (`contracts/suite.md` §1.8), `sv apply` runs a container of its own, `sv-backup`, from the toolkit's image at the
digest in `suite.lock`, with the Docker socket and the state directory, as `sv-apply` has them. It takes a backup on the schedule and sends
it to the destination (§10.2.2). It publishes no port and joins no network but the default. When the schedule is removed, the next
deployment removes the container. A scheduled backup that fails is recorded in `state.json`, and `sv status` and `sv doctor` report it.

### 6.4.4 Connection limits

Core and every hosted app that has a database share one PostgreSQL server, so `sv apply` bounds what each may take (`contracts/suite.md` §1.3,
[research 0003](../research/0003-database-connections.md)).

- **Each role is limited.** On every deployment, after the role is made or its password set, `sv apply` sets its `CONNECTION LIMIT` to the
  pool size of the service it belongs to plus 2: core's from `database.connections.core`, an app's from `apps.<name>.connections` or
  `database.connections.app`.
- **Each pool is sized.** Core is given `SV_POSTGRES_POOL_MAX` and an app `<PREFIX>_POSTGRES_POOL_MAX` with the same number. An app that
  does not read it keeps the pool it has, and its role's limit is what holds it.
- **An app is given two addresses.** `<PREFIX>_POSTGRES_URL` and `<PREFIX>_POSTGRES_DIRECT_URL`, each as a secret file in its `_FILE`
  form, for its own database as its own role. While no pooler runs they are the same address, the database server's. When one runs
  (an optional pooler, not built yet), `<PREFIX>_POSTGRES_URL` goes to it only for an app whose manifest declares `database.pooling: transaction`, and the direct
  address is always the server itself, so an app made before this, or one that needs a session, is connected as it was whatever the
  operator turns on.
- **The server is sized.** `max_connections` is passed to the database server only when `database.maxConnections` is not 100, so an
  instance that sets nothing is not restarted. `sv apply` records the value it applied in `state.json`, and when it changes says before
  the database server is started that it restarts.
- **The budget is checked.** The limits of core and of each hosted app whose manifest has `database` MUST add up to no more than
  `maxConnections` less 3. When the operator has set `maxConnections` or `connections`, a deployment that exceeds it is refused at step 1,
  with each role's share; when they have set none it deploys with a warning that names `sv database set`.
- **Nothing is cut.** A lower limit applies to the next connection and ends none.

### 6.4.5 The pooler

When `database.pooler` is set, `sv apply` runs `sv-pooler`, PgBouncer in transaction mode (`contracts/suite.md` §1.3, [research
0003](../research/0003-database-connections.md)), and routes an app through it only when that app declares `database.pooling: transaction`.

- **The image is this repository's own,** `ghcr.io/sovereignfs/pgbouncer`, built from Alpine's package for linux/amd64 and linux/arm64,
  released with the toolkit at its version and pinned by digest in `suite.lock` (`images.pooler`).
- **It runs where it is needed, and publishes nothing.** `sv-pooler` is on core's network, to reach the database server, and on the network of
  each app that goes through it, where its name is `sv-pooler`. It publishes no port and is on no other network.
- **Core is never routed through it.** Nor is an app that has not declared `transaction`: its `<PREFIX>_POSTGRES_URL` is the database server, as
  before. `<PREFIX>_POSTGRES_DIRECT_URL` is the database server for every app.
- **What it knows is what the server made.** Its user list is written to `secrets/` on each deployment from the role passwords `sv apply`
  generated, and holds no other credential; clients are checked with SCRAM. It also has the one console user `sv status` reads its pools with,
  which only the container's own account can use. Nothing it is given is on a command line.
- **Each app's pool is bounded by its role.** An app's database in the pooler is limited to its pool size; with the 2 connections of the
  direct address and the headroom, that sum is the role's `CONNECTION LIMIT` (§6.4.4), and it is the sum that the budget checks. The connections
  the pooled apps may open to the pooler MUST add up to no more than `maxClients`, or `sv apply` refuses.
- **An app is moved when its route changes.** An app that goes through the pooler carries the label `io.github.sovereignfs.database-route:
pooler`, so turning the pooler on or off recreates it and it reads its new address, which a running process would not; an app not
  routed carries no label, so an instance that never turns the pooler on is not touched.
- **Changing it loses nothing.** It keeps no data. A change of its numbers or of which apps use it is read by the running container, which is
  told to reload; turning it off removes the container and the files, and every app is back on the server itself.
- **`sv status` shows its pools** (`pools` in the answer: for each app, the clients active and waiting and the server connections active and
  idle), from the pooler's own console, and says nothing when the pooler is not running.

### 6.4.6 People's files

For core and each hosted app whose manifest has `storage` ([`app-manifest.md`](../../contracts/app-manifest.md) §2.7), `sv apply` MUST,
before it starts the container ([RFC 0004](../rfcs/0004-file-storage.md) §6):

- make the volume `sovereign-data` when it is not there;
- make the folder `s3/<name>` in it (`s3/core` for core), owned by the user the image runs as and readable by that user alone. That user
  is the image's `Config.User` when it is a number, or the ids of the name it gives, read by running `id` in the image; an image with no
  user is root. The work is done in a container of core's image, run as root;
- mount **that folder alone**, with a volume `subpath`, at `/data/s3/<name>`: no container but the toolkit's own sees the whole volume;
- give the container `<PREFIX>_STORAGE_DRIVER=fs`, `_STORAGE_PATH`, the quotas (`204800` MB and `1000` files, unless the operator's `env`
  sets them), and a signing key it generates once in `secrets/` (core's `SV_STORAGE_*`). `sv push` refuses an `env` that sets a storage
  variable but the two quotas.

A purge deletes the folder (§6.2). `sv status` lists how many bytes each folder holds, and `--json` carries them as `files`. This needs
Docker Engine 26 and Compose 2.26, for `subpath`; `sv apply` and `sv doctor` refuse older ones (§6.5).

### 6.4.7 Container apps

A container app ([`contracts/suite.md`](../../contracts/suite.md) §1.7; [RFC 0011](../rfcs/0011-hosting-other-apps.md)) is images run as
they are. `sv apply` MUST:

- run it as one Compose project, `sovereign-app-<name>`, with each service in a container `sv-app-<name>-<service>`, on one network of
  its own, `sv-net-app-<name>`, on which services reach each other by service name. It finds an app's containers by their project,
  never by the beginning of a name;
- put the proxy on that network, answering to core's name, every hosted app's and the app's host, and the database server only when a
  service asks for a database; the proxy also answers to the host on core's network;
- give each service its `env` as written (`$` is a dollar sign), then the secrets and database variables it lists, which MUST reach
  Compose only from a file in `secrets/`, never from a release. Nothing else is given: no `PORT`, no client, no `_FILE` form;
- with `database`, ensure a role and database `app_<name>` as for a hosted app, limit the role by `connections` (§6.4.4), count it
  in the budget, and never route it through the pooler;
- copy the files the services mount to `files/<name>/` in the state directory, mount each read only, and label the service with a
  digest of them, so a changed file makes a new container;
- keep each path of `volumes` in a volume `sovereign-app-<name>_<service>-data-<n>`;
- publish the ports a service lists, and nothing else of it, unless the run publishes no port at all;
- start the project and wait until every service is healthy: by its `health`, asked from the proxy on the app's network; without one,
  until its container has run for a few seconds without restarting and, when its image defines a health check, Docker calls it
  healthy. The proxy answers for the host only once every service is healthy;
- write the host's site as the routes say, tried in order, `h2c` routes spoken to in HTTP/2 without TLS, and answer 404 to a request
  no route matches;
- at step 8, ask the host over https from a container of the toolkit's image on the app's network.

A container app taken out of `suite.yml` has its containers, network, copied files and, if it had one as another kind of app, its
client removed. Its volumes, database, role and secrets stay until a purge.

### 6.5 What it refuses

`sv apply` MUST refuse to run, changing nothing, when:

- `SV_AUTH_COOKIE_DOMAIN` is set in anything it would give core. A parent domain would send core's session cookie to every app,
  and any app could then act as the person on core ([core-app §3.5](core-app.md));
- `SV_AUTH_WEBAUTHN_RP_ID` is set, since apps never run a passkey ceremony and changing it later breaks passkeys;
- `suite.yml` names a value `sv apply` itself provides (`contracts/suite.md`);
- the connection limits add up to more than the server allows, when the operator set `maxConnections` or `connections` (§6.4.4), or the pooled apps
  may open more connections than the pooler takes (§6.4.5);
- the Docker Engine is older than 26 or Compose older than 2.26, which cannot mount one folder of a volume (§6.4.6);
- the toolkit does not support the instance's core version or `schema`;
- core's version would go backward, unless the run is a restore;
- a container app is not whole: two containers or hosts with one name, a published port that the instance uses or another service
  publishes, a file named and not committed, or a secret listed with no value (§6.4.7);
- `database.version` differs from the running server's major version;
- a manifest's `core` range excludes the instance's core version.

---

## 7. What the server holds

```text
/var/lib/sovereign/
  releases/<commit>/    the rendered files of each deployment
  current               a link to the last release that worked
  secrets/              generated secrets, one file each, readable by root only
  files/<app>/          the files a container app mounts, copied from the commit
  backups/              backups taken by deployments
  incoming/             the files of a deployment being received, removed by the next one
  toolkit-image         the toolkit's image, by digest, which the wrapper in 8.3 starts
  state.json            what was applied
  age.key               the server's decryption key, readable by root only
  lock
```

- `state.json` records, for each app, its client ID, its database and role, the version last started and whether it is
  healthy. It holds no secret.
- Nothing in `releases/` is a secret. An environment file names a secret by its path, through the `_FILE` form
  (`contracts/env.md`).
- Decrypted operator secrets MUST be written only to `secrets/`.
- People's files are not under this directory: they are in the Docker volume `sovereign-data` (§6.4.6), which `sv backup` carries.
- The last five releases are kept, and always the one `current` names.

---

## 8. Deploying

`sv deploy` MUST refuse uncommitted or unpushed work, so that what is deployed is always in git. It sends the commit's files as
an archive, so the server holds no credential for the repository, and then starts `sv apply`.

### 8.1 `--ssh`

From the operator's machine, over the operator's own SSH access. It needs no GitHub, and works wherever that machine can
reach the server. Its output is shown as it happens, and it fails if the connection is lost before `sv apply` has been handed
the archive. After that, `sv apply` MUST carry on without the connection, and `sv logs` shows how it went.

Before it sends the commit, `sv deploy --ssh` MUST bring the server's toolkit to the one `suite.lock` pins, when the server runs another,
as `sv server bootstrap` installs it (§8.3), since that toolkit is what reads the lock first and an older one refuses a lock that
names what it does not know. This needs root on the server, which the operator's own access has and a runner's deployment key does not:
a deployment that the server refuses for its lock tells a runner to run `sv server bootstrap` or `sv deploy` from the operator's machine.
A server that is not prepared yet is left to the refusal it gets.

### 8.2 `--github`

From a runner. `sv deploy --github` starts a workflow in the instance repository, which calls a reusable workflow in this
repository at the toolkit's version. The runner must reach the server over SSH (below).

- It authenticates with the deployment key (§8.3) and nothing else.
- A runner MUST NOT hold a key that decrypts `secrets.age.yml`.
- The thin workflow MUST also run by hand (`workflow_dispatch`), with a command: `deploy`; `rollback`, to the previous release or one
  named; `backup`, which the server sends to the instance's destination (§10.2.2), so the runner never receives an archive; and
  `app-upgrade`, which runs `sv app upgrade` on the runner and opens a pull request with the change, to be reviewed and merged before
  anything is deployed.
- The deployment key MUST allow exactly `version`, `deploy`, `rollback` and `backup` (§8.3). As built it allows `version` and `deploy` (§8.4).
- `sv server bootstrap`, `sv restore`, `sv secret` and anything else that needs the operator's key MUST stay on the operator's machine.
- A server that GitHub's runners cannot reach MUST be deployable in one of two ways that change nothing the runner holds: a self-hosted
  runner on a network that reaches it (the thin workflow takes the runner's labels), or a Tailscale network the workflow joins for the
  run, with its auth key kept as a repository secret.

#### 8.2.1 As built

- **Three pieces.** The reusable workflow in this repository (`.github/workflows/deploy.yml`, called at `@cli-vX.Y.Z`), the thin workflow
  in the instance repository (`.github/workflows/deploy.yml`, written by `sv setup --deploy github`, which runs on every push to `main`
  and on demand), and `sv deploy --ci`, which is what the runner runs. `sv upgrade` moves the version the thin workflow calls with the
  toolkit.
- **What the runner holds:** one secret, `SV_DEPLOY_KEY`. It checks out the repository without keeping a credential, installs the
  toolkit the repository pins with `npm ci --ignore-scripts`, and runs `./sv deploy --ci`, which writes the key and a `known_hosts` to a
  temporary folder, deploys, and removes them. It has no key that decrypts `secrets.age.yml`, and `sv deploy --ci` never decrypts.
- **The server is checked, not trusted at first sight.** A runner has no `known_hosts`, so `sv server bootstrap` writes the server's SSH
  host key to `server.hostKey` in `suite.yml` (and says when it changes), and the runner connects with `StrictHostKeyChecking=yes` against
  only that. `--ci` refuses when there is none.
- **`sv deploy --github`** starts that workflow on the pushed commit with `gh workflow run`, and refuses work that is not pushed. A push to
  `main` deploys without it.
- **Not tried here:** a run on a GitHub runner against a server.

### 8.3 `sv server bootstrap`

Runs over the operator's SSH access, once, and is safe to run again. It MUST:

- install Docker if it is absent, and refuse a version the toolkit does not support;
- when the SSH user is not root, add it to the `docker` group, since every `sv` command runs the toolkit's image as that user, and
  Docker's socket belongs to root and that group;
- create §7's directories;
- generate the server's age key, and add its public key to `secrets.recipients` in `suite.yml`;
- widen Docker's default address pools, which run out after a few dozen networks;
- install a deployment key in `authorized_keys`, limited with `command=` to the requests §8.2 allows it, and
  with no forwarding, no terminal and no other command, and print the private half once for the operator to store as a
  secret in the repository's Actions settings. With `server.deploy: ssh` it installs none.

### 8.4 As built

- **One program on the server.** `sv server bootstrap` installs `/usr/local/sbin/sovereign-receive`, a shell script of a dozen lines that
  runs the toolkit's image (the one named in `toolkit-image`) with the Docker socket and the state directory, and passes the request on as a
  single argument. It parses nothing. The toolkit answers the request, so the checking is code that is tested: a request is a verb and the
  few words it takes, each matched against a pattern (`version`, `deploy COMMIT`, `status`, `doctor`, `logs TARGET [LINES]`,
  `app NAME [--secret]`, `rotate NAME`), and anything else is refused. The deployment key runs the wrapper as `restrict,command="…
--deploy-only"`, and the toolkit then answers `deploy` and `version` and nothing else.
- **The connections** are in the answers to `status` and `doctor` as `connections`: `max_connections`, what PostgreSQL keeps for the
  superuser, how many are open (not counting the question), and for each role that has a limit, what it holds and may hold. The
  toolkit asks the database container with one `psql` query as the superuser, over the container's own socket, so no password is used
  or leaves the server; it answers `null` when the database server cannot be asked. A server whose toolkit is older leaves the field out,
  and `sv status` and `sv doctor` then say nothing of connections. `sv doctor` warns when a role holds four fifths of its limit or more,
  or the server four fifths of what it leaves for the roles.
- **The toolkit is brought up by `sv deploy --ssh`** with a short script run as root, as bootstrap runs its own (`sudo -n` when the user
  is not root): it pulls the image the lock names, by digest, and writes `toolkit-image`, and nothing else. `sv deploy` asks `doctor` which
  toolkit the server runs first, and does nothing when it is the pinned one. The deployment says it is doing this.
- **The archive** is what `git archive` writes for the pushed commit's `suite.yml`, `suite.lock`, `secrets.age.yml`, `overrides/` and `files/`. The
  toolkit reads it with its own reader and writes nothing until the whole archive is accepted: a link, a device, a name that climbs out of
  the folder or is not an instance file, an archive over 32 MB or one that is cut short is refused. It is written to `incoming/<commit>/`.
- **The lock is checked too.** It arrives in the archive, and its toolkit image is run with the Docker socket, so the image is refused
  unless it is a reference by digest that cannot be read as an option.
- **`sv apply` runs in a container of its own,** `sv-apply`, started detached from the image named in the commit's `suite.lock` (pulled
  if the machine does not have it), with the Docker socket and the state directory at the same path as on the host, so the paths Compose
  mounts mean the same to the host's Docker. The receiving process follows its output to the operator and ends with its exit code; if the
  connection is lost, the container goes on. The container is kept after it ends, so `sv logs` shows the last deployment, and a second
  deployment is refused (exit 3) while it runs. When `sv apply` finishes it writes its image into `toolkit-image`, so the next request
  starts from the toolkit the instance now pins.
- **The deployment key is made on the operator's machine,** so its private half never exists on the server; the server gets the public half
  and the operator is shown the private half once. Running bootstrap again leaves an installed key alone unless `--new-deploy-key`.
- **The server's key** is made by the toolkit's image on the server (`sv server-key`) and printed; bootstrap adds it to
  `secrets.recipients` and re-encrypts what is held, which needs the operator's key (otherwise it says to run `sv secret rekey`).
- **Not tried here:** installing Docker on a clean Debian or Ubuntu machine, and a whole deployment on a virtual machine (§13). The
  script is checked to be a program a shell reads and its inputs are checked; the receiving side is run against real Docker with the
  toolkit's own image.

---

## 9. Secrets

### 9.1 What the operator enters

`secrets.age.yml` holds secrets the operator entered (an SMTP password, say), each encrypted to every recipient in `suite.yml`:
the operator's public key and the server's.

The operator's key is made by `sv setup` and kept outside the repository, at `~/.config/sovereign/age.key`, readable by them
alone. A second operator adds their public key to `secrets.recipients`, and someone who already has access runs `sv secret
rekey`. Removing a recipient and re-keying does not take back what they could already read, and `sv secret rekey` MUST say so.

Losing that key loses every backup and every secret it alone opens. The operator SHOULD keep a copy of it offline, apart from the
machine, and MAY add a recovery key (§9.4). `sv setup` says so when it makes the key, and `sv backup` the first time it fills
`.backups/`.

### 9.2 What the server generates

`sv apply` generates these once, in `secrets/`, and never replaces them:

| Secret                                | For                       |
| ------------------------------------- | ------------------------- |
| `SV_AUTH_SECRET`                      | Core                      |
| `SV_FIELD_ENCRYPTION_KEYS`            | Core                      |
| The database's admin password         | `sv apply`                |
| A database role's password            | Core, and each hosted app |
| A client secret                       | Each confidential app     |
| What a manifest's `generate` asks for | That hosted app           |

They reach a container only through the `_FILE` form, MUST NOT appear in a log, and leave the server only in a backup.

So the repository alone cannot rebuild an instance. It holds neither the databases nor these secrets, and a rebuild needs a
backup (§10.2).

### 9.3 Rotating

`sv secret rotate APP` calls `sovereign-admin apps rotate-secret`, replaces the file, and restarts the app. The old secret stops
working at once ([core-app §3.7.3](core-app.md)), so an external app stops signing people in until it is given the new one,
and the command MUST say so before it runs.

`SV_AUTH_SECRET` is not rotated by any command: changing it signs everyone out and ends every two-factor enrolment.

### 9.4 A recovery key

`sv key recovery` makes a second age key for keeping offline, and adds its public key to `secrets.recipients`, marked in
`suite.yml` with the comment `# recovery key`, then re-encrypts `secrets.age.yml` to the recipients as `sv secret rekey` does.

- Its private half MUST be shown once, in a terminal, or written with `--out FILE` (mode `0600`, never over a file), and MUST NOT be
  written inside the instance repository or kept by `sv`. With no terminal and no `--out`, the command refuses.
- Backups taken after the next deployment are encrypted to it too, and `sv restore PATH --key FILE` and `sv backup --unencrypted --key
FILE` open them with it.
- `sv key recovery --remove` takes every recovery key out of the recipients and re-encrypts, and MUST say, as `sv secret rekey` does,
  that this does not take back what it could already read: the backups taken before.

---

### 9.5 An escrow key

Built ([core-app §5.8](core-app.md), task 16.12). `sv key escrow [--out FILE]` makes an X25519 key pair for recovering people's
encrypted data, and prints its public half as one line, `sv-escrow-1.<id>.<public key>`, for the owner to paste into the Console.

- Its private half is shown or written as §9.4's recovery key is, under the same rules (once in a terminal; or `--out FILE`, `0600`,
  outside the repository, never over a file), and MUST NOT reach the server, a backup or the instance repository.
- **Turning escrow on is the owner's**, in the Console (core-app §5.8), where only the owner may change it; the toolkit holds no
  account, so it does not send the key itself. Turning it off is the Console's too. Escrow ways in made before stay, and the Console
  says so.
- `sv key escrow open --key FILE --out FILE [RECORD]` opens one account's key offline, on the operator's machine, from the escrow way in
  `sovereign-admin accounts escrow-record EMAIL` gave (RECORD, or standard input), and refuses one made for another escrow key. It makes
  a new recovery kit, shows it once (it needs a terminal), and writes its way in to `--out` for
  `sovereign-admin accounts put-kit EMAIL`, which stores it and marks the kit kept. The person then sets a password through a reset
  link and unlocks with the kit.

### 9.6 Exports

Not built yet ([core-app §4.7](core-app.md), task 18.3). Core's Console offers the owner an export of core's data, encrypted with age
to recipients the owner pastes in (core-app §4.7.1); the toolkit gives them and opens what comes back.

- `sv key export` prints the public keys of `secrets.recipients` (the operator's own and any recovery key, §9.4) as one line, for the
  owner to paste into Console > Data. It prints no private key and sends nothing: the toolkit holds no account (§9.5).
- `sv export open FILE [--key FILE] [--out DIR]` decrypts an export with the operator's key (or `--key`, such as the recovery key) on
  this machine, as a stream, checks it as `contracts/export.md` §5 says, and unpacks it into `DIR` (default: a new folder named after the
  file, beside it, `0700`). It refuses an export that fails the check and leaves nothing of it. A person's export as a tar is checked and
  unpacked the same way; as a zip, it is opened with any zip tool, and the command says so.
- An export is not a backup and `sv restore` refuses one, naming `sv backup`.

## 10. Keeping up, and recovering

### 10.1 Upgrading

`sv upgrade [--to vX.Y.Z]` changes the repository and nothing else. Given a release, or the newest one, it MUST:

1. update `@sovereignfs/cli` in `package.json` and its lockfile;
2. update `core.version` in `suite.yml` to the newest published core within the range the toolkit supports, as `sv setup` chooses one
   (§5): never older than the toolkit's `newestCore`, and never backward;
3. rewrite `suite.yml` if its `schema` changed, and only then;
4. refresh `suite.lock`, and the toolkit's skills where the repository has them (§2.4);
5. show what changed, for the operator to review before `sv push` and `sv deploy`.

It MUST NOT move an app's version, which `sv app upgrade` does (§4.2.1), or `database.version`. A newer `schema` than the toolkit knows is refused, and an older one is
migrated only by `sv upgrade`, never in passing by another command.

A dependency bot MAY open the change to `package.json`. `sv upgrade` then finishes it.

#### 10.1.1 As built

- **Two steps, because a toolkit can only describe itself.** `sv upgrade` installs the release asked for (`npm install --save-exact
--ignore-scripts`, which updates `package.json` and the lockfile), then runs the new toolkit's `sv upgrade --finish`, which does steps
  2 to 5 with that release's own idea of the core it was made for, the images it uses and the `schema` it reads. `--finish` is also what
  to run after a dependency bot has changed `package.json` and `npm ci` has installed it; it works offline except for resolving digests.
  With no `--to` it asks npm for the newest release and does nothing if that is the one running.
- **What it moves:** the toolkit's image in the lock, `core.version` to the newest published core the release supports (step 2 above:
  never older than its `newestCore`, never backward, and `newestCore` when the registry cannot be asked, which it says), the schema through the
  migrations in order (none yet: there is one schema), and the digests of what changed. It shows each change (an image the lock gains or loses counts as one), and writes `suite.yml` and
  `suite.lock` only when they are all good. A repository from a newer schema than the toolkit reads is refused, as is one that pins a
  different toolkit than the one running.
- **Release:** the toolkit, `create` and the image are one release on the tag `cli-vX.Y.Z` ([releasing](../releasing.md#releasing-the-toolkit)).
- **Not done here:** the CI job that deploys the previous release and upgrades it needs a published release to start from, so it waits
  for the first one.

### 10.2 Backing up and restoring

A backup MUST hold every database, each hosted app's data volumes, `state.json` and `secrets/`, encrypted to the operator's
key alone, so that the server cannot read a backup it no longer should. It does **not** hold a container app's volumes: `sv backup`,
`sv app remove --purge` and a deployment that takes a backup MUST say which apps' volumes are left out, `sv backup --app` and
`sv restore --app` MUST refuse a container app, and a restore leaves its volumes as they are, so its database may be older than they
are.

`sv restore PATH` MUST need the operator's key, stop core and the hosted apps, restore everything, and start them, on the same
server or a new one. After the database is back and **before core is started for people**, it MUST run
`sovereign-admin instance restored` in core's container (`docker compose run --rm core sovereign-admin instance restored`, since core
is stopped) and MUST fail the restore if that command does not succeed: a backup brings back the sessions, consents and tokens that
were ended after it was taken, and that command ends them again and records the time, so that core refuses any token issued before it
([core-app §4.4](core-app.md)). Running it twice is harmless.

A restore also has to keep deletions that happened after the backup. `sv restore` MUST, **before** it stops core, run
`sovereign-admin instance deletions export` and keep the file under the server's own state; and, **after** `sovereign-admin instance
restored`, run `sovereign-admin instance deletions apply` with it (on standard input, or as a file), and remove the file ([core-app §4.5](core-app.md)). When core cannot
be reached to export (a server that is gone, restoring onto a new one), the restore goes ahead without it and MUST say that people
deleted since the backup will reappear. The file holds `sub`s and nothing else about a person. To move to a new server: `sv backup`, `sv server bootstrap` on the new one, change `server.host`, and
`sv restore`. There is no other command for it.

A backup taken by a deployment (§6.1) stays on the server, under the same encryption.

**Where backups are kept.** `sv backup` with no `--to` writes to `.backups/` in the instance repository (`0700`, each file `0600`),
named `sovereign-<host>-<time>-<scope>.tar.age`, with `-2`, `-3`… when two are taken in one second. The folder is git-ignored
(§2.1).

**What it holds.** `--all`, or no flag, is the whole instance. `--core` is core's database and its own generated secrets (its role's
password, `SV_AUTH_SECRET`, `SV_FIELD_ENCRYPTION_KEYS`). `--app NAME`, which may be given again, is that hosted app's database, its
data volumes and its generated secrets; an app the server does not run, or an external one, is refused. `--core` and `--app` go
together; `--all` goes with neither. Every archive begins with `backup.json`: its format, what it holds, when it was taken, and the
versions of core and of each app it holds.

**Your key must open it.** `sv backup` needs the operator's key before it asks the server for anything, and once the archive has
arrived it opens it with that key. When it cannot (the server encrypted to the recipients of the last deployment, which may not
include it), it deletes the file and refuses, naming `sv secret rekey`, `sv push` and `sv deploy`.

**A plain copy.** `--unencrypted` asks first, since such a file holds every secret and the data of everyone on the instance in the
clear, and needs `--yes` with no terminal. The server still sends the archive encrypted; it is decrypted on the operator's machine
into `.backups/unsafe/`, as a plain `.tar`, and the encrypted copy is removed. The server never writes or sends a backup in the clear.

**Restoring one part.** `sv restore PATH` restores what the archive holds, from a `.tar.age` or a plain `.tar`. With `--core` or
`--app NAME` it restores only that part, from a backup that holds it, and refuses otherwise; a backup from before `backup.json`
holds every database in one dump and is only restored whole.

- Restoring **core** stops core alone, keeps the deletions, replaces core's database and secrets, and runs `instance restored`
  and `instance deletions apply` as a whole restore does. Core's records of apps go back with it: a client secret rotated since the
  backup is the old one again to core, and that app needs `sv secret rotate` again. The command says so before it runs.
- Restoring **an app** stops that app alone, replaces its database, data volumes, folder of people's files and generated secrets,
  except its client secret, since core's record of the client is not restored, and does not stop core, sign anyone out or touch another
  app. Core was not restored, so it still knows who was deleted since the backup and the app does not: once the app is up, `sv apply`
  runs `sovereign-admin instance deletions resend --app NAME --since TIME` (`TIME` is when the backup was taken), which makes a notice
  for that app of every account core remembers as deleted after then, for the app to delete them again ([core-app §4.5](core-app.md)).
  Core remembers deletions for 90 days: a backup older than that is restored with a warning that people deleted before then may be back,
  and a failure to make the notices fails the restore, saying so. An app that signs nobody in through core was never told, and is not.
- Each database is dropped and loaded from its own dump; its role is made, with the restored password, on a server that has none.
- What is there now of the part being replaced is backed up on the server first; an app the server does not run yet has nothing to
  keep.

**People's files** ([RFC 0004](../rfcs/0004-file-storage.md) §6). An archive holds `files/<name>.tar` for core and for each app with a
folder in `sovereign-data` (§6.4.6), by the same scopes: `--all` all of them, `--core` core's, `--app NAME` that app's. It is made through
the toolkit's image, which mounts the volume read only, and is as consistent as a crash would leave it, like a data volume. `backup.json`
is **format 2**: it lists the folders it holds (`files`) and, for an app whose files are kept in a store of its own (`s3`, `git`), where
they are (`elsewhere`). Those files are not in the archive, and `sv backup` names each, saying that backing them up is that store's to
do. A toolkit that reads only format 1 refuses a format 2 archive as one taken by a newer toolkit; a format 1 archive restores as before,
with no files.

A restore puts each folder in scope back after the databases and volumes and before core and the apps start: the folder is emptied,
unpacked, and every person's usage record in it removed, so the store counts again on first use. Its owner is handed over as the app
starts, to the user its image runs as **on this machine**, which a new server may run as another. A backup of one part restores only
that part's folders.

`sv receive` MUST NOT hold a restore in memory: it writes the backup's files to disk as they arrive, under the same rules as a deployment
(regular files, names that stay inside the folder, only what a backup holds), stops while the disk still has a gigabyte free, and removes
what it received when the backup is refused. There is no limit on its size but the disk's; the 32 MiB of the deployment's files remains.

#### 10.2.1 As built

- **What a backup holds:** `backup.json` first; `pg_dumpall --globals-only` (the roles, for the whole instance only) and a
  `pg_dump --create` of each database in `databases/`; `state.json`, the generated secrets, and a tar of each hosted
  app's data volume (`sovereign-app-<name>_data-<n>`, copied through the toolkit's image, which has `tar`). Volumes are copied while the
  app runs, so they are as consistent as a crash would leave them. It is encrypted to `secrets.recipients` without the server's own key.
- **`sv backup`** has the server make one (`backup [core] [app NAME]…` on the connection), sends it down the connection as it is,
  and does not keep a copy there. The backups a
  deployment takes stay in `backups/`, and are restored by copying them down (`scp`) and using `sv restore`.
- **`sv restore`** decrypts here, with your key, and sends the pushed commit's deployment files and then the backup in the clear over
  the encrypted connection: the server has no key that opens a backup. The server runs `sv apply --restore-from`, which, in this order:
  backs up what is there (when there is something), keeps the deletions core remembers, stops core and the apps, puts the backup's
  secrets in place **before** any is made, starts the database server, empties it and loads the dump (the only errors it accepts are the
  administrator's own role, which it cannot drop while connected as it), puts each app's volume and each folder of people's files back, and,
  with core still stopped, runs
  `sovereign-admin instance restored` and then `instance deletions apply` in a container of its own. Only then does it start the proxy,
  core and the apps, and verify as a deployment does. A restore may take core's version backward.
- **`sv rollback`** applies the previous release's files again, as the commit they were. `state.json` records which that is
  (`previous`); only the last five releases are kept. It is refused when core's version would go backward, and says so before it runs
  for apps.
- **Not done:** the volumes of the proxy (certificates are issued again), and restoring a backup taken by a newer toolkit than the one
  restoring it.

#### 10.2.2 Destinations, schedules and one app

Not built yet. A backup leaves the server for the operator's machine (`sv backup`), and may also go to a **destination**, on a
schedule, without the operator's machine.

- **What is sent** is the archive `sv backup` makes: encrypted to the operator's recipients and not the server's own key, so the
  destination need not be trusted and the server cannot read what it sent.
- **Destinations** (`backup.destination` in `suite.yml`, `contracts/suite.md` §1.8): `s3`, any S3-compatible store (an endpoint, a bucket, a
  prefix); `git`, a repository kept for backups alone; `sftp`, a directory on a machine reached over SSH, whose host key is pinned as
  `server.hostKey` is. With a destination, a backup taken by a deployment (§6.1) or by the schedule (§6.4.3) is sent to it, and
  `sv backup` sends to it when it is given no `--to`.
- **A git destination** MUST NOT be the instance's own repository: `sv push` refuses one with the same address as `origin`. Each backup
  is one commit with no parent, on a branch of its own, `backup/<timestamp>`, so that deleting the branch frees what it held; its archive
  is split into parts of at most 95 MB, beside a list of the parts and their SHA-256, since GitHub refuses a file over 100 MB.
- **Credentials** for a destination are secrets the operator enters (`contracts/suite.md` §3, under `backup`), decrypted only on the server,
  and SHOULD be able to write and nothing more: an S3 key that may put objects, a git deploy key for that repository alone, an SFTP
  account in that directory alone.
- **Retention:** `backup.keep` is how many backups are kept at the destination; after one is sent, older ones beyond that are deleted.
  `0` deletes none, for a store whose own rules expire them, so that its credential need not be able to delete.
- **Listing and restoring:** `sv backups` lists what is at the destination and what is kept on the server. `sv restore --from BACKUP`
  fetches one with the operator's own access to the destination (their S3 credentials in the environment, their git or SSH access),
  never with the server's, and then restores it as `sv restore PATH` does: it is decrypted on the operator's machine.

### 10.3 Rolling back

`sv rollback` applies the previous release's files, and `sv rollback --to RELEASE` those of a release the server still keeps (§7);
`sv rollback --list` lists them, each with its commit, when it was applied, and the versions of core and of each app it ran. Core's
migrations go forward only, so when the release has an older core `sv rollback` MUST refuse, and point to `sv restore`. Rolling an app back
does not undo its migrations: the command MUST say so before it runs, and name the backup taken before that app's version last changed
(§6.1).

---

## 11. Output and exit codes

- Every refusal MUST say what is wrong and what to do about it.
- `--json` on a read command MUST print a stable document and nothing else.
- With no terminal, a command that would ask MUST refuse and say what to pass.
- No secret value is ever printed, except by `sv app show --secret`, `sv server bootstrap`'s deployment key, and the recovery key
  `sv key recovery` shows once in a terminal (§9.4).

| Code | Meaning                                     |
| ---- | ------------------------------------------- |
| `0`  | Done, or nothing to do                      |
| `1`  | It failed partway. Running it again is safe |
| `2`  | Refused, with nothing changed               |
| `3`  | Another deployment holds the lock           |

---

## 12. Not in this version

A suite across several machines; Kubernetes; building an app's image on the server; backups of a container app's volumes; a client at
core made for a container app; the pooler for one; making one trust the proxy's own authority; secrets inside its files; several
hosts for an app, or redirects between them; a host of its own for a hosted app; opening the server's firewall; pulling a private image
on the server; restoring through GitHub; sqld or SQLite under `sv apply` (the plain Compose files keep both for running
core alone); wildcard certificates; an app catalogue; a standalone binary; automatic upgrades; `app <dir>`; a Core API call
listing a person's apps; changing `database.version` on a running instance.

Wildcard certificates, and so a server with no public port and a publicly trusted certificate, need a proxy image built
with a DNS provider's module, which the stock image does not carry.

## 13. This version is done when

1. From an empty folder, `npm create`, `sv setup`, `sv server bootstrap`, `sv push` and `sv deploy` reach a healthy core on a
   new virtual machine, following `docs/operating.md` as written.
2. `sv deploy` run again changes nothing.
3. A deployment stopped after any step of §6.1 finishes when run again.
4. Two hosted apps and one person: moving between them asks for no second password, and signing out of core ends both.
5. An external app signs in with what `sv app show --secret` gives.
6. A hosted app cannot reach another app's container or database.
7. Every refusal in §6.5 and §4.5 is tested.
8. `sv upgrade` moves an instance from the previous release, on every release.
9. A backup restored to a new machine gives a working instance.
10. `sv deploy --ssh` works with no GitHub, and a runner decrypts nothing.
11. An app made from the template is hosted with `sv app add --git`, from the image its own workflow published, and `sv app upgrade`
    moves it to its next release.
12. `sv upgrade` moves core to the newest published release, and never backward.
13. `sv rollback --to` returns to a named release, and refuses as §10.3 says.
14. A scheduled backup reaches each kind of destination, and is restored from it to a new machine with `sv restore --from`.
15. `sv backup --app` and `sv restore --app` bring one app back without touching core or another app.
16. From GitHub, deploy, rollback and backup run against a server the runners reach, and against one reached through a self-hosted
    runner.
17. `sv seed` makes the accounts and the sample app on a development instance and on a staging one, with a random password on staging,
    and is refused on production by `sv` before it connects and by core when it is asked to anyway.
18. A container app of two services answers on a host of its own with its paths divided between them, one of them over `h2c`, keeps
    its data across a deployment, recreates a service whose mounted file changed, and is removed without touching another app.

## Changelog

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-30 | First draft, from the accepted RFC 0002.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-01 | Apps from git and app upgrades (§4.2.1), backups before an app changes version, scheduled backups to S3, git or SFTP and per-app backups (§6.4.3, §10.2.2), rollback to a named release (§10.3), and more commands from GitHub (§8.2): [workstream 0001](../workstreams/0001-operator-workflow.md).                                                                                                                                                                                                                     |
| 2026-11-01 | `sv seed` and core's `SV_ENVIRONMENT` (§4.4, §6.4, §13): test accounts and a sample app on development and staging instances, refused on production: [workstream 0002](../workstreams/0002-test-instances.md).                                                                                                                                                                                                                                                                                                          |
| 2026-11-02 | `sv push` refreshes a lock that no longer matches `suite.yml`, and `sv deploy --ssh` brings the server's toolkit to the pinned one before it sends the commit (§4.5, §8.1, §8.4, §10.1.1): [research 0003](../research/0003-database-connections.md).                                                                                                                                                                                                                                                                   |
| 2026-11-02 | An app's manifest may declare `database.pooling: transaction`, and every app with a database is given `<PREFIX>_POSTGRES_DIRECT_URL` (§2.2, §4.2, §4.2.1, §6.4.4): [research 0003](../research/0003-database-connections.md).                                                                                                                                                                                                                                                                                           |
| 2026-11-02 | The optional pooler: `database.pooler`, `images.pooler`, `sv database pooler enable                                                                                                                                                                                                                                                                                                                                                                                                                                     | disable`, `sv-pooler`in`sv apply`and its pools in`sv status` (§4.2.2, §6.4.5): [research 0003](../research/0003-database-connections.md). |
| 2026-11-02 | An app's manifest is the file `sovereign.manifest.json` at its source root, made into the image label by `@sovereignfs/manifest`; `sv` gives every hosted app `PORT`; manifest 2 has a lower-case `prefix` that is the default app name, an optional `signIn` (an app with none has no client and no launcher entry) and sized `generate` entries (§2.2, §4.2, §6.1, §6.4.1): [RFC 0003](../rfcs/0003-apps-of-their-own.md). Built in tasks 13.28 (the package, `PORT`, the file and the label) and 13.29 (manifest 2). |
| 2026-11-02 | A `generate` secret is URL-safe base64, which is what the toolkit has always made; the contract said base64 (`contracts/app-manifest.md` §2.5, §3).                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-08 | `npm create @sovereignfs app` takes `--port N` (asked when there is a terminal, otherwise 3100), and writes the one port into the manifest, the `dev` and `start` scripts and `.env.example` (§2, §2.2).                                                                                                                                                                                                                                                                                                                |
| 2026-11-15 | §2.2: `npm create @sovereignfs app` makes the first commit on `main`, creates and checks out `develop`, and writes a `CONTRIBUTING.md` with the develop/main workflow; the template's publish workflow refuses a tag whose commit is not on `main`.                                                                                                                                                                                                                                                                     |
| 2026-11-15 | §2.2: an app made by `npm create @sovereignfs app` is named `@sovereignfs/<name>` in its `package.json`, which stays `private`.                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-11-15 | §2.2, §2.3: an app's shared files and the `app sync`, `release`, `commits` and `settings` commands; its publish workflow is called on a merged `Release` promotion.                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-15 | §2.3: a repository of several components, described in `sovereign.json`, is served by the same commands and shared workflows.                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-16 | §9.5: `sv key escrow`, specified and not built (core-app §5.8).                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-11-17 | §9.5: `sv key escrow` and `sv key escrow open` built; turning escrow on and off is the owner's in the Console, since the toolkit holds no account, so there is no `--remove`.                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-17 | §2: `npm create @sovereignfs app` takes `--encryption`, for an app whose notes are encrypted in the browser and shared through core's keys.                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-11-17 | §10.1: `sv upgrade` moves core to the newest published core it supports, as `sv setup` chooses one, no longer only to the release's `newestCore`; §6: a deployment pulls an image it reads the user of when the server does not have it yet.                                                                                                                                                                                                                                                                            |
| 2026-11-19 | §4: an external app may name an account-deleted and a key return address (`--account-deleted`, `--key-return`), as a hosted app does through its manifest.                                                                                                                                                                                                                                                                                                                                                              |
| 2026-11-20 | §4.6, §9.6: `sv key export` and `sv export open`, for the owner's export of core (RFC 0008). Not built.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-11-30 | Container apps: images run as they are, on a host of their own, with routes, published ports, files, free variable names and a database (§1.2, §2.1, §4, §6, §7, §8.4, §10.2, §12, §13): [RFC 0011](../rfcs/0011-hosting-other-apps.md).                                                                                                                                                                                                                                                                                |
| 2026-11-30 | Container apps, as built: a service's container name is at most 63 characters and a variable is given from one place (contracts/suite.md §1.7); `sv restore --app` refuses a container app, as `sv backup --app` does (§10.2).                                                                                                                                                                                                                                                                                          |
| 2026-12-22 | §2.4: skills for an AI agent, which the toolkit writes (`sv skills`) and `sv upgrade` keeps up to date; `sv push` commits them (§2.1).                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-23 | §2.2, §4: an app's own sign-in pages on core's accounts: `--direct-sign-in`, `--direct-return`, `--core-sign-in` (core-app §3.6.7).                                                                                                                                                                                                                                                                                                                                                                                     |
