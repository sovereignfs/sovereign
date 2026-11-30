# @sovereignfs/ui

[![npm](https://img.shields.io/npm/v/@sovereignfs/ui?label=npm)](https://www.npmjs.com/package/@sovereignfs/ui) [![licence](https://img.shields.io/badge/licence-MPL--2.0-blue)](https://github.com/sovereignfs/sovereign/blob/main/packages/ui/LICENSE)

Sovereign Design System — design tokens and React components for building [Sovereign](https://github.com/sovereignfs) apps.

## Installation

```bash
npm install @sovereignfs/ui
# pnpm add @sovereignfs/ui
```

**Peer dependencies:** React 19+

## Usage

### Components

```tsx
import { Button, Input, Card, Dialog, Drawer } from '@sovereignfs/ui';
```

Available components and hooks: `Avatar`, `Badge`, `Button`, `Calendar`, `Card`, `CheckableListRow`, `Checkbox`, `CodeTextarea`, `CompareView`, `ConfirmDialog`, `DatePicker`, `DateRangePicker`, `Dialog`, `DragHandleRow`, `Drawer`, `EmptyState`, `FormField`, `Icon`, `IconPicker`, `Input`, `Menu`, `MergeView`, `NavTabs`, `OverlayHeader`, `PageHeader`, `Popover`, `QuantityStepper`, `SegmentedControl`, `Select`, `Sheet`, `SourceEditor`, `Spinner`, `SplitPane`, `StatusBadge`, `SuggestionInput`, `SystemBanner`, `Tabs`, `TagInput`, `Textarea`, `Toast` / `useToast`, `Toggle`, `Tooltip`, `useDoubleTapHandler`, `useIsMobile`, `useLongPress`, and `useSingleOrDoubleTap`.

`@sovereignfs/ui/text` compares and merges text (`diffLines`, `mergeText`, `resolveMerge`) with no React, for a server too.
`@sovereignfs/ui/markdown` says whether the rich Markdown editor can hold a text unchanged (`checkMarkdownRoundTrip`).
`@sovereignfs/ui/markdown-editor` is that editor, `MarkdownEditor`: a rich and a Markdown view of one text.

### Tokens

The Sovereign runtime injects design tokens globally. Reference them directly in your CSS — no import needed at runtime:

```css
.my-component {
  color: var(--sv-color-text-primary);
  background: var(--sv-color-surface);
  padding: var(--sv-space-4);
  border-radius: var(--sv-radius-md);
}
```

If you need tokens outside the Sovereign runtime (e.g. Storybook, standalone use), import the CSS file:

```ts
import '@sovereignfs/ui/tokens.css';
```

### Token architecture

Tokens follow a two-tier model:

```
Primitive tokens   --sv-grey-50 … --sv-grey-950  /  --sv-space-1 … --sv-space-16
                          │
                          ▼ mapped by semantic layer
Semantic tokens    --sv-color-surface  /  --sv-color-text-primary  /  --sv-shadow-card
```

App developers reference **semantic tokens** — never primitive colours directly. Dark mode and instance theming work by swapping semantic token values; no component changes required.

## Icon component

```tsx
import { Icon } from '@sovereignfs/ui';

<Icon name="bell" size={20} />;
```

Available icon names: `activity`, `alert-triangle`, `bell`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `eye`, `eye-off`, `grid-2x2`, `house`, `info`, `lock`, `log-out`, `mail`, `package`, `pencil`, `plus`, `rotate-ccw`, `search`, `settings`, `shield`, `sliders-horizontal`, `terminal`, `trash-2`, `user`, `x`.

## Documentation

- [Storybook — live component & token gallery](https://sovereignfs.github.io/storybook)
- [Design system reference](../../docs/design-system.md)

## License

[MPL-2.0](LICENSE). The icons are derived from Lucide (ISC); see [NOTICE](NOTICE).
