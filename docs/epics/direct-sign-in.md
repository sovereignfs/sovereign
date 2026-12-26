# Epic 24: Direct sign-in

> A trusted app shows its own sign-in pages, on its own address, for core's accounts, and opens the person's key there.

## Status

⏳ In Progress

## Overview

[RFC 0014](../rfcs/0014-direct-sign-in.md), accepted on 2026-12-23.

## Related

- [docs/rfcs/0014-direct-sign-in.md](../rfcs/0014-direct-sign-in.md): the design
- [docs/specs/auth.md](../specs/auth.md): §4 (the rules), §8 (core as a way in)

## Tasks

#### ✅ 24.1 — The specification

**Goal:** What direct sign-in does is written down before it is built.

**Deliverables:**

- RFC 0014 accepted with its three questions answered; core-app §3.6 and §3.7.1, auth.md §8, the SDK's spec, the manifest's `signIn.direct`
  and the two calls in `contracts/core-api/openapi.yaml`

**Dependencies:** none

**Spec reference:** RFC 0014

**Review checklist:**

- Every rule of auth.md §4 says how it holds for a direct sign-in

**As specified (December 2026):** four calls in the contract, marked `x-planned`; the manifest field is manifest 6, with its schema left to 24.2. What changed from the
RFC on the way is at its end.

#### ✅ 24.2 — Password and second step

**Goal:** An app an operator allowed signs a person in with its own page.

**Deliverables:**

- The setting (`ClientRegistry`, the Console, `sovereign-admin apps ensure --direct-sign-in`, `sv app add`), the calls with their continuation, signing out,
  the limits, the activity record, and the session shown as the app's
- Manifest 6 (`signIn.direct`), its schema and the toolkit's question
- `directSignIn` in `@sovereignfs/auth/core`, the flows of `./client`, the SDK's calls and the fake core's side

**Dependencies:** 24.1

**Spec reference:** core-app §3.6.7; auth.md §8.3; sdk §9.10

**Review checklist:**

- One list of checks runs against core's page and the API with the same results: second step, unverified, deactivated, too many wrong passwords
- An app without the setting, an untrusted one, a public one and a browser from any origin are refused

**As built (December 2026):** four calls under `/api/v1/sign-in`, each through better-auth's own steps (`apps/core/src/direct`); the setting, its warning in the Console and in `sv app add`, and the owner's
setting for operators. One list of cases runs against core's page and the calls.

#### ✅ 24.3 — A session checked by the app's server

**Goal:** A direct session follows core's with no page moving.

**Deliverables:**

- The check call, `checkWithCore`, the minute's wait when core cannot be reached, and the template's guard on it

**Dependencies:** 24.2

**Spec reference:** RFC 0014 §6

**Review checklist:**

- A session ended at core ends in the app at the next check, and one used daily with a check every six days stays open for a month

**As built (December 2026):** `checkWithCore` in the template's session guard. While core cannot be reached the session goes on, asked about each minute, until six days have passed since core last answered.

#### ✅ 24.4 — Keys in the app's page

**Goal:** An app that uses encryption opens its key without a visit to core.

**Deliverables:**

- The vault calls, added to the contract; opening, first set-up and the recovery kit in the app's page

**Dependencies:** 24.2

**Spec reference:** core-app §5.7

**Review checklist:**

- What was encrypted after a release from core opens after a direct sign-in, and the other way round
- The calls read and write no other app's row, answer only in the five minutes, and the account key is kept nowhere

**As built (December 2026):** `directVault` in the page, and the vault's calls at core. The security review found that the vault's calls did not look at the operator's setting: an app that had just lost it could read
wrapped records for up to five minutes. They now look, as every other call does.

#### ⏳ 24.5 — The first app

**Goal:** Ledger signs people in with its own pages on a development instance.

**Deliverables:**

- A security review of 24.2 to 24.4, with its findings closed; the template's option and the guide; then Ledger, in its own repository

**Dependencies:** 24.3, 24.4

**Spec reference:** RFC 0014

**Review checklist:**

- Signing in, the second step, opening the book, signing out, and a day offline, seen on a phone

**So far (December 2026):** the review of 24.2 to 24.4, 24.6 and 24.7, the template's option and [the guide](../direct-sign-in.md) are done. Left: Ledger, in its own repository, and seeing it on a phone.

#### ✅ 24.6 — Sign-up, verification, reset and change

**Goal:** Every form of the account can be the app's.

**Deliverables:**

- The forms' calls, `direct_return` for emailed links, terms and invitations, and the kit after a reset

**Dependencies:** 24.5

**Spec reference:** RFC 0014 §5

**Review checklist:**

- Known and unknown addresses answer alike, and no link goes to an address a request named

**As built (December 2026):** built before 24.5, since Ledger needs whole pages. Emailed links lead to one address the operator registered (`signIn.directReturn`), with the token after `#`. A change of password
moves the password's way into the keys with it; after a reset the kit is asked for once.

#### ⏳ 24.7 — Passkeys

**Goal:** A passkey made at core signs in, and opens the keys, on the app's page.

**Deliverables:**

- `/.well-known/webauthn` from the apps allowed, the ceremony, and "Continue on" where a browser cannot

**Dependencies:** 24.5

**Spec reference:** RFC 0014 §5

**Review checklist:**

- Seen in Safari, Chrome and Firefox, each either working or offering the way through core

**So far (December 2026):** built, with the same touch opening the keys. The passkey's answer is checked against the one origin of the app that asked, by a step of core's own. Seen working in Chromium across two https domains.
Left: seeing it in Safari and Firefox.
