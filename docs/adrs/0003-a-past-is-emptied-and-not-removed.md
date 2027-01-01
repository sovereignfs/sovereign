# ADR 0003 — The past of a book is emptied, and its records stay

|            |                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------- |
| **Status** | Proposed                                                                                 |
| **Date**   | January 2027                                                                             |
| **Scope**  | `@sovereignfs/records` 0.9.0: signed books that forget what was before                   |
| **Origin** | An app's promise: what a person deleted is gone after the week in which it can come back |

## Context

In a signed book every change is stored with a record of kind `change`, which holds the version before. So what somebody deleted stays, encrypted, for as long as the book does. The server
deletes no record, and a device notices when it has fewer than it gave: that is how a server is kept from dropping one.

## Decision

**A `change` is written over with one that says only which record and version it was about,** as its second version, signed by whoever does it. An app calls `forgetPast` with the moment before which
nothing is to be kept, and opens the book with `signing.forgets`.

- **It is a change like any other for the server,** which learns that some records were written again, and nothing else.
- **It goes past the queue.** Nothing of it has to be kept on the device: what was not sent is found again. Two devices that do it at once do the same.
- **Only a book that says so takes one.** In every other book an emptied `change` is `unproven`, so that no member takes away unnoticed what another wrote.

## What was turned down

- **Deleting the rows.** The device could then no longer tell what was forgotten from what a server dropped, unless it were told in a signed record which ids are gone, and that list would grow.
- **Not keeping the past at all.** A change that waits needs what it was made from, to be joined, and undoing needs the last version.
- **Doing it by itself inside `sync`.** How long the past is kept is a promise of the app to its people.

## Consequences

- An emptied record takes a few hundred bytes and counts towards what a book may hold.
- With `pastWhenAsked` it is noted and left closed like any other, so it costs nothing at the start.
- A backup of the server still has the words until it is thrown away, and a device that never syncs again keeps its copy. An app says so.
