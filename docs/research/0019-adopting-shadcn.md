# Research 0019 — Adopting shadcn/ui in place of our own components

|            |                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| **Status** | Decided: the owner chose option A, the full move ([RFC 0013](../rfcs/0013-shadcn-as-the-base.md))                    |
| **Date**   | December 2026                                                                                                        |
| **Author** | Claude Code (with `kasunben`)                                                                                        |
| **Scope**  | `@sovereignfs/ui` ([specification](../specs/design-system.md)); revisits [0017](0017-heroui-in-the-design-system.md) |

## Question

[0017](0017-heroui-in-the-design-system.md) tried HeroUI and kept our own components. One reason to want a library was not to write everything
from scratch. Does [shadcn/ui](https://ui.shadcn.com/) change that decision?

## Short answer

**Not for what we have; yes for what we have not.** shadcn's common set is as heavy as HeroUI's, and it covers about 30% of our code, which is not
the part that needs repairs. But it is source to copy and not a package to depend on, so it can be taken **a component at a time**, and most of what
we lack needs no library under it. The recommendation is to keep our components and **start every new one from shadcn's source**, not from nothing.

## Method

As in 0017, on 2026-12-22, in a throwaway project: shadcn's `nova` style as published in its registry, in both its versions (on Radix and on Base UI),
React 19 and Tailwind 4. Sizes are esbuild, minified, gzip level 9, without React. A page with our components beside shadcn's was rendered on a server,
hydrated, and driven in Chromium and WebKit under core's production policy for scripts and styles.

**Not done:** nothing ran in core or in Next.js; no real phone or screen reader; no app was moved.

## Findings

### 1. What it weighs

| Gzipped JavaScript                | shadcn on Radix | shadcn on Base UI | HeroUI (0017) | Ours (0017) |
| --------------------------------- | --------------- | ----------------- | ------------- | ----------- |
| A button                          | 14 KB           | 15 KB             | 32 KB         | 0.4 KB      |
| A button and a labelled field     | 16 KB           | 24 KB             | 81 KB         | 0.7 KB      |
| A menu and a button               | 48 KB           | 74 KB             | 74 KB         | 16 KB       |
| A dialog and a button             | 31 KB           | 37 KB             | 50 KB         | 14 KB       |
| A combobox                        | 69 KB           | 72 KB             | 85 KB         | 16 KB       |
| **The common set** (21 of theirs) | **139 KB**      | **160 KB**        | **132 KB**    | **20 KB**   |
| The same without the combobox     | 91 KB           | 143 KB            | —             | —           |

The sets are the nearest equivalents and not identical. 11 KB of every shadcn figure is `cn`, which merges Tailwind class names; without Tailwind it
is not needed. On Radix the combobox still comes from Base UI, so the full set carries both. With our own combobox, the Radix version would add about
70 KB to the set.

### 2. What it would replace

| In `packages/ui`, without tests and stories                    | Components | Lines             |
| -------------------------------------------------------------- | ---------- | ----------------- |
| With a counterpart in shadcn, the sidebar included             | 54         | about 8,900 (29%) |
| Ours alone: `AppFrame`, sign-in, the vault, editors, `Icon`, … | 80         | about 21,500      |

Of the 46 times a `fix` touched a component's folder in the last three months, **9 were in the first group**: four in `AppSidebar`, and one each in
`Popover`, `Dialog`, `Drawer`, `Sheet` and `Textarea`. The other 37 were in parts no library has, `Account`, `AppFrame` and `Auth` first. Adopting
shadcn would have spared us few of them.

### 3. Behaviour

It is better than ours where 0017 found HeroUI better. Opening a menu focuses its first item; arrow keys and a typed letter move; arrow keys move
between tabs; Escape closes a popover and then its dialog; focus goes back. All of it held in both browsers, with no hydration error. Our menus and
tabs have no arrow keys.

### 4. The look

Mapping 19 variables to `--sv-*` tokens carried over colours, both themes and the typeface.

| Property                | Ours             | shadcn, tokens mapped             | To do                                                     |
| ----------------------- | ---------------- | --------------------------------- | --------------------------------------------------------- |
| Button and field        | 36px, 8px radius | 32px, 10px radius                 | Override                                                  |
| **The same on a phone** | 44px             | **32px**                          | Override in every control: §6.2 asks for the touch target |
| Button weight           | 600              | 500                               | Override                                                  |
| Destructive button      | Red outline      | Red tint, faint in the dark theme | Override                                                  |

### 5. The policy, the shell and Tailwind

- **Policy:** Radix's scroll lock adds a style element, which the policy blocks. With the nonce given to it once (`get-nonce`), nothing was blocked.
- **Shell root:** the source has to be edited to portal into `#sv-app-shell`. Since the source is ours, it is one property on each overlay, where
  HeroUI needed names marked unsafe.
- **Tailwind:** compiled by us to a plain stylesheet, the common set is 11 KB gzipped, against HeroUI's 18. Tailwind's reset must stay out, as in
  0017, with a small one limited to shadcn's elements in its place.

### 6. Upkeep

shadcn is copied, not installed. That has two sides:

- **For:** nothing breaks on an upgrade; anything can be changed; the licence (MIT) allows it, with its notice kept.
- **Against:** a repair made by shadcn does not reach us unless we compare and merge it, which is harder the more we have changed. **What we copy we
  maintain**, as now. Only what is in Radix or Base UI is maintained for us, and that is where the weight is.

### 7. What we lack needs little of it

From [0018](0018-shadcn-compared.md), the size beyond `cn`:

| Component    | Library under it | Adds    |
| ------------ | ---------------- | ------- |
| Skeleton     | None             | 0.1 KB  |
| Input Group  | None of weight   | 3.7 KB  |
| Toggle       | Radix            | 4.1 KB  |
| Input OTP    | `input-otp`      | 4.6 KB  |
| Separator    | Radix            | 2.0 KB  |
| Toggle Group | Radix            | 10.2 KB |

Without Radix a separator, a pressed button and a group of them are a few lines each: `aria-pressed` and a `role`.

## Options

| Option                                                | For                                                     | Against                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A. Replace our 54 with shadcn's                       | Best behaviour; a well-known base; agents know it       | About 70 to 120 KB more script; Tailwind; every control overridden; 54 rewritten for few repairs saved |
| **B. Keep ours; start new ones from shadcn's source** | No writing from nothing; no weight; look and rules stay | Each is converted to CSS Modules by us; behaviour in what we have is still ours to repair              |
| C. B, with Radix under our menus and tabs             | Keyboard behaviour kept by others                       | 38 KB for menus and tabs together, for what is mostly arrow keys                                       |
| D. Go on writing our own                              | Nothing to decide                                       | The slow part stays slow                                                                               |

## Recommendation

**Not followed.** This recommended option B. On 2026-12-22 the owner chose option A for the long term, at the time when it costs least.
[RFC 0013](../rfcs/0013-shadcn-as-the-base.md) has the design, and measures Base UI and real pages further than this did.

**Option B.**

1. **A rule for new components:** look in shadcn first. If it has it, convert its structure, states and accessibility to CSS Modules on `--sv-*`
   tokens, and keep its notice. Write from nothing only what it does not have.
2. **Start with the ones apps write by hand:** `Skeleton`, `InputOTP`, `ToggleButton` and its group, `InputGroup`, `Separator`.
3. **Repair the arrow keys ourselves,** once, as one shared piece for `Menu`, `ContextMenu`, `Menubar` and `Tabs`.
4. **Allow Radix only for a named need,** such as menus inside menus, one component at a time, with its size written in the task. It needs §7 of the
   specification changed first.

**What would change the answer:** accepting about 70 KB more script on pages that use most controls, together with Tailwind. Option A on Radix, with
our own combobox, would then be the one to choose, before HeroUI: it is lighter in ordinary use, and it can be adopted gradually.

## Sources

shadcn's [components](https://ui.shadcn.com/docs/components), [theming](https://ui.shadcn.com/docs/theming), registry (`nova`, Radix and Base UI) and
licence; npm metadata for `radix-ui`, `@base-ui/react`, `cn` and `input-otp`; all read on 2026-12-22.
