# RFC 0011 — Hosting other apps beside the suite

|              |                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| **Status**   | Partially implemented (13.39 waits for its test against real Docker)                                   |
| **Date**     | November 2026                                                                                          |
| **Author**   | Claude Code (design work for `kasunben`)                                                               |
| **Scope**    | `tools/cli` (`sv`, `sv apply`), `contracts/suite.md`, `docs/specs/operator-cli.md`                     |
| **Research** | [0002](../research/0002-third-party-app-compatibility.md): other people's apps signing in through core |
| **Tasks**    | [13.37 to 13.39](../epics/operator-cli.md)                                                             |

## Summary

`suite.yml` gets a third kind of app, a **container app**: ordinary Docker images that know nothing of Sovereign. `sv apply` runs
them beside core on a host the operator chooses, sends them the paths they ask for through the one proxy, and gives them, if asked,
a database on the instance's server.

An app is still delivered as Docker images, pinned by digest in `suite.lock`, and the proxy is still the only thing that publishes
ports 80 and 443.

## Motivation

The toolkit deploys core and apps built for it: an image with a manifest, which reads its settings under its own prefix, reads
secrets from files, takes one database address and runs at `<name>.<domain>`. An operator's server usually has to run something else
as well, and no other image fits:

- it is configured by variables of its own, often with no prefix and with lower-case letters;
- it does not read `_FILE` variables, and wants the database's host, user and password separately;
- it has no manifest, and nobody who deploys it can write one that is true;
- it is several containers that serve one address, split by path, some of it gRPC over HTTP/2 without TLS (h2c);
- it needs a port of its own besides HTTP, a configuration file, and an address on a domain that is not core's.

Today the only way to serve one is a file in `overrides/caddy/`, which cannot run a container, check DNS, give a secret or remove
anything.

## Design

### 1. `suite.yml`

A container app is an entry under `apps` with `container: true`:

```yaml
apps:
  board:
    container: true
    host: board.example.net # optional; default board.<domain>
    connections: 10 # optional; its database pool, when it has a database
    services:
      api:
        image: ghcr.io/example/board-api:2.4.1
        env:
          BOARD_PUBLIC_URL: https://board.example.net
        secrets: [BOARD_SIGNING_KEY]
        database:
          url: BOARD_DATABASE_URL
        files:
          /etc/board/config.toml: api.toml # from files/board/api.toml
        volumes: [/var/lib/board]
        publish: ['7400/udp']
        health:
          port: 8080
          path: /healthz
      web:
        image: ghcr.io/example/board-web:2.4.1
    routes:
      - header:
          Content-Type: application/grpc*
        to: api:8080
        protocol: h2c
      - path: [/api/*, /live/*]
        to: api:8080
      - to: web:3000
```

| Field         | Meaning                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `container`   | `true`: this is a container app                                                                           |
| `host`        | The public name it answers at. Without it, `<name>.<domain>`                                              |
| `services`    | One to ten containers, each by a name: letters, digits and hyphens, not beginning with `sv-`              |
| `routes`      | Which requests for the host go to which service (§4). Without it, one service, which has `port`           |
| `connections` | The database pool the app's role is limited to (operator-cli §6.4.4). Counted with core's and every app's |

and in a service:

| Field      | Meaning                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `image`    | A tag or a digest, never `latest`; pinned by digest in `suite.lock`                              |
| `port`     | The HTTP port the proxy sends the whole host to. Only in an app with no `routes`                 |
| `env`      | Variables, by any name a shell accepts. A value is literal: `$` means `$`                        |
| `secrets`  | Names of variables whose values are in `secrets.age.yml` (§7)                                    |
| `database` | Which variables receive the database's `url`, `host`, `port`, `name`, `user` and `password` (§8) |
| `files`    | A path in the container, and the file under `files/<app>/` mounted there, read only (§6)         |
| `volumes`  | Paths in the container that are kept between deployments                                         |
| `publish`  | Ports of the server sent straight to the service (§5)                                            |
| `health`   | A `port` and a `path` that answer 2xx when the service works (§9). Optional                      |

What an image needs that this does not say (a command, a user, a capability, a device) goes in
`overrides/compose/<app>.yml`, as for any app (contracts/suite.md §5).

### 2. Names

| Thing     | Name                                     |
| --------- | ---------------------------------------- |
| Project   | `sovereign-app-<app>`                    |
| Container | `sv-app-<app>-<service>`                 |
| Network   | `sv-net-app-<app>`                       |
| Volume    | `sovereign-app-<app>_<service>-data-<n>` |
| Database  | `app_<app>`, with a role of that name    |

Services of one app reach each other by their service names, as in any Compose project. Because a container's name joins two names,
the toolkit refuses a `suite.yml` where two containers would get the same one (`board-web` as an app, beside `board` with a service
`web`). `sv apply` finds an app's containers by their Compose project, never by the beginning of a name, so removing or purging one
app cannot touch another's.

### 3. Hosts

A host is a lower-case host name, with no wildcard. It must be unlike core's domain, every hosted app's address and every other
container app's host. DNS for it points at the server and is checked like core's; its certificate is made like core's.

Hosted apps keep `<name>.<domain>`: this RFC changes nothing about them.

### 4. Routes

The host's site is a list, tried in order, of `path` (a list of Caddy path patterns), `header` (names and the values they must
have, `*` allowed at either end), or both, which must then both match; `to` as `service:port`; and `protocol`, `http` (the default,
which carries WebSocket too) or `h2c`, for a server that speaks gRPC or HTTP/2 without TLS. A route with no matcher takes the rest
and so comes last. A request nothing matches is answered 404. The patterns allow no whitespace, quote, brace or backslash, so a value
cannot write anything else into the proxy's configuration.

### 5. Published ports

`'7400/udp'` publishes the server's port 7400 to the service's 7400; `'8443:443/tcp'` publishes 8443 to 443. The server's port may
not be 80 or 443, nor the port SSH uses (`server.port`, else 22) over TCP, nor Mailpit's 8025 on an instance that runs it, and no two
services of the instance may publish the same one. Such a port does not go through the proxy: it has no TLS but what the app gives
it, and the server's firewall is the operator's to open. Docker publishes past some host firewalls (`ufw` among them). The rule that
only the proxy publishes ports becomes: only the proxy publishes 80 and 443.

### 6. Files

`files/<app>/` in the instance repository holds configuration files, which `sv push` commits and `sv deploy` sends with the rest. A
service mounts one read only at a path it names. `sv apply` keeps them on the server under `files/<app>/`, and labels each service
with a digest of the files it mounts, so a changed file makes a new container, which a bind mount alone would not. A file named and
not committed is refused. Files are in git, in the clear: **a file holds no secret.** An app whose file must hold one is not covered
yet.

### 7. Variables and secrets

Names are any a shell accepts; nothing is injected but what is listed. A name that looks like a secret by its ending (`_PASSWORD`,
`_SECRET`, `_KEY`, `_KEYS`, `_TOKEN`, and their `_FILE` forms) may be in `env` only with an empty value, and `sv push` looks for
values that look like secrets, as everywhere.

A name in `secrets` is set with `sv secret set NAME --app APP`, and `sv push` and `sv apply` refuse one with no value. The value is
given as an ordinary environment variable, because other people's images do not read files. That has a cost, stated here and in the
guide: **whoever can ask Docker about containers on the server can read it** (`docker inspect`). Whoever can do that already holds the
server. No secret is written into a release: `sv apply` puts them in a Compose file of their own in `secrets/`, which only root can
read, and gives it to Compose after the app's file.

### 8. A database

A service with `database` gets a role and a database of the app's name on the instance's server, as a hosted app does, and the
variables it names get the parts: `host` (`sv-database`), `port` (5432), `name`, `user`, `password`, and `url`
(`postgres://user:password@sv-database:5432/name?sslmode=disable`: the server is on a private network and speaks no TLS). One
database for the app, however many services name it. It never goes through the pooler, which only an app that declares it can use. The
server is put on the app's network only when a service asks for a database.

### 9. Health

A service with `health` is asked at that port and path **by the proxy, on the app's own network, before the proxy answers for the
app's host**. A path that works only through the public address therefore never passes. A service without it is healthy once its
container has been running for a few seconds without restarting, and, if its image defines a health check, once Docker says it is
healthy. As with hosted apps, an app that fails is reported and does not stop the others, and the proxy answers for it only once every
service is healthy.

### 10. Networks and checks

The app's network holds its containers, the proxy, and the database server when asked. On it the proxy answers to core's name, every
hosted app's and the app's own host, so an app can reach core to sign people in and can reach itself. On core's network it also
answers to each container app's host, so core can send an app registered with it its notices. Hosted apps' networks and checks do not
change.

`sv apply`'s last step asks each container app's host over https from a container on the app's own network.

### 11. Removing, backups and recovery

Removing a container app stops its containers and removes its network and files; its volumes, database and secrets stay, and `purge`
deletes them.

**Its volumes are not in backups.** A whole-instance backup holds its database, with every database, and says that the volumes are
left out; `sv backup` of an app alone refuses it; a restore leaves its volumes as they are, so the app's database may be older than
its volumes afterwards. `sv app remove --purge` says that no backup holds what it deletes. Backing them up is the next thing to
build.

### 12. Commands

- `sv app add NAME --container --image REF --port PORT`, with `--host`, `--health PATH`, `--volume`, `--publish` and `--env`, writes
  an app of one service, `app`. Anything more is written in `suite.yml`, which `sv push` checks.
- `sv app update` changes `--host`, `--image` and `--env` (with `--service` when there is more than one) and `--connections`.
- `sv secret set --app` takes a name the app lists. `sv secret rotate` refuses a container app: it has no client secret.
- `sv logs NAME` shows every service; `sv doctor` checks the host's DNS and lists the published ports; `sv status`, `sv app list` and
  `sv app show` show the kind and the address.

A container app is no client at core and has no launcher entry. To list it in the launcher or sign people in to it through core, add
an external app beside it, with its addresses (contracts/suite.md §1.7).

### 13. The format

`suite.yml` and `suite.lock` stay `schema: 1`. The lock gets `containers`, an image for each service of each container app. Nothing
an older file says means anything new, and an older toolkit refuses a file with a container app instead of misreading it or deploying
part of it, so the number need not change (contracts/suite.md §4). The toolkit that reads one is the one the instance pins.

## Security

- A container app is trusted with what it is given: its variables and secrets, its database, its volumes, and a network on which
  there is only the proxy and, if asked, the database server, whose role can open its own database alone. It is on no other app's
  network and not on core's.
- It runs as its image says, possibly as root. An operator who wants less says so in `overrides/`.
- An app at a subdomain of core's domain is the same _site_ as core to a browser. Core's cookies are `__Host-` cookies over https,
  which a sibling cannot set or replace, and core checks the origin of what changes something. A host on another domain separates
  further, and is what an operator should choose for software they trust less.
- Published ports reach a service without the proxy: no TLS, no hardening headers.
- Route, host and path values are limited to characters that cannot change the proxy's configuration beyond their own place.

## Alternatives

- **A manifest the operator writes** (`--manifest`, which exists): it still demands a variable prefix, `_FILE` secrets, one database
  address, `PORT`, one container and a health path, which are what other people's images lack.
- **The operator's own Compose file**, wired to the proxy by `sv`: the most freedom, and the least the toolkit can check, back up,
  remove or explain.
- **Custom hosts for every app, hosted ones included**: not asked for; a hosted app's address is part of its client registration and
  its configuration, and moving it is a change of its own.

## Not in this version

Backups of a container app's volumes; a sign-in client made for a container app; the connection pooler for it; wildcard certificates;
making a container app trust the proxy's own authority (`tls.mode: internal`); opening the server's firewall; several hosts for an
app, or redirects between them; secrets in files; custom hosts for hosted apps.

## Open questions

1. Whether whole-instance backups should hold container apps' volumes by default, or only those an app lists.

## Compatibility

Additions only. An instance with no container app renders the same files as before, and `sv apply` does the same things.
