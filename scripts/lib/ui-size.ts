/**
 * What a page downloads from `@sovereignfs/ui`, held to the limits of RFC 0013: the script of the built package for a page that uses
 * the components named, gzipped, without React. Raising a limit is the goal owner's decision.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { type Plugin, rolldown } from 'rolldown';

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

/** The two files stand in no folder: what a page of an app's would hold, and every stylesheet as an empty one. */
const page = (components: readonly string[]): Plugin => ({
  name: 'page',
  resolveId: (id) => (id === 'page' ? id : id.endsWith('.css') ? '\0empty' : null),
  load: (id) => {
    if (id === '\0empty') return 'export default {}';
    if (id !== 'page') return null;
    const names = components.join(', ');
    return `import { ${names} } from ${JSON.stringify(path.join(dist, 'index.js'))};\nglobalThis.used = [${names}];`;
  },
});

/**
 * Bundled by Rolldown, which leaves out the unused parts of a namespace such as Base UI's `Menu.Root`, as Next.js does. esbuild keeps
 * them, and counted 15 KB of a menu that no page loads.
 */
export async function pageSizeKb(components: readonly string[]): Promise<number> {
  const bundle = await rolldown({
    input: 'page',
    plugins: [page(components)],
    external: [/^react(-dom)?(\/|$)/, /^@dnd-kit\//],
    platform: 'browser',
    transform: { define: { 'process.env.NODE_ENV': '"production"' } },
    logLevel: 'silent',
  });
  const { output } = await bundle.generate({ format: 'esm', minify: true, codeSplitting: false });
  await bundle.close();
  return gzipSync(output[0].code, { level: 9 }).length / 1024;
}
