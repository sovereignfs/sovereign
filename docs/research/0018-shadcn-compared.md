# 0018: shadcn/ui compared with our design system

**Status:** for review · **Date:** 2026-12-22 · **Question:** which components does [shadcn/ui](https://ui.shadcn.com/docs/components) have that
`@sovereignfs/ui` lacks, and which of them are worth building?

## Summary

We have a counterpart for most of its 67 listed components, and many it does not have (the app frame, sign-in, the device vault, Markdown). **Four
are missing and wanted by our apps: `Skeleton`, `InputOTP`, `ToggleButton` and `InputGroup`.** The larger gap is not a missing component: our menus
and tabs cannot be used with the arrow keys, which shadcn gets from the library under it.

## Method

The component list was read from shadcn's documentation page and compared with `packages/ui/src/components`: each component's props and keyboard
handling were read, not only its name. Demand was counted as the files of our apps (core, Fjord, Ledger, Plainwrite, Shopper, Tally, Tusk, Wallet,
Waymark) that write the thing by hand. It is a text search, so the counts are a guide. Haven was left out: its web client is not built, and it will need the chat components
(Trace, Message, Attachment, Code Block), so they should be judged again when it starts. Whether to adopt shadcn itself is [0019](0019-adopting-shadcn.md).

## Missing

| shadcn               | What it is                                     | In our apps today                                       | Verdict                                               |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------- |
| Skeleton             | Grey shapes while a page loads                 | Tusk has its own (9 files); others write "Loading…"     | **Build**                                             |
| Input OTP            | A one-time code, one box for each digit        | Ledger, Tally, Tusk and Waymark each have a code field  | **Build**                                             |
| Toggle               | A button that stays pressed (ours is a switch) | `aria-pressed` by hand in Waymark (11), Tusk (6), Tally | **Build**, as `ToggleButton`, since `Toggle` is taken |
| Toggle Group         | Several pressed buttons; ours chooses one only | The same files                                          | **Build** with the one above                          |
| Input Group          | An icon, unit or button inside a field         | Not counted; `CurrencyInput` is a special case of it    | **Build**                                             |
| Separator            | A line, across or down                         | One in Tusk                                             | Build, it is very small                               |
| Chart                | Charts on Recharts                             | Tally has its own; Ledger draws none                    | Later, when a second app needs one; no dependency     |
| Code Block           | Code with a header, line numbers and copy      | `Markdown` draws a plain one                            | Later                                                 |
| Attachment           | A file with its state and actions              | None found                                              | Later, with an app that sends files                   |
| Direction            | Right-to-left text                             | None                                                    | Not now: it is a decision for every component         |
| Questionnaire, Trace | Steps of questions; an assistant's reasoning   | None                                                    | No                                                    |

## There, but weaker

| Ours                             | What shadcn's does that ours does not                                 | Verdict          |
| -------------------------------- | --------------------------------------------------------------------- | ---------------- |
| `Menu`, `ContextMenu`, `Menubar` | Arrow keys, Home, End, typing to find a row; menus inside menus       | **Repair first** |
| `Tabs`                           | Arrow keys between tabs, which its `role="tab"` promises              | **Repair first** |
| `Toast`                          | A button in it, such as _Undo_ (Wallet made its own)                  | **Add**          |
| `Sheet`                          | A panel from the side on a wide screen; ours is for phones only       | Add when asked   |
| `DataTable`                      | Filtering, pages, choosing rows and columns; ours sorts               | Add when asked   |
| `Combobox`                       | Choosing several; `MemberMultiSelect` does it for people only         | Add when asked   |
| `SwipableMobileCarousel`         | A carousel with buttons on a wide screen                              | Leave            |
| `Select`                         | A list drawn by us; ours is the browser's, which is better on a phone | Leave            |
| `Message`, `Marker`              | Bubbles, reactions, system notes                                      | Leave            |

## Equal

| shadcn                                                                                                                                                                                                                                                                                                                                                          | Ours            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Accordion, Alert, Aspect Ratio, Avatar, Badge, Breadcrumb, Button, Button Group, Calendar, Card, Checkbox, Collapsible, Command, Date Picker, Dialog, Drawer, Hover Card, Item, Kbd, Label, Message Scroller, Navigation Menu, Pagination, Popover, Progress, Radio Group, Resizable, Scroll Area, Slider, Spinner, Table, Textarea, Tooltip, Typography, Input | The same name   |
| Alert Dialog                                                                                                                                                                                                                                                                                                                                                    | `ConfirmDialog` |
| Empty                                                                                                                                                                                                                                                                                                                                                           | `EmptyState`    |
| Field                                                                                                                                                                                                                                                                                                                                                           | `FormField`     |
| Native Select                                                                                                                                                                                                                                                                                                                                                   | `Select`        |
| Sidebar                                                                                                                                                                                                                                                                                                                                                         | `AppSidebar`    |
| Sonner                                                                                                                                                                                                                                                                                                                                                          | `Toast`         |
| Switch                                                                                                                                                                                                                                                                                                                                                          | `Toggle`        |

"Equal" means that it does the same job, not that every option is there.

## Recommendation

1. **Keyboard:** `Menu`, `ContextMenu`, `Menubar` and `Tabs`. It is already the next step of [0017](0017-heroui-in-the-design-system.md).
2. **The four that apps write by hand:** `Skeleton`, `InputOTP`, `ToggleButton` with its group, `InputGroup`. `Separator` and an action in `Toast`
   go with them, being small.
3. **The rest when an app asks.** Built ahead of a need, a component has nothing to be judged by.

All of it is our own code, with no new dependency, as 0017 decided. The look of our dialogs was matched to shadcn's on the same day.
