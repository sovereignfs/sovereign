# Sovereign sign-in package — specification

|            |                                                                                                                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status** | Built ([epic 17](../epics/one-sign-in.md), from [RFC 0007](../rfcs/0007-one-sign-in.md) and its amendment 1) and published. Core and the app template use it. Direct sign-in (§8.3) is built ([RFC 0014](../rfcs/0014-direct-sign-in.md)) |
| **Covers** | `@sovereignfs/auth`                                                                                                                                                                                                                       |

This document is the single source of truth for what `@sovereignfs/auth` does. Where code, another document or an issue disagrees with
it, this document wins until it is changed. What core does on top of the package stays in [`core-app.md`](core-app.md); how an app is
configured is [`contracts/env.md`](../../contracts/env.md); what the SDK does is [`sdk.md`](sdk.md).

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** are used as described in RFC 2119.

---

## 1. What it is

`@sovereignfs/auth` is how core and every Sovereign app sign people in. It is core's own sign-in, the part of it that is not about
core, so that an app holds the same rules core does without copying them.

```text
better-auth (pinned)            sessions, accounts, passkeys, the second step
  ↓ configured by
@sovereignfs/auth               the rules, the session helpers, the pages' actions, core as a way in
  ↓ used by
apps/core                       + the OIDC provider, invitations, the owner and roles, logout notices, the lock
an app                          + its own data and pages
```

### 1.1 What bounds it

1. **It works with no core present** and never imports `apps/core`, as every package in this repository.
2. **It knows no particular app**, and no particular instance: what differs between them is given to it (§3).
3. **One way to do each thing.** An app that uses the package MUST NOT open a session, hash a password, or hold core's refresh token
   any other way.
4. **It is a published contract** (`docs/releasing.md`), MPL-2.0, versioned as AGENTS.md says for published packages: a patch never
   breaks, a breaking change is at least a minor with a `docs/upgrade.md` note.

## 2. Entries

| Entry        | Where it runs | What it holds                                                                                                                                                                                                                                                                               |
| ------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.`          | Anywhere      | What imports nothing and runs on a server, in a browser or on the Edge: the cookie names (rule 10), the password policy, the time zone and language checks, `safeReturnTo`                                                                                                                  |
| `./server`   | Server        | `createAuthPreset(options)` (§4); the settings resolver (§5); the session read (§6); the checks of rules 3, 6 and 7; a person's sessions; the account tables' schema for each dialect and their migrations (§10)                                                                            |
| `./next`     | Server        | The page guards (§6)                                                                                                                                                                                                                                                                        |
| `./client`   | Browser       | The browser client's plugins and fields; the sign-in value (`signInDerivation`, `saltReader`); the flows of §7.1 and their messages; the passkey sign-in with the key store's PRF hooks                                                                                                     |
| `./core`     | Server        | Core as a way in for an app (§8)                                                                                                                                                                                                                                                            |
| `./postgres` | Server        | `postgresDatabase(pool)`: an app's own PostgreSQL pool as the database of §3, the database package's own code; only this entry loads `pg`                                                                                                                                                   |
| `./database` | Server        | `openDatabase({ prefix })`: the app's database on the form `<PREFIX>_DB_DIALECT` names (a SQLite file, sqld, or PostgreSQL), read from its variables as core reads its own; `runMigrations`, `readMigrations`. The driver (`@libsql/client` or `pg`) is the app's, loaded for its form only |

A browser that imports `./server`, `./next`, `./core`, `./postgres` or `./database` MUST fail at once, as the SDK's server entry does.

## 3. What an app gives it

`createAuthPreset(options)` (`./server`) takes:

| Option          | What it is                                                                                                                                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `appName`       | What better-auth and the authenticator app call the app                                                                                                                                                                            |
| `database`      | One of the three dialects, through `@sovereignfs/database`                                                                                                                                                                         |
| `tables`        | The account tables under better-auth's model names: `accountTables(family)` (§10), or the app's own with more columns (core's)                                                                                                     |
| `settings`      | What `resolveAuthSettings(config, { prefix, appName })` gives from the app's settings (§5)                                                                                                                                         |
| `mail`          | Sending: verification, reset, account created, with `@sovereignfs/mailer`'s templates. An app with no mail set up says so before any lookup (§4, rule 9)                                                                           |
| `registration`  | Required. Who may get an account: `signUpPolicy(database, 'open' \| 'closed')` for `AUTH_SIGNUP`, or the app's own function (core's decides the owner and its invitations). Called inside the user-create hook, never from a route |
| `userFields`    | More fields on an account, beside the package's own (`timezone`, `locale`, `deactivatedAt`)                                                                                                                                        |
| `hooks`         | `beforeRequest` (first of the request checks: core's lock), `afterRequest`, `userCheck` (what else a sign-up must carry: core's terms), `userCreated`, `userUpdateCheck`, `sessionDelete` (core's logout notices)                  |
| `disabledPaths` | Routes of better-auth or of the app's plugins to switch off                                                                                                                                                                        |
| `plugins`       | More better-auth plugins, run after the package's own (the second step and passkeys)                                                                                                                                               |
| `background`    | How a send runs without making the request wait (rule 9)                                                                                                                                                                           |

The preset gives back better-auth's options; the app (or core) calls better-auth with them. Core passes its additions this way and in
no other: nothing the preset holds is overridden by an option, only added to. The salt for the sign-in value and the key store's hooks
are the browser's (`./client`, §7.2), not the preset's.

## 4. The rules it holds

Every rule core's sign-in holds is either the package's, or core's addition on top of it. The package's, and where core's spec says
each:

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | core-app       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1   | **The server never receives a password.** Every form sends the sign-in value the browser derives (`./client` `derive`), the policy is checked there, the hash function (`policedHash`) refuses anything else, and signing in with anything else is answered as a wrong password, before any lookup. **One exception, in an app only:** a password the app stored before the package is moved once, at its next sign-in, within 90 days of the move (§8.1, RFC 0007 amendment 1 A1); core has none                                                                       | §5.2           |
| 2   | better-auth's origin and CSRF checks are never switched off; requests are accepted only from the app's origin and its trusted origins                                                                                                                                                                                                                                                                                                                                                                                                                                   | §3.5, §5.2     |
| 3   | **No fresh session** (`session.freshAge: 0`): a sensitive action asks for the password again, through `confirmPassword`, which counts wrong answers (5 in 10 minutes)                                                                                                                                                                                                                                                                                                                                                                                                   | §3.2.1, §3.5   |
| 4   | **Every way of opening a session passes the second step** when it is on, and there is no "trust this device"                                                                                                                                                                                                                                                                                                                                                                                                                                                            | §3.4.1         |
| 5   | **Passkeys MUST be user-verified**, checked in the package's hooks, not left to better-auth                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | §3.4.2         |
| 6   | **Every session passes `assertMayOpenSession`** (the address verified where verification is required, the account not deactivated), the hook on creating one                                                                                                                                                                                                                                                                                                                                                                                                            | §3.3.6         |
| 7   | **Registration is decided in the user-create hook**, which every account passes through; a role or any other privilege is never taken from a request; a name, time zone and locale are checked there; a picture is never taken as input                                                                                                                                                                                                                                                                                                                                 | §3.3.1, §3.3.5 |
| 8   | **The cookie cache is off**: a session is read from the database on every request, so an ended session stops working at once                                                                                                                                                                                                                                                                                                                                                                                                                                            | §3.5           |
| 9   | **Mail is sent in the background, and its availability checked first**, so verification, resend and reset answer alike for known and unknown addresses                                                                                                                                                                                                                                                                                                                                                                                                                  | §3.3.3, §3.3.4 |
| 10  | **Cookies** are host-only and `__Host-` over https, their names decided in one place                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | §3.5           |
| 11  | **A session lasts seven days without use**, pushed back once a day while used, set explicitly                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | §3.5           |
| 12  | **Rate limits** on the authentication routes, counted in the database: by network address (better-auth's), and by account: 20 wrong passwords for one address in an hour, whichever network addresses they come from, refuse the right one too (`TOO_MANY_PASSWORDS`, 429 with `Retry-After`). The hour runs from the first wrong one and a refused try does not push it back. It is counted for an address with no account alike, a right password or a reset clears it, and a passkey is not affected. No counter in the table is cleared before its own time is over | §3.3.2, §3.5   |
| 13  | **A session is ended through better-auth's endpoints**, by its id and only for its owner, never by deleting its row; a list of sessions never carries a token                                                                                                                                                                                                                                                                                                                                                                                                           | §3.5           |
| 14  | **The browser client never follows a redirect by itself**: the forms navigate, so a callback is never requested twice with one code                                                                                                                                                                                                                                                                                                                                                                                                                                     | §3.6.1         |
| 15  | **A secret is required, with no default**: the app MUST NOT start without `AUTH_SECRET` (at least 32 characters)                                                                                                                                                                                                                                                                                                                                                                                                                                                        | §3.5           |
| 16  | **Every comparison of a key or token is timing-safe**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —              |
| 17  | **A picture is judged by its bytes**, and `users.image` is set only by uploading one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | §3.11          |

Core's additions, which stay in core and in `core-app.md`: the OIDC provider and everything of §3.6 and §3.7; invitations, the first
account as owner and the owner's guarantees (§3.2, §3.3.1, §3.10); roles, the capability matrix and `requireCapability` (§3.2);
logout notices (§3.6.5); the lock (§3.5.1); the vault, key release and escrow (§5); terms and privacy (§3.3.5, which an app MAY also pass
through the user-create hook).

## 5. Settings

Read with the app's prefix (`contracts/env.md` §2):

| Name                                               | Meaning                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `URL`                                              | The app's address; the relying party of its passkeys and the origin requests must come from                                                                     |
| `AUTH_SECRET`                                      | Required (rule 15)                                                                                                                                              |
| `AUTH_TRUSTED_ORIGINS`                             | Other origins requests may come from                                                                                                                            |
| `AUTH_LOCAL`                                       | `true` turns on the app's own accounts. Default `true` when `CORE_URL` is unset, `false` when it is set                                                         |
| `AUTH_SIGNUP`                                      | `open`, `closed` (the first account only) or `invite` (`contracts/env.md` §2); for the app's own accounts                                                       |
| `AUTH_PASSWORD_MIN_LENGTH`                         | The shortest password the app's own accounts accept: default 8, with `AUTH_PASSWORD_REQUIRE_*`, as core's (core-app §3.3.2)                                     |
| `CORE_URL`, `CORE_CLIENT_ID`, `CORE_CLIENT_SECRET` | Core as a way in (§8), all three or none                                                                                                                        |
| `CORE_DIRECT`                                      | `true` when an operator let the app show its own sign-in page for core's accounts (§8.3). Default `false`; needs `CORE_URL`, and refused with `AUTH_LOCAL=true` |

An app with neither way in (`AUTH_LOCAL=false` and no `CORE_URL`) MUST refuse to start. `AUTH_LOCAL` is a boolean of the contract,
exactly `true` or `false`; the `1` some apps read today is refused.

Core reads `URL`, `AUTH_SECRET`, `AUTH_TRUSTED_ORIGINS` and the password policy under `SV`, as it does today. It has no `AUTH_LOCAL`,
`AUTH_SIGNUP` or `CORE_URL`: its accounts are always its own, core is not an app of another core, and who may get an account is
core's registration policy (core-app §3.3.1, from the instance's settings and invitations), which it passes as the `registration`
function (§3).

## 6. Sessions

- `readSession(auth, headers, refused?)` (`./server`) gives the signed-in person and their session, or nothing. It runs the app's
  extra check, and gives nothing when the check says so: core's lock is that check, so a locked session is no session wherever the
  package reads one. `readSessionUnchecked` and `checkSession` are its two steps, for the one module of an app that decides the check
  (core's `src/auth/session.ts`); nothing else may read a session unchecked.
- `sessionGuards({ getSession, whenRefused, onPage })` (`./next`) gives `requireSignedIn` and `sendOnIfSignedIn`. `requireSignedIn(returnTo)` sends someone without a session to sign in, with `returnTo` kept, and someone the extra check refuses
  wherever the check says (core's lock page). Every signed-in page of an app calls it, or `getSession` itself; never a session read and a
  redirect by hand.
- `returnTo` is always a path on the app; anything else is replaced by `/`.
- **Who is signed in, typed:** `userOf(session.user, core?)` (`./server`) and `signedInUser(database, session)` (`./core`) give the
  SDK's `User` (sdk §9.9), the same shape for an account of the app's own and one from core. What the app keeps of the person comes
  first and core's claims fill in the rest; `sub` and `roles` come only from the session's core sign-in, its roles from the ID token
  core signed for that session (renewed with each check), never from the account or a request.
- `listSessions` and `endSession` / `endOtherSessions` work on the signed-in person's own sessions only (rule 13).
- The password policy is one function, used by the forms in the browser and by the server.

## 7. The pages

### 7.1 What there is

A page of the sign-in is three parts:

- **the form**, from `@sovereignfs/ui` (design-system §6): `SignInForm`, `SignUpForm`, `ForgotPasswordForm`, `ResetPasswordForm`,
  `TwoFactorForm`, and on the account pages `SessionsPanel` and `ChangePasswordForm`. It draws and collects, and sends nothing itself;
  links come from the app (`renderLink`);
- **the flow**, from `./client`: `signInWithPassword`, `signInWithPasskey`, `signUp` (with `signUpProblem` checked first, at once),
  `requestPasswordReset`, `resetPassword`, `verifySecondStep`, `changePassword`. Each derives the sign-in value where a password is
  given, calls better-auth's browser client, and tells the answer apart in words a person can act on (the messages are the package's,
  the same everywhere). An app's own refusal (core's: an app's sign-in request that ran out) is taken first;
- **the join**, the app's own page: it passes the app's client, its key store's hooks and its links, and decides where to go next.

The sign-in pages call better-auth from the browser, so they have no server action. What changes a person's account from a page that
is signed in (ending a session) is a server action **of the app's**, a `'use server'` file in the app that calls the package's server
functions (`listSessions`, `endSession`, `endOtherSessions`): a server action cannot be handed the app's better-auth instance and its
capability check from a package, and the rule that every action checks its own session and capability is held where the action is.
The panels take those actions as props (`ActionResult` is their answer).

Every action and route of an app's sign-in:

- reads the session itself and refuses without one, whatever the page's guard says, since a server action is a public endpoint;
- calls the app's capability check where the app has one (core's `requireCapability`);
- checks the origin (`requireSameOrigin`) when it is a route that changes something;
- answers with a result a form can show, never a thrown error a person sees.

Deleting an account asks for the password, then calls the app's deletion and ends every session; an app that cannot delete
someone (core's owner) refuses there. The panels for passkeys, the second step's setup, the profile and deleting the account, and the
account menu, follow in task 2.7.

### 7.2 The key store

An app whose people's data is encrypted gives the package its key store's hooks: after a password, a passkey or the second step is
accepted, before and after the password changes, and on signing out. Core gives its vault's (core-app §5.4); an app with no core gives
the SDK's (`AppVault`, `localVault`, sdk §9.5); an app with no encryption gives none. The package never sees a key.

## 8. Core as a way in

With `CORE_URL` set, an app signs people in through core. `./core` is a better-auth plugin built on the SDK's steps for a session the app
keeps (sdk §9.8), so the app's session is the package's and the SDK keeps only the pending sign-in and core's refresh token:

- **The addresses** are one convention for every app, the ones core already knows from the manifest: `GET /api/auth/sign-in/sovereign`
  (with `returnTo` and `prompt`: `login`, `none`, or `create` for core's sign-up) starts a sign-in, `GET /api/auth/callback/sovereign` is the redirect address, and core's notices go to
  `POST /api/sovereign/backchannel-logout` and `POST /api/sovereign/account-deleted`, plain routes of the app's that call
  `coreNotices`, since no browser makes them.
- **Signing in** is the SDK's (sdk §9.1): PKCE, state, nonce, `returnTo`, `prompt`, `max_age`, and a callback used once. It ends by
  opening the app's session for the account linked to core's `sub` (`accounts.provider_id` `sovereign`), through better-auth's adapter,
  so every hook of §4 runs (a deactivated account gets no session). A first sign-in makes the account, as one from core: registration
  is told so (`arrival.via` is `core`), and `signUpPolicy`'s `closed` applies only to the app's own sign-ups. Core must send `email`.
  A sign-in that does not work comes back to the app's sign-in page with `error` (`sovereign`, `sovereign_email`, `sovereign_refused`,
  `account_not_linked`), never a bare error.
- **Core's refresh token is the SDK's alone**, in its `TokenStore` (sdk §5.1). better-auth's account row for core holds no token, and
  better-auth never refreshes it: core rotates a refresh token on every use and takes one used twice for theft. better-auth's
  `genericOAuth` is not used.
- **What a session from core keeps** is in the plugin's table, `sv_core_sign_ins` (`coreSignInMigrations`), ended with its session:
  core's `sid`, the ID token for signing out, and when it was last checked.
- **When the person last signed in at core** is `coreSignedInAt(database, sessionId)`: the ID token's `auth_time` for the session, in
  milliseconds, or nothing for a local session or a token that does not say. An app that wants a recent sign-in before something (an export, a
  deletion) sends the person to `/api/auth/sign-in/sovereign?prompt=login` and, on their return, checks that this is within the last few minutes:
  core's claim, never the app's clock or anything a request says.
- **The session follows core's** (sdk §9.7): `needsCoreCheck` says when an hour has passed, or the time the app gives as `everySeconds`, up to
  six days, because core ends a session after seven without use and a check is a use of it. An app used offline MAY ask less often; what it
  accepts is that a changed name or role, or a logout notice that never arrived, is seen that much later. When one is due the app's guard then sends the person to
  `/api/auth/sign-in/sovereign?prompt=none`, which renews the session in place and its name from the new claims, or, on
  `login_required`, ends it.
- **Core's notices** are verified by the SDK (sdk §9.2) and remembered by their `jti` (`sv_core_notices`), so a replay ends nothing:
  a logout notice ends the app's sessions of that `sid`, or every session of that `sub` and the person's refresh token; an
  account-deleted notice runs the app's deletion before it is answered. Sessions are ended through better-auth's adapter (rule 13).
- **Signing out** of a session that came from core sends the person through core's end-session (`coreSignOutUrl`); core decides
  whether that ends core's session too (core-app §3.6.5): yes for a hosted app, no for an external one.
- **An account from core has no password**, so the routes that set up a password's second step, a passkey or a new password refuse it
  (`NO_PASSWORD_ACCOUNT`); its second step is core's. `localAccounts: false` switches every route of an own account off.
- **An address that is a local account's** is refused at a sign-in through core (`account_not_linked`) until the person links the two
  from a signed-in session (§8.2). Nothing is ever linked because two addresses match.

### 8.1 Accounts an app had before the package

RFC 0007 amendment 1 (A1 to A4, and A7 for what building it found). Built in tasks 20.5 and 20.6; nothing of it applies to core.

- **Moving the store** (`adoptAccountTables`, `./server`): run once at start-up, before the package's migrations. It renames an app's own
  better-auth tables (`user`, `session`…) onto the package's, adds the columns the package has, makes the second step's and passkeys'
  tables where there were none, records the package's first migration as run, then marks every account with a password in
  `sv_legacy_passwords` for 90 days (`LEGACY_PASSWORD_PERIOD_MS`). Each step is recorded in `sv_auth_adoption` and a stopped move goes
  on; a store made on the package is left alone. One-way.
- **Passwords stored before the package** are hashes of what the app's page sent then: the password itself, or a value of the app's own
  (Tally's). While a mark is open the app's salt document says `moving: true` (`passwordsMoving`), and after a sign-in answered as a wrong
  password the form (`signInWithPassword` with `passwordMove`) sends the address, that previous value and the sign-in value once to
  `POST /api/auth/sv/move-password` (`movePasswords`, a plugin core never adds), then signs in again. A marked account whose stored hash
  opens the previous value gets the sign-in value's hash and loses its mark; **the route opens no session**, so the second sign-in passes
  every rule of §4. A previous value that is itself a sign-in value is never taken. The answer is the same whatever happened and takes as
  long; tries are limited by asking address and by account (five an hour); `Origin` is checked; nothing it is sent is stored or
  logged. After 90 days a marked account signs in only after a reset: by mail, or by `resetLink(auth, email, baseUrl)`, which the app
  exposes through a command of its own, never a route. A reset leaves the mark, which then moves nothing.
- **Accounts from core made by `genericOAuth`** keep their `sovereign` rows (the account id is the `sub`); the migration clears their
  tokens, and gives each session of an account whose only way in is core a `sv_core_sign_ins` row to be checked at its next request.
- **A person's core `sub`** comes from `coreSubOf(database, userId)` (`./core`), the inverse of `userIdForSub`; an app keeps no copy.
- **The key secret** (`keySecrets({ database, core })`, `./server`, since an app with no core needs it for its own vault) is served at `GET /api/auth/sv/key-secret` (same-origin only, `no-store`, `401` with no session), made on the first
  ask and kept in `sv_key_secrets`, which ends with the session. Its `sub` is the core `sub` for a session that came through core, the
  app's user id for a local one.

### 8.2 Linking an account of the app's own to core

Built in task 20.7. For an app with both ways in: a person signed in to an account of the app's own links it to their Sovereign account,
so that signing in through core opens that account from then on.

- **The route** is `POST /api/auth/sv/link-sovereign` (`./core`), with the password's sign-in value and `returnTo`. It needs a session
  (`401` without one), refuses an account already linked (`400`, `ALREADY_LINKED`) and checks the password through `confirmPassword`,
  which counts wrong answers (`401` `INVALID_PASSWORD`, `429` `PASSWORD_LIMITED`). better-auth's own origin check refuses another site.
  It then sets a signed cookie, `sv_core_link`, naming the session that asked and running out after ten minutes, and answers with
  core's authorization address, asked with `prompt=login`, so the link is to whoever signs in at core now. The page goes there itself
  (`linkToSovereign`, `./client`); the browser client never follows a redirect.
- **The callback** reads the cookie once and clears it. It links only when the session it arrives with is the one that asked, before
  the time runs out: the cookie carried to another browser links nothing. A `sub` another account here already has is never moved
  (`?link=taken`), and a Sovereign account whose address is another account's here is joined to neither (`?link=address`). Otherwise
  the account gets a `sovereign` row whose account id is the `sub`, the session becomes one through core (a `sv_core_sign_ins` row,
  checked against core as any other), and the person comes back to `returnTo` with `?link=done`.
- **The page** is `LinkSovereignPanel` (`@sovereignfs/ui`), on the template's security page for an account with a password when core is
  a way in; it says what came back from `link`.
- **Implicit linking stays off.** A sign-in through core still matches only by `sub` (§9).

### 8.3 The app's own page for core's accounts (direct sign-in)

[RFC 0014](../rfcs/0014-direct-sign-in.md), epic 24. For an app that core lets sign people in directly ([core-app §3.6.7](core-app.md)):
the accounts are core's, the pages are the app's.

- **`directSignIn({ sovereign, database })`** (`./core`) is a better-auth plugin used beside `sovereignSignIn`, which stays the way for `continue-on-core`. Its routes are
  `POST /api/auth/sv/direct/sign-in` and `/second-step`, answered only to the app's own origin, with or without a cookie, ten a minute from one network address. Each asks core,
  exchanges the code, and makes a session matched by `sub`, as §8 does, with a mark that it is direct. The session is always a new one, and takes the place of the one the browser
  had, here and at core. The continuation is kept in a signed, `HttpOnly` cookie for ten minutes and is never given to the page. An app that core does not let do this (the operator
  switched it off, or core is older) is answered `continue-on-core`.
- **`GET /api/auth/sv/direct/instance`** gives the page the instance's name and its `instanceId`, so the page asks no other site for them.
- **The account's other forms** are routes beside these, each answered only to the app's own origin and limited by network address: `/options` (`GET`), `/sign-up`, `/verification` and `/verification/confirm`,
  `/reset`, `/reset/link` and `/reset/confirm`, `/password`, `/passkey` and `/passkey/answer`. `/vault` passes the page's key records to core and back, and can open none of them.
- **The pages are the same in all three ways in**: `signInWithPassword` and `verifySecondStep` (`./client`) take `directSignInClient()` in place of better-auth's client, with one
  more outcome, `continue-on-core`, for which the page offers the ordinary flow. The page derives with core's `instanceId` (the client's `readSalt`), not the app's.
  `signUp`, `requestPasswordReset`, `resetPassword` and `signInWithPasskey` take the same client; `signInWithDirectPasskey` and `changeDirectPassword` are for direct sign-in alone.
- **`emailedLink()`** reads the token of a link core emailed from after the `#` of the address, and takes it out of the address and the history at once.
- **`passkeysWork(rpId)`** says whether this page may use core's passkeys: on their domain or under it, or in a browser that reads core's list of sites. Where it says no, the page offers the way through core.
- **The page MUST say whose account it is**, with the instance's name from its branding document ("Sign in with your Acme account").
- **Checking** (`checkWithCore`) is made by the server when `needsCoreCheck` says so: `live` renews the claims, `ended` ends the session, as does an operator taking the setting from
  the app. When core cannot be reached the session goes on (`unanswered`) and is asked about a minute later, until six days have passed since the last answer. A direct session is
  never sent to core with `prompt=none`; for one that came through core's page the answer is `not-direct`, and §8 applies.
- **Signing out** ends the core session by the server's call (`endWithCore`), then the app's own. When core cannot be reached the app's session ends all the same, and the page says that core's may not have.
- **An app cannot have both** local accounts and direct sign-in: one page could not say which account a password belongs to. Start-up refuses it: `resolveWaysIn` (`<P>_CORE_DIRECT`), and the plugin itself.

How each rule of §4 holds:

| Rules         | In a direct sign-in                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1             | The app's server receives a sign-in value, never a password, passes it on, and MUST NOT keep or log it. §8.1's exception does not apply                     |
| 2, 3, 4, 6, 7 | Core's, in its own hooks: the call goes through them. An action that asks for the password again asks core, by a new direct sign-in in place of the session |
| 5             | Core's, checked at core for this app's origin alone and user-verified. They are added and removed on core's pages                                           |
| 8, 10, 11, 13 | The app's session is the app's, as in §8. Core's is ended only through `/sign-in/end`                                                                       |
| 9             | Core's, through its own calls. A known and an unknown address answer alike, and links lead only to an address an operator registered                        |
| 12            | By account at core, by network address at the app's routes, which see the browser                                                                           |
| 14            | No redirect takes place; the page navigates itself after `continue-on-core`                                                                                 |
| 15, 16, 17    | Unchanged                                                                                                                                                   |

## 9. Who a person is

- The app's own user id is the package's, for every account. An account that came through core keeps core's `sub` on its link.
- A sign-in through core is matched by `sub`, **never by email**. An email that is already a local account's is refused until the
  person links the two from a signed-in session of the local account, with the same address at both.
- An account linked to core and to nothing else has no password: the password, second-step and passkey pages say it signs in through
  core.
- An account's last way in cannot be removed.

What an app is told about a person comes from its own account row, kept current from core's claims for a linked account (§8). The
session gives it as one typed `user`: `id`, `sub` (linked accounts), `name`, `email`, `emailVerified`, `picture`, `locale`, `zoneinfo`,
`roles` (from a trusted app's `roles` claim), and `amr` once core sends it (core-app §3.6.2).

## 10. Tables and migrations

- The package ships the schema of better-auth's tables as it uses them (`users`, `sessions`, `accounts`, `verifications`,
  `rate_limits`, `two_factors`, `passkeys`) for each dialect, under the names core uses.
- **An app** runs the package's migrations at start-up with `@sovereignfs/database`'s `migrate(…, { table })`, recorded apart from its
  own, as the SDK's vault is.
- **Core** keeps its own migration history: its `users` table has columns no app has (`role` and the terms; `timezone`, `locale` and
  `deactivatedAt` are the package's, since its rules use them), and a migration that changes refuses to boot. A
  test holds core's tables to the package's schema, so the two cannot drift.
- An app that kept better-auth's tables before moves onto the package's with `adoptAccountTables` (§8.1), which renames them and adds
  what the package has; it deletes nothing.
- The package's own tables: `sv_core_sign_ins` and `sv_core_notices` (`./core`); and, from RFC 0007 amendment 1, `sv_legacy_passwords`
  (`user_id`, `until`), `sv_auth_adoption` (a move's steps), and `sv_key_secrets` (`session_id` referencing `sessions(id)` `ON DELETE CASCADE`, `secret`, `created_at`).

## 11. better-auth

- The package depends on **one exact version** of better-auth and of each of its plugins, never a range, and an app MUST NOT install
  another: a second copy would split better-auth's errors, its context and its types. The repository holds every workspace
  manifest to one exact version (`scripts/__tests__/better-auth-pin.test.ts`); an app outside it keeps the version the package names.
- A new version is taken in a release of the package, verified against populated stores of the versions before it (fixtures of a store
  made by each), never only a fresh one.

## 12. What it never does

- Receive, store or log a password, a token or a person's data in a log line.
- Hold or refresh core's refresh token.
- Match an account by email.
- Change an account's email address, or sign anyone in with an account from another service (Google, GitHub and the like). Both are
  decisions, not work still to do (core-app §3.16).
- Offer "trust this device", a session that skips the second step, or a fresh-session requirement.
- Store anything of a person in the browser beyond the session cookie and what the key store keeps.
- Decide anything of core's: roles, invitations, the lock, consent, what an app may ask core for.

## Changelog

| Date          | Change                                                                                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| November 2026 | Draft, from RFC 0007 (task 17.1)                                                                                                                                                                                              |
| November 2026 | §8.1 and rule 1's exception, from RFC 0007 amendment 1 (task 20.4); to be built                                                                                                                                               |
| November 2026 | §8.1 built but the key secret (task 20.5): `adoptAccountTables`, `movePasswords`, `passwordMove`, `resetLink`, `coreSubOf`                                                                                                    |
| November 2026 | §8.1's key secret built (task 20.6): `keySecrets`, `0002_key_secrets`; the template's `--encryption` form on the package                                                                                                      |
| November 2026 | §2: `./database`, the app's database on any of the three forms (task 13.36)                                                                                                                                                   |
| November 2026 | §8.2: linking an account of the app's own to core (task 20.7): `/sv/link-sovereign`, `linkToSovereign`, `LinkSovereignPanel`                                                                                                  |
| December 2026 | §4 rule 12: wrong passwords counted by account; §8: how often a session is checked is the app's to set, up to six days; §12: no change of address and no social sign-in, as decisions; the status, which still said not built |
| December 2026 | §8.3: direct sign-in, the app's own page for core's accounts, and how each rule of §4 holds in it (RFC 0014); specified, then built with every form of the account and passkeys                                               |
