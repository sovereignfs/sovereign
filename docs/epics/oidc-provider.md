# Epic 6: OIDC Provider

> Core as a sign-in server for any application: OpenID Connect flows, scopes
> and claims, consent, logout and token revocation.

## Status

✅ Complete

## Overview

Built on `@better-auth/oauth-provider`. Clients are registered by operators
only (epic 7). Any standards-compliant OIDC application must be able to sign
people in through core without knowing anything about Sovereign.

## Related

- [docs/specs/core-app.md](../specs/core-app.md) — §3.6

## Tasks

#### ✅ 6.1 — Provider, flows, scopes and claims

**Goal:** Registered clients can sign people in with the authorization code
flow and receive exactly the claims their scopes allow.

**Deliverables:**

- better-auth's JWT plugin with `issuer` set to the instance URL, so
  `/.well-known/openid-configuration` and `/.well-known/oauth-authorization-server`
  are served at the root (a route handler delegates to
  `auth.api.getOpenIdConfig()`); endpoints stay under `/api/auth`; ID tokens
  signed with EdDSA; signing keys rotate every 90 days with a 30-day grace
  period
- `@better-auth/oauth-provider` configured as in research 0001: `grantTypes`
  limited to `authorization_code` and `refresh_token`; PKCE `S256` required for
  every client; refresh tokens on `offline_access`; no dynamic registration;
  `storeClientSecret: 'hashed'`; exact matching of redirect URIs
- Scopes and claims from spec §3.6.2: `openid`, `profile`, `email`, `roles`,
  `directory`, `offline_access`; `customIdTokenClaims` and
  `customUserInfoClaims` emit `name`, `picture`, `email`, `email_verified`,
  `locale`, `zoneinfo` and `roles` (only when the scope was granted) in both the
  ID token and userinfo
- Token lifetimes per spec §3.6.1: access 15 minutes, ID 1 hour, refresh 30
  days from last use
- Refresh tokens rotated on every use; reuse of a rotated token is refused and
  removes every refresh and access token the client holds for that account
- Regression tests for each behaviour verified in research 0001

**Dependencies:** 4.1, 5.1

**Spec reference:** §3.6.1, §3.6.2

**Review checklist:**

- An off-the-shelf OIDC relying party configured with only the instance URL
  completes sign-in against core
- A client receives no claim outside its allowed and granted scopes, and
  `roles` only when it is trusted and the scope was granted
- An implicit, password or client-credentials grant request is refused
- Authorize without a `code_challenge` is refused for confidential and public
  clients
- Presenting an already-used refresh token is refused and the client's other
  tokens for that account stop working
- The discovery `issuer`, every ID token `iss` and the JWKS agree

**Not here:** the consent page (6.2), the end-session and revocation work (6.3),
the client registry and its Console page (7.1, 8.6), the Directory API's resource
(10.2), and CORS for single-page apps. Clients are registered meanwhile through
the provider's own server API.

#### ✅ 6.2 — Consent

**Goal:** People decide what untrusted clients may know, once, and can change
their mind.

**Deliverables:**

- The trusted flag; untrusted by default
- A consent screen listing the requested scopes, built from `@sovereignfs/ui`
- Consent remembered per account, client and set of scopes; asked again when a
  client requests a new scope
- `roles` only for trusted clients

**Dependencies:** 6.1

**Spec reference:** §3.6.4

**Review checklist:**

- An untrusted client shows consent once, then not again for the same scopes
- A trusted client never shows consent
- An untrusted client requesting `roles` does not receive it

**Not here:** the Console control for the trusted flag (the Apps task in the
Console epic), the list of apps a person has allowed and removing their access
(9.4 and 6.3), and CORS for single-page apps.

#### ✅ 6.3 — Logout and revocation

**Goal:** Signing out, deactivation, deletion and removed access all end a
client's access, and clients are told when a session ends.

**Deliverables:**

- End-session endpoint (RP-initiated logout) honouring only registered
  post-logout redirect URIs
- Back-channel logout: clients with a back-channel logout URI receive a signed
  logout token (with `sub` and `sid`) when a person's session ends; `sid` in
  the ID token for clients with end-session or a back-channel URI
- **One revocation routine** used by deactivation, deletion and "Remove
  access", written against the generated Drizzle schema (not raw table names):
  it revokes every access token and refresh token for the account (or for the
  account and one client), including `offline_access` refresh tokens, which
  ending a session leaves alone. Deactivation and deletion also end the
  sessions in the same operation
- Core's own endpoints (userinfo, token, introspection) stop accepting revoked
  tokens
- Deleting the consent through the plugin is never exposed directly; the
  identity pages call our routine, which deletes the consent and revokes the
  client's tokens together

**Dependencies:** 6.2, 4.7

**Spec reference:** §3.3.6, §3.6.3, §3.6.4, §3.6.5

**Review checklist:**

- After deactivation, a refresh token (with and without `offline_access`), an
  access token and a userinfo call for the account are all rejected
- After "Remove access", the client's refresh token is rejected and the next
  sign-in asks for consent again
- Signing out of core posts a logout token to a registered back-channel URI
  and revokes that session's access tokens
- An end-session request to an unregistered post-logout redirect URI does not
  redirect there
- The routine behaves the same on sqld, PostgreSQL and a SQLite file

**Not here:** the Connected apps page that calls Remove access (9.4), account
deletion, which will call the same revocation routine (8.2, 9.5), the Console
control for the back-channel address and end-session switch (8.6), and CORS for
single-page apps.

#### ✅ 6.4 — Logout notices that arrive

**Goal:** An app that missed a back-channel logout notice is told again, and every notice comes from one sender.

**Deliverables:**

- notices kept in `logout_notices` and sent again with backoff after a failure that may be temporary, for a day; the spec's "sent
  once" changed
- one sender: the back-channel address kept in core's metadata, moved there at start-up (`moveBackchannelAddresses`), so the provider
  sends nothing; sign-out, deactivation and deletion all write notices that `LogoutDelivery` sends

**Dependencies:** 6.3

**Spec reference:** core-app §3.6.5, §3.16; [research 0011](../research/0011-streamlining-sign-in.md) D

**Built as found (November 2026):**

- OpenID Connect Back-Channel Logout 1.0 §2.5: the provider should not send a notice again unless it suspects an earlier one failed for a
  recoverable reason (a network outage, a temporary interruption), and then after a delay; in all other cases it should not. So a
  notice is tried again only after a timeout, an app that could not be reached, or a 5xx, never after the app's `400`, and for a
  bounded time; each attempt is a new token, good for two minutes (§4).
- The provider plugin sends its own notices from its session-delete hook, to every client with its `backchannelLogoutUri` field set,
  once. Being the one sender means keeping each app's back-channel address in a field of core's own, so the plugin sends nothing and
  core queues every notice: a migration of every registered client's address, and a change to `ClientRegistry`.
- The queue can follow the account-deletion notices' (`src/accounts/deletion-delivery.ts`): a table read on every round, a lease per
  notice so two instances do not both send, and the one-minute timer core already runs.

**Review checklist:**

- An app unreachable for a minute still ends the session once it answers
- A notice is never sent for a session that is still open

#### ✅ 6.5 — Signing out of an app follows whose app it is `[parallel]`

**Goal:** Signing out of a hosted app signs the person out of core and so of every app; signing out of an external app ends that app
only.

**Deliverables:**

- a setting on each app at core, "Signing out of this app signs out of Sovereign": on for a hosted app (`sv apply`), off for an
  external app and one registered in the Console, changed under the technical settings
- with it off, end-session ends nothing of core's and returns the person to the app's registered post-logout address
- `contracts/suite.md`, the admin entry's arguments and `ClientRegistry` carry it; the migration turns it on for every existing app, which is today's behaviour, and the next `sv apply` sets
  it for each app of `suite.yml`; an app registered in the Console before keeps it on until an operator turns it off, and a new one
  starts off

**Dependencies:** 17.1

**Spec reference:** core-app §3.6.5, §3.7.1; RFC 0007 §4

**Review checklist:**

- An external app's end-session leaves core's session and every other app signed in
- A hosted app's end-session ends core's session and sends every other app's logout notice

**Built (November 2026):** the setting is `signOutOfCore`, on unless set off and stored only when off (`keepCoreSession` in core's
metadata for the app), so existing apps need no migration. Core answers end-session itself only for a hint it signed, for an app with
the setting off (`src/oauth/app-only-sign-out.ts`); everything else stays the provider's. `sv apply` sends `--keep-core-session` for an
external app only to core 0.119.0 or later.

#### 🚧 6.6 — How a person signed in, in the token `[parallel]`

**Goal:** An app can tell how someone signed in and ask for a stronger sign-in.

**Deliverables:**

- `amr` (RFC 8176: `pwd` for the password, `otp` added for the second step's code or a backup code, `hwk` and `user` for a passkey, `mfa` when two were used) and `acr` (`"1"` one factor, `"2"` two or a passkey, `"0"` a session opened another way, such as an emailed link) in ID tokens and userinfo, recorded on the session when it is opened, unchanged by unlocking it (core-app §3.6.2)
- `given_name` and `family_name` removed from `claims_supported`, which core never sends

**Dependencies:** 17.1

**Spec reference:** core-app §3.6.2; RFC 0007 §10

**Review checklist:**

- A passkey sign-in and a password with a second step give different `amr`
- The discovery document lists only claims core sends

**Parked (November 2026):** `given_name` and `family_name` are out of `claims_supported` (0.119.0). `amr` and `acr` are not possible as
designed: better-auth's provider (1.7.18) owns both, sends `acr: "0"` in every ID token, and strips them from what `customIdTokenClaims`
and the claim extensions add. Its JWT plugin takes a signer of core's only with keys kept elsewhere (`jwks.remoteUrl`). The ways on
are a change upstream, a patch of the provider kept by this repository, or core signing its own ID tokens; each is a decision for the
goal owner. 14.15 no longer waits for this.

**A fourth way (December 2026), to try before unparking it:** claims under a name of Sovereign's own (`sv_amr`), which the provider does not strip. Its claim
extensions are given the session's id, so core can look up how it was opened. An app reads them through the SDK; one that knows only the
standard names learns nothing. How a session was opened is recorded on it either way.

#### 📋 6.7 — Return addresses for native apps

**Goal:** A desktop, command-line or phone app that is not a website signs people in with core.

**Deliverables:**

- An app's kind, web (default) or native, in the Console and `sovereign-admin apps ensure`. A native app is public, with PKCE (RFC 8252)
- For a native one: `http://127.0.0.1` and `http://[::1]` on any port, a private scheme written as a reversed domain
  (`com.example.app:/callback`), and `https` links the app claims, which already work today
- Never `localhost` by name, nor a scheme on core's refused list. A native app is always asked for consent and is never trusted, since another
  app on the device can claim its scheme

**Checked ahead (December 2026):** better-auth's provider knows `native` clients and handles loopback addresses apart; only core's own check
(`clients/validate.ts`) refuses them. That a changing port is matched is to be tested, not assumed.

**Dependencies:** none

**Spec reference:** core-app §3.7.1

**Review checklist:**

- A command-line app signs in on two different ports; a web app is still refused a loopback address and a private scheme
