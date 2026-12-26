# Changelog: @sovereignfs/records

What changed in each version of the encrypted records, newest first, in the form of
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/). A version's section is written in
the change that sets the version, dated that day, and becomes the release notes when the version is published.

## [0.7.0] - 2026-12-26

### Added

- **Changes that wait are joined.** A change of exactly the same records as the newest batch waiting takes that batch's place, if it was
  certainly never sent. So a note typed for ten minutes without a network waits as one sealed copy and becomes one version on the server.
  A batch is marked on the device before the request with it leaves, and is sent again as it was, with the same id and the same bytes, until
  the server says what became of it. What waited under an earlier version counts as sent. A signed book keeps every version, as before.

### Changed

- `waiting` of an open book does not grow when a change is joined. An app that looks at it to know that there is something new to send looks at
  the id of the newest batch, `queued().at(-1)?.id`, which is another one after every change.
- `check` is asked a second time for a change that could be joined: whether it also makes sense in one step from what was there before the
  batch. If not, the change waits as a batch of its own.

### Fixed

- A change is made again if another tab put another text in the place of the one it was made on, also when the version is the same.

Nothing that is sealed or sent has another form, the store on the device keeps its version, and the server needs nothing new.

## [0.6.0] - 2026-12-26

### Added

- `join`, for an app of a signed book: it is given what two changes to one record were both made from, and says what stands. Without it, or
  where it has no answer, the later one stands and the other is kept beside it, as before. Nothing that is stored is another than before.

### Fixed

- A change to a record that waits on the device, made while newer versions of it come in, no longer stops the book and its sync for ever.

## [0.5.1] - 2026-12-25

The first version in this repository and the first on npm. The code is that of 0.5.0.

### Changed

- The licence is MPL-2.0, as for every package here, so that apps under any licence can use it.

## [0.5.0] - 2026-12-25

### Added

- A server that was put back from a backup is noticed though others have written since. It works with devices and servers of 0.4.1, and no
  table changes.

## [0.4.1] - 2026-12-25

### Fixed

- A change made while the queue is sent hides nothing.

## [0.4.0] - 2026-12-24

### Added

- Keys that rest on other keys: `keysOf` is asked again until nothing more is proven.
- `/invite`, an invitation by link, and `bindReceive`, a receiving key that is signed.
