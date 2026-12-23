import { bodyOf } from '../api/body';
import { jsonResponse } from '../api/errors';
import { getAuth } from '../auth';
import type { ClientView } from '../clients/registry';
import { getConfig } from '../config';
import { getDatabase } from '../database';
import { answer } from '../directory/service';
import { getSettings } from '../settings';
import { SETTINGS } from '../settings/definitions';
import { DirectSignIn } from './sign-in';

async function getDirectSignIn(): Promise<DirectSignIn> {
  const [auth, database, settings] = await Promise.all([getAuth(), getDatabase(), getSettings()]);
  return new DirectSignIn(auth, database, {
    baseUrl: new URL(getConfig().url).origin,
    operatorsAllowed: async () =>
      (await settings.get(SETTINGS.directSignInForOperators)).value === true,
  });
}

/**
 * One of the direct sign-in calls (core-app §3.6.7): the app first, by its ID and secret, then the body, then the work. A failure is
 * answered as the contract says.
 */
export function directCall(
  request: Request,
  fields: readonly string[],
  run: (direct: DirectSignIn, app: ClientView, body: Record<string, unknown>) => Promise<unknown>,
  options: { ending?: boolean } = {},
): Promise<Response> {
  return answer(async () => {
    const direct = await getDirectSignIn();
    const app = await direct.app(request, options);
    return jsonResponse(await run(direct, app, await bodyOf(request, fields)));
  });
}
