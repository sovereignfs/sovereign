/**
 * The releasing page's half of key release (RFC 0005 §4 steps 2 to 4, core-app §5.7), for whichever server holds the account: what a
 * request may ask for, and, with the account key this browser holds open, the app key opened (made the person's first time in the app),
 * sealed to the asking page and signed. The app's half is `openRelease`, which `@sovereignfs/sdk/keys` calls.
 */
import { publicKeyFrom } from './identity.js';
import type { KeyStore } from './keystore.js';
import { isReleaseState, sealRelease } from './release.js';
import { keptAccountKey, openApp, type AppKeyActions, type KitActions } from './unlock.js';

/** The vault actions release needs besides unlocking's. */
export interface ReleaseActions extends AppKeyActions, KitActions {}

export interface ReleaseRequest {
  readonly clientId: string;
  readonly returnTo: string;
  readonly request: string;
  readonly state: string;
  /** The person's id in this app, where the host gives each app another one (`openApp`). The host's server says it, never the address. */
  readonly knownAs?: string | undefined;
}

const one = (value: string | string[] | undefined): string | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= 2048 ? value : undefined;

/**
 * What an address asks to be released: an app, a return address, a public key and a `state`, each in its form, or `undefined`. Whether
 * that app may be answered at that address is `mayRelease`'s, asked of the host's own record of the app.
 */
export function readReleaseRequest(
  query: Record<string, string | string[] | undefined>,
): ReleaseRequest | undefined {
  const clientId = one(query.client_id);
  const returnTo = one(query.return_to);
  const request = one(query.request);
  const state = one(query.state);
  if (!clientId || !returnTo || !request || !isReleaseState(state)) return undefined;
  try {
    publicKeyFrom(request);
  } catch {
    return undefined;
  }
  return { clientId, returnTo, request, state };
}

/** Exactly the registered address, of an app that is switched on: the answer goes nowhere else, so an app gets its own key and no other. */
export const mayRelease = (
  asked: ReleaseRequest,
  app: { readonly enabled: boolean; readonly keyReturnUri?: string | undefined },
): boolean => app.enabled && app.keyReturnUri !== undefined && app.keyReturnUri === asked.returnTo;

/** Where to send the browser: the app's return address with the answer in the fragment, which no server receives. */
export type Released = { readonly url: string } | 'locked' | 'failed';

/** Releases the app key to the page that asked. `'locked'` when this browser holds no account key: unlock first. */
export async function releaseToApp(
  target: ReleaseRequest,
  actions: ReleaseActions,
  store: KeyStore,
): Promise<Released> {
  const read = await actions.read();
  if (!read.ok || !read.value.account) return 'locked';
  const { sub, account } = read.value;
  const accountKey = await keptAccountKey(actions, store);
  if (!accountKey) return 'locked';
  let appKey: Uint8Array | undefined;
  try {
    const app = await openApp(
      accountKey,
      { sub, signingPublic: account.signingPublic, signingPrivate: account.signingPrivate },
      target.clientId,
      actions,
      target.knownAs,
    );
    if (!app) return 'failed';
    appKey = app.appKey;
    const answer = await sealRelease({
      target: { clientId: target.clientId, returnTo: target.returnTo, state: target.state },
      request: target.request,
      appKey,
      sub: app.sub,
      signingKey: app.signingKey,
      signingPublic: app.signingPublic,
    });
    const fragment = new URLSearchParams({
      sv_key: answer.key,
      sv_sig: answer.sig,
      state: target.state,
    });
    return { url: `${target.returnTo.split('#')[0]}#${fragment.toString()}` };
  } catch {
    return 'failed';
  } finally {
    accountKey.fill(0);
    appKey?.fill(0);
  }
}
