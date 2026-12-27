# Changelog: @sovereignfs/look

What changed in each version of the look the apps share, newest first, in the form of
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/). A version's section is written in
the change that sets the version, dated that day, and becomes the release notes when the version is published.

## [0.2.0] - 2026-12-27

### Added

- **`./marks`:** `Marks`, one mark for each thing, solid for what is done, with a wider gap between groups; and `Level`, how much of a thing is
  left, in four steps and always with the word for it.
- **`./tick`:** `Tick`, a round tick, and `TickRow`, a whole row to tick, large for a shop or smaller for a full list. Both are the device's own
  checkbox.
- **`./places`:** `Places`, the places of an app and Add, at the bottom on a phone and side by side where there is room. An app with a router
  gives it its own link. A page under it leaves room with `k-above-places`.
- Icons: `offline`, `light`, `one-aisle`, `to-get`, `shop`, `at-home`.

### Changed

- The warm colour also means "out", beside "over" and "below zero". Its value is the same.

## [0.1.1] - 2026-12-25

The first version in this repository and the first on npm. The code is that of 0.1.0.

### Changed

- The licence is MPL-2.0, as for every package here, so that apps under any licence can use it. `NOTICE` has the licences of the icons and
  the font.

## [0.1.0] - 2026-12-24

### Added

- The Minimal theme, light and dark, square and rounded, and the parts drawn with it.
