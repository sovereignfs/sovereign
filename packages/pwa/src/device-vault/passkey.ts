/**
 * The WebAuthn side of the vault (RFC 0012 §3): making a passkey and asking one for its PRF output. A passkey here proves nothing to
 * a server, so no answer is verified; the security is that the PRF output, which needs user verification, is the one thing a way in
 * is made from. Everything the browser is asked comes through `PasskeyCredentials`, so tests give a device of their own and an app
 * with no WebAuthn gets `unsupported`, not a crash.
 */
import { DeviceVaultError } from './errors.js';
import { fromBase64Url, randomBytes, toBase64Url } from './bytes.js';

/** The part of `navigator.credentials` the vault uses. */
export interface PasskeyCredentials {
  create(options?: CredentialCreationOptions): Promise<Credential | null>;
  get(options?: CredentialRequestOptions): Promise<Credential | null>;
}

export interface PasskeyContext {
  credentials: PasskeyCredentials;
  /** The relying party: the app's own host. */
  rpId: string;
  appName: string;
}

/** A passkey the vault already holds, as a request needs to name it. */
export interface PasskeyRef {
  credentialId: string;
  /** base64url, 32 bytes: this credential's PRF input. */
  prfSalt: string;
}

interface PrfOutputs {
  prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } };
}

/** How long the browser's sheet may stay up. */
const TIMEOUT_MS = 120_000;

function refusal(cause: unknown): DeviceVaultError {
  if (cause instanceof DeviceVaultError) return cause;
  const name = (cause as { name?: unknown } | null)?.name;
  // The person closed the sheet, or it timed out: not a fault.
  if (name === 'NotAllowedError' || name === 'AbortError') {
    return new DeviceVaultError('cancelled', undefined, { cause });
  }
  return new DeviceVaultError('unsupported', undefined, { cause });
}

/** A copy of the PRF output, which is 32 bytes, or `undefined` when the passkey gave none. */
function prfOutput(credential: Credential): Uint8Array | undefined {
  const outputs = (credential as PublicKeyCredential).getClientExtensionResults?.() as
    PrfOutputs | undefined;
  const first = outputs?.prf?.results?.first;
  if (!first) return undefined;
  // A copy, whatever realm the buffer is from: the answer's own bytes are the browser's, and the copy is ours to overwrite.
  const bytes = ArrayBuffer.isView(first)
    ? new Uint8Array(first.buffer, first.byteOffset, first.byteLength).slice()
    : new Uint8Array(first).slice();
  return bytes.length === 32 ? bytes : undefined;
}

const credentialIdOf = (credential: Credential) =>
  toBase64Url(new Uint8Array((credential as PublicKeyCredential).rawId));

/** Whether the browser has WebAuthn at all, and a platform authenticator that verifies the person. */
export async function capabilities(): Promise<{
  webauthn: boolean;
  platformAuthenticator: boolean;
}> {
  const scope = globalThis as {
    PublicKeyCredential?: typeof PublicKeyCredential;
    navigator?: Navigator;
  };
  const webauthn =
    typeof scope.PublicKeyCredential === 'function' && !!scope.navigator?.credentials;
  if (!webauthn) return { webauthn: false, platformAuthenticator: false };
  try {
    const platformAuthenticator =
      (await scope.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()) === true;
    return { webauthn, platformAuthenticator };
  } catch {
    return { webauthn, platformAuthenticator: false };
  }
}

/**
 * Makes a platform passkey with user verification and asks for the PRF extension. If the browser gives the output with the new
 * credential it is used; if not (Safari reports it only on use, research 0012), the new passkey is asked once more, one more touch.
 * A passkey that gives no output is refused, and the browser is told it is not wanted where it can be.
 */
export async function makePasskey(
  context: PasskeyContext,
  prfSalt: Uint8Array,
): Promise<{ credentialId: string; prf: Uint8Array }> {
  let created: Credential | null;
  try {
    created = await context.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { id: context.rpId, name: context.appName },
        user: {
          id: randomBytes(16),
          name: `${context.appName} device vault`,
          displayName: context.appName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: TIMEOUT_MS,
        extensions: { prf: { eval: { first: prfSalt } } } as AuthenticationExtensionsClientInputs,
      },
    });
  } catch (cause) {
    throw refusal(cause);
  }
  if (!created) throw new DeviceVaultError('cancelled');
  const credentialId = credentialIdOf(created);
  const direct = prfOutput(created);
  if (direct) return { credentialId, prf: direct };

  try {
    const answer = await askPasskey(context, [{ credentialId, prfSalt: toBase64Url(prfSalt) }]);
    return { credentialId, prf: answer.prf };
  } catch (cause) {
    if (cause instanceof DeviceVaultError && cause.code === 'no-prf') {
      // The browser keeps a credential no vault can use. A page cannot delete it; it can say it is not wanted.
      await signalUnwanted(context.rpId, credentialId);
    }
    throw cause;
  }
}

async function signalUnwanted(rpId: string, credentialId: string) {
  const signal = (
    globalThis as {
      PublicKeyCredential?: {
        signalUnknownCredential?: (options: {
          rpId: string;
          credentialId: string;
        }) => Promise<void>;
      };
    }
  ).PublicKeyCredential?.signalUnknownCredential;
  try {
    await signal?.({ rpId, credentialId });
  } catch {
    // Best effort: not every browser has it, and none promises to act on it.
  }
}

/**
 * Asks the person to use one of `passkeys`, with user verification, giving each its own PRF input. The list is given, so
 * `evalByCredential` works (a discoverable sign-in could not use it). The answer names the credential that was used and its PRF
 * output, which is the caller's to overwrite. No output is `no-prf`.
 */
export async function askPasskey(
  context: PasskeyContext,
  passkeys: readonly PasskeyRef[],
): Promise<{ credentialId: string; prf: Uint8Array }> {
  const evalByCredential: Record<string, { first: Uint8Array }> = {};
  const allowCredentials: PublicKeyCredentialDescriptor[] = [];
  for (const passkey of passkeys) {
    const id = fromBase64Url(passkey.credentialId);
    const salt = fromBase64Url(passkey.prfSalt);
    if (!id || !salt) throw new DeviceVaultError('corrupt');
    allowCredentials.push({ type: 'public-key', id });
    evalByCredential[passkey.credentialId] = { first: salt };
  }
  let answer: Credential | null;
  try {
    answer = await context.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId: context.rpId,
        allowCredentials,
        userVerification: 'required',
        timeout: TIMEOUT_MS,
        extensions: { prf: { evalByCredential } } as AuthenticationExtensionsClientInputs,
      },
    });
  } catch (cause) {
    throw refusal(cause);
  }
  if (!answer) throw new DeviceVaultError('cancelled');
  const prf = prfOutput(answer);
  if (!prf) throw new DeviceVaultError('no-prf');
  return { credentialId: credentialIdOf(answer), prf };
}
