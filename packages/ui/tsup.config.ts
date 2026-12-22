import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { defineConfig, type Options } from 'tsup';

type Plugin = NonNullable<Options['esbuildPlugins']>[number];

const SRC = 'src';
const DIST = 'dist';

/** Recursively collect every file under `dir`. */
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/** Ship the stylesheets where the files that import them look for them: at the same place in `dist/` as in `src/`. */
function copyCssToDist(): void {
  for (const file of walk(SRC).filter((f) => extname(f) === '.css')) {
    const dest = join(DIST, relative(SRC, file));
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(file, dest);
  }
}

/**
 * Ship the typeface beside the CSS that names it: `dist/tokens/fonts.css` reaches its files as `../fonts/…`, the
 * same place they have under `src/`.
 */
function copyFontsToDist(): void {
  cpSync(join(SRC, 'fonts'), join(DIST, 'fonts'), { recursive: true });
}

/** What a relative import in `src/` names: a file with its extension, `null` for a stylesheet. */
function sourceOf(importer: string, specifier: string): string | null {
  if (specifier.endsWith('.css')) return null;
  const target = join(dirname(importer), specifier);
  const found = [`${target}.ts`, `${target}.tsx`, join(target, 'index.ts')].find((f) =>
    existsSync(f),
  );
  if (!found) throw new Error(`[ui build] ${importer} imports ${specifier}, which is no file`);
  return found;
}

/** The relative imports of a file, types included: a file too many in `dist/` costs nothing, and one too few breaks an app. */
const relativeImports = (file: string): string[] =>
  // Not the ones a comment shows, such as the head of the generated `cn-tables.ts`.
  [
    ...readFileSync(file, 'utf8')
      .replace(/^\s*(?:\/\/|\/?\*).*$/gm, '')
      .matchAll(/(?:from|import\(?)\s*['"](\.[^'"]+)['"]/g),
  ].map(([, specifier = '']) => specifier);

/** Every source file the entries bring in, each to be written as a file of its own. */
function reachedFrom(entries: readonly string[]): string[] {
  const reached = new Set(entries.map((entry) => join(entry)));
  // A set's iteration takes in what is added during it.
  for (const file of reached) {
    for (const specifier of relativeImports(file)) {
      const source = sourceOf(file, specifier);
      if (source) reached.add(source);
    }
  }
  return [...reached];
}

/**
 * The package is written file by file, and not as one bundle: `'use client'` stays with the files that say it, so a component that
 * needs no browser stays on the server, and a page loads the components it uses and no others (RFC 0013: a page with one button
 * loaded 29 KB of the rest). Each relative import is left as an import, with the extension a browser's module or a bundler wants.
 */
const fileByFile: Plugin = {
  name: 'file-by-file',
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      if (args.kind === 'entry-point') return undefined;
      const source = sourceOf(args.importer, args.path);
      if (source === null) return { path: args.path, external: true };
      const to = relative(dirname(args.importer), source).replace(/\.tsx?$/, '.js');
      return { path: to.startsWith('.') ? to : `./${to}`, external: true };
    });
  },
};

const distJs = (): string[] => walk(DIST).filter((file) => extname(file) === '.js');
const serverFiles = () => SERVER_ENTRIES.map((entry) => join(DIST, `${basename(entry, '.ts')}.js`));

/** Every file `dist/` imports must be in it: a published package whose import does not resolve breaks the app that installs it. */
function checkImports(): void {
  for (const file of distJs()) {
    const missing = relativeImports(file).filter(
      (specifier) => !existsSync(join(dirname(file), specifier)),
    );
    if (missing.length > 0) {
      throw new Error(`[ui build] ${file} imports what is not in dist/: ${missing.join(', ')}`);
    }
  }
}

const CLIENT_DIRECTIVE = /^['"]use client['"];/;

/** A file from its first statement on. A scan, since one expression for any number of comments can take exponential time. */
function afterComments(source: string): string {
  let rest = source.trimStart();
  for (;;) {
    const close = rest.startsWith('/*') ? '*/' : rest.startsWith('//') ? '\n' : null;
    if (close === null) return rest;
    const end = rest.indexOf(close, 2);
    if (end === -1) return '';
    rest = rest.slice(end + close.length).trimStart();
  }
}

/** A file says `'use client'` in `dist/` exactly when it does in `src/`, as its first statement, or React ignores it. */
function checkClientDirectives(): void {
  const server = new Set(serverFiles());
  for (const file of distJs().filter((each) => !server.has(each))) {
    const stem = join(SRC, relative(DIST, file)).replace(/\.js$/, '');
    const source = [`${stem}.ts`, `${stem}.tsx`].find((each) => existsSync(each));
    if (!source) throw new Error(`[ui build] ${file} comes from no source file`);
    const says = CLIENT_DIRECTIVE.test(afterComments(readFileSync(source, 'utf8')));
    if (CLIENT_DIRECTIVE.test(readFileSync(file, 'utf8')) !== says) {
      throw new Error(`[ui build] ${file} ${says ? 'lost' : 'gained'} 'use client'`);
    }
  }
}

/** What an app need not install, and which entry alone may ask for it. */
const OPTIONAL_PEERS: Readonly<Record<string, RegExp>> = {
  'map.js': /^maplibre-gl/,
  'markdown-editor.js': /^(prosemirror-|mdast-util-|micromark)/,
};

/**
 * An app that uses no map and no editor must build without their packages: nothing an entry loads, itself or through another file,
 * may import another entry's optional peers.
 */
function checkOptionalPeers(): void {
  for (const entry of ['index.js', ...Object.keys(OPTIONAL_PEERS)]) {
    const reached = new Set([join(DIST, entry)]);
    // A set's iteration takes in what is added during it.
    for (const file of reached) {
      const code = readFileSync(file, 'utf8');
      for (const [, specifier = ''] of code.matchAll(/(?:from|import\(?)\s*"([^"]+)"/g)) {
        if (specifier.startsWith('.')) {
          if (specifier.endsWith('.js')) reached.add(join(dirname(file), specifier));
          continue;
        }
        for (const [owner, peers] of Object.entries(OPTIONAL_PEERS)) {
          if (owner !== entry && peers.test(specifier)) {
            throw new Error(
              `[ui build] dist/${entry} reaches ${specifier} through ${file}: only dist/${owner} may`,
            );
          }
        }
      }
    }
  }
}

/**
 * An entry a server calls says nothing of `'use client'`, since a function behind that directive cannot be called there, and
 * brings in no React.
 */
function checkServerEntries(): void {
  for (const file of serverFiles()) {
    const bundle = readFileSync(file, 'utf8');
    if (CLIENT_DIRECTIVE.test(bundle) || /from "react(-dom)?(\/[^"]*)?"/.test(bundle)) {
      throw new Error(`[ui build] ${file} must run on a server: no client directive, no React`);
    }
    if (/(?:from|import) "\./.test(bundle)) {
      throw new Error(`[ui build] ${file} must be whole: it imports another file of dist/`);
    }
  }
}

const SERVER_ENTRIES = ['src/text.ts', 'src/markdown.ts'];

// Both builds write into one `dist/`, so it is emptied once, before either starts.
rmSync(DIST, { recursive: true, force: true });

const server: Options = {
  entry: SERVER_ENTRIES,
  format: ['esm'],
  dts: true,
  clean: false,
  // Each whole, in one file: nothing it needs says `'use client'`.
  splitting: false,
  onSuccess: async () => {
    checkServerEntries();
  },
};

// The map and the Markdown editor are entries of their own, so that an app with neither carries none of MapLibre or ProseMirror
// (they are optional peers).
const PAGE_ENTRIES = ['src/index.ts', 'src/map.ts', 'src/markdown-editor.ts'];
const named = (files: readonly string[]) =>
  Object.fromEntries(files.map((file) => [relative(SRC, file).replace(/\.tsx?$/, ''), file]));

const page: Options = {
  entry: named(reachedFrom(PAGE_ENTRIES)),
  format: ['esm'],
  // The types are still one file for each entry.
  dts: { entry: named(PAGE_ENTRIES) },
  clean: false,
  splitting: false,
  // Stylesheets are left as imports: the app's own bundler scopes a CSS Module's names. `onSuccess` copies them into `dist/`;
  // `publishConfig` (in package.json) points the exports there on publish.
  external: [
    'react',
    'react-dom',
    'react/jsx-runtime',
    /^@dnd-kit\//,
    /^maplibre-gl/,
    // The editor's.
    /^prosemirror-/,
    /^mdast-util-/,
    /^micromark-extension-/,
  ],
  esbuildPlugins: [fileByFile],
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
  onSuccess: async () => {
    copyCssToDist();
    copyFontsToDist();
    checkImports();
    checkClientDirectives();
    checkOptionalPeers();
  },
};

export default defineConfig([page, server]);
