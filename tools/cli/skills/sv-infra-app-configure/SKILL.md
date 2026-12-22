---
name: sv-infra-app-configure
description: "Change the settings of an app or of core on this Sovereign instance without changing its version: environment variables, launcher entry, an external app's sign-in addresses, a container app's host, routes and mounted files, Compose overrides. Use when the operator asks to change how an app is set up."
---

# Configure an app

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. `./sv push` and `./sv deploy` only when the operator has said yes, each time. For a version use
`sv-infra-app-update`, for a secret `sv-infra-secrets`, for connections `sv-infra-database`.

## 1. Find the right place

| What                                       | How                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| A hosted app's setting                     | `./sv app update NAME --env KEY=value`, or `--unset-env KEY`                         |
| A container app's setting                  | The same, with `--service SERVICE` when it has several                               |
| The launcher entry (hosted, external)      | `./sv app update NAME --description … --icon … --launch-url … --show` or `--hide`    |
| An external app's sign-in                  | `./sv app update NAME --redirect URL --post-logout URL --scope … --back-channel URL` |
| A container app's address                  | `./sv app update NAME --host HOST`; its DNS record comes first                       |
| A container app's routes, volumes or ports | `suite.yml`, by hand                                                                 |
| A file mounted into a container app        | `files/<app>/…`, and its line in `suite.yml`                                         |
| Core's setting                             | `core.env` in `suite.yml`, by hand; names start with `SV_`                           |
| Anything else about a container            | `overrides/compose/<name>.yml`                                                       |

Read the app's README or release notes for what the setting is called and does. Do not guess a name: an app may ignore one it does not
know.

Rules that `sv` enforces: a hosted app's variables start with its own prefix (`NOTES_`); one that ends in `_PASSWORD`, `_SECRET`, `_KEY`
or `_TOKEN` is a secret and is refused in `suite.yml`; and those that the deployment sets itself (addresses, database, storage) cannot be
set here.

`--redirect`, `--post-logout` and `--scope` **replace** the whole list. Give every value that should remain, not only the new one.

## 2. Overrides

A Compose file, merged over what `sv` writes. Use one only when nothing above does the job. The service is `core` for core, `app` for a
hosted app, and its own name in a container app. It may not publish a port or change a network. Start it with a comment that says why it
is there and when it can go.

`./sv push` does not check overrides; the server does when it deploys. If Docker is on this machine, check the syntax first with
`docker compose -f overrides/compose/<name>.yml config --no-consistency`; an override alone may still be told that it has no image.

## 3. Show it

```bash
git diff
git status --short
```

- **`./sv app update` drops the comments inside the entry it changes.** Put back any the diff shows as lost.
- Nothing that is a secret in `suite.yml`, `files/` or `overrides/`: all of it is pushed as it is.
- Say what happens: the app's container is recreated, a few seconds without it. For core, nobody can sign in anywhere meanwhile.
- Say so plainly when a change affects who can get in (`…_AUTH_SIGNUP`, redirect addresses, scopes, `--trusted`), and get a yes for that
  in particular.

## 4. Push, deploy, verify

```bash
./sv push -m "<what changes, and why>"
./sv deploy
./sv status
./sv logs <app>
```

Then check that the setting took effect, not only that the app is healthy. No backup is taken. If the deployment failed, undo the change
in the repository, push and deploy; do not use `./sv rollback` (`sv-infra-triage` says why).

## Hard stops

- Never change `server:`, `tls:`, `domain`, `environment` or `secrets:` as part of configuring an app.
- Never loosen who may sign in, or mark an external app `--trusted`, unless the operator asked for exactly that.
