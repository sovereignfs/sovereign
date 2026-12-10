/**
 * Why a call on the vault did not work. A screen maps the code to words; the message is plain and never holds a key, a PRF output, a
 * passphrase or a plaintext.
 */
export type DeviceVaultErrorCode =
  /** A data call, or a change, on a vault that is not open. */
  | 'locked'
  /** `create` on a device that already has this app's vault. */
  | 'exists'
  /** Opening a vault that was never made on this device. */
  | 'missing'
  /** No WebAuthn, or no platform authenticator, or a refusal the browser gives for another reason. */
  | 'unsupported'
  /** A passkey that gives no PRF output, so it cannot open a vault. */
  | 'no-prf'
  /** Opening by passkey on a vault that has none. */
  | 'no-passkey'
  /** The person closed the browser's passkey sheet, or it timed out. */
  | 'cancelled'
  | 'wrong-passphrase'
  | 'weak-passphrase'
  /** What is stored does not open: damaged, or made for another vault or credential. */
  | 'corrupt'
  /** A passkey id the vault does not hold. */
  | 'unknown-passkey';

const DEFAULT_MESSAGES: Record<DeviceVaultErrorCode, string> = {
  locked: 'The vault is locked.',
  exists: 'This device already has a vault for this app.',
  missing: 'This device has no vault for this app.',
  unsupported: 'This browser or device can’t use a passkey for the vault.',
  'no-prf':
    'This passkey can’t open a vault. Use a passkey kept in iCloud Keychain or Google Password Manager.',
  'no-passkey': 'The vault has no passkey. Use the passphrase.',
  cancelled: 'The passkey wasn’t used.',
  'wrong-passphrase': 'That passphrase doesn’t open the vault.',
  'weak-passphrase': 'The passphrase is too short.',
  corrupt: 'The vault’s data is damaged, or made for something else.',
  'unknown-passkey': 'The vault has no such passkey.',
};

export class DeviceVaultError extends Error {
  readonly code: DeviceVaultErrorCode;

  constructor(code: DeviceVaultErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? DEFAULT_MESSAGES[code], options);
    this.name = 'DeviceVaultError';
    this.code = code;
  }
}
