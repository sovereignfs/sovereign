---
docSection: app-developers
docType: reference
audiences:
  - app-developer
  - contributor
---

# Sovereign Design System

`@sovereignfs/ui` is the Sovereign Design System: design tokens and React
components shared by core's own pages (sign-in, consent, the Console, the
launcher, the identity pages) and every app built on Sovereign. It is a
**public contract**: this guide is how to use it, and what it promises is in its
[specification](specs/design-system.md), which wins where the two differ.

This document is for **contributors** to the design system and for understanding
how theming works. An app outside this repository uses the package as
described under [Using the design system in an app](#using-the-design-system-in-an-app).

## Contents

- [Design principles](#design-principles)
- [Token architecture](#token-architecture)
- [Token reference](#token-reference)
- [Building a component](#building-a-component)
- [Theming](#theming)
- [Using the design system in an app](#using-the-design-system-in-an-app)
- [Responsive & mobile](#responsive--mobile)

---

## Design principles

- **Monochrome and minimal.** The identity is a neutral grey scale with a single
  near-black/near-white accent — restraint over decoration. Colour is something a
  tenant adds, not something the system imposes.
- **Tokens, never literals.** Components reference `--sv-*` tokens only. A
  hardcoded colour, space, or radius in a component is a bug — it can't be themed
  and it drifts from the scale.
- **RSC-safe by default.** Components are presentational and hold no state unless
  they genuinely need interactivity, so they render in both Server and Client
  Components.
- **Accessible by default.** Visible focus states, correct semantics, and
  keyboard operability are part of "done," not a later pass.
- **No framework lock-in for tokens.** Tokens are plain CSS custom properties —
  consumable from any CSS, no JS import required.
- **DS-first: core and apps are consumers.** Reusable UI/UX capability — interaction
  hooks, overlay surfaces, secondary headers, motion, controls (pickers,
  calendars) — ships from `@sovereignfs/ui`, or from core's shell when it is
  shell chrome. It is never implemented locally in an app: when a gap or defect
  is discovered while working in core or an app, the fix is designed as a
  design-system addition that it then consumes — not built locally "to be
  promoted later". An app keeps only consumption code and genuinely
  app-specific logic.

## Token architecture

Two tiers, all prefixed `--sv-*` (short, tied to the `sv` CLI identity; never
abbreviated after the prefix):

```
primitives.css   raw, context-free scales — the palette, spacing, type, radii
  --sv-grey-50 … --sv-grey-950 · --sv-blue-* · --sv-space-1 … --sv-space-16
  --sv-font-size-label/xs/caption/sm … --sv-font-size-2xl · --sv-font-weight-bold
  --sv-radius-sm/md/lg/xl/2xl/3xl/full
        │  mapped by
        ▼
semantic.css     contextual roles — what components and apps reference
  --sv-color-surface · --sv-color-text-primary · --sv-color-border
  --sv-color-accent · --sv-color-info-* · --sv-shadow-card/hover/popover …
```

- **Primitives** are fixed. Theming never overrides them.
- **Semantic tokens** are the **theming surface**. Dark mode and tenant theming
  override these values (at `:root` or under `[data-theme]`) — and because
  components only reference semantic tokens, nothing else changes.
- **Reference semantic colour tokens, not primitive colours**, in components and
  app CSS. The scale tokens (`--sv-space-*`, `--sv-radius-*`,
  `--sv-font-size-*`) are theme-stable and used directly — they have no separate
  semantic layer because they don't change per theme.
  - **Exception:** `--sv-radius-sm` through `--sv-radius-3xl` are proportional
    to `--sv-radius-scale` (default `1`, today's values), which an instance's
    corner-radius preset (None/XS/S/M/L) can override at `:root`, the same way
    `--sv-color-accent` is overridden. Component and app code is unaffected:
    keep referencing `--sv-radius-sm` etc. by name, never `--sv-radius-scale`
    directly. `--sv-radius-full` (avatars, pills) is not part of the scale and
    stays fixed regardless of the preset.
  - **Exception:** every `--sv-font-size-*` is `rem`-based, so it scales with
    `--sv-text-size-scale` (default `1`; `1.125` at `[data-text-size='large']`,
    `1.25` at `[data-text-size='larger']`) — the user's in-app text-size
    preference, applied pre-paint the same way `[data-theme]` is. Unlike the radius exception, this
    also scales `--sv-space-*` and `--sv-radius-*`, since rem resolves against
    the root element's actual font-size, not a per-token override — see
    `packages/ui/src/tokens/primitives.css`'s comment on `--sv-text-size-scale`.

The tokens ship as plain `.css` files. An app's root layout loads them once
(`@sovereignfs/ui/tokens.css`, which imports primitives then semantic) so the
variables are available globally to its pages.

## Token reference

### Primitive tokens (`src/tokens/primitives.css`)

| Group         | Tokens                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Palette       | `--sv-white`, `--sv-black`, `--sv-grey-50` … `--sv-grey-950`                                                                                         |
| Status/info   | `--sv-red-*`, `--sv-amber-*`, `--sv-green-*`, `--sv-blue-*` — see semantic layer for use                                                             |
| Spacing (4px) | `--sv-space-1` (4px) … `--sv-space-16` (64px) — steps 1,2,3,4,5,6,8,10,12,16                                                                         |
| Font family   | `--sv-font-family` (Hanken Grotesk → system-ui), `--sv-font-family-mono` (JetBrains Mono → ui-monospace)                                             |
| Font size     | `--sv-font-size-2xs` (10px), `-label` (11px), `-xs` (12px), `-caption` (13px), `-sm` (14px), `-md` (16px), `-lg` (18px), `-xl` (20px), `-2xl` (24px) |
| Font weight   | `--sv-font-weight-regular` (400), `-medium` (500), `-semibold` (600), `-bold` (700)                                                                  |
| Radius        | `--sv-radius-sm` (6px), `-md` (8px), `-lg` (11px), `-xl` (12px), `-2xl` (14px), `-3xl` (20px), `-full`                                               |
| Border width  | `--sv-border-width-hairline` (1px) — referenced instead of a literal border width                                                                    |
| Icon size     | `--sv-icon-size-xs` (12px), `-sm` (16px), `-md` (20px), `-lg` (24px)                                                                                 |

**Font families:** the Sovereign typeface is **Hanken Grotesk**, and the design system
carries it: `tokens/fonts.css` declares it from variable font files shipped in the package
(`fonts/`, SIL Open Font License 1.1), and `tokens.css` loads it, so using the tokens is using
the font, with nothing for an operator to supply and no request to another site. `--sv-font-family`
is exactly

```
'Hanken Grotesk', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif
```

(the fallbacks apply only while the font loads). `--sv-font-family-mono` names JetBrains Mono,
which is not bundled and falls back to the system's monospace. It is enforced, not advised:
`pnpm design:tokens:check` fails when the token is anything else, when `fonts.css` is missing, names
another family, points at another site or at a file that is not there, when `tokens.css` does not
load it, and when any component or app CSS names a family other than through
`var(--sv-font-family…)` or `inherit` (the `font` shorthand included). A page that imports only the
semantic tokens, not `tokens.css`, must import `tokens/fonts.css` too. Form controls do not inherit
the page's font in a browser unless told to, so an app's global CSS sets
`font-family: inherit` on `input, textarea, select, button`.

**Typography hierarchy — chrome vs. content:** the persistent app chrome (the
instance brand name in the sidebar / mobile header) and a page or overlay's
own `<h1>` deliberately sit on different steps of the type scale. This is a
design decision, not an oversight — don't "fix" it by making them match.

| Element                              | Token                       | Why                                                                               |
| ------------------------------------ | --------------------------- | --------------------------------------------------------------------------------- |
| Brand name (sidebar / mobile header) | `--sv-font-size-md` (16px)  | Wayfinding, not content — present and recognisable, never competing for attention |
| Page / overlay title (`<h1>`)        | `--sv-font-size-2xl` (24px) | The primary thing on the screen — carries the strongest visual weight             |

Persistent chrome should never be the largest text on a page. If a change
makes the brand name the same size as (or larger than) a page title, that's a
hierarchy regression, not a fix.

**Radius scale guidance:**

| Token              | Value  | Use                               |
| ------------------ | ------ | --------------------------------- |
| `--sv-radius-sm`   | 6px    | badge, tag                        |
| `--sv-radius-md`   | 8px    | button, input                     |
| `--sv-radius-lg`   | 11px   | sidebar icon, small card          |
| `--sv-radius-xl`   | 12px   | card, panel                       |
| `--sv-radius-2xl`  | 14px   | popover                           |
| `--sv-radius-3xl`  | 20px   | bottom sheet (Drawer top corners) |
| `--sv-radius-full` | 9999px | pill, avatar                      |

### Semantic tokens (`src/tokens/semantic.css`)

| Token                       | Light                  | Dark                   | Role                                                                      |
| --------------------------- | ---------------------- | ---------------------- | ------------------------------------------------------------------------- |
| `--sv-color-surface`        | white                  | grey-950               | Default background                                                        |
| `--sv-color-surface-sunken` | grey-50                | grey-900               | Recessed areas                                                            |
| `--sv-color-surface-raised` | white                  | grey-900               | Cards, popovers                                                           |
| `--sv-color-text-primary`   | grey-950               | grey-50                | Primary text                                                              |
| `--sv-color-text-muted`     | grey-500               | grey-400               | Secondary text                                                            |
| `--sv-color-text-subtle`    | grey-400               | grey-600               | Tertiary / de-emphasised text                                             |
| `--sv-color-text-on-accent` | white                  | grey-950               | Text on accent fills                                                      |
| `--sv-color-border`         | grey-200               | grey-800               | Hairline borders                                                          |
| `--sv-color-border-strong`  | grey-300               | grey-700               | Emphasised borders                                                        |
| `--sv-color-accent`         | grey-900               | grey-50                | Brand / interaction colour                                                |
| `--sv-color-accent-hover`   | grey-700               | grey-200               | Accent hover state                                                        |
| `--sv-color-accent-subtle`  | color-mix (accent 12%) | color-mix (accent 12%) | Tinted background paired with `--sv-color-accent` text, e.g. badges/chips |
| `--sv-color-focus-ring`     | grey-900               | grey-100               | Focus outline                                                             |
| `--sv-color-scrim`          | composed rgba          | composed rgba          | Dialog backdrop overlay                                                   |
| `--sv-shadow-card`          | composed shadow        | composed shadow        | Card elevation                                                            |
| `--sv-shadow-hover`         | composed shadow        | composed shadow        | Card hover lift (e1)                                                      |
| `--sv-shadow-popover`       | composed shadow        | composed shadow        | Floating panels (e2)                                                      |
| `--sv-shadow-overlay`       | composed shadow        | composed shadow        | Dialog / overlay elevation                                                |
| `--sv-shadow-control`       | composed shadow        | composed shadow        | Small interactive-control shadows, e.g. Toggle thumb                      |
| `--sv-button-shadow`        | `none`                 | `none`                 | `Button`'s own shadow; a no-op default, set by a theme preset             |
| `--sv-button-press-x`       | `0`                    | `0`                    | `Button`'s `:active` press-offset X; a no-op default                      |
| `--sv-button-press-y`       | `0`                    | `0`                    | `Button`'s `:active` press-offset Y; a no-op default                      |
| `--sv-color-syntax-marker`  | grey-500               | grey-400               | Punctuation, comments and line numbers in `SourceEditor`                  |
| `--sv-color-syntax-heading` | red-700                | red-200                | Headings in `SourceEditor`                                                |
| `--sv-color-syntax-link`    | blue-800               | blue-200               | Links and addresses in `SourceEditor`                                     |
| `--sv-color-syntax-code`    | green-800              | green-200              | Code and quoted values in `SourceEditor`                                  |
| `--sv-color-syntax-keyword` | amber-800              | amber-200              | Keywords and tags in `SourceEditor`                                       |

### Status colours

A minimal error (red), warning (amber), and success (green) palette for banners, badges, and inline validation. Always reference these tokens — never hardcode colour hex in a component or app.

| Token                        | Light     | Dark      | Role                              |
| ---------------------------- | --------- | --------- | --------------------------------- |
| `--sv-color-error-surface`   | red-100   | red-950   | Error banner / badge background   |
| `--sv-color-error-text`      | red-800   | red-200   | Text on error surface             |
| `--sv-color-error-border`    | red-200   | red-700   | Error surface border              |
| `--sv-color-warning-surface` | amber-100 | amber-950 | Warning banner / badge background |
| `--sv-color-warning-text`    | amber-800 | amber-200 | Text on warning surface           |
| `--sv-color-warning-border`  | amber-200 | amber-900 | Warning surface border            |
| `--sv-color-success-surface` | green-100 | green-950 | Success banner / badge background |
| `--sv-color-success-text`    | green-800 | green-200 | Text on success surface           |
| `--sv-color-success-border`  | green-200 | green-900 | Success surface border            |
| `--sv-color-info-surface`    | blue-100  | blue-950  | Info banner / badge background    |
| `--sv-color-info-text`       | blue-800  | blue-100  | Text on info surface              |
| `--sv-color-info-border`     | blue-200  | blue-900  | Info surface border               |

These tokens are backed by `--sv-red-*`, `--sv-amber-*`, `--sv-green-*`, and `--sv-blue-*` primitive swatches defined in `primitives.css`. The primitives are fixed across themes; only the semantic mapping changes.

**WCAG 2.1 AA contrast commitment:** every status colour pair satisfies the minimum contrast requirements — 4.5:1 for text (≥18px bold or ≥24px regular), 3:1 for UI components and graphical objects. Test with the `--sv-color-*-text` token over its matching `--sv-color-*-surface`.

### Accessibility

#### Focus visible

Every interactive component in `@sovereignfs/ui` exposes a `:focus-visible` outline referencing `--sv-color-focus-ring`. Apps must do the same — never suppress the focus ring with `outline: none` without providing an equivalent visible indicator.

```css
/* Reference implementation (used in Button, Input, etc.): */
:focus-visible {
  outline: 2px solid var(--sv-color-focus-ring);
  outline-offset: 2px;
}
```

#### Reduced motion

Animated components honour `prefers-reduced-motion: reduce`. The `OfflineBanner` slide-in animation is suppressed when the user has requested reduced motion. Any new animated component must follow the same pattern:

```css
@media (prefers-reduced-motion: reduce) {
  .myComponent {
    animation: none;
    transition: none;
  }
}
```

#### Per-component a11y contract

| Component             | Role / element                                     | Keyboard                                                                              | ARIA                                                                                                   | Focus order                                                           |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `Button`              | `<button>`                                         | Enter / Space activate                                                                | `disabled` attribute                                                                                   | Natural                                                               |
| `Input`               | `<input>`                                          | Standard field editing                                                                | `type`, `required`, `aria-invalid` via parent                                                          | Natural; label via `htmlFor`+`id`                                     |
| `Textarea`            | `<textarea>`                                       | Standard field editing                                                                | `required`, `aria-invalid` via parent                                                                  | Natural; label via `htmlFor`+`id`                                     |
| `CodeTextarea`        | `<textarea>`                                       | Standard field editing; preserves whitespace                                          | `required`, `aria-invalid` via parent                                                                  | Natural; label via `htmlFor`+`id`                                     |
| `SourceEditor`        | `<textarea>` over an `aria-hidden` copy            | Native editing; Tab leaves; Ctrl/Cmd `]` `[` indent; Enter continues a list or quote  | `required`, `aria-invalid`, `aria-describedby`                                                         | A label: `FormField`, `aria-label` or `aria-labelledby`               |
| `CompareView`         | `role="table"` with column headers                 | Tab to each fold; Enter or Space opens it                                             | Each changed line says Removed or Added with its number                                                | Table named by the two labels                                         |
| `MergeView`           | `fieldset` per conflict, native radios             | Native radio keys; Tab between conflicts                                              | `role="status"` counts the open conflicts                                                              | Each conflict's legend; the written text's field is labelled          |
| `MarkdownEditor`      | Toolbar over a `textbox` (rich), or `SourceEditor` | Toolbar is one Tab stop, arrows move in it; Escape then Tab leaves a list or table    | The editor is named by `aria-label`; a refused text says why in `role="status"`                        | View switch, toolbar, text                                            |
| `TagInput`            | `<input>` + chip buttons                           | Enter/comma add; Backspace removes last chip when empty; chip buttons remove values   | `aria-describedby`/`aria-invalid` forwarded to the inner input; validation messages use `role="alert"` | Natural through input and chip buttons                                |
| `SuggestionInput`     | `role="combobox"` + `role="listbox"` panel         | ArrowUp/ArrowDown cycle options; Enter selects active (or the create row); Esc closes | `aria-expanded`, `aria-controls`, `aria-activedescendant`, options use `role="option"`/`aria-selected` | Natural; panel is non-modal, doesn't trap focus                       |
| `IconPicker`          | `<button>` trigger + `role="listbox"` panel        | Standard button activation opens/closes; options are plain buttons, Tab-navigable     | `aria-haspopup`, `aria-expanded` on trigger; options use `role="option"`/`aria-selected`               | Natural; panel is non-modal, doesn't trap focus                       |
| `QuantityStepper`     | `<input type="number">` + two buttons              | Standard number-field editing; +/- buttons are a convenience, not the only input path | `aria-label` required on the field; buttons use `aria-label="Increase/Decrease {label}"`               | Natural                                                               |
| `CheckableListRow`    | `role="checkbox"` on the row                       | Space/Enter toggles                                                                   | `aria-checked`, `aria-label` (the item label), `aria-disabled` when disabled                           | Natural; `trailing` slot's own controls sit outside the checkbox role |
| `NavList`             | `<nav>` + `<a>` rows (or `renderLink` override)    | Standard link activation                                                              | `aria-label` on the `<nav>`; `aria-current="page"` on the active row (`variant="static"` only)         | Natural                                                               |
| `StatusBadge`         | `<span>`                                           | N/A                                                                                   | Optional `aria-label` for abbreviated visible labels                                                   | N/A                                                                   |
| `BalanceChip`         | `<span>`                                           | N/A                                                                                   | Plain text content conveys the owed/owes/settled state — no separate `aria-label` needed               | N/A                                                                   |
| `CurrencyInput`       | `<input>` (via `Input`)                            | Standard field editing                                                                | Forwards all `Input` props, incl. `aria-label`/`required`/`aria-invalid`                               | Natural; label via `htmlFor`+`id` or `aria-label`                     |
| `SplitMethodSelector` | `role="radiogroup"` (via `SegmentedControl`)       | Standard `SegmentedControl` keyboard support                                          | Same as `SegmentedControl`; `aria-label` defaults to `"Split method"`                                  | Natural                                                               |
| `MemberMultiSelect`   | List of `Checkbox` rows                            | Standard checkbox keyboard support per row                                            | Each row delegates to `Checkbox`'s own label/`htmlFor` pairing                                         | Natural                                                               |
| `SplitPane`           | `<section>` panes + resize button                  | Drag resize button; ArrowLeft/ArrowRight resize; Home/End min/max                     | Pane labels; resize button label includes the current primary-pane percentage                          | Resize button participates when resizable                             |
| `FormField`           | `<label>` + `<div>` wrapper                        | N/A (delegates to its `children` control)                                             | Generates `id`/`aria-describedby`/`aria-invalid`, passed to the control via the render-prop `children` | Natural                                                               |
| `Dialog`              | `role="dialog"`                                    | Esc close, Tab/Shift-Tab trap                                                         | `aria-modal="true"`, `aria-label` required                                                             | First focusable on open; restore on close                             |
| `Drawer`              | `role="dialog"`                                    | Esc close, Tab/Shift-Tab trap                                                         | `aria-modal="true"`, `aria-label` required                                                             | First focusable on open; restore on close                             |
| `Icon`                | SVG                                                | Not focusable                                                                         | `aria-hidden` (decorative) or `aria-label`+`role="img"` (meaningful)                                   | N/A                                                                   |

**Label association:** prefer `FormField` — it generates the `id` (via `useId()` if none is given) and passes `{ id, 'aria-describedby', 'aria-invalid', required }` to the control through its render-prop `children`, so the label, hint, and error stay correctly wired without any manual `htmlFor` bookkeeping:

```tsx
<FormField label="Email" hint="We'll never share this.">
  {(field) => <Input {...field} type="email" />}
</FormField>
```

For a bare control outside `FormField` (e.g. `Input` used standalone), pair it with an explicit `htmlFor` on the label — `jsx-a11y` cannot trace through the custom wrapper to verify implicit association:

```tsx
<label htmlFor="user-email">
  Email
  <Input id="user-email" type="email" />
</label>
```

## Building a component

1. **Location:** `src/components/<Name>/<Name>.tsx` with a co-located
   `<Name>.module.css` and `<Name>.test.tsx`.
2. **Start from shadcn/ui when it has the component** (RFC 0013); see
   [Taking a component from shadcn/ui](#taking-a-component-from-shadcnui). Otherwise
   style it with a `.module.css` file: no inline styles, no CSS-in-JS.
3. **Tokens only.** Every colour, space, and radius value must be a `--sv-*`
   token reference. `pnpm design:tokens:check` (below) enforces this in CI.
   Documented exceptions — fixed `px` values that are legitimately below the
   scale or describe a control's own geometry, not a design value:
   - hairline borders (`border: 1px solid …`) and focus-ring widths/offsets
     (`outline-width`, `outline-offset`);
   - fixed affordance dimensions (checkbox/toggle/avatar/icon sizes, e.g.
     `width: 18px` for a toggle thumb);
   - alignment micro-adjustments (`left: 2px`, `margin-top: -1px`) that
     position a control detail relative to its own border;
   - animation transform distances (`translateX(16px)`) computed from the
     component's own fixed dimensions, not a design token.

   Anything else — a colour, a spacing gap, a border-radius — must be a
   token. `pnpm design:tokens:check` also fails on hardcoded hex/`rgb()`
   colour literals in `packages/ui/src/components` and `apps/` — the check
   isn't limited to the design system package itself, since a hardcoded
   literal in core's pages is the same drift with the same fix (add or reuse
   a token).

4. **RSC-safe.** Keep components presentational and prop-forwarding. Add
   `'use client'` only when the component genuinely needs hooks or browser state.
5. **Accessibility.** Use the correct element/role, a visible `:focus-visible`
   state, and a `:disabled` treatment. Components must be keyboard-operable.
6. **Export** the component and its prop types from `src/index.ts`.
7. **Test** with Vitest + Testing Library. Component tests start with
   `// @vitest-environment jsdom`. At minimum, assert the component renders and
   exposes its key props.

`Button` is the reference implementation of all of the above.

### Taking a component from shadcn/ui

1. `pnpm ui:upstream add <name>` keeps shadcn's original in `packages/ui/upstream/`. Copy
   from it into `src/components/<Name>/`, under our name and our props.
2. **Classes take the prefix `ui:`** (`ui:flex ui:hover:bg-muted`) and are joined with `cn`
   from `src/lib/cn`. Two classes that set the same thing on one element are a mistake, and any
   test that draws the component fails on it: write the one or the other. Remove every `dark:`
   class: the tokens change with the theme.
3. **The theme is our tokens** (`packages/ui/tailwind.css`): shadcn's names (`bg-primary`,
   `text-muted-foreground`, `rounded-lg`) are mapped to them, and Tailwind's palette and
   breakpoints are switched off. `ui:phone:` is the one breakpoint. A control's height is
   `ui:h-control-sm`, `-md` or `-lg`, never a number.
4. **Use the plain element where no behaviour is needed** (a `<button>`, an `<input>`), and
   Base UI where it is: menus, dialogs, popovers, tabs.
5. `pnpm generate:ui-styles` compiles the classes into `src/tokens/components.css`, which is
   committed and which `tokens.css` brings. `pnpm playground` and `pnpm storybook` do it as
   you save.

`pnpm ui:upstream` says what shadcn has changed since, for you to judge; it changes nothing
here.

### Token validation

`pnpm design:tokens:check` (`scripts/design-tokens-check.ts`, with the checks in
`scripts/lib/design-tokens.ts`) scans every `var(--sv-...)` reference in
`packages/ui/src` and `apps/` and fails if it doesn't resolve to a token
actually defined in `packages/ui/src/tokens/{primitives,semantic}.css`. The
exceptions are listed in the script, each with its reason: tokens set at
runtime from JavaScript, the shell's layout namespace (`--sv-shell-*` and
`--sv-dialog-inset-*`, set by the app that owns the shell; see
[`--sv-dialog-inset-top`](#--sv-dialog-inset-top) below), and the one token
`Dialog` declares for `PageContainer`. It also fails on hardcoded
hex/`rgb()`/`rgba()` colour literals in `.module.css` files under
`packages/ui/src/components` and `apps/`. `packages/ui` is checked because
every app inherits whatever ships there; core's pages are checked because a
literal reached for under time pressure instead of a token is exactly how a
screen ends up half-adhering to the design system, and it's cheaper to catch
mechanically than in review. It runs in CI and as part of `pnpm verify:push`
(the pre-push hook).

## Icon system

The design system ships a curated set of **[Lucide](https://lucide.dev)** icons as
inline, RSC-safe SVG components. `lucide` is a build-time devDependency only — the
published `@sovereignfs/ui` package carries zero runtime or peer icon dependencies.

### `<Icon>` component

```tsx
import { Icon } from '@sovereignfs/ui';

// Decorative — described by surrounding text; hidden from screen readers.
<Icon name="house" size="lg" aria-hidden />

// Meaningful — standalone affordance; announced by screen readers.
<Icon name="log-out" size="md" aria-label="Sign out" />
```

**Props:**

| Prop          | Type                           | Default  | Description                                                   |
| ------------- | ------------------------------ | -------- | ------------------------------------------------------------- |
| `name`        | `IconName`                     | required | Name from the curated icon set                                |
| `size`        | `"xs" \| "sm" \| "md" \| "lg"` | `"md"`   | Binds to `--sv-icon-size-*` tokens (12 / 16 / 20 / 24px)      |
| `className`   | `string`                       | —        | Additional CSS class on the SVG                               |
| `aria-hidden` | `true`                         | —        | Decorative use — provide one of `aria-hidden` or `aria-label` |
| `aria-label`  | `string`                       | —        | Meaningful use — adds `role="img"` automatically              |

**Color** follows `currentColor` — an icon inherits the text color of its container
and recolors with theme changes automatically. No extra CSS required.

### Token binding

Icons use the `--sv-icon-size-*` primitive scale tokens:

| Token               | Value | Use                                     |
| ------------------- | ----- | --------------------------------------- |
| `--sv-icon-size-xs` | 12px  | Inline metadata (e.g. a due-date badge) |
| `--sv-icon-size-sm` | 16px  | Inline with body text                   |
| `--sv-icon-size-md` | 20px  | Standard affordance (default)           |
| `--sv-icon-size-lg` | 24px  | Prominent / standalone                  |

### Curated icon set

The icon list lives in `scripts/icon-list.ts`. To add an icon:

1. Add the Lucide kebab-case name to the list.
2. Run `pnpm generate:icons`.
3. Commit the new file in `packages/ui/src/components/Icon/icons/` alongside the
   updated `index.ts`.

The set is intentionally small — add only icons core's pages or an app
actively uses.

**Current icons:** `house`, `settings`, `log-out`, `chevron-right/left/down/up`,
`x`, `check`, `plus`, `trash-2`, `pencil`, `rotate-ccw`, `search`, `user`,
`shield`, `lock`, `eye`, `eye-off`, `mail`, `bell`, `activity`, `package`,
`grid-2x2`, `info`, `alert-triangle`, `calendar`, `sliders-horizontal`,
`ellipsis-vertical`, `external-link`, plus a `file`/`upload` pair and a curated
set of item and category icons — see `scripts/icon-list.ts` for the full,
authoritative list.

### App-identity images vs UI-affordance icons

There is an explicit split between two kinds of images:

- **UI-affordance icons** (home, settings, close, …) — use `<Icon name="…">`.
- **App logos** — the image an app registers for its launcher tile (core-app
  §3.8). It is an image the app's author supplied, so it is untrusted: render
  it as `<img src="…" alt="">` and **never** inject the SVG markup with
  `dangerouslySetInnerHTML`. Core sanitises uploaded SVG before it is stored
  (core-app §3.14). A monogram is the fallback when an app has no logo.

### Lucide license

Lucide is ISC-licensed. The attribution is in `packages/ui/NOTICE`, which ships
with the published package.

## Theming

Theming swaps **semantic** token values; components never change.

**Dark mode** ships in `semantic.css` as a `[data-theme='dark']` block. Set the
attribute on a root element to switch:

```html
<html data-theme="dark">
  …
</html>
```

**Instance theming** works the same way: an instance overrides semantic
tokens at `:root` (for example, giving the instance a brand colour by setting
`--sv-color-accent`). Primitives stay fixed; only the semantic layer is
overridden. Because every component references the semantic layer, a theme is
purely a set of CSS variable values — no component or build changes required.

**Theme presets** generalize this into a closed, built-in set of full visual
identities — `default` and `neobrutalism` — each bundling border width, shadow
shape, and corner radius together, defined once in
`packages/ui/src/tokens/theme-presets.ts` and consumed both as generated CSS
(`[data-theme-preset='neobrutalism']`, for Storybook and standalone use) and as
a plain TS object an app can inject at `:root` itself — never as an `<html>`
attribute in production. A configured accent colour and radius preset continue
to override the chosen preset's own defaults for those specific tokens. Core
does not offer presets, colours or text size to its operators in Phase 1
(core-app §3.16).

**Important — `--sv-radius-scale` and any future preset token that composes
into another token via `calc()` can only be overridden at the actual `:root`
element (`<html>`), never a scoped/nested wrapper.** `--sv-radius-sm` through
`-3xl` are each `calc(var(--sv-radius-scale) * ...)`, declared once at
`:root` in `primitives.css` — a custom property referenced inside another
custom property's `calc()` resolves using the value cascaded at the element
where the _outer_ property is declared, not re-resolved per descendant. See
`.storybook/preview.ts`'s `withRadius`/`withThemePreset` decorators for the
reference implementation of this constraint. Leaf tokens (e.g.
`--sv-border-width-hairline`, `--sv-button-shadow`) have no such restriction.

---

## Using the design system in an app

`@sovereignfs/ui` works as an ordinary npm dependency in any React app,
including one that has no relationship with Sovereign: it needs no core
session, no core package, and no provider. Core's own pages use it exactly
this way. Check `npm view @sovereignfs/ui` for the current version.

### Installation

```bash
npm install @sovereignfs/ui
```

### Importing tokens

The package exports a standalone tokens stylesheet — import it once, at
your app's root:

```ts
import '@sovereignfs/ui/tokens.css';
```

This pulls in both tiers (primitives then semantic). If you only need one
tier directly, `@sovereignfs/ui/tokens/primitives.css` and
`@sovereignfs/ui/tokens/semantic.css` are separately importable too.

### No root provider required

Every component in `@sovereignfs/ui` is a pure CSS-variable/props consumer —
there is no root wrapper to mount, and none is required to use components
anywhere. The one exception is `useToast`, which needs a `ToastProvider` above
it. The package depends on no other Sovereign package. If a future component
needs shared context (theme, density, locale), introducing it would be a
breaking change ([specification §6.3](specs/design-system.md)), not something
to assume silently.

### Hooks are framework-independent

`useIsMobile`, `useIsOffline`, `useLongPress`, `useDoubleTapHandler`, and
`useCommitOnEnterOrBlur` have no dependency on any other package in this
monorepo — they're safe to use in any React 19 app.

### Dark mode

Dark mode is driven by a `[data-theme='dark']` attribute (see
[Theming](#theming) above). The app sets it on its own root:

```ts
document.documentElement.dataset.theme = 'dark'; // or 'light'
```

There's no built-in `prefers-color-scheme` auto-detection — that choice
(system preference vs. explicit toggle vs. always-light) is left to the
consuming app.

### No same-origin asset dependencies

`@sovereignfs/ui` has no `fetch()`, `new URL()`, or `src="/…"`-style
relative asset reference anywhere in its source. Icons in particular
([Icon system](#icon-system)) are
bundled as inline SVG React components at build time — no icon font, sprite
sheet, or CDN request, and no dependency on being served from the same
origin as any Sovereign instance.

### Minimal example

```tsx
import '@sovereignfs/ui/tokens.css';
import { FormField, Input, Button } from '@sovereignfs/ui';

function ExampleForm() {
  return (
    <form>
      <FormField label="Email" id="email">
        {(field) => <Input {...field} type="email" name="email" />}
      </FormField>
      <Button type="submit">Submit</Button>
    </form>
  );
}
```

### Pages before sign-in

An app that signs people in, or stands beside a sign-in, draws its pages with the
auth components, so every Sovereign app's sign-in looks the same: `AuthCard` (a
centred card with a mark, a title, an optional lead and the legal links),
`AuthForm` of `AuthField`s (label above, optional hint, error and a link on the
label's right such as "Forgot password?"), `AuthButton`, `AuthDivider`,
`AuthFooter`, `AuthLink` and `AuthLinkButton`, `AuthNotice` and `AuthError` for
what the person is told, and `AuthCodeInput` for a one-time code. The mark is a
slot: `BrandBadge` (the first letter of the name, or the letters of `mark`) when there is no logo.
`legal={false}` leaves out the privacy and terms links for an app that has no such
pages.

The whole forms are components too, the same in core and every app (RFC 0007): `SignInForm` draws the sign-in and hands
the email and password to `onSubmit`; the consumer signs in with `@sovereignfs/auth/client` and passes back `pending`,
`error` and `unverified`. Links come from `renderLink`, so a Next app passes its `Link`. A form never sends anything
itself. `SignUpForm`, `ForgotPasswordForm`, `ResetPasswordForm` and `TwoFactorForm` work the same way. Nor may the
browser send one before the page is running, which would put the password in the address: until then a submit
`AuthButton`, and the buttons of `ChangePasswordForm` and `LinkSovereignPanel`, are off. A form meant to work without a
script uses `Button`. A script of someone else’s can send a form past its button, so `AuthForm` (unless given a `method`
or an `action`), `ChangePasswordForm`, `LinkSovereignPanel` and the password step of `TwoFactorPanel` are
`method="post"`, which keeps what is typed out of the address. On the account pages, `SessionsPanel` takes the app's
server actions (each answers an `ActionResult`) and the person's `timeZone` (UTC without one; its times are written the
same on the server and in the browser), `ChangePasswordForm` hands the two passwords to the app, and `TwoFactorPanel`
and `ProfilePanel` take their steps as functions.

```tsx
<AuthCard brand={<BrandBadge name="Fjord" mark="Fj" />} title="Sign in to Fjord" legal={false}>
  <AuthForm onSubmit={onSubmit}>
    <AuthField label="Email">{(control) => <Input {...control} type="email" required />}</AuthField>
    <AuthField label="Password" aside={<a href="/forgot-password">Forgot password?</a>}>
      {(control) => <Input {...control} type="password" required />}
    </AuthField>
    <AuthButton type="submit">Sign in</AuthButton>
  </AuthForm>
</AuthCard>
```

### Stability

What is stable, what is experimental and what a version number promises are in
the [specification](specs/design-system.md) (§3 and §4). In short: an export is
experimental unless it is listed as stable there, a patch never breaks anything,
and every breaking change comes with a note in [`docs/upgrade.md`](upgrade.md).

---

## Instance identity tokens

The `--sv-instance-*` namespace is a separate tier from `--sv-color-*`. Instance
tokens hold **URLs** (logo and favicon paths), not colours. They are set once
by the operator in the Console (core-app §3.12) — they do not change with dark
mode or user preferences.

```css
:root {
  --sv-instance-logo: none; /* URL of the light-theme logo */
  --sv-instance-logo-dark: none; /* URL of the dark-theme logo (falls back to --sv-instance-logo) */
  --sv-instance-favicon: none; /* URL of the favicon */
}
```

Core sets these at `:root` from the instance settings it stores. An app that
wants the instance's look reads the published values (core-app §3.13) and sets
the same variables itself.

### Why a separate namespace?

| Property    | `--sv-color-*`        | `--sv-instance-*` |
| ----------- | --------------------- | ----------------- |
| Value type  | Colour (`#hex`, HSL)  | URL (`url(…)`)    |
| Changes on  | Dark mode, user prefs | Operator deploy   |
| Theming use | Dynamic swap          | Static identity   |

Mixing URL values into the colour namespace would conflate two concerns and
confuse app developers — a colour picker returns `#hex`, not a `url()`.

### Using instance tokens in CSS

```css
/* In a CSS module */
.logo {
  background-image: var(--sv-instance-logo);
  background-size: contain;
  width: 36px;
  height: 36px;
}
```

> **Note:** `--sv-instance-logo` is a CSS `url()` value, so it works in
> `background-image` but not in `src` attributes directly. Use the logo
> address core publishes (core-app §3.13) in HTML `<img>` tags, and pass the
> instance name as a string prop.

### Instance name

**The instance name is a React prop, not a CSS custom property.** CSS custom
properties cannot supply rendered text content for HTML elements — they only
work with `content:` on pseudo-elements, which is too narrow for the shell
chrome. The layout reads it from the instance settings and passes it down as
a prop.

---

## Responsive & mobile

This section covers the design-system conventions for building mobile-responsive
UI — the breakpoint constant, the `Drawer` primitive, touch-target sizing, safe
areas, and dynamic viewport height.

### Breakpoint convention

Sovereign uses a **single mobile breakpoint: `768px`**.

```css
@media (max-width: 768px) {
  /* mobile styles */
}
```

All shell components (sidebar/header/footer, `Dialog` mobile sheet, `Drawer`)
flip at `768px`. Because CSS custom properties **cannot be used inside `@media`
conditions**, this value is a documented constant rather than a `--sv-*` token —
reference this doc, not a magic number. Per-component custom breakpoints are
rejected in design-system code reviews; a single documented threshold prevents
the 641–768px mismatch band that previously existed between the shell (`768px`)
and the `Dialog` (`640px`).

### Dynamic viewport height

Use `100dvh` (with a `100vh` fallback) instead of `100vh` for full-screen
surfaces. Mobile browser UI (address bar, tab strip) and the virtual keyboard
shrink `100vh`; `dvh` tracks the actual available height:

```css
.fullBleed {
  min-height: 100vh; /* fallback for older engines */
  min-height: 100dvh;
}
```

The shell already uses this convention; follow it in full-screen app UI.

### Safe-area insets

In standalone/fullscreen PWA mode, `viewport-fit=cover` extends content into the
notch and home-indicator areas. Apply `env(safe-area-inset-*)` to elements that
would otherwise collide with hardware:

```css
.header {
  padding-top: max(var(--sv-space-3), env(safe-area-inset-top));
}

.footer {
  padding-bottom: max(var(--sv-space-2), env(safe-area-inset-bottom));
}
```

Using `max(...)` means the inset only applies when it is larger than the base
padding — the element keeps its minimum spacing on devices without notches.

### Touch targets — `--sv-touch-target-min`

The primitive token `--sv-touch-target-min: 44px` is the minimum hit-area
dimension for icon-only interactive controls (avatar button, footer actions,
Drawer nav items). 44px matches the Apple HIG / Material Design / WCAG 2.5.5
guideline for reliable tap without precision pointing:

```css
.iconButton {
  min-width: var(--sv-touch-target-min, 44px);
  min-height: var(--sv-touch-target-min, 44px);
}
```

This applies on mobile. Desktop icon-only controls (sidebar icons) can be
smaller because mouse interaction is more precise.

### Control heights — `--sv-control-height-*`

Everything a person presses or types in is one of three heights, so that whatever stands in a row is level:

| Token                    | Mouse | Finger | For                                                         |
| ------------------------ | ----- | ------ | ----------------------------------------------------------- |
| `--sv-control-height-sm` | 32px  | 44px   | A control in a table's row or a dense toolbar, page numbers |
| `--sv-control-height-md` | 36px  | 44px   | Buttons, fields, menu rows, sidebar rows: the default       |
| `--sv-control-height-lg` | 40px  | 44px   | A page's one large action                                   |

They follow the primary pointer (`pointer: coarse`), so a control needs no media query of its own. Give a control a `height` or
`min-height` from these and no vertical padding to reach it: padding adds up differently with an icon in it. A button that is only an
icon is `<Button iconOnly aria-label="…">`, a square.

### Hover guard convention — `@media (hover: hover)`

Every `:hover` rule in `packages/ui` is wrapped in `@media (hover: hover)`.
Without the guard, a tap on a touch device generates a synthetic hover state
that **sticks** until the user taps elsewhere — a button stays visibly
"hovered" (often mid-transition to its darker/lighter hover color) after the
tap has already completed its action, reading as a stuck or broken control:

```css
/* Wrong — sticks after a tap on touch devices */
.button:hover {
  background-color: var(--sv-color-accent-hover);
}

/* Right */
@media (hover: hover) {
  .button:hover {
    background-color: var(--sv-color-accent-hover);
  }
}
```

`:focus-visible` and `:active` are never guarded — focus and press feedback
are wanted on every input type, hover feedback is not. When a selector
combines `:hover` with another pseudo-class in one rule (e.g. `.handle:hover,
.handle:focus-visible`), split it: only the `:hover` branch goes behind the
guard.

A hover-triggered _reveal_ (an element that is invisible until its container
is hovered, e.g. `DragHandleRow`'s drag handle) needs the same guard for a
different reason: `:not(:hover)` is unconditionally true wherever hover
doesn't exist at all, so an unguarded reveal-on-hover pattern never reveals
anything on a touch device. Gate the whole hide rule behind `@media (hover:
hover)` so the element defaults to visible when hover isn't available.

### Button and Checkbox touch ergonomics

`Button`:

- **Touch target** — `min-height: var(--sv-touch-target-min, 44px)` under
  `@media (pointer: coarse)` (all sizes, including `sm`).
- **`:active` pressed state** — a `color-mix()`-darkened background per
  variant, unguarded (touch and mouse both want press feedback; see
  [Hybrid devices](#gap-checkbox-hit-area) below for why this is safe on
  desktop).
- **`loading`** — new boolean prop. Disables the button, sets `aria-busy`,
  and renders a small `currentColor` spinner before the children (children
  stay mounted and visible — the spinner doesn't replace them). The spinner
  takes the button's own text colour, so it is seen in every variant.
- **`touch-action: manipulation`** — removes the ~300ms double-tap-to-zoom
  delay on touch.

`Checkbox`:

- **Hit-area expansion, not box growth.** <a id="gap-checkbox-hit-area"></a>
  The visible box stays 18px (task rows align it to the pixel against header
  icons — growing the box would shift layout). The invisible native
  `<input type="checkbox">` lies over the box, centred on it, and is as large as
  a touch target under `@media (pointer: coarse)` (`src/lib/choice.ts`, which
  `RadioGroup` shares).

Both expansions gate on `(pointer: coarse)` — the **primary** pointer, not
`(any-pointer: coarse)`. A touchscreen laptop with a mouse/trackpad as its
primary pointer keeps desktop density; only a device whose primary input is
actually a finger gets the larger target. This also means `Button`'s new
`:active` state renders on a plain mouse click, not just touch — that is
intended pressed-state feedback, not a mobile-only affordance.

### Interaction hooks

Touch gesture handling is deceptively easy to get wrong — a naive long-press
timer or a hand-rolled `matchMedia` check reliably misfires in ways that read
as "the app feels janky." These hooks carry the fixes so no app has to
rediscover them. Per the DS-first principle (see "Design principles" above),
build touch gesture handling here, not in an app.

```tsx
import {
  useLongPress,
  useDoubleTapHandler,
  useSingleOrDoubleTap,
  useIsMobile,
  useIsOffline,
  useOfflineTileState,
  useCommitOnEnterOrBlur,
  OfflineGate,
  DeviceOnlyGate,
  DeviceStorageKeyGate,
} from '@sovereignfs/ui';
```

**`useLongPress({ onLongPress, delay?, moveTolerance?, suppressClickMs?, vibrate?, disabled? })`**
Returns a props object to spread onto the target element
(`onPointerDown`/`onPointerMove`/`onPointerUp`/`onPointerCancel`/`onPointerLeave`/
`onContextMenu`/`onClick`/`style`). Handles the failure modes a bare
`setTimeout` misses:

- **Movement tolerance** (`moveTolerance`, default 10px): a real finger jitters
  a few px even holding still — cancelling on _any_ movement makes the gesture
  misfire constantly.
- **`pointercancel`**, not just `pointerup`/`pointermove`/`pointerleave`: when
  the browser converts the touch into a scroll, the timer is cleared instead
  of firing mid-scroll.
- **OS callout suppression**: `onContextMenu` preempts Android's link/image
  context menu; the returned `style` sets `-webkit-touch-callout: none` (iOS
  link-preview), `user-select: none`, and `touch-action: manipulation` — but
  only when the device's primary pointer is coarse (`(pointer: coarse)`), so
  desktop mouse text-selection is never disabled by a hook that only matters
  for touch.
- **Time-boxed click suppression** (`suppressClickMs`, default 700ms): the
  click that may or may not follow a fired long-press is swallowed for a
  bounded window, not indefinitely — iOS often sends no click at all after a
  long hold, so a flag that only clears "on the next click" stays armed and
  silently eats the user's next unrelated tap.

```tsx
function Row({ onSelect }: { onSelect: () => void }) {
  const longPress = useLongPress({ onLongPress: onSelect });
  return <div {...longPress}>Hold to select</div>;
}
```

**`useDoubleTapHandler(onDoubleTap)`** / **`useSingleOrDoubleTap(onSingle, onDouble)`**
Desktop double-clicks report `e.detail === 2` natively; touch has no
equivalent signal, so double-tap is detected by timing two taps within 350ms.
Use `useDoubleTapHandler` when the single tap has no default action to cancel
(e.g. a colour swatch). Use `useSingleOrDoubleTap` when it does (e.g.
navigation) — it defers the single action by the double-tap window so a
following second tap can still preempt it; this means every single tap through
it incurs that latency, so reach for it only where the preemption is genuinely
needed.

**`useCommitOnEnterOrBlur(onCommit)`**
Returns `{ onKeyDown, onBlur }` to spread onto a quick-entry input/textarea so
Enter and losing focus both commit through the same callback. iOS Safari adds
its own "Previous / Next / Done" toolbar above the software keyboard whenever
more than one focusable field is nearby (a Sheet with several fields, a form,
etc.) — there is no supported way to suppress it, since it's WebKit's own
field-detection heuristic, not something the page controls. Tapping that
toolbar's Done/checkmark only ever fires a native `blur`; it is not a form
submit and dispatches no keydown, so a field that commits only on Enter
silently discards whatever was typed the moment a user dismisses the keyboard
that way instead of pressing the on-screen Return key — the two dismissal
paths look identical to the user but produce different outcomes.

```tsx
function AddTaskRow({ onAdd }: { onAdd: (title: string) => void }) {
  const [title, setTitle] = useState('');
  const commit = () => {
    const trimmed = title.trim();
    if (!trimmed) return; // onCommit owns its own empty no-op
    onAdd(trimmed);
    setTitle('');
  };
  const commitHandlers = useCommitOnEnterOrBlur(commit);
  return <input value={title} onChange={(e) => setTitle(e.target.value)} {...commitHandlers} />;
}
```

Use this for any input where Enter is the primary, sole way to commit (quick-add
rows, inline rename) — not for a field inside a form with its own always-visible
submit button (login, payment, a dialog's "Save"): there, losing focus should
**not** silently submit, so leaving blur alone is correct. `onCommit` is called
unconditionally on both Enter and blur; it owns any empty-value no-op itself, the
same way every call site's commit function already guards before doing anything.

**`useIsMobile(breakpointPx?)`** and **`MOBILE_BREAKPOINT_PX` (768)**
SSR-safe viewport check — defaults to `false` (desktop) until the client mounts
and reads the real viewport, matching every other SSR-safe hook in this
system. Defaults to the platform's single documented breakpoint (768px, see
above); pass a different value only when a layout genuinely needs its own
threshold.

**`useIsOffline()`**
SSR-safe `navigator.onLine` tracking — defaults to `false` (online) until the
client mounts and reads the real value, same SSR-safety pattern as
`useIsMobile`. Reflects only the browser's own signal: true whenever the OS
reports a network interface is up, even without real upstream connectivity
(e.g. Wi-Fi with no internet) — there is currently no better cross-browser
signal available. The shell's own `OfflineBanner` is built on this
hook rather than deriving connectivity separately; use it
directly for any other connectivity-reactive UI.

**`OfflineGate({ children, surfaceName?, className? })`**
Wraps a surface's content and swaps it for an `EmptyState` while
`useIsOffline()` is true, instead of rendering `children` against whatever
happens to be cached. Reach for this only where operating against stale data
is actively wrong — an administrative or settings surface (Console, Account)
whose content is a point-in-time snapshot with no way to signal it may be
stale — not for ordinary pages, where the shell's `OfflineBanner` informing the
user is enough and the content itself is still worth showing.

```tsx
<OfflineGate surfaceName="Console">
  <UserList />
</OfflineGate>
```

**`useOfflineTileState(offline, deviceOnlyAvailable)`**
Which of two app-tile states, if any, applies given an app's declared
offline tier: `'connectivity-dimmed'`
(a no-tier app, reactive and temporary, only while genuinely offline right
now) or `'capability-restricted'` (a `device-only` app on a surface without
the store it needs — static, unrelated to connectivity, and must never read
as "offline" to a user who plainly isn't). `deviceOnlyAvailable` is the
caller's own answer to whether the device-only tier is available here —
passed in rather than computed here, so this package depends on no app
runtime. The launcher's app tile and the shell's own Apps-drawer item both
apply this identically rather than each re-deriving the two states slightly
differently.

```tsx
const state = useOfflineTileState(app.offline, deviceOnlyAvailable);
// 'connectivity-dimmed' | 'capability-restricted' | null
```

**`DeviceOnlyGate({ children, surfaceName?, available, className? })`**
The `device-only`-tier counterpart to `OfflineGate`: blocks an app's own
content from rendering on a surface that can't provide the durable, encrypted,
device-auth-gated store that tier requires, showing an explanatory empty state
instead of a broken screen. A `device-only` app wraps its own root content
in this the same way the Console wraps its own in `OfflineGate` — an opt-in
pattern each surface applies to itself, not a platform-level route gate,
since a user can always reach a route directly (a bookmark, a deep link)
without passing through a launcher tile first. `available` is the same
value `useOfflineTileState` takes — **not a security boundary**; the actual
protection is that the data is encrypted and the key requires device auth to
release, independent of
whether this gate is present, bypassed, or never reached at all.

```tsx
<DeviceOnlyGate available={deviceOnlyAvailable} surfaceName="Wallet">
  <CardList />
</DeviceOnlyGate>
```

**`DeviceStorageKeyGate({ children, surfaceName?, status, setupAction?, className? })`**
The enrollment counterpart to `DeviceOnlyGate`: that gate checks whether the
`device-only` tier is available on this surface at all; this one checks
whether the user has actually set up their Device Storage Key — the one-time,
per-device secret every `device-only` app on that device shares. `status` is
the caller's own device-storage-key status — passed in rather than computed
here, same boundary `available` draws for `DeviceOnlyGate`. Enrollment is
centralized in one place, not per app — a `device-only` app never runs its own
enrollment ceremony; it wraps its own root content in this gate (typically
nested inside `DeviceOnlyGate`) and supplies `setupAction`, a link to that
place, for the `'not-set-up'` case.

`status` also carries a `'no-device-auth'` value — the hard-block case, where
the environment supports the tier but this device has no passcode,
fingerprint, or face unlock configured at all, so a key cannot be created
here regardless of what the user does in your app. Distinct from
`'not-set-up'` (which the user can fix by clicking through `setupAction`):
this one shows an explanatory message with **no** `setupAction`, since the
fix is a device settings change, not anything the enrollment page can help
with — the same reasoning `DeviceOnlyGate`'s "Phone only" message has no
action either.

```tsx
<DeviceOnlyGate available={deviceOnlyAvailable} surfaceName="Notes">
  <DeviceStorageKeyGate
    status={deviceStorageKeyStatus}
    surfaceName="Notes"
    setupAction={<Link href="/account/security">Set up Device Storage Key</Link>}
  >
    <NoteList />
  </DeviceStorageKeyGate>
</DeviceOnlyGate>
```

**`useSwipeReveal({ revealWidth, open, onOpen, onClose, disabled? })`**
Horizontal swipe-to-reveal for a row's trailing actions (e.g. Done/Delete on a
task or list row) — extracted from two independent
hand-rolled implementations. Returns `{ rowRef, handlers }` to
spread onto the row. Axis-locks after 8px of movement (horizontal vs.
vertical) so a vertical list scroll and this gesture never fight each other;
while locked horizontal, it writes the row's `transform` directly to the DOM
node during the drag (bypassing React re-renders, for 60fps tracking with no
per-pointermove render), and resolves open/closed only on release, past the
reveal's halfway point. `open` is fully controlled — this hook has no
internal open state — so a caller can close any other open row the moment a
different one opens (only one row's actions revealed at a time).

```tsx
const { rowRef, handlers } = useSwipeReveal({
  revealWidth: 88,
  open,
  onOpen: () => setOpen(true),
  onClose: () => setOpen(false),
});
<div ref={rowRef} {...handlers} style={{ transform: open ? 'translateX(-88px)' : undefined }}>
  Row content
</div>;
```

**`useSnapCarousel({ itemCount, onSettle?, debounceMs? })`**
Debounced "settled slide" detection over a native `scroll-snap-type: x`
container — extracted from independently
duplicated carousels. Momentum and rubber-banding
come entirely from the browser's own scroll physics; this hook only handles
"which slide did the user land on," via a passive `scroll` listener debounced
120ms by default (not the `scrollend` event, which pre-17.4 iOS
Safari/WKWebView doesn't support), deduped so a settle on the same index
isn't reported twice. Returns `{ scrollRef, scrollToIndex }` — attach
`scrollRef` to the scroll container; call `scrollToIndex` to jump
programmatically (e.g. from a dot indicator). This is the low-level primitive
`SwipableMobileCarousel` (below) wraps — reach for that compound component
directly for a route-driven carousel; use this hook directly only for a
simpler, non-route-synced swipeable strip.

```tsx
const { scrollRef, scrollToIndex } = useSnapCarousel({
  itemCount: slides.length,
  onSettle: (index) => setActiveIndex(index),
});
<div ref={scrollRef} style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory' }}>
  {slides.map((slide) => (
    <div style={{ scrollSnapAlign: 'start' }}>{slide}</div>
  ))}
</div>;
```

**`useReorderSensors({ mouseActivationDistancePx?, touchActivationDelayMs?, touchActivationTolerancePx? })`**
dnd-kit sensor set for a drag-reorder list, extracted after the identical
pattern turned up duplicated byte-for-byte across three separate screens. Returns dnd-kit's `sensors`
value — pass straight to `<DndContext sensors={...}>`. Bundles a MouseSensor
(handle-initiated, desktop) and a TouchSensor (long-press lift, mobile — dnd-
kit's built-in pointer sensor never implements native HTML5 Drag-and-Drop for
touch input, so this is what makes reordering usable on iOS PWA/Safari) with
a shared exclusion rule: a drag started inside an element marked `data-no-dnd`
is refused, so a nested interactive control (a visibility toggle, a delete
button) fires its own handler instead of lifting the row. A bare call keeps
the values those screens already shipped: 8px mouse activation distance,
300ms touch long-press delay, 8px touch drift tolerance. The exclusion
predicate is also exported standalone as `shouldHandleDndEvent(target)` for
unit testing without spinning up dnd-kit.

```tsx
const sensors = useReorderSensors();
<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
  <SortableContext items={ids} strategy={verticalListSortingStrategy}>
    {/* rows — a nested toggle/button opts out of drag via data-no-dnd */}
  </SortableContext>
</DndContext>;
```

`@dnd-kit/core`/`@dnd-kit/sortable` are optional peer dependencies of
`@sovereignfs/ui` — a consumer must install them itself (the package never
bundles dnd-kit, so exactly one shared `DndContext` module instance is used
across the app).

### Mobile carousel & responsive fork

Some views are route-based on web but want a genuinely different mobile UX —
a swipeable filmstrip of the same sibling routes, not a squeeze of a
multi-column layout. This is a recurring pattern, not a one-off: it shows up
wherever an app has a set of sibling list/detail routes (a task list app, a
shopping-list app). Build it with these shared primitives, not a hand-rolled
scroller — every hand-rolled version of this so far has independently
duplicated the same scroll-snap CSS and pathname-sync logic.

```tsx
import {
  SwipableMobileCarousel,
  SwipableMobileCarouselSlide,
  SwipableMobileCarouselSlideHeader,
  SwipableMobileCarouselSlideBody,
  SwipableMobileCarouselSlideFooter,
  SwipableMobileCarouselDots,
  useCarouselRouteSync,
  ResponsiveSurface,
  useResponsiveLayout,
} from '@sovereignfs/ui';
```

**`ResponsiveSurface({ web, mobile, breakpointPx? })`** and
**`useResponsiveLayout({ web, mobile, breakpointPx? })`**
Formalize the "render an entirely different component tree below a
breakpoint, not a CSS squeeze of the same one" fork — only the active side is
ever mounted. Built on `useIsMobile` (same breakpoint/SSR-safe-default
behavior, not reimplemented). Use the component form for the common two-tree
JSX case; use the hook form when picking between two non-JSX values, or when
more than a simple tree-swap is needed.

```tsx
<ResponsiveSurface web={<ThreeColumnLayout />} mobile={<MobileCarousel />} />
```

**`SwipableMobileCarousel`** + **`SwipableMobileCarouselSlide`** (with
`SwipableMobileCarouselSlideHeader`/`Body`/`Footer`)
This library's first compound component — every other component here is
flat/prop-based, but slide content is large, arbitrary, per-app subtrees
that need a header-known/body-loading split an array-of-objects prop would
only express with worse JSX ergonomics. Wraps `useSnapCarousel` internally:
native `scroll-snap-type: x` supplies the actual swipe physics, this
component only handles mount-window lazy rendering, a dev-mode guard against
non-`Slide` children, and re-snapping when the active slide's position
changes (e.g. a caller re-sorts their slide array while mounted).

```tsx
const { activeIndex, onSettle } = useCarouselRouteSync({
  indexForPathname: (p) => indexForPathname(p, lists), // your app's own logic, unchanged
  pathForIndex: (i) => pathForIndex(i, lists),
  pathname: usePathname(),
  onNavigate: (path) => router.replace(path, { scroll: false }),
});

<SwipableMobileCarousel activeIndex={activeIndex} onSettle={onSettle} aria-label="Task lists">
  {lists.map((list) => (
    <SwipableMobileCarouselSlide key={list.id} slideKey={list.id} label={list.title}>
      <SwipableMobileCarouselSlideHeader>{list.title}</SwipableMobileCarouselSlideHeader>
      <SwipableMobileCarouselSlideBody loading={!listState[list.id]}>
        <TasksPane list={list} tasks={listState[list.id]?.tasks ?? []} />
      </SwipableMobileCarouselSlideBody>
    </SwipableMobileCarouselSlide>
  ))}
</SwipableMobileCarousel>;
```

`SwipableMobileCarouselSlideHeader`/`Footer` always render their children —
no loading concept. `SwipableMobileCarouselSlideBody`'s `loading` prop scopes
the loading-placeholder swap to just that region. This split matters: a
caller renders the header from data it already has synchronously (a list's
title) unconditionally, and gates only the body on its own slower fetch — the
natural way to compose these three as siblings already produces a title that
shows immediately while only the body shows a brief loading state, instead of
blanking the whole slide (title included) behind one boolean until the fetch
resolves.

**`SwipableMobileCarouselDots({ count, activeIndex, onJump, labels?, 'aria-label', density? })`**
A real, tappable, labeled slide indicator (`role="tablist"`/`role="tab"`,
keyboard-focusable) — standalone and reusable outside a carousel too (e.g. an
image gallery), and also `SwipableMobileCarousel`'s default `renderIndicator`.
Pass `renderIndicator={null}` to render no indicator, or a render function to
substitute a custom one. `density?: 'default' | 'compact'` (default
`'default'`) halves the gap between dots for a carousel with enough slides
that the default spacing reads as long/cramped on a narrow viewport — opt-in,
every existing consumer's spacing is unchanged unless it passes this prop.
Only the gap changes; each dot keeps its own 20px hit target. To use it on
`SwipableMobileCarousel`'s own default indicator (rather than standalone),
supply a `renderIndicator` that forwards it:
`renderIndicator={(props) => <SwipableMobileCarouselDots {...props} density="compact" />}`.

**`useCarouselRouteSync({ indexForPathname, pathForIndex, pathname, onNavigate })`**
Router-agnostic pathname↔slide-index sync — this package has zero runtime
dependencies and never imports a router; the caller supplies `pathname` (e.g.
via `next/navigation`'s `usePathname()`) and an `onNavigate` callback (e.g.
`(path) => router.replace(path, { scroll: false })`). Centralizes the
"was this pathname change our own swipe-settle, or an external navigation (a
tapped `<Link>`, browser back/forward)" distinction — getting this wrong
produces a visible double-flicker, re-snapping the scroller right after the
user's own gesture already landed correctly.

**Ownership boundary — read this before building a slide.** `SwipableMobileCarousel`
and its `Slide`/`Header`/`Body`/`Footer` own rendering and mount-window
mechanics only. They have no opinion on where slide data lives, and nothing
here stops you from doing the wrong thing — this is a rule to follow, not a
type-level constraint:

- **Do not aggregate cross-slide data inside a `SlideBody`.** A rollup that
  reads across every slide's data (e.g. a "starred across all lists" view)
  recomputes on every slide's own render regardless of which slide is
  active — it belongs in the parent component, which already knows every
  slide exists, not inside one slide's body.
- **Do not mount a detail/edit overlay (`Sheet`, `Dialog`) inside a `Slide`'s
  children.** Mount it as a sibling of `SwipableMobileCarousel` instead,
  controlled by the same state that would otherwise drive a routed page's
  overlay. An overlay nested inside a slide recomputes its own
  optimistic/authoritative merge logic on every render of that slide, and
  gets torn down by the mount-window whenever its owning slide scrolls out
  of the prefetch window.

This isn't a hypothetical: a real hand-rolled carousel in this codebase does
both of the above, and is measurably laggier than a sibling implementation
that keeps its overlay in the routed pane instead. Keep the split.

### Swipe stack (card triage)

A different mobile pattern from the carousel above: dispose of one card at a
time (Done/Defer/Skip) by dragging it left/right/up/down, dating-app-style,
rather than browsing a fixed set of sibling routes. The motivating case is a
"Today's Agenda" view, but the component itself has no domain vocabulary —
it reports which direction a card left in and lets the caller decide what
that means.

```tsx
import { SwipeStack, SwipeStackCard, useSwipeStack } from '@sovereignfs/ui';
```

**`useSwipeStack({ directions, threshold?, onCommit, disabled? })`**
Hand-rolled free drag extending `useSwipeReveal`'s pattern (raw Pointer
Events, a deadzone, transform written straight to a ref, resolved only on
release) from one axis with two outcomes to four directions with a tilt.
Threshold-only on purpose, matching `useSwipeReveal` — no velocity tracking,
so a fast short flick under `threshold` (default 96px) still springs back.
Returns `{ cardRef, wrapRef, handlers, touchAction, triggerCommit }`:
`cardRef` goes on the element that translates/rotates; `wrapRef` goes on the
ancestor of both the card and any stamp overlays, since the hook writes live
drag progress there as `--sv-stack-progress-{left,right,up,down}` custom
properties (0–1) for stamps to react to without a re-render per pointermove;
`touchAction` is the CSS value to apply to the card, derived from which
directions are live (see below); `triggerCommit(direction)` plays the same
fling animation and fires the same `onCommit` a real drag past threshold
would, for a non-gesture trigger.

A direction absent from `directions` is a **wall, not just an unreachable
outcome** — the card will not visually move that way at all (dragging
toward it is clamped to zero on that axis). This is also what
`touchAction` is derived from: an axis with nothing configured on it stays
native (`pan-x`/`pan-y`), so a page can still scroll through a stack that
only uses the other axis; `touchAction` is `none` only once both axes are
actually needed.

**`SwipeStack`** + **`SwipeStackCard`**
The compound component wrapping `useSwipeStack`, mirroring
`SwipableMobileCarousel`'s children-based composition (`SwipeStackCard`
plays `SwipableMobileCarouselSlide`'s role: `cardId` is its stable identity,
read via `child.props` the same way `slideKey` is, since a component can't
see its own React `key`). Unlike the carousel, only the top two cards
(current + a peeking preview) are ever mounted — there is no scroll-snap
track requiring every sibling to exist in the DOM, so there is no
mount-window concept to configure.

```tsx
<SwipeStack
  aria-label="Today's agenda"
  directions={{
    up: { label: 'Done', icon: 'check' },
    down: { label: 'Defer', icon: 'history' },
    right: { label: 'Skip', icon: 'chevron-right' },
    // left intentionally omitted — not mandatory
  }}
  onSwipe={(direction, cardId) => {
    if (direction === 'up') markDone(cardId);
    else if (direction === 'down') defer(cardId);
    else skip(cardId);
  }}
>
  {tasks.map((task) => (
    <SwipeStackCard key={task.id} cardId={task.id}>
      <TaskAgendaCard task={task} />
    </SwipeStackCard>
  ))}
</SwipeStack>
```

Every configured direction behaves the same way once triggered: the card
leaves for good, there is no reversible "go back" state. `SwipeStack` tracks
its own dismissed-card set internally, so a swiped card never reappears even
if the caller is slow to remove it from `children` (e.g. an optimistic
update that hasn't landed yet) — the same "no opinion on where card data
lives" boundary `SwipableMobileCarousel` draws for slide data; the caller is
responsible for eventually no longer including a dismissed `cardId`, but
`SwipeStack`'s own display never depends on how fast that happens.

A non-gesture fallback — a button per configured direction, using that
direction's `label`/`icon` — is **not optional and not a separate code
path**: it renders automatically from the same `directions` config and
calls `triggerCommit` under the hood, so it is wired to the identical commit
logic and exit animation a real drag produces. A `SwipeStack` with zero
gesture support (all directions triggered only via the buttons) is not a
degraded state — it's the same component working as designed for a caller
who wants that.

### Motion

Primitive tokens for overlay enter/exit transitions, theme-stable like the
other scale tokens (no semantic tier — dark mode does not change motion):

```css
--sv-motion-duration-fast: 150ms; /* micro-interactions */
--sv-motion-duration-base: 250ms; /* default overlay enter/exit */
--sv-motion-duration-slow: 350ms; /* larger surfaces, longer travel */
--sv-motion-ease-out: cubic-bezier(0, 0, 0.2, 1); /* entrances */
--sv-motion-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1); /* state changes */
--sv-motion-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); /* emphasis — use sparingly */
```

Every overlay moves at `--sv-motion-duration-base` / `--sv-motion-ease-out`: a dialog fades and grows a little, a drawer and a phone's page slide.
It stays in the page for its way out by itself, so a consumer sets `open` and nothing else.

**Building a modal overlay in `packages/ui`:** use the internal `Surface` (`src/components/Dialog/Surface.tsx`), which `Dialog`,
`ConfirmDialog`, `Drawer`, `Sheet` and `PhotoViewer` are made on. It gives focus, Escape, the page's scroll, the scrim and where it is drawn;
the component says where the panel stands and how it looks. The way in and out is classes (`ui:data-starting-style:…`,
`ui:data-ending-style:…`), and someone who asked for less motion gets none. A floating panel that is not modal uses `useOverlayStack`,
`claimEscape` and `GiveFocusBack` from `src/overlay-shell.ts`, as `Popover` and `Menu` do.

### Page layout — `PageContainer`

**The shell applies no padding to page content at all.** It reserves
_clearance_ for chrome a page cannot measure itself — space below the offline
banner while it's visible, space above the mobile footer — but contributes no
inset of its own. A page that renders no `PageContainer` sits edge-to-edge.

**Wrap every page (or its root layout) in `PageContainer`.** It is the single
place a page's padding and max-width come from — nowhere else:

```tsx
import { PageContainer } from '@sovereignfs/ui';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageContainer maxWidth="md">{children}</PageContainer>;
}
```

Both props default to the common case — a full-width page with the standard
gutter — so a bare `<PageContainer>{children}</PageContainer>` is a
safe starting point for any page.

| `maxWidth` | Pixel value | Use when                                                     |
| ---------- | ----------- | ------------------------------------------------------------ |
| `sm`       | 640px       | A narrow single-column form or document (e.g. a text editor) |
| `md`       | 960px       | A readable-width content page                                |
| `lg`       | 1200px      | Wide list/table-heavy screens                                |
| `full`     | none        | No width constraint — the common case (**default**)          |

`maxWidth` bounds the whole box, padding included — `PageContainer` is
`border-box`, so `maxWidth="md"` with the default `padding="md"` yields a
960px box with 896px of content, not 1024px.

| `padding` | Desktop                | ≤768px                | Use when                                                     |
| --------- | ---------------------- | --------------------- | ------------------------------------------------------------ |
| `none`    | 0                      | 0                     | An ancestor already pads this content, or a fullbleed layout |
| `sm`      | `--sv-space-4` (16px)  | `--sv-space-3` (12px) | A dense, chrome-like page                                    |
| `md`      | `--sv-space-8` (32px)  | `--sv-space-4` (16px) | The common case (**default**) — the standard page gutter     |
| `lg`      | `--sv-space-12` (48px) | `--sv-space-6` (24px) | A spacious marketing-style layout                            |

A fixed four-step scale, deliberately — not a free-form value. A review of
ad-hoc padding found four different combinations across pages; a free-form
prop would just relocate that inconsistency from CSS modules into JSX. **Do
not add your own outer `padding` or `max-width` in a layout or page-level CSS
module** — declare it through `PageContainer`'s props instead. Adding both
stacks the two insets.

A page that manages its own full-bleed sidebar/content grid should not use
`PageContainer` — it has nothing to add once the page owns its layout
entirely.

**Inside an overlay.** An overlay page (the Console, the identity pages) renders
into two different hosts from one component tree — the `Dialog` on a soft
navigation, the shell's full-page fallback on a hard one — and `Dialog`'s own
content region is already padded. Wrap the page in `PageContainer` as usual; a
`Dialog` ancestor sets `--sv-page-gutter: 0` on its content region, which
`PageContainer` reads as a stand-down signal and renders with no padding of
its own, so the same tree is correctly padded exactly once in both hosts. This
is automatic — no prop, no per-context branching in page code.

### Laying out a page: `Stack`, `Row`, `Grid`, `Section`, `FormLayout`, `ListRow`

`PageContainer` is the page's edge; these are what goes inside it. **Reach for them before writing `display: flex` and a `gap` in a
page's own stylesheet.** Each is right with no props, so most pages choose no spacing at all.

| Component          | For                                                              | Without props                   |
| ------------------ | ---------------------------------------------------------------- | ------------------------------- |
| `Stack`            | Parts one under the other                                        | 12px apart, each the full width |
| `Row`              | Parts side by side: buttons, a heading and its action            | 8px apart, centred, wrapping    |
| `Grid`             | Equal columns: fields or cards                                   | Two, 12px apart, one on a phone |
| `Section`          | A titled part of a page, named to a screen reader by its heading | An `h2`, no line above it       |
| `FormLayout`       | A `<form>`: its fields, then its `actions`, then its `message`   | 16px apart                      |
| `List` / `ListRow` | A framed list of things, each with what can be done to it        | Text wraps, actions at the end  |

`gap` is one of six names, not a length: `xs` 4px, `sm` 8px, `md` 12px, `lg` 16px, `xl` 20px, `2xl` 32px (24px on a phone). Leave it
out within one thing; use `2xl` between the sections of a page and `lg` between the parts of a card or a short page. A part has no margin of its own: the
layout around it gives the room.

A settings page, whole:

```tsx
<PageContainer maxWidth="md">
  <Stack gap="2xl">
    <Typography variant="h1">Settings</Typography>
    <Section title="Name" divided>
      <FormLayout
        action={save}
        actions={<Button type="submit">Save name</Button>}
        message={error ? <Alert variant="error">{error}</Alert> : null}
      >
        <FormField label="Name">{(field) => <Input {...field} name="name" />}</FormField>
      </FormLayout>
    </Section>
  </Stack>
</PageContainer>
```

A list, whole:

```tsx
<Section title="Shortcuts" action={<Button size="sm">Add a shortcut</Button>}>
  <List>
    {shortcuts.map((shortcut) => (
      <ListRow
        key={shortcut.id}
        title={shortcut.name}
        description={shortcut.url}
        truncate
        actions={<ButtonLink href={`/shortcuts/${shortcut.id}`}>Edit</ButtonLink>}
      />
    ))}
  </List>
</Section>
```

A row that is itself one button is `Item`, one that is ticked is `CheckableListRow`, and rows with columns to compare are a `Table`.
`FormLayout` adds no behaviour: how a form is sent, its `method` and its checks stay the page's.

### `Header`

The web top bar: on the left, an optional `leading` control (an app's sidebar button), then the brand,
then an optional active plugin; on the right, in this order, `launcher`, `notifications` and
`avatarMenu`, each drawn only when given. The brand is core's badge (an instance's logo or its initial,
linking to `homeHref`) unless an app gives its own wordmark (`Wordmark`) as `brand`, already built and with its own
link home:

```tsx
<Header
  instanceName="Shopper"
  homeHref="/"
  leading={<SidebarButton />}
  brand={<Wordmark name="Shopper" renderLink={(props) => <Link {...props} />} />}
  avatarMenu={<AccountMenu placement="header" {...userProps} />}
/>
```

### `AppSidebar` and `useAppSidebar`

The sidebar every app has, drawn once: full, a rail of icons or hidden. How it is shown is a choice
about a screen, so it is kept on the device, once for the whole app: only the header's button and the
sidebar's own change it, and going to another page never does. It is kept by pure rules (`sidebarStateFor`, `toggleSidebarHidden`, `toggleSidebarRail`, `parseSidebarStored`)
that `useAppSidebar` reads and writes. The same choice is in a cookie, `sv.sidebar.<appId>`: pass its
value from a server layout (`AppFrame`'s `sidebarCookie`) and a page load is drawn right the first
time. Without it the default is drawn first, and the sidebar is seen to change. On the rail a line stands between the blocks, where the headings were. It is never shown on a
phone, whose navigation is a drawer.

```tsx
const sidebar = useAppSidebar('shopper');

<AppSidebar
  aria-label="Shopper"
  state={sidebar.state}
  onToggleRail={sidebar.toggleRail}
  blocks={[
    { id: 'places', items: [{ id: 'home', label: 'Home', icon: 'house', href: '/', active }] },
    {
      id: 'mine',
      heading: 'My lists',
      items: lists.map((l) => ({
        id: l.id,
        label: l.name,
        icon: l.icon,
        iconColor: l.colour,
        count: l.open,
        href: `/l/${l.id}`,
      })),
      action: { label: 'New list', onClick: newList },
    },
  ]}
  renderLink={(item, props) => <Link {...props} />}
/>;
```

Blocks have an optional heading and an optional trailing _+ New …_ row; a row has an optional icon
(on a rail a row with none shows its first letter), drawn in `iconColor` when given (the icon only,
never a background or the text) or a `dot` of a colour in its place, a `count` and a `description` under
its label. A phone's drawer closes when a row or the _+ New …_ row is followed, also when it opens a dialog. On a rail each row is
named by its label, which the pointer shows as the browser's own tooltip. Every word is the app's.

### `Barcode`

A linear barcode drawn as `QrCode` draws a QR code: an inline SVG, black on white in every theme, with
its quiet zone, scaled to its width, the value written under it unless `showText` is off. EAN-13,
EAN-8 and UPC-A take a value with or without its check digit and refuse a wrong one; Code 128 writes
printable ASCII (digits two to a symbol); Code 39 its own 43 characters. A value its kind cannot hold
draws no bars and says so (`invalidText`). `encodeBarcode(format, value)` answers whether a value can
be drawn before it is kept, and gives the bars.

```tsx
<Barcode format="ean13" value={card.number} label={`${card.name}'s barcode`} />
```

### `AppFrame`

The frame of an app's signed-in page, wired once. On a wide screen: `Header` (the sidebar's button and
the app's `brand`; the launcher, bell and avatar when given), `AppSidebar`, the content, and an optional
right column (`detail`). On a phone: `MobileHeader` (a menu button and the brand), the content (or
`detail` over it, the content kept mounted), `MobileFooter` and a `Drawer` holding the sidebar's blocks.
The header's button and the footer's middle button open the drawer unless the app gives the footer its
own `onOpenApps`. Only what is drawn differs by the screen: the routes, the blocks and what each row
opens are the same. The server cannot know the width, so until the client has read it the frame sends
both the wide screen's chrome and the phone's, and a media query at 768px hides the one that does not
fit: the first paint is right on either screen before any script runs.

```tsx
<AppFrame
  appId="shopper"
  name="Shopper"
  brand={<Wordmark name="Shopper" renderLink={(props) => <Link {...props} />} />}
  blocks={blocks}
  renderLink={(item, props) => <Link {...props} />}
  avatarMenu={<AccountMenu placement="header" {...userProps} />}
  footer={{
    leftIcons: [home],
    rightIcons: [cards],
    launcherLabel: 'Lists',
    launcherIcon: <Icon name="list" aria-hidden />,
    renderLink: (_item, props) => <Link {...props} />,
  }}
  detail={item ? <ItemColumn item={item} /> : undefined}
>
  {children}
</AppFrame>
```

The server layout around it passes the sidebar's cookie, so that a page load does not show the sidebar wide before it is narrow:

```tsx
const sidebarCookie = (await cookies()).get('sv.sidebar.shopper')?.value;
```

It is the shell root (`#sv-app-shell`) overlays portal into, and it publishes the header's and the
footer's heights (`--sv-shell-header-height`, `--sv-dialog-inset-top`, `--sv-shell-footer-height`) so
that dialogs, drawers, toasts and a floating button clear them. Its own words (`labels`) are English by
default.

A second column of navigation, such as the lists of the place a person is in, is `secondary`: beside the
sidebar on a wide screen, and in the drawer under the blocks on a phone. Its content may be a function,
given a `close` to call when something in it is chosen:

```tsx
<AppFrame
  secondary={{ label: 'Lists', content: (close) => <DeskLists onChoose={close} /> }}
  // …
/>
```

The right column's own title is a `PageHeader` with `onClose`: a cross on a wide screen, the back button on
a phone, where the column covers the page. A page that is one area to the edges (a map, an editor) is a
`HeaderFooterLayout` as the content, with `headerHeight="auto"` when its title may take two lines.

### `SourceEditor`

Plain text with Markdown or MDX colours: a `textarea` over a coloured copy of the same text, so selection,
input methods, undo, spelling, screen readers and a phone's keyboard are the browser's own. Use it for a
Markdown or MDX body that is kept as text; `CodeTextarea` stays for a short field of any code.

```tsx
<SourceEditor aria-label="Body" language="mdx" lineNumbers value={body} onChange={setBody} />
```

- **Bytes are kept.** `value` may have any line breaks and a byte order mark. `onChange` is given the
  whole text, with every line the person did not touch as it was, and a new line given the text's usual
  break. It is not called until the person types. Undoing back to the text the app set gives that text.
- **Keys:** Tab leaves the field. Ctrl or Cmd with `]` and `[` indents and outdents the selected lines.
  In Markdown and MDX, Enter goes on with a list or a quote and, on an empty item, ends it. The page keys
  move the caret by what the box shows, where the browser would move it (on a Mac, with Option or Shift;
  alone they scroll).
- `language` is `markdown` (default), `mdx` or `text`. Spelling is checked unless it is `text`;
  autocorrect and capitals are off, since a phone changing text would change the file.
- **Size:** it is as tall as its text, from `rows` (12) up to `min(70vh, 720px)`; a class of the app's
  may set another height. Above `highlightLimit` characters (100 000) it has no colours and says so.
- It writes no `style` element or attribute, so it works under any content security policy.
- `pnpm --filter @sovereignfs/ui test:policy` opens the editing components in Chromium under a production policy and types in
  them; CI's build job runs it.

### `CompareView` and `MergeView`

Two texts compared, and three merged. `CompareView` shows two texts side by side with the changed lines and words marked, one
under the other on a phone. `MergeView` puts together what two people made of one text and has a person settle what conflicts.

```tsx
<CompareView before={onTheBranch} after={draft} beforeLabel="On the branch" afterLabel="Your draft" />

<MergeView
  base={whenTheDraftBegan}
  ours={draft}
  theirs={onTheBranch}
  labels={{ ours: 'your draft', theirs: 'the branch' }}
  onResult={({ text, open }) => setMerged(open === 0 ? text : null)}
/>
```

- Lines are compared **with their line breaks**: texts that differ only in those are seen to differ, and the line says how.
- A merge applies what only one side changed and takes once what both changed alike. What both changed differently, **in the same
  or in touching lines**, is a conflict. Nothing is chosen for a person: `onResult` gives `text: null` while a conflict is open.
- `MergeView` saves nothing. It tells the app the text at first and after each choice; refusing to save with conflicts open is
  the app's. It forgets its choices when any of the three texts changes. Give a result's `choices` back as `defaultChoices`.
- Unchanged stretches are folded away until asked for; `context` says how many lines stay around a change (3), `null` shows all.
- `labels` are names as they read mid-sentence (`your draft`, `the branch`); the view capitalises one where it heads a column.

The functions underneath are in an entry of their own, `@sovereignfs/ui/text`, with no React and no `'use client'`, so a server
or a job can call them:

```ts
import { diffLines, mergeText, resolveMerge } from '@sovereignfs/ui/text';

const merge = mergeText(base, ours, theirs);
merge.conflicts; // how many a person must settle
resolveMerge(merge, ['ours', { text: 'typed\n' }]); // { text, open }
```

### The Markdown round-trip check

`@sovereignfs/ui/markdown` says whether the rich Markdown editor can hold a text without changing it, in an entry with no React
and no `'use client'`, so a server can ask as well as a page. It reads the text as a site built by Astro does (`micromark`, with
GitHub's extensions), turns it into the editor's document and writes it back.

```ts
import { checkMarkdownRoundTrip, describeMarkdownIssue } from '@sovereignfs/ui/markdown';

const { editable, issues } = checkMarkdownRoundTrip(body);
issues.map(describeMarkdownIssue); // ["Line 4: Raw HTML."]
```

- `editable` means **byte for byte**: the markers of lists and emphasis, fences, table padding, empty lines, escapes, CRLF and a
  byte order mark are kept. Give it a body without frontmatter.
- The reasons: `html`, `footnote`, `reference` (a reference-style link or its definition), `line-endings` (more than one
  kind), `formatting` (with `found` and `written`) and `unsupported`. At most twenty issues are listed, in the order of the text.
- It needs these optional peers: `mdast-util-from-markdown`, `mdast-util-gfm`, `mdast-util-to-markdown`,
  `micromark-extension-gfm`, `prosemirror-model`.

### `MarkdownEditor`

A rich view and a Markdown view of one text, from an entry of its own so that an app with no editor carries none of it. The text is
what is edited: the rich view reads it when shown and writes it only after the person changes something there.

```tsx
import { MarkdownEditor } from '@sovereignfs/ui/markdown-editor';

<MarkdownEditor
  aria-label="Body"
  value={body}
  onChange={setBody}
  imageSrc={(source) => previewAddress(source)}
/>;
```

- **Bytes are kept.** `onChange` is not called until the person changes the text, and what they did not change comes back as it
  was. A text the rich view cannot hold byte for byte (the check above) is shown there read only, with the reason and a way to the
  Markdown view, which is `SourceEditor`. Give it a body without frontmatter.
- **Nothing of a text runs or is fetched.** Raw HTML is shown as text, a link is not followed, and an image shows only the address
  `imageSrc` gives for its source; without one, its description. Give the same address for the same source.
- **The rich view:** a toolbar (block style, bold, italic, strikethrough, code, link, lists and a list with boxes to tick, quote,
  image, table, divider, undo and redo) and Markdown typed as formatting (`#`, `-`, `1.`, `>`, ` ``` `, `[ ]`, `---`).
- **Keys:** Ctrl or Cmd with `B`, `I`, `E` (code), `K` (link), `Shift X` (strikethrough), `Alt 0`–`6` (paragraph and headings),
  `Shift 7`, `8`, `9` (numbered, bulleted and task list), `>` (quote), `Z` and `Shift Z`; Shift with Enter breaks a line, and Ctrl or
  Cmd with Enter ticks a box. Tab moves through a table's cells and indents a list's item; Escape and then Tab leaves the editor.
- `view`, `defaultView` and `onViewChange` choose between `rich` (the default) and `markdown`; `readOnly` shows without editing.
- **Not yet:** a few things made in the rich view, mostly web addresses beside a link or in a heading, are saved in a form the rich
  view then shows read only. They read as they were made, and the Markdown view edits them.
- It adds no `style` element, so it works under a strict content security policy; `test:policy` opens it under one.
- It needs these optional peers: `mdast-util-from-markdown`, `mdast-util-gfm`, `mdast-util-to-markdown`,
  `micromark-extension-gfm`, `prosemirror-commands`, `prosemirror-gapcursor`, `prosemirror-history`, `prosemirror-inputrules`,
  `prosemirror-keymap`, `prosemirror-model`, `prosemirror-schema-list`, `prosemirror-state`, `prosemirror-tables`,
  `prosemirror-view`.

### `MobileHeader` and `MobileFooter` components

The shell's mobile header and footer are built from two
presentational, prop-driven components — `MobileHeader` and `MobileFooter`.
Both draw a deliberate line between what's **immutable** (rendered
unconditionally, no prop controls it) and what's **overridable**:

| Component      | Immutable                        | Overridable                                                                                                                             |
| -------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `MobileHeader` | Bell, avatar menu                | `logo` — defaults to an "S" badge (matches the shell's own logo-less fallback) when omitted; `title` — absent by default                |
| `MobileFooter` | A centered button (`onOpenApps`) | `leftIcons` / `rightIcons` — 1 or 2 items each, symmetric; the centered button's `launcherLabel` ("Apps" by default) and `launcherIcon` |

```tsx
import { MobileHeader, MobileFooter } from '@sovereignfs/ui';

<MobileHeader
  logo={<Link href="/">…</Link>} // optional — omit to get the default "S" badge
  title="Tasks" // optional — omit to match the no-title default
  bell={<NotificationBell />}
  avatarMenu={<AccountMenu placement="header" {...userProps} />}
/>;

<MobileFooter
  onOpenApps={() => setDrawerOpen(true)}
  leftIcons={[{ icon: <Icon name="house" aria-hidden />, label: 'Home', href: '/' }]}
  rightIcons={[{ icon: <Icon name="search" aria-hidden />, label: 'Search', onClick: openSearch }]}
/>;
```

Neither component fetches data or imports a Sovereign package — `bell` and
`avatarMenu` are supplied as already-wired `ReactNode`s by the consumer (the
shell), and `leftIcons`/`rightIcons` entries take a plain
`href` or `onClick` rather than a router import, keeping both components
framework-agnostic. `MobileFooter` logs a dev-mode-only `console.error`
(never thrown) if `leftIcons.length !== rightIcons.length`, since a mismatch
would visually uncenter the launcher — the same non-fatal guard pattern used
by `SwipableMobileCarousel`'s non-`Slide`-children check.

The centered button opens the apps by default. An app whose middle button opens something of its own
(Shopper's opens its lists) names it with `launcherLabel`, its accessible name, and draws it with
`launcherIcon`; `onOpenApps` is still what it calls. Give `renderLink` the router's own link, or each icon
with an `href` loads the whole page again.

Both components own their own chrome — background, border, safe-area-aware
padding, sticky positioning, and a 768px max-width (so neither stretches
full-bleed if mounted outside an actual mobile viewport). A consumer that
turns off the shell's own header/footer for a route to render these
itself gets `--sv-shell-header-height`/`--sv-shell-footer-height` re-declared
automatically — both components measure their own rendered height and
publish it on the shell root (`usePublishShellChromeHeight`; the shell zeroes
the variable when that chrome is off, and this overrides that zero back to
the real value) — no manual re-declaration needed. `Drawer`, `Dialog`, and
`Sheet` all read those variables to know how much screen edge to clear; this
is what stops them rendering straight to the true viewport edges, underneath
the consumer's own self-rendered chrome.

### `MobileAppsDrawer` component

A bottom-sheet "Apps" launcher grid — the same 3-column, 56px/radius-14px
tile layout as the shell's own Apps drawer (opened from
`MobileFooter`'s launcher button), generalized so the tile list comes from
the consumer via an `items` prop instead of being hardcoded:

```tsx
import { MobileAppsDrawer } from '@sovereignfs/ui';

<MobileAppsDrawer
  open={open}
  onClose={() => setOpen(false)}
  aria-label="Sections"
  items={sections.map((s) => ({
    key: s.slug,
    icon: <Icon name={s.icon} size="lg" aria-hidden />,
    label: s.label,
    onClick: () => {
      setOpen(false);
      goTo(s.slug);
    },
  }))}
/>;
```

Deliberately has **no header row** (title/close button) — `Drawer`'s own
grab handle plus swipe-down/scrim-tap dismissal are enough, and a header ate
into the vertical space a launcher grid needs most. `items` accept either an
`href` (renders an `<a>`) or an `onClick` (renders a `<button>`), same
dual-mode convention as `MobileFooter`'s `FooterIcon`.

### Overlay surfaces — which component for which job

One API per surface; presentation adapts per platform. On mobile the shell
chrome (header + footer nav) **stays visible and interactive** — these
overlays fill the space between, never cover it.

|                          | Desktop                                                     | Mobile                                                                                           | Use when                                                                                     |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `Dialog` (sm/md/lg/auto) | Centered fixed-size modal, optional `header`/`footer` rows  | Full-page modal page between shell header/footer, slide transition, `OverlayHeader` on top       | Modal: the user must act before continuing (overlay pages — the Console, the identity pages) |
| `FormDialog`             | Small card: a title, fields, Cancel and one main button     | Same card, near the top so that the keyboard does not cover it                                   | A field or two to fill in and send: _New list_, _Rename_                                     |
| `ConfirmDialog`          | Small content-sized centered card                           | Same centered card (decision D4 — not a full-screen sheet)                                       | Destructive / confirm prompts                                                                |
| `Drawer`                 | Bottom sheet (rare on desktop)                              | Partial-height bottom sheet (half screen or less), grab handle, swipe-down dismiss, `snapHeight` | Navigation or options revealed by tapping a trigger (Apps button, `Menu` on mobile)          |
| `Sheet`                  | n/a — desktop shows the same content inline (columns/panes) | Full-page slide-in page replacement                                                              | Detail views inside an app (task detail, list edit)                                          |
| `Menu` (adaptive)        | Floating menu                                               | `Drawer`                                                                                         | Context / `⋯` action menus                                                                   |

`Dialog`, `FormDialog` and `ConfirmDialog` have one look: a 14px radius, 16px of room, a 16px title, and the buttons in a tinted footer
under a line. The scrim is light because what is behind it is blurred: a scrim of your own takes both `--sv-color-scrim` and
`backdrop-filter: blur(var(--sv-overlay-blur))`. A dialog's shadow is `--sv-shadow-dialog`, `none` unless a theme preset sets it.

All overlay components share `--sv-color-scrim` / `--sv-shadow-overlay` tokens,
the same focus-trap / Esc / scrim-click dismissal convention (`Sheet` has no
scrim — see its own doc comment), and the two-phase-mount animation described
in [Motion](#motion) above.

### `OverlayHeader`

```tsx
import { OverlayHeader } from '@sovereignfs/ui';

<OverlayHeader
  title="Edit list"
  onClose={onClose}
  onBack={onBack}
  action={<Button size="sm">Save</Button>}
/>;
```

The shared fixed secondary header for `Dialog`'s mobile mode (and `Dialog`'s
`header` prop, both breakpoints — see below), `Sheet`, and `Drawer`: title +
close, optional back button, trailing action, and an optional second row
(e.g. a tab strip). Not itself `position: sticky` or `fixed` — it stays
visually pinned because the consuming overlay renders it as a non-scrolling
flex sibling before its own scrollable content region. `title` accepts any
`ReactNode` (not just a string) and is optional (some consumers need the
close button present with no title); content needing a genuinely different
row shape (not a simple title/back/action/close layout) should render its
own header instead of using this component.

### `Dialog` header/body/footer composition

Three shapes via two optional props, `header`/`footer` (both `ReactNode`,
alongside the existing `children` as the body):

| Shape                  | Props passed          |
| ---------------------- | --------------------- |
| Body only (default)    | neither               |
| Header + Body          | `header`              |
| Header + Body + Footer | `header` and `footer` |

```tsx
import { Button, Dialog } from '@sovereignfs/ui';

<Dialog
  open={open}
  onClose={onClose}
  header="Edit card"
  footer={
    <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button onClick={onSave}>Save</Button>
    </div>
  }
>
  {/* scrollable body */}
</Dialog>;
```

`header`, when provided, supersedes the plain `title` prop for visible
content and renders on **both** desktop and mobile via the same
`OverlayHeader` component — unlike `title` alone, which only ever appears in
the mobile-only title bar (desktop has no header row by default). `title`
remains the `aria-label` fallback either way, so pass it (or `aria-label`
directly) even when using `header`. `footer` renders as a second pinned row
after the scrollable body, on both breakpoints; omit it and any actions stay
inside the body's own scroll region, matching the pre-existing behavior.
Both new rows are non-scrolling flex siblings around `.content` — the same
technique `OverlayHeader` itself already uses, not `position: sticky` — so
`.content` remains the single scrollable region in every shape. `footer` is
layout-agnostic (no built-in button alignment); arrange its content same as
`children`.

`flush` makes the body a frame for content that lays out and scrolls its own regions: no padding, no
scrolling of its own. `SettingsDialog` uses it.

### `SettingsDialog`

Settings as one dialog with a side navigation, the same in core and every app. A title row and close
across the width; sections in groups, with a divider between groups, each with an icon; an optional
search over the sections' labels; the section's content, with no heading of its own, scrolling inside a
frame that never changes size. On a phone it is the whole screen: the sections, then one section with a
back arrow.

```tsx
import { SettingsDialog } from '@sovereignfs/ui';

<SettingsDialog
  open={open}
  onClose={close}
  active={section} // null: the sections alone on a phone, the first section on a wider screen
  onSelect={(id) => router.push(id ? `/settings/${id}` : '/settings')}
  groups={[
    {
      id: 'you',
      sections: [
        {
          id: 'profile',
          label: 'Profile',
          icon: 'user',
          content: <Profile />,
          href: '/settings/profile',
        },
      ],
    },
    {
      id: 'app',
      sections: [
        { id: 'data', label: 'Data', icon: 'download', content: <Data />, href: '/settings/data' },
      ],
    },
  ]}
  renderLink={(section, props) => <Link {...props} />}
/>;
```

It is controlled, so that an app can give each section an address (Next's intercepting routes, for one).
`null` is right on every screen, so nothing about the route depends on the viewport. A section with an
`href` is a link (through `renderLink` when given), one without is a button; either calls `onSelect`.
`size` is `lg` (the screen, with a margin) or `fixed` (capped); `title`, `searchLabel` and `backLabel`
are the app's words, in English by default.

### `useOverlaySecondRow` — the double-header problem

An overlay page (the Console, the identity pages) is rendered by `Dialog` on
mobile, which shows its own `OverlayHeader` (title + close) above the page's
`children`. If the page _also_ renders its own title/tab-strip header as
ordinary content, mobile ends up with two stacked header bars — the Dialog's
and the page's own. `useOverlaySecondRow` solves this by letting content
**inside** `Dialog` (however deeply nested — a route layout,
several component layers below wherever `<Dialog>` itself is instantiated)
supply the Dialog's second-row content directly:

```tsx
import { useOverlaySecondRow } from '@sovereignfs/ui';

function AccountLayout({ children }) {
  const tabStrip = <nav aria-label="Account sections">{/* ...tab links... */}</nav>;
  // true when an enclosing Dialog actually received the tab strip; false
  // when this layout is rendered standalone (no Dialog ancestor) — e.g. a
  // hard-navigated, non-overlay route showing the same layout.
  const insideOverlay = useOverlaySecondRow(tabStrip);

  return (
    <div>
      {/* Only reached when NOT inside a Dialog — hide this inline copy on
          mobile when insideOverlay is true, since the Dialog's own
          OverlayHeader is showing tabStrip there instead. */}
      <header className={insideOverlay ? 'hiddenOnMobile' : undefined}>
        <h1>Account</h1>
        {tabStrip}
      </header>
      {children}
    </div>
  );
}
```

A no-op (returns `false`, does nothing) when there is no enclosing `Dialog` —
safe to call unconditionally, including from a layout that's also rendered on
a plain non-overlay route. The caller is still responsible for hiding its own
inline header copy on mobile when the return value is `true`, via its own CSS
— `useOverlaySecondRow` only moves the content, it doesn't hide anything
itself, since the same JSX renders in both places by design (single source of
tab-strip markup, no duplicated component).

### `Drawer` component

```tsx
import { Drawer } from '@sovereignfs/ui';

<Drawer open={open} onClose={() => setOpen(false)} aria-label="App navigation" snapHeight="content">
  {/* any content — lists, grids, etc. */}
</Drawer>;
```

The `Drawer` panel sizes to its content by default (capped at `80dvh`;
`snapHeight="half"` fixes it to `50dvh` instead — per the "half screen or
less" convention, taller content belongs in `Sheet`), is safe-area-aware on
the bottom (`env(safe-area-inset-bottom)` padding), and is focus-trapped. The
scrim covers the full viewport so it works in any shell context. A built-in
grab handle is the sole drag-initiation region for swipe-down-to-dismiss
(dragging body content would fight its own internal scroll) — release past
100px dismisses; release under that, or a `pointercancel`, snaps back open.
Like `Sheet`, passing `title` renders a built-in `OverlayHeader` (title +
close) below the grab handle; omit it (the default) when the grab handle and
swipe-down/scrim-tap dismissal are enough on their own, or the content
supplies its own header.

### `Sheet` component

```tsx
import { Sheet } from '@sovereignfs/ui';

<Sheet open={open} onClose={onClose} title="Task detail">
  {/* detail content */}
</Sheet>;
```

Fills the content area between the shell's fixed header and footer,
sliding in from an edge (`slideFrom="bottom"` default, or `"top"` for a short
options menu near a header trigger) instead of centering like `Dialog`. No
desktop equivalent — a desktop layout shows the same content inline (columns,
panes) rather than mounting a `Sheet` at all. No scrim: a Sheet visually
_replaces_ the region it covers, so there's no "outside" to tap-dismiss.
Passing `title` renders a built-in `OverlayHeader`; omit it when the content
supplies its own header.

### `FormDialog` component

A small dialog to fill in and send. **Use it for every _New …_, _Rename_ and _Add_ with a field or two**, and not a bare `Dialog`, which
fills the screen unless it is given a `size` and shows its `title` on a phone only.

```tsx
<FormDialog
  open={open}
  onClose={close}
  title="New list"
  submitLabel={saving ? 'Making…' : 'Make the list'}
  submitDisabled={name.trim() === ''}
  pending={saving}
  error={problem}
  onSubmit={make} // closes it when the work is done
>
  <FormField label="Name">{(field) => <Input {...field} name="name" />}</FormField>
</FormDialog>
```

It is as tall as what is in it, starts in the first field, is sent by Enter, and is the same card on a phone. When there are many fields
they scroll between the title and the buttons. `description` is a line under the title, `extraAction` one more button at the start, and
`size="md"` gives more width. `action` takes a server action in place of `onSubmit`. A form it is opened from is not sent with it.

### `ConfirmDialog` component

```tsx
import { ConfirmDialog } from '@sovereignfs/ui';

<ConfirmDialog
  open={open}
  onClose={onClose}
  onConfirm={onConfirm}
  title="Remove passkey"
  message="You will no longer be able to sign in with this passkey."
  confirmLabel="Remove"
  destructive
/>;
```

It is over anything else that is open, so any overlay may ask one, and it starts on Cancel. `destructive` fills the confirm button in red,
where `Button`'s own `destructive` is outlined. `pending` +
`error` support an async `onConfirm` that should keep the dialog open to
report a failure — `onConfirm` never closes the dialog itself; the caller
decides via `onClose`/`open`.

### `Toast` with an action

```tsx
const { show } = useToast();
show({ title: 'List deleted', category: 'success', action: { label: 'Undo', onClick: restore } });
```

A toast with an `action` stays 8 seconds and not 5, and the time stands still while the pointer or focus is on it. It goes all the same, so
what it offers must be possible somewhere that stays.

### `Menu` component

```tsx
import { Menu } from '@sovereignfs/ui';

<Menu
  trigger={<Button size="sm">Actions</Button>}
  open={open}
  onClose={onClose}
  aria-label="List actions"
  items={[
    { label: 'Rename', icon: 'pencil', onSelect: handleRename },
    { label: 'Delete', icon: 'trash-2', destructive: true, onSelect: handleDelete },
  ]}
/>;
```

Adaptive: a floating menu on desktop, `Drawer` on mobile — the same `items` list
renders in both. The arrow keys, Home, End and an item's first letters move through it. Selecting an item both closes the menu and calls its
`onSelect`; a consumer's `onSelect` never needs to call `onClose` itself.
Replaces the desktop/mobile fork a `⋯` action menu otherwise
re-derives per screen.

`items` accepts three entry shapes, mixed freely in one list — enough to
express a native-OS-style menu with grouped sections above a run of plain
actions:

```tsx
items={[
  { type: 'label', label: 'Sort by' }, // non-interactive section heading
  { label: 'Manual', checked: sortBy === 'manual', onSelect: () => setSortBy('manual') },
  { label: 'Title', checked: sortBy === 'title', onSelect: () => setSortBy('title') },
  { type: 'separator' }, // a divider
  { label: 'Delete list', icon: 'trash-2', destructive: true, onSelect: handleDelete },
]}
```

`checked` marks an item as one of a mutually-exclusive set — it renders
`role="menuitemradio"` with a leading checkmark instead of `role="menuitem"`.
Pass it on **every** item in the group, including the unchecked ones, so
their labels stay aligned with the checked one's reserved checkmark gutter;
omit it entirely on plain action items (e.g. "Delete list"), which render
with no reserved leading space at all.

### `--sv-dialog-inset-top`

Mirrors `--sv-dialog-inset-left` on the vertical axis. The app that owns the shell sets it
to the mobile header height (`--sv-shell-header-height`) so an open `Dialog` or
overlay-sheet begins **below** the sticky header — the header stays visible and
interactive. Defaults to `0` (full-viewport scrim) for standalone use:

```css
/* Shell sets this on mobile: */
.shell {
  --sv-dialog-inset-top: var(--sv-shell-header-height);
}
```

Page code does not need to set this; it is wired once, by the shell.

### `Calendar` and `DatePicker`

```tsx
import { DatePicker } from '@sovereignfs/ui';

<DatePicker
  value={dueDate}
  onChange={setDueDate}
  aria-label="Due date"
  placeholder="Select date"
/>;
```

`Calendar` is a keyboard-navigable month grid — date-only (no time; a range is
`DateRangePicker`, below; recurrence UI stays app-side). Keyboard follows the WAI-ARIA
APG grid pattern with roving tabindex: arrow keys move focus by day/week,
Home/End jump to the start/end of the focused week, PageUp/PageDown change
month, Enter/Space selects. `minDate`/`maxDate` disable out-of-range dates.

`DatePicker` wraps `Calendar` behind a form-field trigger (styled to match
`Input`): `Popover` on desktop, a bottom-sheet `Drawer` on mobile — the
platform's standard adaptive-surface pattern (see `Menu`, `docs/design-system.md`'s
Responsive & mobile section). Unlike `Menu`, the trigger is built in rather
than supplied by the caller, since a date picker is a form field, not an
arbitrary action-menu trigger.

```tsx
import { Calendar } from '@sovereignfs/ui';

// Embed the grid directly (e.g. inside a custom Popover/Drawer) instead of
// using DatePicker's built-in trigger:
<Calendar value={selected} onChange={setSelected} minDate={today} aria-label="Pick a date" />;
```

### `DateRangePicker`

```tsx
import { DateRangePicker } from '@sovereignfs/ui';

<DateRangePicker
  value={{ start: stop.arrive, end: stop.depart }}
  onChange={({ start, end }) => save(start, end)}
  min={trip.startDate}
  max={trip.endDate}
  aria-label="Arrival and departure"
  placeholder="Select dates"
/>;
```

Two dates in one control, for a stay or a trip's stop. **Dates go in and come out as `YYYY-MM-DD` strings**, because the date a
person means has no time or zone to be wrong in (`new Date('2026-05-10')` is UTC midnight, the 9th in some places); an
unreal date (`2026-02-30`) is no value. The trigger says the range and the nights between (`10 May 2026 – 12 May 2026 · 2 nights`);
it opens a `RangeCalendar` in a `Popover` on desktop and a bottom-sheet `Drawer` on mobile, as `DatePicker` does.
**The first pick starts a range and the second completes it** (the earlier of the two is the start whichever came first; one day
twice is a day with no nights); the days between are shaded as the pointer or focus moves, the nights are said in a status line,
and `Escape` drops a range being chosen. `min` and `max` disable the days outside them. The keyboard is `Calendar`'s (the APG
grid pattern with a roving tabindex). `onChange` is called only with a complete range. `RangeCalendar` takes `Date`s and can be
embedded as `Calendar` can.

### `AppTile`

```tsx
import { AppTile, Badge, CardTileGrid } from '@sovereignfs/ui';

<CardTileGrid minTileWidth={240}>
  <AppTile
    href="/console"
    name="Console"
    description="Run this instance"
    icon={<Icon name="layout-dashboard" size="lg" />}
    tags={
      <Badge variant="mono" size="sm" uppercase={false}>
        platform
      </Badge>
    }
  />
</CardTileGrid>;
```

One app in a grid: a rounded icon box, the name, a line about it and, beneath a divider, what kind of app it is. With `href` the
whole tile is the link; it never imports a router. Tags sit at the bottom, so a row of tiles lines up. `variant="ghost"` is a
dashed, flat tile of the same size, for adding another one.

### `AvatarStack`, `FloatingActionButton` and the photo viewer

```tsx
import { AvatarStack, FloatingActionButton, PhotoGallery } from '@sovereignfs/ui';

<AvatarStack label="Going" people={members} max={4} />;
<FloatingActionButton
  label="Check in"
  icon={<Icon name="plus" size="lg" aria-hidden />}
  href="/checkins/new"
/>;
<PhotoGallery photos={photos} />;
```

`AvatarStack` overlaps avatars in a ring of the surface they are on and shows a "+N" beyond `max` (never for just one more).
It is **one image to assistive technology**, labelled with every name, so nobody is only a number.

`FloatingActionButton` is a phone's one main action: round, fixed, **above `MobileFooter`** (it reads
`--sv-shell-footer-height`, which the footer and the shell publish, and falls back to the home indicator's safe area when
there is no footer). A link when it has an `href`, a button otherwise. It has no breakpoint of its own: render it on a phone.

`PhotoGrid` is a grid of thumbnails, each a button; `PhotoViewer` is the full-screen viewer (a modal dialog on the same overlay
hooks as `Dialog`: focus captured and returned, scroll locked, `Esc`); `PhotoGallery` is the two together. Swipe or the arrow
keys move between photos; pinch, double tap or the wheel zoom around the point; a zoomed photo is dragged (or moved with the
arrow keys); a swipe down closes. A photo has a `caption` slot. **The viewer requests only the `src` and `thumbSrc` addresses
it is given**, from the browser's own `<img>`, so a `blob:` URL works and an app's CSP needs only `img-src`.

### `Map`

```tsx
import { Map } from '@sovereignfs/ui/map';

<Map
  styleUrl="/api/map/style.json"
  workerUrl="/maplibre-gl-worker.mjs"
  ariaLabel="Where you have been"
  markers={places}
  cluster
  line={route}
  position={here}
  fitKey={tripId}
/>;
```

The map is **its own entry** (`@sovereignfs/ui/map`), so an app with no map carries no MapLibre. It needs `maplibre-gl` (an
optional peer dependency: install it, 6.17 or later in the 6 line) and imports MapLibre's stylesheet itself.

- **A style the app serves** (`styleUrl`). The app decides its tiles, glyphs and sprite; light or dark is the style's: pass
  another address and the map changes. **The map makes no request to an address the app did not give:** requests to the page's
  origin and the style's own are let through, `allowedOrigins` adds any other, and everything else is turned into a request
  that cannot succeed (`isAllowedRequest`), whatever the style says.
- **The worker and the CSP.** MapLibre runs in a worker. Serve `maplibre-gl/dist/maplibre-gl-worker.mjs` from the app's own
  origin and give its address as `workerUrl`; the CSP then needs `worker-src 'self'`. With no `workerUrl` MapLibre makes a
  `blob:` worker, which needs `worker-src blob:`. A tile, glyph or sprite address is `connect-src` and `img-src`: the app's own.
- **Markers are real buttons** with an accessible label, in token colours (`tone`); with `cluster`, markers close together on
  the screen become one button with a count that zooms in when chosen. Draw a list of the same places beside the map: a map is
  never the only way to reach them.
- **A line** (`line`), **fit to points** (at the start and whenever `fitKey` changes, never when only the markers change),
  **the person's position** (`position`, a dot) and **attribution** (the style's, and `attribution` added).
- **Choosing a point** (`pick`): a click or tap chooses that point and shows a pin at `pick.value`; with the map focused, the
  arrow keys move it and Enter chooses its middle.

### `Skeleton`, `Separator`, `InputGroup`, `InputOTP`, `ToggleButton`

```tsx
import {
  FormField,
  Icon,
  Input,
  InputGroup,
  InputOTP,
  Skeleton,
  ToggleButton,
  ToggleButtonGroup,
} from '@sovereignfs/ui';

<div aria-busy="true" aria-label="Reading your list">
  <Skeleton shape="text" lines={3} />
</div>;

<InputGroup start={<Icon name="search" size="sm" aria-hidden />}>
  <Input type="search" aria-label="Search" />
</InputGroup>;

<FormField label="Weight in kg">
  {(field) => (
    <InputGroup end="kg">
      <Input {...field} inputMode="decimal" />
    </InputGroup>
  )}
</FormField>;

<InputOTP aria-label="Code from your app" value={code} onChange={setCode} onComplete={send} />;

<ToggleButton pressed={mine} onPressedChange={setMine}>
  Only mine
</ToggleButton>;

<ToggleButtonGroup aria-label="Repeat on" value={days} onChange={setDays} options={DAYS} />;
```

- **`Skeleton`** stands where something will be, in its shape (`block`, `text`, `circle`), so that nothing moves when it comes. It is hidden
  from a screen reader: the box around it is `aria-busy` and has a name. Where no shape is known, use `Spinner`.
- **`Separator`** is a line, across or down, with no space of its own: the `Stack` or `Row` it is in gives that. `semantic` makes it one that a
  screen reader says.
- **`InputGroup`** puts an icon, a unit or a small button in a field. The field in it keeps its label, `id` and `aria-invalid`; what is beside it is
  not part of its name, so say the unit in the label too.
- **`InputOTP`** is a code of digits. It takes a pasted code and the one a phone fills in, and `onComplete` is called when the last digit is in. A backup
  code, which has letters, is an `Input`.
- **`ToggleButton`** stays pressed. Its words are the same on and off. For a setting use `Toggle`, for exactly one of a few `SegmentedControl`, and for any
  number of a few `ToggleButtonGroup`, which is one stop for Tab.

---

## Whole screens (the playground)

Storybook shows a component; `pnpm playground` shows whole app screens made of them, in the shared frame, in every
state and at a phone's width. See [the playground](playground.md).

## Component stories (Storybook)

Every `@sovereignfs/ui` component has a Storybook story. The Storybook instance
is the living design reference for component authors, app developers, and
designers — each component is rendered in isolation with every meaningful
variant, both light and dark themes, and responsive viewports.

**Hosted:** [sovereignfs.github.io/storybook](https://sovereignfs.github.io/storybook/),
published from this repository to the dedicated `sovereignfs/storybook` repository when a
`sb-v*` tag is pushed (see [`docs/releasing.md`](releasing.md)). Run it locally with the
commands below.

### Running locally

```bash
# From the monorepo root:
pnpm storybook        # starts dev server at http://localhost:6006

# Or directly from the package:
pnpm --filter @sovereignfs/ui storybook
```

The dev server hot-reloads on source changes to both components and CSS tokens.

### Story organisation

Stories live under two roots inside `packages/ui/src/`:

| Root                 | Purpose                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `stories/`           | Cross-cutting reference docs: Overview, Token Gallery, Mobile Patterns |
| `components/<Name>/` | Per-component story file co-located with the component                 |

### What's covered

#### Overview & reference (`src/stories/`)

| Story file                         | What it documents                                                                                                                                                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CopyButton.stories.tsx`           | Default; custom labels; ghost. Copies on press; says so when the browser refuses                                                                                                                                                    |
| `DesignSystemOverview.stories.tsx` | Full component gallery with live demos and import lines; colour palette; type scale; shadow scale; design rules                                                                                                                     |
| `QrCode.stories.tsx`               | A module matrix drawn black on white in both themes; labelled for a screen reader                                                                                                                                                   |
| `SettingsDialog.stories.tsx`       | Sections in groups; with search; capped (`fixed`); at phone width, the sections then one with a back arrow                                                                                                                          |
| `AppSidebar.stories.tsx`           | Full; a rail; remembered on the device, hidden and shown again                                                                                                                                                                      |
| `AppFrame.stories.tsx`             | A wide screen; with a right column; with a second column; at phone width, the drawer from the footer                                                                                                                                |
| `Barcode.stories.tsx`              | Each of EAN-13, EAN-8, UPC-A, Code 128 and Code 39; a value that cannot be drawn                                                                                                                                                    |
| `TokenGallery.stories.tsx`         | Live gallery of every `--sv-*` token tier — colours, space, typography, radius, icon sizes, shadows — read from computed styles                                                                                                     |
| `MobilePatterns.stories.tsx`       | Mobile layout reference: breakpoints (640/768 px), constrained column, auto-adapting components, shell chrome anatomy (header/footer/drawer/search overlay), touch targets, safe-area insets, typography scale, readiness checklist |

#### Components (`src/components/<Name>/`)

| Story file                         | Key variants and notes                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Stack.stories.tsx`                | Default; every gap; as a list                                                                                                                                                                                                                                                                           |
| `Row.stories.tsx`                  | Buttons; a heading and its action; beside a labelled field; wrapping                                                                                                                                                                                                                                    |
| `Grid.stories.tsx`                 | Two columns; as many as fit; on a phone                                                                                                                                                                                                                                                                 |
| `Section.stories.tsx`              | Default; with a description and an action; divided on a page                                                                                                                                                                                                                                            |
| `FormLayout.stories.tsx`           | One field; fields side by side with a message                                                                                                                                                                                                                                                           |
| `FormDialog.stories.tsx`           | One field; with a description, an error and one more button                                                                                                                                                                                                                                             |
| `Wordmark.stories.tsx`             | Default; letters that are not the name                                                                                                                                                                                                                                                                  |
| `ListRow.stories.tsx`              | Default; with icons and long text, cut and wrapped; narrow                                                                                                                                                                                                                                              |
| `Avatar.stories.tsx`               | Initials fallback; image src; sm/md/lg sizes                                                                                                                                                                                                                                                            |
| `AppTile.stories.tsx`              | A link with tags; a grid with a wrapping name and no tags                                                                                                                                                                                                                                               |
| `AvatarStack.stories.tsx`          | Beyond the limit ("+N"); a few; one; labelled; sm/md/lg                                                                                                                                                                                                                                                 |
| `Badge.stories.tsx`                | All status variants; subtle vs filled                                                                                                                                                                                                                                                                   |
| `BalanceChip.stories.tsx`          | Owed (positive); owes (negative); settled up (zero); all three states together                                                                                                                                                                                                                          |
| `FloatingActionButton.stories.tsx` | Icon only; extended with its label; as a link                                                                                                                                                                                                                                                           |
| `Button.stories.tsx`               | All `variant` × `size` combinations; disabled; icon-leading; icon-only; `AllVariants` grid                                                                                                                                                                                                              |
| `Card.stories.tsx`                 | sm/md/lg padding; interactive hover; semantic element variants                                                                                                                                                                                                                                          |
| `CheckableListRow.stories.tsx`     | Default; checked; with icon and trailing; checked with icon and trailing; disabled; multiple rows in a list context                                                                                                                                                                                     |
| `CompareView.stories.tsx`          | Changed lines and words with folds; stacked; every line; line breaks only; the same text                                                                                                                                                                                                                |
| `MergeView.stories.tsx`            | A conflict with applied changes; resolved by a written text; no conflicts; what the app is given                                                                                                                                                                                                        |
| `SourceEditor.stories.tsx`         | Markdown; MDX with line numbers; invalid in a `FormField`; read only; what the app is given; a long text                                                                                                                                                                                                |
| `MarkdownEditor.stories.tsx`       | Rich view; read only with its reason; Markdown view; empty; only read; without image previews                                                                                                                                                                                                           |
| `CodeTextarea.stories.tsx`         | Default; `FormField` integration; error; disabled; long content; mobile viewport                                                                                                                                                                                                                        |
| `CurrencyInput.stories.tsx`        | Empty; prefilled cents value; disabled                                                                                                                                                                                                                                                                  |
| `Dialog.stories.tsx`               | sm/md/lg/auto sizes; closed state; `play` function opens and asserts visibility; Body only / Header + Body / Header + Body + Footer composition shapes                                                                                                                                                  |
| `Drawer.stories.tsx`               | Mobile viewport default; closed; `play` function opens and asserts panel visible                                                                                                                                                                                                                        |
| `EmptyState.stories.tsx`           | Heading only; with icon; with action                                                                                                                                                                                                                                                                    |
| `FormField.stories.tsx`            | Default; with hint; with error (role="alert"); render-prop `children` wires field props (`id`, `aria-describedby`, `aria-invalid`, `required`) onto the control                                                                                                                                         |
| `Auth.stories.tsx`                 | Sign-in card; with a notice and a field error; the second step with `AuthCodeInput`; `SignInForm` and refused; `SignUpForm` and invited; `ForgotPasswordForm` and sent; `ResetPasswordForm` and expired; `TwoFactorForm` and over. Mark is a slot (`BrandBadge`); `legal={false}` drops the legal links |
| `Account.stories.tsx`              | `SessionsPanel` with other sessions, in the person's zone, and this device only; `ChangePasswordForm`, and refused; `TwoFactorPanel` off and on; `ProfilePanel`                                                                                                                                         |
| `Icon.stories.tsx`                 | Decorative vs meaningful a11y variants; all three sizes; `AllIcons` full grid                                                                                                                                                                                                                           |
| `IconPicker.stories.tsx`           | Default; preselected value; list icons; beside a sidebar (the panel opens on the side with room); disabled                                                                                                                                                                                              |
| `Input.stories.tsx`                | Text/email/password; disabled; error state with `aria-invalid`                                                                                                                                                                                                                                          |
| `MemberMultiSelect.stories.tsx`    | Default checked/unchecked rows; with a per-row trailing `CurrencyInput`                                                                                                                                                                                                                                 |
| `NavList.stories.tsx`              | `static` with an active item; `drilldown` mobile viewport; ungrouped; custom `renderLink`                                                                                                                                                                                                               |
| `NavTabs.stories.tsx`              | Default; active tab; mobile horizontal-scroll viewport                                                                                                                                                                                                                                                  |
| `PageHeader.stories.tsx`           | Title only; with description; with action slot; closable                                                                                                                                                                                                                                                |
| `Popover.stories.tsx`              | Four placements; trigger + content                                                                                                                                                                                                                                                                      |
| `QuantityStepper.stories.tsx`      | Default; with unit; fractional step (0.5 kg); at minimum; with max; disabled                                                                                                                                                                                                                            |
| `SegmentedControl.stories.tsx`     | Two and three options; controlled selection                                                                                                                                                                                                                                                             |
| `Select.stories.tsx`               | Default; disabled; with placeholder                                                                                                                                                                                                                                                                     |
| `Spinner.stories.tsx`              | sm/md/lg sizes; reduced-motion note                                                                                                                                                                                                                                                                     |
| `SplitMethodSelector.stories.tsx`  | Controlled Equal/Amount/Percentage/Shares selection                                                                                                                                                                                                                                                     |
| `SplitPane.stories.tsx`            | Resizable editor/preview; fixed panes; keyboard resizing; long content; mobile single-column fallback                                                                                                                                                                                                   |
| `StatusBadge.stories.tsx`          | All editor status states; accessible abbreviated label; long content; mobile wrapping                                                                                                                                                                                                                   |
| `SuggestionInput.stories.tsx`      | Controlled with matched options; without create row; open with pre-filled matches; loading; empty (no matches); disabled                                                                                                                                                                                |
| `SystemBanner.stories.tsx`         | All four categories (info/success/warning/error); dismissible                                                                                                                                                                                                                                           |
| `Tabs.stories.tsx`                 | Controlled tabs; default selected; keyboard navigation                                                                                                                                                                                                                                                  |
| `TagInput.stories.tsx`             | Controlled tags; `FormField` integration; error; disabled; keyboard behavior; long content; mobile viewport                                                                                                                                                                                             |
| `Textarea.stories.tsx`             | Default; with value; custom `rows`; disabled; `autoGrow` (fitted to its text, and again when its width changes)                                                                                                                                                                                         |
| `Toast.stories.tsx`                | All six categories triggered imperatively via `useToast`                                                                                                                                                                                                                                                |
| `Toggle.stories.tsx`               | On/off; disabled; label association                                                                                                                                                                                                                                                                     |
| `Tooltip.stories.tsx`              | Four placement variants; hover and focus triggers                                                                                                                                                                                                                                                       |
| `PhotoViewer.stories.tsx`          | Gallery (grid and viewer); grid alone; viewer open; swipe, pinch, double tap, arrow keys, `Esc`; drawn pictures, no network                                                                                                                                                                             |
| `Map.stories.tsx`                  | Markers; clustered; with a line; the person's position; dark; choosing a point. A tile-less style as a `data:` address, so no network                                                                                                                                                                   |

### Themes toolbar

The **Themes** toolbar addon (top-right in the canvas) toggles `data-theme="dark"` on
the canvas root. Since all component styles reference semantic tokens, switching
themes re-renders correctly without touching any component code.

### A11y panel

Every story runs `@storybook/addon-a11y` automatically. The **Accessibility** panel
(bottom of the canvas) reports WCAG 2.1 violations. Violations are treated as build
errors in CI — `storybook build` fails if any story has an a11y issue.

### Adding a story for a new component

1. Create `packages/ui/src/components/<Name>/<Name>.stories.tsx`.
2. Use `satisfies Meta<typeof YourComponent>` (not `Meta<typeof YourComponent>` alone)
   so TypeScript infers arg types.
3. Add the component to the **Component Gallery** section of
   `DesignSystemOverview.stories.tsx` — both the import and a `<ComponentCard>` entry.
4. Always pair `<Input>` and similar bare elements with a `<label>` in stories — the
   a11y addon flags unlabelled controls as errors.
5. Use `aria-hidden` for decorative icons and `aria-label` for meaningful ones.
6. Run `pnpm storybook` locally and confirm the a11y panel shows no violations.
7. Run `pnpm --filter @sovereignfs/ui typecheck` to confirm the stories are type-correct.

### Building and deploying

```bash
pnpm build-storybook          # static output → packages/ui/storybook-static/
pnpm --filter @sovereignfs/ui build-storybook  # same, scoped
```

**CI:** the build job runs `build-storybook` on every pull request that changes
code, so a story that no longer bundles fails the build.
