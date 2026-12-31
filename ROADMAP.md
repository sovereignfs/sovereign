# Sovereign — Roadmap

**Version:** 0.152.0 · **Last updated:** 2026-12-23

_(This header tracks the root `package.json` version as of the date above.
`/sv-update-task-docs` syncs it whenever a branch bumps the root version, and
`/sv-verify` fails when it disagrees with `package.json`.)_

Chronological build index: one row per task, one task per PR, in the order
the tasks are built. Full task detail lives in [`docs/epics/`](docs/epics/);
what the core app must do is in [`docs/specs/core-app.md`](docs/specs/core-app.md);
how a task is run is in [`docs/development-workflow.md`](docs/development-workflow.md).

The Version column holds the root version a task shipped in; it reads `—`
until the task is merged.

_Status key: ✅ Complete · ⏳ In Progress · 📋 Planned · 🚧 Parked · ❌ Rejected_

---

## MVP — Phase 1: identity and app registration

### M0 — Foundation

| Version | Task                                             | Status | Epic task                               |
| ------- | ------------------------------------------------ | ------ | --------------------------------------- |
| 0.1.0   | Workspace skeleton                               | ✅     | [0.1](docs/epics/infrastructure.md)     |
| 0.2.0   | Repository documents `[parallel]`                | ✅     | [0.4](docs/epics/infrastructure.md)     |
| 0.3.0   | Continuous integration                           | ✅     | [0.3](docs/epics/infrastructure.md)     |
| 0.4.0   | Environment convention and `packages/config`     | ✅     | [1.1](docs/epics/configuration-data.md) |
| 0.5.0   | ui, bridge and mailer build in the new workspace | ✅     | [2.1](docs/epics/design-system.md)      |
| 0.6.0   | `apps/core` skeleton                             | ✅     | [0.2](docs/epics/infrastructure.md)     |
| 0.7.0   | `packages/database`                              | ✅     | [1.2](docs/epics/configuration-data.md) |
| 0.8.0   | Encryption of stored secrets `[parallel]`        | ✅     | [1.3](docs/epics/configuration-data.md) |
| 0.9.0   | Core's base schema and settings                  | ✅     | [1.4](docs/epics/configuration-data.md) |
| 0.10.0  | Publishing and licence                           | ✅     | [2.2](docs/epics/design-system.md)      |

### M1 — People can sign in to core

| Version | Task                                      | Status | Epic task                               |
| ------- | ----------------------------------------- | ------ | --------------------------------------- |
| 0.11.0  | Mail delivery and SMTP configuration      | ✅     | [3.1](docs/epics/mail.md)               |
| 0.12.0  | Templates                                 | ✅     | [3.2](docs/epics/mail.md)               |
| 0.13.0  | better-auth and email/password            | ✅     | [4.1](docs/epics/identity-auth.md)      |
| 0.14.0  | Registration policy and the first account | ✅     | [4.2](docs/epics/identity-auth.md)      |
| 0.15.0  | Email verification and password reset     | ✅     | [4.3](docs/epics/identity-auth.md)      |
| 0.16.0  | Terms, privacy and timezone `[parallel]`  | ✅     | [4.4](docs/epics/identity-auth.md)      |
| 0.17.0  | TOTP and backup codes `[parallel]`        | ✅     | [4.5](docs/epics/identity-auth.md)      |
| 0.18.0  | Passkeys `[parallel]`                     | ✅     | [4.6](docs/epics/identity-auth.md)      |
| 0.19.0  | Sessions and account states               | ✅     | [4.7](docs/epics/identity-auth.md)      |
| 0.20.0  | Roles, capabilities and checks            | ✅     | [5.1](docs/epics/roles-capabilities.md) |
| 0.21.0  | Profile                                   | ✅     | [9.1](docs/epics/identity-pages.md)     |
| 0.22.0  | Security                                  | ✅     | [9.2](docs/epics/identity-pages.md)     |
| 0.23.0  | Preferences `[parallel]`                  | ✅     | [9.3](docs/epics/identity-pages.md)     |

### M2 — Core is a sign-in server for apps

| Version | Task                               | Status | Epic task                               |
| ------- | ---------------------------------- | ------ | --------------------------------------- |
| 0.24.0  | Editable capability matrix         | ✅     | [5.2](docs/epics/roles-capabilities.md) |
| 0.25.0  | Ownership transfer                 | ✅     | [5.3](docs/epics/roles-capabilities.md) |
| 0.26.0  | Provider, flows, scopes and claims | ✅     | [6.1](docs/epics/oidc-provider.md)      |
| 0.27.0  | Consent                            | ✅     | [6.2](docs/epics/oidc-provider.md)      |
| 0.28.0  | Logout and revocation              | ✅     | [6.3](docs/epics/oidc-provider.md)      |
| 0.29.0  | Client registry                    | ✅     | [7.1](docs/epics/apps-launcher.md)      |
| 0.30.0  | Console shell                      | ✅     | [8.1](docs/epics/console.md)            |
| 0.31.0  | Accounts                           | ✅     | [8.2](docs/epics/console.md)            |
| 0.32.0  | Invites `[parallel]`               | ✅     | [8.3](docs/epics/console.md)            |
| 0.33.0  | Instance settings `[parallel]`     | ✅     | [8.4](docs/epics/console.md)            |
| 0.34.0  | Capability matrix and ownership    | ✅     | [8.5](docs/epics/console.md)            |
| 0.35.0  | Apps                               | ✅     | [8.6](docs/epics/console.md)            |
| 0.36.0  | Launcher                           | ✅     | [7.2](docs/epics/apps-launcher.md)      |
| 0.37.0  | Connected apps                     | ✅     | [9.4](docs/epics/identity-pages.md)     |
| 0.38.0  | Delete account                     | ✅     | [9.5](docs/epics/identity-pages.md)     |

### M3 — Phase 1 complete

| Version | Task                          | Status | Epic task                           |
| ------- | ----------------------------- | ------ | ----------------------------------- |
| 0.39.0  | Contract and generated client | ✅     | [10.1](docs/epics/core-api.md)      |
| 0.41.0  | Directory API                 | ✅     | [10.2](docs/epics/core-api.md)      |
| 0.40.0  | Instance branding endpoint    | ✅     | [10.3](docs/epics/core-api.md)      |
| 0.42.0  | Docker image and compose      | ✅     | [0.5](docs/epics/infrastructure.md) |
| 0.44.0  | Phase 1 acceptance            | ✅     | [0.6](docs/epics/infrastructure.md) |

### Throughout M1 and M2

| Version | Task                               | Status | Epic task                          |
| ------- | ---------------------------------- | ------ | ---------------------------------- |
| 0.43.0  | Components core needs `[parallel]` | ✅     | [2.3](docs/epics/design-system.md) |

---

## After Phase 1

Work that follows the acceptance suite, in priority order: a task is picked up only when the ones above it are
merged, and the human assigns it (`docs/multi-agent.md`). An unaccepted RFC is listed with its tasks so the order can
be argued before anything is built.

### M4 — Core installs as an app (PWA)

[RFC 0001](docs/rfcs/0001-installable-core.md) (Accepted, with amendment 1) · [research 0010](docs/research/0010-opening-installed-apps.md) ·
epic [11](docs/epics/pwa.md) · workstream [0006](docs/workstreams/0006-pwa.md)

| Version | Priority | Task                                                       | Status | Epic task                  |
| ------- | -------- | ---------------------------------------------------------- | ------ | -------------------------- |
| 0.45.0  | 1        | Manifest, icons and mobile metadata                        | ✅     | [11.1](docs/epics/pwa.md)  |
| 0.46.0  | 2        | Service worker and offline page                            | ✅     | [11.2](docs/epics/pwa.md)  |
| —       | 3        | Standalone polish, guide and checks                        | 🚧     | [11.3](docs/epics/pwa.md)  |
| 0.47.0  | 4        | Icons from the instance's own logo `[parallel]`            | ✅     | [11.4](docs/epics/pwa.md)  |
| 0.110.0 | 5        | Manifest members that do not vary by person                | ✅     | [11.5](docs/epics/pwa.md)  |
| 0.110.0 | 6        | Install this app `[parallel]`                              | ✅     | [11.6](docs/epics/pwa.md)  |
| 0.110.0 | 7        | A new version, announced `[parallel]`                      | ✅     | [11.7](docs/epics/pwa.md)  |
| —       | 8        | Opening installed apps, seen on devices                    | 🚧     | [11.8](docs/epics/pwa.md)  |
| 0.111.0 | 9        | `@sovereignfs/pwa`                                         | ✅     | [11.11](docs/epics/pwa.md) |
| 0.111.0 | 10       | The app template installs                                  | ✅     | [11.12](docs/epics/pwa.md) |
| —       | 11       | The deployed apps, audited and fixed                       | ✅     | [11.13](docs/epics/pwa.md) |
| 0.112.0 | 12       | Tiles open installed apps                                  | ✅     | [11.9](docs/epics/pwa.md)  |
| 0.112.0 | 13       | Shortcuts that open a native app                           | ✅     | [11.10](docs/epics/pwa.md) |
| 0.111.0 | 14       | A content security policy in the app template `[parallel]` | ✅     | [11.14](docs/epics/pwa.md) |
| —       | 15       | The deployed apps on `@sovereignfs/pwa`                    | ✅     | [11.15](docs/epics/pwa.md) |

### M5 — Core can be deployed

[RFC 0002](docs/rfcs/0002-deployment-strategies.md) (Accepted) · epic [12](docs/epics/release.md)

| Version | Priority | Task                               | Status | Epic task                     |
| ------- | -------- | ---------------------------------- | ------ | ----------------------------- |
| 0.59.0  | 1        | Publish the image                  | ✅     | [12.1](docs/epics/release.md) |
| 0.59.0  | 2        | Guides for operators `[parallel]`  | ✅     | [12.2](docs/epics/release.md) |
| 0.81.0  | 3        | First release                      | ✅     | [12.3](docs/epics/release.md) |
| 0.67.0  | 4        | The deployment design `[parallel]` | ✅     | [12.4](docs/epics/release.md) |
| 0.48.0  | 5        | Host-only cookies                  | ✅     | [12.5](docs/epics/release.md) |
| 0.52.0  | 6        | Try real third-party apps          | ✅     | [12.6](docs/epics/release.md) |
| 0.53.0  | 7        | Compatibility settings             | ✅     | [12.7](docs/epics/release.md) |
| 0.52.0  | 8        | Try two more app families          | ✅     | [12.8](docs/epics/release.md) |

### M6 — Operators run core with one tool

[RFC 0002](docs/rfcs/0002-deployment-strategies.md) (Accepted) · epic [13](docs/epics/operator-cli.md)

| Version | Priority | Task                               | Status | Epic task                           |
| ------- | -------- | ---------------------------------- | ------ | ----------------------------------- |
| 0.49.0  | 1        | The specifications                 | ✅     | [13.1](docs/epics/operator-cli.md)  |
| 0.54.0  | 2        | `sovereign-admin` in the image     | ✅     | [13.2](docs/epics/operator-cli.md)  |
| 0.73.0  | 3        | `sv apply`: the base               | ✅     | [13.3](docs/epics/operator-cli.md)  |
| 0.74.0  | 4        | `sv apply`: apps                   | ✅     | [13.4](docs/epics/operator-cli.md)  |
| 0.72.0  | 5        | Commands on the operator's machine | ✅     | [13.5](docs/epics/operator-cli.md)  |
| 0.75.0  | 6        | Deploying over SSH `[parallel]`    | ✅     | [13.6](docs/epics/operator-cli.md)  |
| 0.77.0  | 7        | Publishing and upgrading           | ✅     | [13.7](docs/epics/operator-cli.md)  |
| 0.76.0  | 8        | Backup, restore and rollback       | ✅     | [13.8](docs/epics/operator-cli.md)  |
| 0.78.0  | 9        | Deploying from GitHub `[parallel]` | ✅     | [13.9](docs/epics/operator-cli.md)  |
| 0.79.0  | 10       | The operator's guide               | ✅     | [13.10](docs/epics/operator-cli.md) |
| 0.80.0  | 11       | The app template                   | ✅     | [13.11](docs/epics/operator-cli.md) |

### M7 — The design system has a contract

[Specification](docs/specs/design-system.md) · epic [2](docs/epics/design-system.md)

| Version | Priority | Task                                  | Status | Epic task                          |
| ------- | -------- | ------------------------------------- | ------ | ---------------------------------- |
| 0.50.0  | 1        | The specification                     | ✅     | [2.4](docs/epics/design-system.md) |
| 0.58.0  | 2        | Audit the public surface `[parallel]` | ✅     | [2.5](docs/epics/design-system.md) |

### M8 — Apps have an SDK

[Specification](docs/specs/sdk.md) · epic [14](docs/epics/sdk.md)

| Version | Priority | Task                                     | Status | Epic task                  |
| ------- | -------- | ---------------------------------------- | ------ | -------------------------- |
| 0.51.0  | 1        | The specification                        | ✅     | [14.1](docs/epics/sdk.md)  |
| 0.55.0  | 2        | Tokens, failure and today's capabilities | ✅     | [14.2](docs/epics/sdk.md)  |
| 0.56.0  | 3        | Signing in, and the Next.js adapter      | ✅     | [14.3](docs/epics/sdk.md)  |
| 0.57.0  | 4        | Publishing                               | ✅     | [14.4](docs/epics/sdk.md)  |
| 0.61.0  | 5        | App tokens in core                       | ✅     | [14.5](docs/epics/sdk.md)  |
| —       | 6        | Account-deletion fan-out                 | ✅     | [14.6](docs/epics/sdk.md)  |
| 0.68.0  | 7        | Deletion notices: keep them              | ✅     | [14.7](docs/epics/sdk.md)  |
| 0.69.0  | 8        | Deletion notices: send them              | ✅     | [14.8](docs/epics/sdk.md)  |
| 0.70.0  | 9        | The SDK's part of the deletion           | ✅     | [14.9](docs/epics/sdk.md)  |
| 0.71.0  | 10       | Deletions across a restore               | ✅     | [14.10](docs/epics/sdk.md) |

### M9 — Core's Phase 2 is specified

Epic [15](docs/epics/core-services.md)

| Version | Priority | Task                  | Status | Epic task                           |
| ------- | -------- | --------------------- | ------ | ----------------------------------- |
| 0.60.0  | 1        | Notifications         | ✅     | [15.1](docs/epics/core-services.md) |
| 0.63.0  | 2        | Mail for apps         | ✅     | [15.2](docs/epics/core-services.md) |
| 0.64.0  | 3        | Activity `[parallel]` | ✅     | [15.3](docs/epics/core-services.md) |
| 0.64.0  | 4        | Backups `[parallel]`  | ✅     | [15.4](docs/epics/core-services.md) |
| 0.62.0  | 5        | Notifications: build  | ✅     | [15.5](docs/epics/core-services.md) |
| 0.65.0  | 6        | Mail for apps: build  | ✅     | [15.6](docs/epics/core-services.md) |
| 0.66.0  | 7        | Activity: build       | ✅     | [15.7](docs/epics/core-services.md) |
| 0.67.0  | 8        | The restore marker    | ✅     | [15.8](docs/epics/core-services.md) |

### M10 — Operators run apps and recover with one tool

[RFC 0002](docs/rfcs/0002-deployment-strategies.md) (Accepted) · epic [13](docs/epics/operator-cli.md) · workstream
[0001](docs/workstreams/0001-operator-workflow.md)

| Version | Priority | Task                                                   | Status | Epic task                           |
| ------- | -------- | ------------------------------------------------------ | ------ | ----------------------------------- |
| —       | 1        | The specification for the operator workflow            | ✅     | [13.12](docs/epics/operator-cli.md) |
| —       | 2        | The SSH path, walked on a server                       | 📋     | [13.13](docs/epics/operator-cli.md) |
| —       | 3        | Upgrades for core and apps                             | 📋     | [13.14](docs/epics/operator-cli.md) |
| —       | 4        | Apps from git                                          | 📋     | [13.15](docs/epics/operator-cli.md) |
| —       | 5        | Rollback to a chosen release `[parallel]`              | 📋     | [13.16](docs/epics/operator-cli.md) |
| —       | 6        | Scheduled backups to S3, and one app's backup          | 📋     | [13.17](docs/epics/operator-cli.md) |
| —       | 7        | Backups to git and SFTP `[parallel]`                   | 📋     | [13.18](docs/epics/operator-cli.md) |
| —       | 8        | More from GitHub, and servers its runners cannot reach | 📋     | [13.19](docs/epics/operator-cli.md) |
| 0.92.0  | 9        | Backups kept in the instance, by scope `[parallel]`    | ✅     | [13.31](docs/epics/operator-cli.md) |

### M11 — Development and staging instances can be tried

[RFC 0002](docs/rfcs/0002-deployment-strategies.md) (Accepted) · epic [13](docs/epics/operator-cli.md) · workstream
[0002](docs/workstreams/0002-test-instances.md)

| Version | Priority | Task                                      | Status | Epic task                           |
| ------- | -------- | ----------------------------------------- | ------ | ----------------------------------- |
| 0.82.0  | 1        | Core knows what the instance is for       | ✅     | [13.20](docs/epics/operator-cli.md) |
| 0.83.0  | 2        | Seeding development and staging instances | ✅     | [13.21](docs/epics/operator-cli.md) |

### M12 — Many apps share one database safely

[Research 0003](docs/research/0003-database-connections.md) · epic [13](docs/epics/operator-cli.md)

| Version | Priority | Task                                        | Status | Epic task                           |
| ------- | -------- | ------------------------------------------- | ------ | ----------------------------------- |
| 0.84.0  | 1        | Connection guardrails                       | ✅     | [13.22](docs/epics/operator-cli.md) |
| 0.85.0  | 2        | Configuring and seeing the database from sv | ✅     | [13.23](docs/epics/operator-cli.md) |
| 0.86.0  | 3        | A new lock on an older server `[parallel]`  | ✅     | [13.24](docs/epics/operator-cli.md) |
| 0.87.0  | 4        | Apps that can be pooled `[parallel]`        | ✅     | [13.25](docs/epics/operator-cli.md) |
| 0.88.0  | 5        | An optional PgBouncer                       | ✅     | [13.26](docs/epics/operator-cli.md) |

### M13 — Apps are programs of their own

[RFC 0003](docs/rfcs/0003-apps-of-their-own.md) (Implemented) · epics [13](docs/epics/operator-cli.md) and [14](docs/epics/sdk.md)

| Version | Priority | Task                                       | Status | Epic task                           |
| ------- | -------- | ------------------------------------------ | ------ | ----------------------------------- |
| —       | 1        | The specifications                         | ✅     | [13.27](docs/epics/operator-cli.md) |
| 0.89.0  | 2        | `@sovereignfs/manifest`, and `PORT`        | ✅     | [13.28](docs/epics/operator-cli.md) |
| 0.90.0  | 3        | Manifest 2                                 | ✅     | [13.29](docs/epics/operator-cli.md) |
| 0.91.0  | 4        | Verifying a notice on its own `[parallel]` | ✅     | [14.11](docs/epics/sdk.md)          |
| —       | 5        | Retire the plugin template `[parallel]`    | ✅     | [13.30](docs/epics/operator-cli.md) |

### M14 — People's files are kept the same way everywhere

[RFC 0004](docs/rfcs/0004-file-storage.md) (Accepted) · [research 0005](docs/research/0005-file-storage.md) · epics
[13](docs/epics/operator-cli.md) and [15](docs/epics/core-services.md)

| Version | Priority | Task                                                          | Status | Epic task                            |
| ------- | -------- | ------------------------------------------------------------- | ------ | ------------------------------------ |
| 0.93.0  | 1        | Files: `@sovereignfs/storage` with `fs`, and core's own       | ✅     | [15.9](docs/epics/core-services.md)  |
| 0.94.0  | 2        | Manifest 3, and each app's folder of files                    | ✅     | [13.32](docs/epics/operator-cli.md)  |
| 0.95.0  | 3        | Files in backups and restores                                 | ✅     | [13.33](docs/epics/operator-cli.md)  |
| 0.96.0  | 4        | The template keeps files, and has a Docker setup `[parallel]` | ✅     | [13.34](docs/epics/operator-cli.md)  |
| —       | 5        | Files in any S3-compatible store `[parallel]`                 | 📋     | [15.10](docs/epics/core-services.md) |
| —       | 6        | Files in a repository the person connects                     | 🚧     | [15.11](docs/epics/core-services.md) |
| 0.97.0  | 7        | Files on disk, end to end                                     | ✅     | [15.12](docs/epics/core-services.md) |

### M15 — Apps keep what the server cannot read

[RFC 0005](docs/rfcs/0005-end-to-end-encryption.md) (Accepted) · [research 0008](docs/research/0008-end-to-end-encryption.md) · epic
[16](docs/epics/encryption.md) · workstream [0003](docs/workstreams/0003-encryption.md)

The cost of the password derivation is measured. The goal owner had the work from 16.6 on built before a cryptographer's review of
the RFC, which is still to come. Every task is built; the review and a code audit are still to come, and until then every guide says
the feature is not yet audited.

| Version | Priority | Task                                                                   | Status | Epic task                         |
| ------- | -------- | ---------------------------------------------------------------------- | ------ | --------------------------------- |
| —       | 1        | The specifications                                                     | ✅     | [16.1](docs/epics/encryption.md)  |
| 0.99.0  | 2        | The password derivation                                                | ✅     | [16.2](docs/epics/encryption.md)  |
| 0.100.0 | 3        | Signing in with a derived value                                        | ✅     | [16.3](docs/epics/encryption.md)  |
| 0.98.0  | 4        | Keys and formats `[parallel]`                                          | ✅     | [16.4](docs/epics/encryption.md)  |
| 0.98.0  | 5        | A locked state and the recovery kit, in the design system `[parallel]` | ✅     | [16.5](docs/epics/encryption.md)  |
| 0.101.0 | 6        | Core's vault and the recovery kit                                      | ✅     | [16.6](docs/epics/encryption.md)  |
| 0.101.0 | 7        | Staying unlocked until the session ends                                | ✅     | [16.7](docs/epics/encryption.md)  |
| 0.102.0 | 8        | Passkeys that unlock `[parallel]`                                      | ✅     | [16.8](docs/epics/encryption.md)  |
| 0.103.0 | 9        | Manifest 4, and allowing an app to use encryption `[parallel]`         | ✅     | [16.9](docs/epics/encryption.md)  |
| 0.103.0 | 10       | Key release                                                            | ✅     | [16.10](docs/epics/encryption.md) |
| 0.104.0 | 11       | Sharing between people                                                 | ✅     | [16.11](docs/epics/encryption.md) |
| 0.105.0 | 12       | Escrow `[parallel]`                                                    | ✅     | [16.12](docs/epics/encryption.md) |
| 0.106.0 | 13       | A vault for an app with no core `[parallel]`                           | ✅     | [16.13](docs/epics/encryption.md) |
| 0.107.0 | 14       | An encrypted app, end to end                                           | ✅     | [16.14](docs/epics/encryption.md) |
| 0.108.0 | 15       | The recovery kit says what escrow changes                              | ✅     | [16.15](docs/epics/encryption.md) |
| 0.108.0 | 16       | The vault of an app with no core, in an entry of its own               | ✅     | [16.16](docs/epics/encryption.md) |
| —       | 17       | Encrypted files in the template                                        | 📋     | [16.17](docs/epics/encryption.md) |
| —       | 18       | An app with no core, in a browser                                      | 📋     | [16.18](docs/epics/encryption.md) |
| —       | 19       | The Files page says what it protects `[parallel]`                      | 📋     | [16.19](docs/epics/encryption.md) |
| 0.143.0 | 20       | The recovery kit at sign-up and sign-in, and from the Security page    | ✅     | [16.20](docs/epics/encryption.md) |
| —       | 21       | Core's own files, designed                                             | 📋     | [16.21](docs/epics/encryption.md) |
| —       | 22       | Core's files encrypted in the browser                                  | 📋     | [16.22](docs/epics/encryption.md) |
| —       | 23       | Existing files moved, and the acceptance items                         | 📋     | [16.23](docs/epics/encryption.md) |

### M16 — Signing in keeps its place, and installed apps can lock

[Research 0011](docs/research/0011-streamlining-sign-in.md) · [research 0012](docs/research/0012-biometric-lock.md) · epics
[4](docs/epics/identity-auth.md), [6](docs/epics/oidc-provider.md), [14](docs/epics/sdk.md) and [16](docs/epics/encryption.md) ·
workstream [0007](docs/workstreams/0007-sign-in.md)

| Version | Priority | Task                                                            | Status | Epic task                           |
| ------- | -------- | --------------------------------------------------------------- | ------ | ----------------------------------- |
| 0.113.0 | 1        | An invited sign-up verified by its emailed link                 | ✅     | [4.8](docs/epics/identity-auth.md)  |
| 0.113.0 | 2        | An app's sign-in kept through sign-up, verification and a reset | ✅     | [4.9](docs/epics/identity-auth.md)  |
| 0.113.0 | 3        | A passkey on the second step unlocks                            | ✅     | [4.10](docs/epics/identity-auth.md) |
| 0.113.0 | 4        | Signing out says when it did not                                | ✅     | [4.11](docs/epics/identity-auth.md) |
| 0.113.0 | 5        | One guard for signed-in pages, and the cookie cache's leftovers | ✅     | [4.12](docs/epics/identity-auth.md) |
| 0.113.0 | 6        | An emailed link that did not work is always said                | ✅     | [4.13](docs/epics/identity-auth.md) |
| 0.114.0 | 7        | Asking for the password again, one way                          | ✅     | [4.14](docs/epics/identity-auth.md) |
| 0.114.0 | 8        | Asking core for a fresh sign-in                                 | ✅     | [14.12](docs/epics/sdk.md)          |
| 0.114.0 | 9        | An ended session ends in the app                                | ✅     | [14.13](docs/epics/sdk.md)          |
| 0.114.0 | 10       | Logout notices that arrive                                      | ✅     | [6.4](docs/epics/oidc-provider.md)  |
| —       | 11       | A lock on the devices `[parallel]`                              | ✅     | [4.15](docs/epics/identity-auth.md) |
| —       | 12       | The specification: sessions across apps, and a lock             | ✅     | [4.16](docs/epics/identity-auth.md) |
| —       | 13       | Core's lock                                                     | ⏳     | [4.17](docs/epics/identity-auth.md) |
| 0.116.0 | 14       | Keys closed while core is locked                                | ✅     | [16.24](docs/epics/encryption.md)   |
| —       | 15       | App sessions that follow core's, and an app's lock              | ⏳     | [14.14](docs/epics/sdk.md)          |

### M17 — One sign-in for core and every app

[RFC 0007](docs/rfcs/0007-one-sign-in.md) (Accepted) · [research 0004](docs/research/0004-a-kit-for-apps-of-their-own.md) · epics
[17](docs/epics/one-sign-in.md), [2](docs/epics/design-system.md), [6](docs/epics/oidc-provider.md), [13](docs/epics/operator-cli.md) and
[14](docs/epics/sdk.md) · workstream [0008](docs/workstreams/0008-one-sign-in.md)

Built on core's lock (4.17's code), one of core's additions on top of the package: on one branch stacked on the lock's, at the goal
owner's request (workstream 0008, 0.2). Tusk and Fjord move onto
the package in their own repositories, after 13.35.

| Version | Priority | Task                                                       | Status | Epic task                           |
| ------- | -------- | ---------------------------------------------------------- | ------ | ----------------------------------- |
| —       | 1        | The specification                                          | ✅     | [17.1](docs/epics/one-sign-in.md)   |
| 0.117.0 | 2        | The package, and core's sign-in made from it               | ✅     | [17.2](docs/epics/one-sign-in.md)   |
| 0.117.0 | 3        | Session helpers with a check of their own                  | ✅     | [17.3](docs/epics/one-sign-in.md)   |
| 0.118.0 | 4        | Sign-in forms and account panels `[parallel]`              | ✅     | [2.6](docs/epics/design-system.md)  |
| 0.118.0 | 5        | The pages' actions, and core's pages thin                  | ✅     | [17.4](docs/epics/one-sign-in.md)   |
| 0.120.0 | 6        | The account panels that remain `[parallel]`                | ✅     | [2.7](docs/epics/design-system.md)  |
| 0.119.0 | 7        | Signing out of an app follows whose app it is `[parallel]` | ✅     | [6.5](docs/epics/oidc-provider.md)  |
| —       | 8        | How a person signed in, in the token `[parallel]`          | 🚧     | [6.6](docs/epics/oidc-provider.md)  |
| 0.120.0 | 9        | Signing in for a session the app keeps `[parallel]`        | ✅     | [14.16](docs/epics/sdk.md)          |
| 0.120.0 | 10       | Core as a way in, and an app's own accounts                | ✅     | [17.5](docs/epics/one-sign-in.md)   |
| 0.120.0 | 11       | The template makes an app of its own                       | ✅     | [13.35](docs/epics/operator-cli.md) |
| 0.121.0 | 12       | A typed person, and `nextAuth` deprecated                  | ✅     | [14.15](docs/epics/sdk.md)          |
| 0.136.0 | 13       | The template on sqld and a SQLite file                     | ✅     | [13.36](docs/epics/operator-cli.md) |

### M18 — People and operators take their data with them

[RFC 0008](docs/rfcs/0008-exports-and-backups.md) (Accepted) · epic [18](docs/epics/exports.md) · workstream
[0009](docs/workstreams/0009-exports.md)

Exports on demand, as downloads: the owner's of core's data, encrypted to their key, and each person's, from core and every app they use.
Backups sent to a destination on a schedule are milestone 2 of the RFC, tasks 13.17 and 13.18 in M10.

| Version | Priority | Task                                    | Status | Epic task                     |
| ------- | -------- | --------------------------------------- | ------ | ----------------------------- |
| —       | 1        | The specifications                      | ✅     | [18.1](docs/epics/exports.md) |
| 0.122.0 | 2        | The format and the package `[parallel]` | ✅     | [18.2](docs/epics/exports.md) |
| 0.123.0 | 3        | The operator's recipients               | ✅     | [18.3](docs/epics/exports.md) |
| 0.124.0 | 4        | The operator's export in core           | ✅     | [18.4](docs/epics/exports.md) |
| 0.125.0 | 5        | A person's export in core               | ✅     | [18.5](docs/epics/exports.md) |
| 0.126.0 | 6        | Apps' parts                             | ✅     | [18.6](docs/epics/exports.md) |
| 0.127.0 | 7        | The template's exports                  | ✅     | [18.7](docs/epics/exports.md) |
| —       | 8        | An app with no core: its exports        | 📋     | [18.8](docs/epics/exports.md) |

### M19 — Every app sends Web Push the same way

[Research 0013](docs/research/0013-web-push.md) · [RFC 0009](docs/rfcs/0009-web-push.md) (Partially implemented) · epic [19](docs/epics/push.md) ·
workstream [0010](docs/workstreams/0010-web-push.md)

| Version | Priority | Task                                                           | Status | Epic task                  |
| ------- | -------- | -------------------------------------------------------------- | ------ | -------------------------- |
| 0.129.0 | 1        | `@sovereignfs/push`: keys, encryption and sending              | ✅     | [19.1](docs/epics/push.md) |
| 0.129.0 | 2        | `@sovereignfs/push`: the store, the outbox and the route       | ✅     | [19.2](docs/epics/push.md) |
| 0.130.0 | 3        | The worker shows a push, and the page turns it on `[parallel]` | ✅     | [19.3](docs/epics/push.md) |
| 0.130.0 | 4        | `PushControl` `[parallel]`                                     | ✅     | [19.4](docs/epics/push.md) |
| 0.131.0 | 5        | The app template sends notifications                           | ✅     | [19.5](docs/epics/push.md) |
| —       | 6        | Push seen on devices                                           | ⏳     | [19.6](docs/epics/push.md) |
| —       | 7        | Tusk and Waymark on the packages, and the designs that follow  | 📋     | [19.7](docs/epics/push.md) |
| —       | 8        | Push for apps with their own database, worker and look         | ✅     | [19.8](docs/epics/push.md) |

### M20 — Every app in development is on the suite's design

[Research 0014](docs/research/0014-suite-alignment.md) · epic [20](docs/epics/suite-alignment.md) · workstream
[0011](docs/workstreams/0011-suite-alignment.md)

Tasks 20.8 to 20.15 are built in each app's own repository and committed directly on its `develop`; 13.36 (M17) is part of leg 3.

| Version | Priority | Task                                                               | Status | Epic task                              |
| ------- | -------- | ------------------------------------------------------------------ | ------ | -------------------------------------- |
| —       | 1        | The contracts and the guide say what apps use `[parallel]`         | ✅     | [20.1](docs/epics/suite-alignment.md)  |
| 0.133.0 | 2        | The shared worker takes an app's own handlers `[parallel]`         | ✅     | [20.2](docs/epics/suite-alignment.md)  |
| 0.132.0 | 3        | `@sovereignfs/auth` on the newest better-auth `[parallel]`         | ✅     | [20.3](docs/epics/suite-alignment.md)  |
| —       | 4        | Ledger on the current packages                                     | ✅     | [20.8](docs/epics/suite-alignment.md)  |
| —       | 5        | Tally on the current packages                                      | ✅     | [20.9](docs/epics/suite-alignment.md)  |
| —       | 6        | Tusk on the current packages                                       | ✅     | [20.10](docs/epics/suite-alignment.md) |
| —       | 7        | Wallet on the current packages                                     | ✅     | [20.11](docs/epics/suite-alignment.md) |
| —       | 8        | Waymark on the current packages                                    | ✅     | [20.12](docs/epics/suite-alignment.md) |
| —       | 9        | Fjord Web on the current packages                                  | ✅     | [20.13](docs/epics/suite-alignment.md) |
| —       | 10       | The specification: accounts an app already has, and the key secret | ✅     | [20.4](docs/epics/suite-alignment.md)  |
| 0.134.0 | 11       | Accounts an app already has, across to the package                 | ✅     | [20.5](docs/epics/suite-alignment.md)  |
| 0.135.0 | 12       | The key secret over the package's session                          | ✅     | [20.6](docs/epics/suite-alignment.md)  |
| 0.137.0 | 13       | Linking a local account to core `[parallel]`                       | ✅     | [20.7](docs/epics/suite-alignment.md)  |
| —       | 14       | Shopper on `@sovereignfs/auth`                                     | ✅     | [20.14](docs/epics/suite-alignment.md) |
| —       | 15       | The six apps on `@sovereignfs/auth`                                | 📋     | [20.15](docs/epics/suite-alignment.md) |
| —       | 16       | The planned apps' designs name the packages `[parallel]`           | 📋     | [20.16](docs/epics/suite-alignment.md) |

### M21 — Every app's frame is the design system's

Epic [21](docs/epics/app-frame.md) · workstream [0012](docs/workstreams/0012-app-frame.md)

Asked for by Shopper (its epic 16, 16.17 to 16.26), its first consumer.

| Version | Priority | Task                                                 | Status | Epic task                        |
| ------- | -------- | ---------------------------------------------------- | ------ | -------------------------------- |
| 0.138.0 | 1        | `SettingsDialog`                                     | ✅     | [21.1](docs/epics/app-frame.md)  |
| 0.138.0 | 2        | More icons, and `square-pen` `[parallel]`            | ✅     | [21.2](docs/epics/app-frame.md)  |
| 0.138.0 | 3        | `MobileFooter`'s middle button, named by the app     | ✅     | [21.3](docs/epics/app-frame.md)  |
| 0.138.0 | 4        | `Header` with the app's own brand                    | ✅     | [21.4](docs/epics/app-frame.md)  |
| 0.138.0 | 5        | `AppSidebar`                                         | ✅     | [21.5](docs/epics/app-frame.md)  |
| 0.138.0 | 6        | `AppFrame`                                           | ✅     | [21.6](docs/epics/app-frame.md)  |
| 0.138.0 | 7        | `Barcode` `[parallel]`                               | ✅     | [21.7](docs/epics/app-frame.md)  |
| 0.141.0 | 8        | The apps a person can open                           | ✅     | [21.8](docs/epics/app-frame.md)  |
| 0.140.0 | 9        | `prompt=create`: an app asks core to open on sign-up | ✅     | [21.9](docs/epics/app-frame.md)  |
| 0.139.0 | 10       | Writing an export in the browser `[parallel]`        | ✅     | [21.10](docs/epics/app-frame.md) |

### M22 — Writing and merging text

[Research 0016](docs/research/0016-editing-markdown.md) · [RFC 0010](docs/rfcs/0010-editing-text.md) (Partially implemented) · epic
[2](docs/epics/design-system.md)

Asked for by Plainwrite (its epic 13, 13.1 and 13.2), its first consumer.

| Version | Priority | Task                       | Status | Epic task                           |
| ------- | -------- | -------------------------- | ------ | ----------------------------------- |
| 0.144.0 | 1        | `SourceEditor`             | ✅     | [2.8](docs/epics/design-system.md)  |
| 0.145.0 | 2        | Comparing and merging text | ✅     | [2.9](docs/epics/design-system.md)  |
| 0.146.0 | 3        | A rich Markdown editor     | ✅     | [2.10](docs/epics/design-system.md) |

### M23 — Other software runs beside the suite

[RFC 0011](docs/rfcs/0011-hosting-other-apps.md) (Accepted) · epic [13](docs/epics/operator-cli.md) · workstream
[0013](docs/workstreams/0013-hosting-other-apps.md)

| Version | Priority | Task                                           | Status | Epic task                           |
| ------- | -------- | ---------------------------------------------- | ------ | ----------------------------------- |
| —       | 1        | Hosting other apps: the specification          | ✅     | [13.37](docs/epics/operator-cli.md) |
| 0.147.0 | 2        | Container apps in `suite.yml` and the commands | ✅     | [13.38](docs/epics/operator-cli.md) |
| 0.147.0 | 3        | Deploying a container app                      | ✅     | [13.39](docs/epics/operator-cli.md) |

### M24 — An installed app's offline data is encrypted

[RFC 0012](docs/rfcs/0012-device-vault.md) (Partially implemented) · epic [22](docs/epics/device-vault.md)

Asked for by `kasunben`'s concept, "Passkey-Protected Offline Storage for PWAs"; no app uses it before the device check (22.6).

| Version | Priority | Task                                                         | Status | Epic task                          |
| ------- | -------- | ------------------------------------------------------------ | ------ | ---------------------------------- |
| 0.148.0 | 1        | The device vault's cryptography and the passphrase path      | ✅     | [22.1](docs/epics/device-vault.md) |
| 0.148.0 | 2        | Passkeys                                                     | ✅     | [22.2](docs/epics/device-vault.md) |
| 0.148.0 | 3        | The lock                                                     | ✅     | [22.3](docs/epics/device-vault.md) |
| 0.148.0 | 4        | The device vault's screens in `@sovereignfs/ui` `[parallel]` | ✅     | [22.4](docs/epics/device-vault.md) |
| 0.148.0 | 5        | `useDeviceVault` and `DeviceVaultGate`                       | ✅     | [22.5](docs/epics/device-vault.md) |
| —       | 6        | The device vault, seen on devices                            | 📋     | [22.6](docs/epics/device-vault.md) |
| —       | 7        | Release, the guide and the template's option                 | 📋     | [22.7](docs/epics/device-vault.md) |

### M25 — An agent looks after an instance by written procedures

Epic [13](docs/epics/operator-cli.md)

| Version | Priority | Task                                     | Status | Epic task                           |
| ------- | -------- | ---------------------------------------- | ------ | ----------------------------------- |
| 0.149.0 | 1        | Skills for an agent, kept by the toolkit | ✅     | [13.40](docs/epics/operator-cli.md) |

### M26 — The design system stands on shadcn/ui

Epic [23](docs/epics/shadcn-base.md) · RFC [0013](docs/rfcs/0013-shadcn-as-the-base.md) (accepted, with Base UI) ·
workstream [0014](docs/workstreams/0014-shadcn-base.md)

| Version | Priority | Task                                                        | Status | Epic task                          |
| ------- | -------- | ----------------------------------------------------------- | ------ | ---------------------------------- |
| 0.150.0 | 1        | The rules allow it                                          | ✅     | [23.1](docs/epics/shadcn-base.md)  |
| 0.150.0 | 2        | The package is built file by file                           | ✅     | [23.2](docs/epics/shadcn-base.md)  |
| 0.150.0 | 3        | Tailwind, compiled inside the package                       | ✅     | [23.3](docs/epics/shadcn-base.md)  |
| 0.150.0 | 4        | Before, measured and photographed                           | ✅     | [23.4](docs/epics/shadcn-base.md)  |
| 0.151.0 | 5        | The pilot: `Button`, `Input`, `FormField`, `Menu`, `Dialog` | ✅     | [23.5](docs/epics/shadcn-base.md)  |
| 0.151.0 | 6        | Controls                                                    | ✅     | [23.6](docs/epics/shadcn-base.md)  |
| 0.151.0 | 7        | Display `[parallel]`                                        | ✅     | [23.7](docs/epics/shadcn-base.md)  |
| 0.151.0 | 8        | Overlays                                                    | ✅     | [23.8](docs/epics/shadcn-base.md)  |
| 0.151.0 | 9        | Menus and choosing                                          | ✅     | [23.9](docs/epics/shadcn-base.md)  |
| 0.151.0 | 10       | The rest                                                    | ✅     | [23.10](docs/epics/shadcn-base.md) |
| 0.151.0 | 11       | What was missing `[parallel]`                               | ✅     | [23.11](docs/epics/shadcn-base.md) |
| 0.151.0 | 12       | Ours, fitted to the new base                                | ✅     | [23.12](docs/epics/shadcn-base.md) |
| —       | 13       | Core, checked and released                                  | 📋     | [23.13](docs/epics/shadcn-base.md) |
| —       | 14       | Tally, the first app                                        | 📋     | [23.14](docs/epics/shadcn-base.md) |
| —       | 15       | The other apps                                              | 📋     | [23.15](docs/epics/shadcn-base.md) |

### M27 — Accounts are harder to take, and easier to run

Epics [1](docs/epics/configuration-data.md), [3](docs/epics/mail.md), [4](docs/epics/identity-auth.md), [6](docs/epics/oidc-provider.md)

| Version | Priority | Task                                            | Status | Epic task                               |
| ------- | -------- | ----------------------------------------------- | ------ | --------------------------------------- |
| 0.151.1 | 1        | Wrong passwords counted by account              | ✅     | [4.18](docs/epics/identity-auth.md)     |
| —       | 2        | Emails that say an account changed `[parallel]` | 📋     | [3.3](docs/epics/mail.md)               |
| —       | 3        | Replacing `SV_AUTH_SECRET` `[parallel]`         | 📋     | [1.5](docs/epics/configuration-data.md) |
| —       | 4        | Who may use an app `[parallel]`                 | 📋     | [4.19](docs/epics/identity-auth.md)     |
| —       | 5        | Return addresses for native apps `[parallel]`   | 📋     | [6.7](docs/epics/oidc-provider.md)      |

### M28 — A trusted app signs people in with its own pages

Epic [24](docs/epics/direct-sign-in.md) · RFC [0014](docs/rfcs/0014-direct-sign-in.md) (accepted)

| Version | Priority | Task                                    | Status | Epic task                            |
| ------- | -------- | --------------------------------------- | ------ | ------------------------------------ |
| 0.151.1 | 1        | The specification                       | ✅     | [24.1](docs/epics/direct-sign-in.md) |
| 0.152.0 | 2        | Password and second step                | ✅     | [24.2](docs/epics/direct-sign-in.md) |
| 0.152.0 | 3        | A session checked by the app's server   | ✅     | [24.3](docs/epics/direct-sign-in.md) |
| 0.152.0 | 4        | Keys in the app's page `[parallel]`     | ✅     | [24.4](docs/epics/direct-sign-in.md) |
| —       | 5        | The first app                           | ⏳     | [24.5](docs/epics/direct-sign-in.md) |
| 0.152.0 | 6        | Sign-up, verification, reset and change | ✅     | [24.6](docs/epics/direct-sign-in.md) |
| —       | 7        | Passkeys `[parallel]`                   | ⏳     | [24.7](docs/epics/direct-sign-in.md) |
