# RFC 0012 — A device vault: offline data an installed app keeps encrypted, opened by a passkey

|              |                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**   | Partially implemented (22.1 to 22.5 built; the device check, 22.6, and the template's option, 22.7, to come)                                                                                                        |
| **Date**     | December 2026                                                                                                                                                                                                       |
| **Author**   | Claude Code (from `kasunben`'s concept, "Passkey-Protected Offline Storage for PWAs", 2026-12-10)                                                                                                                   |
| **Scope**    | `@sovereignfs/pwa` (a new `./device-vault` entry, and `./client`); `@sovereignfs/ui` (the vault's screens); the app template (an option, later); `docs/building-an-app.md`                                          |
| **Research** | [0012](../research/0012-biometric-lock.md) (what devices did with passkeys, PRF and a tap), read with [RFC 0005](0005-end-to-end-encryption.md) §1.2 and [RFC 0006](0006-sessions-across-apps-and-a-lock.md) part B |
| **Tasks**    | [22.1 to 22.7](../epics/device-vault.md)                                                                                                                                                                            |

## Summary

An installed app can keep a person's data on their device, in IndexedDB, so that it works with no network. Today that data is
readable by anyone who can open the app on an unlocked phone, or read the browser's storage files. The **device vault** keeps it
encrypted at rest and opens it with the person's passkey: Face ID, Touch ID, a fingerprint or the device's PIN. It needs no server and
works in airplane mode.

1. **`@sovereignfs/pwa/device-vault`**, a new entry of the published package, with no React and no dependency: a random secret for the
   vault that is kept only encrypted; one copy for each passkey (opened with the WebAuthn PRF extension's output) and one for a recovery
   passphrase; encrypted records in IndexedDB; and a lock.
2. **`@sovereignfs/pwa/client`** gains `useDeviceVault` and `DeviceVaultGate`, which shows setup or unlock until the vault is open.
3. **`@sovereignfs/ui`** gains the screens: setup, unlock, and a control for passkeys, the passphrase and locking.
4. **The app template** may offer it, after it has been seen on devices (§9).

Each app has a vault of its own on each device. The vault never holds, derives or is wrapped by the account key of RFC 0005, and it
changes nothing in core.

## Motivation

Working offline means keeping the person's data on the device. The service worker rightly keeps nothing of a person
(`packages/pwa/src/worker.ts`), so an app that does this writes to IndexedDB from the page, in the clear. What protects it today is
the phone's lock screen, and nothing once the phone is open to someone else or the storage is copied out of a backup.

Core already has two things that sound like this and are not:

- **[RFC 0005](0005-end-to-end-encryption.md)** keeps what _the server_ holds unreadable to the server. Its keys come from core,
  need the network at sign-in, and are the same on every device.
- **[RFC 0006](0006-sessions-across-apps-and-a-lock.md) part B** locks _a session at core_: the server keeps the times, and a locked
  session is given nothing. It cannot work with no network, and it does not touch data already on the device.

Neither protects what is on the device while the server cannot be reached. That is this RFC.

## Current state

- `@sovereignfs/pwa` makes the manifest, the worker (an allow-list of what is the same for everyone) and, in `./client`, the update
  notice and Web Push. It has no peer but `@sovereignfs/ui` and React, and no runtime dependency.
- `@sovereignfs/crypto` has everything RFC 0005 needs, including passkey wraps (HKDF over the PRF output) and Argon2id from libsodium's WebAssembly build. It is **private** and is bundled into
  `@sovereignfs/sdk`; a published package cannot depend on it, and `@sovereignfs/pwa` is built with `tsc`, not bundled.
- RFC 0005's passkey wrap takes **one PRF input per instance**, because core's sign-in is discoverable and WebAuthn takes an input
  per credential only when the credentials are listed (§1.2). The device vault always knows its credentials, so it can list them and
  give each its own input.
- Research 0012 ran the lock's path on devices (below): a tap on a button reaches Face ID or Touch ID and a passkey gives PRF output
  on desktop Chrome and an iPhone's Safari tab; a passkey made in the page on the iPhone gave **no** output; a prompt with no tap is
  possible, not dependable; an installed app on either platform was not seen.

## Design

### 1. How it relates to what is there

|                   | RFC 0005's vault                         | RFC 0006's lock                                  | The device vault                                 |
| ----------------- | ---------------------------------------- | ------------------------------------------------ | ------------------------------------------------ |
| What it protects  | What the server stores                   | A session at core, and apps' through it          | What one app keeps on one device                 |
| Who decides       | The browser holds keys; core gives wraps | The server, from stored times                    | The browser alone                                |
| Needs the network | At sign-in                               | Yes                                              | Never                                            |
| Its key           | The account key, the same everywhere     | None                                             | A random secret made for this app on this device |
| Opened by         | Password, passkey, recovery kit          | A passkey checked by the server, or the password | A passkey's PRF output, or a recovery passphrase |

- **The three are independent.** The device vault's key is not derived from the account key and does not wrap it, so it opens with
  core unreachable and in an app with no core. Nothing syncs between devices: a second device has a vault of its own, which is
  also why a vault is never "restored" from core.
- **An app may join them by calling `lock()`**: when its session is locked or ended, it locks the vault. The vault's own idle lock
  is separate because, offline, the server's times cannot be read.
- **An export (RFC 0008) cannot read it.** What an app exports from its vault it exports unlocked; core never has the ciphertext.

### 2. Keys and formats

```
  passkey, user verified                                passphrase (NFKC)
  prf.evalByCredential[credentialId] = prfSalt                   │
          │ 32 bytes of PRF output                               │ PBKDF2-HMAC-SHA-256,
          ▼                                                      │ 600 000, 16-byte salt
  HKDF-SHA-256, info = "sovereign/1/device-vault/passkey"        │
          │                                                      │
          ▼                                                      ▼
  wrapping key, AES-GCM-256                            wrapping key, AES-GCM-256
          │ encrypts                                             │ encrypts
          ▼                                                      ▼
  copy of the root for this credential                 copy of the root for the passphrase
          └──────────────────────────┬───────────────────────────┘
                                     ▼
       the root secret: 32 random bytes, opened as an HKDF key that cannot be exported,
       in memory only
                                     │ HKDF-SHA-256, salt = vaultId
                     ┌───────────────┴────────────────┐
                     ▼                                ▼
          records key, AES-GCM-256           record-id key, HMAC-SHA-256
                     ▼
          encrypted records in IndexedDB
```

- **The root secret** is 32 random bytes, made once when the vault is made and kept only encrypted, one copy for each way in. Opened, it
  is imported as an HKDF key that cannot be exported (`unwrapKey('raw', …, 'HKDF', false, ['deriveKey'])`), and the two working keys are
  derived from it, each also non-extractable, with `vaultId` as the HKDF salt: the **records key** (AES-256-GCM, `info`
  `sovereign/1/device-vault/records`) and the **record-id key** (HMAC-SHA-256, `…/record-id`). It is RFC 0005's "one secret into
  several", and the shape WebCrypto allows: an AES-GCM key cannot be the base of a derivation, and an HKDF key imported as extractable is
  refused, so a key made to derive from cannot be wrapped as a key. Adding a way in, removing one or changing the passphrase
  re-encrypts these 32 bytes and never a record.
- **A wrapping key is made for each unlock and dropped at once.** PRF output and passphrase bytes stay in local variables and are
  overwritten after use, as far as JavaScript allows. Nothing is logged: no key, PRF output, passphrase or plaintext, in any message.
- **A copy of the root is its bytes encrypted with AES-256-GCM** (`encrypt`, not AES-KW; a change from the concept). AES-KW takes no
  associated data, so a wrap could be moved to another vault or another credential and still open. With GCM its context is bound:
  associated data is the label
  `sovereign/1/device-vault/wrap`, then each of `vaultId`, the wrap's kind (`passkey` or `passphrase`) and the credential id, each
  as its length in four bytes big-endian and its bytes (RFC 0005 §1.2's encoding). The IV is 96 random bits, made for each wrap.
- **A record** is `{ id, iv, ct, v }`: AES-256-GCM under the records key, a new random 96-bit IV for each write, associated data the label
  `sovereign/1/device-vault/record`, `vaultId`, the store name and the id. Records are JSON; the plaintext is `{ "k": key, "v": value }`.
- **A record's id is a keyed hash of its key** (a change from the concept, and the one decision in this RFC that cannot be undone by
  a later version, so it is asked under Open questions): `base64url(HMAC-SHA-256(record-id key, key))`.
  The key names an app picks (`note:2026-12-10`) say things, and a plaintext store would leak them. `keys()` reads and decrypts every
  record, which suits one person's offline data; there are no prefix reads.
- **The passphrase's wrap** is PBKDF2-HMAC-SHA-256 at 600 000 iterations (OWASP's figure for this function), a 16-byte salt and
  NFKC-normalised text, with `iterations` stored so it can rise. The minimum is 14 characters. Why PBKDF2 and not RFC 0005's Argon2id:
  Argon2id is libsodium's WebAssembly, which a published package would have to bundle, and it needs `'wasm-unsafe-eval'` in the
  content security policy of every app that turns the vault on, where the template's policy needs none today (epic 11, 11.14). What
  is given up is real: PBKDF2 is cheaper for an attacker's GPUs, so the passphrase is the weak point, and the minimum and the stored
  iteration count are what hold it. The recovery code under Open questions would remove the weakness.
- **Every format is versioned** (`version` in the meta, `v` on a record, the version in each label), and the package ships frozen test
  vectors for each, as `@sovereignfs/crypto` does.
- **Random 96-bit IVs are safe for about 2³² writes under one key** (NIST SP 800-38D). An offline store of one person's data does not
  reach it, and the versions allow a new key if one ever did.

The metadata is one plaintext record, `meta`, in the database `sovereign-device-vault:<appId>`, holding no secret:

```ts
type VaultMeta = {
  version: 1;
  vaultId: string; // random, base64url
  createdAt: number;
  rpId: string; // location.hostname when the vault was made
  passkeys: Array<{
    credentialId: string; // base64url
    label: string; // "iPhone", given when it is added
    prfSalt: string; // 32 random bytes, base64url, for this credential
    wrap: { iv: string; ct: string };
    createdAt: number;
    lastUsedAt?: number;
  }>;
  passphrase: {
    kdf: 'PBKDF2-SHA256';
    iterations: number;
    salt: string; // 16 bytes
    wrap: { iv: string; ct: string };
  };
  settings: { idleLockMs: number; backgroundLockMs: number };
};
```

- **A write that changes the meta is one IndexedDB transaction**, so a crash between re-wrapping and saving leaves the old wraps, not
  none.
- **`navigator.storage.persist()` is asked when the vault is made.** A browser may still delete a site's storage (Safari does for a
  site unused for seven days in a tab, and not for an app on the Home Screen; to confirm on devices), and the vault and its records
  go together. An app that cannot lose a person's data keeps a copy on its server; the vault never claims to be one.

### 3. Operations

**Capabilities.** `capabilities()` says whether WebAuthn and a user-verifying platform authenticator are there. Whether a passkey will
give PRF output cannot be known before one exists (Safari reports it only on use, research 0012), so there is no `likelyPrf`: the
answer is an output, or none. An iOS version floor from the user agent is advice at most (an iPad reports a Mac), and the check that
counts is the output of the passkey just made. With no platform authenticator the vault is offered with a passphrase alone.

**Making a vault.** The passphrase comes first, so a vault is recoverable before any passkey exists. The root secret is made, encrypted
for the passphrase and, when the same call asks for one, for the first passkey; then it is opened as a key that cannot be exported and
its bytes are overwritten. If the passkey step fails the vault still exists and is open, with the passphrase, and `create` says why
(`passkeyError`) instead of throwing.

**Registering a passkey.**

```ts
navigator.credentials.create({
  publicKey: {
    challenge: random(32),
    rp: { id: location.hostname, name: appName },
    user: { id: random(16), name: `${appName} device vault`, displayName: appName },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
    extensions: { prf: { eval: { first: prfSalt } } },
  },
});
```

- The challenge is made in the page and no answer is verified: nothing here proves who someone is to a server. The security is that
  the key cannot be made without the passkey's PRF output, which needs user verification.
- **If `create()` gives output, use it. If not, ask `get()` once** (one more touch), whatever `prf.enabled` says, since Safari reports
  it only on use. If `get()` gives none, the passkey is refused with its reason ("this passkey provider does not support it; use
  iCloud Keychain or Google Password Manager"), as RFC 0005 does. The passkey made stays in the person's passkey manager, which a page
  cannot delete: the words say so, and `PublicKeyCredential.signalUnknownCredential` is called where it exists.
- `rp.id` is the app's own host, so **each app on each device has its own "device vault" passkey**, apart from the person's passkey
  for core. This is a cost, accepted because the alternative, one passkey for the suite, ties every vault to the others (see Alternatives considered). If an app moves to another host its passkeys stop working and the passphrase
  opens the vault.
- Whether `residentKey` is `required` or `preferred` is for the device check: unlocking lists its credentials and needs neither.

**Unlocking.** `credentials.get` with `allowCredentials` naming every stored credential, `userVerification: 'required'`, and
`prf.evalByCredential` giving each credential its salt. The answer's credential id picks the wrap. A wrap that does not open (GCM
fails) says the vault is damaged or the credential is another's, and offers the passphrase. `lastUsedAt` is updated. With the
passphrase, the same, and then an offer of a passkey (which asks for the passphrase once more, below).

**A tap is needed.** `get()` wants user activation in Chrome and Safari cannot be relied on to allow it without one (research 0012).
`DeviceVaultGate` always shows an Unlock button. It may also try on opening or on coming back, and treats a refusal as nothing: the
button is there, and it never retries in a loop.

**Locking.** The key is dropped (every reference), the module's decrypted caches are cleared and a `locked` event is sent so the app
clears what it shows. It happens on `lock()`, after the idle time (default 5 minutes), after the page has been hidden for the
background time (default 30 seconds), and on `pagehide`. **Times are compared, not trusted to timers**: a suspended installed app
runs no timer, so on becoming visible the vault compares now with the last activity and with when the page was hidden, as RFC 0006
B2 decides for the lock. iOS may also end an installed app without a word, which locks it as well.

**Changing what opens it.** Adding a passkey, removing one and changing the passphrase **prove again**, by the passphrase typed or by a
passkey ceremony. The unlock keeps only keys that cannot be exported, so the root's 32 bytes are decrypted for that one step,
encrypted for the new way in and overwritten. The proof is asked even while the vault is open, because each of these makes a way in that
outlasts the lock and code in the page could otherwise call them (§6). The one exception is making the vault: `create` takes the first
passkey in the same call, while the root is in hand. The last way in is never removed. Because the keys live only in the page's
memory, **a full page load locks the vault**: `DeviceVaultGate` belongs in the root layout so navigation inside the app keeps it
open, and an app that loads a new document for each page asks each time (Open questions, 2).

**Erasing.** `destroy()` deletes the database: for a forgotten passphrase with no passkey left, for a shared device, for sign-out
that should forget the device, and when an account is deleted (`handleAccountDeleted`). It is not in the concept and is needed: with
no way out, a person who has lost both ways in is stuck with data they cannot read and cannot clear.

### 4. The API

`@sovereignfs/pwa/device-vault`, framework-free, reading no browser global when imported. It is a factory like the SDK's
`localVault(options)`, not module state, so two vaults and a test do not share anything:

```ts
const vault = deviceVault({ appId: 'notes', appName: 'Notes' /* , storage, credentials, rpId, environment, now */ });

vault.capabilities(): Promise<{ webauthn: boolean; platformAuthenticator: boolean }>
vault.exists(): Promise<boolean>
vault.create({ passphrase, passkey?: { label } }): Promise<{ passkeyError? }>   // the first passkey in the same call; leaves it open
vault.unlock(): Promise<void>                    // by passkey, from a tap
vault.unlockWithPassphrase(p): Promise<void>
vault.lock(): void
vault.isUnlocked(): boolean
vault.on('locked' | 'unlocked', cb): () => void
vault.listPasskeys()
vault.addPasskey(label, proof?), removePasskey(id, proof?), changePassphrase(next, proof?)
                                                 // proof: { passphrase }, or none to ask a passkey
vault.settings(), updateSettings({ idleLockMs?, backgroundLockMs? })     // never below one second
vault.put(key, value), get<T>(key), delete(key), keys()
vault.destroy(): Promise<void>
```

Every error is a `DeviceVaultError` with a `code` (`locked`, `exists`, `missing`, `unsupported`, `no-prf`, `no-passkey`, `cancelled`,
`wrong-passphrase`, `weak-passphrase`, `corrupt`, `unknown-passkey`) and a plain message that holds no secret, so a screen maps codes to
words; a data method on a locked vault throws `locked`, and so does an operation a lock came in the middle of. The storage is behind a
small interface (`VaultStorage`: IndexedDB in the browser, memory in tests), as `@sovereignfs/crypto`'s key store is.

`@sovereignfs/pwa/client` adds:

- `useDeviceVault(options)`: `state` (`checking` until the page has mounted and looked, then `unsupported`, `none`, `locked` or
  `unlocked`), what this device can do (`passkeyAvailable`, `hasPasskey`, `passkeys`), `working` and `error` (the vault's own words,
  never anything else), `offer` (set once the vault is open with no passkey, so a passkey is to be offered) and the actions;
- `<DeviceVaultGate appId appName>`, which renders setup or unlock until the vault is open and unmounts its children when it locks.
  `unsupported` is what it shows (or the app's own children) where the browser cannot keep an encrypted store, and `tryPasskeyFirst`
  asks for the passkey as soon as it finds the vault locked and says nothing if the browser refuses (off by default; the Unlock button is
  always there);
- `useDeviceVaultContext()` for what is inside the gate, and `<DeviceVaultSettings appName>`, the control wired to it.

Like the other client parts they read no browser global until mounted, and leaving the page locks the vault.

### 5. The screens

The visual parts are `@sovereignfs/ui`'s, as `PushControl` is, with the logic in `@sovereignfs/pwa/client` as `usePush` is: the rule
that reusable UI is built in the design system settles the concept's question about where they live. They take props and call
callbacks and know nothing of WebAuthn.

- **`DeviceVaultSetup`** asks for the passphrase (twice, and says why a short one is refused) and whether to open also with this
  device's passkey, and explains in plain words that there is no way to recover without a way in.
- **`DeviceVaultOffer`** is shown once the vault is open with only a passphrase, after the passphrase opened it or after a passkey the
  person asked for could not be added (it says why, there, as the vault opens). It asks for the passphrase once more and adds nothing
  without it; "Not now" goes on to the app.
- **`DeviceVaultUnlock`** is a button, "Unlock", and "Use your passphrase". It is a button because a browser lets a page ask for a
  passkey only after a tap.
- **`DeviceVaultControl`** lists passkeys (name, added, last used), adds and removes them, changes the passphrase, locks now and
  erases, asking twice. Each change asks for the passphrase again, or a passkey instead.

The words say "app" and "this device", never key, KEK or PRF. Each has stories for its states and a gallery entry. They were built from
the pattern of `PushControl`, without the wireframe step `sv-ui-design` asks for, and are to be looked at on the devices (22.6) before
anything depends on their wording.

### 6. What it protects, and what it does not

Protects against:

- someone with an unlocked phone opening the app;
- reading the browser's storage directly: a backup, a forensic copy, malware that reads files but runs nothing in the app's origin;
- a stolen device, while the thief cannot pass the device's biometric or PIN.

Does not protect against:

- code running in the app's origin while the vault is open (a script injected into a page, a malicious dependency);
- someone who knows the device's PIN, which a passkey accepts as user verification;
- a weak passphrase, which is brute-forced offline against its wrap;
- **what the app keeps outside the vault**: a copy in the Cache API, `localStorage`, an unencrypted IndexedDB store or the screen. The
  vault protects only what an app puts in it;
- what the records' sizes, number and times say, and `lastUsedAt` in the meta.

### 7. In the package

- A new `./device-vault` entry in `exports`, with `sideEffects: false` kept; no Node built-in, no React, no runtime dependency (WebCrypto
  and IndexedDB only), and nothing reads `window`, `navigator` or `indexedDB` when the module is imported, so an app that never uses
  it pays nothing.
- **The worker is unchanged.** Records are written from the page and never pass through the worker, which keeps nothing of a person;
  a test holds the worker's source to naming nothing of the vault.
- **No content security policy is added.** WebCrypto, IndexedDB and WebAuthn need no directive, so the concept's
  `VAULT_CSP_DIRECTIVES` and its `script-src 'self'` advice are dropped: the template's nonce-based policy with `'strict-dynamic'`
  stays as it is (11.14), and no app turns on `'unsafe-inline'`.
- **Tests:** the cryptography against Node's WebCrypto (round trips, wrong associated data, a changed byte, the wrong key, frozen
  vectors); the whole passphrase path; WebAuthn mocked for four cases (PRF at creation, only on `get()`, absent, and a wrong
  credential); the lock, and a data method on a locked vault; the hook and the gate in jsdom. IndexedDB is behind the interface, so
  only the storage adapter's test needs `fake-indexeddb`, added to the catalog first and a day old at least.
- **Releases:** `@sovereignfs/pwa` and `@sovereignfs/ui` each take a minor version and a changelog section, additive, so no
  `docs/upgrade.md` note; `ui`'s floor in `pwa`'s peer range is raised to the version that has the screens. The package's README and
  `docs/building-an-app.md` gain a section.

### 8. What changed from the concept

| The concept                                                         | This RFC                                                                                                    | Why                                                                                                             |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `@sovereignfs/pwa/vault`, `useVault`, `<VaultGate>`                 | `./device-vault`, `useDeviceVault`, `DeviceVaultGate`                                                       | "Vault" is core's vault (RFC 0005) and the SDK's `/vault`; chosen with the goal owner                           |
| Functions on the module                                             | `deviceVault(options)`, an instance                                                                         | No shared state; testable; the shape of `localVault`                                                            |
| A random AES-GCM key (the DEK) for records, wrapped for each way in | A random root secret, encrypted for each way in, with the records key and the record-id key derived from it | WebCrypto derives nothing from an AES-GCM key and refuses to wrap an HKDF one; the record id needs a second key |
| DEK wrapped with AES-KW                                             | AES-256-GCM with the vault, kind and credential as associated data                                          | AES-KW binds no context                                                                                         |
| Record keys in plaintext                                            | A keyed hash of the key, the key inside the ciphertext                                                      | Key names leak; undoing it later is a migration                                                                 |
| `likelyPrf`; an iOS 18.4 floor                                      | Only an output proves PRF; the floor is advice                                                              | Safari reports PRF on use; an iPad's user agent says Mac                                                        |
| PRF may be rejected after `create()`                                | `get()` is asked once first                                                                                 | Research 0012: Safari reports it only on use                                                                    |
| `VAULT_CSP_DIRECTIVES`, `script-src 'self'`                         | None                                                                                                        | Nothing here needs a directive; the template's nonce policy stays                                               |
| Screens in `@sovereignfs/pwa/client`                                | Screens in `@sovereignfs/ui`, logic in the client                                                           | The design system builds reusable UI; `PushControl` and `usePush` are the precedent                             |
| (not there)                                                         | `destroy()`                                                                                                 | A person who loses both ways in must be able to start again                                                     |
| Labels `pwa-vault/kek/v1`                                           | `sovereign/1/device-vault/…`                                                                                | One naming scheme with RFC 0005                                                                                 |
| Results in `TESTING.md`                                             | Results in this RFC                                                                                         | Where RFC 0006 and research 0012 keep device results                                                            |

### 9. What the devices showed, and what is still to see

From research 0012 (desktop Chrome 158 on macOS, an iPhone 15 Pro on iOS 18.7, a Safari tab; core's lock check, November 2026):

- a tap on a button reached the passkey, user verified, and gave **32 bytes of PRF output**, on both;
- a passkey made in the page on the iPhone gave **no** output (likely saved to another password manager than iCloud Keychain), which is
  why the passphrase is not optional and a passkey with no output is refused;
- asking with no tap worked once on each and failed or went unanswered on desktop Chrome.

**Not seen, and carried by the device check (22.6):** an installed app on an iPhone and on Android; a cold start in airplane mode;
iOS before 18.4, which the concept says lost data with PRF (not confirmed here); Android with Google Password Manager; a third-party
passkey provider's refusal and the passphrase beside it; the same passkey giving the same output on a second synced device; whether the
installed app ends in the background and locks. Nothing in §1 to §8 depends on the answers, since the passphrase always opens the vault,
but **no app turns the vault on before the check, and the template does not offer it**.

## What this does not do

- Sync between devices, or any server (a later RFC could send only encrypted keys and ciphertext, which the format allows).
- Sign-in, or an account: the vault proves nothing to anyone.
- Hardware security keys as a goal (they may work; they are not tried).
- Protection from code running in the origin while the vault is open, or encryption of the shell and the Cache API.
- Making an app's other storage safe.

## Alternatives considered

| Alternative                                                 | Why not                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Argon2id from `@sovereignfs/crypto`                         | The package is private and bundled into the SDK; libsodium's WebAssembly and `'wasm-unsafe-eval'` in every app's policy (§2) |
| Keep a non-extractable key in IndexedDB                     | No unlock per page load, but a usable key sits on the device: the thing this vault is for is not to have one                 |
| Encrypt the secret under core's account key                 | Needs core and the network, and not an app with no core: not offline-first                                                   |
| A lock over the page only                                   | Hides the screen, protects no storage                                                                                        |
| One passkey for the suite (an `rp.id` of the parent domain) | Every sibling origin could ask the passkey for its output, and a vault's loss or revocation would no longer be its app's own |
| A recovery code (RFC 0005's kit) in place of a passphrase   | Full strength, no key derivation at all, but a code to keep; asked under Open questions as the better recovery               |
| `localStorage` or the Cache API                             | Synchronous and small, and the worker keeps nothing of a person                                                              |
| A secret typed at each open                                 | The goal is a biometric or PIN, not a password to type                                                                       |

## Rollout

1. This RFC, and the epic. Built on `feat/device-vault`, beside the code.
2. The cryptography and the passphrase path (22.1), passkeys (22.2) and the lock (22.3), in `@sovereignfs/pwa`. **Built.**
3. The screens (22.4) and the client (22.5). **Built.**
4. The device check (22.6) before any app turns the vault on.
5. Release, the README and the template's option (22.7).

## Open questions

Built as written below, so a review that disagrees changes code as well as this text. Taken as the concept proposes, unless review
says otherwise: the lock after **5 minutes idle and 30 seconds hidden**, each settable in
`settings`; **passphrase-only** where there is no passkey, since an app that must refuse can read `state` and does; a **mandatory**
passphrase, since a vault with only passkeys is lost with the device's passkeys; and the **screens in `@sovereignfs/ui`** (§5).

1. **Hashed record ids?** Recommended: yes, from the first version, since changing it later migrates every vault (§2). The cost is no
   prefix reads and `keys()` decrypting every record.
2. **Is a lock at every page load acceptable?** The key lives only in memory, so a full page load, and an iOS app ended in the
   background, ask again. A key kept across loads in a `SharedWorker` would avoid it and holds a usable key outside the page.
   Recommended: no, and the gate in the root layout.
3. **A recovery passphrase or a recovery code?** The passphrase is what the concept asks for and PBKDF2 is its weak point. A code made
   like RFC 0005's kit needs no key derivation and is not guessable; it costs the person a code to keep.
4. **How often is a passkey offered?** After each passphrase unlock of a vault that has none, on a device that can make one, once for a
   page load; "Not now" is not remembered, because the vault's meta is a frozen format and holds no such flag. A person who never wants
   a passkey is asked after every page load. To settle on devices (22.6): remember it in the meta's next version, or in the app.
5. **Does `npm create @sovereignfs app` offer it?** Recommended: yes, as an option, after the device check and one real app has turned
   it on (22.7), and not before.
