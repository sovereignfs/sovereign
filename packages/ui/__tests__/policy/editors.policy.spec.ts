import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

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
