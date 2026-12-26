import type { Database } from '@sovereignfs/database';
import type { GenericEndpointContext } from 'better-auth';
import { asCoreArrival } from '../server/preset.js';

/** better-auth's name for the link between an account and core: the `providerId` of its row in `accounts`, whose `accountId` is `sub`. */
export const CORE_PROVIDER = 'sovereign';

/** The core sign-in a session of the app came from: core's `sid`, the ID token for signing out, and when it was last checked. */
export type CoreSignIn = {
  sessionId: string;
  sub: string;
  sid: string | null;
  idToken: string | null;
  checkedAt: number;
  /** Opened from the app's own page (auth.md §8.3): checked and ended by the app's server, never by sending the browser to core. */
  direct: boolean;
  /** When core was last asked, whether or not it answered. */
  askedAt: number;
  /** The claims core gave at its last check of a direct session, in place of the ID token's. */
  claims: string | null;
};

export const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

export async function readSignIn(
  database: Database,
  sessionId: string,
): Promise<CoreSignIn | undefined> {
  const row = (
    await database.run(
      'select session_id, sub, sid, id_token, checked_at, direct, asked_at, claims from sv_core_sign_ins where session_id = ?',
      [sessionId],
    )
  ).rows[0];
  if (!row) return undefined;
  return {
    sessionId: String(row.session_id),
    sub: String(row.sub),
    sid: text(row.sid) ?? null,
    idToken: text(row.id_token) ?? null,
    checkedAt: Number(row.checked_at),
    direct: Number(row.direct) === 1,
    askedAt: Number(row.asked_at),
    claims: text(row.claims) ?? null,
  };
}

function parsed(json: string): Record<string, unknown> {
  try {
    const claims: unknown = JSON.parse(json);
    return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * What core said of the person on this session: the claims of the ID token this package checked and kept, read without checking it
 * again, or those of the last check of a direct session, which has no new token (when the person signed in stays the token's).
 */
export function claimsOf(signIn: CoreSignIn): Record<string, unknown> {
  const payload = signIn.idToken?.split('.')[1];
  const signed = payload ? parsed(Buffer.from(payload, 'base64url').toString('utf8')) : {};
  if (signIn.claims === null) return signed;
  return {
    ...(signed.auth_time === undefined ? {} : { auth_time: signed.auth_time }),
    ...parsed(signIn.claims),
  };
}

/** A name to keep: core's, or the address's local part when core gave none (the account must have one). */
function nameFrom(claims: Record<string, unknown>, email: string): string {
  return text(claims.name)?.trim() || email.split('@')[0] || 'Sovereign user';
}

/**
 * The app's account for someone who signed in at core: the one linked to core's `sub`, never one that has the same address (auth.md §9),
 * made when there is none. An address that is a local account's is refused until the person links the two from a signed-in session.
 */
export async function accountFor(
  ctx: GenericEndpointContext,
  signedIn: { sub: string; claims: Record<string, unknown> },
  email: string,
): Promise<{ userId: string } | { refused: 'account_not_linked' | 'sovereign' }> {
  const linked = await ctx.context.adapter.findOne<{ userId: string }>({
    model: 'account',
    where: [
      { field: 'providerId', value: CORE_PROVIDER },
      { field: 'accountId', value: signedIn.sub },
    ],
  });
  if (linked) return { userId: linked.userId };
  if (await ctx.context.internalAdapter.findUserByEmail(email)) {
    return { refused: 'account_not_linked' };
  }
  try {
    const created = await asCoreArrival(() =>
      ctx.context.internalAdapter.createOAuthUser(
        {
          name: nameFrom(signedIn.claims, email),
          email,
          emailVerified: signedIn.claims.email_verified === true,
        },
        { providerId: CORE_PROVIDER, accountId: signedIn.sub },
      ),
    );
    return { userId: created.user.id };
  } catch {
    return { refused: 'sovereign' };
  }
}
