# @sovereignfs/records

Records that are encrypted on the device: sealing them, keeping them without a connection, and syncing them through a server that cannot read them.
**Not yet reviewed by anybody outside.**

A **book** is a set of records with one keyring. An app has a short name, such as `ledger`, which is sealed into everything it writes and never changes.

| Import               | Runs on | What                                                                                   |
| -------------------- | ------- | -------------------------------------------------------------------------------------- |
| `/bytes`, `/shape`   | Both    | What a sealed record looks like from outside, and how much one request may hold        |
| `/seal`, `/record`   | Device  | One sealed value; a record, padded, that opens only as itself                          |
| `/keyring`, `/ids`   | Device  | A book's keys, wrapped for a person; ids that two devices make alike                   |
| `/person`            | Device  | A person's key pairs; a keyring handed to another member; the next epoch               |
| `/invite`            | Device  | An invitation by link: what it gives, sealed; its door and its proof                   |
| `/sign`              | Device  | Who wrote a record, in a book that several people share                                |
| `/device`, `/open`   | Device  | The store in IndexedDB; the book in memory, which is what screens read and change      |
| `/conflict`, `/sync` | Device  | What becomes of two changes to one record; bringing device and server to the same book |
| `/api`               | Device  | What the server says, distrusted                                                       |
| `/server`            | Server  | The routes of a book. The app says who is asking                                       |
| `/server/store`      | Server  | The statements, on a database the app opens and with tables the app makes              |

What an app gives: its name, its rules (`check`, whether a change makes sense, and if it likes `join`, what becomes of two), its tables, whether a person has one book or several, and for a book of several people who signs and whose keys are whose.

## Changes that wait to be sent

An app may save as often as it likes, such as each second while somebody types. **A change takes the place of the newest batch waiting** (0.7.0) if that batch has
exactly the same records, was certainly never sent, the book is not signed, and `check` also allows both changes as one step. The records keep the versions the batch
had, so the server sees one version more than it holds. In every other case the change waits as a batch of its own.

- **A batch counts as sent once `sync` has taken it up,** also when nothing arrived, because a lost answer looks the same as no network. It is then sent again as it was.
  So each `sync` that fails can leave one more batch: an app that knows there is no network does best not to call it.
- **What is new to send** is told by the id of the newest batch, `queued().at(-1)?.id`. `waiting`, the number of batches, stays the same when a change is joined.
- **A new record that is deleted before it was sent** is sent as a deleted record, version 1.
- **In a signed book nothing is joined,** since every version is part of its history.

## A server that was put back from a backup

A device remembers the newest batch the server told it of: its number, and a **mark** that names that one act of storing it. It shows both whenever it reads or sends. A server
that was put back gives the same numbers again but never the same marks, so the device says `behind` and nothing of it is stored, also when others have written as much since.
**Whoever puts a backup back has nothing to do for it,** and the app's tables stay as they are: the mark is made from the `batches` table.

- **From before 0.5.0,** a device has no mark. The first time it meets a server that has them, it reads the whole book once and compares.
- **The same after more than ninety days away,** when the server no longer remembers the batch. **Then one thing is not noticed:** a change the restored server lost, to a record that was changed there
  more often since.
- **The header `x-records-seen` has to reach the server.** Where a proxy drops it, everything works as before 0.5.0, and only a server that has less is noticed.
- **An app leaves `seen` in `Kept` alone,** and never empties `batches` but with the book.

## Several people in one book

Given `signing`, the book signs what its member writes, and asks of every record whether its writer signed it. What fails that is in `unproven` and not among the
records. With every change and deletion goes a record of kind `change`, which holds the version before with that one's signature: `history(id)` gives every version and
who wrote it, and says whether a step is missing.

**The app says which keys are whose,** from the book's own records. How a key gets there, and whether it is to be trusted, is not settled here.

**A person's key pairs** (`/person`): one that signs and one that receives, made on the device; the private halves are locked with the person's app key. With them a
keyring is **handed to another member** (`handKeyring`), sealed to them and signed by the giver, and opened only with a signing key the app says is the giver's.

**A new epoch when somebody goes,** where the app gives an `epochs` table. In the transaction in which the person goes, the app calls `closeEpoch`; from then on the server
takes nothing under the epochs there are. The next device of somebody who stays meets that in `sync` as `stale`, and the app's `rekey` makes the next epoch with a
keyring for exactly the people in the book (`raiseEpoch`; the first stands), or fetches the one that was made and locks it as its own. The book then seals what is
waiting again (`useKeys`). Without an `epochs` table nothing of this happens, as in a book of one person.

**Keys that rest on other keys** (0.4.0): `keysOf` is asked again until nothing more is proven, from nothing each time the book changes, and is told which records
are proven. So an app can say a key counts because a proven record vouches for it, and a chain counts only if it leads back to where the app starts.

**Two changes joined** (0.6.0): an app of a signed book can give `join`, which gets what this device's change was made from, what the others made of the record
meanwhile, and what this device made of it, and says what stands. It decides record by record, and a batch it touched is checked again. Without it, or where it
has no answer, the later one stands and the other is kept beside it. A book that is not signed does not know what a change was made from, so `join` is
never asked there.

**A long past, left closed** (0.8.0): with `pastWhenAsked: true` in `signing`, a book opens without unsealing or checking its `change` records, and `history(id)` opens
those of that one record and checks each. An app that sets it agrees that `records` never has a `change`, that `writerOf` and `keysOf` know nothing of one, and that
one that is not signed by who it says is not in `unproven`: `history` leaves it out and gives `whole: false`. Which records these are, the device notes for itself, sealed with
the book's key, 250 to a note, so up to 249 are opened again each time. [ADR 0002](../../docs/adrs/0002-the-past-of-a-book-is-opened-when-asked.md) says why it is so, and what a
store that somebody tampered with can do.

**An invitation by link** (`/invite`): one secret in the link gives a key that seals what the link gives, a door for the server, kept only as its hash, and a proof
for the book, which the server never sees. **A receiving key, signed** (`bindReceive`), so that a device seals keys only to one the book vouches for. `sync` also
asks for newer keys when records come that do not open under a newer epoch.
