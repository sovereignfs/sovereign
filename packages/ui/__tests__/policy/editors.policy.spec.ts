import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';

// The bundler the package itself is built with (`tsup`) brings esbuild, which reads a CSS Module as an app's bundler does.
const esbuild = createRequire(createRequire(import.meta.url).resolve('tsup'))('esbuild') as {
  build: (options: Record<string, unknown>) => Promise<unknown>;
};

/**
 * The editing components under a production content security policy (design system, RFC 0010 §5), in a real browser: a simulated
 * page enforces none. Scripts run by nonce only, with no `eval`; style elements only from the app itself or with the nonce;
 * nothing from another site.
 */
const policy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`,
    `style-src 'self' 'nonce-${nonce}'`,
    `style-src-elem 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};

let server: Server;
let address: string;
let out: string;

test.beforeAll(async () => {
  out = mkdtempSync(path.join(tmpdir(), 'sv-policy-'));
  await esbuild.build({
    entryPoints: { harness: fileURLToPath(new URL('./harness.tsx', import.meta.url)) },
    outdir: out,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff2': 'file' },
  });
  server = createServer((request, response) => {
    const name = path.basename((request.url ?? '/').split('?')[0] ?? '');
    const nonce = randomBytes(16).toString('base64');
    response.setHeader('Content-Security-Policy', policy(nonce));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (name === 'favicon.ico') {
      response.statusCode = 204;
      response.end();
      return;
    }
    if (!name) {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
          `<title>Editors</title><link rel="stylesheet" href="/harness.css"></head><body><div id="root"></div>` +
          `<script type="module" nonce="${nonce}" src="/harness.js"></script></body></html>`,
      );
      return;
    }
    try {
      const body = readFileSync(path.join(out, name));
      response.setHeader('Content-Type', TYPES[path.extname(name)] ?? 'application/octet-stream');
      response.end(body);
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

test.afterAll(() => {
  server?.close();
  rmSync(out, { recursive: true, force: true });
});

/** Opens the page and keeps every refusal and error it meets. */
async function open(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { refused: seen });
    document.addEventListener('securitypolicyviolation', (event) =>
      seen.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await page.goto(address);
  await page.getByRole('textbox', { name: 'Body' }).waitFor();
  const refused = () => page.evaluate(() => (window as unknown as { refused: string[] }).refused);
  return { problems, refused };
}

const colour = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).color);

test('the policy is in force: a style element of anyone’s is refused', async ({ page }) => {
  const { refused } = await open(page);
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = 'body { color: red }';
    document.head.append(style);
  });
  await expect.poll(refused).toEqual([expect.stringContaining('style-src-elem')]);
});

test('SourceEditor is styled, types, indents and undoes, and nothing is refused', async ({
  page,
}) => {
  const { problems, refused } = await open(page);
  const field = page.getByRole('textbox', { name: 'Body' });
  const given = page.getByRole('status', { name: 'What the app is given' });

  // Its stylesheet applied: the field's own letters are clear, and the copy's headings coloured.
  expect(await field.evaluate((element) => getComputedStyle(element).color)).toBe(
    'rgba(0, 0, 0, 0)',
  );
  expect(await colour(page, '[data-language="markdown"] [class*="heading"]')).not.toBe(
    await colour(page, '[data-language="markdown"] [class*="line"]'),
  );
  expect(await field.evaluate((element) => getComputedStyle(element).fontFamily)).toContain(
    'monospace',
  );

  // The list goes on, typed by the browser, with the caret where the next words go.
  await field.focus();
  await field.evaluate((element: HTMLTextAreaElement) =>
    element.setSelectionRange(element.value.length, element.value.length),
  );
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await expect(field).toHaveValue(/- one\n- two$/);
  await expect(given).toContainText('- one\\n- two"');

  await page.keyboard.press('ControlOrMeta+]');
  await expect(field).toHaveValue(/- one\n {2}- two$/);

  // The browser's own undo covers what the keys did.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue(/- one\n- two$/);

  // Typing in the middle leaves the caret there.
  await field.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(2, 2));
  await page.keyboard.type('My ');
  await expect(field).toHaveValue(/^# My Title\n/);

  await page.keyboard.press('Tab');
  await expect(field).not.toBeFocused();

  expect(await page.locator('style').count()).toBe(0);
  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});

test('CompareView and MergeView are styled and work by keyboard, and nothing is refused', async ({
  page,
}) => {
  const { problems, refused } = await open(page);

  // The two texts are columns of one row, and the removed line is set apart by its colour.
  const removed = page.locator('[data-change="removed"]');
  const added = page.locator('[data-change="added"]');
  const [left, right] = await Promise.all([removed.boundingBox(), added.boundingBox()]);
  expect(right?.x).toBeGreaterThan((left?.x ?? 0) + (left?.width ?? 0) - 1);
  expect(right?.y).toBe(left?.y);
  expect(await removed.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(
    await added.evaluate((e) => getComputedStyle(e).backgroundColor),
  );

  // Folded lines open from the keyboard.
  await page.getByRole('button', { name: 'Show 9 unchanged lines' }).press('Enter');
  await expect(page.getByRole('button', { name: /unchanged lines/ })).toHaveCount(0);

  // A conflict is settled with the arrows, and a text written.
  const merged = page.getByRole('status', { name: 'Merged' });
  await expect(merged).toHaveText('null');
  await page.getByRole('radio', { name: 'Keep yours' }).focus();
  await page.keyboard.press('Space');
  await expect(merged).toHaveText('"hours: eight"');
  await page.keyboard.press('ArrowDown');
  await expect(merged).toHaveText('"hours: ten"');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.getByRole('textbox', { name: 'Text for conflict 1' }).fill('hours: noon');
  await expect(merged).toHaveText('"hours: noon"');

  // On a phone the two texts are one under the other.
  await page.setViewportSize({ width: 390, height: 800 });
  const [above, below] = await Promise.all([removed.boundingBox(), added.boundingBox()]);
  expect(below?.y).toBeGreaterThan(above?.y ?? 0);
  expect(below?.x).toBe(above?.x);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});

/** Where the caret of the tall text is: its line, and whether that line can be seen. */
const caretOf = (page: Page) =>
  page.getByRole('textbox', { name: 'Tall text' }).evaluate((field: HTMLTextAreaElement) => {
    const at = field.selectionDirection === 'backward' ? field.selectionStart : field.selectionEnd;
    const line = field.value.slice(0, at).split('\n').length;
    const row = field.previousElementSibling?.children[line - 1]?.getBoundingClientRect();
    const box = field.parentElement?.parentElement?.getBoundingClientRect();
    const seen =
      !!row && !!box && row.bottom > box.top && row.top < box.bottom && row.top < innerHeight;
    return { line, seen, start: field.selectionStart, end: field.selectionEnd };
  });

for (const [platform, move] of [
  // Where the page keys move the caret by themselves, and where the Mac asks for Option.
  ['Win32', 'PageDown'],
  ['MacIntel', 'Alt+PageDown'],
] as const) {
  test(`SourceEditor pages through a tall text by keyboard, as on ${platform}`, async ({
    page,
  }) => {
    await page.addInitScript((name) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => name });
    }, platform);
    await open(page);
    const field = page.getByRole('textbox', { name: 'Tall text' });
    await field.focus();
    await field.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(2, 2));
    const up = move.replace('Down', 'Up');

    await page.keyboard.press(move);
    const one = await caretOf(page);
    // About a boxful further, not at the end, and in view.
    expect(one.line).toBeGreaterThan(5);
    expect(one.line).toBeLessThan(60);
    expect(one.seen).toBe(true);
    await page.keyboard.press(move);
    const two = await caretOf(page);
    expect(two.line).toBeGreaterThan(one.line + 5);
    expect(two.line).toBeLessThan(one.line + 60);
    expect(two.seen).toBe(true);
    await page.keyboard.press(up);
    const back = await caretOf(page);
    expect(Math.abs(back.line - one.line)).toBeLessThanOrEqual(2);
    expect(back.seen).toBe(true);

    await page.keyboard.press('Shift+PageDown');
    const held = await caretOf(page);
    expect(held.start).toBe(back.start);
    expect(held.line).toBeGreaterThan(back.line + 5);
    expect(held.line).toBeLessThan(back.line + 60);
    await page.keyboard.press('Shift+PageUp');
    expect((await caretOf(page)).end - (await caretOf(page)).start).toBeLessThan(
      held.end - held.start,
    );

    for (let i = 0; i < 30; i++) await page.keyboard.press(up);
    expect(await caretOf(page)).toMatchObject({ line: 1, start: 0, end: 0, seen: true });
    for (let i = 0; i < 30; i++) await page.keyboard.press(move);
    const end = await caretOf(page);
    expect(end).toMatchObject({ line: 200, seen: true });
    expect(end.start).toBe((await field.inputValue()).length);
  });
}

// What the browser then does with a key it is left depends on the machine's own system, so the test asks only whether it was left.
test('SourceEditor leaves the Mac’s page keys to scroll', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
  });
  await open(page);
  const field = page.getByRole('textbox', { name: 'Tall text' });
  await field.focus();
  await page.evaluate(() => {
    // After the editor's own handler, which React listens for below the document.
    document.addEventListener('keydown', (event) =>
      Object.assign(window, { taken: event.defaultPrevented }),
    );
  });
  const taken = () => page.evaluate(() => (window as unknown as { taken: boolean }).taken);
  await page.keyboard.press('PageDown');
  expect(await taken()).toBe(false);
  await page.keyboard.press('Alt+PageDown');
  expect(await taken()).toBe(true);
});

test('SourceEditor’s box follows the caret when many lines are put in at once', async ({
  page,
}) => {
  await open(page);
  const field = page.getByRole('textbox', { name: 'Tall text' });
  await field.focus();
  await field.evaluate((element: HTMLTextAreaElement) =>
    element.setSelectionRange(element.value.length, element.value.length),
  );
  // As a paste does: the field grows after the browser has looked for the caret.
  await page.keyboard.insertText(
    `\n${Array.from({ length: 30 }, (_, i) => `put ${i}`).join('\n')}`,
  );
  await expect.poll(() => caretOf(page)).toMatchObject({ line: 230, seen: true });
});

/** The post of the harness, and what the app has been given of it. */
async function posted(page: Page) {
  const field = page.getByRole('textbox', { name: 'Post' });
  const given = page.getByRole('status', { name: 'The post as the app has it' });
  const text = async () => JSON.parse((await given.textContent()) ?? '""') as string;
  const first = await text();
  // The harness's one section: the editor, whichever view it shows.
  return { field, text, first, editor: page.locator('section') };
}

/** Puts the caret at the end of a block of one line, by pressing past its words. Not the End key, which a Mac's text ignores. */
async function endOf(block: Locator) {
  const box = await block.boundingBox();
  await block.click({ position: { x: (box?.width ?? 0) - 3, y: (box?.height ?? 0) / 2 } });
}

test('MarkdownEditor is styled, edits only what is edited, and nothing is refused or fetched', async ({
  page,
}) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  const { problems, refused } = await open(page);
  const { field, text, first } = await posted(page);
  const size = (selector: string) =>
    field
      .locator(selector)
      .first()
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));

  // Its stylesheet applied.
  expect(await field.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('break-spaces');
  expect(await size('h1')).toBeGreaterThan(await size('p'));
  expect(
    await field
      .locator('li')
      .first()
      .evaluate((e) => getComputedStyle(e).listStyleType),
  ).toBe('none');
  // The app's own bytes for the one image; the other's address is never asked for.
  const images = field.locator('img:not(.ProseMirror-separator)');
  await expect(images).toHaveCount(1);
  expect(await images.getAttribute('src')).toMatch(/^blob:/);
  await expect.poll(() => images.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(40);
  await expect(field.getByRole('img', { name: 'Not given' })).toBeVisible();
  expect(first).toContain('# A post\n\nWords with _stress_');

  // Typed in one place, it changes there and nowhere else.
  await endOf(field.locator('h1'));
  await page.keyboard.type(' today');
  await expect.poll(text).toBe(first.replace('# A post', '# A post today'));
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(text).toBe(first);

  await field.locator('p', { hasText: 'Words with' }).dblclick({ position: { x: 12, y: 8 } });
  await page.keyboard.press('ControlOrMeta+b');
  await expect.poll(text).toBe(first.replace('Words with', '**Words** with'));
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(text).toBe(first);

  // A box to tick, a list that goes on, and Markdown typed as it is meant.
  await field.getByRole('checkbox').click();
  await expect.poll(text).toBe(first.replace('* [ ] a task', '* [x] a task'));
  await field.getByRole('checkbox').click();
  await endOf(field.locator('li', { hasText: 'other' }).locator('p'));
  await page.keyboard.press('Enter');
  await page.keyboard.type('more');
  await expect.poll(text).toBe(first.replace('* other', '* other\n* more'));
  await endOf(field.locator('p', { hasText: 'The end.' }));
  await page.keyboard.press('Enter');
  await page.keyboard.type('## Next');
  await expect(field.locator('h2')).toHaveText('Next');
  await expect.poll(text).toContain('The end.\n\n## Next\n');

  // Tab goes from cell to cell; Escape and then Tab leave.
  await field.locator('td', { hasText: '1' }).click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('two');
  await expect.poll(text).toContain('| 1   | two |');
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(field).not.toBeFocused();

  // A link is words here: pressing it goes nowhere.
  const before = page.url();
  await field.locator('a').click();
  await field.locator('a').click({ modifiers: ['ControlOrMeta'] });
  await field.locator('a').click({ button: 'middle' });
  expect(page.url()).toBe(before);
  expect(page.context().pages()).toHaveLength(1);

  expect(asked.filter((url) => !url.startsWith(address) && !url.startsWith('blob:'))).toEqual([]);
  expect(await page.locator('style').count()).toBe(0);
  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});

test('MarkdownEditor’s toolbar, menus and dialogs work by keyboard', async ({ page }) => {
  const { problems, refused } = await open(page);
  const { field, text, first, editor } = await posted(page);
  const toolbar = editor.getByRole('toolbar', { name: 'Formatting' });

  // From the text, back to the toolbar's one stop, and along it.
  await endOf(field.locator('h1'));
  await page.keyboard.press('Shift+Tab');
  await expect(toolbar.getByRole('button', { name: /^Block style/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Heading 1' })).toBeVisible();
  await page.getByRole('menuitemradio', { name: 'Heading 3' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(text).toBe(first.replace('# A post', '### A post'));
  await expect(field).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('End');
  await expect(toolbar.getByRole('button', { name: 'Redo' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect.poll(text).toBe(first);
  await expect(field).toBeFocused();

  // A link through its dialog, and back to the text.
  await endOf(field.locator('p', { hasText: 'The end.' }));
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: 'Link' });
  await dialog.getByRole('textbox', { name: /Address/ }).fill('more.md');
  await dialog.getByRole('textbox', { name: /Text/ }).fill(' More');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect.poll(text).toContain('The end.[ More](more.md)\n');
  await expect(field).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(text).toBe(first);

  // The two views of one text.
  await editor.getByRole('radio', { name: 'Markdown' }).click();
  await expect(field).toHaveValue(first);
  await editor.getByRole('radio', { name: 'Rich' }).click();
  await expect(field.locator('h1')).toHaveText('A post');
  await expect.poll(text).toBe(first);

  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});

test('MarkdownEditor shows what it would change as written, read only, and on a phone fits', async ({
  page,
}) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  const { problems, refused } = await open(page);
  const kept = page.getByRole('textbox', { name: 'Kept as written' });
  await expect(kept).toHaveAttribute('contenteditable', 'false');
  await expect(kept).toContainText('<img src="https://tracker.example/y.png">');
  expect(await kept.locator('img').count()).toBe(0);
  expect(await kept.locator('a[href]').count()).toBe(0);
  await expect(page.getByText('Line 1: Raw HTML.')).toBeVisible();
  await kept.focus();
  await page.keyboard.type('no');
  await expect(kept).not.toContainText('no');

  await page.setViewportSize({ width: 390, height: 800 });
  const { field, text, first, editor } = await posted(page);
  const toolbar = editor.getByRole('toolbar', { name: 'Formatting' });
  // One row that scrolls, of buttons a finger can press, in a page that does not scroll sideways.
  expect(await toolbar.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  const bold = await toolbar.getByRole('button', { name: 'Bold' }).boundingBox();
  expect(bold?.height).toBeGreaterThanOrEqual(44);
  expect(bold?.width).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await endOf(field.locator('h1'));
  await toolbar.getByRole('button', { name: /^Block style/ }).click();
  const heading = page.getByRole('menuitemradio', { name: 'Heading 2' });
  await expect(heading).toBeInViewport();
  await heading.click();
  await expect.poll(text).toBe(first.replace('# A post', '## A post'));

  expect(asked.filter((url) => !url.startsWith(address) && !url.startsWith('blob:'))).toEqual([]);
  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});

test('MarkdownEditor takes pasted HTML under the policy, without what runs', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  const { problems, refused } = await open(page);
  const { field, text, first } = await posted(page);
  await endOf(field.locator('p', { hasText: 'The end.' }));
  await page.keyboard.press('Enter');
  // As another page would put it on the clipboard, styles and all.
  await page.evaluate(async () => {
    const html =
      '<style>p { color: red }</style><p style="color: red"><b>Bold</b> <a href="javascript:alert(1)">run</a> ' +
      '<img src="https://tracker.example/z.png"></p><table><tr><th>h</th></tr><tr><td>c<br>d</td></tr></table>';
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }) }),
    ]);
  });
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(text).toContain('**Bold** run ![](https://tracker.example/z.png)');
  await expect.poll(text).toContain('| h |\n| --- |\n| c d |');
  expect(await text()).not.toContain('javascript:');
  // What was there is as it was.
  expect((await text()).startsWith(first)).toBe(true);

  expect(asked.filter((url) => !url.startsWith(address) && !url.startsWith('blob:'))).toEqual([]);
  expect(await page.locator('style').count()).toBe(0);
  expect(await refused()).toEqual([]);
  expect(problems).toEqual([]);
});
