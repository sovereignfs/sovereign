import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/** What an app without `@sovereignfs/ui` can use: everything but `./client`. */
vi.mock('@sovereignfs/ui', () => {
  throw new Error('this entry needs the design system');
});

const manifest = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as {
  exports: Record<string, { default: string }>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
};

describe('an app without the design system', () => {
  it('may leave it out', () => {
    expect(manifest.peerDependenciesMeta?.['@sovereignfs/ui']?.optional).toBe(true);
  });

  it('has the page’s push functions on an entry of their own', async () => {
    expect(manifest.exports['./push']?.default).toBe('./dist/push.js');
    expect(Object.keys(await import('../push')).sort()).toEqual([
      'PUSH_ROUTE',
      'PushError',
      'pushAvailability',
      'pushState',
      'renewPush',
      'turnOffPush',
      'turnOnPush',
      'usePush',
    ]);
  });

  it('has the main entry and the vault too, and only the client needs it', async () => {
    await expect(import('../index')).resolves.toHaveProperty('pushWorkerSource');
    await expect(import('../device-vault/index')).resolves.toHaveProperty('deviceVault');
    await expect(import('../client')).rejects.toThrow();
  });
});
