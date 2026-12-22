---
name: sv-infra-container-app
description: 'Deploy software that was not made for the suite on this Sovereign instance, from its ordinary Docker images, on a subdomain or on a completely different domain: choosing the address, DNS, suite.yml, secrets, database, ports, first login, optional sign-in through core. Use when the operator wants to self-host any third-party or custom app, website or service beside the suite.'
---

# Host a non-Sovereign app

`sv` calls this a **container app**. Everything is run as `./sv` from this repository. The new app shares one machine with
core and people's accounts. `./sv push` and `./sv deploy` only when the operator has said yes, each time.

If the image is made for the suite (it carries a Sovereign manifest), use `sv-infra-app-add` instead. An entry with `container: true` already in
`suite.yml` is a good one to copy from.

## 1. Does it fit?

Read the software's own self-hosting guide and its Compose file, and find out: images and exact versions, the HTTP port, what it stores
and where, the database it wants, its secrets, other ports, and how the first administrator is made. Then settle with the operator:

- **Memory and disk.** `./sv doctor` gives the free disk; `sv` does not report memory. Say what the software asks for, and be wary of
  anything that wants 1 GB or more.
- **Database.** The instance's PostgreSQL can give it one, for 12 connections unless `connections:` says otherwise. If `./sv database`
  shows fewer left, `sv-infra-database` comes first. MySQL, Redis and the like run as another service of the app, with a volume.
- **Backups. No backup holds a container app's volumes**, only its database if that is the instance's PostgreSQL. If what is in the volume
  matters, agree how the operator will save it before it goes live.
- **Trust.** Use the project's official images. The app gets a network of its own and does not see the other apps, but it does share the
  machine.
- **Private images:** `docker login` on the operator's machine lets `sv` look the image up, but the server pulls it by itself and `sv` gives it
  no login. Plan on a public image, or stop and work this out with the operator first.
- **It cannot be hosted this way** if it needs port 80 or 443 for itself, raw access to Docker or the host's network, or more than one
  host name for its services.

## 2. The address

|                   | Example             | `--host`            | Choose it for                             |
| ----------------- | ------------------- | ------------------- | ----------------------------------------- |
| Under the suite   | `<name>.<domain>`   | Leave out           | Something that belongs with the suite     |
| Another subdomain | `board.example.org` | `board.example.org` | The operator's own tools                  |
| Another domain    | `www.example.net`   | `www.example.net`   | A separate site, or software trusted less |

Browsers treat every name under one registered domain as one site, core included. For software that is trusted less, or where strangers can post
pages or files, recommend another domain.

An app has **one** host. To send a second name to it (`example.net` to `www.example.net`), add `overrides/caddy/<app>.caddy`; that name needs
its DNS record too, and `./sv doctor` does not check it:

```
example.net {
	redir https://www.example.net{uri} permanent
}
```

## 3. DNS (operator)

The operator makes an `A` record for the host, to `server.host` in `suite.yml`, at whoever runs that domain's DNS. For a bare domain
(`example.net`), it is an `A` record on the domain itself. Then check at the source:

```bash
dig +short NS example.net                        # who answers for the domain (the domain, not the subdomain)
dig +short A <host> @<one of those>              # the server's address and nothing else
dig +short AAAA <host> @<one of those>           # nothing: an old IPv6 record breaks the certificate
dig +short CAA example.net @<one of those>       # nothing, or a line that allows letsencrypt.org
```

- A proxy in front (Cloudflare's orange cloud) hides the address, and `sv` refuses it: set the record to DNS only.
- If the name already serves a live site, changing the record takes that site down. Ask first.
- The server checks **every** name before it changes anything, so one missing record holds up the whole deployment.

## 4. Stage it (repository only)

**One container, one HTTP port:**

```bash
./sv app add <name> --container --image <image>:<version> --port <port> \
  --host <host> --volume /path/it/writes/to --health /healthz --env KEY=value
```

`--volume`, `--env` and `--publish 7400/udp` can be repeated; `--host` and `--health` can be left out. `<name>` is short and in lower case.
For a database or secrets, run this first and then add them in `suite.yml` by hand.

**Several containers, or paths that go to different ones:** write it in `suite.yml`.

```yaml
apps:
  # What it is, who it is for, and where its configuration comes from.
  board:
    container: true
    host: board.example.net
    connections: 8 # its database role may then hold 10
    services:
      api:
        image: ghcr.io/example/board-api:2.4.1
        env:
          BOARD_PUBLIC_URL: https://board.example.net
        secrets:
          - BOARD_SIGNING_KEY
        database:
          url: BOARD_DATABASE_URL # or host, port, name, user, password
        files:
          /etc/board/config.toml: config.toml # from files/board/config.toml
        volumes:
          - /var/lib/board
        health:
          port: 8080
          path: /healthz
      web:
        image: ghcr.io/example/board-web:2.4.1
    routes:
      - to: api:8080
        path:
          - /api/*
      - to: web:3000 # no path: takes the rest, so it is last
```

- **Versions:** an exact tag, never `latest`, which is refused. Not a loose one like `2` either: it hides what is running.
- **Public address:** nearly all software must be told its own (`…_URL`, `…_DOMAIN`): `https://<host>`, with no port. Turn off its own TLS and
  Let's Encrypt, since the proxy does that. If it asks which proxies to trust, it is behind one.
- **Routes:** first match wins. gRPC needs `protocol: h2c`. With routes, no service has a `port:`. Services reach each other by name, as
  `http://api:8080`.
- **Volumes:** every path it writes to. Add new ones at the end and never reorder them, or data ends up at the wrong path.
- **Files** are committed in the clear: no secret in one.
- **Published ports** go round the proxy, with no TLS but the app's own. The operator opens them in the server's firewall and the hosting provider's.
- **Commands, users, capabilities:** `overrides/compose/<name>.yml` (`sv-infra-app-configure`).

**Secrets:** list the names under `secrets:`, and the operator runs `./sv secret set NAME --app <name>` for each and types the value. The
push is refused until all have one. Ask them to keep a copy of any key that encrypts what is stored. If the software reads a secret only
from its configuration file, stop: find a way to give it by variable first.

## 5. The first login

Much software lets **whoever arrives first** become its administrator, and the address is public, with its name in the public certificate
logs, from the first minute. So before deploying:

- Set the first administrator, or closed registration, by variable or secret where the software allows it.
- Otherwise the operator is ready to open the page and claim it at once. Never do it for them: it takes a password.
- Turn off open sign-up unless they want it, and default passwords in any case.

## 6. Show, push, deploy

```bash
git diff && git status --short    # suite.yml, suite.lock, and files/<name> or overrides/ if used
./sv doctor                       # the new name resolves to the server
```

Say what will happen: new containers, a certificate, a database if asked for, ports to open. The other apps keep running. Then, with the
operator's yes:

```bash
./sv push -m "Add <App> at <host>, to <what it is for>"
./sv deploy
```

## 7. Verify

```bash
./sv status
./sv logs <name>                        # every service; look for a restart loop, not only for errors
./sv doctor
curl -sSI https://<host> | head -5      # a valid certificate, and an answer from the app and not a 502
```

Without a `health:`, healthy means only that the container stays up. So have the operator open it, sign in, and do the one thing that it is
for. Test what is easy to miss: live updates, uploads, a published port from outside, mail.

- **502:** the port is wrong, or the app listens on `127.0.0.1` inside its container and not on `0.0.0.0`.
- **Redirect loop, or links to `http://`:** its public address or its proxy setting is wrong.
- **Certificate error:** DNS, a leftover `AAAA`, or `CAA`. See `./sv logs proxy`. Do not deploy over and over: the authority limits attempts.
- **Restarts at once:** often a variable that its start-up script needs and its documentation leaves out: read the image's entrypoint.

If the deployment failed, the other apps are up. Fix the entry, push and deploy, or take it out with `sv-infra-app-remove`; not
`./sv rollback`.

## 8. Sign-in through core (optional)

A container app is not in the launcher and has its own accounts. If the software speaks OpenID Connect, add an **external app** beside it:

```bash
./sv app add <name>-signin --external --name "<Display name>" --redirect https://<host>/<its callback path>
```

The callback path is in the software's documentation and must match exactly. After a deployment, the operator reads the client ID and secret
with `./sv app show <name>-signin --secret`, and gives the software the secret with `./sv secret set`. The issuer is `https://<domain>`,
with `domain` as in `suite.yml`. Then deploy again. Anyone with an account on core can then reach its sign-in, so the software itself must
decide who gets in. Keep one local administrator until this is proved to work.

## Afterwards

Updates: `./sv app update <name> [--service SERVICE] --image REF` (`sv-infra-app-update`). Nothing announces them, so suggest that the operator
follows the project's releases. Write down what the next update must know (which images go together, what is in a volume)
in the last section of `AGENTS.md`, or in a skill of the operator's own.

## Hard stops

- Never deploy before the DNS record is confirmed at its source.
- Never change DNS, set a secret, or create the first account: the operator does.
- Never mount Docker's socket or a path of the server, or give a container extra privileges, unless the operator has asked for it knowing
  that it can hand the whole machine to that app.
- Never run a Compose file on the server directly. If `sv` cannot express something, say so.
