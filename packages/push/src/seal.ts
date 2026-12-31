import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/** Seals the keys of people's devices, so that a copy of the app's database reaches nobody's phone. */
export interface Seal {
  /** `about` is not kept in what comes out: it opens only for whoever names the same. */
  seal(text: string, about: string): string;
  /** `undefined` when it was sealed with another secret, about something else, or was changed. */
  open(sealed: string, about: string): string | undefined;
}

const NONCE = 12;
const TAG = 16;

/**
 * A {@link Seal} under a key of its own, made from the app's secret (HKDF-SHA256, AES-256-GCM). What it seals is the nonce, the tag and
 * the ciphertext in URL-safe base64. **That form never changes,** or every device of every app would be forgotten. Another secret opens
 * nothing: the devices are then turned on again by their people.
 */
export function sealWith(secret: string, purpose = 'push devices'): Seal {
  if (secret === '') throw new TypeError('sealWith needs a secret');
  const key = Buffer.from(hkdfSync('sha256', secret, '', purpose, 32));
  return {
    seal(text, about) {
      const nonce = randomBytes(NONCE);
      const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG });
      cipher.setAAD(Buffer.from(about));
      const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64url');
    },
    open(sealed, about) {
      const bytes = Buffer.from(sealed, 'base64url');
      try {
        const nonce = bytes.subarray(0, NONCE);
        const cipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG });
        cipher.setAAD(Buffer.from(about)).setAuthTag(bytes.subarray(NONCE, NONCE + TAG));
        return cipher.update(bytes.subarray(NONCE + TAG), undefined, 'utf8') + cipher.final('utf8');
      } catch {
        return undefined;
      }
    },
  };
}
