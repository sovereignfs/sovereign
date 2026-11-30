# Epic 2: Design System

> `@sovereignfs/ui` working in the new workspace, published from it, and grown
> with whatever core's pages need.

## Status

✅ Complete

## Overview

Every page core serves is built from `@sovereignfs/ui` (spec §1.3). The
package arrived with its full history from the legacy repository and does not
build here yet. This epic makes it build, keeps its npm releases going from
the new repository, and adds the components core needs, in the design system
first.

## Related

- [docs/specs/design-system.md](../specs/design-system.md) — what the package promises
- [docs/design-system.md](../design-system.md) — the guide to using it
- [docs/specs/core-app.md](../specs/core-app.md) — §1.3
- `packages/ui/README.md`

## Tasks

#### ✅ 2.1 — ui, bridge and mailer build in the new workspace

**Goal:** The imported packages build, test and run their tooling here.

**Deliverables (as built):**

- The three `!packages/…` exclusions are gone from `pnpm-workspace.yaml`, and so
  are the matching entries in `.prettierignore`, `eslint.config.ts`,
  `tsconfig.json`, `vitest.config.ts` and `scripts/lib/doc-links.ts` (for
  `docs/design-system.md` and the imported scripts too). The catalog now holds
  what the packages need: tsup 9, jsdom, Testing Library, Playwright, dnd-kit,
  nodemailer, `@react-email/*`, and a named `storybook` catalog that keeps
  Storybook's packages on one version. `lucide` is pinned exactly at the root
  because it generates the icon components
- `packages/ui`, `packages/bridge` and `packages/mailer` resolve their
  dependencies from the catalog and `packages/tsconfig`. The imported code is
  formatted with the repository's Prettier and passes its ESLint (strict, with
  the accessibility rules)
- **`bridge` has no SDK.** The contract it took from `@sovereignfs/sdk` (the
  types and `provideBridge`/`getBridge`) is now `packages/bridge/src/device-bridge.ts`,
  with no imports, so the package still ships with no runtime dependencies. The
  registration key is `@sovereignfs/bridge:registered`. `ui` only mentioned the
  SDK in comments and story text, which now say what the caller passes in
- tsup 9 builds the declaration files without the `ignoreDeprecations` workaround
  the older tsup needed under TypeScript 6, so the workaround is gone
- `pnpm design:tokens:check`, `generate:icons` and `generate:theme-presets` are
  wired up, and `verify:push` and CI run the token check. The token check is now
  a tested library (`scripts/lib/design-tokens.ts`) that scans `packages/ui/src`
  and `apps/`; the generators format their output with Prettier, so a
  regeneration is a no-op. Regenerating with the pinned `lucide` changed two
  committed icons (`beef`, `circle-check`) to the pinned version's drawings
- The unit tests of all three packages run in the repository's `unit` project
  (`.tsx` included; a test opts into jsdom with a pragma)
- `pnpm storybook` and `pnpm build-storybook` run from the root; the dev server
  serves the stories and the static build succeeds; CI builds it with the
  packages
- `docs/design-system.md` is adapted: plugin wording, legacy paths and legacy
  references replaced with core's, and the Storybook deployment left to task 2.2.
  Legacy RFC and task numbers that remain in code comments and stories point at
  the legacy repository and are left as history

**Dependencies:** 0.1

**Spec reference:** §1.3

**Review checklist:**

- `pnpm build`, `pnpm test` and `pnpm typecheck` pass for all three packages
- `pnpm install --frozen-lockfile` still works with the exclusions gone — also
  on `node:alpine` (musl)
- No file under `packages/` mentions `@sovereignfs/sdk`
- `pnpm design:tokens:check` passes, and fails on a hard-coded colour and on an
  undefined token (a test, and seen on a real component)
- The built `bridge` runs under plain Node and has no dependencies

#### ✅ 2.2 — Publishing and licence

**Goal:** `@sovereignfs/ui` and `@sovereignfs/bridge` keep their npm names and
release from this repository, under MPL-2.0. (Decided later: only `ui` is published for now;
`bridge` is release-ready and marked `private`.)

**Deliverables (as built):**

- Every package under `packages/` declares MPL-2.0 and carries the licence text in its own
  `LICENSE` (the same file everywhere); `apps/core` and the repository stay
  AGPL-3.0-or-later. The design system keeps its `NOTICE` with Lucide's ISC licence, listed
  in `files`. A test (`scripts/__tests__/licences.test.ts`) keeps each `package.json` and
  `LICENSE` in agreement, and the README says the same
- The published packages ship `dist/` and their licence and README only (no `src`, tests or
  stories: `ui` shipped its source before), with `repository`, `homepage` and `bugs`
  pointing at this repository; `bridge` has a README now and is marked `private`, so it is
  release-ready but is not published
- A release path, documented in `docs/releasing.md`: what is published, how the version is
  set, `pnpm packages:check` (packs each published package, checks the tarball with a tested
  checker, and runs the real `pnpm publish --dry-run`; it runs in CI after the build), and
  `.github/workflows/publish.yml`: pushing `ui-vX.Y.Z` runs the full CI on
  the tagged commit, checks the commit is on `main` and the tag matches the package version,
  repeats the build and `packages:check`, then publishes with provenance using the Actions
  secret `NPM_TOKEN`. The release job installs without a cache. A test keeps the workflow's
  tags in step with the published packages
- Storybook deployment from this repository: `.github/workflows/storybook.yml` builds it and
  publishes it to the dedicated `sovereignfs/storybook` repository (the existing
  <https://sovereignfs.github.io/storybook/>, unchanged) when a `sb-v*` tag is pushed or the
  workflow is started by hand, using the Actions secret `STORYBOOK_DEPLOY_TOKEN` (a personal
  access token that can write to that repository, as the old repository's workflow did). This
  repository's own Pages settings are not used

**Not here:** a release: nothing was published, and neither the publish nor the Storybook
workflow has run. The legacy repository's (`sovereignfs/sovereign-legacy`) publish workflow still exists and must be
retired before the first release from here.

**Dependencies:** 2.1

**Spec reference:** —

**Review checklist:**

- A dry-run publish of each package succeeds (`pnpm packages:check`: `ui`; `bridge` is private for now and was dry-run published before it was marked so)
- `package.json` and `LICENSE` agree for every package (the licence test)
- The checker fails on what it should: a missing licence, an entry point pointing at
  source, a file that must not ship, a workspace dependency; seen on the real packages
- actionlint is clean on the new workflow, and zizmor reports only the `./` style finding
  kept on purpose; the deploy runs with the token configured

#### ✅ 2.3 — Components core needs `[parallel]`

**Goal:** Anything a core page needs that the design system lacks is added to
`packages/ui` first.

**Deliverables:**

- New or extended components, each with a story and a gallery entry, as the
  pages in epics 4, 7, 8 and 9 reveal them

**Dependencies:** 2.1; runs alongside M1 and M2

**Spec reference:** §1.3

**Review checklist:**

- No component used by core is defined inside `apps/core`
- Each new component has a story and passes the a11y lint

**As built:** the pages of epics 4 to 9 turned out to need almost nothing that
the design system lacked: they are made of `Alert`, `Button`, `Checkbox`,
`Collapsible`, `ConfirmDialog`, `EmptyState`, `FormField`, `Input`, `Select`,
`Table`, `Textarea` and the rest. Two generic controls had been written inside
`apps/core` and are now in `packages/ui` (0.86.0), each with a story, a gallery
entry and tests: **`CopyButton`** (copies text and says so, or says plainly that
the browser refused) and **`QrCode`** (draws a module matrix black on white in
every theme; the encoder stays in core, so the design system takes on no new
dependency). What remains in `apps/core` is wiring specific to core (the matrix
editor, the app form, the launcher grid, the picture uploader), each composed
only of design-system parts.

#### ✅ 2.4 — The specification

**Goal:** What `@sovereignfs/ui` promises to the apps that depend on it is written down, and held to what the package does.

**Deliverables:**

- `docs/specs/design-system.md`: the public surface, stability tiers, versioning, and the rules for tokens, components and
  dependencies
- A test that holds what can be checked to the package
- The guide corrected where it promised otherwise: React 19, `ToastProvider`, and versioning
- `docs/upgrade.md`, which the versioning rules name

**Dependencies:** 2.2

**Spec reference:** §1.3

**Review checklist:**

- Every rule is true of the package today, or §10 says it is not
- A rule held only by review says so
- It repeats no prop, which the types already define

#### ✅ 2.5 — Audit the public surface `[parallel]`

**Goal:** Every export is either worth promising to apps or on its way out of the package.

**Deliverables:**

- Every gap in §10 of the specification closed, or the rule changed in the same task, starting with `Card`, which is listed as
  stable and has no tests
- Each experimental export decided: promoted to stable, kept, or removed, with a migration note. Exports that look specific to
  one app, such as `BalanceChip` and `CurrencyInput`, are the first to look at
- A check for any rule of §9 that turns out to be practical

**Dependencies:** 2.4

**Spec reference:** design system §3, §4, §6

**Review checklist:**

- §10 of the specification is empty, or says why what is left stays
- Nothing is removed before a migration note exists
- An export promoted to stable is used by core or an app

#### ✅ 2.6 — Sign-in forms and account panels `[parallel]`

**Goal:** Every app's sign-in and security pages are the design system's, and core uses the `Auth*` components it already exports.

**Deliverables:**

- `SignInForm`, `SignUpForm`, `TwoFactorForm`, `ResetForm`, `PasskeyPanel`, `TwoFactorPanel`, `SessionsPanel`, `ChangePasswordForm`,
  `ProfilePanel`, and `AccountMenu` over `UserMenu`: framework-agnostic, their actions and links given as props, each with a story
  and a Component Gallery entry
- core's pages on them and on `AuthShell`, `AuthCard`, `AuthField`, `AuthCodeInput`, `AuthNotice`; core's local `auth-card`,
  `auth-field`, `auth-notice`, `auth-shell` and `auth.module.css` removed

**Dependencies:** 17.1

**Spec reference:** design system §3; RFC 0007 §8

**Review checklist:**

- No component imports `next/*`
- Core's sign-in pages look and behave as before (`pnpm e2e`)

**Built (November 2026):** `SignInForm`, `SignUpForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `TwoFactorForm`, `SessionsPanel`,
`ChangePasswordForm` and `ActionResult`, each with stories, tests and a gallery card; core's pages run on them and on the `Auth*`
parts, and core's own copies are gone. Two things a person can see changed, both to the design system's way: the card's smaller
padding starts at the 768px breakpoint, not 400px, and a code box selects its digit on focus. The passkey, second-step setup and
profile panels and `AccountMenu` moved to 2.7: they are the most tied to core's key vault and pages, and were not rushed into this
task.

#### ✅ 2.7 — The account panels that remain

**Goal:** The passkeys, second-step setup and profile panels, deleting the account, and the account menu are the design system's too.

**Deliverables:**

- `PasskeyPanel`, `TwoFactorPanel` (on `QrCode`, the encoder the app's), `ProfilePanel`, a delete-account form, and `AccountMenu` over
  `UserMenu`, each with a story, tests and a gallery card; the flows behind them in `@sovereignfs/auth/client`, the key vault's part
  given as hooks (a passkey's way into the keys) or, where it cannot be, left in core and said so
- core's `app/security/*` and `app/profile/*` thin, as the sign-in pages are

**Dependencies:** 2.6

**Spec reference:** design system §6; auth.md §7

**Review checklist:**

- Core's security and profile pages look and behave as before (`pnpm e2e`)
- No component imports `next/*`

**Built as found (November 2026):** `TwoFactorPanel` (its steps from `twoFactorSettings`, the QR encoder the app's) and `ProfilePanel`
(the name from `saveName`; the picture prepared and kept by the app, which judges it by its bytes) are the design system's, with
stories, tests and gallery cards, and core's pages are joins. Three stay core's, for the goal owner to review: the passkey panel, which
is woven into core's key vault (a passkey's way into the keys, the password asked again, a second touch on some devices) and becomes the
design system's when an app with a vault needs it; the delete-account form, whose rules are core's (the owner, `AccountManager`); and
the account menu, which carries core's launcher and lock.

---

#### ✅ 2.8 — `SourceEditor`

**Goal:** Markdown and MDX can be edited as text, coloured, with every byte a person did not touch left as it was.

**Deliverables:**

- `SourceEditor` (RFC 0010 §2): a `textarea` over a coloured copy, `markdown`, `mdx` and `text`, line endings kept line by line,
  indenting and list continuation through the browser's own typing, a limit above which colours are off
- a story with variants, tests, a gallery card, the guide

**Dependencies:** 2.5

**Spec reference:** design system §6, §7, §10

**Review checklist:**

- Typing in a text with mixed line endings changes only the lines typed in (a test, over real shapes of text)
- Plainwrite's corpus entries come back byte for byte, unedited and after an edit and its undoing
- Tab leaves the field; no style element is written; in a browser under the policy of RFC 0010 §5 there is no violation
- `pnpm build-storybook`, `pnpm design:tokens:check`, `pnpm packages:check` pass

**As built (November 2026):** the highlighter is the package's own, a line at a time, and says what a stretch looks like, never what
it means; the line comparison it keeps line breaks with is the one task 2.9 compares texts with. Colours are five new semantic tokens.
Lines take their direction from their own first letter. The two layers were compared picture for picture in Chromium and WebKit, at a
desktop's width and a phone's, over Plainwrite's corpus, read where it is and copied nowhere, and over texts made to break lines
badly: no differing pixel. The corpus's 89 entries went through the editor in both, as they are and with CRLF, mixed breaks and a
byte order mark, unedited, edited and undone: every byte as expected (a one-off run; the repository's tests use texts of their own).
In a text taller than the box the page keys move the caret and the box follows it, which the browser alone did not do (0.109.1).
Tried on no real phone.

---

#### ✅ 2.9 — Comparing and merging text

**Goal:** Two texts can be compared and three merged, by code a server can call, and a person can resolve what conflicts.

**Deliverables:**

- `@sovereignfs/ui/text`: `diffLines`, `mergeText`, `resolveMerge` (RFC 0010 §3), pure, with no `'use client'` in the published
  package
- `CompareView` and `MergeView`, each with a story with variants, tests and a gallery card

**Dependencies:** 2.8

**Spec reference:** design system §2, §6, §7

**Review checklist:**

- A merge's parts, resolved to one side, give that side back byte for byte (tests over generated texts)
- Nothing that both sides changed differently is chosen for the person
- The entry runs under plain Node from the packed package
- `pnpm build-storybook`, `pnpm packages:check` pass

**As built (November 2026):** the comparison and the merge are the package's own (Myers in linear space, giving a stretch up as
wholly changed past 4 000 edits, so that two long unlike texts cannot hold a page; a three-way merge over it). The merge conflicts
on touching lines too, as git does. The server entry is built apart from the page's bundle, which says `'use client'` as a whole.

---

#### ✅ 2.10 — A rich Markdown editor

**Goal:** A rich view and a Markdown view of one text, which never rewrites what a person did not touch.

**Deliverables:**

- `@sovereignfs/ui/markdown` (`checkMarkdownRoundTrip`) and `@sovereignfs/ui/markdown-editor` (`MarkdownEditor`), RFC 0010 §4, their
  packages optional peers
- a story with variants, tests, a gallery card, the guide, the specification's §7

**Dependencies:** 2.8; the owner's agreement to the packages (research 0016, appendix), given on 2026-11-30

**Spec reference:** design system §2, §6, §7

**Review checklist:**

- A text is editable in the rich view only if it comes back byte for byte; each reason of RFC 0010 §4 is said for a text that has it
- Over Plainwrite's `.md` corpus, an editable text edited in one block changes only that block
- With no image address nothing is loaded; no address with another scheme reaches the page
- Under the policy of RFC 0010 §5, in a browser, there is no violation and the editor is styled
- Keyboard alone does everything; `pnpm build-storybook`, `pnpm packages:check` pass

**As built (November 2026):** the editor is ProseMirror over the package's own reading and writing of Markdown (`micromark` and
`mdast`), each block written as its source wrote it and read back before it is believed. Random work with its commands, keys, typing
and pastes over Plainwrite's corpus (a one-off harness, kept out of the repository) found what was fixed before the release: stray
references beside emphasis, bold that began or ended in code, tables without outer pipes, spaces after some blocks, and a fence left
open in a list. Ten last runs, about 26 000 steps, wrote nothing that read back differently; some still saved a text the rich view
then refuses, mostly a web address beside a link or in a heading, which stays whole and is edited as Markdown. The 52 corpus files
it can hold came back byte for byte, and each of 915 one-letter edits changed only its own block. The browser checks ran in
Chromium alone; tried in no other engine after those fixes, with no screen reader and on no real phone.
