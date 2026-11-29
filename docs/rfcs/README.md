# RFCs

Proposals that need a detailed plan — design, motivation, alternatives and
tradeoffs — reviewed as a document before implementation. How to propose one is
in [CONTRIBUTING.md](../../CONTRIBUTING.md#proposing-a-feature-rfcs).

Files are named `NNNN-short-slug.md`, numbered in order; withdrawn numbers are
not reused. Each RFC carries a `Status:` line, kept in step with the table below.

| RFC                                             | Title                                                                   | Status                                                                                                                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [0001](0001-installable-core.md)                | An installable core (PWA)                                               | Accepted; partially implemented (the manifest, metadata, service worker and app icons; the device checks of task 11.3 are parked, not run); amendment 1 built (Android's device run to come) |
| [0002](0002-deployment-strategies.md)           | Deployment: the operator CLI                                            | Implemented                                                                                                                                                                                  |
| [0003](0003-apps-of-their-own.md)               | Apps of their own: one manifest file, manifest 2, and the SDK's notices | Implemented                                                                                                                                                                                  |
| [0004](0004-file-storage.md)                    | Files for people: one layout, one package, three stores                 | Partially implemented (the disk is built end to end; S3 is planned, git parked)                                                                                                              |
| [0005](0005-end-to-end-encryption.md)           | Encryption the server cannot read: keys, signing in, and the vault      | Implemented (not yet audited: built ahead of the cryptographer's review and a code audit, both still to come)                                                                                |
| [0006](0006-sessions-across-apps-and-a-lock.md) | Sessions across apps, and a lock                                        | Partially implemented (part B tried in an installed iPhone app with its release; the app's side of B6, 14.14, to come)                                                                       |
| [0007](0007-one-sign-in.md)                     | One sign-in for core and every app                                      | Partially implemented (6.6 parked); amendment 1 accepted and built                                                                                                                           |
| [0008](0008-exports-and-backups.md)             | Exports now, backups to a destination next                              | Partially implemented (milestone 1 built but an app with no core, 18.8)                                                                                                                      |
| [0009](0009-web-push.md)                        | Web Push, the same in every app                                         | Partially implemented (19.1 to 19.5: the packages and the template)                                                                                                                          |
| [0010](0010-editing-text.md)                    | Editing text in the design system                                       | Partially implemented (2.8 and 2.9; the rich editor’s packages wait for the owner’s agreement)                                                                                               |
