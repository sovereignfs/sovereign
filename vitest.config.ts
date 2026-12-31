import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Two projects. `unit` needs nothing but Node and runs everywhere. `db` holds the
// tests that need a real database (`*.db.test.ts`); it runs once per dialect in
// CI, with SV_DB_DIALECT naming the one under test and the matching URL set.
// The workspace packages are consumed from their built `dist`. Tests read their source
// instead, so a test run needs no build first (CI runs the tests without one).
const source = (name: string, file: string) => ({
  find: new RegExp(`^@sovereignfs/${name}$`),
  replacement: fileURLToPath(new URL(file, import.meta.url)),
});

export default defineConfig({
  // Component tests are .tsx. Use Vite's own JSX transform for every package, so a
  // test does not depend on which tsconfig.json happens to be nearest to it.
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: [
      source('api-client', './packages/api-client/src/index.ts'),
      source('auth', './packages/auth/src/index.ts'),
      {
        find: /^@sovereignfs\/auth\/server$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/server/index.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/auth\/client$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/client/index.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/auth\/postgres$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/postgres.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/auth\/database$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/database.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/auth\/core$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/core/index.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/auth\/next$/,
        replacement: fileURLToPath(new URL('./packages/auth/src/next/index.ts', import.meta.url)),
      },
      source('config', './packages/config/src/index.ts'),
      source('crypto', './packages/crypto/src/index.ts'),
      {
        find: /^@sovereignfs\/crypto\/web$/,
        replacement: fileURLToPath(new URL('./packages/crypto/src/web/index.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/crypto\/vault$/,
        replacement: fileURLToPath(
          new URL('./packages/crypto/src/vault/index.ts', import.meta.url),
        ),
      },
      source('database', './packages/database/src/index.ts'),
      source('mailer', './packages/mailer/src/index.ts'),
      source('manifest', './packages/manifest/src/index.ts'),
      source('sdk', './packages/sdk/src/index.ts'),
      source('storage', './packages/storage/src/index.ts'),
      source('export', './packages/export/src/index.ts'),
      source('push', './packages/push/src/index.ts'),
      {
        find: /^@sovereignfs\/push\/testing$/,
        replacement: fileURLToPath(
          new URL('./packages/push/src/testing/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@sovereignfs\/push\/sql-store$/,
        replacement: fileURLToPath(new URL('./packages/push/src/sql-store.ts', import.meta.url)),
      },
      source('pwa', './packages/pwa/src/index.ts'),
      {
        find: /^@sovereignfs\/pwa\/device-vault$/,
        replacement: fileURLToPath(
          new URL('./packages/pwa/src/device-vault/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@sovereignfs\/pwa\/push$/,
        replacement: fileURLToPath(new URL('./packages/pwa/src/push.ts', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/pwa\/client$/,
        replacement: fileURLToPath(new URL('./packages/pwa/src/client.tsx', import.meta.url)),
      },
      {
        find: /^@sovereignfs\/database\/testing$/,
        replacement: fileURLToPath(new URL('./packages/database/src/testing.ts', import.meta.url)),
      },
    ],
  },
  test: {
    // Node by default; a component test opts into jsdom with a
    // `// @vitest-environment jsdom` pragma at the top of the file.
    environment: 'node',
    // Drops the variables a git hook sets that name this repository, so a test's `git` acts on its own folder, and tells every `git`
    // a test spawns not to sign, so a machine whose git config signs every commit does not fail the tests (scripts/lib/test-env.ts).
    setupFiles: ['./vitest.setup.ts'],
    css: {
      // Resolve CSS Module class names to their literal names so tests can assert
      // on them (styles.ghost === 'ghost').
      modules: { classNameStrategy: 'non-scoped' },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: [
            'scripts/**/*.test.ts',
            'packages/*/src/**/*.test.{ts,tsx}',
            'apps/*/src/**/*.test.{ts,tsx}',
            'tools/*/src/**/*.test.{ts,tsx}',
          ],
          exclude: ['**/node_modules/**', '**/*.db.test.ts', '**/*.docker.test.ts'],
        },
      },
      {
        // Tests that run the real Docker: `sv apply` against a real engine, with real images. Run by hand
        // (`pnpm test:docker`) and by CI's operator CLI job; never by `pnpm test`, since they pull images and take minutes.
        extends: true,
        test: {
          name: 'docker',
          include: ['**/*.docker.test.ts'],
          exclude: ['**/node_modules/**'],
          testTimeout: 20 * 60_000,
          hookTimeout: 20 * 60_000,
          fileParallelism: false,
        },
      },
      {
        extends: true,
        test: {
          name: 'db',
          include: ['**/*.db.test.ts'],
          exclude: ['**/node_modules/**'],
          testTimeout: 30_000,
        },
      },
    ],
  },
});
