# RFC 0010 — Editing text in the design system

|              |                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| **Status**   | Implemented                                                                                           |
| **Date**     | November 2026                                                                                         |
| **Author**   | Claude Code (design work for `kasunben`'s Plainwrite)                                                 |
| **Scope**    | `@sovereignfs/ui`: `SourceEditor`, `CompareView`, `MergeView`, `MarkdownEditor` and three new entries |
| **Research** | [0016](../research/0016-editing-markdown.md)                                                          |
| **Tasks**    | [2.8 to 2.10](../epics/design-system.md)                                                              |

## Summary

An app that edits text people keep, in files of their own, gets three things from the design system:

1. **`SourceEditor`**, plain text with Markdown or MDX colours, every line break kept as it was;
2. **`CompareView` and `MergeView`**, two texts side by side and a three-way merge a person resolves, over pure functions a server can
   call too;
3. **`MarkdownEditor`**, a rich view and a Markdown view of one text, switched at any time, which never rewrites what a person did not
   touch: a text it cannot hold exactly is shown read only in the rich view, with the reason.

The first two need no package. The third needs ProseMirror's libraries and the `micromark` family, as optional peers, in entries of
their own (research 0016).

## Motivation

Plainwrite writes people's Markdown back into their repositories. Its entry screen needs a rich editor and a source editor, and its
conflict screen a comparison and a merge. `@sovereignfs/ui` has a `textarea` for code and a component that displays a part of
Markdown, and none of these. Reusable interface is built here first (design system §8).

## Design

### 1. Entries

| Entry                             | Holds                                                                            | Needs                            | Where it runs      |
| --------------------------------- | -------------------------------------------------------------------------------- | -------------------------------- | ------------------ |
| `@sovereignfs/ui`                 | `SourceEditor`, `CompareView`, `MergeView`                                       | React                            | A page             |
| `@sovereignfs/ui/text`            | `diffLines`, `diffWords`, `splitLines`, `joinLines`, `mergeText`, `resolveMerge` | Nothing                          | A page or a server |
| `@sovereignfs/ui/markdown`        | `checkMarkdownRoundTrip` and its types                                           | `mdast` peers, a few ProseMirror | A page or a server |
| `@sovereignfs/ui/markdown-editor` | `MarkdownEditor` and its types                                                   | All the peers                    | A page             |

`text` and `markdown` say no `'use client'` in the published package, so a server component or a job can call them. Every peer is
optional: an app with no rich editor installs none.

### 2. `SourceEditor`

- A `textarea` over a coloured copy of the same text, in one scrolling box, so selection, input methods, undo, spelling, screen
  readers and a phone's keyboard are the browser's own.
- `language`: `markdown`, `mdx` (also `import` and `export` lines, tags and `{…}`) or `text`. The highlighter is ours, pure, line by
  line. It colours and underlines only: a bolder or slanted copy would drift from the text typed.
- **Bytes:** each line keeps its own ending (`\r\n`, `\n`, `\r`), a byte order mark and a missing final newline stay, and an unedited
  text is never reported as changed.
- **Keyboard:** Tab leaves the field, as in any form; `Ctrl`/`Cmd` with `]` and `[` indents and outdents; in Markdown, Enter
  continues a list or a quote, and on an empty item ends it. Both type through the browser, so undo covers them.
- A text longer than the highlighting limit is edited without colours, and says so.

### 3. Comparing and merging

- Whole lines, with their endings: a result is made of the lines of its sources, byte for byte.
- `mergeText(base, ours, theirs)` gives, in order, the parts that agree, those one side changed (applied), those both changed alike
  (taken once) and **conflicts**: both changed the same or touching lines differently. Nothing is chosen for a person.
- `resolveMerge(merge, choices)` takes a choice for each conflict (mine, theirs, both, or a text typed) and gives how many are
  open, and the merged text once none is.
- `CompareView` shows two texts side by side with the changed lines and words marked, and one under the other on a phone.
- `MergeView` shows the merge: applied changes marked, each conflict with both sides and the base, a choice and a way to edit it. It
  gives the app the text and the count still open; saving with conflicts open is the app's to refuse.

### 4. `MarkdownEditor`

- **Two views of one text.** The text is the state; the rich view is read from it when shown, and writes it only when the person edits.
- **The check.** The text is parsed (`micromark`, GitHub's extensions), turned into the editor's document, and written back. Only a
  text that comes back **byte for byte** is editable there. Otherwise the rich view is read only and says why, naming lines: raw HTML,
  footnotes, reference-style links, mixed line endings, or formatting that would be rewritten. `checkMarkdownRoundTrip(text)` is that
  check, exported and pure.
- **Keeping the source's choices.** The document remembers list markers and numbering, emphasis and strong markers, heading form,
  fences, rules, table padding, escapes and the empty lines between blocks, so that more real texts are held exactly and an edit
  changes only its own block. New content takes the text's own habits, else one default style.
- **What it holds:** headings, bold, italic, strikethrough, inline code, links, bullet, numbered and task lists, quotes, code
  blocks, images, tables and rules. Nothing Markdown cannot say.
- **Images:** the app gives `imageSrc(source)` the address to preview a source with. With no address the alt text is shown and
  **nothing is loaded**: the source itself is never put in the page.
- **Nothing of a text runs or is fetched:** no raw HTML is rendered, a link is not followed while editing, and an address with a
  scheme other than `http`, `https`, `mailto` or `tel` is never put in the page.
- **Interface:** a toolbar (one stop in the Tab order, arrows between its buttons) with every action also on a shortcut or a menu,
  the switch between views, link and image dialogs, table actions. On a phone the toolbar scrolls sideways and its targets are
  `--sv-touch-target-min`.
- **Styles** are a CSS Module on tokens, the engine's required rules among them. Nothing writes a style element.

### 5. The content security policy

All of it works under a policy with scripts by nonce, no `eval`, style elements from itself or by nonce, images from itself and
`blob:`, and no other origin: no component writes a style element, compiles code or loads anything of its own. It is tested in a
browser under such a policy, not only in a simulated page.

## Alternatives

Research 0016: Lexical, Tiptap, Milkdown and MDXEditor for the rich view; `markdown-it` for parsing; CodeMirror and Monaco for the
source editor. In short: the frameworks are ruled out or add layers, `markdown-it` is not the site's parser and keeps fewer of the
source's choices, and CodeMirror writes its stylesheet at run time, which §6.1 forbids.

## Open questions

1. **The packages of the rich editor:** 14 named as optional peers, 73 in all, 4.7 MB unpacked, all MIT (research 0016, appendix).
   Until they are agreed, tasks 2.8 and 2.9 are built and 2.10 is not. **Settled:** agreed on 2026-11-30; 2.10 is built.

## Compatibility

Additions only: a minor version of `@sovereignfs/ui` for each task, nothing for an app that uses none of it. An app using the rich
editor installs the peers; one that does not installs nothing new.
