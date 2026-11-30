/**
 * The editor's document written as Markdown: `mdast-util-to-markdown`, which knows what must be escaped where, made to write each
 * thing as its source wrote it. Every block written is read back; where the result would say something else, it is written the
 * serialiser's own way instead. So how a thing was written is a wish, and what it says is not.
 */
import { defaultHandlers, toMarkdown } from 'mdast-util-to-markdown';
import { gfmToMarkdown } from 'mdast-util-gfm';
import type { Mark, Node as PMNode } from 'prosemirror-model';
import {
  isEmpty,
  isLoose,
  meaning,
  runTogether,
  sameMeaning,
  saying,
  standsFor,
  type BlockKind,
} from './meaning';
import { asRead, parseMarkdown } from './parse';
import type { MdNode } from './tree';

// Round what is written as it stands: it is not escaped, and no escape in it is taken away. Control characters no text holds.
const OPEN = '\u0001';
const SHUT = '\u0002';
/**
 * The serialiser judges whether emphasis will form by the characters on each side of its markers, and a mark here is to it a letter. So
 * punctuation at either end of what is kept stays outside the marks, where it is seen for what it is: bold that begins with a code
 * span, after a letter, needs that letter written as a reference. A backslash stays inside, where it is not taken for an escape to
 * try without.
 */
const SHOWN = /^(?!\\)[\p{P}\p{S}]$/u;

function kept(value: string): string {
  const characters = Array.from(value);
  const first = characters.length > 1 && SHOWN.test(characters[0] as string) ? 1 : 0;
  const last =
    characters.length > first + 1 && SHOWN.test(characters[characters.length - 1] as string)
      ? 1
      : 0;
  const end = characters.length - last;
  return [
    ...characters.slice(0, first),
    OPEN,
    ...characters.slice(first, end),
    SHUT,
    ...characters.slice(end),
  ].join('');
}
const bare = (value: string) => value.replaceAll(OPEN, '').replaceAll(SHUT, '');

// ── The document as a tree ────────────────────────────────────────────────────────────────────

type Attributes = Readonly<Record<string, unknown>>;

const isBreak = (node: MdNode) => node.type === 'break' || node.type === 'svSoft';

/**
 * A mark as a node. Emphasis cannot begin or end on a space or a line break, so what a person typed or marked there moves outside
 * it, where Markdown can have it.
 */
function emphasis(type: string, sv: Attributes, children: MdNode[]): MdNode[] {
  const inside = [...children];
  const before: MdNode[] = [];
  const after: MdNode[] = [];
  for (let first = inside[0]; first; first = inside[0]) {
    const space = first.type === 'text' ? (/^\s+/.exec(first.value ?? '')?.[0] ?? '') : '';
    if (isBreak(first)) before.push(inside.shift() as MdNode);
    else if (space) {
      before.push({ type: 'text', value: space });
      const rest = (first.value as string).slice(space.length);
      if (rest) inside[0] = { type: 'text', value: rest };
      else inside.shift();
    } else break;
  }
  for (let last = inside[inside.length - 1]; last; last = inside[inside.length - 1]) {
    const value = last.type === 'text' ? (last.value ?? '') : '';
    const rest = value.trimEnd();
    if (isBreak(last)) after.unshift(inside.pop() as MdNode);
    else if (rest.length < value.length) {
      after.unshift({ type: 'text', value: value.slice(rest.length) });
      if (rest) inside[inside.length - 1] = { type: 'text', value: rest };
      else inside.pop();
    } else break;
  }
  return [...before, ...(inside.length > 0 ? [{ type, sv, children: inside }] : []), ...after];
}

const MARK_NODES: Readonly<Record<string, string>> = {
  em: 'emphasis',
  strong: 'strong',
  strike: 'delete',
};
const RANK = ['link', 'strong', 'em', 'strike'];
const own = (mark: Mark) => mark.type.name !== 'source' && mark.type.name !== 'code';

function leaf(node: PMNode, flat: boolean): MdNode {
  const { attrs } = node;
  switch (node.type.name) {
    case 'soft_break':
      return flat ? { type: 'text', value: ' ' } : { type: 'svSoft', value: String(attrs.raw) };
    case 'hard_break':
      return { type: 'break', sv: attrs };
    case 'image':
      return {
        type: 'image',
        url: String(attrs.src),
        alt: String(attrs.alt),
        title: attrs.title as string | null,
        sv: attrs,
      };
    default:
      return { type: 'svRaw', value: String(attrs.raw) };
  }
}

/** A block's inline nodes as a tree, a mark that runs further holding those that run less far. */
function phrasing(items: readonly PMNode[], applied: readonly Mark[], flat: boolean): MdNode[] {
  // An address that is its own link text is written as it is: no character of it can be spelled another way.
  const address = applied.some((mark) => mark.type.name === 'link' && mark.attrs.form !== 'inline');
  const out: MdNode[] = [];
  const pending = (node: PMNode) =>
    node.marks.filter((mark) => own(mark) && !applied.some((other) => other.eq(mark)));
  for (let i = 0; i < items.length;) {
    const item = items[i] as PMNode;
    const marks = pending(item);
    if (marks.length > 0) {
      let best = marks[0] as Mark;
      let length = 0;
      for (const mark of marks) {
        let end = i;
        while (end < items.length && mark.isInSet((items[end] as PMNode).marks)) end++;
        const better =
          end - i > length ||
          (end - i === length &&
            (Number(mark.attrs.depth) - Number(best.attrs.depth) ||
              RANK.indexOf(mark.type.name) - RANK.indexOf(best.type.name)) < 0);
        if (better) {
          best = mark;
          length = end - i;
        }
      }
      const children = phrasing(items.slice(i, i + length), [...applied, best], flat);
      if (best.type.name === 'link') {
        out.push({
          type: 'link',
          url: String(best.attrs.href),
          title: best.attrs.title as string | null,
          sv: best.attrs,
          children,
        });
      } else {
        out.push(...emphasis(MARK_NODES[best.type.name] as string, best.attrs, children));
      }
      i += length;
      continue;
    }
    const code = item.marks.find((mark) => mark.type.name === 'code');
    if (code && item.isText) {
      let value = '';
      for (; i < items.length; i++) {
        const next = items[i] as PMNode;
        if (!next.isText || !code.isInSet(next.marks) || pending(next).length > 0) break;
        value += next.text;
      }
      out.push({ type: 'inlineCode', value, sv: code.attrs });
      continue;
    }
    i++;
    if (!item.isText) {
      out.push(leaf(item, flat));
      continue;
    }
    const text = item.text ?? '';
    const source = item.marks.find((mark) => mark.type.name === 'source');
    const value = String(source?.attrs.value ?? '');
    const times = value ? text.length / value.length : 0;
    if (!address && source && Number.isInteger(times) && value.repeat(times) === text) {
      out.push({ type: 'svRaw', value: String(source.attrs.raw).repeat(times) });
      continue;
    }
    const last = out[out.length - 1];
    if (last?.type === 'text') last.value += text;
    else out.push({ type: 'text', value: text });
  }
  return out;
}

const children = (node: PMNode) => Array.from({ length: node.childCount }, (_, i) => node.child(i));

const isCode = (node: PMNode) => node.marks.some((mark) => mark.type.name === 'code');

/**
 * A block's inline nodes as Markdown can hold them: no space at either end, which would be read away or have to be spelled out,
 * and no break with nothing after it, which written would be a backslash.
 */
function content(node: PMNode): PMNode[] {
  const items = children(node);
  const idle = (item: PMNode | undefined) =>
    !!item &&
    (item.type.name === 'hard_break' ||
      item.type.name === 'soft_break' ||
      (item.isText && !isCode(item) && item.text?.trim() === ''));
  while (idle(items[items.length - 1])) items.pop();
  // A paragraph may begin with a hard break; a heading and a cell, which are one line, may not.
  const leads = (item: PMNode | undefined) =>
    idle(item) && (item?.type.name !== 'hard_break' || node.type.name !== 'paragraph');
  while (leads(items[0])) items.shift();
  const trim = (at: number, how: (text: string) => string) => {
    const item = items[at];
    if (!item?.isText || isCode(item)) return;
    const text = how(item.text ?? '');
    if (text !== item.text) items[at] = item.type.schema.text(text, item.marks);
  };
  trim(0, (text) => text.replace(/^[ \t\n]+/, ''));
  trim(items.length - 1, (text) => text.replace(/[ \t\n]+$/, ''));
  return items;
}
const isList = (node: PMNode) =>
  node.type.name === 'bullet_list' || node.type.name === 'ordered_list';

/** A list's marker, changed where the list before would run into it. */
function markerOf(list: PMNode, before: { node: PMNode; marker: string } | undefined): string {
  const marker = String(
    list.type.name === 'bullet_list' ? list.attrs.marker : list.attrs.delimiter,
  );
  if (!before || before.node.type !== list.type || before.marker !== marker) return marker;
  if (list.type.name === 'ordered_list') return marker === '.' ? ')' : '.';
  return marker === '-' ? '*' : '-';
}

interface Setting {
  /** The block before is a list, which would take an indented block into itself. */
  readonly afterList: boolean;
  /** Nothing follows, so a fence may be left open. */
  readonly last: boolean;
  readonly marker?: string;
}

const ALONE: Setting = { afterList: false, last: true };

/**
 * A list's items with the empty lines its kind needs: a tight list has none between items or blocks, and a loose one at least one.
 * Where the source's own lines already say so, they are left as they are.
 */
function spaced(items: MdNode[], loose: boolean): MdNode[] {
  const gaps = (node: MdNode) => [node.sv?.gap, ...(node.children ?? []).map((c) => c.sv?.gap)];
  const parted = items.some((item) => gaps(item).some((gap) => typeof gap === 'number' && gap > 1));
  if (loose === parted) return items;
  const set = (node: MdNode, gap: number): MdNode => ({ ...node, sv: { ...node.sv, gap } });
  return items.map((item, index) => ({
    ...(index > 0 ? set(item, loose ? 2 : 1) : item),
    children: item.children?.map((block, at) => (at > 0 ? set(block, loose ? 2 : 1) : block)),
  }));
}

/** A container's blocks, without the empty paragraphs Markdown cannot say. */
function blocksOf(node: PMNode): MdNode[] {
  const full = saying(node);
  const shown = full.length > 0 ? full : children(node).slice(0, 1);
  let list: { node: PMNode; marker: string } | undefined;
  return shown.map((child, index) => {
    const marker = isList(child) ? markerOf(child, list) : undefined;
    list = marker ? { node: child, marker } : undefined;
    const previous = shown[index - 1];
    return convert(child, {
      afterList: !!previous && isList(previous),
      last: index === shown.length - 1,
      marker,
    });
  });
}

function convert(node: PMNode, setting: Setting): MdNode {
  const { attrs } = node;
  const place = { gap: attrs.gap, indent: attrs.indent };
  switch (node.type.name) {
    case 'paragraph':
      return { type: 'paragraph', sv: place, children: phrasing(content(node), [], false) };
    case 'heading': {
      const level = Number(attrs.level);
      const underline = String(attrs.underline ?? '').trim();
      const setext =
        level <= 2 && underline.startsWith(level === 1 ? '=' : '-') && node.content.size > 0;
      return {
        type: 'heading',
        depth: level,
        sv: { ...attrs, setext },
        // A heading with `#` is one line.
        children: phrasing(content(node), [], !setext),
      };
    }
    case 'horizontal_rule':
      return { type: 'thematicBreak', sv: attrs };
    case 'code_block':
      return { type: 'code', value: node.textContent, sv: { ...attrs, ...setting } };
    case 'blockquote':
      return { type: 'blockquote', sv: attrs, children: blocksOf(node) };
    case 'bullet_list':
    case 'ordered_list': {
      const ordered = node.type.name === 'ordered_list';
      const marker = setting.marker ?? markerOf(node, undefined);
      const loose = isLoose(node);
      const items = children(node).map((item, index): MdNode => {
        const number = attrs.numbering === 'one' ? 0 : index;
        const mark = ordered ? `${Number(attrs.start) + number}${marker}` : marker;
        const blocks = blocksOf(item);
        const first = blocks[0];
        // A rule of the item's own marker, on its line, would be one rule and no item.
        if (first?.type === 'thematicBreak') {
          const written = String(first.sv?.markup ?? '---').trim();
          if (written.startsWith(marker)) {
            blocks[0] = { ...first, sv: { ...first.sv, markup: marker === '*' ? '___' : '***' } };
          }
        }
        return {
          type: 'listItem',
          // A box to tick begins a paragraph that says something.
          checked:
            first?.type === 'paragraph' && first.children?.length
              ? (item.attrs.checked as boolean | null)
              : null,
          spread: loose,
          sv: { ...item.attrs, mark },
          children: blocks,
        };
      });
      return {
        type: 'list',
        ordered,
        start: ordered ? Number(attrs.start) : null,
        spread: loose,
        sv: attrs,
        children: spaced(items, loose),
      };
    }
    case 'table': {
      // Markdown's tables are rectangles: a row short of cells is given empty ones.
      const columns = Math.max(0, ...children(node).map((row) => row.childCount));
      return {
        type: 'table',
        align: Array.from(
          { length: columns },
          (_, i) => (node.firstChild?.maybeChild(i)?.attrs.align as string | null) ?? null,
        ),
        sv: attrs,
        children: children(node).map((row) => ({
          type: 'tableRow',
          sv: row.attrs,
          children: Array.from({ length: columns }, (_, i): MdNode => {
            const cell = row.maybeChild(i);
            return {
              type: 'tableCell',
              sv: cell?.attrs,
              children: cell ? phrasing(content(cell), [], true) : [],
            };
          }),
        })),
      };
    }
    default:
      return { type: 'svRawBlock', value: String(attrs.raw), sv: attrs };
  }
}

// ── The tree as text ──────────────────────────────────────────────────────────────────────────

/** The parts of the serialiser's state that these handlers use. */
interface State {
  stack: string[];
  enter(construct: string): () => void;
  containerPhrasing(node: MdNode, info: object): string;
  containerFlow(node: MdNode, info: object): string;
  createTracker(info: object): {
    move(value: string): string;
    shift(by: number): void;
    current(): object;
  };
  indentLines(value: string, map: (line: string, index: number, blank: boolean) => string): string;
  safe(value: string | null | undefined, info: object): string;
  handle(node: MdNode, parent: MdNode, state: State, info: object): string;
}

interface Info {
  before: string;
  after: string;
}

/** Whether emphasis is written with its source's marker and no other, which is tried first. */
let asWritten = true;

type Handle = ((node: MdNode, parent: MdNode, state: State, info: Info) => string) & {
  peek?: (node: MdNode) => string;
  attention?: (node: MdNode) => { construct: string; markers: string[]; sizes: number[] };
};

const handle = (run: Handle, extra: Pick<Handle, 'peek' | 'attention'> = {}): Handle =>
  Object.assign(run, extra);
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** What the package's own handler writes for a node. */
const usual = (type: string, node: MdNode, parent: MdNode, state: State, info: Info): string =>
  (defaultHandlers as unknown as Record<string, Handle>)[type]?.(node, parent, state, info) ?? '';

/** Sets a block in as far as it stood: its first line, or every line. */
function setIn(node: MdNode, value: string, whole: boolean): string {
  const indent = text(node.sv?.indent);
  if (!indent) return value;
  if (!whole) return kept(indent) + value;
  return value
    .split('\n')
    .map((line) => (line ? indent + line : line))
    .join('\n');
}

function attention(type: 'emphasis' | 'strong' | 'delete'): Handle {
  const marks = (node: MdNode) => {
    const marker = text(node.sv?.marker);
    if (type === 'delete') {
      return {
        construct: 'strikethrough',
        markers: ['~'],
        sizes: marker === '~' ? [1, 2] : [2, 1],
      };
    }
    const first = marker.startsWith('_') ? '_' : '*';
    const other = first === '*' ? '_' : '*';
    return {
      construct: type,
      // The serialiser changes marker where two meet; a source that wrote them so is followed while it reads the same.
      markers: asWritten && marker ? [first] : [first, other],
      sizes: [type === 'strong' ? 2 : 1],
    };
  };
  return handle((node, parent, state, info) => usual(type, node, parent, state, info), {
    attention: marks,
    peek: (node) => marks(node).markers[0] as string,
  });
}

/** A destination and title in parentheses, escaped as each part needs. */
function destination(
  state: State,
  before: string,
  url: string,
  title: string | null | undefined,
): string {
  let value = '](';
  // Spaces, control characters and a leading `<` need angle brackets round the address.
  const angled =
    !url || url.startsWith('<') || Array.from(url).some((c) => c <= ' ' || c === '\u007F');
  const exit = state.enter(angled ? 'destinationLiteral' : 'destinationRaw');
  if (angled && (url || title)) {
    value += `<${state.safe(url, { before: `${before}](<`, after: '>' })}>`;
  } else if (url) {
    value += state.safe(url, { before: `${before}](`, after: title ? ' ' : ')' });
  }
  exit();
  if (title) {
    const done = state.enter('titleQuote');
    value += ` "${state.safe(title, { before: `${value} "`, after: '"' })}"`;
    done();
  }
  return `${value})`;
}

/** Pipes in a table's cell are text only with a backslash before them. */
const inCell = (state: State, value: string) =>
  state.stack.includes('tableCell') ? value.replace(/(?<!\\)\|/g, '\\|') : value;

const handlers: Record<string, Handle> = {
  svRaw: handle((node) => kept(text(node.value)), {
    peek: (node) => text(node.value).slice(0, 1),
  }),
  // A line break and the space around it: the break itself stays in sight, so that what follows it is escaped as a line's start.
  svSoft: handle(
    (node) => {
      const raw = text(node.value);
      const at = raw.indexOf('\n');
      const before = raw.slice(0, at);
      return `${before ? kept(before) : ''}\n${raw.slice(at + 1)}`;
    },
    { peek: () => '\n' },
  ),
  svRawBlock: handle((node) => setIn(node, kept(text(node.value)), true)),

  emphasis: attention('emphasis'),
  strong: attention('strong'),
  delete: attention('delete'),

  inlineCode: handle(
    (node, parent, state, info) => {
      const value = node.value ?? '';
      const ticks = Number(node.sv?.ticks ?? 0);
      const run = '`'.repeat(ticks);
      const runs: string[] = value.match(/`+/g) ?? [];
      const fits =
        ticks > 0 &&
        !value.includes('\n') &&
        !runs.includes(run) &&
        (node.sv?.padded === true || !/^`|`$|^ .* $/.test(value));
      const written = fits
        ? node.sv?.padded
          ? `${run} ${value} ${run}`
          : run + value + run
        : usual('inlineCode', node, parent, state, info);
      return kept(inCell(state, written));
    },
    { peek: () => '`' },
  ),

  link: handle(
    (node, _parent, state) => {
      const sv = node.sv ?? {};
      const url = node.url ?? '';
      const only = node.children?.length === 1 ? node.children[0] : undefined;
      const label = only?.type === 'text' ? (only.value ?? '') : undefined;
      if (label !== undefined && !node.title && !/[\s<>]/.test(label) && standsFor(label, url)) {
        if (sv.form === 'literal') return kept(label);
        if (sv.form === 'autolink') return kept(`<${label}>`);
      }
      const exit = state.enter('link');
      const inside = state.enter('label');
      const written = state.containerPhrasing(node, { before: '[', after: '](' });
      inside();
      const same = url === sv.wasHref && (node.title ?? null) === sv.wasTitle;
      const tail =
        same && typeof sv.tail === 'string'
          ? kept(sv.tail)
          : destination(state, `[${written}`, url, node.title);
      exit();
      return `[${written}${tail}`;
    },
    { peek: () => '[' },
  ),

  image: handle(
    (node, _parent, state) => {
      const sv = node.sv ?? {};
      const url = node.url ?? '';
      const alt = node.alt ?? '';
      const exit = state.enter('image');
      const inside = state.enter('label');
      const label =
        alt === sv.wasAlt && typeof sv.label === 'string'
          ? kept(sv.label)
          : state.safe(alt, { before: '![', after: ']' });
      inside();
      const same = url === sv.wasSrc && (node.title ?? null) === sv.wasTitle;
      const tail =
        same && typeof sv.tail === 'string'
          ? kept(sv.tail)
          : destination(state, `![${label}`, url, node.title);
      exit();
      return `![${label}${tail}`;
    },
    { peek: () => '!' },
  ),

  break: handle(
    (node, _parent, state) => {
      // A cell and a heading of one line hold no break.
      if (state.stack.includes('tableCell') || state.stack.includes('headingAtx')) return ' ';
      return `${kept(text(node.sv?.markup) || '\\')}\n`;
    },
    { peek: () => '\\' },
  ),

  paragraph: handle((node, parent, state, info) =>
    setIn(node, usual('paragraph', node, parent, state, info), false),
  ),

  heading: handle((node, _parent, state) => {
    const sv = node.sv ?? {};
    const exit = state.enter(sv.setext ? 'headingSetext' : 'headingAtx');
    const inside = state.enter('phrasing');
    let value = state.containerPhrasing(node, {
      before: sv.setext ? '\n' : '# ',
      after: '\n',
    });
    inside();
    exit();
    if (sv.setext) return setIn(node, `${value}\n${kept(text(sv.underline))}`, false);
    const hashes = '#'.repeat(node.depth ?? 1);
    const closing = text(sv.closing);
    if (/^[ \t]/.test(value)) value = `&#x20;${value.slice(1)}`;
    const gap = text(sv.hashGap) || (value || closing ? ' ' : '');
    return setIn(
      node,
      `${hashes}${value || closing ? gap : ''}${value}${closing ? kept(closing) : ''}`,
      false,
    );
  }),

  thematicBreak: handle((node) => setIn(node, kept(text(node.sv?.markup) || '---'), false)),

  code: handle((node) => {
    const sv = node.sv ?? {};
    const value = node.value ?? '';
    if (sv.indented && !sv.afterList && value.trim() && !/^[ \t]*\n|\n[ \t]*$/.test(value)) {
      const lines = value.split('\n').map((line) => (line ? `    ${line}` : line));
      return setIn(node, kept(lines.join('\n')), true);
    }
    const fence = text(sv.fence) || '```';
    const info = text(sv.info);
    const char = fence.startsWith('`') && info.includes('`') ? '~' : (fence[0] as string);
    // Longer than any run of the fence's character that begins a line inside.
    const inside = value
      .split('\n')
      .map((line) => /^[ \t]*([`~]+)/.exec(line)?.[1] ?? '')
      .filter((run) => run.startsWith(char))
      .map((run) => run.length);
    const written = fence.startsWith(char) ? fence.length : 3;
    const run = char.repeat(Math.max(3, written, ...inside.map((length) => length + 1)));
    const open = sv.open === true && sv.last === true;
    const close = run === fence && typeof sv.close === 'string' ? sv.close : run;
    const body = value ? `${value}\n` : '';
    const whole = `${run}${info}\n${body}${open ? '' : close}`;
    return setIn(node, kept(open ? whole.replace(/\n$/, '') : whole), true);
  }),

  blockquote: handle((node, _parent, state, info) => {
    const exit = state.enter('blockquote');
    const tracker = state.createTracker(info);
    tracker.move('> ');
    tracker.shift(2);
    const sv = node.sv ?? {};
    const value = state.indentLines(
      state.containerFlow(node, tracker.current()),
      (line, _index, blank) => (blank ? text(sv.blank) || '>' : `${sv.bare ? '>' : '> '}${line}`),
    );
    exit();
    return setIn(node, value, true);
  }),

  list: handle((node, _parent, state, info) => {
    const exit = state.enter('list');
    let out = '';
    (node.children ?? []).forEach((item, index) => {
      if (index > 0) {
        const gap = item.sv?.gap;
        out += '\n'.repeat(typeof gap === 'number' ? Math.max(1, gap) : node.spread ? 2 : 1);
      }
      out += state.handle(item, node, state, info);
    });
    exit();
    return setIn(node, out, true);
  }),

  listItem: handle((node, _parent, state, info) => {
    const sv = node.sv ?? {};
    const mark = text(sv.mark) || '-';
    const spacing = text(sv.spacing);
    const exit = state.enter('listItem');
    const tracker = state.createTracker(info);
    tracker.shift(mark.length + 1);
    const content = state.containerFlow(node, tracker.current());
    exit();
    const box =
      typeof node.checked === 'boolean'
        ? `[${node.checked ? (sv.check === 'X' ? 'X' : 'x') : ' '}]${content ? text(sv.checkSpacing) || ' ' : ''}`
        : '';
    const body = box + content;
    if (!body) return mark + spacing;
    const width = spacing.length >= 1 && spacing.length <= 4 ? spacing.length : 1;
    const indent = ' '.repeat(mark.length + width);
    return state.indentLines(body, (line, index, blank) =>
      index === 0 ? mark + ' '.repeat(width) + line : blank ? '' : indent + line,
    );
  }),

  table: handle((node, _parent, state) => {
    const sv = node.sv ?? {};
    const done = state.enter('table');
    const rows = (node.children ?? []).map((row) =>
      (row.children ?? []).map((cell) => {
        const exit = state.enter('tableCell');
        const inside = state.enter('phrasing');
        const value = state.containerPhrasing(cell, { before: '|', after: '|' });
        inside();
        exit();
        const pad = cell.sv?.pad as [string, string] | null | undefined;
        // A cell that was empty had its space all on one side.
        const [left, right] = !pad || (value && !pad[1] && pad[0].length > 1) ? [' ', ' '] : pad;
        return { value, left, right, length: bare(value).length };
      }),
    );
    done();
    const align = node.align ?? [];
    const written = splitDelimiter(text(sv.delimiter));
    const fits =
      written.length === align.length &&
      written.every((cell, i) => alignmentOf(cell) === (align[i] ?? null));
    // Columns that were lined up stay lined up when a cell grows or shrinks.
    const widths = align.map((_, column) => {
      const sizes = rows.map((row) => {
        const cell = row[column];
        return cell ? cell.left.length + cell.length + cell.right.length : 0;
      });
      if (fits) sizes.push((written[column] as string).length);
      return { even: new Set(sizes).size === 1, needed: 0 };
    });
    // A row that begins or ends with an empty cell needs its pipe there, as does a table of one column.
    const leading =
      sv.leading !== false || align.length === 1 || rows.some((row) => !row[0]?.value);
    const trailing =
      sv.trailing !== false || align.length === 1 || rows.some((row) => !row.at(-1)?.value);
    // Only a table with its outer pipes is lined up again: without them, space at a row's ends is not the cell's.
    const realign =
      sv.aligned === true &&
      sv.leading !== false &&
      sv.trailing !== false &&
      (!fits || widths.some((width) => !width.even));
    if (realign) {
      widths.forEach((width, column) => {
        width.needed = Math.max(3, ...rows.map((row) => row[column]?.length ?? 0)) + 2;
      });
    }
    const edge = (line: string) => {
      const begun = leading ? `|${line}` : line.trimStart();
      return trailing ? `${begun}|` : begun.trimEnd();
    };
    const ends = (node.children ?? []).map((row, index) =>
      index === 0 || index < rows.length - 1 ? text(row.sv?.after) : '',
    );
    const lines = rows.map((row, index) =>
      edge(
        row
          .map((cell, column) => {
            const width = widths[column]?.needed;
            if (!realign || !width) return cell.left + cell.value + cell.right;
            const free = width - 2 - cell.length;
            const side = align[column];
            const before = side === 'right' ? free : side === 'center' ? Math.floor(free / 2) : 0;
            return ` ${' '.repeat(before)}${cell.value}${' '.repeat(free - before)} `;
          })
          .join('|'),
      ).concat(ends[index] ?? ''),
    );
    const delimiter =
      fits && !realign
        ? text(sv.delimiter)
        : edge(
            align
              .map((side, column) => {
                const width = (realign ? (widths[column]?.needed ?? 5) : 5) - 2;
                const start = side === 'left' || side === 'center' ? ':' : '';
                const end = side === 'right' || side === 'center' ? ':' : '';
                return ` ${start}${'-'.repeat(width - start.length - end.length)}${end} `;
              })
              .join('|'),
          );
    lines.splice(1, 0, delimiter);
    return setIn(node, lines.join('\n'), true);
  }),
};

/** The cells of a delimiter row, as written. */
function splitDelimiter(row: string): string[] {
  if (!row.trim()) return [];
  const parts = row.split('|');
  if (parts.length > 1 && parts[0]?.trim() === '') parts.shift();
  if (parts.length > 1 && parts[parts.length - 1]?.trim() === '') parts.pop();
  return parts;
}

function alignmentOf(cell: string): string | null {
  const value = cell.trim();
  const start = value.startsWith(':');
  const end = value.endsWith(':');
  return start && end ? 'center' : start ? 'left' : end ? 'right' : null;
}

const KINDS: Readonly<Record<string, BlockKind>> = {
  paragraph: 'paragraph',
  list: 'list',
  blockquote: 'quote',
  table: 'table',
  thematicBreak: 'rule',
  heading: 'heading',
  code: 'code',
};

const options = {
  extensions: [gfmToMarkdown()],
  handlers,
  join: [
    (left: MdNode, right: MdNode) => {
      const gap = right.sv?.gap;
      if (typeof gap === 'number' && gap > 1) return gap - 1;
      if (runTogether(KINDS[left.type] ?? 'other', KINDS[right.type] ?? 'other')) return 1;
      if (typeof gap === 'number') return 0;
      // A new list of another marker begins by itself; an empty line there can make a quoted list before it read as loose.
      const begins = !right.ordered || right.start === 1;
      return left.type === 'list' && right.type === 'list' && begins ? 0 : undefined;
    },
  ],
} as unknown as Parameters<typeof toMarkdown>[1];

/**
 * The library writes a character beside emphasis as a reference where the emphasis would not form otherwise, and takes the
 * marks round what is kept for characters of the text: here the reference is moved to the character it is meant for, inside
 * the marks. Punctuation never needs one, so it is left as it is.
 */
function marksKept(value: string): string {
  let out = '';
  let held = false;
  const referred = (char: string) =>
    /[!-/:-@[-`{-~]/.test(char)
      ? char
      : `&#x${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()};`;
  for (let i = 0; i < value.length; i++) {
    const char = value[i] as string;
    if (char === OPEN) held = true;
    else if (char === SHUT) held = false;
    else if (!held && refersTo(value, i, OPEN)) {
      // What was to be a reference is the mark that begins: the character after it is meant.
      const next = String.fromCodePoint(value.codePointAt(i + 5) ?? 0);
      out += OPEN + referred(next);
      held = true;
      i += 4 + next.length;
      continue;
    } else if (held && refersTo(value, i, SHUT) && !shutFollows(value, i + 5)) {
      // And here the mark that ends: the character before it is meant.
      const last = Array.from(out).pop() ?? '';
      out = out.slice(0, out.length - last.length) + referred(last) + SHUT;
      held = false;
      i += 4;
      continue;
    }
    out += char;
  }
  return out;
}

/**
 * Whether a reference to a mark stands at `at`, written by the serialiser. What a person typed that looks like one has its `&` escaped,
 * with an odd number of backslashes before it.
 */
function refersTo(value: string, at: number, mark: typeof OPEN | typeof SHUT): boolean {
  if (!value.startsWith(`&#x${mark.charCodeAt(0)};`, at)) return false;
  let backslashes = 0;
  while (value[at - 1 - backslashes] === '\\') backslashes++;
  return backslashes % 2 === 0;
}

/** Whether the kept stretch that `from` is in ends further on, so that what stands before `from` is its own text. */
function shutFollows(value: string, from: number): boolean {
  for (let i = from; i < value.length; i++) {
    if (value[i] === SHUT) return true;
    if (value[i] === OPEN || refersTo(value, i, OPEN)) return false;
  }
  return false;
}

const run = (tree: MdNode) =>
  marksKept(
    toMarkdown(
      { type: 'root', children: [tree] } as unknown as Parameters<typeof toMarkdown>[0],
      options,
    ).replace(/\n$/, ''),
  );

/** The tree without anything of how it was written. */
function plain(tree: MdNode): MdNode {
  const keep = tree.type === 'listItem' ? { mark: tree.sv?.mark, spacing: ' ' } : undefined;
  const { sv: _sv, ...rest } = tree;
  const raw = tree.type === 'svRawBlock';
  return {
    ...rest,
    ...(raw || tree.type === 'code' || tree.type === 'heading' ? { sv: unstyled(tree) } : {}),
    ...(keep ? { sv: keep } : {}),
    ...(tree.type === 'svSoft' ? { type: 'text', value: '\n' } : {}),
    ...(tree.children ? { children: tree.children.map(plain) } : {}),
  };
}

/** What of a node's source the plain form still needs. */
function unstyled({ type, sv = {} }: MdNode): Attributes {
  return type === 'code' ? { info: sv.info, last: sv.last, afterList: sv.afterList } : {};
}

const has = (node: PMNode, type: string): boolean => {
  if (node.type.name === type) return true;
  return children(node).some((child) => has(child, type));
};

/** Takes away the escapes that change nothing: `snake_case` is written so, and not `snake\_case`. */
function fewestEscapes(written: string, holds: (value: string) => boolean): string {
  const escapes: number[] = [];
  let held = false;
  for (let i = 0; i < written.length; i++) {
    const char = written[i];
    if (char === OPEN) held = true;
    else if (char === SHUT) held = false;
    else if (!held && char === '\\' && /[!-/:-@[-`{-~]/.test(written[i + 1] ?? '')) {
      escapes.push(i);
      i++;
    }
  }
  const without = (value: string, at: readonly number[]) =>
    at.reduceRight((rest, i) => rest.slice(0, i) + rest.slice(i + 1), value);
  if (escapes.length === 0) return bare(written);
  const none = bare(without(written, escapes));
  if (holds(none)) return none;
  let value = written;
  // From the end, so that the places of those before stay.
  for (let i = escapes.length - 1; i >= 0; i--) {
    const candidate = without(value, [escapes[i] as number]);
    if (holds(bare(candidate))) value = candidate;
  }
  return bare(value);
}

/**
 * A block's Markdown, as it would be written again from what is read of it, so that what a person made opens again as it is.
 */
function write(node: PMNode, setting: Setting): string {
  const first = writeOnce(node, setting);
  // A block as it was read is written as it was; only what a person changed is tried again.
  if (asRead.has(node)) return first.value;
  const read = parseMarkdown(first.value).doc;
  if (!first.styled || read.childCount !== 1) return first.value;
  const again = writeOnce(read.firstChild as PMNode, setting);
  return again.styled && first.holds(again.value) ? again.value : first.value;
}

/** One writing of a block: its Markdown, and whether it reads back as the block. */
function writeOnce(
  node: PMNode,
  setting: Setting,
): { value: string; styled: boolean; holds: (value: string) => boolean } {
  const tree = convert(node, setting);
  const attempt = (form: MdNode, strict: boolean) => {
    asWritten = strict;
    const value = run(form);
    asWritten = true;
    return value;
  };
  const styled = attempt(tree, true);
  const target = meaning(node);
  // With what ends a block in a file: its line break, and for one a person made that is not the last, a block that must stay
  // its own, since a fence left open inside a list would take it in.
  const followed = !setting.last && !asRead.has(node);
  const holds = (value: string) => {
    // A quote: of what may follow, it is what a list's open fence takes the empty line before.
    const read = parseMarkdown(`${value}\n${followed ? '\n> x\n' : ''}`).doc;
    return (
      read.childCount === (followed ? 2 : 1) &&
      sameMeaning(meaning(read.firstChild as PMNode), target)
    );
  };
  const done = (value: string, as = true) => ({ value, styled: as, holds });
  // What only a reading of the whole text can understand is written as it is.
  if (has(node, 'raw_block') || has(node, 'raw_inline')) return done(bare(styled), false);
  // As its source wrote it; with other markers; and last as the serialiser writes anything.
  if (holds(bare(styled))) return done(fewestEscapes(styled, holds));
  const other = attempt(tree, false);
  if (holds(bare(other))) return done(fewestEscapes(other, holds));
  const simple = attempt(plain(tree), false);
  return done(holds(bare(simple)) ? fewestEscapes(simple, holds) : bare(simple));
}

const written = new WeakMap<PMNode, Map<string, string>>();

/** A block's Markdown, remembered: a block that has not changed is not written again. */
function blockText(node: PMNode, setting: Setting): string {
  const key = `${setting.afterList ? 1 : 0}${setting.last ? 1 : 0}${setting.marker ?? ''}`;
  let forms = written.get(node);
  if (!forms) written.set(node, (forms = new Map()));
  let value = forms.get(key);
  if (value === undefined) forms.set(key, (value = write(node, setting)));
  return value;
}

/** Whether two blocks with this between them are still read as the two they are. */
function apart(first: [PMNode, string], gap: string, second: [PMNode, string]): boolean {
  const read = parseMarkdown(first[1] + gap + second[1]).doc;
  return (
    read.childCount === 2 &&
    sameMeaning(meaning(read.child(0)), meaning(first[0])) &&
    sameMeaning(meaning(read.child(1)), meaning(second[0]))
  );
}

const BLANK_LINE = /\n[ \t]*\n/;
const joined = new WeakMap<PMNode, WeakMap<PMNode, boolean>>();

/** The text of a document, with `\n` line breaks. */
export function serializeMarkdown(doc: PMNode): string {
  const blocks = children(doc).filter((node) => !isEmpty(node));
  let out = '';
  let before: { node: PMNode; text: string } | undefined;
  let list: { node: PMNode; marker: string } | undefined;
  blocks.forEach((node, index) => {
    const marker = isList(node) ? markerOf(node, list) : undefined;
    const value = blockText(node, {
      afterList: !!before && isList(before.node),
      last: index === blocks.length - 1,
      marker,
    });
    if (before) {
      let gap = typeof node.attrs.gap === 'string' ? node.attrs.gap : '\n\n';
      if (!gap.includes('\n')) gap = '\n\n';
      if (!BLANK_LINE.test(gap)) {
        let known = joined.get(before.node);
        if (!known) joined.set(before.node, (known = new WeakMap()));
        let holds = known.get(node);
        if (holds === undefined) {
          holds = apart([before.node, before.text], gap, [node, value]);
          known.set(node, holds);
        }
        if (!holds) gap = '\n\n';
      }
      out += gap;
    }
    out += value;
    before = { node, text: value };
    list = marker ? { node, marker } : undefined;
  });
  // With nothing said there is nothing to end: only what lay before it is left.
  return blocks.length === 0
    ? String(doc.attrs.lead)
    : `${String(doc.attrs.lead)}${out}${String(doc.attrs.tail)}`;
}

/** One block on its own, as the serialiser would write it: for saying where a text differs. */
export function serializeBlock(node: PMNode): string {
  return blockText(node, ALONE);
}
