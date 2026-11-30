# Research 0016 — Editing Markdown in the design system

|            |                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Status** | Accepted: the editor’s packages were agreed on 2026-11-30, and [RFC 0010](../rfcs/0010-editing-text.md) is implemented   |
| **Date**   | November 2026                                                                                                            |
| **Author** | Claude Code (with `kasunben`)                                                                                            |
| **Scope**  | `@sovereignfs/ui` ([specification](../specs/design-system.md) §6 and §7); Plainwrite, the first app that needs an editor |

---

## Question

`@sovereignfs/ui` needs a rich Markdown editor with a Markdown view of the same text, a source editor with Markdown and MDX
highlighting, and a side-by-side compare with a three-way merge. What should do the editing, parsing and comparing, under the design
system's rules and under an app's production content security policy?

## What it has to hold

From Plainwrite, the first app that needs it (its design §7.3, §7.4, §10.2 and §14):

- headings, emphasis, links, lists, quotes, code, images, tables and horizontal rules, in a rich view and a Markdown view of one text,
  switched at any time;
- a text the rich view would change opens there read only, with the reason, and is edited in the Markdown view: **a person never loses
  bytes they did not touch**;
- an image's path is relative to a file in a repository, so the app supplies each image's preview address;
- the policy: scripts by nonce with `strict-dynamic` and no `eval`; style elements only from itself or with the nonce; style
  attributes allowed; images only from itself and `blob:`; nothing fetched or loaded from another site.

From the design system: CSS Modules and `--sv-*` tokens only; **no runtime CSS-in-JS and no third-party component framework** (§6.1);
no runtime `dependencies`, anything beyond React being an **optional peer** needed only by what uses it (§7), as `@dnd-kit` is for
reordering and `maplibre-gl` for the map, which has an entry of its own; everything keyboard-complete, light and dark, usable on a
phone.

## Method

- **This organisation's prior art:** Fjord's `fjord-editor` (MDXEditor on Lexical for documents, CodeMirror for notes) and its design.
- **The registry:** versions, licences, dependency trees and unpacked sizes, read from npm's metadata on 2026-11-29. No package was
  downloaded for this repository.
- **Sizes in a browser:** the parser and CodeMirror bundled and gzipped from copies Fjord had already installed on this machine;
  ProseMirror's and Lexical's from bundlephobia, which measures one package with its dependencies at a time, so a stack's total is an
  estimate.
- **Fidelity:** a throwaway serialiser run over the 64 `.md` entries of Plainwrite's test corpus (real entries from public Astro sites
  and themes, read where they are and copied nowhere), with the parser from Fjord's copies.
- **Not done:** ProseMirror and Lexical were not run. Nothing was tried in a browser or under the policy. Tiptap's and Milkdown's
  behaviour is from their documentation as known, not from their source.

## Findings

### 1. The rich view

| Engine                            | Packages | Unpacked | Gzip, about  | Against the rules                                                                                                                            |
| --------------------------------- | -------- | -------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| ProseMirror's libraries (MIT)     | 14       | 2.7 MB   | 75–80 KB     | Headless: a document model and a view, no interface of its own, styles by a stylesheet we write. Fits as `maplibre-gl` does                  |
| Lexical and `@lexical/*` (MIT)    | 32       | 10.9 MB  | 68 KB (core) | Headless core, but tables, lists and the React binding are many packages, and its Markdown support is a set of rewrites without tables       |
| Tiptap (MIT)                      | 50       | 11.2 MB  | not measured | A framework over ProseMirror; injects a style element by default (a nonce can be given)                                                      |
| Milkdown (MIT)                    | 146      | 25.8 MB  | not measured | A framework over ProseMirror and remark                                                                                                      |
| MDXEditor (MIT), as Fjord uses it | 240      | 37.0 MB  | not measured | A component framework with its own interface and styles: §6.1 excludes it                                                                    |
| Our own, on `contenteditable`     | 0        | —        | —            | Selection, input methods, phone keyboards, undo, paste and tables are what these libraries exist to get right. Not a reasonable thing to own |

The ProseMirror row is the engine alone; the parser is counted below.

### 2. The parser

The rich view should read a text as the site that will publish it does. Astro, which Plainwrite serves, builds Markdown with GitHub's
extensions (GFM) on by default, through [Sätteri](https://docs.astro.build/en/reference/markdown-processors/satteri/) since Astro 7 or
through the unified processor (`remark`) before it and by choice; both give plugins the **mdast** tree
([Astro's guide](https://docs.astro.build/en/guides/markdown-content/)).

| Parser                                              | Notes                                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `micromark` and `mdast-util-*` (MIT)                | `remark`'s own parser and serialiser: CommonMark and GFM, a position for every node, a serialiser that escapes by context. 34 KB gzip (measured) |
| `markdown-it` (MIT), as `prosemirror-markdown` uses | 7 packages, about 40 KB gzip. Positions for blocks only, so the source's choices are harder to keep; a different parser from the site's          |
| `@lezer/markdown` (MIT)                             | Made for highlighting: a tree with positions, no serialiser, no decoded values                                                                   |
| Our own                                             | A CommonMark parser is large and its edge cases are where bytes are lost                                                                         |

### 3. How many real texts the rich view could hold

The measure is the strict one: each block, parsed and written back, must be byte for byte what it was; the empty lines between blocks
are kept either way.

| Of 64 real `.md` bodies                                          | Result                         |
| ---------------------------------------------------------------- | ------------------------------ |
| Hold raw HTML (12) or footnotes (5): read only whatever is built | 13                             |
| The other 51, written in one fixed style                         | 41 exact (1061 of 1119 blocks) |
| The other 51, keeping each source's own choices                  | 47 exact (1109 of 1119 blocks) |

So a strict check is workable, and keeping the source's choices (list markers, emphasis markers, fences, table padding, rules,
heading form) is worth doing. What the throwaway serialiser still missed: escapes that change nothing (`portfolios\_`), a trailing
space, an unclosed fence and a fence whose information line holds backslashes. Each is a thing the document model can remember.

### 4. The source editor

| Choice                               | Packages | Gzip   | Findings                                                                                                                                                                                                                                                  |
| ------------------------------------ | -------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CodeMirror 6, with `@lezer/markdown` | 13       | 109 KB | Excellent with large texts. **Writes its stylesheet at run time** (`style-mod`), which §6.1 rules out; under the policy it needs the nonce passed in, and Fjord found it unstyled without one. No MDX highlighting of its own                             |
| CodeMirror 6, with `lang-markdown`   | 22       | 172 KB | The same, with Markdown commands and an HTML, CSS and JavaScript highlighter along                                                                                                                                                                        |
| Monaco                               | —        | MBs    | Workers and injected styles; phones not supported                                                                                                                                                                                                         |
| A `textarea` over a highlighted copy | 0        | —      | The browser's own editing: input methods, selection, undo, spelling, screen readers and phone keyboards behave as everywhere. Styled by CSS Modules. The highlighter is ours; a very long text must lose its colours to stay quick; no folding, no search |

A `textarea` gives back line breaks as `\n`, so the editor must remember each line's own and put it back.

### 5. Compare and merge

`@codemirror/merge` compares two texts and does not merge three. A line comparison (Myers) and a three-way merge over it are a few
hundred lines of pure code with no dependency, and work on whole lines with their endings, so a merge loses no byte. `diff` and
`node-diff3` (both small) would do the comparison, at the cost of packages and of mapping their results back to bytes.

## Recommendation

1. **The source editor, the compare view and the merge are built with no dependency:** a `textarea` over a highlighter of our own,
   and our own comparison and three-way merge. They fit every rule as it stands, and the source editor is also the rich editor's
   Markdown view.
2. **The rich view is ProseMirror's libraries, parsed and written by `micromark` and `mdast`,** the document model and both directions
   ours, in an entry of its own (`@sovereignfs/ui/markdown-editor`) whose packages are optional peers, as the map's is. No
   component framework, no runtime styles, the site's own parser, and a serialiser that keeps the source's choices.
3. **The round-trip check is exported apart from the editor,** pure, so a server can call it.

The cost is a long list for an app that wants the rich editor: **14 packages it names, 73 in all, 4.7 MB unpacked,** about 110–115 KB
gzipped in the page. 70 of the 73 are not in this repository's lock file yet. **Adding them is the owner's to agree** (appendix).

What would change the answer: a rule change allowing runtime styles would make CodeMirror the better source editor for very long
files; a wish for fewer packages over the site's own parser would swap `mdast` for `markdown-it` (about 21 packages instead of 73).

## Appendix — the packages of the rich editor

Latest releases more than a day old on 2026-11-29, from `registry.npmjs.org`; sizes are unpacked, as the registry publishes them.

**Named by `@sovereignfs/ui` (14):**

| Package                    | Version | Licence | Unpacked |
| -------------------------- | ------- | ------- | -------: |
| `prosemirror-model`        | 1.25.13 | MIT     |   518 KB |
| `prosemirror-state`        | 1.4.4   | MIT     |   180 KB |
| `prosemirror-view`         | 1.44.0  | MIT     |   895 KB |
| `prosemirror-keymap`       | 1.2.3   | MIT     |    26 KB |
| `prosemirror-commands`     | 1.7.2   | MIT     |   130 KB |
| `prosemirror-history`      | 1.5.2   | MIT     |    69 KB |
| `prosemirror-inputrules`   | 1.7.0   | MIT     |    51 KB |
| `prosemirror-schema-list`  | 1.6.1   | MIT     |    56 KB |
| `prosemirror-tables`       | 1.8.5   | MIT     |   447 KB |
| `prosemirror-gapcursor`    | 1.4.1   | MIT     |    41 KB |
| `mdast-util-from-markdown` | 2.1.0   | MIT     |   103 KB |
| `mdast-util-to-markdown`   | 2.2.5   | MIT     |   194 KB |
| `mdast-util-gfm`           | 3.1.0   | MIT     |    22 KB |
| `micromark-extension-gfm`  | 3.0.0   | MIT     |    20 KB |

**Brought along by them (59, all MIT):** `prosemirror-transform` 1.12.7, `orderedmap` 2.1.1, `rope-sequence` 1.3.4, `w3c-keyname`
2.2.8; `micromark` 4.0.3, `micromark-core-commonmark` 2.0.4; `micromark-extension-gfm-autolink-literal` 2.1.0, `-footnote` 2.1.0,
`-strikethrough` 2.1.0, `-table` 2.1.2, `-tagfilter` 2.0.0, `-task-list-item` 2.1.0; `micromark-factory-destination`, `-label`,
`-title`, `-whitespace` 2.0.1, `-space` 2.1.0; `micromark-util-character` 2.1.1, `-chunked`, `-classify-character`,
`-combine-extensions`, `-decode-string`, `-encode`, `-html-tag-name`, `-normalize-identifier`, `-resolve-all`, `-sanitize-uri`,
`-symbol` 2.0.1, `-decode-numeric-character-reference` 2.0.2, `-edit-map` 1.0.0, `-subtokenize` 2.1.0, `-types` 2.0.3;
`mdast-util-gfm-autolink-literal` 2.1.2, `-footnote` 2.1.0, `-strikethrough` 2.0.1, `-table` 2.0.1, `-task-list-item` 2.0.1;
`mdast-util-find-and-replace` 3.0.5, `mdast-util-phrasing` 4.1.0, `mdast-util-to-string` 4.0.0; `unist-util-is` 6.0.1,
`unist-util-stringify-position` 4.0.0, `unist-util-visit` 5.2.0, `unist-util-visit-parents` 6.1.0; `@types/mdast` 4.0.4,
`@types/unist` 3.0.3, `@types/debug` 4.1.13, `@types/ms` 2.1.0; `character-entities` 2.0.2, `decode-named-character-reference`
1.3.0, `ccount` 2.0.1, `longest-streak` 3.1.0, `markdown-table` 3.1.0, `zwitch` 2.0.4, `devlop` 1.1.0, `dequal` 2.0.3,
`escape-string-regexp` 5.0.0, `debug` 4.4.3, `ms` 2.1.3.
