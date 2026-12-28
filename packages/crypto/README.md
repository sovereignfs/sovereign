# @sovereignfs/crypto

Encryption for Sovereign's accounts and the apps that use them, by
[RFC 0005](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0005-end-to-end-encryption.md).

> **Nobody outside has reviewed or audited this yet.** Until that is done a stored format may still change, and a minor
> version may break ([changelog](CHANGELOG.md)). Do not trust it with what must not be read.

| Import   | Runs on | What                                                                                                 |
| -------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `/web`   | Browser | Keys from a password, a passkey or a recovery kit; opening them; an app's key handed over; documents |
| `/vault` | Server  | The database side: the locked keys of an account, checked and stored, never opened                   |
| `.`      | Server  | Field encryption: a server's own secrets, such as an SMTP password, under a key from the environment |

**An app that signs people in through a server that holds accounts does not need this package:**
[`@sovereignfs/sdk`](https://www.npmjs.com/package/@sovereignfs/sdk) has the app's side. This one is for the server that holds them, and its pages.

## Field encryption: `@sovereignfs/crypto`

The secrets an app stores in its database (an SMTP password, a TOTP secret) are encrypted with a key from the
environment, with **AES-256-GCM** and a **key ring** that makes rotation a routine change.

```ts
import { defineConfig } from '@sovereignfs/config';
import {
  fieldEncryptionVariables,
  isDecryptionError,
  resolveFieldEncryption,
} from '@sovereignfs/crypto';

const config = defineConfig({ prefix: 'SV', variables: { ...fieldEncryptionVariables } });
const cipher = resolveFieldEncryption(config.load(), { prefix: 'SV', required: true });

const stored = cipher.encrypt(smtpPassword, 'settings.smtp_password');
// sv1:k2:<iv>:<ciphertext>:<tag>

try {
  const { value, upgraded } = cipher.open(stored, 'settings.smtp_password');
  if (upgraded) await save(upgraded); // written under an older key: rewrite it under the current one
} catch (error) {
  if (!isDecryptionError(error)) throw error;
  // this value is unreadable (error.reason says why); degrade this value, not the whole page
}
```

## The key ring

`SV_FIELD_ENCRYPTION_KEYS` (or `SV_FIELD_ENCRYPTION_KEYS_FILE`) is comma-separated `id:key`
entries, **newest first**. A key is 32 random bytes, base64 or base64url:

```bash
echo "k1:$(openssl rand -base64 32)"
```

New values are encrypted with the first entry; any entry decrypts. To **rotate**, put a new entry
in front and keep the old ones for as long as stored values still name them:

```
SV_FIELD_ENCRYPTION_KEYS=k2:<new key>,k1:<old key>
```

Values written under `k1` still decrypt, and `open` returns an `upgraded` envelope for each, so
the rotation finishes itself as values are read. `isCurrent(envelope)` tells which values are
still under an old key, for a sweep that does not wait for reads. Drop `k1` from the ring only
when none remain; a value that still names it then fails with `unknown-key`.

Problems with the ring are reported at start-up, each by entry position, none showing a key.
A ring that is set but wrong is an error even where none is required, so a typo never turns
encryption off.

## What it guarantees

- **Authenticated.** An altered value, or one opened with the wrong key or context, does not
  decrypt. `DecryptionError.reason` is `malformed`, `unknown-key` or `authentication-failed`;
  nothing in it shows a value or a key.
- **Bound to its context.** `context` (`settings.smtp_password`, or table, column and row id) is
  authenticated with the value, so a ciphertext copied into another field or row does not open
  there. A bad context (empty, over 256 characters) throws a `TypeError`: a mistake in the
  caller, not a value that failed.
- **A fresh random 96-bit IV for every value.** One key stays safe for about 2^32 values with
  random IVs, far beyond a settings table. This is for secrets, not bulk data.
- **No plaintext fallback.** Nothing here ever returns, logs or stores a value it could not
  encrypt.

## Envelope

`sv1:<key id>:<iv>:<ciphertext>:<tag>`, base64url fields, so a later format can be told apart
and read beside this one. The key id and the context are both part of the authenticated data.

## In a browser: `@sovereignfs/crypto/web`

What runs in a browser, and unchanged in Node, for encryption the server cannot read
([core-app §5](https://github.com/sovereignfs/sovereign/blob/main/docs/specs/core-app.md)). It imports nothing of Node, and a test holds it to
that. It begins with the password derivation of RFC 0005 §1.1:

```ts
import { derivePassword, deriveUnlockKey } from '@sovereignfs/crypto/web';

const { signIn, secret } = await derivePassword({ password, address, instanceId });
// send `signIn` where the password used to go; after signing in, with the vault's salt:
const unlock = await deriveUnlockKey(secret, vaultSalt);
```

- One Argon2id run gives a secret, held only as a WebCrypto key that cannot be exported. From it
  HKDF makes the **sign-in value** (`svp1.` and 43 base64url characters) and, later, the
  **unlock key** (AES-256-GCM, also not exportable).
- `isSignInValue` is the shape check the server makes, exported from both entry points.
- WebCrypto needs a secure context: https, or `localhost`.

### Argon2id: libsodium

WebCrypto has no Argon2id. No implementation for a browser was found to be fully audited, so the
choice was made with the goal owner (2026-11-16) on what each audit actually covered:

| Implementation                                    | Audit                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **libsodium** (`libsodium-wrappers-sumo`), chosen | The C library, v1.0.12, by Cryptography Engineering in 2017, with password hashing in scope; Argon2id arrived in 1.0.13 and was reviewed as a diff, with no new findings. The WebAssembly build that runs here was not in scope ([report](https://www.privateinternetaccess.com/blog/2017/08/libsodium-v1-0-12-and-v1-0-13-security-assessment/)) |
| noble-hashes                                      | Cure53, v1.0.0, 2022, which excluded `argon2` ([README](https://jsr.io/@noble/hashes)). Pure JavaScript, so no WebAssembly, but about five times slower than native, which helps someone guessing                                                                                                                                                 |
| hash-wasm                                         | None found                                                                                                                                                                                                                                                                                                                                        |

- Only the **sumo** build has `crypto_pwhash`; the standard one does not.
- libsodium fixes **one lane** (RFC 0005 asks for one) and a **16-byte salt**, so the salt is the
  first 16 bytes of the RFC's SHA-256.
- It is **WebAssembly**, compiled from bytes inside the package and never fetched, so a page that
  derives needs `'wasm-unsafe-eval'` in `script-src` (core-app §5.2). It is loaded only when a
  derivation is first asked for.
- libsodium copies the password into its own memory and frees it without overwriting it. This code
  overwrites the copies it holds; libsodium's own heap is outside its reach.

### Checking it

- **RFC 9106's own Argon2id vector** (§5.3) uses four lanes, a secret and associated data, which
  libsodium does not take, so it is checked against noble-hashes instead, in the tests.
- **Vectors** in `src/web/__tests__/password-vectors.json` are made by noble-hashes (SHA-256,
  Argon2id, HKDF) and none of this package's code: `pnpm --filter @sovereignfs/crypto vectors`. The
  tests compare this package against them, and run both Argon2ids on random inputs.
- **In a browser**, the timing page checks libsodium against the same vectors before it times
  anything, and, where it has `crypto.subtle` (on `localhost` or over https), runs **browser checks**:
  the derivation's vectors, RFC 9180's HPKE vector, and round trips of the records, the kit and
  the content, with their refusals. The Node tests run in CI; the browser checks are run by opening
  the page. All of them held in Chromium 156 on the development Mac.

### HPKE: written here, over WebCrypto

Sealing a key to a person is HPKE (RFC 9180), base mode, DHKEM(X25519, HKDF-SHA256), HKDF-SHA256,
AES-256-GCM. No audited HPKE for a browser was found: `@hpke/core` (hpke-js) has no published audit
and had a critical nonce-reuse flaw before 1.7.5 (CVE-2025-64767), and noble has no HPKE. So it is
written here over WebCrypto, from RFC 9180 §4 and §5, in about a hundred lines:

- Only single-shot `seal` and `open`: a fresh ephemeral key and sequence number 0 each time, so
  there is no context to keep and no counter to get wrong.
- It meets RFC 9180's printed vector (A.1.1, which uses AES-128-GCM; the AEAD is a parameter
  inside, for that vector only), and agrees both ways with `@hpke/core` on AES-256-GCM, for which
  RFC 9180 prints no X25519 vector. `@hpke/core` is a test dependency only.
- The recipient's private key stays a WebCrypto key that cannot be exported. The X25519 output and
  the secrets made from it are bytes in this code while it runs, and are overwritten before it
  returns.

### Records

Every key RFC 0005 stores is a small JSON record that names its suite (`{ "suite": 1, … }`), and
every encryption is bound to whose it is and what it is for: an account key's ways in, an app key,
an app's two key pairs, the account's signing key, a document key sealed to a reader and signed by
who shared it, and an escrow wrap. What binds them (associated data, HPKE `info`, signed messages)
is `encodeFields`: a label first, then each field's length and bytes, so a byte cannot move from a
person's `sub` into an app's client id and read the same.

### Documents and files

`encryptContent` and `decryptContent` work on streams, 64 KiB at a time (RFC 0005 §1.3): a fresh key
for each blob from 32 random bytes in its header, the header (with the document's id and version)
authenticated with every chunk, and the last chunk marked. A blob read under another id or version,
cut short (even at a chunk's edge), lengthened, reordered or changed in any byte does not open. A
reader is given each chunk once it is authenticated, before the end: only a stream that ends
without an error is the whole document. `encryptBytes` does the same for a small value, such as a
file's name and type.

### The vault and remembered keys

`Vault` describes, as types, the records a vault holds; core's vault and an app's own
(`@sovereignfs/crypto/vault`) each store exactly those, in the same columns, so the
same records live in either (a test moves one's rows into the other and opens them). `rememberKey` is how an app's page notices a changed
signing key: it remembers the first key it sees for a person, and calls a different one `changed`,
storing nothing, until the person using the page accepts it.

**Unlocking** (`unlock.ts`) is one routine for both hosts: set up at the first sign-in, open with a
password (or a passphrase, `derivePassphrase`, kept as the password's way in), a passkey or the kit,
keep the key for the session, and open an app's key (`openAppKey`). Each host passes in the calls to
its own server; core's pages and `localVault` in `@sovereignfs/sdk/keys` both use it.

### The pages of whatever holds the account

What core's pages do with keys is here, so that another server that holds accounts does the same with
the same code. Core's own files pass in core's server actions and its instance id, and nothing more.

- **`accountPages({ actions, store, instanceId })`** is what the forms call: after a password, a second
  step or a passkey was accepted, around a change of password, for the recovery kit, for release, and at
  signing out. None of it ever stops the form that called it.
- **Key release** (RFC 0005 §4, steps 2 to 4): `readReleaseRequest` says what an address asks for,
  `mayRelease` whether the app may be answered there, given the host's own record of the app, and
  `releaseToApp` makes or opens the app key, seals it to the asking page and signs it. The app's half is
  `openRelease`, which `@sovereignfs/sdk/keys` calls.
- **Passkeys that unlock**: `prfExtension`, `prfOutput`, `prfEnabled` and `localPasskeyCeremony`.

**Another id for a person in each app.** A host may know a person to each app by another id (OpenID
Connect's pairwise subjects), so that two apps cannot tell that they know the same person. An account's
one signing key would tell them. So `openApp`, and a release request's `knownAs`, take the person's id in
that app: the app's records are bound to it, and signed with a signing key the account has for that app
alone, made with the app key and kept beside it (`signer`). `knownAs` comes from the host's own server,
never from an address. A host decides once: keys made one way are refused the other way, since falling
back would show an app what it is not to know. Core gives every app the account's own id, and passes none.

## An app's own vault: `@sovereignfs/crypto/vault`

Server-only. `AppVault` keeps the same records as core's vault on an app's own database, for an app
that runs with no core (sdk §9.5): its tables come from `vaultMigrations(family)` and are recorded
apart from the app's migrations (`VAULT_MIGRATIONS_TABLE`). It needs only `run` and `transaction`,
which `@sovereignfs/database` has, so the SDK bundles it with no database driver. Its vault id is
made once and refused, never remade, when accounts exist without it (`VaultIdLost`). The checks a
vault makes before it stores anything (`checkRecord`, `checkWayIn`, …) are shared with core's.

- **Passkeys**, for a host that has them: `new AppVault(db, { passkeys })`, where `passkeys(sub, on)`
  answers the credential ids the account has now. A passkey's way in is kept only for one of those and
  given back only while it is one, so a passkey removed by any route opens nothing. Without the option it
  is refused, as before.
- **Public keys**: `myKeys` and `personKeys` give a person's keys for an app as core's API does, by the same
  `publicKeysOf`, with `knownAs` where the app knows the person by another id.
- **Its second migration**, `0001_app_signer`, adds one empty column to `sv_key_apps`. A host that applies
  the SQL with a tool of its own applies it before running this version.

### What "cannot be exported" means

Keys are held as WebCrypto keys that cannot be exported, and a key's bytes exist only inside the
call that needs them, overwritten before it returns. That stops a key object being copied out of the
page. It does **not** stop a script running on the page: whatever can use a key can decrypt what it
wraps, and so recover the bytes, and `unwrapKey` lets its caller choose `extractable`. A test holds
this property, so that no document claims more: cross-site scripting in an app gets that app's keys
while the page is open, and not another app's.

### The cost

The derivation is **19 MiB and 3 passes** (`PASSWORD_DERIVATION`, version 1). It was fixed by timing
it on a real phone, by RFC 0005 §1.4's rule: about one second on an ordinary phone, two at most on a
slow one, memory lowered before passes, never below 19 MiB and 2 passes. RFC 0005 started at 64 MiB,
which took 3.4 s on an iPhone 15 Pro; 19 MiB and 3 passes took about one second there. A slower phone
may take up to about two.

```bash
pnpm --filter @sovereignfs/crypto timing
```

prints an address to open on a phone on the same network. The page times Argon2id alone, which
works over plain http; the rest of a derivation costs well under a millisecond.

| Device                                   | Browser          | 64 MiB · 3 | 48 MiB · 3 | 32 MiB · 3 | 19 MiB · 3 | 19 MiB · 2 |
| ---------------------------------------- | ---------------- | ---------- | ---------- | ---------- | ---------- | ---------- |
| The development Mac (8 cores), for scale | Chromium 156     | 120 ms     | 90 ms      | 60 ms      | 37 ms      | 26 ms      |
| iPhone 15 Pro (4 cores), ordinary        | Safari, iOS 18.7 | 3401 ms    | 2575 ms    | 1738 ms    | 1027 ms    | 678 ms     |
| A slow phone                             | not yet measured |            |            |            |            |            |
