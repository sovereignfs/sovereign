# The instance repository

The exact shape of the files in an operator's instance repository. It is the convention the operator CLI implements; where the
two disagree, this document wins and the CLI is the bug. What the CLI does with them is in
[`docs/specs/operator-cli.md`](../docs/specs/operator-cli.md).

The key words **MUST**, **MUST NOT**, **SHOULD** and **MAY** are used as described in RFC 2119.

`suite.yml` and `suite.lock` are defined by JSON Schemas ([`schemas/suite-v1.schema.json`](schemas/suite-v1.schema.json) and
[`schemas/suite-lock-v1.schema.json`](schemas/suite-lock-v1.schema.json)). The rules below that a schema cannot express are
checked by the CLI.

---

## 1. `suite.yml`

What the operator chose, and only that. It is YAML, written by `sv` and safe to edit by hand.

```yaml
schema: 1
domain: sovereign.fs
core:
  version: 0.49.0
  env:
    SV_SMTP_HOST: smtp.sovereign.local
    SV_SMTP_PORT: '587'
database:
  version: '18'
server:
  host: 203.0.113.7
  deploy: ssh
tls:
  mode: per-host
  email: operator@sovereign.local
secrets:
  recipients:
    - age1zvkyg2lqzraa2lnjvqej32nkuu0ues2s82hzrye869xeexvn73equnujwj
    - age1lggyhqrw2nlhcxprm67z43rta597azn8gknawjehu9d9dl0jq3yqqvfafg
apps:
  notes:
    image: ghcr.io/example/notes:1.2.0
    env:
      NOTES_DEFAULT_LOCALE: en
  wiki:
    external: true
    name: Team wiki
    redirect:
      - https://wiki.sovereign.local/auth/callback
    scopes:
      - openid
      - profile
      - email
  board:
    container: true
    host: board.sovereign.local
    services:
      api:
        image: ghcr.io/example/board-api:2.4.1
        env:
          BOARD_PUBLIC_URL: https://board.sovereign.local
        secrets:
          - BOARD_SIGNING_KEY
        database:
          url: BOARD_DATABASE_URL
        files:
          /etc/board/config.toml: api.toml
        volumes:
          - /var/lib/board
        publish:
          - 7400/udp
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
      - path:
          - /api/*
          - /live/*
        to: api:8080
      - to: web:3000
```

### 1.1 Top level

| Field         | Required | Meaning                                                                                                                             |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `schema`      | yes      | This file's format version. `1` here (§4)                                                                                           |
| `domain`      | yes      | Core's host, with no scheme. Core is `https://<domain>`, a hosted app `https://<name>.<domain>`, and a container app its `host`     |
| `environment` | no       | `development`, `staging` or `production`: what the instance is for. Default `production`. §1.1.1                                    |
| `core`        | yes      | §1.2                                                                                                                                |
| `database`    | yes      | §1.3                                                                                                                                |
| `server`      | yes      | §1.4                                                                                                                                |
| `tls`         | no       | §1.5. Default `mode: per-host`                                                                                                      |
| `secrets`     | yes      | §1.6                                                                                                                                |
| `backup`      | no       | §1.8. Where backups go besides the operator's machine, and when. Not built yet                                                      |
| `apps`        | no       | §1.7. An instance with none is complete                                                                                             |
| `purge`       | no       | Names of removed apps whose data the next deployment deletes. Written by `sv app remove --purge`, and no name may also be in `apps` |

### 1.1.1 `environment`

An instance that is not `production` catches the mail it sends instead of sending it, so that someone can read the links that verify
and reset accounts without a mail server. An instance that does not say is `production`, so a file written before this field existed
means what it did.

| `environment`            | Mail                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| `development`, `staging` | Core is sent to Mailpit, which `sv apply` runs beside it, unless `SV_SMTP_HOST` is set             |
| `production`             | Core is given no mail settings. Mail is the operator's: `core.env`, `secrets.age.yml`, the Console |

- On `development` and `staging`, core's `SV_SMTP_HOST`, `SV_SMTP_PORT` and `SV_SMTP_FROM` default to Mailpit's address inside core's
  network, port 1025 and `noreply@<domain>`. Each is replaced by the same name in `core.env`. An operator who sets `SV_SMTP_HOST` has
  chosen where mail goes: Mailpit is not run, and the other two defaults are not given.
- `SV_SMTP_USER` in `core.env` with no `SV_SMTP_HOST` is refused outside `production`, since Mailpit takes no login.
- Mail saved in the Console takes precedence over all of this, as it does over the environment ([core-app §3.6](../docs/specs/core-app.md)).
- Mailpit's inbox is on the server's own loopback address and is never given a public name or a port on its network. It is read through
  `sv mail`, which opens it over SSH (operator-cli §4.4).
- `staging` differs from `development` in what the operator means by it, and in one thing the toolkit does: the seed (below).
- **The seed.** On `development` and `staging`, `sv seed` ([operator-cli §4.4](../docs/specs/operator-cli.md)) makes test
  accounts and a sample app on the instance, and it is refused on `production`. Core is told the environment as `SV_ENVIRONMENT`
  ([core-app §3.15.1](../docs/specs/core-app.md)), which is set from this field, and `core.env` MUST NOT set it.

### 1.2 `core`

| Field     | Required | Meaning                                                                                            |
| --------- | -------- | -------------------------------------------------------------------------------------------------- |
| `version` | yes      | Core's version, `X.Y.Z`. The image's tag is this                                                   |
| `env`     | no       | Other settings for core, as in `apps/core/.env.example`. Names begin `SV_`, and values are strings |

`core.env` MUST NOT hold a variable the deployment provides or refuses:

`SV_URL`, `SV_AUTH_SECRET`, `SV_FIELD_ENCRYPTION_KEYS`, `SV_DB_DIALECT`, `SV_POSTGRES_URL`, `SV_SQLD_URL`,
`SV_SQLD_ADMIN_URL`, `SV_SQLD_NAMESPACE`, `SV_SQLITE_URL`, `SV_AUTH_COOKIE_DOMAIN`, `SV_AUTH_WEBAUTHN_RP_ID`, `SV_ENVIRONMENT`, `SV_POSTGRES_POOL_MAX`, `SV_STORAGE_DRIVER`, `SV_STORAGE_PATH`, `SV_STORAGE_SIGNING_KEY`, or any of these
with `_FILE`.

A secret MUST NOT be in `env`. A name ending in `_PASSWORD`, `_SECRET`, `_KEY`, `_KEYS` or `_TOKEN` is refused, and belongs in
`secrets.age.yml` (§3).

### 1.3 `database`

| Field            | Required | Meaning                                                                                                                                                  |
| ---------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`        | yes      | PostgreSQL's major version, as a string. It cannot change on a running instance                                                                          |
| `maxConnections` | no       | The server's `max_connections`, 20 to 1000. Default 100, which is PostgreSQL's own                                                                       |
| `connections`    | no       | How many connections each may hold: `core` and `app` (each hosted app), 2 to 100. Default 10 for both, which is what core's and the template's pools are |

| `pooler` | no | Runs a connection pooler for the apps that can use one (below). Absent: none runs. Present, even as `{}`: it does |

PostgreSQL is the only engine in this version, so there is no field for it.

**The pooler** ([operator-cli §6.4.5](../docs/specs/operator-cli.md)) is PgBouncer in transaction mode, in this repository's own image. It is for
an instance with many apps, which would otherwise share the server's connections one for one.

| Field        | Required | Meaning                                                                                           |
| ------------ | -------- | ------------------------------------------------------------------------------------------------- |
| `poolSize`   | no       | The server connections the pooler may open for each app that goes through it, 2 to 100. Default 5 |
| `maxClients` | no       | The connections all the apps together may open to the pooler, 20 to 5000. Default 200             |

- Only an app whose manifest declares `database.pooling: transaction` goes through it ([`app-manifest.md`](app-manifest.md) §2.2). Any other app, and core
  always, connect to the database server itself, so turning it on or off changes nothing for them.
- A pooled app's role holds at most its `poolSize` (or its own `connections`, if smaller) for the pooler, plus 2 for the direct address
  and the **2** of headroom of every role. It is that sum that counts against `maxConnections` for such an app.
- The connections the pooled apps' own pools may open MUST add up to no more than `maxClients`.

**Connection limits** ([operator-cli §6.4.4](../docs/specs/operator-cli.md)). A service's `connections` is the size of its connection
pool, given to it as `SV_POSTGRES_POOL_MAX` or `<PREFIX>_POSTGRES_POOL_MAX`. Its role's `CONNECTION LIMIT` is that number plus **2**, so
that a connection the server has not yet seen close, left by a container that was killed, does not keep its replacement out. An
app's own number is `connections` under its entry in `apps` (§1.7), and the default `connections.app` otherwise.

- The limits of core and of every hosted app that has a database MUST add up to no more than `maxConnections` less 3, which PostgreSQL
  keeps for the superuser and `sv apply` and backups use. `sv apply` refuses a deployment that does not, **when the operator has set
  `maxConnections` or `connections`**. When they have set none, it warns and deploys, so an instance that already has more apps than the
  defaults hold keeps deploying.
- The server is given `max_connections` only when `maxConnections` is not 100, so that an instance that sets nothing is not restarted
  by this. A change restarts the server, and the deployment says so before it does.
- A lower limit does not end a connection already open. It applies to the next one.

### 1.4 `server`

| Field     | Required | Meaning                                                                                                                                                            |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `host`    | yes      | A host name or an IP address                                                                                                                                       |
| `port`    | no       | Its SSH port. Default `22`                                                                                                                                         |
| `user`    | no       | The SSH user. Default `root`. Any other user needs `sudo` without a password for `sv server bootstrap`, which then lets it use Docker                              |
| `deploy`  | no       | `ssh` (the default) or `github`: how `sv deploy` goes                                                                                                              |
| `hostKey` | no       | The server's SSH host key (`ssh-ed25519 AAAA…`), written by `sv server bootstrap`. A runner checks the server against it, since it has no `known_hosts` of its own |

### 1.5 `tls`

| Field   | Required | Meaning                                                                                                                                                   |
| ------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`  | no       | `per-host`: a public certificate per name, by HTTP challenge. `internal`: certificates from the server's own authority, for a machine with no public port |
| `email` | no       | The address the certificate authority may write to, in `per-host`                                                                                         |

With `internal`, a device must be told to trust the server's authority, or a browser warns on every page, and installing core
as an app and passkeys will not work until it does.

### 1.6 `secrets`

| Field        | Required | Meaning                                                                                                                                    |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `recipients` | yes      | The age public keys every secret is encrypted to, at least one, none twice. The operator's, and the server's once it has been bootstrapped |

A recipient may be a recovery key, which `sv key recovery` adds with the comment `# recovery key` on its line
([operator-cli §9.4](../docs/specs/operator-cli.md)); backups are encrypted to every recipient but the server's.

### 1.7 `apps`

A map from an app's name to what it is. A name:

- is a DNS label: lower-case letters, digits and hyphens, 2 to 32 characters, starting with a letter and ending with a letter
  or digit;
- is a hosted app's subdomain, a container app's default one, and core's managed key for an app, so changing it makes a different
  app;
- MUST NOT be `core`, `proxy`, `database`, `mailpit`, `www`, `api` or `auth`.

A **hosted app**:

| Field          | Required | Meaning                                                                                                                                                                                                      |
| -------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `image`        | yes      | The image, with a tag or digest. Never `latest`, and never with no tag                                                                                                                                       |
| `connections`  | no       | Its connection pool size (§1.3), instead of `database.connections.app`                                                                                                                                       |
| `manifest`     | no       | An `https` address of its manifest, for an image with no label                                                                                                                                               |
| `source`       | no       | The GitHub repository the image was found from (`https://github.com/OWNER/REPO`), written by `sv app add --git`, which `sv app upgrade` follows. Not built yet                                               |
| `env`          | no       | Other settings for the app. Names begin with the manifest's variable prefix, and values are strings. Holds to §1.2's rule on secrets, and MUST NOT set what [`app-manifest.md`](app-manifest.md) §3 provides |
| `directSignIn` | no       | `true` when the operator allows the app its own sign-in page for core's accounts, which its manifest must ask for ([`app-manifest.md`](app-manifest.md) §5.5). Default `false`                               |
| `launcher`     | no       | Changes to its launcher entry (below)                                                                                                                                                                        |

A hosted app's trust, addresses and scopes are not here: they come from the manifest and its name. An app whose manifest has no `signIn`
has none of them, no client at core and no launcher entry ([`app-manifest.md`](app-manifest.md) §2.3), and `launcher` is refused for it.

When `sv app add` is given no name for a hosted app whose manifest is version 2, the name is the manifest's `prefix`
([`app-manifest.md`](app-manifest.md) §2.4), if it is a name by the rules above, and a refusal that asks for one if it is not.

A hosted app MAY also have `connections`: its pool size, 2 to 100, instead of `database.connections.app` (§1.3). It is used only by an app
whose manifest has `database`.

An **external app**:

Signing out of an external app ends that app's session and leaves the person's core session (core-app §3.6.5): `sv apply`
registers it with `--keep-core-session` on a core of 0.119.0 or later, and on an older one leaves it as it was. A hosted app
signs the person out of core too, as signing out of core does.

| Field            | Required | Meaning                                                                                                                                                       |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `external`       | yes      | `true`                                                                                                                                                        |
| `name`           | yes      | The name people see                                                                                                                                           |
| `redirect`       | yes      | Sign-in addresses, at least one. `https`, matched exactly                                                                                                     |
| `postLogout`     | no       | Addresses core may return a person to after sign-out                                                                                                          |
| `backChannel`    | no       | The address core posts a logout notice to                                                                                                                     |
| `accountDeleted` | no       | The address core tells when a person who used the app deleted their account (core-app §4.5)                                                                   |
| `export`         | no       | The address core asks for a person's part of their export (core-app §4.7.2)                                                                                   |
| `keyReturn`      | no       | Where core's key release returns a person with the app's key. Set, the app may use encryption and holds `keys` (core-app §5.6)                                |
| `scopes`         | no       | What it may ask for. Default `openid`, `profile`, `email`                                                                                                     |
| `type`           | no       | `confidential` (the default) or `public`. It cannot change afterwards                                                                                         |
| `trusted`        | no       | Default `false`. `roles` needs `true`                                                                                                                         |
| `directSignIn`   | no       | `true` lets it show its own sign-in page for core's accounts (core-app §3.6.7). Default `false`. Needs `trusted`, and never a `public` app                    |
| `directReturn`   | no       | An `https` address: the app's page that the links core emails for it lead to (core-app §3.6.7). Needs `directSignIn: true`. A hosted app's is in its manifest |
| `launcher`       | no       | Its launcher entry (below)                                                                                                                                    |

A `launcher`: `description`, `icon` and `launchUrl` are text, and `show` is true or false. An address follows
[core-app §3.7.3](../docs/specs/core-app.md).

A **container app** is images run on the server as they are, with no manifest and no sign-in
([operator-cli §6.4.7](../docs/specs/operator-cli.md)):

| Field         | Required | Meaning                                                                                                        |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| `container`   | yes      | `true`                                                                                                         |
| `services`    | yes      | One to ten containers, each by a name of lower-case letters, digits and hyphens that does not begin with `sv-` |
| `host`        | no       | The public name it answers at, a lower-case host name with no wildcard. Default `<name>.<domain>`              |
| `routes`      | no       | Which requests for the host go to which service. Without it there is exactly one service, with a `port`        |
| `connections` | no       | The pool, 2 to 100, its database role is limited by (§1.3). Used only when a service asks for a database       |

A service:

| Field      | Required | Meaning                                                                                                                                     |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `image`    | yes      | The image, as a hosted app's: a tag or digest, never `latest`                                                                               |
| `port`     | no       | The HTTP port the whole host goes to. Only, and required, in an app with no `routes`                                                        |
| `env`      | no       | Variables, by any name of letters, digits and underscores that does not begin with a digit. Values are literal strings                      |
| `secrets`  | no       | Names of variables whose values are in `secrets.age.yml` under the app (§3)                                                                 |
| `database` | no       | The variables that receive the database's `url`, `host`, `port`, `name`, `user` and `password`; at least one                                |
| `files`    | no       | A map from an absolute path in the container to a file under `files/<app>/` (§6), mounted read only                                         |
| `volumes`  | no       | Absolute paths in the container kept between deployments                                                                                    |
| `publish`  | no       | Ports of the server sent to the service: `7400/udp` (the same port in the container) or `8443:443/tcp` (the server's, then the container's) |
| `health`   | no       | `port` and `path`: a request to the service that answers 2xx when it works. Without it, running and not restarting is enough                |

A route has `to`, a `service:port`; and MAY have `path`, a list of patterns beginning with `/` where `*` stands for any text;
`header`, a map from a header's name to the value it must have (`*` at either end); and `protocol`, `http` (the default) or `h2c`.
Routes are tried in order, and a route with both `path` and `header` needs both. One with neither takes every request left, so it
MUST be last. A path or a header's value holds no whitespace, double quote, backtick, brace, backslash or `#`.

The rules a schema cannot express, which the toolkit MUST check:

- an app with no `routes` has exactly one service, which has a `port`, and in an app with `routes` no service has one;
- a route with neither `path` nor `header` is the last;
- a `to` names a service of the app, and every port a route or `publish` gives is from 1 to 65535;
- no two apps' hosts, and no app's host and core's, are the same;
- no two containers of the instance have the same name (`sv-app-<name>` for a hosted app, `sv-app-<name>-<service>` for a service),
  and a service's is at most 63 characters, so that it can be looked up by it;
- a published server port is not 80 or 443, nor `server.port` (default 22) or, on an instance that runs Mailpit, 8025, over `tcp`,
  and no two services publish the same port over the same protocol;
- within one service, a name is in only one of `env`, `secrets` and `database`, and `database` names no variable twice; a secret
  that several services list has one value, which each is given;
- a name that ends as a secret does (§1.2's rule) is in `env` only with an empty value, and no `env` value looks like a secret.

A container app is no client at core and has no launcher entry. An external app beside it, with its addresses, gives it either.

### 1.8 `backup`

Not built yet ([operator-cli §10.2.2](../docs/specs/operator-cli.md)). Without it, backups go to the operator's machine and are kept on the
server, as before.

| Field         | Required | Meaning                                                                                              |
| ------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `destination` | yes      | Where a backup is sent: one of the three below                                                       |
| `schedule`    | no       | `daily` or `weekly`. Without it, only deployments and `sv backup` take one                           |
| `at`          | no       | With `schedule`, the server's local time to start, `HH:MM`. Default `03:00`                          |
| `keep`        | no       | How many backups are kept at the destination; older ones are deleted. `0` deletes none. Default `14` |

A `destination` has a `type` and what that type needs:

| `type` | Fields                                                                   | Its credential (§3, under `backup`)                               |
| ------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `s3`   | `endpoint` (`https`), `bucket`, `prefix` (optional), `region` (optional) | `SV_BACKUP_S3_ACCESS_KEY_ID` and `SV_BACKUP_S3_SECRET_ACCESS_KEY` |
| `git`  | `repository` (an SSH address), which is not the instance's own           | `SV_BACKUP_GIT_KEY`, a deploy key for that repository alone       |
| `sftp` | `host`, `port` (default `22`), `user`, `path`, `hostKey`                 | `SV_BACKUP_SFTP_KEY`                                              |

---

## 2. `suite.lock`

Generated by `sv`, and committed. It MUST NOT be edited by hand.

```yaml
schema: 1
images:
  cli:
    ref: ghcr.io/sovereignfs/cli:1.4.0
    digest: sha256:1111111111111111111111111111111111111111111111111111111111111111
  core:
    ref: ghcr.io/sovereignfs/sovereign:0.49.0
    digest: sha256:2222222222222222222222222222222222222222222222222222222222222222
  database:
    ref: postgres:18
    digest: sha256:3333333333333333333333333333333333333333333333333333333333333333
  proxy:
    ref: caddy:2.10
    digest: sha256:4444444444444444444444444444444444444444444444444444444444444444
  mail: # only when the instance runs Mailpit (§1.1.1)
    ref: axllent/mailpit:v1.33.0
    digest: sha256:6666666666666666666666666666666666666666666666666666666666666666
  pooler: # only when the instance runs the pooler (§1.3)
    ref: ghcr.io/sovereignfs/pgbouncer:1.4.0
    digest: sha256:7777777777777777777777777777777777777777777777777777777777777777
apps:
  notes:
    ref: ghcr.io/example/notes:1.2.0
    digest: sha256:5555555555555555555555555555555555555555555555555555555555555555
containers:
  board:
    api:
      ref: ghcr.io/example/board-api:2.4.1
      digest: sha256:8888888888888888888888888888888888888888888888888888888888888888
    web:
      ref: ghcr.io/example/board-web:2.4.1
      digest: sha256:9999999999999999999999999999999999999999999999999999999999999999
```

A digest is the image's multi-architecture one, so a lockfile written on one machine runs on another. `images.mail` MUST be here when the instance runs Mailpit, and MUST NOT be otherwise; the same holds for `images.pooler` and `database.pooler`. Every hosted app in
`suite.yml` MUST be under `apps`, every service of every container app under `containers`, and nothing else may be. An external
app runs nothing, and is in neither.

---

## 3. `secrets.age.yml`

Secrets the operator entered. It is YAML, a map from `core`, a hosted or container app's name or `backup` (§1.8) to a map of
variable names to values:

```yaml
core:
  SV_SMTP_PASSWORD: |
    -----BEGIN AGE ENCRYPTED FILE-----
    YWdlLWVuY3J5cHRpb24ub3JnL3YxCg==
    -----END AGE ENCRYPTED FILE-----
```

- A value MUST be armored age ciphertext, encrypted to every recipient in `suite.yml`.
- A name MUST carry the prefix of what it belongs to (`SV_BACKUP_` under `backup`). It reaches the container through the `_FILE` form.
  A container app has no prefix: its names are those its services list in `secrets`, each MUST have a value here and no other may,
  and each is given to the container as the variable itself.
- It MUST NOT set what the deployment generates.
- The names are in the open, so a name MUST NOT itself be secret.

---

## 4. Changing the format

- `schema` is a whole number, and the same number versions `suite.yml`, `suite.lock` and `secrets.age.yml` together.
- A change that a current toolkit could misread MUST raise it. Adding an optional field with a default that changes nothing
  does not.
- Each version keeps its JSON Schema under `schemas/`, forever, and each number has a migration to the next in the toolkit.
- Only `sv upgrade` migrates a file. Every other command refuses a `schema` it does not read, and names the command to run.

## 5. `overrides/`

Optional, and applied last, for what `suite.yml` does not cover:

- `overrides/compose/<core|proxy|database|name>.yml` is a Compose override for that project (a container app's services have the
  names `suite.yml` gives them);
- `overrides/caddy/*.caddy` are extra proxy sites, for hosts that are not part of the instance.

An override MUST NOT publish a port, change a network, or set anything `sv apply` refuses. Whatever else it does is the operator's
to answer for, and an upgrade does not check that it still applies.

## 6. `files/`

Optional: the configuration files container apps mount (§1.7), under `files/<app>/`, committed with the rest. A name below
`files/<app>/` is made of letters, digits, `.`, `_` and `-`, in folders of the same. They are in git in the clear, so a file MUST NOT
hold a secret. A file named in `suite.yml` MUST be there; one that no service names is sent and not used.
