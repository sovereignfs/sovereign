/**
 * What the rich editor holds: only what Markdown (with GitHub's extensions) can say, and for each thing the way its source said
 * it, so that a text is written back as it was. Attributes named for the source are `null` or empty on anything a person adds,
 * and the serialiser then writes the usual form. Pure: a document model, no view.
 */
import { Schema, type AttributeSpec, type DOMOutputSpec, type NodeSpec } from 'prosemirror-model';

const attrs = (defaults: Record<string, unknown>): Record<string, AttributeSpec> =>
  Object.fromEntries(Object.entries(defaults).map(([name, value]) => [name, { default: value }]));

/**
 * Where a block stood: `gap` is what lay between it and the block before (the very text at the top level, else the count of line
 * breaks), and `indent` the space before it beyond its container's.
 */
const place = { gap: null, indent: '' };

const SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);

function schemeOf(address: string): string | undefined {
  // Browsers pass over spaces and control characters when they read a scheme.
  const read = Array.from(address)
    .filter((char) => char > ' ')
    .join('');
  return /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(read)?.[1]?.toLowerCase();
}

/** An address that may be put in a page: relative, or with a scheme that runs nothing. */
export function isSafeAddress(address: string): boolean {
  const scheme = schemeOf(address);
  return scheme === undefined || SAFE_SCHEMES.has(scheme);
}

/** The schemes whose address is a program or a page of its own: no link a person pastes may bring one into their text. */
const RUNNING_SCHEMES = new Set(['javascript', 'vbscript', 'data']);

const ALIGNMENTS = new Set(['left', 'center', 'right']);

const cell = (tag: 'td' | 'th', role: 'cell' | 'header_cell'): NodeSpec => ({
  content: 'inline*',
  // `colspan`, `rowspan` and `colwidth` are the table commands' own; Markdown has one of each.
  attrs: attrs({ align: null, pad: null, colspan: 1, rowspan: 1, colwidth: null }),
  tableRole: role,
  isolating: true,
  parseDOM: [
    {
      tag,
      getAttrs: (dom) => {
        const align = dom.style.textAlign || dom.getAttribute('data-align') || '';
        return { align: ALIGNMENTS.has(align) ? align : null };
      },
    },
  ],
  toDOM: (node): DOMOutputSpec => [
    tag,
    node.attrs.align ? { 'data-align': String(node.attrs.align) } : {},
    0,
  ],
});

export const schema = new Schema({
  nodes: {
    // What lay before the first block and after the last.
    doc: { content: 'block+', attrs: attrs({ lead: '', tail: '\n' }) },

    paragraph: {
      group: 'block',
      content: 'inline*',
      attrs: attrs(place),
      parseDOM: [{ tag: 'p' }],
      toDOM: () => ['p', 0],
    },
    heading: {
      group: 'block',
      content: 'inline*',
      defining: true,
      attrs: attrs({ ...place, level: 1, underline: null, hashGap: ' ', closing: '' }),
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${String(node.attrs.level)}`, 0],
    },
    horizontal_rule: {
      group: 'block',
      attrs: attrs({ ...place, markup: null }),
      parseDOM: [{ tag: 'hr' }],
      toDOM: () => ['hr'],
    },
    code_block: {
      group: 'block',
      content: 'text*',
      marks: '',
      code: true,
      defining: true,
      // `indented` is the form with four spaces and no fence.
      attrs: attrs({ ...place, indented: false, fence: null, info: '', close: null, open: false }),
      parseDOM: [
        {
          tag: 'pre',
          preserveWhitespace: 'full',
          getAttrs: (dom) => ({ info: dom.getAttribute('data-info') ?? '' }),
        },
      ],
      toDOM: (node) => [
        'pre',
        node.attrs.info ? { 'data-info': String(node.attrs.info) } : {},
        ['code', 0],
      ],
    },
    blockquote: {
      group: 'block',
      content: 'block+',
      defining: true,
      // `bare` writes `>text` without a space; `blank` is how an empty quoted line is written.
      attrs: attrs({ ...place, bare: false, blank: '>' }),
      parseDOM: [{ tag: 'blockquote' }],
      toDOM: () => ['blockquote', 0],
    },
    bullet_list: {
      group: 'block',
      content: 'list_item+',
      attrs: attrs({ ...place, marker: '-', tight: true }),
      parseDOM: [{ tag: 'ul' }],
      toDOM: (node) => ['ul', node.attrs.tight ? { 'data-tight': 'true' } : {}, 0],
    },
    ordered_list: {
      group: 'block',
      content: 'list_item+',
      // `numbering`: each item one more than the last (`up`), or every item the first number (`one`).
      attrs: attrs({ ...place, start: 1, delimiter: '.', numbering: 'up', tight: true }),
      parseDOM: [
        {
          tag: 'ol',
          getAttrs: (dom) => ({ start: Number(dom.getAttribute('start') ?? 1) || 1 }),
        },
      ],
      toDOM: (node) => [
        'ol',
        {
          ...(node.attrs.start === 1 ? {} : { start: String(node.attrs.start) }),
          ...(node.attrs.tight ? { 'data-tight': 'true' } : {}),
        },
        0,
      ],
    },
    list_item: {
      content: 'block+',
      defining: true,
      attrs: attrs({ gap: null, checked: null, spacing: ' ', check: null, checkSpacing: ' ' }),
      parseDOM: [
        {
          tag: 'li',
          getAttrs: (dom) => {
            const checked = dom.getAttribute('data-checked');
            return { checked: checked === null ? null : checked === 'true' };
          },
        },
      ],
      toDOM: (node) => [
        'li',
        node.attrs.checked === null ? {} : { 'data-checked': String(node.attrs.checked) },
        0,
      ],
    },
    table: {
      group: 'block',
      content: 'table_row+',
      tableRole: 'table',
      isolating: true,
      // The delimiter row as written, whether rows begin and end with a pipe, and whether columns were lined up.
      attrs: attrs({ ...place, delimiter: null, leading: true, trailing: true, aligned: false }),
      parseDOM: [{ tag: 'table' }],
      toDOM: () => ['table', ['tbody', 0]],
    },
    table_row: {
      content: '(table_cell | table_header)*',
      attrs: attrs({ after: '' }),
      tableRole: 'row',
      parseDOM: [{ tag: 'tr' }],
      toDOM: () => ['tr', 0],
    },
    table_header: cell('th', 'header_cell'),
    table_cell: cell('td', 'cell'),

    // What the editor does not model (raw HTML, definitions, footnotes): kept as written, and shown.
    raw_block: {
      group: 'block',
      atom: true,
      attrs: attrs({ ...place, raw: '', kind: 'html' }),
      toDOM: (node) => ['pre', { 'data-raw': String(node.attrs.kind) }, String(node.attrs.raw)],
    },

    text: { group: 'inline' },
    image: {
      group: 'inline',
      inline: true,
      draggable: true,
      attrs: attrs({
        src: '',
        alt: '',
        title: null,
        tail: null,
        label: null,
        wasSrc: null,
        wasTitle: null,
        wasAlt: null,
      }),
      parseDOM: [
        {
          tag: 'img',
          getAttrs: (dom) => {
            const src = dom.getAttribute('data-src') ?? dom.getAttribute('src');
            // An image of nothing is not one.
            if (!src) return false;
            return { src, alt: dom.getAttribute('alt') ?? '', title: dom.getAttribute('title') };
          },
        },
      ],
      // Never `src`: the address is the text's, and only the app says what may be loaded for it.
      toDOM: (node) => [
        'img',
        {
          'data-src': String(node.attrs.src),
          alt: String(node.attrs.alt),
          ...(node.attrs.title ? { title: String(node.attrs.title) } : {}),
        },
      ],
    },
    hard_break: {
      group: 'inline',
      inline: true,
      selectable: false,
      attrs: attrs({ markup: null }),
      parseDOM: [{ tag: 'br' }],
      toDOM: () => ['br'],
    },
    // A line break in the source that reads as a space.
    soft_break: {
      group: 'inline',
      inline: true,
      selectable: false,
      attrs: attrs({ raw: '\n' }),
      parseDOM: [{ tag: 'span[data-soft-break]' }],
      toDOM: () => ['span', { 'data-soft-break': '' }, ' '],
    },
    raw_inline: {
      group: 'inline',
      inline: true,
      atom: true,
      attrs: attrs({ raw: '', kind: 'html' }),
      toDOM: (node) => ['code', { 'data-raw': String(node.attrs.kind) }, String(node.attrs.raw)],
    },
  },
  marks: {
    link: {
      inclusive: false,
      // `form`: `[text](address)`, `<address>` or an address written bare.
      attrs: attrs({
        href: '',
        title: null,
        form: 'inline',
        tail: null,
        wasHref: null,
        wasTitle: null,
        depth: 0,
      }),
      parseDOM: [
        {
          tag: 'a[href], a[data-href]',
          getAttrs: (dom) => {
            const href = dom.getAttribute('data-href') ?? dom.getAttribute('href') ?? '';
            // The words are kept, without the link.
            if (RUNNING_SCHEMES.has(schemeOf(href) ?? '')) return false;
            return { href, title: dom.getAttribute('title') };
          },
        },
      ],
      toDOM: (mark) => {
        const href = String(mark.attrs.href);
        return [
          'a',
          {
            ...(isSafeAddress(href) ? { href } : {}),
            'data-href': href,
            ...(mark.attrs.title ? { title: String(mark.attrs.title) } : {}),
            rel: 'noopener noreferrer',
          },
          0,
        ];
      },
    },
    // `depth` is how far inside other marks the source put it, so that they are written in the same order.
    em: {
      attrs: attrs({ marker: null, depth: 0 }),
      parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
      toDOM: () => ['em', 0],
    },
    strong: {
      attrs: attrs({ marker: null, depth: 0 }),
      parseDOM: [
        { tag: 'strong' },
        { tag: 'b', getAttrs: (dom) => (dom.style.fontWeight === 'normal' ? false : null) },
        {
          style: 'font-weight',
          getAttrs: (value) => (/^(bold|[6-9]00)/.test(value) ? null : false),
        },
      ],
      toDOM: () => ['strong', 0],
    },
    strike: {
      attrs: attrs({ marker: null, depth: 0 }),
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
      toDOM: () => ['s', 0],
    },
    code: {
      attrs: attrs({ ticks: null, padded: false }),
      parseDOM: [{ tag: 'code' }],
      toDOM: () => ['code', 0],
    },
    // A character the source spelled another way (`\*`, `&amp;`): written back so while it is unchanged.
    source: {
      inclusive: false,
      attrs: attrs({ raw: '', value: '' }),
      toDOM: () => ['span', 0],
    },
  },
});

export type MarkdownSchema = typeof schema;
