# Epic 22: Device vault

> An installed app can keep a person's data on their device encrypted at rest, opened by their passkey, with no network and no server.

## Status

⏳ In Progress (22.1 to 22.5 built; the device check, 22.6, and the release, 22.7, to come)

## Overview

[RFC 0012](../rfcs/0012-device-vault.md) adds a **device vault** to `@sovereignfs/pwa`: a random secret for each app on each device, kept
only encrypted, once for each passkey (opened by the WebAuthn PRF extension's output) and once for a recovery passphrase; encrypted
records in IndexedDB; a lock. It is a new entry of the package, `@sovereignfs/pwa/device-vault`, with no React and no dependency;
`useDeviceVault` and `DeviceVaultGate` in `@sovereignfs/pwa/client`; and the screens in `@sovereignfs/ui`. It is independent of
RFC 0005's account key and of RFC 0006's lock at core, and changes nothing in core. No app turns it on before the device check (22.6).

## Related

- [docs/rfcs/0012-device-vault.md](../rfcs/0012-device-vault.md): the design, and what changed from the concept it began as
- [docs/research/0012-biometric-lock.md](../research/0012-biometric-lock.md): what devices did with passkeys, PRF and a tap
- [docs/rfcs/0005-end-to-end-encryption.md](../rfcs/0005-end-to-end-encryption.md) §1.2 and
  [docs/rfcs/0006-sessions-across-apps-and-a-lock.md](../rfcs/0006-sessions-across-apps-and-a-lock.md) part B: the vault and the lock this
  one sits beside
- [docs/rfcs/0001-installable-core.md](../rfcs/0001-installable-core.md) and [epic 11](pwa.md): `@sovereignfs/pwa`, which this extends
- [docs/rfcs/0009-web-push.md](../rfcs/0009-web-push.md) and [epic 19](push.md): the same split of a package's logic and the design system's
  screen, the precedent for 22.4 and 22.5
- [docs/design-system.md](../design-system.md) and the `sv-ui-design` skill: the screens
- [docs/releasing.md](../releasing.md): publishing a new version of a published package

## Tasks

#### ✅ 22.1 — The device vault's cryptography and the passphrase path

**Goal:** In `@sovereignfs/pwa/device-vault`, a vault can be made with a passphrase, locked, unlocked and used to keep records, with
no passkey and no browser but WebCrypto and a store.

**Deliverables:**

- The `./device-vault` entry in `packages/pwa` (`exports`, build, `sideEffects: false` kept): no React, no Node built-in, no runtime
  dependency, nothing read from a browser global when imported
- The formats of RFC 0012 §2: the root secret (32 bytes, opened as an HKDF key that cannot be exported) and the records and record-id
  keys derived from it; a copy of the root for a way in (`encrypt` with AES-256-GCM, associated data from the label, `vaultId`, kind and
  credential); a record (a fresh IV for each write, associated data, a keyed-hash id); the passphrase's PBKDF2 key (600 000 iterations,
  16-byte salt, NFKC, a 14-character minimum); the meta; each versioned, with frozen test vectors
- `deviceVault(options)` with `exists`, `create`, `unlockWithPassphrase`, `lock`, `isUnlocked`, `on`, `put`, `get`, `delete`, `keys`
  and `destroy`; `DeviceVaultError` and its codes; the storage interface, with an IndexedDB adapter and a memory one
- `navigator.storage.persist()` asked on creating; a meta write that is one transaction; buffers overwritten after use

**Dependencies:** none

**Spec reference:** RFC 0012 §2, §3, §4, §7

**Review checklist:**

- A record opens only with its own vault, store and id; a changed byte, a wrong key, a wrong wrap context and a wrong passphrase each
  fail with their own code; the same value written twice has two IVs
- A data method on a locked vault throws `locked`; after `lock()` no key is reachable from the module
- No log line holds a key, a passphrase or a plaintext; the entry imports with no browser global present
- The package builds, its types resolve for ESM consumers, and `pnpm packages:check` passes

**Not here:** passkeys (22.2), the timers (22.3).

**Done as (0.148.0):** `@sovereignfs/pwa` 0.4.0, `@sovereignfs/pwa/device-vault`. The concept's DEK and AES-KW could not be built in WebCrypto
(nothing derives from an AES-GCM key, and an HKDF key made extractable cannot be wrapped), so the formats are RFC 0012 §2's: a root secret,
encrypted for each way in with AES-256-GCM and its context as associated data, and the records and record-id keys derived from it.
The frozen vectors are in `__tests__/crypto.test.ts`. `fake-indexeddb` (a catalog entry, a day old at least) is the dev dependency of
the storage adapter's test alone.

#### ✅ 22.2 — Passkeys

**Goal:** A vault can be opened with a passkey after a tap, and have several, or none left but the passphrase.

**Deliverables:**

- `capabilities()`; `addPasskey` (a platform passkey with user verification and the PRF extension; the output taken from `create()`, or
  from one `get()` when `create()` gave none; refused with its reason when neither does; `signalUnknownCredential` where it exists)
- `unlock()`: `allowCredentials` of every stored passkey, `prf.evalByCredential`, the wrap picked by the credential the answer names,
  `lastUsedAt` kept
- `removePasskey`, `listPasskeys` and `changePassphrase`, and `addPasskey` too, each asking the person to prove again (`proof`: the
  passphrase, or none to ask a passkey) and decrypting the root's 32 bytes for that one step only; never removing the last way in
- `create({ passphrase, passkey })` adds the first passkey in the same call; the offer of a passkey after a passphrase unlock asks for
  the passphrase once more

**Dependencies:** 22.1

**Spec reference:** RFC 0012 §3

**Review checklist:**

- With WebAuthn mocked: PRF at creation, PRF only on `get()`, no PRF at all (refused, the vault still opens by passphrase), and a
  credential that is not in the list
- A wrap that fails to open says so and offers the passphrase; the last way in cannot be removed; a crash between re-wrapping and saving
  leaves the old wraps

**Not here:** the lock timers (22.3); the screens (22.4).

**Done as (0.148.0):** `create` takes the first passkey in the same call and says why one was not made (`passkeyError`) instead of
throwing; a passkey that gives no output on `create()` is asked once on `get()` (Safari reports PRF on use), and refused with
`no-prf` if that gives none either. `addPasskey`, `removePasskey` and `changePassphrase` need an open vault and prove again. The
passphrase cannot be removed, so the last way in is never removed. There is no `renamePasskey`: a label is given when a passkey is
added.

#### ✅ 22.3 — The lock

**Goal:** A vault locks itself when it is left idle, hidden or closed, and says so.

**Deliverables:**

- The idle time (default 5 minutes) and the background time (default 30 seconds), both in `settings`; `visibilitychange` and `pagehide`;
  the times compared on becoming visible, not trusted to timers (a suspended installed app runs none)
- A `locked` and an `unlocked` event; every reference to the key dropped and the module's decrypted caches cleared on locking

**Dependencies:** 22.1

**Spec reference:** RFC 0012 §3 ("Locking")

**Review checklist:**

- With a fake clock: idle, hidden past the time, hidden for less, and a page that comes back after a suspension longer than both
- A page hidden and shown within the background time stays open; activity (a `put` or a `get`) restarts the idle time
- Listeners are removed when a vault is dropped, and the entry still imports with no browser global

**Not here:** keeping a key across page loads (RFC 0012, Open questions, 2).

**Done as (0.148.0):** `lock.ts`; an operation a lock comes in the middle of throws `locked` rather than finishing; the hidden timer is
armed for what remains of the background time, not a full period again. The tests use a fake page (clock, timers, events), and
`updateSettings` refuses a time under a second.

#### ✅ 22.4 — The device vault's screens in `@sovereignfs/ui` `[parallel]`

**Goal:** The design system has the setup, unlock and control a person sees, with no WebAuthn in them.

**Deliverables:**

- A wireframe first (`sv-ui-design`), then `DeviceVaultSetup` (the passphrase, said plainly), `DeviceVaultUnlock` (an Unlock button and
  "Use your passphrase"), and `DeviceVaultControl` (the passkeys with added and last used, add and remove, change the passphrase, lock
  now, erase), all taking props and calling callbacks
- Every state of each (working, a refusal with its words, a passkey that gives no output, no passkey provider, erasing asked twice) has a
  story and a Component Gallery entry; the words say "app" and "this device", never key or PRF
- A minor version of `@sovereignfs/ui` and its changelog section

**Dependencies:** none (it takes only the shapes of RFC 0012 §4)

**Spec reference:** RFC 0012 §5; [design-system spec](../specs/design-system.md)

**Review checklist:**

- Colours come from semantic tokens; `pnpm design:tokens:check` and the package's typecheck pass; no framework import
- Each screen is usable by keyboard and a screen reader, and shows its error where the person is looking

**Not here:** the vault itself, and any call to WebAuthn.

**Done as (`@sovereignfs/ui` 0.111.0):** `DeviceVaultSetup`, `DeviceVaultUnlock`, `DeviceVaultOffer` (found missing while building 22.5: the passkey offered after a passphrase
unlock) and `DeviceVaultControl`, each with stories for its states, a Component Gallery entry and a jsdom test. **The wireframe step was not done**: the screens follow `PushControl` and the
established pattern of the identity pages, and are to be seen on a device (22.6) before their words are settled.

#### ✅ 22.5 — `useDeviceVault` and `DeviceVaultGate`

**Goal:** An app puts `DeviceVaultGate` in its layout and gets setup or unlock until the vault is open, and nothing of its children
while it is locked.

**Deliverables:**

- In `@sovereignfs/pwa/client`: `useDeviceVault(options)` (state `unsupported`, `none`, `locked` or `unlocked`; the actions) and
  `DeviceVaultGate`, which uses 22.4's screens, unmounts its children on locking, may try the passkey on opening and says nothing if it
  is refused, and never loops
- Nothing read from a browser global until mounted; `@sovereignfs/ui`'s peer floor raised in `pwa`'s `package.json`
- Tests in jsdom: each state, a lock that unmounts the children, a refusal that leaves the button

**Dependencies:** 22.1, 22.2, 22.3, 22.4

**Spec reference:** RFC 0012 §4, §5

**Review checklist:**

- The gate renders nothing of the children while locked, and no vault call happens on the server
- A passphrase unlock offers a passkey; a passkey that gives no output is told so and the passphrase still works

**Not here:** the template's option (22.7).

**Done as (0.148.0):** `useDeviceVault`, `DeviceVaultGate`, `useDeviceVaultContext` and `DeviceVaultSettings` in `@sovereignfs/pwa/client`; its
`@sovereignfs/ui` peer floor is 0.111.0. A state is also `checking` (the server, and the first render): nothing is shown and no
vault call is made until the page has mounted. `tryPasskeyFirst` is off by default, and asks once for a page load, not after a lock. A vault opened by its passphrase
that has no passkey is offered one before the children (`DeviceVaultOffer`, the passphrase asked once more), and a passkey the person
asked for at setup that could not be added is said so there, as the vault opens, not as a stale error later. `DeviceVaultSettings` is the control wired to the
gate, so an app writes one line for its settings page.

#### 📋 22.6 — The device vault, seen on devices

**Goal:** What RFC 0012 §9 lists as not seen is seen, and written into that section.

**Deliverables:**

- A generated app (`npm create @sovereignfs app`) with the vault turned on by hand, run on: an iPhone on iOS 18.4 or later, as a Safari
  tab and as an installed app; Android with Chrome and Google Password Manager, as a tab and installed; each created, unlocked, locked,
  and reopened; each with **airplane mode and a cold start**
- A third-party passkey provider (its refusal and the passphrase beside it); the same passkey on a second synced device (the output
  only); whether an installed app ends in the background and locks; iOS before 18.4, if a device is at hand
- The results in RFC 0012 §9, marks resolved, and the RFC's choices changed where a device disagreed

**Dependencies:** 22.5

**Spec reference:** RFC 0012 §9

**Review checklist:**

- Every item in §9's "not seen" list is seen, or says plainly that it was not, and why
- No app has turned the vault on

**Not here:** the template's option, and any real app.

#### 📋 22.7 — Release, the guide and the template's option

**Goal:** The device vault is published, documented and, after the device check, offered to a new app.

**Deliverables:**

- `@sovereignfs/pwa` and `@sovereignfs/ui` released, each with its changelog section in the change that sets the version; the package's
  README gains a section; `docs/building-an-app.md` says when to use the vault, what it protects and what it does not (RFC 0012 §6)
- Core's guide for apps with `--encryption`: how the device vault and the account key differ (RFC 0012 §1)
- `npm create @sovereignfs app` offers it as an option, with a test in `tools/create/src/app.test.ts` that a generated app builds and
  the gate is in its layout; RFC 0012's status updated

**Dependencies:** 22.5, and 22.6 for the template's option

**Spec reference:** RFC 0012 §7 and Open questions

**Review checklist:**

- `pnpm packages:check` passes on both packages; the template's app builds with and without the option
- The guide says what the vault does not protect, as plainly as what it does

**Not here:** moving an existing app onto it.

**Done so far (0.148.0), in the branch that built it:** the versions and changelog sections of `@sovereignfs/pwa` 0.4.0 and `@sovereignfs/ui`
0.111.0, the package's README, and `docs/building-an-app.md`. **Still to do:** core's guide for apps with `--encryption`, the template's
option (after 22.6), and `pnpm packages:check` on a built tree when the packages are released.
