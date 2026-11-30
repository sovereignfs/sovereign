# Workstream 0013 — Hosting other apps

**Status:** ✅ Complete\
**Date:** November 2026\
**Author:** Claude Code\
**Goal owner:** kasunben\
**Governs:** [RFC 0011](../rfcs/0011-hosting-other-apps.md), [epic 13](../epics/operator-cli.md) (13.37 to 13.39)\
**Research:** [0002](../research/0002-third-party-app-compatibility.md)

---

## Goal

An operator runs software that was not built for the suite beside core, with the same `suite.yml`, `sv push` and `sv deploy`: ordinary
Docker images, one or several to an app, on a host the operator chooses, with its paths divided between them, the ports and files it
needs, and a database on the instance's server.

## Definition of done

- [x] `suite.yml` describes a container app, and the schema, the prose and their tests agree
- [x] `sv apply` deploys, updates, removes and purges one, without changing how any other app is deployed (seen with a pretended Docker)
- [x] The commands know it: add, update, list, show, secrets, logs, doctor, status, backup
- [x] A container app of two services runs against real Docker: routes, `h2c`, a file, a published port, a database
- [x] The operator's guide says how, and what is not backed up
- [x] Epic 13's 13.37 to 13.39 are ✅

## Decisions locked

| Decision   | Choice                                                                            | Rejected alternative and why                                                                    |
| ---------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The kind   | `container: true`, beside hosted and external                                     | A manifest the operator writes: it still demands a prefix, `_FILE` secrets and one service      |
| Containers | One to ten services to an app, on one network                                     | One image per app: software of two or more containers could not run at all                      |
| Hosts      | Any host name, for container apps only                                            | Custom hosts for hosted apps too: their address is part of their client and configuration       |
| Sign-in    | None made by `sv`; an external app beside it gives one                            | A client per container app: its addresses are the software's own, which the toolkit cannot know |
| Database   | Optional, on the instance's server, parts and URL in variables the operator names | One URL variable: much software cannot read one                                                 |
| Secrets    | Environment variables, from a file in `secrets/` Compose reads                    | `_FILE`: other people's images do not read it                                                   |
| Backups    | The database, not the volumes; every command that takes one says so               | Volume backups now: not asked for; the next thing to build (RFC 0011, open question)            |
| Ports      | Published by the app, never 80, 443 or the server's SSH port                      | Proxying TCP and UDP through Caddy: needs a proxy image of our own                              |
| Format     | `schema: 1`, a new kind an older toolkit refuses                                  | `schema: 2`: a migration for a file nothing misreads                                            |
| Committing | Directly on `develop`, one commit per checkpoint, never pushed by the agent       | A branch per leg: the owner's instruction for this run (2026-11-30); the owner releases it      |

## Prerequisites

- RFC 0011 accepted (2026-11-30).

## Legs

| Leg | Name              | Epic tasks   | Gate?              | Done when                                                    |
| --- | ----------------- | ------------ | ------------------ | ------------------------------------------------------------ |
| 1   | The specification | 13.37        | —                  | The RFC, the specification and the contract agree            |
| 2   | The toolkit       | 13.38, 13.39 | **Owner releases** | A container app runs against real Docker; the guide says how |

One leg is one review gate ([README](README.md#legs)). Leg 2 is one version of the toolkit: 13.38 alone would accept a file it cannot
deploy.

## Leg detail

### Leg 1 — The specification

**Epic tasks:** 13.37

**Why here:** the specification said an app with no manifest was out of scope, and it wins over the code.

**Technical notes:** the examples in `contracts/suite.md` are held to the schemas by `scripts/__tests__/operator-specs.test.ts`.

**Do not proceed if:** a rule cannot be stated for the schema or the toolkit to check.

### Leg 2 — The toolkit

**Epic tasks:** 13.38, then 13.39

**Why here:** the model and its checks come before anything that runs.

**Technical notes:** every place that reads "not external" as "hosted" must be found: give the new kind no top-level `image`, and the
compiler finds most. The lists of the files a deployment sends are in `commands/deploy.ts`, `server/receive.ts`, `apply/apply.ts` and
`suite/files.ts`. `sv apply` finds running apps by their Compose project, since a container's name joins an app's and a service's.

**Do not proceed if:** a change would alter what an instance with no container app renders or does.

## Risks

- A container's name joins two names, so a hosted app `a-b` and a service `b` of an app `a` collide: refused in `suite.yml`.
- A published port is reached without the proxy, and past some host firewalls.
- Volumes outside backups can be lost with the machine.

## Kill criteria

If other software needs more than the operator can say in `suite.yml` and `overrides/`, the specification and the checks stand, and the
operator's own Compose file wired to the proxy is the next design.

## Changelog

| Version | Date       | Change                                                                                                                                                                                                                 |
| ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-11-30 | Initial draft                                                                                                                                                                                                          |
| 0.2     | 2026-11-30 | Leg 1 committed. Leg 2 built; its test against real Docker did not finish (the machine’s disk filled during the image build), so 13.39 and the version are open                                                        |
| 0.3     | 2026-11-30 | Complete (0.147.0, toolkit 0.29.0): the container app ran against real Docker. Decided on the way: a container name is at most 63 characters, and `sv restore --app` refuses a container app. Releasing is the owner’s |
