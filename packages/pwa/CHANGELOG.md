# Changelog: @sovereignfs/pwa

What changed in each version of what makes an app installable, newest first, in the form of
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/). A version's section is written in
the change that sets the version, dated that day, and becomes the release notes when the version is published.

## [0.5.0] - 2026-12-31

For an app that has no design system, or a worker of its own
([RFC 0009](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0009-web-push.md) amendment 1).

### Added

- `@sovereignfs/pwa/push`, a new entry with the page's side of Web Push alone: `usePush`, `turnOnPush`, `turnOffPush`, `pushState`,
  `pushAvailability`, `PUSH_ROUTE` and `PushError`. It needs React and nothing else. `@sovereignfs/pwa/client` has them as before.
- `renewPush`, there and in `./client`: gives the app this device's subscription again when it starts, for an app whose devices belong to
  a session. It asks the person nothing and turns nothing on that was off.
- `pushWorkerSource(push)`: the worker's `push` and `notificationclick` handlers alone, as text to add to a worker of the app's own.
  `serviceWorkerSource({ push })` ends with the same text, and is as it was.

### Changed

- The `@sovereignfs/ui` peer is optional: only `@sovereignfs/pwa/client` needs it.
- `turnOffPush` no longer waits up to four seconds where the page has no worker.

### Fixed

- `pushState` and `turnOffPush` ask the browser's push service nothing before the person has allowed notifications. A browser without
  one, such as Playwright's WebKit, lost the page. What they answer is the same, since there is no subscription without that permission.

## [0.4.0] - 2026-12-10

### Added

- `@sovereignfs/pwa/device-vault`, a new entry with no React and no dependency
  ([RFC 0012](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0012-device-vault.md)): `deviceVault({ appId, appName })`
  keeps an app's offline data in IndexedDB, encrypted at rest, with a random secret that is kept only encrypted, once for each passkey
  (opened with the WebAuthn PRF extension's output) and once for a passphrase (PBKDF2, 600 000 iterations, 14 characters at least). It
  has `create`, `unlock`, `unlockWithPassphrase`, `lock`, `addPasskey`, `removePasskey`, `changePassphrase` (each asks the person to prove
  again), `put`, `get`, `delete`, `keys`, `settings` and `destroy`, and every failure is a `DeviceVaultError` with a code. It locks after
  5 minutes idle and 30 seconds hidden (each settable), on `pagehide`, and by comparing times when the page comes back. Nothing is read
  from the page when it is imported, and the worker is unchanged.
- `@sovereignfs/pwa/client`: `useDeviceVault`, `DeviceVaultGate` (setup or unlock until the vault is open, and none of its children while
  it is locked; once a passphrase has opened a vault with no passkey it offers one, and says why a passkey the person asked for was not
  added), `useDeviceVaultContext` and `DeviceVaultSettings`.

### Changed

- The `@sovereignfs/ui` peer range starts at 0.111.0, which has the vault's screens.

No app is meant to turn the vault on yet: it is to be seen on an installed iPhone app and on Android first.

## [0.3.0] - 2026-11-22

### Added

- Background Sync: `serviceWorkerSource({ sync: { tags, message?, handlers? } })` answers a sync with one of the app's tags by posting
  `{ type, tag }` to every open window (`SYNC_MESSAGE` by default, exported from both entries), or runs the app's `onSync(tag)`.
- `fetchHandlers`: the app's own `onFetch(request, url)`, asked only about requests the worker would leave to the network, never a
  navigation or a kept file, for what is the app's and the same for everyone (map tiles, a file a wake reads).

- 2026-11-20

### Added

- Web Push in the worker and the page ([RFC 0009](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0009-web-push.md) §2).
  `serviceWorkerSource({ push })` adds `push` and `notificationclick` handlers, and only then: every push shows something, a push
  with a `kind` asks the app's `onPushKind`, nothing of a push is stored, and opening one goes only to a path on the worker's own
  origin. `@sovereignfs/pwa/client` gains `pushState`, `turnOnPush` (replacing a subscription made with another key), `turnOffPush`,
  `pushAvailability` and the `usePush` hook.

## [0.1.0] - 2026-11-18

### Added

- First release: `manifest` (with `launch_handler` and `handle_links`, and an `id` that defaults to the start address), `iconSet`;
  `serviceWorkerSource` and `serviceWorkerResponse` (an allow-list of what is the same for everyone, an optional person-free shell, its
  own offline page, and a new version that waits to be asked); `pwaMetadata`, `pwaViewport` and `PWA_CSP_DIRECTIVES`; and, from
  `@sovereignfs/pwa/client`, `ServiceWorkerRegistration`, which announces a new version with `UpdateNotice`
  ([RFC 0001](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0001-installable-core.md) amendment 1).
