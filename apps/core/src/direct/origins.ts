import type { Auth } from '../auth/auth';
import { clientView, type ClientRow } from '../clients/registry';

/**
 * The origins whose pages may use core's passkeys (core-app §3.6.7): those of the apps an operator allowed their own sign-in page, from
 * their registered redirect addresses. A browser reads the list at `/.well-known/webauthn` before it lets a page on another site ask for
 * a passkey of this one (WebAuthn level 3, Related Origin Requests). The oldest app comes first: a browser may stop after five sites.
 */
export async function passkeyOrigins(
  auth: Pick<Auth, '$context'>,
  self: string,
): Promise<string[]> {
  const rows = await (
    await auth.$context
  ).adapter.findMany<ClientRow>({
    model: 'oauthClient',
    limit: 1000,
  });
  const allowed = rows
    .map(clientView)
    .filter((app) => app.enabled && app.trusted && app.directSignIn)
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  const origins = allowed.flatMap((app) => app.redirectUris.map((uri) => new URL(uri).origin));
  return [...new Set(origins)].filter((origin) => origin !== self);
}
