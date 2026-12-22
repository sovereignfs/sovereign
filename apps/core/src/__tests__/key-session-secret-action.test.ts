import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireCapability = vi.hoisted(() => vi.fn());
vi.mock('../auth/authorize', async (original) => ({
  ...(await original<typeof import('../auth/authorize')>()),
  requireCapability,
}));
vi.mock('../database', () => ({ getDatabase: vi.fn() }));

import { sessionSecretAction } from '../../app/keys/actions';
import { AuthorizationError } from '../auth/authorize';

/** Asked by the sign-in page after someone signed out, so "nobody is signed in" is an everyday answer. */
describe('sessionSecretAction', () => {
  beforeEach(() => {
    requireCapability.mockReset();
  });

  it('answers no, and gives nothing, when nobody is signed in', async () => {
    requireCapability.mockRejectedValue(new AuthorizationError('unauthenticated'));
    expect(await sessionSecretAction()).toEqual({ ok: false, error: 'Sign in first.' });
    expect(requireCapability).toHaveBeenCalledWith('profile:manage');
  });

  it('still fails for someone who may not, and for anything unexpected', async () => {
    requireCapability.mockRejectedValue(new AuthorizationError('forbidden', 'profile:manage'));
    await expect(sessionSecretAction()).rejects.toThrow('You are not allowed to do that.');
    requireCapability.mockRejectedValue(new Error('the database is away'));
    await expect(sessionSecretAction()).rejects.toThrow('the database is away');
  });
});
