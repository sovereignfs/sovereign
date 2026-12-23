import { AsyncLocalStorage } from 'node:async_hooks';
import type { Database } from '@sovereignfs/database';
import { APIError } from 'better-auth/api';
import { can } from '../roles/capabilities';
import { loadMatrix } from '../roles/matrix';

/** The code of the refusal that sends a person to core's own page. Never shown: `sign-in.ts` turns it into its own answer. */
export const CONTINUE_ON_CORE = 'CONTINUE_ON_CORE';

/** Set while core works on a sign-in from an app's own page, and unset for every other: whether operators may use one now. */
const direct = new AsyncLocalStorage<{ operatorsAllowed: boolean }>();

export const duringDirectSignIn = <T>(
  state: { operatorsAllowed: boolean },
  run: () => Promise<T>,
): Promise<T> => direct.run(state, run);

/**
 * Refuses a session for someone who may use the Console when they are signing in from an app's own page and the owner has not allowed
 * it (core-app §3.6.7). The role is the stored one and the matrix the one in force. A sign-in on core's pages is not touched.
 */
export async function keepOperatorsHere(database: Database, userId: string): Promise<void> {
  const state = direct.getStore();
  if (!state || state.operatorsAllowed) return;
  if (!(await mayUseConsole(database, userId))) return;
  throw new APIError('FORBIDDEN', { message: 'Continue on core.', code: CONTINUE_ON_CORE });
}

/** Whether a person may use the Console now, by the stored role and the matrix in force. */
export async function mayUseConsole(database: Database, userId: string): Promise<boolean> {
  const { rows } = await database.run('select role from users where id = ?', [userId]);
  return can(rows[0]?.role, 'console:access', await loadMatrix(database));
}
