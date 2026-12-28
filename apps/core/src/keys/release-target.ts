import { mayRelease, readReleaseRequest } from '@sovereignfs/crypto/web';
import type { Auth } from '../auth/auth';
import { clientView, type ClientRow } from '../clients/registry';

/**
 * What core's key release page may act on (core-app §5.7, RFC 0005 §4 step 2): an app that exists, is switched on and may use
 * encryption, asking with exactly the return address registered for it, a public key and a `state`. Anything else is `undefined`,
 * and the page answers with the page that is not there, the same for every way of being wrong.
 */
export interface ReleaseTargetView {
  readonly clientId: string;
  readonly appName: string;
  readonly returnTo: string;
  readonly request: string;
  readonly state: string;
}

export async function readReleaseTarget(
  auth: Pick<Auth, '$context'>,
  query: Record<string, string | string[] | undefined>,
): Promise<ReleaseTargetView | undefined> {
  const asked = readReleaseRequest(query);
  if (!asked) return undefined;
  const row = await (
    await auth.$context
  ).adapter.findOne<ClientRow>({
    model: 'oauthClient',
    where: [{ field: 'clientId', value: asked.clientId }],
  });
  if (!row) return undefined;
  const view = clientView(row);
  return mayRelease(asked, view) ? { ...asked, appName: view.name } : undefined;
}
