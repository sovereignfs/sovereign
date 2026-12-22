# Upgrading

What to do when a release changes something you depend on. Newest first. A version that is not here needs nothing from you.

A breaking change adds a note here in the same change that makes it, saying what changed and what to do
([design system §4](specs/design-system.md)). This file starts with the first published release of each package, so nothing
before that is recorded.

## `@sovereignfs/ui`

### 0.114.0

Components are drawn from shadcn/ui's source, on Base UI. Names and props are the same, so most apps change nothing. Look at these:

- **A test that finds a menu by `role="dialog"`:** on a wide screen a `Menu` is now `role="menu"`, with its `aria-label`. So is a
  `UserMenu`, on a phone too. A `Menubar` is a `menubar`, and what opens its menus a `menuitem`.
- **A stylesheet that reaches into a component** (`[class*='panel']`, `[class*='button']`): the class names inside are ours to change, and
  did. A button says what it is in `data-variant` and `data-size`, a dialog in `data-size`.
- **A menu is no longer drawn where it stands in the page** but in the shell's root, as dialogs are. A stylesheet that reached it through
  an ancestor does not any more.
- **A `ConfirmDialog` is no longer a `<dialog>` element.** A test that looks for `dialog[open]`, or stands in for `showModal`, looks for
  `role="dialog"` instead and needs no stand-in. What is behind an open overlay is hidden from a screen reader, and so from `getByRole`. A
  test that presses the confirm button and then waits for a row to go must wait for the dialog to go first: the row is "gone" from `getByRole` as
  soon as the dialog opens.
- **A `Tooltip` draws its bubble only while it is shown**, in the shell's root. Its words are always in the page, hidden, as
  `role="tooltip"`. It does not open under a finger.
- **A `Checkbox` given no `id` has one made for it,** and no longer `checkbox-` with its label. Give it an `id` if something looks for it.
- **The sign-in code's boxes, the date fields and the calendars keep their labels and roles.** A date field's calendar takes focus when it
  opens.
- **`color-scheme` is set by the tokens**, light or dark with `data-theme`. An app that set it by itself can leave that out.
- **Two packages install with it:** `@base-ui/react` and `class-variance-authority`.

### 0.89.0

- **`NavTabs` and `SplitPane` use the one breakpoint, 768px.** `NavTabs` scrolls its tabs sideways below 768px (it was 640px) and
  `SplitPane` stacks its two panes below 768px (it was 720px). Between those widths a layout that relied on the old points now
  changes earlier. Nothing in the props changed.
- **`FileDropzone` can be reached with the keyboard.** Its file input was hidden with `display: none`, which took it out of the tab
  order. It is now hidden to the eye only, and the dropzone shows a focus ring. A form's `required` on it now works.
- **`Dialog` and `Drawer` move focus into the panel when they are opened**, as `Sheet` already did. Focus returns to what opened
  them when they close, after their exit animation. A test that expected focus to stay on the opener while they were open needs
  the new behaviour.

## `@sovereignfs/sdk`

### 2.10.0

- **`nextAuth` is deprecated.** It still works and nothing changes for an app on it; it is removed only in a major version. Your editor
  strikes it through.
- **Moving off `nextAuth`:** sign people in with [`@sovereignfs/auth`](specs/auth.md), which keeps the app's sessions with better-auth
  and has core as one way in (`@sovereignfs/auth/core`), beside accounts of the app's own if you want them. An app made by
  `npm create @sovereignfs app` from toolkit 0.22.0 is built this way: compare yours with it. In short:
  1. Add `@sovereignfs/auth` and `better-auth` (at the version the package names), and make the preset in a `lib/sign-in.ts` with
     `createAuthPreset`, your PostgreSQL pool through `@sovereignfs/auth/postgres`, and `sovereignSignIn` as a plugin when
     `<P>_CORE_URL` is set. Run its migrations when the app starts.
  2. Mount better-auth's handler at `app/api/auth/[...all]/route.ts`, and core's notices at their own routes with `coreNotices`.
  3. In the manifest, the sign-in address becomes `/api/auth/callback/sovereign`; give the notices' addresses too. The operator's next
     `sv apply` registers the new addresses.
  4. Read the person from the session's `user` (`id` is your app's id for them), not `sub`: a person who signed in before has a new
     id here, and their data is found by linking core's `sub`, which `userIdForSub` returns.
- **`session.user`** is new: who the person is, typed (`id`, `sub`, `name`, `email`, `emailVerified`, `picture`, `locale`, `zoneinfo`,
  `roles`). `session.sub`, `session.claims` and `session.roles` stay.

### 2.0.0

- **This is a new SDK under the old name.** Versions up to `1.25.0` were the legacy SDK, which ran inside the old platform as an
  object of namespaces. This one is used from an app's own server and calls core over the Core API. Nothing carries over by
  upgrading: remove the legacy package, install `@sovereignfs/sdk@^2`, and follow [Using the SDK](using-the-sdk.md).
  [SDK §10](specs/sdk.md) maps each legacy namespace to what replaces it.

## Core

### 0.100.0

- **Core never receives a password, and every account made before this sets its password again.** The browser now sends a sign-in
  value derived from the password, the address and the instance id ([core-app §5.2](specs/core-app.md)), so a password stored by an
  earlier core no longer signs anyone in. Before you upgrade:
  1. Take a backup (`./sv backup`).
  2. Make sure mail works, so each person can use **Forgot password**. Where it does not, an operator makes a reset link for an
     account on the server with `sovereign-admin accounts reset-link EMAIL` (in core's container) and gives it to the person; it works
     once, for an hour.

  Each person, after the upgrade, sets their password through the reset link and signs in as before. Passkeys keep working. Core
  makes the instance id when it first starts, and its log says how many accounts were made before.

- **Signing in needs JavaScript**, and takes about a second longer, while the browser derives the value.
- **The password policy is checked in the browser**, in the same words. The server checks only that what it receives is a sign-in
  value (`PASSWORD_NOT_DERIVED` otherwise); a client of your own that posts a password to core's sign-in endpoints must derive it
  with `@sovereignfs/crypto/web` first.
