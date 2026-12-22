# Epic 23: shadcn/ui as the base

> The design system's common components stand on shadcn/ui, look like Sovereign, and reach apps with the same names and props.

## Status

📋 Planned

## Overview

[RFC 0013](../rfcs/0013-shadcn-as-the-base.md) holds the design and the numbers behind it; [workstream 0014](../workstreams/0014-shadcn-base.md) the
order. Every task that rebuilds components does the same things, written here once.

**A component is done when:**

- it starts from shadcn's source, recorded for `pnpm ui:upstream`, on tokens only, with no `dark:` class;
- its names and props are unchanged, and its earlier tests pass; a test that has to change is named in the task's notes with the reason;
- a keyboard test covers what its role asks for;
- it was looked at in the playground in light and dark, on a desktop and at phone width, beside a photograph from before;
- it is within the weight limits, and its old stylesheet is gone;
- its story, gallery entry, guide section and changelog line are current.

## Related

- [docs/specs/design-system.md](../specs/design-system.md), [docs/design-system.md](../design-system.md), [docs/playground.md](../playground.md)
- [epic 2](design-system.md) and [epic 21](app-frame.md): the components as they are
- Research [0017](../research/0017-heroui-in-the-design-system.md), [0018](../research/0018-shadcn-compared.md) and
  [0019](../research/0019-adopting-shadcn.md)

## Tasks

#### ✅ 23.1 — The rules allow it

**Goal:** Nobody working here is told both to use Tailwind and not to.

**Deliverables:** the specification's §6.1, §7, §9 and changelog; `AGENTS.md`; `sv-ui-design` in both places; `docs/design-system.md`'s section on
building a component, all as RFC 0013 §7 says.

**Dependencies:** RFC 0013 accepted (it is)

#### ✅ 23.2 — The package is built file by file

**Goal:** A page downloads the components it uses.

**Deliverables:** `tsup.config.ts` writes a file for each component with its own `'use client'`; the build's checks (stylesheets present, optional
peers, server entries) hold for the new shape; a Next.js page with one `Button` is measured from the packed tarball.

**Dependencies:** none. It is worth releasing by itself.

**Review checklist:**

- The page with one `Button` carries under 2 KB from the package (29 KB before)
- `pnpm packages:check` passes; the app template builds against the tarball

**Done:** a Next page with one `Button` carries what a page without it does (171.5 KB of script in all, 200.5 before), and an app made from the
template type-checks and builds against the tarball. Fourteen files used a hook or a handler without saying `'use client'`, which the one bundle
had hidden; a test now finds such a file.

#### ✅ 23.3 — Tailwind, compiled inside the package

**Goal:** A component can be written with Tailwind, and nobody outside the package notices.

**Deliverables:** the compiler and theme (prefix `ui:`, no layer, tokens only, `phone:` alone); the generated stylesheet behind `tokens.css` and the
test that it is current; `cn` with its generated table; the watcher in `pnpm playground` and Storybook; the audit tests read the compiled stylesheet;
checks that refuse `dark:`, a colour that is not a token, and Tailwind outside `packages/ui`.

**Dependencies:** 23.1

**Review checklist:**

- A link drawn as a button is readable on a page with `a { color: inherit }`
- Each new check was seen to fail

**Done:** Tailwind's prefix is set on the theme, not on the import, where it has no effect: every `hidden` in the source would have become a
rule in every app. The three runtime dependencies are added with the first component that needs them; until then a test holds the list.

#### ✅ 23.4 — Before, measured and photographed

**Goal:** Every later task can show what it changed.

**Deliverables:** a script for the three pages of RFC 0013's weight limits; photographs of every playground screen, every story and core's main pages,
kept outside the repository; `pnpm ui:upstream` and the kept originals; shadcn's MIT notice in the package.

**Dependencies:** 23.2, 23.3

**Done:** `pnpm ui:size` holds the limits and runs with `pnpm packages:check`; it reads 1.3, 17.4 and 20.3 KB before the move. Seven originals
are kept (`button`, `dialog`, `dropdown-menu`, `field`, `input`, `label`, `separator`).

#### ✅ 23.5 — The pilot: `Button`, `Input`, `FormField`, `Menu`, `Dialog`

**Goal:** The owner sees and measures the new base on real pages before the rest is built.

**Deliverables:** the five, with `ButtonLink`; what overlays share (the portal into the shell root, Escape order, scroll lock, focus return) working
with the overlays not yet moved; a playground page that shows the choices of RFC 0013 §3 side by side; core's Settings page before and after.

**Dependencies:** 23.4

**Review checklist:**

- Core's Settings page runs under its production policy with nothing blocked, on a built core
- An old `ConfirmDialog` over a new `Dialog`, and a new `Menu` in an old `Drawer`: Escape closes one at a time and focus returns
- The owner has settled the look and accepted the weight

**Result:** a form downloads 2.1 KB of script from the package, a form with a menu and dialogs 60.2 KB (the limit is 80), and a real Next.js page with
the same 64.3 KB. The four choices of the look stay as they were, so there is no page that compares them. What changed on purpose: a field that is wrong
has a red border, and a label stands 6px from its field, not 4. The browser run found what the unit tests had not: focus going back to the trigger of a
menu opened from the keyboard, and an endless loop on closing a dialog in Safari's engine; both have a rule in `overlay-shell.ts` now.

#### ✅ 23.6 — Controls

**Goal:** Everything a person fills in is on the new base.

**Deliverables:** `Textarea`, `Label`, `Select`, `Checkbox`, `RadioGroup`, `Toggle`, `SegmentedControl`, `Slider`, `ButtonGroup`.

**Dependencies:** 23.5

#### ✅ 23.7 — Display `[parallel]`

**Goal:** What only shows something is on the new base, and still needs no script.

**Deliverables:** `Alert`, `Badge`, `Avatar`, `Card`, `EmptyState`, `Item`, `Kbd`, `Progress`, `Spinner`, `Table`, `Pagination`, `Breadcrumb`,
`Typography`, `AspectRatio`.

**Dependencies:** 23.5

#### ✅ 23.8 — Overlays

**Goal:** One way of opening, stacking and closing.

**Deliverables:** `ConfirmDialog`, `FormDialog`, `Drawer`, `Sheet`, `Popover`, `Tooltip`, `HoverCard`, `Toast` (with an action); the old shared overlay
code removed once nothing uses it.

**Notes:** every modal overlay, `PhotoViewer` and `OverlayHeader`'s owners included, stands on one internal `Surface` (`Dialog/Surface.tsx`). `Drawer`
keeps its own drag, and `Toast` its own queue: Base UI's would add their weight to every page that has a menu or a toast. A `Popover` is
drawn in its own place, `fixed`, so that Tab goes from its trigger into it.

**Dependencies:** 23.6

#### ✅ 23.9 — Menus and choosing

**Goal:** Every menu and tab list answers the arrow keys.

**Deliverables:** `ContextMenu`, `Menubar`, `NavigationMenu`, `Command`, `Combobox`, `Tabs`; `NavTabs` keeps its links and gets the look.

**Notes:** the menus share one panel on Base UI (`Menu/FloatingMenu.tsx`), `Menubar` its menu bar. `Combobox`, `Command` and `SuggestionInput` keep
our own list (`lib/options.ts`): Base UI's combobox is 12 KB more on every page with one. `Tabs` keeps its own keys (`lib/arrows.ts`, shared with
`SegmentedControl`): 4 KB more for the same.

**Dependencies:** 23.8

#### ✅ 23.10 — The rest

**Goal:** No common component is left on the old base.

**Deliverables:** `Accordion`, `Collapsible`, `Calendar`, `DatePicker`, `DateRangePicker`, `DataTable`, `Resizable`, `ScrollArea`, `Message`,
`MessageScroller`, `Marker`. For the ones no app uses, the owner is asked whether to keep them.

**Dependencies:** 23.9

**Notes:** The calendars keep our own grid: shadcn/ui's stands on react-day-picker, which would be a new dependency for what one file does here
(`Calendar/MonthGrid.tsx`, now shared by both calendars). `Collapsible`, `Resizable` and `ScrollArea` keep our logic or the browser's own, and take the
look. `Resizable`, `ScrollArea`, `Message`, `MessageScroller` and `Marker` are used by no app; they are kept until the owner says otherwise.

#### ✅ 23.11 — What was missing `[parallel]`

**Goal:** Apps stop writing these by hand.

**Deliverables:** `Skeleton`, `InputOTP`, `ToggleButton` and its group, `InputGroup`, `Separator`.

**Dependencies:** 23.6

**Notes:** `InputOTP` grew out of the sign-in form's boxes, which now use it, and not out of shadcn/ui's, which needs the `input-otp` package. The buttons are native
ones: `aria-pressed` is all the behaviour there is.

#### ✅ 23.12 — Ours, fitted to the new base

**Goal:** The frame, the sidebar and the larger components look made of the same parts.

**Deliverables:** `AppFrame`, `AppSidebar`, the headers, `SettingsDialog`, `NotificationsPanel`, the sign-in and account components, the editors and the
vault's screens looked over and corrected. The sidebar's behaviour does not change: only its own buttons change its width.

**Dependencies:** 23.10

**Notes:** These are ours alone and stay on CSS Modules; they were looked at in both themes and two widths, beside the rebuilt ones, and only what differed was changed.

#### 📋 23.13 — Core, checked and released

**Goal:** The new base is released, and known to work where people use it.

**Deliverables:** core's pages looked at in both themes and widths; the acceptance suite on each database; a screen reader and a real phone on the main
screens; the guide, the upgrade note and the app template; `ui` published, then `create`.

**Dependencies:** 23.11, 23.12

**Notes:** Done: core's pages in both themes and widths, the acceptance suite on each database, the guide, the upgrade note and the app template's range.
Left for the owner: a real phone, a screen reader, and the release (`ui`, then `cli` and `create`).

#### 📋 23.14 — Tally, the first app

**Goal:** An app outside this repository has moved, and what it cost is known.

**Deliverables:** Tally on the release (first tried on a prerelease after 23.9), with its page weights before and after; what the upgrade note lacked.

**Dependencies:** 23.13

#### 📋 23.15 — The other apps

**Goal:** Every app is on the new base.

**Deliverables:** Shopper, Plainwrite, Tusk, Ledger, Wallet, then Waymark and Fjord, which are on much older versions; one commit in each, with
photographs before and after.

**Dependencies:** 23.14
