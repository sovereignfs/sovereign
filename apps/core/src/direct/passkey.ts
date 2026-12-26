import type { Database } from '@sovereignfs/database';
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { asAssertion, passkeyAnswers } from '../lock/passkey';

/** What a passkey's answer is checked against: all of it core's own, and none of it from the request. */
export type PasskeyCheck = { challenge: string; origin: string; response: unknown };

/**
 * Signing in with a passkey on an app's own page (core-app §3.6.7). better-auth's own route takes one list of origins for everyone, so an
 * app's origin given to it would be accepted on core's page and for every other app. This one takes the single origin of the app that
 * asked. The session is made as better-auth makes every session, so the hooks on it (a deactivated account, an unverified address, an
 * operator) refuse it as they refuse any other.
 *
 * It has no path, so no request reaches it: only `DirectSignIn` calls it.
 */
export const directPasskey = (database: Database, webauthn: { rpId: string }) =>
  ({
    id: 'sv-direct-passkey',
    endpoints: {
      openWithDirectPasskey: createAuthEndpoint(
        { method: 'POST', metadata: { $Infer: { body: {} as PasskeyCheck } } },
        async (ctx) => {
          const { challenge, origin, response } = ctx.body as unknown as PasskeyCheck;
          const userId = await passkeyAnswers(
            database,
            { rpId: webauthn.rpId, origins: [origin] },
            challenge,
            asAssertion(response),
          );
          // One answer for a passkey core does not know, another origin's, and one that was not unlocked on the device.
          const user = userId && (await ctx.context.internalAdapter.findUserById(userId));
          if (!user) {
            throw new APIError('UNAUTHORIZED', {
              code: 'AUTHENTICATION_FAILED',
              message: 'That passkey cannot sign in here.',
            });
          }
          const session = await ctx.context.internalAdapter.createSession(user.id);
          if (!session) {
            throw new APIError('INTERNAL_SERVER_ERROR', { message: 'No session could be opened.' });
          }
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ opened: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
