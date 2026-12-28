# Changelog: @sovereignfs/crypto

What changed in each version of the encryption, newest first, in the form of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [semver](https://semver.org/). A version's section is written in the change that sets the version, dated that day,
and becomes the release notes when the version is published. This file starts at 0.7.0, the first version made for npm; earlier ones
were used inside this repository, and are in its history.

**Nobody outside has reviewed the encryption yet.** Until that is done a stored format may still change, in a minor version that says so.

## [0.7.0] - 2026-12-28

The first version for npm. `@sovereignfs/sdk` and `@sovereignfs/auth` carry the parts of it that they use inside them, so an app that uses
those needs nothing of this.

### Added

- **What an account's pages do with keys, for any server that holds accounts** (`/web`): `accountPages`, which the sign-in forms call;
  handing an app its key, with `readReleaseRequest`, `mayRelease` and `releaseToApp`; and the ceremony of a passkey that unlocks. They were
  part of Sovereign core, which now uses them from here.
- **Another id for a person in each app.** `openApp`, and a release request's `knownAs`, take the person's id in that app. The app's records
  are bound to it and signed with a signing key the account has for that app alone, so two apps have nothing in common about a person. Keys
  made one way are refused the other way. Without it, everything is as before.
- **`AppVault` keeps passkeys**, for a host that says which ones an account has now (`{ passkeys }`), and gives a person's public keys
  (`myKeys`, `personKeys`).

### Changed

- `vaultMigrations` has a second step, `0001_app_signer`, one empty column in `sv_key_apps`. Whoever applies the SQL with a tool of their own
  adds it before running this version.
