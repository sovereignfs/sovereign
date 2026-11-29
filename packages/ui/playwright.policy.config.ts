import { defineConfig, devices } from '@playwright/test';

/** The editing components in a real browser under a production content security policy (`__tests__/policy`). */
export default defineConfig({
  testDir: './__tests__/policy',
  testMatch: '**/*.policy.spec.ts',
  outputDir: './test-results-policy',
  reporter: [['list']],
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  use: { ...devices['Desktop Chrome'], trace: 'off' },
});
