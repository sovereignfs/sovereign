/**
 * `deviceVault()` — a vault an installed app keeps its offline data in, encrypted at rest and opened by a passkey or a passphrase
 * (RFC 0012). No server and no network: a random root secret made on this device, kept only encrypted (once for each way in), and
 * the records key and record-id key derived from it while the vault is open. Nothing here reads a browser global when the module is
 * imported; the page's `navigator`, `indexedDB`, clock and events are looked up when they are used, and each can be given.
 */
import {
  PBKDF2_ITERATIONS,
  deriveWorkingKeys,
  decryptRoot,
  encryptRoot,
  importRoot,
  openRecord,
  openRoot,
  passkeyWrappingKey,
  passphraseLongEnough,
  passphraseWrappingKey,
  recordId,
  sealRecord,
  type WorkingKeys,
  type WrapContext,
} from './crypto.js';
import { fromBase64Url, randomBytes, toBase64Url, zero } from './bytes.js';
import { DeviceVaultError } from './errors.js';
import {
  browserEnvironment,
  createLockManager,
  type LockEnvironment,
  type LockManager,
} from './lock.js';
import {
  askPasskey,
  capabilities,
  makePasskey,
  type PasskeyContext,
  type PasskeyCredentials,
} from './passkey.js';
import { indexedDbStorage, type VaultStorage } from './storage.js';
import type {
  PasskeyEntry,
  PasskeyInfo,
  Proof,
  RootWrap,
  VaultMeta,
  VaultSettings,
} from './types.js';

export const DEFAULT_SETTINGS: VaultSettings = {
  idleLockMs: 5 * 60_000,
  backgroundLockMs: 30_000,
};

/** The least a lock time may be: a shorter one would lock a vault under the hand that is using it. */
export const MIN_LOCK_MS = 1_000;

export interface DeviceVaultOptions {
  /** The app's id: its vault is the database `sovereign-device-vault:<appId>`. */
  appId: string;
  /** The app's name, as people know it: on the passkey the browser lists. */
  appName: string;
  /** Where the vault rests. IndexedDB unless given. */
  storage?: VaultStorage;
  /** `navigator.credentials` unless given. */
  credentials?: PasskeyCredentials;
  /** The relying party: `location.hostname` unless given. */
  rpId?: string;
  /** The page's clock, timers and events. The page's own unless given. */
  environment?: LockEnvironment;
  /** The clock for the times written into the meta. */
  now?: () => number;
}

export interface CreateInput {
  passphrase: string;
  /** Also make the first passkey, in this same call, while the secret is in hand. */
  passkey?: { label: string };
}

export interface CreateResult {
  /** Why the passkey was not made. The vault exists, and is open, with the passphrase alone. */
  passkeyError?: DeviceVaultError;
}

export type DeviceVaultEvent = 'locked' | 'unlocked';

export interface DeviceVault {
  /** Whether WebAuthn and a platform authenticator that verifies the person are here. It cannot tell whether a passkey will give PRF output: only one that has can. */
  capabilities(): Promise<{ webauthn: boolean; platformAuthenticator: boolean }>;
  /** Whether this device already has this app's vault. */
  exists(): Promise<boolean>;
  /** Makes the vault and leaves it open. */
  create(input: CreateInput): Promise<CreateResult>;
  /** Opens the vault with a passkey. Needs a tap: call it from a click. */
  unlock(): Promise<void>;
  unlockWithPassphrase(passphrase: string): Promise<void>;
  lock(): void;
  isUnlocked(): boolean;
  on(event: DeviceVaultEvent, listener: () => void): () => void;

  listPasskeys(): Promise<PasskeyInfo[]>;
  /** Each of these three asks the person to prove again: the passphrase, or none to be asked for a passkey. The vault must be open. */
  addPasskey(label: string, proof?: Proof): Promise<void>;
  removePasskey(credentialId: string, proof?: Proof): Promise<void>;
  changePassphrase(next: string, proof?: Proof): Promise<void>;

  settings(): Promise<VaultSettings>;
  updateSettings(change: Partial<VaultSettings>): Promise<void>;

  put(key: string, value: unknown): Promise<void>;
  get<T = unknown>(key: string): Promise<T | undefined>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;

  /** Deletes the vault and every record, whatever its state. For a person who has lost every way in, a shared device, a sign-out that forgets this device. */
  destroy(): Promise<void>;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

function parseWrap(value: unknown): RootWrap {
  if (!isObject(value) || !isString(value.iv) || !isString(value.ct)) {
    throw new DeviceVaultError('corrupt');
  }
  return { iv: value.iv, ct: value.ct };
}

/** What was stored, checked field by field: a meta that is not exactly this shape is `corrupt`, never guessed at. */
function parseMeta(value: unknown): VaultMeta {
  if (!isObject(value) || value.version !== 1) throw new DeviceVaultError('corrupt');
  const { vaultId, createdAt, rpId, passkeys, passphrase, settings } = value;
  if (
    !isString(vaultId) ||
    !isCount(createdAt) ||
    !isString(rpId) ||
    !Array.isArray(passkeys) ||
    !isObject(passphrase) ||
    !isObject(settings) ||
    passphrase.kdf !== 'PBKDF2-SHA256' ||
    !isCount(passphrase.iterations) ||
    !isString(passphrase.salt) ||
    !isCount(settings.idleLockMs) ||
    !isCount(settings.backgroundLockMs)
  ) {
    throw new DeviceVaultError('corrupt');
  }
  return {
    version: 1,
    vaultId,
    createdAt,
    rpId,
    passkeys: passkeys.map((entry: unknown): PasskeyEntry => {
      if (
        !isObject(entry) ||
        !isString(entry.credentialId) ||
        !isString(entry.label) ||
        !isString(entry.prfSalt) ||
        !isCount(entry.createdAt)
      ) {
        throw new DeviceVaultError('corrupt');
      }
      return {
        credentialId: entry.credentialId,
        label: entry.label,
        prfSalt: entry.prfSalt,
        wrap: parseWrap(entry.wrap),
        createdAt: entry.createdAt,
        ...(isCount(entry.lastUsedAt) ? { lastUsedAt: entry.lastUsedAt } : {}),
      };
    }),
    passphrase: {
      kdf: 'PBKDF2-SHA256',
      iterations: passphrase.iterations,
      salt: passphrase.salt,
      wrap: parseWrap(passphrase.wrap),
    },
    settings: { idleLockMs: settings.idleLockMs, backgroundLockMs: settings.backgroundLockMs },
  };
}

interface Session {
  keys: WorkingKeys;
  vaultId: Uint8Array;
}

const APP_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;

export function deviceVault(options: DeviceVaultOptions): DeviceVault {
  const { appId, appName } = options;
  if (!APP_ID.test(appId)) {
    throw new TypeError('A vault’s app id is letters, digits, dots, dashes and underscores.');
  }
  const storage = options.storage ?? indexedDbStorage(appId);
  const now = options.now ?? (() => Date.now());

  let session: Session | undefined;
  let manager: LockManager | undefined;
  let settings: VaultSettings = DEFAULT_SETTINGS;
  const listeners: Record<DeviceVaultEvent, Set<() => void>> = {
    locked: new Set(),
    unlocked: new Set(),
  };

  // Changes to what is stored run one after another, so two calls never read the same meta and one overwrite the other.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const run = queue.then(job, job);
    queue = run.catch(() => undefined);
    return run;
  };

  const emit = (event: DeviceVaultEvent) => {
    for (const listener of [...listeners[event]]) {
      try {
        listener();
      } catch {
        // One listener's fault is not the vault's: the others are still told, and a lock still locks.
      }
    }
  };

  function lock() {
    const wasOpen = session !== undefined;
    session = undefined;
    manager?.stop();
    manager = undefined;
    if (wasOpen) emit('locked');
  }

  async function open(vaultId: Uint8Array, root: CryptoKey, meta: VaultMeta) {
    const keys = await deriveWorkingKeys(root, vaultId);
    manager?.stop();
    settings = meta.settings;
    session = { keys, vaultId };
    manager = createLockManager(options.environment ?? browserEnvironment(), () => settings, lock);
    manager.start();
    emit('unlocked');
  }

  function requireSession(): Session {
    if (!session) throw new DeviceVaultError('locked');
    manager?.touch();
    return session;
  }

  async function readMeta(): Promise<VaultMeta> {
    const stored = await storage.readMeta();
    if (stored === undefined) throw new DeviceVaultError('missing');
    return parseMeta(stored);
  }

  function vaultIdOf(meta: VaultMeta): Uint8Array {
    const bytes = fromBase64Url(meta.vaultId);
    if (!bytes) throw new DeviceVaultError('corrupt');
    return bytes;
  }

  function passkeyContext(): PasskeyContext {
    const scope = globalThis as { navigator?: Navigator; location?: Location };
    const credentials = options.credentials ?? scope.navigator?.credentials;
    const rpId = options.rpId ?? scope.location?.hostname;
    if (!credentials || !rpId) throw new DeviceVaultError('unsupported');
    return { credentials, rpId, appName };
  }

  const passphraseContext = (vaultId: Uint8Array): WrapContext => ({
    vaultId,
    kind: 'passphrase',
    credentialId: '',
  });
  const passkeyWrapContext = (vaultId: Uint8Array, credentialId: string): WrapContext => ({
    vaultId,
    kind: 'passkey',
    credentialId,
  });

  /** Makes a passkey and encrypts `root` for it. */
  async function newPasskeyEntry(
    root: Uint8Array,
    vaultId: Uint8Array,
    label: string,
  ): Promise<PasskeyEntry> {
    const prfSalt = randomBytes(32);
    const made = await makePasskey(passkeyContext(), prfSalt);
    const key = await passkeyWrappingKey(made.prf, vaultId, made.credentialId, ['encrypt']);
    return {
      credentialId: made.credentialId,
      label: label.trim() || 'Passkey',
      prfSalt: toBase64Url(prfSalt),
      wrap: await encryptRoot(root, key, passkeyWrapContext(vaultId, made.credentialId)),
      createdAt: now(),
    };
  }

  /** The root's bytes, once the person has proved again with the passphrase or a passkey. The caller overwrites them. */
  async function proveRoot(
    meta: VaultMeta,
    vaultId: Uint8Array,
    proof?: Proof,
  ): Promise<Uint8Array> {
    if (proof?.passphrase !== undefined) {
      const key = await passphraseWrappingKey(
        proof.passphrase,
        fromBase64Url(meta.passphrase.salt) ?? new Uint8Array(),
        meta.passphrase.iterations,
        ['decrypt'],
      );
      try {
        return await decryptRoot(meta.passphrase.wrap, key, passphraseContext(vaultId));
      } catch (error) {
        throw error instanceof DeviceVaultError && error.code === 'corrupt'
          ? new DeviceVaultError('wrong-passphrase')
          : error;
      }
    }
    if (meta.passkeys.length === 0) {
      throw new DeviceVaultError('no-passkey', 'The vault has no passkey. Enter the passphrase.');
    }
    const answer = await askPasskey(passkeyContext(), meta.passkeys);
    const entry = meta.passkeys.find((one) => one.credentialId === answer.credentialId);
    if (!entry) {
      zero(answer.prf);
      throw new DeviceVaultError('unknown-passkey');
    }
    const key = await passkeyWrappingKey(answer.prf, vaultId, entry.credentialId, ['decrypt']);
    return decryptRoot(entry.wrap, key, passkeyWrapContext(vaultId, entry.credentialId));
  }

  /** The lock does not stop an operation that began before it: its result is thrown away. */
  const stillOpen = (was: Session) => {
    if (session !== was) throw new DeviceVaultError('locked');
  };

  return {
    capabilities,

    async exists() {
      return (await storage.readMeta()) !== undefined;
    },

    create({ passphrase, passkey }) {
      return serial(async () => {
        if ((await storage.readMeta()) !== undefined) throw new DeviceVaultError('exists');
        if (!passphraseLongEnough(passphrase)) throw new DeviceVaultError('weak-passphrase');
        const vaultId = randomBytes(16);
        const root = randomBytes(32);
        const salt = randomBytes(16);
        try {
          const key = await passphraseWrappingKey(passphrase, salt, PBKDF2_ITERATIONS, ['encrypt']);
          const wrap = await encryptRoot(root, key, passphraseContext(vaultId));
          const passkeys: PasskeyEntry[] = [];
          let passkeyError: DeviceVaultError | undefined;
          if (passkey) {
            try {
              passkeys.push(await newPasskeyEntry(root, vaultId, passkey.label));
            } catch (error) {
              passkeyError =
                error instanceof DeviceVaultError
                  ? error
                  : new DeviceVaultError('unsupported', undefined, { cause: error });
            }
          }
          const meta: VaultMeta = {
            version: 1,
            vaultId: toBase64Url(vaultId),
            createdAt: now(),
            rpId: options.rpId ?? (globalThis as { location?: Location }).location?.hostname ?? '',
            passkeys,
            passphrase: {
              kdf: 'PBKDF2-SHA256',
              iterations: PBKDF2_ITERATIONS,
              salt: toBase64Url(salt),
              wrap,
            },
            settings: { ...DEFAULT_SETTINGS },
          };
          await storage.writeMeta(meta);
          // Asked once, so the browser is less likely to delete the vault with the site's other storage.
          try {
            await (globalThis as { navigator?: Navigator }).navigator?.storage?.persist?.();
          } catch {
            // Not every browser answers; the vault works the same.
          }
          await open(vaultId, await importRoot(root), meta);
          return passkeyError ? { passkeyError } : {};
        } finally {
          zero(root);
        }
      });
    },

    unlock() {
      return serial(async () => {
        if (session) return;
        const meta = await readMeta();
        if (meta.passkeys.length === 0) throw new DeviceVaultError('no-passkey');
        const vaultId = vaultIdOf(meta);
        const answer = await askPasskey(passkeyContext(), meta.passkeys);
        const entry = meta.passkeys.find((one) => one.credentialId === answer.credentialId);
        if (!entry) {
          zero(answer.prf);
          throw new DeviceVaultError('unknown-passkey');
        }
        const key = await passkeyWrappingKey(answer.prf, vaultId, entry.credentialId, [
          'unwrapKey',
        ]);
        const root = await openRoot(
          entry.wrap,
          key,
          passkeyWrapContext(vaultId, entry.credentialId),
        );
        await open(vaultId, root, meta);
        try {
          await storage.writeMeta({
            ...meta,
            passkeys: meta.passkeys.map((one) =>
              one === entry ? { ...one, lastUsedAt: now() } : one,
            ),
          });
        } catch {
          // A time of last use is not worth refusing someone who has just opened their vault.
        }
      });
    },

    unlockWithPassphrase(passphrase) {
      return serial(async () => {
        if (session) return;
        const meta = await readMeta();
        const vaultId = vaultIdOf(meta);
        const key = await passphraseWrappingKey(
          passphrase,
          fromBase64Url(meta.passphrase.salt) ?? new Uint8Array(),
          meta.passphrase.iterations,
          ['unwrapKey'],
        );
        let root: CryptoKey;
        try {
          root = await openRoot(meta.passphrase.wrap, key, passphraseContext(vaultId));
        } catch (error) {
          throw error instanceof DeviceVaultError && error.code === 'corrupt'
            ? new DeviceVaultError('wrong-passphrase')
            : error;
        }
        await open(vaultId, root, meta);
      });
    },

    lock,
    isUnlocked: () => session !== undefined,

    on(event, listener) {
      listeners[event].add(listener);
      return () => {
        listeners[event].delete(listener);
      };
    },

    async listPasskeys() {
      const stored = await storage.readMeta();
      if (stored === undefined) return [];
      return parseMeta(stored).passkeys.map(
        ({ credentialId, label, createdAt, lastUsedAt }): PasskeyInfo => ({
          credentialId,
          label,
          createdAt,
          ...(lastUsedAt === undefined ? {} : { lastUsedAt }),
        }),
      );
    },

    addPasskey(label, proof) {
      return serial(async () => {
        const was = requireSession();
        const meta = await readMeta();
        const vaultId = vaultIdOf(meta);
        const root = await proveRoot(meta, vaultId, proof);
        try {
          const entry = await newPasskeyEntry(root, vaultId, label);
          stillOpen(was);
          await storage.writeMeta({ ...meta, passkeys: [...meta.passkeys, entry] });
        } finally {
          zero(root);
        }
      });
    },

    removePasskey(credentialId, proof) {
      return serial(async () => {
        const was = requireSession();
        const meta = await readMeta();
        if (!meta.passkeys.some((one) => one.credentialId === credentialId)) {
          throw new DeviceVaultError('unknown-passkey');
        }
        zero(await proveRoot(meta, vaultIdOf(meta), proof));
        stillOpen(was);
        // The passphrase is a way in that cannot be removed, so the last way in is never this one.
        await storage.writeMeta({
          ...meta,
          passkeys: meta.passkeys.filter((one) => one.credentialId !== credentialId),
        });
      });
    },

    changePassphrase(next, proof) {
      return serial(async () => {
        const was = requireSession();
        if (!passphraseLongEnough(next)) throw new DeviceVaultError('weak-passphrase');
        const meta = await readMeta();
        const vaultId = vaultIdOf(meta);
        const root = await proveRoot(meta, vaultId, proof);
        try {
          const salt = randomBytes(16);
          const key = await passphraseWrappingKey(next, salt, PBKDF2_ITERATIONS, ['encrypt']);
          const wrap = await encryptRoot(root, key, passphraseContext(vaultId));
          stillOpen(was);
          await storage.writeMeta({
            ...meta,
            passphrase: {
              kdf: 'PBKDF2-SHA256',
              iterations: PBKDF2_ITERATIONS,
              salt: toBase64Url(salt),
              wrap,
            },
          });
        } finally {
          zero(root);
        }
      });
    },

    async settings() {
      const stored = await storage.readMeta();
      return stored === undefined ? { ...DEFAULT_SETTINGS } : { ...parseMeta(stored).settings };
    },

    updateSettings(change) {
      return serial(async () => {
        requireSession();
        const next = { ...settings, ...change };
        for (const ms of [next.idleLockMs, next.backgroundLockMs]) {
          if (!Number.isInteger(ms) || ms < MIN_LOCK_MS) {
            throw new TypeError(
              `A lock time is a whole number of at least ${MIN_LOCK_MS} milliseconds.`,
            );
          }
        }
        const meta = await readMeta();
        await storage.writeMeta({ ...meta, settings: next });
        settings = next;
        manager?.touch();
      });
    },

    async put(key, value) {
      const was = requireSession();
      const record = await sealRecord(was.keys, was.vaultId, key, value);
      stillOpen(was);
      await storage.writeRecord(record);
    },

    async get<T = unknown>(key: string) {
      const was = requireSession();
      const record = await storage.readRecord(await recordId(was.keys, key));
      if (!record) return undefined;
      const opened = await openRecord(was.keys, was.vaultId, record);
      stillOpen(was);
      return opened.v as T;
    },

    async delete(key) {
      const was = requireSession();
      await storage.deleteRecord(await recordId(was.keys, key));
    },

    async keys() {
      const was = requireSession();
      const found: string[] = [];
      for (const record of await storage.readAllRecords()) {
        found.push((await openRecord(was.keys, was.vaultId, record)).k);
      }
      stillOpen(was);
      return found.sort();
    },

    destroy() {
      return serial(async () => {
        lock();
        await storage.destroy();
      });
    },
  };
}
