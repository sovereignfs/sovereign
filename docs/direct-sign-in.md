# An app's own sign-in pages on core's accounts

How to give a trusted app sign-in, sign-up and password pages of its own, on its own address, while the accounts stay core's. What happens
underneath is specified in [core-app §3.6.7](specs/core-app.md) and [auth.md §8.3](specs/auth.md); why it is made this way is in
[RFC 0014](rfcs/0014-direct-sign-in.md).

## Which way in to choose

| Way in                | Whose accounts | Whose pages | For                                                                                              |
| --------------------- | -------------- | ----------- | ------------------------------------------------------------------------------------------------ |
| Standalone            | the app's      | the app's   | An app run with no core                                                                          |
| Through core          | core's         | core's      | Every app by default, and every app you do not trust as much as core itself                      |
| Direct sign-in (this) | core's         | the app's   | An app of the suite that must keep its own look from the first page, and never sends anyone away |

One build of an app does all three; the settings choose. Local accounts and direct sign-in cannot both be on: one form could not say which account a
password belongs to.

**What it costs.** The app's page is where people type the password of their whole account. Whoever controls that page (a script that gets into it, a dependency, the app's
server) could reach everything in the account, in every app, encrypted data included. That is why an operator must allow it for each app, and why the
rules below are not optional. A direct sign-in also gives no single sign-on: the person signs in again in the next app.

## Turning it on

- **A new app:** `npm create @sovereignfs app my-app -- --direct-sign-in`. The pages are in every new app; the option makes its manifest ask.
- **An app you have:** manifest 6, with `"direct": true` and, for emailed links, `"directReturn": "/sign-in/link"` in `signIn`
  ([app-manifest.md §5.5](../contracts/app-manifest.md)), and the pages below.
- **On an instance:** `sv app add` says what it allows and asks. `sv app update NAME --direct-sign-in` turns it on later, and `--core-sign-in` off. For an app
  registered by hand, it is _Direct sign-in_ in the Console, under the app's technical settings.
- Core must be 0.152.0 or later. The app is told by `<PREFIX>_CORE_DIRECT=true`.

Owners and administrators are sent to core's own page unless the owner turns on _Let operators sign in from an app's own page_ in the Console's settings. The first
account of an instance is always made on core.

## On the server

```ts
import { directSignIn, sovereignSignIn } from '@sovereignfs/auth/core';

createAuthPreset({
  // …
  localAccounts: false,
  plugins: [sovereignSignIn({ sovereign, database }), directSignIn({ sovereign, database })],
});
```

`sovereignSignIn` stays: it is the way on when core answers that a sign-in belongs on its own page. Give `createSovereign` the `redirectPath` your
manifest registers (`/api/auth/callback/sovereign`), or core refuses every sign-in.

- **Checking a session.** When `needsCoreCheck` says one is due, call `checkWithCore`; `ended` means send the person to sign in. It is every hour unless you give
  `everySeconds`, up to six days, for an app people use offline. While core cannot be reached the session goes on, for at most six days since core last answered.
- **Signing out.** Call `endWithCore` before ending the app's own session. `unreachable` means core's may still be open: say so.

## On the pages

`directSignInClient()` from `@sovereignfs/auth/client` goes where better-auth's client goes, and the flows are the ones a standalone app uses:

| Page                     | Call                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------- |
| Sign-in, second step     | `signInWithPassword`, `verifySecondStep`                                              |
| Passkey                  | `passkeysWork(rpId)` before showing the button, then `signInWithDirectPasskey`        |
| Sign-up                  | `client.options()` for who may and the password rules, then `signUp`                  |
| Where emailed links lead | `emailedLink()`, then `client.verifyEmail`, or `client.resetLink` and `resetPassword` |
| Forgotten password       | `requestPasswordReset`                                                                |
| Changing the password    | `changeDirectPassword`                                                                |

**Every one of them may answer `continue-on-core`.** Offer a link to `/api/auth/sign-in/sovereign`, and keep that flow working.

For an app that uses encryption, `directVault({ clientId })` from `@sovereignfs/sdk/local-vault` opens the person's keys in the page. Call `afterSignIn(secret)` at once after
signing in: core answers for five minutes. Show the recovery kit it may return, ask for the kit on `needs-kit` (`openWithKit`), and never say that a sign-in
failed because the keys stayed locked.

## What the pages must hold to

1. **Say whose account it is**: "Sign in with your Acme account", with the name from `client.instance()`. A person must know which password is asked for.
2. **A nonce-based `script-src`, and no script from another origin** on any page where a password is typed: no analytics, no tag manager, no widget.
3. **Send nothing before the page's own script runs.** The design system's `AuthButton` is off until then, so a browser never sends the form, password included, by itself.
4. **Never send, keep or log the password.** The server receives only the value derived from it, passes it on, and keeps and logs neither.
5. **Never put the app's secret in the page.** Only the app's server calls core.

## Passkeys

A passkey made on core works on the app's page when the app is on core's domain or under it. On another domain it works in browsers that support Related Origin Requests;
core publishes the allowed sites at `/.well-known/webauthn`. Two limits come with that:

- Browsers may read only the first five sites in the list. Core lists the oldest app first.
- The browser asks the domain the passkeys belong to. If `SV_AUTH_WEBAUTHN_RP_ID` names a parent of core's address, that parent must serve the file itself, or redirect to core's.

Where a browser cannot do it, `passkeysWork` answers false: offer the way through core. A passkey is still added and removed on core's pages.

## Checking your app

`createFakeCore()` (`@sovereignfs/sdk/testing`) answers all of it, with a second step, `continue-on-core`, an ended session and a passkey set by the test. Before
releasing, go through it by hand on an https address: sign-up with a verified address, sign-in, the second step, a wrong password, a reset with the kit, signing out, and an operator's account.
