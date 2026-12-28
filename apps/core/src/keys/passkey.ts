import {
  localPasskeyCeremony as ceremony,
  prfExtension as extension,
} from '@sovereignfs/crypto/web';
import type { AuthenticationExtensionsClientInputs } from '@better-auth/passkey/client';
import { readInstanceId } from '../auth/derive';

/**
 * Passkeys that unlock (core-app §5.5) in core's pages: `@sovereignfs/crypto`'s ceremonies, with this instance's id. Browser only, and
 * only in handlers.
 *
 * better-auth's client takes `extensions`, removes their results from what it sends the server, and hands them back to the page when
 * asked (`returnWebAuthnResponse`): the PRF output never leaves the browser.
 */
export { prfEnabled, prfOutput } from '@sovereignfs/crypto/web';

/** The `extensions`, typed as better-auth's client takes them, whose type (from SimpleWebAuthn) does not list `prf`. */
export const prfExtension = async (): Promise<AuthenticationExtensionsClientInputs> =>
  (await extension(await readInstanceId())) as unknown as AuthenticationExtensionsClientInputs;

/** A ceremony run for this page alone, whose answer is sent nowhere. */
export const localPasskeyCeremony = async (rpId: string, credentialIds: readonly string[] = []) =>
  ceremony(rpId, await readInstanceId(), credentialIds);
