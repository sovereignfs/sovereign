---
name: sv-infra-app-add
description: 'Add an app made for the suite, or one that runs elsewhere, to this Sovereign instance: DNS record first, then sv app add, env and secrets, push and deploy, verify. Use when the operator asks to add a new app to the instance.'
---

# Add an app to this instance

For software that was not made for the suite, use `sv-infra-container-app` instead.

Everything is run as `./sv` from this repository. Treat it as **production**, with real people's accounts, unless `environment` in
`suite.yml` says otherwise. `./sv push` publishes and `./sv deploy` touches the server — only when the operator has said yes, each time.

## 1. Before anything: DNS

Certificates are per host, so **the app's `A` record must exist before its deployment**. The
operator creates the record, pointing at `server.host` in `suite.yml`, and confirms it. Do not create DNS records yourself. Which name:

- **hosted:** always `<app>.<domain>`, with `domain` as in `suite.yml`; it cannot have another.
- **container:** `<app>.<domain>`, or the name given with `--host`.
- **external:** none here. It runs elsewhere, under its own name.

If `./sv doctor` later says the name does not resolve, ask the authoritative nameserver before concluding anything — a local
resolver can cache a missing name for half an hour:

```bash
dig +short NS <zone>                 # who answers for the domain
dig +short A <host> @<one of those>
```

## 2. Stage the app (repository only)

An app with a database takes 12 connections unless told otherwise. If `./sv database` shows fewer left, the deployment is refused: settle
that first with `sv-infra-database`.

Look at an existing app's entry in `suite.yml` first — it is the best template. Three shapes:

```bash
./sv app add <name> --image REF   # hosted: sv runs the image
./sv app add <name> --external --name "<Display>" --redirect URL  # runs elsewhere, signs in through core
./sv app add <name> --container --image REF --port PORT [--host HOST]  # any other software
```

Adding a hosted app asks for confirmation, and is refused where there is no terminal to ask in, as when an agent runs it. Agree the
name and image with the operator first, then pass `--yes`, and show them what the command printed: the sign-in scopes the app asks
for, and whether it gets a database.

Hosted and container apps take `--env KEY=value` for their environment. No backup holds a container app's volumes: say so before
adding one that has any. An external app's client ID and secret are made on the server at deploy
time (the operator reads them with `./sv app show NAME --secret` — that command shows a secret; the agent never runs it).

For env vars and secrets the app needs, check its README and release notes before staging. Anything a secret: the operator sets it with
`./sv secret set` (their hidden prompt); never put a value in `suite.yml` or run `secret set` yourself.

Then show the operator:

```bash
git diff    # only suite.yml and suite.lock should change
```

and say what will happen on the server: a new container, its database (if the app has one), and its certificate.

## 3. Push and deploy

```bash
./sv push -m "Add <App>, which <what it is for>"
./sv deploy
```

## 4. Verify

```bash
./sv status          # the app is listed and healthy, at the new image
./sv logs <app>      # started clean; migrations applied if it has a database
./sv doctor          # the new name resolves and answers over https
```

And check the app's own URL answers from outside. If it does not: read what `doctor` and the logs say, and tell the operator — do
not work around a refusal, and do not touch the server around `./sv`.

## Hard stops

- Never deploy a hosted or container app before the operator confirms the DNS record exists.
- Never run `./sv secret set`, `./sv app show --secret`, or handle a secret's value.
- Removing an app later is `sv-infra-app-remove` (no `--purge`); `--purge` destroys data and is the operator's alone.
- Never edit `suite.lock` by hand.
