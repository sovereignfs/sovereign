/**
 * The device vault's formats (RFC 0012 §2), on WebCrypto alone.
 *
 *   way in (passkey PRF output | passphrase) -> a wrapping key (AES-256-GCM)
 *   wrapping key encrypts the root secret, 32 random bytes, once for each way in
 *   root secret, opened as an HKDF key that cannot be exported -> the records key and the record-id key
 *
 * WebCrypto allows nothing else: an AES-GCM key cannot be the base of a derivation, and an HKDF key imported as extractable is
 * refused, so the secret a vault derives from is encrypted as bytes (`encrypt`) and opened as a key (`unwrapKey`), never wrapped as one.
 * Every encryption names what it is for in its associated data, so a copy or a record moved to another vault, store or credential
 * does not open. Nothing here logs, and a secret a function holds as bytes is overwritten when it is done with it.
 */
import { DeviceVaultError } from './errors.js';
import {
  encodeFields,
  fromBase64Url,
  randomBytes,
  source,
  toBase64Url,
  utf8,
  zero,
} from './bytes.js';
import type { EncryptedRecord, RootWrap } from './types.js';

/** The label of each purpose: a value made for one is never accepted for another. */
export const LABEL = {
  wrap: 'sovereign/1/device-vault/wrap',
  passkey: 'sovereign/1/device-vault/passkey',
  records: 'sovereign/1/device-vault/records',
  recordId: 'sovereign/1/device-vault/record-id',
  record: 'sovereign/1/device-vault/record',
} as const;

/** The one store records are kept in, named in their associated data. */
export const DATA_STORE = 'data';

/** OWASP's figure for PBKDF2-HMAC-SHA-256. Stored with the vault, so it can rise. */
export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 14;
export const ROOT_BYTES = 32;
export const IV_BYTES = 12;

export type WrapKind = 'passkey' | 'passphrase';

/** What a copy of the root is bound to. A passphrase's has no credential. */
export interface WrapContext {
  vaultId: Uint8Array;
  kind: WrapKind;
  credentialId: string;
}

const wrapAad = (context: WrapContext) =>
  encodeFields(LABEL.wrap, context.vaultId, context.kind, context.credentialId);

/** The passphrase as it is turned into a key: composed and compatibility-normalised, so the same text typed on two devices agrees. */
export const normalisePassphrase = (passphrase: string) => passphrase.normalize('NFKC');

/** At least `MIN_PASSPHRASE_LENGTH` characters (code points), after normalising. */
export const passphraseLongEnough = (passphrase: string) =>
  [...normalisePassphrase(passphrase)].length >= MIN_PASSPHRASE_LENGTH;

/**
 * The wrapping key a passkey's PRF output makes: HKDF-SHA-256 with the vault's id as the salt and the credential's id in `info`.
 * The output is overwritten once the key is made.
 */
export async function passkeyWrappingKey(
  prfOutput: Uint8Array,
  vaultId: Uint8Array,
  credentialId: string,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  try {
    const base = await crypto.subtle.importKey('raw', source(prfOutput), 'HKDF', false, [
      'deriveKey',
    ]);
    return await crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: source(vaultId),
        info: encodeFields(LABEL.passkey, credentialId),
      },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      usages,
    );
  } finally {
    zero(prfOutput);
  }
}

/** The wrapping key a passphrase makes: PBKDF2-HMAC-SHA-256 over its normalised UTF-8. */
export async function passphraseWrappingKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  const bytes = utf8(normalisePassphrase(passphrase));
  try {
    const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: source(salt), iterations },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      usages,
    );
  } finally {
    zero(bytes);
  }
}

/** Encrypts the root's bytes for one way in. The key must allow `encrypt`. */
export async function encryptRoot(
  root: Uint8Array,
  wrappingKey: CryptoKey,
  context: WrapContext,
): Promise<RootWrap> {
  const iv = randomBytes(IV_BYTES);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: wrapAad(context) },
      wrappingKey,
      source(root),
    ),
  );
  return { iv: toBase64Url(iv), ct: toBase64Url(ct) };
}

function parseWrap(wrap: RootWrap): { iv: Uint8Array<ArrayBuffer>; ct: Uint8Array<ArrayBuffer> } {
  const iv = fromBase64Url(wrap.iv);
  const ct = fromBase64Url(wrap.ct);
  if (iv?.length !== IV_BYTES || ct?.length !== ROOT_BYTES + 16)
    throw new DeviceVaultError('corrupt');
  return { iv, ct };
}

/**
 * The root's bytes, for one step that has to encrypt them again (adding a way in, changing the passphrase). The caller overwrites
 * them. The key must allow `decrypt`. A wrap that does not open is `corrupt`.
 */
export async function decryptRoot(
  wrap: RootWrap,
  wrappingKey: CryptoKey,
  context: WrapContext,
): Promise<Uint8Array> {
  const { iv, ct } = parseWrap(wrap);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: wrapAad(context) },
        wrappingKey,
        ct,
      ),
    );
  } catch (cause) {
    throw new DeviceVaultError('corrupt', undefined, { cause });
  }
}

/**
 * The root as a key to derive from, opened inside WebCrypto: its bytes never reach script. The key must allow `unwrapKey`. A wrap
 * that does not open is `corrupt`.
 */
export async function openRoot(
  wrap: RootWrap,
  wrappingKey: CryptoKey,
  context: WrapContext,
): Promise<CryptoKey> {
  const { iv, ct } = parseWrap(wrap);
  try {
    return await crypto.subtle.unwrapKey(
      'raw',
      ct,
      wrappingKey,
      { name: 'AES-GCM', iv, additionalData: wrapAad(context) },
      'HKDF',
      false,
      ['deriveKey'],
    );
  } catch (cause) {
    throw new DeviceVaultError('corrupt', undefined, { cause });
  }
}

/** The root's bytes as a key to derive from, for a vault just made. The bytes are the caller's to overwrite. */
export const importRoot = (root: Uint8Array): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', source(root), 'HKDF', false, ['deriveKey']);

/** What a vault holds while it is open. Neither key can be exported. */
export interface WorkingKeys {
  records: CryptoKey;
  recordId: CryptoKey;
}

/** The records key (AES-256-GCM) and the record-id key (HMAC-SHA-256), derived from the root with the vault's id as the salt. */
export async function deriveWorkingKeys(
  root: CryptoKey,
  vaultId: Uint8Array,
): Promise<WorkingKeys> {
  const derive = (label: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: source(vaultId),
    info: utf8(label),
  });
  const [records, recordId] = await Promise.all([
    crypto.subtle.deriveKey(derive(LABEL.records), root, { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]),
    crypto.subtle.deriveKey(
      derive(LABEL.recordId),
      root,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign'],
    ),
  ]);
  return { records, recordId };
}

/** A record's id: a keyed hash of the key an app gave, so key names say nothing to someone reading the storage. */
export async function recordId(keys: WorkingKeys, key: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', keys.recordId, utf8(key))));
}

const recordAad = (vaultId: Uint8Array, id: string) =>
  encodeFields(LABEL.record, vaultId, DATA_STORE, id);

/** Encrypts `{ k: key, v: value }` under the records key, with a fresh IV: the same value written twice is two different records. */
export async function sealRecord(
  keys: WorkingKeys,
  vaultId: Uint8Array,
  key: string,
  value: unknown,
): Promise<EncryptedRecord> {
  // `{ v: undefined }` would stringify without its value, and the vault would hand back nothing for something it was given.
  if (JSON.stringify(value) === undefined) throw new TypeError('A vault keeps what JSON can hold.');
  const json = JSON.stringify({ k: key, v: value });
  const id = await recordId(keys, key);
  const iv = randomBytes(IV_BYTES);
  const plaintext = utf8(json);
  try {
    const ct = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: recordAad(vaultId, id) },
        keys.records,
        plaintext,
      ),
    );
    return { id, iv: toBase64Url(iv), ct: toBase64Url(ct), v: 1 };
  } finally {
    zero(plaintext);
  }
}

/** A record's key and value. A record that does not open under this vault's keys, or is not the record its id says, is `corrupt`. */
export async function openRecord(
  keys: WorkingKeys,
  vaultId: Uint8Array,
  record: EncryptedRecord,
): Promise<{ k: string; v: unknown }> {
  const iv = fromBase64Url(record.iv);
  const ct = fromBase64Url(record.ct);
  if (record.v !== 1 || iv?.length !== IV_BYTES || !ct) throw new DeviceVaultError('corrupt');
  let plaintext: Uint8Array | undefined;
  try {
    plaintext = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: recordAad(vaultId, record.id) },
        keys.records,
        ct,
      ),
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as { k?: unknown }).k !== 'string'
    ) {
      throw new DeviceVaultError('corrupt');
    }
    const { k, v } = parsed as { k: string; v: unknown };
    // The id is a hash of the key: a record under an id that is not its key's is not what it claims to be.
    if ((await recordId(keys, k)) !== record.id) throw new DeviceVaultError('corrupt');
    return { k, v };
  } catch (cause) {
    throw cause instanceof DeviceVaultError
      ? cause
      : new DeviceVaultError('corrupt', undefined, { cause });
  } finally {
    if (plaintext) zero(plaintext);
  }
}
