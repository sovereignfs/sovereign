/**
 * A person's public keys for an app, from what a vault stores (core-app §5.7, RFC 0005 §3.1): the same for core's vault and an app's own.
 * Public keys and wrapped keys only: nothing here lets a server read a document.
 */
import { VaultError } from './checks.js';

/** A key's private half, wrapped, as `@sovereignfs/crypto/web` makes it. */
export interface StoredWrap {
  readonly suite: 1;
  readonly nonce: string;
  readonly ciphertext: string;
}
type Pair = { publicKey: string; privateKey: StoredWrap };

/** What anybody who shares the app with a person may have. */
export interface PersonKeys {
  readonly sub: string;
  readonly receivingKey: string;
  readonly signingKey: string;
  /** The account's signature over the two keys. */
  readonly signature: string;
  /** What the account signs with towards this app. */
  readonly accountSigningKey: string;
}

/** The person's own, with the private halves wrapped by the app key. */
export type MyKeys = PersonKeys & {
  readonly wrapped: { readonly receive: StoredWrap; readonly sign: StoredWrap };
};

/** A wrap as the contract has it, and nothing else of what was stored. */
const wrap = (value: StoredWrap): StoredWrap => ({
  suite: 1,
  nonce: String(value.nonce),
  ciphertext: String(value.ciphertext),
});

/** `accountSigningPublic` is given only where the app has no signing key of its own: then it is the one the app knows the account by. */
export function publicKeysOf(
  sub: string,
  app: {
    readonly identity: string;
    readonly signature: string;
    readonly signer?: string | undefined;
  },
  accountSigningPublic: string,
): MyKeys {
  let identity: { receive: Pair; sign: Pair };
  let accountSigningKey: string;
  try {
    identity = JSON.parse(app.identity) as { receive: Pair; sign: Pair };
    accountSigningKey =
      app.signer === undefined ? accountSigningPublic : (JSON.parse(app.signer) as Pair).publicKey;
  } catch {
    throw new VaultError('invalid', 'The app keys are not a record.');
  }
  return {
    sub,
    receivingKey: identity.receive.publicKey,
    signingKey: identity.sign.publicKey,
    signature: app.signature,
    accountSigningKey,
    wrapped: { receive: wrap(identity.receive.privateKey), sign: wrap(identity.sign.privateKey) },
  };
}
