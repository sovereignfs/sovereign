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

/**
 * Ship the externalised CSS into `dist/` so a published package resolves its
 * `.css` imports without `src/` (Task 0.5.07; deferred from 0.3.07).
 *
 * Two rules, matching how each kind of CSS is consumed:
 *   - CSS Modules are imported from the bundled `dist/index.js` as flat
 *     specifiers (esbuild keeps `./Button.module.css` verbatim from source), so
 *     they must land at `dist/<basename>`. The per-component
 *     `<Component>.module.css` convention keeps basenames unique; we assert that
 *     so a future collision fails the build instead of silently overwriting.
 *   - Token CSS is consumed via the package `exports` map and `@import`s its
 *     siblings (`tokens.css` → `./tokens/primitives.css`), so it must keep its
 *     relative structure under `dist/`.
 */
function copyCssToDist(): void {
  const cssFiles = walk(SRC).filter((f) => extname(f) === '.css');
  const seen = new Map<string, string>();

  for (const src of cssFiles) {
    const rel = relative(SRC, src);
    const isModule = src.endsWith('.module.css');
    const dest = isModule ? join(DIST, basename(src)) : join(DIST, rel);

    if (isModule) {
      const prior = seen.get(dest);
      if (prior) {
        throw new Error(
          `[ui build] CSS Module basename collision: "${prior}" and "${rel}" ` +
            `both map to ${dest}. Rename one — bundled imports are flat by basename.`,
        );
      }
      seen.set(dest, rel);
    }

    if (!existsSync(dirname(dest))) mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
  }
}

/**
 * Ship the typeface beside the CSS that names it: `dist/tokens/fonts.css` reaches its files as `../fonts/…`, the
 * same place they have under `src/`.
 */
function copyFontsToDist(): void {
  cpSync(join(SRC, 'fonts'), join(DIST, 'fonts'), { recursive: true });
}

/**
 * A CSS Module is shipped flat in `dist/`, so every import of one is rewritten to `./<basename>`, wherever in `src/` it is imported from.
 * `ButtonLink` shares `Button`'s styles with `../Button/Button.module.css`, which is a place that exists only in `src/`: left as it was,
 * the published bundle could not be built by an app.
 */
const flatCssModules: Plugin = {
  name: 'flat-css-modules',
  setup(build) {
    build.onResolve({ filter: /\.css$/ }, (args) => ({
      path: args.path.endsWith('.module.css') ? `./${basename(args.path)}` : args.path,
      external: true,
    }));
  },
};

/** Every CSS file the bundle imports must be in `dist/`: a published package whose import does not resolve breaks the app that installs it. */
function checkBundleImports(): void {
  for (const file of ['index.js', 'map.js']) {
    const bundle = readFileSync(join(DIST, file), 'utf8');
    // `import "./x.css"` as well as `from "./x.css"`: the map's stylesheets are side-effect imports.
    const missing = [...bundle.matchAll(/(?:from|import) "(\.[^"]+\.css)"/g)]
      .map((match) => match[1] as string)
      .filter((specifier) => !existsSync(join(DIST, specifier)));
    if (missing.length > 0) {
      throw new Error(
        `[ui build] dist/${file} imports CSS that is not in dist/: ${missing.join(', ')}`,
      );
    }
  }
}

/**
 * The bundle is one module, so the `'use client'` each component's file says is lost in it, and `createContext` runs when it is
 * imported: a Server Component that imported the package directly failed to build ("createContext is not a function"), and every app
 * outside this repository wrapped it in a `'use client'` re-export of its own. The whole bundle now says it, which is what those
 * wrappers did: each component is a client reference that still renders on the server, and a Server Component passes it data and
 * children, not functions. Core is not affected: it builds the package from `src/`, where each file says it for itself.
 */
const CLIENT_DIRECTIVE = "'use client';";

/** The directive must be the bundle's first statement, or React ignores it. */
function checkClientDirective(): void {
  for (const file of ['index.js', 'map.js']) {
    const first = readFileSync(join(DIST, file), 'utf8').split('\n', 1)[0];
    if (first?.trim() !== CLIENT_DIRECTIVE) {
      throw new Error(
        `[ui build] dist/${file} must begin with ${CLIENT_DIRECTIVE}, and begins with: ${first}`,
      );
    }
  }
}

/**
 * An entry a server calls says nothing of `'use client'`, since a function behind that directive cannot be called there, and
 * brings in no React.
 */
function checkServerEntries(): void {
  for (const file of SERVER_ENTRIES.map((entry) => `${basename(entry, '.ts')}.js`)) {
    const bundle = readFileSync(join(DIST, file), 'utf8');
    if (bundle.includes(CLIENT_DIRECTIVE) || /from "react(-dom)?(\/[^"]*)?"/.test(bundle)) {
      throw new Error(
        `[ui build] dist/${file} must run on a server: no client directive, no React`,
      );
    }
    if (/(?:from|import) "\./.test(bundle)) {
      throw new Error(`[ui build] dist/${file} must be whole: it imports another file of dist/`);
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
  // Nothing shared with the bundle that says `'use client'`.
  splitting: false,
  onSuccess: async () => {
    checkServerEntries();
  },
};

const page: Options = {
  // The map is an entry of its own, so that an app with no map carries no MapLibre (it is an optional peer).
  entry: ['src/index.ts', 'src/map.ts'],
  format: ['esm'],
  dts: true,
  clean: false,
  // CSS Modules and token CSS are left external (by the plugin above) — tsup/esbuild can't scope-hash
  // CSS Modules. The consuming app (via transpilePackages in v1, its own bundler
  // when installed from npm) processes the CSS. `onSuccess` copies the .css into
  // dist/ so the published package's imports resolve; `publishConfig` (in
  // package.json) repoints exports at dist/ on publish.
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
  banner: { js: CLIENT_DIRECTIVE },
  esbuildPlugins: [flatCssModules],
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
  onSuccess: async () => {
    copyCssToDist();
    copyFontsToDist();
    checkBundleImports();
    checkClientDirective();
  },
};

export default defineConfig([page, server]);
