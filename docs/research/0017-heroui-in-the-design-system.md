# Research 0017 — HeroUI underneath the design system

|            |                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Status** | HeroUI declined for the web on 2026-12-22, for its weight; the layout components recommended instead are built, and tried on one core page |
| **Date**   | December 2026                                                                                                                              |
| **Author** | Claude Code (with `kasunben`)                                                                                                              |
| **Scope**  | `@sovereignfs/ui` ([specification](../specs/design-system.md)), core's pages, then every app                                               |

---

_The decision for the web was taken again in [0019](0019-adopting-shadcn.md) and [RFC 0013](../rfcs/0013-shadcn-as-the-base.md)._

## Question

Every component in `@sovereignfs/ui` is written by hand, and apps spend feature time on margins, padding and small interface fixes.
Can [HeroUI](https://heroui.com/) sit underneath the package, keeping Hanken Grotesk and the current look as far as possible, with
Tailwind used only inside the package? What does it solve, what does it cost, and what must change first?

## Short answer

**It works, and it is too heavy.** HeroUI took our tokens and typeface, ran under a policy modelled on core's and rendered inside the
shell root. But a common set of 24 of its components is **132 KB of gzipped JavaScript, where our nearest equivalents are 20 KB**, and
the owner declined that. Base UI, the other candidate, weighs about the same.

So the recommendation is to **keep our own components, add the layout components that are missing, and repair the known keyboard gaps**.
That also addresses the question that started this more directly: no library examined here supplies page layout.

## What it has to hold

- The typeface, colours, radii, control sizes and density people see today (core-app §1.3), in both themes.
- Core's content security policy: style elements only with the nonce, style attributes allowed.
- Overlays inside the shell root (`#sv-app-shell`), never `document.body`.
- An app needs nothing but `tokens.css` (design-system §6.3), and does not install or configure Tailwind.
- Stable exports keep their promise or change with a migration note (design-system §3 and §4).
- Room for native apps: Fjord's mobile design chooses Expo, and Wallet's names React Native as one way to build a native app.

## Method

- **A throwaway project** outside this repository, on 2026-12-22: `@heroui/react` and `@heroui/styles` 3.2.9, React Aria 3.54,
  Tailwind 4 and React 19. One page showed our components beside HeroUI's, rendered on a server and hydrated.
- **Browsers:** Chromium and WebKit through Playwright, under a policy with core's production `script-src`, `style-src` and
  `style-src-attr`.
- **Sizes:** esbuild, minified, gzip level 9, without React. Ours were built from `packages/ui/src`.
- **The apps:** CSS and imports counted in core and the eight app checkouts beside this one (Fjord, Ledger, Plainwrite, Shopper,
  Tally, Tusk, Wallet, Waymark).
- **HeroUI's documentation and npm's metadata**, read the same day.
- **Not done:** nothing ran in core or in Next.js; no real phone, screen reader or Firefox; HeroUI Native was not run; Tailwind's
  global reset was not tried on existing pages.

## Findings

### 1. Where the interface work is

| In core and the eight apps                                                                           | Count       |
| ---------------------------------------------------------------------------------------------------- | ----------- |
| CSS declarations                                                                                     | about 9,100 |
| Of those, layout: `display`, `margin`, `padding`, `gap`, alignment, direction                        | about 4,300 |
| Apps, of nine, with their own `.page` / `.row`, `.list`, `.header`, `.actions` / `.section`, `.form` | 9 / 8 / 7   |
| General layout components in `@sovereignfs/ui` (`Stack`, `Row`, `Grid`)                              | none        |

These count CSS, not hours, and include landing pages. They still show the gap: tokens give the steps, but every app chooses the step
again for every page. HeroUI's [component list](https://heroui.com/docs/react/components) has no stack, grid, page or section either,
and its `AppLayout`, `Sidebar` and `Navbar` are paid. We have `AppFrame`, `AppSidebar` and `Header` already.

### 2. What HeroUI is today

- **Web:** version 3, stable since March 2026, with 17 stable releases by December. Apache-2.0. Built on React Aria Components, with
  React Aria and Tailwind 4 as peer dependencies.
- **Styles are plain CSS classes** (`.button`, `.button--primary`) over CSS variables, in a package of their own, `@heroui/styles`. A
  class can go on any element without HeroUI's React component.
- **Version 3 was a rewrite of version 2**, by its
  [release notes](https://heroui.com/docs/react/releases), with components renamed and removed. Another such change should reach one
  package of ours, not nine applications.
- **It writes no component styles at run time.** React Aria does add small style elements (finding 5).

### 3. What it adds

Our `Menu` has `role="menu"` and no arrow keys. HeroUI's, in the test page, in both browsers:

| Tried                                                  | Result                                     |
| ------------------------------------------------------ | ------------------------------------------ |
| Open a menu from the keyboard                          | Focus on the first item                    |
| Arrow down; type a letter                              | Moves to the next item; jumps to the match |
| Escape in a menu                                       | Closes, focus back on its button           |
| Escape in a popover inside a dialog, then Escape again | Closes the popover only; then the dialog   |
| After the dialog closes                                | Focus back on the button that opened it    |
| Server rendering and hydration                         | No mismatch                                |

Nested Escape, clipping and placement are what `Dialog`, `Drawer` and `Popover` have been repaired for more than once. Many other
recent fixes were in parts HeroUI has no equivalent for (`AppFrame`, the editors, the sign-in forms) and would have happened anyway.

### 4. Keeping the look

Mapping about 30 of HeroUI's variables to `--sv-*` tokens carried over colours, borders, shadows, focus and field radius, and both
themes followed, since HeroUI also reads `data-theme`. The typeface carried over once controls inherited it. What was left:

| Property                     | Ours today  | HeroUI, tokens mapped      | To do                                     |
| ---------------------------- | ----------- | -------------------------- | ----------------------------------------- |
| Button height, desktop       | 36px        | 36px                       | Nothing                                   |
| Button radius                | 8px         | 24px                       | Override; its own value is not `--radius` |
| Button weight                | 600         | 500                        | Override                                  |
| Pressed button               | Colour      | Colour, and shrinks to 97% | Turn the shrinking off                    |
| Destructive button           | Red outline | Solid red                  | Our own variant                           |
| Input height, desktop        | 36px        | 38px                       | Override                                  |
| **Button height on a phone** | 44px        | **40px**                   | Override: §6.2 asks for the touch target  |
| Input height on a phone      | 36px        | 42px                       | Take HeroUI's                             |

HeroUI switches sizes by width (`md:`), ours by pointer (`pointer: coarse`); ours is the rule to keep. The theme preset
`neobrutalism` also needs its button shadow and press movement carried over by hand.

### 5. The policy and the portal

- **Without help, the policy blocks a style element.** React Aria's press handling adds one, and its scroll lock can add another.
- **There is a supported way.** React Aria reads a nonce from `<meta property="csp-nonce">`. With that tag, no violation was reported
  in either browser. Each root layout would have had to add it.
- **Overlays render in the shell root** through React Aria's `UNSAFE_PortalProvider`, or a container given to each overlay. The first
  is a provider an app would have to mount, which §6.3 forbids, so our wrappers would have had to pass the container. Both names are marked
  unsafe or unstable by React Aria, so they need a test of ours.
- **Overlays sit at `z-index: 100000`.** Our toasts, drawers and any remaining overlay must be placed against that.

### 6. Tailwind only inside the package

It works: Tailwind compiled HeroUI's styles to an ordinary stylesheet, and the test page used that file with no Tailwind present.

| Stylesheet                                                     | Raw    | Gzip  |
| -------------------------------------------------------------- | ------ | ----- |
| HeroUI's ready-made file                                       | 475 KB | 43 KB |
| About 60 components, compiled by us                            | 349 KB | 31 KB |
| The common set                                                 | 203 KB | 18 KB |
| `Button` alone, with the theme                                 | 40 KB  | 4 KB  |
| All of `@sovereignfs/ui`'s component CSS today, for comparison | —      | 17 KB |

Three things to hold:

- **Leave out Tailwind's global reset.** It would change headings, lists and buttons on every existing page. Without any reset,
  HeroUI's buttons showed the browser's borders and Arial. A small reset limited to HeroUI's own elements fixed both.
- **HeroUI's styles are in cascade layers, and ours are not**, so an app's CSS Modules win over them. That suits a gradual move. The
  layer order must be declared before any other stylesheet.
- **The class and variable names are global and unprefixed** (`.button`, `.table`, `--accent`, `--border`). In the nine code bases one
  clash was found: `.field-error` in Plainwrite. Other people's apps may have more, so the guide must say it.

### 7. What it weighs

| Gzipped JavaScript, without React                 | HeroUI     | Ours      |
| ------------------------------------------------- | ---------- | --------- |
| A button                                          | 32 KB      | 0.4 KB    |
| A button and a labelled field                     | 81 KB      | 0.7 KB    |
| A menu and a button                               | 74 KB      | 16 KB     |
| A dialog and a button                             | 50 KB      | 14 KB     |
| A combobox                                        | 85 KB      | 16 KB     |
| A date range                                      | 105 KB     | 17 KB     |
| **The common set** (24 of theirs, our 19 nearest) | **132 KB** | **20 KB** |

The rows share code and do not add up. Our figures from the menu down include the icon set. About a tenth of the common set, before
compression, is React Aria's strings for 34 locales, which a build step could leave out.

The first two rows matter most. **A sign-in page would go from under 1 KB of script for its controls to about 80 KB for no gain in behaviour.**
HeroUI's button classes on our own `<button>` cost no script, stay usable in a Server Component, and should look the same,
though this was not built here.

**A lighter library was looked for, and Base UI is not one.** `@base-ui/react` 1.10.0, measured the same way:

| Base UI                                                    | Gzip   |
| ---------------------------------------------------------- | ------ |
| Dialog                                                     | 25 KB  |
| Popover                                                    | 43 KB  |
| Menu                                                       | 63 KB  |
| Six overlays                                               | 87 KB  |
| Overlays, tabs and combobox                                | 111 KB |
| A common set of 18                                         | 139 KB |
| Floating UI's positioning alone (`@floating-ui/react-dom`) | 8 KB   |

General behaviour libraries carry cases we do not have. Positioning alone is the one part that could be taken cheaply.

### 8. Native

[HeroUI Native](https://heroui.com/docs/native/getting-started) is 1.1.2, with about 40 components on React Native and Uniwind
(Tailwind for React Native). Buttons, fields, dialogs, menus, popovers, selects, tabs and toasts are there; tables, dates and
comboboxes are not.

It is **a second implementation, not shared code**: the packages do not depend on each other, and no shared component package is
documented. What carries over is the variable names, so one token source can feed both. The typeface would need font files made for
native apps. A `@sovereignfs/ui-native` is plausible later, and nothing here has to wait for it.

## Options

| Option                                                   | For                                                             | Against                                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A. HeroUI's components, behind our API or directly       | Best behaviour, ready styles                                    | **Declined: about 110 KB more script for the common set**               |
| B. React Aria or Base UI with our CSS Modules            | The same behaviour, our look untouched                          | About the same weight                                                   |
| C. HeroUI's styles only, on our own elements             | No script; its class names                                      | 18 KB more CSS, then overridden to look as today; Tailwind in the build |
| **D. Our components, with layout added and gaps closed** | Aimed at the original complaint; no dependency; no rule changes | Behaviour stays ours to maintain                                        |

C is possible and buys little: the look is to stay, so most of what it brings would be overridden. It would make sense only if the
look were to become HeroUI's.

## Recommendation

**Option D.** No Tailwind, no component library, and the specification's rules stay as they are. In order:

1. **Layout components in `@sovereignfs/ui`:** `Stack`, `Row`, `Grid`, `Section`, `FormLayout` and `ListRow`, over the `--sv-space-*`
   tokens. Each takes few spacing choices and is right with none given. That is what makes apps agree.
2. **A trial on one core page and one Tally screen,** counting the CSS that goes. If a page does not lose clearly more than half of its
   layout CSS, the components are wrong and are changed before anything else is built on them.
   **On core's Settings page, tried on 2026-12-22,** the page's stylesheet went from 36 layout declarations to 10 and from 133 lines to
   77, and pictures of the page were identical to the pixel before and after: in light, in dark, on a phone, and for a person who may
   only look. Tally is not tried yet.
3. **`Menu` and `ContextMenu` to the keyboard pattern their role asks for:** focus into the menu, arrow keys, Home and End, a typed
   letter, and focus back on closing. This is a fix to a gap against §6.2, and needs no library. `Tabs` is checked in the same pass.
4. **The guide,** with a page recipe for each common screen (list, detail, form, settings), so that apps and agents start from one.
5. **The other apps,** as each is next worked on. Everything here is an addition, so no app has to move and no `1.0.0` is needed.

**If overlay placement keeps needing repairs,** Floating UI's positioning (8 KB) under `Popover` is the next step. It would need §7
changed, and a task of its own.

**Native is a separate choice.** HeroUI Native can still be used for a phone app: its weight is in the app's binary, not a web page, and
its variable names can be fed from our tokens. It should be judged when Fjord's mobile app begins.

**What would change the answer:** a much smaller React Aria or Base UI, or an app whose needs (large editable grids, drag and drop for
screen readers) are worth the weight on its own pages.

## Sources

[Getting started](https://heroui.com/docs/react/getting-started) · [Theming](https://heroui.com/docs/react/getting-started/theming) ·
[Styling](https://heroui.com/docs/react/getting-started/styling) · [Components](https://heroui.com/docs/react/components) ·
[Releases](https://heroui.com/docs/react/releases) · [Migration](https://heroui.com/docs/react/migration) ·
[HeroUI Native](https://heroui.com/docs/native/getting-started) · npm metadata for `@heroui/react`, `@heroui/styles`, `heroui-native`
and `react-aria-components`, all read on 2026-12-22.
