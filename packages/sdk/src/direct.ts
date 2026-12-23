import type { Operations } from '@sovereignfs/api-client';
import { SignInError } from './errors';

/**
 * Direct sign-in (sdk §9.10, core-app §3.6.7): core's calls for an app that shows its own sign-in pages, made with the app's ID and
 * secret. `sv.auth.directSignIn` is what an app uses; these are what it is made of. A refusal is a `CoreApiError` with core's code.
 */
export interface DirectCalls {
  start(
    request: NonNullable<Operations['startDirectSignIn']['request']>['body'],
  ): Promise<Operations['startDirectSignIn']['response']>;
  secondStep(
    request: NonNullable<Operations['continueDirectSignIn']['request']>['body'],
  ): Promise<Operations['continueDirectSignIn']['response']>;
  startPasskey(
    request: NonNullable<Operations['startDirectPasskey']['request']>['body'],
  ): Promise<Operations['startDirectPasskey']['response']>;
  answerPasskey(
    request: NonNullable<Operations['answerDirectPasskey']['request']>['body'],
  ): Promise<Operations['answerDirectPasskey']['response']>;
  check(sid: string): Promise<Operations['checkDirectSession']['response']>;
  end(sid: string): Promise<Operations['endDirectSession']['response']>;
  options(): Promise<Operations['getDirectSignInOptions']['response']>;
  signUp(
    request: NonNullable<Operations['signUpDirectly']['request']>['body'],
  ): Promise<Operations['signUpDirectly']['response']>;
  sendVerification(
    request: NonNullable<Operations['sendDirectVerification']['request']>['body'],
  ): Promise<Operations['sendDirectVerification']['response']>;
  verify(
    request: NonNullable<Operations['confirmDirectVerification']['request']>['body'],
  ): Promise<Operations['confirmDirectVerification']['response']>;
  sendReset(
    request: NonNullable<Operations['sendDirectReset']['request']>['body'],
  ): Promise<Operations['sendDirectReset']['response']>;
  resetLink(
    request: NonNullable<Operations['readDirectResetLink']['request']>['body'],
  ): Promise<Operations['readDirectResetLink']['response']>;
  reset(
    request: NonNullable<Operations['confirmDirectReset']['request']>['body'],
  ): Promise<Operations['confirmDirectReset']['response']>;
  changePassword(
    request: NonNullable<Operations['changeDirectPassword']['request']>['body'],
  ): Promise<Operations['changeDirectPassword']['response']>;
}

/** What waits for the second step besides core's own name for it: without these two the code would be of no use. */
export type Waiting = { continuation: string; verifier: string; nonce: string };

const base64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const bytesOf = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

/** The key the waiting sign-in is sealed with: from the app's secret, for this use alone. */
async function sealingKey(clientId: string, clientSecret: string): Promise<CryptoKey> {
  const text = new TextEncoder();
  const secret = await crypto.subtle.importKey('raw', text.encode(clientSecret), 'HKDF', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: text.encode(clientId),
      info: text.encode('sovereign-sdk direct-sign-in continuation v1'),
    },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Seals what waits for the second step, so the caller may keep it in the browser's cookie: nobody there can read the PKCE verifier or
 * change any of it. It is no secret of the person's, and core gives it ten minutes.
 */
export async function sealWaiting(
  app: { clientId: string; clientSecret: string },
  waiting: Waiting,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await sealingKey(app.clientId, app.clientSecret),
    new TextEncoder().encode(JSON.stringify(waiting)),
  );
  return `${base64(iv)}.${base64(new Uint8Array(sealed))}`;
}

export async function openWaiting(
  app: { clientId: string; clientSecret: string },
  sealed: string,
): Promise<Waiting> {
  try {
    const [iv = '', body = ''] = sealed.split('.');
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytesOf(iv) },
      await sealingKey(app.clientId, app.clientSecret),
      bytesOf(body),
    );
    return JSON.parse(new TextDecoder().decode(opened)) as Waiting;
  } catch (error) {
    throw new SignInError('That sign-in is not one this app began.', { cause: error });
  }
}
