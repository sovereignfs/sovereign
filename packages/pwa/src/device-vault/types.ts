/** What the vault keeps, as RFC 0012 §2 writes it. Every binary value is unpadded base64url. */

/** The encrypted root secret, as one way in keeps it: a fresh 96-bit IV and the AES-256-GCM ciphertext with its tag. */
export interface RootWrap {
  iv: string;
  ct: string;
}

/** One passkey that opens the vault. */
export interface PasskeyEntry {
  credentialId: string;
  label: string;
  /** 32 random bytes made for this credential: the PRF input it is asked with. */
  prfSalt: string;
  wrap: RootWrap;
  createdAt: number;
  lastUsedAt?: number;
}

export interface PassphraseEntry {
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  /** 16 random bytes. */
  salt: string;
  wrap: RootWrap;
}

export interface VaultSettings {
  /** Lock after this long with no use of the vault. */
  idleLockMs: number;
  /** Lock after the page has been hidden this long. */
  backgroundLockMs: number;
}

/** The one plaintext record, `meta`: it holds no secret. */
export interface VaultMeta {
  version: 1;
  vaultId: string;
  createdAt: number;
  /** `location.hostname` when the vault was made. */
  rpId: string;
  passkeys: PasskeyEntry[];
  passphrase: PassphraseEntry;
  settings: VaultSettings;
}

/** A record at rest. Its id is a keyed hash of the key an app gave; the key itself is inside `ct`. */
export interface EncryptedRecord {
  id: string;
  iv: string;
  ct: string;
  v: 1;
}

/** A passkey as the app is told of it: nothing that opens anything. */
export interface PasskeyInfo {
  credentialId: string;
  label: string;
  createdAt: number;
  lastUsedAt?: number;
}

/** What must be shown again to change what opens the vault: the passphrase, or nothing, to be asked for a passkey. */
export interface Proof {
  passphrase?: string;
}
