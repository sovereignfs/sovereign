// Generated from contracts/core-api/openapi.yaml by scripts/generate-api-client.ts. Do not edit it: change the contract and run `pnpm generate:api-client`.

/**
 * What a direct sign-in came to. `outcome` says which.
 */
export type DirectSignInAnswer =
  | {
      outcome: 'signed-in';
      /**
       * An authorization code, exchanged at the token endpoint with the PKCE verifier.
       */
      code: string;
    }
  | {
      outcome: 'second-step';
      /**
       * Names this sign-in in the next call. Good for ten minutes, and spent by the right code. Keep it on the server.
       */
      continuation: string;
      methods: ('totp' | 'backup-code')[];
    }
  | {
      outcome: 'continue-on-core';
    };

export type DirectSignInOptions = {
  /**
   * Who may sign up. `on-core` while the instance has no account; the first is made on its own page.
   */
  signUp: 'open' | 'invite-only' | 'on-core';
  /**
   * Whether the instance can send email. Without it no link can be sent.
   */
  email: boolean;
  /**
   * What a password must hold, checked by the page, which alone sees it.
   */
  passwordPolicy: {
    minLength: number;
    maxLength: number;
    requireUppercase: boolean;
    requireLowercase: boolean;
    requireNumber: boolean;
    requireSymbol: boolean;
  };
  /**
   * The domain the instance's passkeys belong to. A page asks whether the browser can use them there.
   */
  rpId: string;
  termsUrl: string;
  privacyUrl: string;
};

/**
 * As a sign-in, or `verify-email` when a link was sent that has to be followed first.
 */
export type DirectSignUpAnswer =
  | DirectSignInAnswer
  | {
      outcome: 'verify-email';
    };

export type DirectMailSent = {
  sent: boolean;
};

export type DirectVerified = {
  verified: boolean;
};

export type DirectPasswordChanged = {
  changed: boolean;
};

export type DirectResetLink = {
  email: string;
  /**
   * Whether the person has keys the new password will not open.
   */
  hasKeys: boolean;
};

/**
 * What the app saw of the browser, shown to the person among their sessions as the app's word. No limit is decided by it.
 */
export type SignInDevice = {
  userAgent?: string;
  ipAddress?: string;
};

/**
 * How it looks. It changes nothing else.
 */
export type NotificationCategory = 'info' | 'success' | 'warning' | 'error';

export type Notification = {
  id: string;
  title: string;
  body: string | null;
  url: string | null;
  category: NotificationCategory;
  createdAt: string;
  readAt: string | null;
  expiresAt: string;
};

export type NotificationCount = {
  count: number;
};

export type PersonKeys = {
  sub: string;
  receivingKey: PublicKey;
  signingKey: PublicKey;
  /**
   * The account's Ed25519 signature, base64url, over `sovereign/1/app-keys`, the `sub`, the app's client id and the two public
   * keys (RFC 0005 §1.2). A browser refuses keys whose signature does not verify with `accountSigningKey`.
   */
  signature: string;
  accountSigningKey: PublicKey;
};

/**
 * The caller's `PersonKeys`, and their private halves.
 */
export type MyKeys = {
  sub: string;
  receivingKey: PublicKey;
  signingKey: PublicKey;
  signature: string;
  accountSigningKey: PublicKey;
  /**
   * The private halves, each wrapped by the app key, which no server holds.
   */
  wrapped: {
    receive: WrapRecord;
    sign: WrapRecord;
  };
};

export type MyVault = {
  sub: string;
  /**
   * The account's records, or null before the vault is set up.
   */
  account: VaultAccount | null;
  /**
   * The password's ways in, two while a password change is under way, and those of the passkeys that unlock.
   */
  waysIn: (VaultPasswordWay | VaultPasskeyWay)[];
  /**
   * The recovery kit's way in, for someone whose password no longer opens the keys. It opens nothing without the kit.
   */
  kit: string | null;
  /**
   * The person's keys for this app, or null before they first open it.
   */
  app: VaultAppKeys | null;
};

export type VaultAccount = {
  suite: number;
  unlockSalt: string;
  signingPublic: PublicKey;
  /**
   * The account's signing key, wrapped by the account key, as JSON.
   */
  signingPrivate: string;
  kitConfirmed: boolean;
};

export type VaultPasswordWay = {
  way: string;
  id: string;
  record: string;
};

export type VaultPasskeyWay = {
  way: string;
  /**
   * The passkey's credential ID.
   */
  id: string;
  record: string;
  prfSalt: string;
};

export type VaultSetUp = {
  account: {
    suite: number;
    unlockSalt: string;
    signingPublic: PublicKey;
    signingPrivate: string;
  };
  password: {
    id: string;
    record: string;
  };
};

/**
 * The password's way into the account key.
 */
export type VaultNewPassword = {
  id: string;
  record: string;
};

export type VaultKit = {
  /**
   * The account key wrapped by the kit's key, as JSON.
   */
  record: string;
};

export type VaultAppKeys = {
  /**
   * The app key, wrapped by the account key, as JSON.
   */
  appKey: string;
  /**
   * The two key pairs for the app, their private halves wrapped by the app key, as JSON.
   */
  identity: string;
  signature: string;
};

export type VaultStored = {
  stored: boolean;
};

/**
 * A 32-byte X25519 or Ed25519 public key, base64url.
 */
export type PublicKey = string;

/**
 * A secret encrypted with AES-256-GCM under a key the browser holds (RFC 0005 §1.2).
 */
export type WrapRecord = {
  suite: number;
  nonce: string;
  ciphertext: string;
};

export type ErrorResponse = {
  /**
   * What kind of failure, for a program to act on.
   */
  error:
    | 'invalid_request'
    | 'invalid_token'
    | 'insufficient_scope'
    | 'not_found'
    | 'rate_limited'
    | 'invalid_client'
    | 'direct_sign_in_off'
    | 'access_denied'
    | 'email_not_verified'
    | 'account_deactivated'
    | 'continuation_expired'
    | 'sign_in_again'
    | 'sign_up_closed'
    | 'link_expired'
    | 'email_unavailable'
    | 'conflict';
  /**
   * What happened, for a person to read.
   */
  message: string;
};

export type LauncherApp = {
  /**
   * The app's client id.
   */
  id: string;
  name: string;
  description: string | null;
  /**
   * Core's own address for the app's launcher icon, or null when it has none (draw a default from the name).
   */
  icon: string | null;
  /**
   * Where opening the app sends the person.
   */
  launchUrl: string;
};

export type DirectoryUser = {
  /**
   * The person's stable identifier, the same `sub` an ID token carries. Never reused.
   */
  sub: string;
  name: string;
  /**
   * The address of their picture, or null when they have none.
   */
  picture: string | null;
};

export type DirectoryUserStatus = {
  sub: string;
  name: string;
  picture: string | null;
  /**
   * False for a deactivated account, which cannot sign in.
   */
  active: boolean;
};

export type InstanceBranding = {
  /**
   * The instance's name.
   */
  name: string;
  /**
   * The instance's own address, which is also its issuer.
   */
  url: string;
  logo: {
    /**
     * A logo for a light page. When only one logo is set it is given for both.
     */
    light: string | null;
    /**
     * A logo for a dark page.
     */
    dark: string | null;
  };
  favicon: string | null;
  /**
   * 32 random bytes, base64url, made once by the instance and never changed. A browser makes a person's sign-in value
   * from it, the address and the password, so that the password never reaches core. A core older than this field does
   * not publish it.
   */
  instanceId?: string;
  /**
   * What this core serves, so an app can tell a capability it lacks from a failure. A core that does not
   * publish this field serves the Directory and the instance document, and nothing else.
   */
  api: {
    /**
     * The API versions served, such as `v1`.
     */
    versions: string[];
    /**
     * The groups of calls served, such as `directory`. A capability is listed when every call of it is
     * served.
     */
    capabilities: (
      'directory' | 'notifications' | 'email' | 'activity' | 'keys' | 'apps' | 'sign-in'
    )[];
  };
};
