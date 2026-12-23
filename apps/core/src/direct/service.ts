import { bodyOf } from '../api/body';
import { jsonResponse } from '../api/errors';
import { getAuth, getAuthSettings, registrationFrom } from '../auth';
import { getMailService } from '../mail';
import type { ClientView } from '../clients/registry';
import { getConfig } from '../config';
import { getDatabase } from '../database';
import { answer } from '../directory/service';
import { getSettings } from '../settings';
import { SETTINGS } from '../settings/definitions';
import { DirectAccount } from './account';
import { DirectSignIn } from './sign-in';

async function getDirect(): Promise<{ direct: DirectSignIn; account: DirectAccount }> {
  const [auth, database, settings, mail] = await Promise.all([
    getAuth(),
    getDatabase(),
    getSettings(),
    getMailService(),
  ]);
  const shared = {
    baseUrl: new URL(getConfig().url).origin,
    rpId: getAuthSettings().webauthn.rpId,
    operatorsAllowed: async () =>
      (await settings.get(SETTINGS.directSignInForOperators)).value === true,
  };
  const direct = new DirectSignIn(auth, database, shared);
  return {
    direct,
    account: new DirectAccount(auth, database, direct, {
      ...shared,
      inviteOnly: () => registrationFrom(settings).inviteOnly(),
      mailUnavailable: async () => {
        const status = await mail.status();
        return status.state === 'configured' ? undefined : 'not set up';
      },
      passwordPolicy: getAuthSettings().passwordPolicy,
    }),
  };
}

/**
 * One of the direct sign-in calls (core-app §3.6.7): the app first, by its ID and secret, then the body, then the work. A failure is
 * answered as the contract says.
 */
export function directCall(
  request: Request,
  fields: readonly string[],
  run: (
    direct: DirectSignIn,
    app: ClientView,
    body: Record<string, unknown>,
    account: DirectAccount,
  ) => Promise<unknown>,
  options: { ending?: boolean } = {},
): Promise<Response> {
  return answer(async () => {
    const { direct, account } = await getDirect();
    const app = await direct.app(request, options);
    const body = request.method === 'GET' ? {} : await bodyOf(request, fields);
    return jsonResponse(await run(direct, app, body, account));
  });
}

/** What every call that ends in a code is asked with. */
export const CODE_FIELDS = ['redirectUri', 'scope', 'nonce', 'codeChallenge', 'device'] as const;
