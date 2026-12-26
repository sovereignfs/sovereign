# RFC 0014 — Direct sign-in: an app's own sign-in pages on core's accounts

|               |                                                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | Accepted (2026-12-23). Partially implemented: built in core, the packages, the toolkit and the app template (24.1 to 24.4, 24.6, 24.7); the first app is still to use it (24.5)       |
| **Date**      | December 2026                                                                                                                                                                         |
| **Author**    | Claude Code (from `kasunben`'s requirement)                                                                                                                                           |
| **Scope**     | `apps/core` (a sign-in API for apps, its setting, the vault for such an app); `@sovereignfs/auth`, `@sovereignfs/sdk`, `@sovereignfs/crypto`; the manifest, `sv` and the app template |
| **Builds on** | [RFC 0005](0005-end-to-end-encryption.md) (keys), [RFC 0006](0006-sessions-across-apps-and-a-lock.md) (sessions), [RFC 0007](0007-one-sign-in.md) (one sign-in)                       |
| **Tasks**     | [Epic 24](../epics/direct-sign-in.md)                                                                                                                                                 |

## Summary

An app that an operator trusts as much as core itself may show its own sign-in pages, on its own address and in its own design, for
people whose accounts are core's. Nobody is sent to core. The app stays part of the suite: the same accounts, tokens, logout notices, Core
API and encryption.

- The app's page derives the sign-in value, as core's page does, and gives it to the app's server, which asks core over a new API.
- What comes back is an ordinary authorization code. Everything after it is unchanged.
- The app's page can also open the person's key for that app, so encryption needs no visit to core either.
- It is off for every app until an operator turns it on, and never available to a public or untrusted one.

## Motivation

An app has two ways to sign people in today: **alone**, with accounts of its own and the package's pages, or **through core**, whose
pages people are sent to. An app with an identity of its own (Ledger's redesign is the first) wants the first one's look with the second
one's accounts.

|                                    | Alone           | Through core                      | **Direct (new)**                       |
| ---------------------------------- | --------------- | --------------------------------- | -------------------------------------- |
| Whose accounts                     | The app's       | Core's                            | Core's                                 |
| Whose pages                        | The app's       | Core's                            | The app's                              |
| Leaves the app's address           | No              | Yes                               | No, but for the cases in §3            |
| Who sees the password              | The app's page  | Core's page                       | **The app's page**                     |
| Who holds the keys                 | The app's vault | Core's vault, released to the app | Core's vault, opened in the app's page |
| Already signed in from another app | No              | Yes                               | No                                     |
| Tokens, notices, Core API          | No              | Yes                               | Yes                                    |

It is not possible today. A browser's request to core's sign-in from another origin is refused, rightly, and one from the app's server
would work only by imitating a browser and holding core's session cookie. This RFC does not make either supported.

## What an operator accepts

This changes a rule: people type their password on core's pages only. Three things follow, and the setting says them.

1. **Such an app's page can take the whole account.** The password gives the unlock key, that opens the account key, and that opens every
   app's key. The app's _server_ never receives any of them, but a script on the app's page (a compromised dependency, a hole that lets
   one in) could take them all, not only the app's own. Today the same hole costs the person that one app.
2. **People learn to type their Sovereign password in more than one place**, which makes a false page easier to believe.
   [OAuth 2.0 for First-Party Applications](https://datatracker.ietf.org/doc/draft-ietf-oauth-first-party-apps/), the draft nearest to
   this, asks for one experience across apps for that reason. An identity of its own is the point here, so the page MUST say in words that
   the account is the instance's ("Sign in with your _Acme_ account"), its name read from the branding document.
3. **No single sign-on from it.** Core gets no cookie in the browser, so another app asks the person to sign in again.

## Design

### 1. Who may use it

`direct_sign_in` is a setting of a client, off by default, written only by `ClientRegistry` with `client:manage`, and refused unless the
app is confidential and trusted. The manifest asks for it (`signIn.direct`), and the operator allows it (`sv app add` asks; `sv apply` runs
`sovereign-admin apps ensure --direct-sign-in`). The Console shows it with the first point above in one sentence. Turning it off, making the app untrusted or
switching it off ends the next request at once; sessions already open go on.

### 2. The API

Called by the app's server only, with the client's secret. No CORS header is ever sent, so better-auth's origin checks stay as they are and
a browser cannot use it. It follows the draft's shapes, so an app in another language can follow the draft, but promises Sovereign's contract
(`contracts/core-api`), since the draft may still change.

`POST /api/v1/sign-in/challenge`, first with the ordinary authorization request (`scope`, `redirect_uri`, a PKCE `S256` challenge, `nonce`), the
address and the **sign-in value**:

| Answer                                                                                    | Meaning                                                                             |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `200` `authorization_code`                                                                | Signed in. The code is exchanged at the token endpoint with the verifier, as always |
| `403` `insufficient_authorization`, with `auth_session` and the `methods` the account has | A second step is needed: ask again with `auth_session` and a code                   |
| `400` `redirect_to_web`                                                                   | This sign-in belongs on core (§3): send the person through the ordinary flow        |
| `401` `access_denied`                                                                     | A wrong address or password, one answer for both                                    |
| `429` with `Retry-After`                                                                  | Too many                                                                            |

- `auth_session` is random, kept as a digest, bound to the client and the first request, good for ten minutes, and new after each answer.
- **Core's rules run where they run now.** The endpoint goes through better-auth's own sign-in and session hooks, so the second step,
  verification, deactivation and the count of wrong passwords cannot be passed round, and a password is refused as not derived.
- The session core opens is a real one, marked with the client that opened it. It is listed on the Sessions page as "Ledger, direct sign-in" and
  can be ended there. Its token is never given to the app. The device and address the app reports are shown as the app's word.
- **Limits:** 20 wrong passwords per account an hour, shared with core's own page (built), and a budget for each client. The client
  address the app reports is never what decides, and one address limit does not count for the app's server, or a busy app would lock itself out.
- Every use is an activity record of the person: signed in, from which app.

### 3. What stays on core

Core answers `redirect_to_web`, and the app's page says "Continue on _Acme_" and uses the ordinary flow, when:

- the account is the owner's or an administrator's, **unless the instance allows it** (decided below);
- terms have to be accepted again, or the account needs something the app's version does not know;
- the instance has no owner yet: the first account is never made this way.

An app MUST keep the ordinary flow working. `redirect_to_web` for a wrong password would tell whose address is an operator's, so it is said only
after a right one.

### 4. Keys, in the app's page

**Yes, the app's page can open the person's key.** It already has what core's page has: the password, and from the same derivation the
unlock key. Nothing of the cryptography changes.

1. The page derives both values with the address and `instanceId`. The sign-in value goes to the app's server; the unlock key stays, unextractable.
2. After the second step and the code exchange, the app's server asks core for the vault records with a **vault ticket** that came with the
   tokens: for this person, client and session, five minutes, a few calls.
3. The page opens the account key with the unlock key, opens or makes _this app's_ key (`openAppKey`), keeps it in the app's key store
   as a released key is kept today, and overwrites the account key. An app MUST NOT keep the account key.
4. The first time, `setUp` runs there too, and the recovery kit is shown in the app's design. It is confirmed before it counts, as on core.

`@sovereignfs/crypto/web`'s routines already take their server calls as an argument, so an app passes calls to its own server, which passes them to
core. Core lets a ticket read the person's account record and the password's way in, and read or write **only this client's** app row. It can add a way in
at first set-up and for the kit, and never remove or replace one, except through a password change (phase 2).

**The other design, not chosen:** a copy of the app's key wrapped for the unlock key, so that core never gives an app the account key's record. It
sounds safer and is not: the page still has the password and can ask for anything the password opens. It protects against an app that is careless, not one that
is compromised, and costs a record per app per way in, rewritten at every password change.

### 5. Reset, sign-up and passkeys

Phase 2 adds the rest of the forms on the same API: sign-up (registration policy, invitations and terms checked in core's hooks, as now),
verifying an address, a reset, and changing a password. Emailed links go to an address the client registered (`direct_return`), never one in a request.
Mail is still core's, with the instance's name. After a reset the old password's way in no longer opens anything, so the page asks for the kit.

Phase 3 is passkeys. A passkey belongs to core's host. Another domain may use it only where core lists that origin (`/.well-known/webauthn`, Related
Origin Requests): Chrome from 128 and Safari from 18, with at most five site names in the list. Firefox is to be checked. Where it does not work, the page offers
"Continue on _Acme_". An app on a subdomain of core's host does not get round this: core's relying party is its full host, on purpose (core-app §3.4.2).

### 6. How long a session goes unchecked, and working offline

An app's session from core is checked every hour through a hidden visit to core with `prompt=none`. In a direct sign-in the browser has no core session, so
that answers "sign in again" and the app would sign the person out. So:

- **A direct session is checked by the app's server**: `POST /api/v1/sign-in/check` with the client's secret and the core session's `sid`. The answer is live, with
  the claims as they are now, or ended. It counts as a use of the core session. No page moves.
- **How often is the app's to set** (`everySeconds`; built in `@sovereignfs/auth` 0.9.0 for both kinds). One hour is the default, six days the
  longest: core ends a session after seven days without use, and a check is a use.
- **When core cannot be reached** the session goes on, and is asked again a minute later, up to six days since the last answer.
- **Offline is not affected by any of this.** The check runs when the app's _server_ gets a request, and an offline device sends none. What a
  person can open offline is decided by the app's key store or the device vault ([RFC 0012](0012-device-vault.md)). A device offline for more than seven days finds
  its session ended when it returns: the person signs in again, and the app MUST keep what is waiting to be sent until they have.
- Logout notices still end sessions at once. The interval is only how long a _lost_ notice, a changed name or a changed role can go unseen.

### 7. In the packages

- `@sovereignfs/auth/core`: `directSignIn({ sovereign, database })`, a better-auth plugin beside `sovereignSignIn`, giving the app's server routes under
  `/api/auth/sv/direct/*` and a session exactly like the one `sovereignSignIn` makes. `needsCoreCheck` and a new `checkWithCore` choose the right check.
- `@sovereignfs/auth/client`: the flows an app's form already calls (`signInWithPassword`, `verifySecondStep`) against those routes, with the new
  outcome `continue-on-core`. **The app's pages are therefore the same in all three ways**: only what they are given differs.
- `@sovereignfs/sdk`: the calls to core and the fake core's side of them, so that an app tests it without a core.

## Security

- A direct sign-in never passes a check that core's page would make. One test runs the same list against both.
- The app's server never receives a password or a key: it sees a sign-in value, which signs in to core, in passing. It MUST NOT store or
  log one, and the package's routes do not.
- The app's sign-in pages keep core's own rules for a page that takes a password: a nonce-based policy, no script from elsewhere, and no form that sends before its page
  runs. The template ships them, and `contracts/suite.md` asks for them where `signIn.direct` is on.
- The design and the first leg get a security review before any app turns it on. Ledger holds money.

## Alternatives

- **A popup or a page of core's in the app's colours.** Nothing about trust changes, and it is right for apps by others. It is still core's page and
  address, so it does not meet the requirement.
- **The app proxies core's pages under its own address.** The same exposure as this design, with core's cookies and policy bent to fit.
- **The password grant.** Removed from OAuth 2.1, with no second step.
- **The app keeps its own accounts, linked to core's** (auth.md §8.2). Two passwords and two sets of keys.

## In order

1. The API, the setting, password and second step, the check by server, and the package's flows, with the fake core.
2. Keys in the app's page.
3. Ledger, on a development instance, after a security review.
4. Sign-up, verification, reset and change.
5. Passkeys.

## Decided

Accepted by the goal owner on 2026-12-23, with the answers this document proposed:

1. **The design**, with the three things an operator accepts.
2. **An owner or administrator signs in on core's page**, unless the instance allows otherwise, by a setting only the owner can change, off by default.
3. **Six days is the longest interval** between checks. Core's own sessions stay as they are.

## Changed while specifying it

Where this document and the specification differ, the specification is right. Seven things changed, none of them what was decided:

- **Four calls, in the contract's own form**, in place of one challenge call in the draft's: `POST /api/v1/sign-in`, `/sign-in/second-step`, `/sign-in/check` and
  `/sign-in/end`. Every failure of the Core API has one body, and the draft's answers carry a continuation inside an error. What happens is the same.
- **Signing out was missing.** The browser has no core session to send to core's sign-out, so the app's server ends it (`/sign-in/end`).
- **No vault ticket.** The person's ordinary token with the `keys` scope does it, for a direct session opened within the last five minutes. That is
  one kind of credential fewer.
- **Unlocking again is signing in again.** A page that has lost its key asks for the password; the new session takes the old one's place, so a person does not
  collect sessions.
- **Key ways after a reset.** The vault's calls could replace nothing, so someone who reset their password would have needed the kit at every sign-in. The page may now put the new password's way in in place
  of the old, only where a kit is kept.
- **Emailed links have one registered address** for each app (`directReturn`), with the token after `#`, in place of a `direct_return` in the request.
- **A passkey has a step of its own at core**, which accepts the one origin of the app that asked. better-auth's has one list of origins for every page, which would have let each allowed app's
  page answer for the others.
