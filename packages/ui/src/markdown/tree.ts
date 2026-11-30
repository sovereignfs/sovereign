/**
 * The Markdown tree (mdast) as this editor uses it: `micromark` reads a text into it, with GitHub's extensions, as a site built by
 * Astro reads one. Typed here by the fields used, so that the published types name no package an app might not have.
 */
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';

export interface MdPoint {
  readonly line: number;
  readonly column: number;
  readonly offset?: number;
}

export interface MdNode {
  type: string;
  children?: MdNode[];
  value?: string;
  position?: { start: MdPoint; end: MdPoint };
  depth?: number;
  lang?: string | null;
  meta?: string | null;
  url?: string;
  title?: string | null;
  alt?: string | null;
  ordered?: boolean | null;
  start?: number | null;
  spread?: boolean | null;
  checked?: boolean | null;
  align?: (string | null)[] | null;
  /** How the source said it, for the serialiser. */
  sv?: Readonly<Record<string, unknown>>;
}

/** The tree of a text whose line breaks are `\n`. */
export function readTree(source: string): MdNode {
  return fromMarkdown(source, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }) as unknown as MdNode;
}
