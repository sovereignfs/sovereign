# ADR 0002 — What a signed record was before is opened only when asked for

|            |                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------ |
| **Status** | Proposed                                                                                         |
| **Date**   | December 2026                                                                                    |
| **Scope**  | `@sovereignfs/records` 0.8.0: opening a signed book, `history`, the device's store               |
| **Origin** | An app's goal: a shared list of ten years opens within two seconds, with every signature checked |

## Context

In a signed book every change is stored with a record of kind `change`, which holds the version before. Only `history(id)` needs those that the server
has. A made-up list of ten years has 32,544 records, and 15,300 of them are of this kind for one sort of record alone. On a computer it opened in 2.5
seconds, about half of it unsealing and more than a third checking signatures. Without those records it took 1.3 seconds. Leaving out only their
signature check saves about 0.47 seconds, which is not enough: they have to stay sealed.

What kind a record is stands inside its seal, where the server cannot see it, so a device cannot tell either before it has opened the record once.

## Decision

**The device notes for itself which stored versions are `change` records, and an app chooses to have them left closed** (`signing.pastWhenAsked`).

- **A note says four things of each:** its id, its stamp (its version and the end of its seal), which record it is about, and which version of that one. The last two
  let `history` open only what it needs.
- **What a note says is true for good,** since it names one sealed version. A lost note costs time and nothing else, and an old or doubled one does no harm.
- **It is sealed with the book's key** and bound to the book, in the format of every other sealed value, and never sent.
- **One is written when it is full,** 250 records, so there are few notes and none is ever rewritten for a single change. Up to 249 records are opened again at each start.
- **Notes lie beside what is kept of the book,** in the object store that is there, under names of their own.

What it means for the rest of the package:

| What                 | With `pastWhenAsked`                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records`            | Never has a `change`, whether it waits, is new or is noted, so that it is the same at every start                                                                                                                                |
| `unproven`           | Not told of a `change` that is wrongly signed. `history` checks the signature of each it uses, with the keys as they are then, and gives `whole: false` where one fails. A second version of a `change` is still told of at once |
| `broken`             | A record that never opened has no note, so it is told of as before, and `sync` still asks for newer keys. A noted one that no longer opens is added when `history` meets it                                                      |
| `queued()`, settling | As before. What waits is always opened, and `from` comes out of it                                                                                                                                                               |
| `useKeys`            | As before. A note names its epoch, and a book keeps the keys of all epochs. One under an epoch that is not here yet is left alone                                                                                                |
| `held`               | Knows the version of a `change`, so that a server that lost one is still noticed, and gives no content                                                                                                                           |
| `keysOf`             | Is given nothing for a `change`. An app whose keys rest on one must not set this                                                                                                                                                 |

**A store written by an older version** has no notes: the first opening opens everything and writes them. An older version that meets notes does not see them, and
what it writes needs none.

**A store that somebody tampered with.** Whoever can write to it without the book's key cannot make a note, so cannot hide a record with one. That matters more than a missing
record would: `sync` counts what is stored and reads again what is gone, but a hidden record is still counted. They can remove a note, which costs time. If the end of a `change`
is altered its stamp is another, so it is opened and found broken at once. **If only its middle is altered, that is found by `history` and no longer at the start.** Somebody
who has the book's key and can write to this device's store can hide a record from it; they could already read all of it, and the server and the other devices are not touched.

## What was turned down

- **For every app, without asking.** An app may read `change` records today, or show what is `unproven`. It would lose both without a word.
- **Only leaving out the signature check.** Not enough, as above.
- **A note that is not sealed,** or a field beside the stored record. Any script or tool that can write to the store could then hide a record for good.
- **Saying the kind outside the seal,** or in the id. It changes what is sent, and tells the server which records are changes.
- **An object store of its own.** It needs a new version of the database, and an app that goes back to an older version of the package could not open it any more.
- **Checking them in the background after opening.** It would keep `unproven` complete, but costs a phone all of the time and battery at every start, for records nobody looks at.

## Consequences

- The same list opens in 1.3 seconds on a computer, and in 2.0 the first time after an app sets this. A phone was not measured.
- Notes take about a tenth of the space of the records they are about.
- History is slower by the opening of its own steps, a few at a time.
