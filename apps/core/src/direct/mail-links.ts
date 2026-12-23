import { AsyncLocalStorage } from 'node:async_hooks';
import type { Database } from '@sovereignfs/database';
import type { AuthMail } from '../auth/mail';
import { mayUseConsole } from './operators';

/** Set while core works on a request from an app's own page: where the links it emails lead, and whether operators may use them there. */
const linked = new AsyncLocalStorage<{
  returnUri: string | undefined;
  operatorsAllowed: () => Promise<boolean>;
}>();

export const duringDirectMail = <T>(
  state: { returnUri: string | undefined; operatorsAllowed: () => Promise<boolean> },
  run: () => Promise<T>,
): Promise<T> => linked.run(state, run);

/** The page an operator registered for the app that asked for the email being sent, for the renderer to hold its link to. */
export const registeredPage = (): string | undefined => linked.getStore()?.returnUri;

/**
 * Core's emails, with their links leading to an app's own page when the app asked for the email and has registered one (core-app
 * §3.6.7). The page is the one an operator registered and never one a request named. The token goes after `#`, which a browser sends to
 * no server and puts in no `Referer`. An operator's link stays on core's pages, as their sign-in does.
 */
export function withDirectLinks(database: Database, mail: AuthMail): AuthMail {
  const link = async (kind: 'verify' | 'reset', email: string, url: string): Promise<string> => {
    const state = linked.getStore();
    if (!state?.returnUri) return url;
    const token = tokenIn(kind, url);
    if (!token) return url;
    const { rows } = await database.run('select id from users where email = ?', [email]);
    const id = rows[0]?.id;
    if (id === undefined) return url;
    if ((await mayUseConsole(database, String(id))) && !(await state.operatorsAllowed())) {
      return url;
    }
    const to = new URL(state.returnUri);
    to.hash = `${kind}=${encodeURIComponent(token)}`;
    return to.toString();
  };
  return {
    ...mail,
    verification: async (to, url) => mail.verification(to, await link('verify', to.email, url)),
    passwordReset: async (to, url) => mail.passwordReset(to, await link('reset', to.email, url)),
  };
}

/** The token in a link as better-auth makes it: `/verify-email?token=…`, or `/reset-password/<token>`. */
function tokenIn(kind: 'verify' | 'reset', url: string): string | undefined {
  const { pathname, searchParams } = new URL(url);
  if (kind === 'verify') return searchParams.get('token') ?? undefined;
  const last = pathname.split('/').pop();
  return pathname.includes('/reset-password/') && last ? decodeURIComponent(last) : undefined;
}
