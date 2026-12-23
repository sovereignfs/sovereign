/**
 * `@sovereignfs/auth/client` — the sign-in in a page (auth.md §2): the browser's better-auth client, the sign-in value, and signing
 * in with a passkey. Browser only; nothing here holds a secret of the app's.
 */
import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { derivePassword, fromBase64Url, type WebKey } from '@sovereignfs/crypto/web';
import { newPasswordProblem, PAGE_NOT_READY, type PasswordPolicy } from '../password-policy.js';
import { DEACTIVATED, emailRequestProblem } from './messages.js';

export { DEACTIVATED, emailRequestProblem, passkeyProblem } from './messages.js';

/**
 * The browser's client for the app's sign-in is better-auth's `createAuthClient` (from `better-auth/react`), called by the app so its
 * types are the app's own, with what the package gives (auth.md §2):
 *
 * ```ts
 * createAuthClient({
 *   ...SIGN_IN_CLIENT,
 *   plugins: [...signInClientPlugins(), inferAdditionalFields({ user: { ...SIGN_IN_USER_FIELDS } })],
 * });
 * ```
 *
 * `SIGN_IN_CLIENT` turns better-auth's own redirect off (auth.md §4, rule 14): it sends the browser to the address of any
 * `{ redirect, url }` answer by itself, and the forms follow it too, so an app's callback was requested twice with one authorization
 * code and the second request failed. The forms are the only ones that navigate.
 */
export const SIGN_IN_CLIENT = { disableDefaultFetchPlugins: true } as const;

/** The client plugins of the package's sign-in: the second step and passkeys. */
export function signInClientPlugins(): [
  ReturnType<typeof twoFactorClient>,
  ReturnType<typeof passkeyClient>,
] {
  return [twoFactorClient(), passkeyClient()];
}

/** What a sign-up and a profile may send, besides better-auth's own: the package's account fields. */
export const SIGN_IN_USER_FIELDS = {
  timezone: { type: 'string', required: false },
  locale: { type: 'string', required: false },
} as const;

/**
 * Reads the salt the sign-in value is derived with from a document of the app's (core's instance document, an app's vault id), once
 * per page: a 32-byte value in base64url under `field`.
 */
export function saltReader(address: string, field: string): () => Promise<Uint8Array> {
  let salt: Promise<Uint8Array> | undefined;
  return () => {
    salt ??= fetch(address, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('The document with the sign-in salt could not be read.');
        const value = fromBase64Url(
          (((await response.json()) as Record<string, unknown>)[field] as string) ?? '',
        );
        if (value?.length !== 32) throw new Error('The document has no sign-in salt.');
        return value;
      })
      .catch((error: unknown) => {
        salt = undefined;
        throw error;
      });
    return salt;
  };
}

/**
 * Lets the page paint before the derivation runs. Argon2id holds the page for about a second on a phone, and without this the
 * "working" state set just before would not show until it is over.
 */
const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

/**
 * What a browser sends where it used to send a password (auth.md §4, rule 1): the sign-in value, derived from the password, the
 * address and the app's salt, so the server never receives the password. Every form that sets or asks for a password calls it, in a
 * handler, never in render.
 */
export function signInDerivation(readSalt: () => Promise<Uint8Array>) {
  /**
   * The sign-in value for this password and address, and the secret it was made from, which opens the person's keys once the server
   * has accepted the value. The secret is a key that cannot be exported; it never leaves the browser.
   */
  async function deriveForSignIn(
    password: string,
    address: string,
  ): Promise<{ signIn: string; secret: WebKey }> {
    const salt = await readSalt();
    await nextPaint();
    return derivePassword({ password, address, instanceId: salt });
  }
  /** The sign-in value alone, where nothing is opened afterwards. */
  async function signInValue(password: string, address: string): Promise<string> {
    return (await deriveForSignIn(password, address)).signIn;
  }
  return { deriveForSignIn, signInValue };
}

/** A refusal from better-auth, as a form reads it. */
export type Refusal = { status: number; code?: string; message?: string };

/** What signing in with a passkey needs of the client: its passkey sign-in. */
type PasskeyClient = {
  signIn: {
    passkey(input: {
      extensions?: AuthenticationExtensionsClientInputs;
      returnWebAuthnResponse: true;
    }): Promise<
      | {
          error?: Refusal | null;
          data?: unknown;
          webauthn?: { response: { id: string }; clientExtensionResults: unknown };
        }
      | null
      | undefined
    >;
  };
};

/**
 * The key store's part in a passkey sign-in (auth.md §7.2): the PRF extension to ask for, reading its output, and what to do with it
 * once the server has accepted the passkey. An app with no encryption gives none.
 */
export type PasskeyKeys = {
  extension(): Promise<AuthenticationExtensionsClientInputs | undefined>;
  output(results: unknown): Uint8Array | undefined;
  accepted(credentialId: string, output: Uint8Array): Promise<void>;
};

/**
 * Signing in with a passkey, the same on the sign-in page and on its second step: the PRF extension is asked for when the app has a key
 * store, so the same touch unlocks the person's keys. A page that cannot read what the extension needs still signs in, without it, and
 * so does a passkey that does not answer it, with the keys left locked. What comes back is the server's answer, or the refusal.
 */
export async function signInWithPasskey(
  client: PasskeyClient,
  keys?: PasskeyKeys,
): Promise<{ error: Refusal; data?: undefined } | { error?: undefined; data: unknown }> {
  const extensions = keys ? await keys.extension().catch(() => undefined) : undefined;
  const result = await client.signIn.passkey({
    ...(extensions ? { extensions } : {}),
    returnWebAuthnResponse: true,
  });
  if (result?.error) return { error: result.error };
  if (keys && result?.webauthn) {
    const output = keys.output(result.webauthn.clientExtensionResults);
    if (output) await keys.accepted(result.webauthn.response.id, output);
  }
  return { data: result?.data };
}

/** What signing in with a password needs of the client: its email sign-in. */
type PasswordClient = {
  signIn: {
    email(input: { email: string; password: string }): Promise<{
      error?: Refusal | null;
      data?: unknown;
    }>;
  };
};

/** What signing in with a password came to, for the page to act on. */
export type PasswordSignIn =
  | { outcome: 'signed-in'; data: unknown; secret: WebKey }
  | { outcome: 'second-step'; secret: WebKey }
  | { outcome: 'unverified' }
  | { outcome: 'refused'; message: string }
  | { outcome: 'not-ready' }
  | { outcome: 'other'; error: Refusal };

/**
 * Core has something to ask that only its own page can, or the person is an operator who signs in there (auth.md §8.3): offer the
 * ordinary way in, `/api/auth/sign-in/sovereign`. Only an app that shows core's accounts on its own page gets it.
 */
export type ContinueOnCore = { outcome: 'continue-on-core' };

const goesOnAtCore = (data: unknown) =>
  (data as { continueOnCore?: unknown } | null | undefined)?.continueOnCore === true;

/**
 * Core's accounts on the app's own sign-in page (auth.md §8.3): the client that `signInWithPassword` and `verifySecondStep` take in place
 * of better-auth's, against the routes of `directSignIn` (`./core`), so the pages are the same in every way in. The sign-in value is made
 * with core's salt, which `readSalt` gives (`signInDerivation(client.readSalt)`), and `instance` says whose account it is, for the page.
 */
export type DirectSignInClient = PasswordClient &
  SecondStepClient & {
    direct: true;
    readSalt(): Promise<Uint8Array>;
    instance(): Promise<{ name: string }>;
  };

export function directSignInClient({
  path = '/api/auth/sv/direct',
}: { path?: string } = {}): DirectSignInClient {
  const post = async (route: string, body: Record<string, string>) => {
    const response = await fetch(`${path}/${route}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => undefined);
    if (!response) return { error: { status: 503, code: 'CORE_UNAVAILABLE' } };
    const data = (await response.json().catch(() => undefined)) as unknown;
    if (response.ok) return { data };
    const { code, message } = (data ?? {}) as { code?: string; message?: string };
    return {
      error: {
        status: response.status,
        ...(code === undefined ? {} : { code }),
        ...(message === undefined ? {} : { message }),
      },
    };
  };
  return {
    direct: true,
    signIn: { email: ({ email, password }) => post('sign-in', { email, password }) },
    twoFactor: {
      verifyTotp: ({ code }) => post('second-step', { method: 'totp', code }),
      verifyBackupCode: ({ code }) => post('second-step', { method: 'backup-code', code }),
    },
    readSalt: saltReader(`${path}/instance`, 'instanceId'),
    instance: async () => {
      const response = await fetch(`${path}/instance`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Sovereign could not be reached.');
      return (await response.json()) as { name: string };
    },
  };
}

/** What the page says when core did not answer. */
const CORE_UNAVAILABLE = 'Sovereign could not be reached. Try again in a moment.';

/**
 * Moving a password an app stored before the package (RFC 0007 amendment 1 A1, auth.md §8.1), for `signInWithPassword`: whether the
 * app's salt document says any can still move (`moving`), what the page used to send in the password's place (the password itself unless
 * the app derived a value of its own), and the request to the move route.
 */
export type PasswordMove = {
  moving(): Promise<boolean>;
  previous(password: string, email: string): Promise<string>;
  send(body: { email: string; previous: string; signIn: string }): Promise<void>;
};

/**
 * The move as most apps need it: `moving` read from the app's salt document (the same address as its salt, under `field`, once per
 * page), the password itself as what was sent before unless `previous` says otherwise, and the package's route under `/api/auth`.
 */
export function passwordMove({
  saltDocument,
  field = 'moving',
  previous = (password: string) => Promise.resolve(password),
  path = '/api/auth/sv/move-password',
}: {
  saltDocument: string;
  field?: string;
  previous?: (password: string, email: string) => Promise<string>;
  path?: string;
}): PasswordMove {
  let moving: Promise<boolean> | undefined;
  return {
    moving: () =>
      (moving ??= fetch(saltDocument, { cache: 'no-store' })
        .then(async (response) =>
          response.ok
            ? ((await response.json()) as Record<string, unknown>)[field] === true
            : false,
        )
        .catch(() => false)),
    previous,
    send: async (body) => {
      await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }).catch(() => undefined);
    },
  };
}

/**
 * Signing in with a password (auth.md §4, rule 1): the sign-in value is derived from it and sent, never the password. The answer is
 * told apart the way the page needs it, and the same sentence goes to an address with an account and one without. `isOther` lets the
 * app take a refusal of its own first (core: an app's sign-in request that ran out), before anything about the account is said.
 */
export async function signInWithPassword(
  client: DirectSignInClient,
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  input: { email: string; password: string },
  isOther?: (error: Refusal) => boolean,
): Promise<PasswordSignIn | ContinueOnCore>;
export async function signInWithPassword(
  client: PasswordClient,
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  input: { email: string; password: string },
  isOther?: (error: Refusal) => boolean,
  move?: PasswordMove,
): Promise<PasswordSignIn>;
export async function signInWithPassword(
  client: PasswordClient,
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  { email, password }: { email: string; password: string },
  isOther: (error: Refusal) => boolean = () => false,
  move?: PasswordMove,
): Promise<PasswordSignIn | ContinueOnCore> {
  let value: string;
  let secret: WebKey;
  try {
    // The password never leaves the browser: what is sent is made from it.
    ({ signIn: value, secret } = await derive(password, email));
  } catch {
    return { outcome: 'not-ready' };
  }
  let result = await client.signIn.email({ email, password: value });
  // A password the app stored before the package does not match its sign-in value. Only while one can still move, and only after an
  // answer that is a wrong password, the page sends what it used to send and the sign-in value once to be moved, and signs in again:
  // that second answer says whether it worked (auth.md §8.1). The one time a password may leave the browser (rule 1's exception).
  if (
    move &&
    result.error &&
    !isOther(result.error) &&
    result.error.status !== 429 &&
    result.error.code !== 'ACCOUNT_DEACTIVATED' &&
    result.error.code !== 'EMAIL_NOT_VERIFIED' &&
    (await move.moving())
  ) {
    await move.send({ email, previous: await move.previous(password, email), signIn: value });
    result = await client.signIn.email({ email, password: value });
  }
  if (result.error) {
    // Checked before the password, so it says nothing about the account.
    if (isOther(result.error)) return { outcome: 'other', error: result.error };
    // Said only to someone who gave the right password, so it tells nobody else anything.
    if (result.error.code === 'ACCOUNT_DEACTIVATED')
      return { outcome: 'refused', message: DEACTIVATED };
    if (result.error.code === 'EMAIL_NOT_VERIFIED') return { outcome: 'unverified' };
    if (result.error.code === 'CORE_UNAVAILABLE')
      return { outcome: 'refused', message: CORE_UNAVAILABLE };
    if (result.error.code === 'CORE_LIMITED')
      return { outcome: 'refused', message: 'Too many attempts. Wait a while, then try again.' };
    // The same sentence whether the address has an account or not.
    return {
      outcome: 'refused',
      message:
        result.error.code === 'TOO_MANY_PASSWORDS'
          ? 'Too many wrong passwords for this address. Wait an hour, use a passkey, or reset your password.'
          : result.error.status === 429
            ? 'Too many attempts. Wait a minute, then try again.'
            : 'The email or password is incorrect.',
    };
  }
  if (goesOnAtCore(result.data)) return { outcome: 'continue-on-core' };
  // The password was right but a second step is asked for: no session exists yet.
  const data = result.data as { twoFactorRedirect?: unknown } | undefined;
  if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect)
    return { outcome: 'second-step', secret };
  return { outcome: 'signed-in', data: result.data, secret };
}

/**
 * Linking the signed-in person's own account to their Sovereign account (auth.md §8.2): the password is checked first, as its sign-in
 * value made with the account's address, never the password itself; then the page goes to Sovereign, where the person signs in, and comes
 * back to `returnTo` with `link=done`, `link=taken` or `link=address`. Only a refusal comes back from here, in one sentence.
 */
export async function linkToSovereign(
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  input: { password: string; email: string; returnTo: string },
  {
    path = '/api/auth/sv/link-sovereign',
    go = (url: string) => window.location.assign(url),
  }: { path?: string; go?: (url: string) => void } = {},
): Promise<{ ok: true } | { ok: false; message: string }> {
  let value: string;
  try {
    ({ signIn: value } = await derive(input.password, input.email));
  } catch {
    return { ok: false, message: 'The page is not ready yet. Try again in a moment.' };
  }
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: value, returnTo: input.returnTo }),
  }).catch(() => undefined);
  if (response?.ok) {
    const { url } = (await response.json()) as { url?: unknown };
    if (typeof url === 'string') {
      go(url);
      return { ok: true };
    }
  }
  const message =
    response?.status === 401
      ? 'The password is incorrect.'
      : response?.status === 429
        ? 'Too many wrong passwords. Wait ten minutes, then try again.'
        : response?.status === 400
          ? 'This account already signs in through Sovereign.'
          : 'Sovereign could not be reached. Try again.';
  return { ok: false, message };
}

/** What asking for a reset link needs of the client. */
type ResetRequestClient = {
  requestPasswordReset(input: {
    email: string;
    redirectTo: string;
  }): Promise<{ error?: Refusal | null }>;
};

/**
 * Asking for a link to reset the password (auth.md §4, rule 9): the answer is the same whether or not the address has an account, so
 * only a refusal that says nothing about it (too many requests, no mail set up) comes back as a sentence.
 */
export async function requestPasswordReset(
  client: ResetRequestClient,
  input: { email: string; redirectTo: string },
): Promise<{ sent: true } | { sent: false; message: string }> {
  const result = await client.requestPasswordReset(input);
  if (result.error) {
    return {
      sent: false,
      message:
        emailRequestProblem(result.error) ??
        'The request could not be sent. Check the address and try again.',
    };
  }
  return { sent: true };
}

/** What setting a new password from a reset link needs of the client. */
type ResetClient = {
  resetPassword(input: { newPassword: string; token: string }): Promise<{ error?: Refusal | null }>;
};

/**
 * Setting a new password from a reset link (auth.md §4, rule 1): checked against the policy, typed twice, then sent as the sign-in
 * value made with the account's address, never as the password. A link that has run out or was used says so.
 */
export async function resetPassword(
  client: ResetClient,
  signInValue: (password: string, address: string) => Promise<string>,
  input: {
    password: string;
    confirm: string;
    address: string;
    token: string;
    policy: PasswordPolicy;
  },
): Promise<{ outcome: 'done' } | { outcome: 'expired' } | { outcome: 'refused'; message: string }> {
  const problem = newPasswordProblem(input.password, input.confirm, input.policy);
  if (problem) return { outcome: 'refused', message: problem };
  let value: string;
  try {
    value = await signInValue(input.password, input.address);
  } catch {
    return { outcome: 'refused', message: PAGE_NOT_READY };
  }
  const result = await client.resetPassword({ newPassword: value, token: input.token });
  if (!result.error) return { outcome: 'done' };
  if (result.error.code === 'INVALID_TOKEN') return { outcome: 'expired' };
  const common = emailRequestProblem(result.error);
  if (common) return { outcome: 'refused', message: common };
  if (result.error.code === 'PASSWORD_DOES_NOT_MEET_POLICY' && result.error.message) {
    return { outcome: 'refused', message: result.error.message };
  }
  return { outcome: 'refused', message: 'The password could not be changed. Try again.' };
}

/**
 * What is wrong with a sign-up before anything is sent, in one sentence, or nothing: the terms when the app asks for them, then the
 * password against the policy, typed twice. The server refuses these too; this saves the person a round trip.
 */
export function signUpProblem(input: {
  agreed: boolean;
  password: string;
  confirm: string;
  policy: PasswordPolicy;
}): string | undefined {
  if (!input.agreed)
    return 'Accept the Terms of Service and the Privacy Policy to create an account.';
  return newPasswordProblem(input.password, input.confirm, input.policy);
}

/** What signing up needs of the client: its sign-up, and signing in for an address an invitation verified. */
type SignUpClient = PasswordClient & {
  signUp: {
    email(
      input: Record<string, unknown> & { name: string; email: string; password: string },
    ): Promise<{
      error?: Refusal | null;
      data?: { token?: string | null; user?: { emailVerified?: boolean } } | null;
    }>;
  };
};

/** What signing up came to, for the page to act on. */
export type SignUpOutcome =
  | { outcome: 'signed-in'; secret: WebKey; data?: unknown }
  | { outcome: 'waiting' }
  | { outcome: 'refused'; message: string };

/** What a sign-up refusal says, in words a person can act on. The server's password and terms messages already are. */
export function signUpRefusal(error: Refusal): string {
  if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  if (error.code === 'EMAIL_NOT_AVAILABLE') {
    return "Email isn't set up on this instance, so accounts can't be verified yet. Ask whoever runs it.";
  }
  if (error.code === 'INVITE_REQUIRED')
    return 'There is no valid invitation for this email address. Ask whoever runs this instance to invite you.';
  if (error.code === 'PASSWORD_DOES_NOT_MEET_POLICY' && error.message) return error.message;
  if (error.code === 'TERMS_NOT_ACCEPTED' && error.message) return error.message;
  if (error.code === 'INVALID_TIMEZONE') {
    return 'Your browser reported a time zone this instance does not recognise. Try again in another browser.';
  }
  if (error.code === 'USER_ALREADY_EXISTS' || error.code?.startsWith('USER_ALREADY_EXISTS'))
    return 'An account with this email address already exists. Try signing in instead.';
  if (error.code === 'INVALID_EMAIL') return 'Enter a valid email address.';
  return 'The account could not be created. Check what you entered and try again.';
}

/**
 * Signing up (auth.md §4, rule 1): the sign-in value is derived and sent with the browser's time zone and whatever else the app adds
 * (`extra`: core's terms and invitation), never the password. An address still to verify waits for its link; one an invitation verified
 * is signed in with the value just made; otherwise the person is signed in at once.
 */
export async function signUp(
  client: SignUpClient,
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  input: { name: string; email: string; password: string; callbackURL: string },
  extra: Record<string, unknown> = {},
): Promise<SignUpOutcome | { outcome: 'not-ready' }> {
  let value: string;
  let secret: WebKey;
  try {
    ({ signIn: value, secret } = await derive(input.password, input.email));
  } catch {
    return { outcome: 'not-ready' };
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const result = await client.signUp.email({
    name: input.name,
    email: input.email,
    password: value,
    ...extra,
    ...(timezone ? { timezone } : {}),
    callbackURL: input.callbackURL,
  });
  if (result.error) return { outcome: 'refused', message: signUpRefusal(result.error) };
  // No session and an address not yet verified: the next step is the inbox.
  if (!result.data?.token && !result.data?.user?.emailVerified) return { outcome: 'waiting' };
  // Verified already while verification is required: better-auth opens no session at sign-up then, so the person is signed in with the
  // value just made, and goes straight on.
  if (!result.data?.token) {
    const signedIn = await client.signIn.email({ email: input.email, password: value });
    if (signedIn.error) return { outcome: 'refused', message: signUpRefusal(signedIn.error) };
    return { outcome: 'signed-in', secret, data: signedIn.data };
  }
  return { outcome: 'signed-in', secret };
}

/** What the second step needs of the client. */
type SecondStepClient = {
  twoFactor: {
    verifyTotp(input: { code: string }): Promise<{ error?: Refusal | null; data?: unknown }>;
    verifyBackupCode(input: { code: string }): Promise<{ error?: Refusal | null; data?: unknown }>;
  };
};

/** What the second step came to, for the page to act on. */
export type SecondStepOutcome =
  | { outcome: 'signed-in'; data: unknown }
  | { outcome: 'over' }
  | { outcome: 'refused'; message: string }
  | { outcome: 'other'; error: Refusal };

/**
 * The second sign-in step (auth.md §4, rule 4): a code from the authenticator app or a backup code, told apart from a sign-in that can
 * no longer be finished. `isOther` lets the app take a refusal of its own first (core: an app's request that ran out).
 */
export async function verifySecondStep(
  client: DirectSignInClient,
  input: { code: string; backup: boolean },
  isOther?: (error: Refusal) => boolean,
): Promise<SecondStepOutcome | ContinueOnCore>;
export async function verifySecondStep(
  client: SecondStepClient,
  input: { code: string; backup: boolean },
  isOther?: (error: Refusal) => boolean,
): Promise<SecondStepOutcome>;
export async function verifySecondStep(
  client: SecondStepClient,
  { code, backup }: { code: string; backup: boolean },
  isOther: (error: Refusal) => boolean = () => false,
): Promise<SecondStepOutcome | ContinueOnCore> {
  const result = backup
    ? await client.twoFactor.verifyBackupCode({ code })
    : await client.twoFactor.verifyTotp({ code });
  if (!result.error)
    return goesOnAtCore(result.data)
      ? { outcome: 'continue-on-core' }
      : { outcome: 'signed-in', data: result.data };
  const error = result.error;
  if (isOther(error)) return { outcome: 'other', error };
  if (error.code === 'INVALID_TWO_FACTOR_COOKIE') return { outcome: 'over' };
  if (error.code === 'CORE_UNAVAILABLE') return { outcome: 'refused', message: CORE_UNAVAILABLE };
  if (error.code === 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE') return { outcome: 'over' };
  if (error.code === 'ACCOUNT_TEMPORARILY_LOCKED') {
    return {
      outcome: 'refused',
      message: 'Too many wrong codes. Wait a few minutes, then sign in again.',
    };
  }
  if (error.status === 429)
    return { outcome: 'refused', message: 'Too many attempts. Wait a minute, then try again.' };
  if (error.status === 401) {
    return {
      outcome: 'refused',
      message: backup
        ? 'That backup code is not right, or it was already used.'
        : 'That code is not right. Check the app and try again.',
    };
  }
  return { outcome: 'refused', message: 'The code could not be checked. Try again.' };
}

/** What changing the password needs of the client. */
type ChangeClient = {
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: true;
  }): Promise<{ error?: Refusal | null }>;
};

/**
 * The key store's part in changing the password (auth.md §7.2): the keys are wrapped for the new password beside the old before the
 * change, and the old wrap goes after it, so the keys never stop opening with whichever password the account has.
 */
export type PasswordChangeKeys<Prepared> = {
  before(current: WebKey, next: WebKey): Promise<Prepared>;
  after(prepared: Prepared, changed: boolean): Promise<void>;
};

/**
 * Changing the password (auth.md §4, rules 1 and 3): both are sent as sign-in values made with the account's address, never as
 * passwords, and every other session ends. The policy is the page's to check first, at once.
 */
export async function changePassword<Prepared>(
  client: ChangeClient,
  derive: ReturnType<typeof signInDerivation>['deriveForSignIn'],
  input: { current: string; next: string; address: string },
  keys?: PasswordChangeKeys<Prepared>,
): Promise<{ changed: true } | { changed: false; message: string }> {
  let current: { signIn: string; secret: WebKey };
  let next: { signIn: string; secret: WebKey };
  try {
    current = await derive(input.current, input.address);
    next = await derive(input.next, input.address);
  } catch {
    return { changed: false, message: PAGE_NOT_READY };
  }
  const prepared = keys ? await keys.before(current.secret, next.secret) : undefined;
  const result = await client.changePassword({
    currentPassword: current.signIn,
    newPassword: next.signIn,
    revokeOtherSessions: true,
  });
  if (keys) await keys.after(prepared as Prepared, !result.error);
  if (!result.error) return { changed: true };
  const error = result.error;
  if (error.code === 'INVALID_PASSWORD')
    return { changed: false, message: 'Your current password is not right.' };
  if (error.code === 'PASSWORD_DOES_NOT_MEET_POLICY' && error.message)
    return { changed: false, message: error.message };
  if (error.status === 429)
    return { changed: false, message: 'Too many attempts. Wait a minute, then try again.' };
  return {
    changed: false,
    message: 'Your password could not be changed. Check what you entered and try again.',
  };
}

/** What changing the second step needs of the client. */
type TwoFactorSettingsClient = {
  twoFactor: {
    enable(input: { password: string; issuer?: string }): Promise<{
      error?: Refusal | null;
      data?: { method?: string; totpURI?: string; backupCodes?: string[] } | null;
    }>;
    generateBackupCodes(input: { password: string }): Promise<{
      error?: Refusal | null;
      data?: { backupCodes?: string[] } | null;
    }>;
    disable(input: { password: string }): Promise<{ error?: Refusal | null }>;
    verifyTotp(input: { code: string }): Promise<{ error?: Refusal | null }>;
  };
};

/** What went wrong with a change to the second step, in words a person can act on. */
function twoFactorProblem(error: Refusal): string {
  if (error.code === 'INVALID_PASSWORD') return 'That password is not right.';
  if (error.code === 'EMAIL_NOT_VERIFIED') {
    return 'Verify your email address before turning on two-factor sign-in.';
  }
  if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  return 'That did not work. Try again.';
}

/**
 * Turning the second step on and off, and its backup codes (auth.md §4, rules 1 and 3): the password is asked again and sent as the
 * sign-in value made with the account's address. `start` and `confirm` are what the design system's `TwoFactorPanel` takes.
 */
export function twoFactorSettings(
  client: TwoFactorSettingsClient,
  signInValue: (password: string, address: string) => Promise<string>,
  { address, issuer }: { address: string; issuer: string },
) {
  async function start(
    action: 'enable' | 'regenerate' | 'disable',
    password: string,
  ): Promise<
    { error: string } | { uri: string; codes: string[] } | { codes: string[] } | { off: true }
  > {
    let value: string;
    try {
      value = await signInValue(password, address);
    } catch {
      return { error: 'This page could not get ready. Reload it and try again.' };
    }
    if (action === 'enable') {
      const result = await client.twoFactor.enable({ password: value, issuer });
      if (result.error) return { error: twoFactorProblem(result.error) };
      const data = result.data;
      if (data?.method !== 'totp' || !data.totpURI)
        return { error: 'This could not be started. Try again.' };
      return { uri: data.totpURI, codes: data.backupCodes ?? [] };
    }
    if (action === 'regenerate') {
      const result = await client.twoFactor.generateBackupCodes({ password: value });
      if (result.error) return { error: twoFactorProblem(result.error) };
      return { codes: result.data?.backupCodes ?? [] };
    }
    const result = await client.twoFactor.disable({ password: value });
    if (result.error) return { error: twoFactorProblem(result.error) };
    return { off: true };
  }

  async function confirm(code: string): Promise<{ error?: string }> {
    const result = await client.twoFactor.verifyTotp({ code });
    if (!result.error) return {};
    return {
      error:
        result.error.status === 401
          ? 'That code is not right. Check the app and try again.'
          : twoFactorProblem(result.error),
    };
  }

  return { start, confirm };
}

/** What saving a person's name needs of the client. */
type ProfileClient = {
  updateUser(input: { name: string }): Promise<{ error?: Refusal | null }>;
};

/** Saves the person's name (auth.md §4, rule 7: the server checks it), in words a person can act on when it is refused. */
export async function saveName(client: ProfileClient, name: string): Promise<{ error?: string }> {
  const result = await client.updateUser({ name });
  if (!result.error) return {};
  if (result.error.code === 'INVALID_NAME' && result.error.message)
    return { error: result.error.message };
  if (result.error.status === 429)
    return { error: 'Too many attempts. Wait a minute, then try again.' };
  return { error: 'Your name could not be saved. Try again.' };
}
