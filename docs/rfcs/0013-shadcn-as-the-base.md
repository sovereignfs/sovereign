# RFC 0013 — shadcn/ui as the base of the design system

|              |                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**   | Partially implemented (accepted 2026-12-22 with Base UI; the components are done, not released, and no app has moved)                             |
| **Date**     | December 2026                                                                                                                                     |
| **Author**   | Claude Code (with `kasunben`)                                                                                                                     |
| **Scope**    | `@sovereignfs/ui`: how its components are built, styled, packaged and kept up to date                                                             |
| **Research** | [0017](../research/0017-heroui-in-the-design-system.md), [0018](../research/0018-shadcn-compared.md), [0019](../research/0019-adopting-shadcn.md) |
| **Tasks**    | [Epic 23](../epics/shadcn-base.md), run by [workstream 0014](../workstreams/0014-shadcn-base.md)                                                  |

## Summary

The components of `@sovereignfs/ui` that have a counterpart in [shadcn/ui](https://ui.shadcn.com/) are rebuilt from shadcn's source, on a behaviour
library, with Tailwind compiled inside the package. Apps keep importing the same names with the same props. The colours, the typeface and the control
heights stay Sovereign's. What has no counterpart (`AppFrame`, sign-in, the vault, the editors) stays ours and is fitted to the new base.

## Motivation

Research 0019 recommended using shadcn for new components only. **The owner chose the full move**, for the long term: a widely known base, behaviour
kept by others, and less to write from nothing, at the time when it costs least, before more apps are on the shared frame. This document says how to
do it without breaking ten codebases.

## What was measured for this design

On 2026-12-22, in throwaway projects, with the source of `packages/ui` and shadcn's `nova` style.

**1. Today every page downloads much of the package.** It ships as one file, so a Next.js page that uses one `Button` carries 29 KB of script and 3 KB
of styles it does not need. Built file by file, the same page carried almost nothing extra. On one shared file, adding a menu library cost 44 KB on a
page with only a button.

**2. Realistic pages,** gzipped script without React, with the savings of §4 applied:

| Page                                          | Ours today, if split | On Radix | On Base UI |
| --------------------------------------------- | -------------------- | -------- | ---------- |
| A form: button, field, input, label, textarea | 1 KB                 | 13 KB    | 13 KB      |
| The form and a menu                           | 17 KB                | 48 KB    | 73 KB      |
| The form, a menu and dialogs                  | 18 KB                | 51 KB    | 77 KB      |
| About 21 kinds of control (our own combobox)  | 22 KB                | 74 KB    | 115 KB     |

Splitting the package gives back the 29 KB of the first point, so a page with a form, a menu and dialogs would grow by less than the table shows.

**3. How apps use the components.** `Button` 901 times, `FormField` 373, `Alert` 365, `Input` 315, `Select` 116, in core, the playground and eight apps.
Thirteen of the components are used by none of them. About 50 uses pass a `className`.

**4. Tailwind's usual setup breaks links drawn as buttons.** Seven apps have `a { color: inherit }`. Tailwind puts its classes in a cascade layer, and
any rule outside a layer wins over it, so the label took the page's colour and could not be read. Compiled outside a layer, it was right.

**5. Both libraries behaved the same** on the trial page in Chromium and WebKit: arrow keys, typed letters, nested Escape, focus return, portals into
the shell root.

## Design

### 1. What an app sees

- **Every export keeps its name and props.** `Button` stays `variant="primary"`, `Menu` stays a list of entries. Changing about 2,600 uses for a new
  spelling buys nothing.
- **shadcn's composed parts** (`DropdownMenuItem`, `DialogHeader`) are internal. One is exported when an app needs it, in a task of its own.
- **Nothing new to mount or load:** no provider, and `tokens.css` stays the one stylesheet. An app needs no Tailwind.

### 2. The behaviour library

**Base UI (`@base-ui/react`), chosen by the owner on 2026-12-22** over Radix, knowing the difference in weight.

|                   | Base UI                                                         | Radix                                                   |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| shadcn's position | Its default since July 2026; recommended for new work           | Fully supported; not deprecated                         |
| Weight            | 115 KB for the full set                                         | **74 KB**                                               |
| Coverage          | **Everything, combobox and toast included**                     | shadcn's combobox and new toast are on Base UI          |
| Content security  | **Clean**, except its own select and scroll area, not used here | Every app must pass its nonce once, for the scroll lock |
| Release           | 1.10.0, 2026-12-18                                              | 1.9.1, 2026-12-17                                       |

Base UI fits the reason for this move. Its price is about 25 KB on a page with menus, and 40 KB on one that uses everything. Since §1 hides the library,
changing it later would touch this package and not the apps, but it would be the same work again.

### 3. The look

shadcn's structure and proportions, with Sovereign's identity:

| Stays Sovereign's                                         | Follows shadcn                           | Settled on screen, in the pilot                       |
| --------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------- |
| Hanken Grotesk; every colour; both themes and the presets | Spacing inside a control; menus, dialogs | Corner radius: 8 or 10px                              |
| Heights of 32, 36 and 40px, and 44px on touch             | States: hover, pressed, open, invalid    | Button weight: 500 or 600                             |
| The focus outline                                         | Icon sizes beside text                   | Delete: outlined or tinted; tabs: underlined or pills |

The pilot kept today's four: 8px, 600 (500 when small), outlined, underlined. Each can still be changed in one place.

Where a value is a matter of taste, it changes in a token and not in a component.

### 4. Styles

- **Tailwind 4, compiled by us** into one generated stylesheet, committed and imported by `tokens.css`, as `theme-presets.css` is. A test fails when it is
  out of date. Core and the playground build from `src/`, so they need no Tailwind either; `pnpm playground` runs the compiler beside it, so an edit still
  shows on saving. The common set is about 13 KB gzipped, on every page and kept by the browser.
- **Classes carry the prefix `ui:`,** so none meets an app's own. Not `sv:`: Tailwind would then name its variables `--sv-…`, among our tokens.
- **No cascade layer, no Tailwind reset.** A small reset at no specificity covers only our components.
- **The theme maps to `--sv-*` tokens** and defines no colour of its own. Tailwind's palette is switched off.
- **`dark:` is not used.** The tokens change with the theme, as §5 of the specification asks. shadcn's `dark:` classes are removed on the way in.
- **One breakpoint,** `phone:`, at 768px. The others are switched off.
- **Classes that undo each other are found by the tests,** with the `cn` package and a table made for our classes, and not sorted out in the page,
  which would cost every page 9 KB. An app's `className` passes through untouched.
- **Plain elements where no behaviour is needed:** `Button`, `Input`, `Textarea` and `Select` (the native one, which phones do best) load no library.
- CSS Modules stay for the components that are ours alone. Nothing is converted for its own sake.

### 5. The package

- **Built file by file,** each keeping its own `'use client'`, so a page loads what it uses and a component with no state stays on the server.
- **One runtime dependency group:** the behaviour library, `class-variance-authority` and `cn`. Tailwind is a tool of the build.

### 6. Keeping up with shadcn

What is copied does not update itself. So:

- each component records the shadcn file and date it came from, with that original kept beside it;
- `pnpm ui:upstream` shows what shadcn has changed since, for a person or an agent to judge. It changes nothing;
- it is run with each dependency round (`CONTRIBUTING.md`);
- shadcn's MIT notice ships in the package.

### 7. Rules that change

| Document                                        | Today                               | Becomes                                                                              |
| ----------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| Specification §6.1, `AGENTS.md`, `sv-ui-design` | No Tailwind, no component framework | Tailwind and the chosen library inside `packages/ui` only; core and apps use neither |
| Specification §7                                | No runtime dependencies             | Those of §5, and no others                                                           |
| Specification §9 and the audit tests            | Read each component's CSS file      | Read the compiled stylesheet as well                                                 |
| New components                                  | Written here                        | Started from shadcn's when it has one                                                |

Keyboard, focus, touch, motion and theme rules (§6.2) stay, and the new components are held to them.

## What happens to each component

| Group                     | Components                                                                                                                                               | Leg |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| Pilot                     | `Button` (with `ButtonLink`), `Input`, `FormField`, `Menu`, `Dialog`                                                                                     | 2   |
| Controls                  | `Textarea`, `Label`, `Select`, `Checkbox`, `RadioGroup`, `Toggle`, `SegmentedControl`, `Slider`, `ButtonGroup`                                           | 3   |
| Display                   | `Alert`, `Badge`, `Avatar`, `Card`, `EmptyState`, `Item`, `Kbd`, `Progress`, `Spinner`, `Table`, `Pagination`, `Breadcrumb`, `Typography`, `AspectRatio` | 3   |
| Overlays                  | `ConfirmDialog`, `FormDialog`, `Drawer`, `Sheet`, `Popover`, `Tooltip`, `HoverCard`, `Toast`                                                             | 4   |
| Menus and choosing        | `ContextMenu`, `Menubar`, `NavigationMenu`, `Command`, `Combobox`, `Tabs`                                                                                | 4   |
| The rest                  | `Accordion`, `Collapsible`, `Calendar`, `DatePicker`, `DateRangePicker`, `DataTable`, `Resizable`, `ScrollArea`, `Message`, `MessageScroller`, `Marker`  | 5   |
| Look only, behaviour ours | `AppSidebar`                                                                                                                                             | 5   |
| New                       | `Skeleton`, `InputOTP`, `ToggleButton` and its group, `InputGroup`, `Separator`                                                                          | 5   |

A component keeps our logic where it does something shadcn's does not. For `Combobox`, the dates and `ScrollArea`, the task compares the weight and says
which was kept. A component that no app uses may be removed instead of rebuilt; its task asks.

## Weight limits

Checked by a script from leg 1, gzipped, without React. Raising one is a decision of the owner's.

| Page                         | Limit  |
| ---------------------------- | ------ |
| A form                       | 15 KB  |
| The form, a menu and dialogs | 80 KB  |
| About 21 kinds of control    | 120 KB |

## Alternatives

- **Radix under shadcn:** lighter (§2), and declined for the long term.
- **shadcn for new components only** (0019's recommendation): lighter and less work, but two generations of components for good.
- **Apps use shadcn directly:** Tailwind in every app, and eight copies that drift apart.
- **shadcn's names and props for apps too:** every app rewritten at once, for spelling.
- **One large `1.0.0`:** apps would wait for all of it, and a repair for them would need a branch of its own. With names and props kept, it is not needed.

## Risks

| Risk                                                    | What is done about it                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Pages grow more than expected                           | The limits above; the pilot measures a real core page                                                         |
| Something a person relies on is lost in a rewrite       | Existing tests must pass unchanged unless the task says why; new keyboard tests; photographs before and after |
| Old and new look side by side                           | Tokens move first; nothing is published between legs 2 and 4 but prereleases                                  |
| Two overlay systems at once (Escape order, scroll lock) | The overlays are finished in one leg; mixed nesting is tested in the pilot                                    |
| An app's stylesheet and ours meet in an unexpected way  | The prefix; no layer; Tally tries a prerelease before the others                                              |

## Not tested

Nothing here ran inside core or on a real phone, and no screen reader was used. The pilot does the first; leg 6 the others.
