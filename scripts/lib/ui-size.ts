/**
 * What a page downloads from `@sovereignfs/ui`, held to the limits of RFC 0013: the script of the built package for a page that uses
 * the components named, gzipped, without React. Raising a limit is the goal owner's decision.
 */
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = fileURLToPath(new URL('../../packages/ui/dist', import.meta.url));

const form = ['Button', 'FormField', 'Input', 'Label', 'Textarea'];
const overlays = ['Menu', 'Dialog', 'ConfirmDialog', 'FormDialog'];

export const PAGES: readonly { name: string; components: readonly string[]; limitKb: number }[] = [
  { name: 'One button', components: ['Button'], limitKb: 10 },
  { name: 'A form', components: form, limitKb: 15 },
  { name: 'A form, a menu and dialogs', components: [...form, ...overlays], limitKb: 80 },
  {
    name: 'Nearly every control',
    components: [
      ...[...form, ...overlays, 'ContextMenu', 'Drawer', 'Sheet', 'Popover', 'Tooltip', 'Tabs'],
      ...['Checkbox', 'Toggle', 'SegmentedControl', 'Select', 'Combobox', 'Avatar', 'Spinner'],
      'Badge',
    ],
    limitKb: 120,
  },
];

export async function pageSizeKb(components: readonly string[]): Promise<number> {
  const result = await build({
    stdin: {
      contents: `import { ${components.join(', ')} } from './index.js';\nglobalThis.used = [${components.join(', ')}];`,
      resolveDir: dist,
    },
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    nodePaths: [path.join(dist, '../node_modules')],
    external: ['react', 'react-dom', 'react/jsx-runtime', '@dnd-kit/*'],
    loader: { '.css': 'empty', '.module.css': 'empty' },
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'error',
  });
  return gzipSync(result.outputFiles[0]?.contents ?? '', { level: 9 }).length / 1024;
}
