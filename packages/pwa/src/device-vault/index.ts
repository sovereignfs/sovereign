/**
 * `@sovereignfs/pwa/device-vault` — what an installed app keeps on a device, encrypted at rest and opened by a passkey (RFC 0012).
 * Framework-free: no React, no Node built-in, no dependency, and nothing read from a browser global when it is imported.
 */
export { DEFAULT_SETTINGS, MIN_LOCK_MS, deviceVault } from './vault.js';
export type {
  CreateInput,
  CreateResult,
  DeviceVault,
  DeviceVaultEvent,
  DeviceVaultOptions,
} from './vault.js';
export { DeviceVaultError } from './errors.js';
export type { DeviceVaultErrorCode } from './errors.js';
export { MIN_PASSPHRASE_LENGTH, PBKDF2_ITERATIONS, passphraseLongEnough } from './crypto.js';
export { databaseName, indexedDbStorage, memoryStorage } from './storage.js';
export type { VaultStorage } from './storage.js';
export type { LockEnvironment } from './lock.js';
export type { PasskeyCredentials } from './passkey.js';
export type { PasskeyInfo, Proof, VaultSettings } from './types.js';
