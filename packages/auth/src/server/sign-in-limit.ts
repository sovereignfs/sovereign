import { createHash, randomUUID } from 'node:crypto';
import type { Database } from '@sovereignfs/database';

/**
 * How many wrong passwords one address takes, and for how long they count (auth.md §4, rule 12). better-auth's own limit counts the
 * client's network address, so guesses sent from many of them were never counted together.
 */
export const SIGN_IN_LIMIT = { max: 20, windowMs: 60 * 60 * 1000 } as const;

/** The counter's name: a digest, so the table keeps no address, and one a request made up cannot be long. */
const keyOf = (email: string) =>
  `sign-in-password|${createHash('sha256').update(email.trim().toLowerCase()).digest('base64url')}`;

/**
 * Counts a try at an address's password before it is checked, and says how many seconds to wait when there have been too many.
 *
 * The count is taken in one statement, so guesses that arrive together cannot all read the same number. It is taken for every address,
 * with an account or without, so it tells nobody which has one. The hour runs from the first wrong password and a refused try does not
 * push it back: otherwise anyone could keep an account's password refused for good with a request an hour.
 */
export async function countSignInTry(
  database: Pick<Database, 'run'>,
  email: string,
  now: number = Date.now(),
): Promise<{ retryAfter: number } | undefined> {
  const over = now - SIGN_IN_LIMIT.windowMs;
  const { rows } = await database.run(
    `insert into rate_limits (id, key, count, last_request) values (?, ?, 1, ?)
     on conflict (key) do update set
       count = case when rate_limits.last_request <= ? then 1 else rate_limits.count + 1 end,
       last_request = case when rate_limits.last_request <= ? then excluded.last_request else rate_limits.last_request end
     returning count, last_request`,
    [randomUUID(), keyOf(email), now, over, over],
  );
  if (Number(rows[0]?.count ?? 1) <= SIGN_IN_LIMIT.max) return undefined;
  const until = Number(rows[0]?.last_request ?? now) + SIGN_IN_LIMIT.windowMs;
  return { retryAfter: Math.max(1, Math.ceil((until - now) / 1000)) };
}

/** Forgets the count: the password was right, or was just set again through a reset link. */
export async function clearSignInTries(
  database: Pick<Database, 'run'>,
  email: string,
): Promise<void> {
  await database.run('delete from rate_limits where key = ?', [keyOf(email)]);
}
