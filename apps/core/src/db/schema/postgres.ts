import { postgresBytes, postgresTimestampMs } from '@sovereignfs/database';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/** The PostgreSQL half of the pair in `sqlite.ts`; see there. */

export const instanceSettings = pgTable('instance_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  encrypted: integer('encrypted').notNull().default(0),
  updatedAt: postgresTimestampMs('updated_at').notNull(),
  updatedBy: text('updated_by'),
});

export const capabilityOverrides = pgTable(
  'capability_overrides',
  {
    role: text('role').notNull(),
    capability: text('capability').notNull(),
    granted: integer('granted').notNull(),
    updatedAt: postgresTimestampMs('updated_at').notNull(),
    updatedBy: text('updated_by'),
  },
  (table) => [primaryKey({ columns: [table.role, table.capability] })],
);

const date = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    role: text('role').notNull().default('platform:user'),
    timezone: text('timezone'),
    locale: text('locale'),
    agreedToTerms: boolean('agreed_to_terms').notNull().default(false),
    termsAcceptedAt: date('terms_accepted_at'),
    termsVersion: text('terms_version'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    deactivatedAt: date('deactivated_at'),
    createdAt: date('created_at').notNull(),
    updatedAt: date('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('users_single_owner_idx')
      .on(table.role)
      .where(sql`role = 'platform:owner'`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: date('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: date('created_at').notNull(),
    updatedAt: date('updated_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

export const accounts = pgTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: date('access_token_expires_at'),
    refreshTokenExpiresAt: date('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: date('created_at').notNull(),
    updatedAt: date('updated_at').notNull(),
  },
  (table) => [index('accounts_user_id_idx').on(table.userId)],
);

export const verifications = pgTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: date('expires_at').notNull(),
    createdAt: date('created_at').notNull(),
    updatedAt: date('updated_at').notNull(),
  },
  (table) => [index('verifications_identifier_idx').on(table.identifier)],
);

export const rateLimits = pgTable('rate_limits', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: postgresTimestampMs('last_request').notNull(),
});

export const invites = pgTable(
  'invites',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: postgresTimestampMs('created_at').notNull(),
    expiresAt: postgresTimestampMs('expires_at'),
    acceptedAt: postgresTimestampMs('accepted_at'),
    cancelledAt: postgresTimestampMs('cancelled_at'),
    emailedAt: postgresTimestampMs('emailed_at'),
  },
  (table) => [index('invites_email_idx').on(table.email)],
);

export const twoFactors = pgTable(
  'two_factors',
  {
    id: text('id').primaryKey(),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    verified: boolean('verified').notNull().default(true),
    failedVerificationCount: integer('failed_verification_count').notNull().default(0),
    lockedUntil: date('locked_until'),
  },
  (table) => [uniqueIndex('two_factors_user_id_idx').on(table.userId)],
);

export const passkeys = pgTable(
  'passkeys',
  {
    id: text('id').primaryKey(),
    name: text('name'),
    publicKey: text('public_key').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    credentialID: text('credential_id').notNull(),
    counter: integer('counter').notNull(),
    deviceType: text('device_type').notNull(),
    backedUp: boolean('backed_up').notNull(),
    transports: text('transports'),
    createdAt: date('created_at'),
    aaguid: text('aaguid'),
  },
  (table) => [
    index('passkeys_user_id_idx').on(table.userId),
    uniqueIndex('passkeys_credential_id_idx').on(table.credentialID),
  ],
);

export const avatars = pgTable('avatars', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  bytes: postgresBytes('bytes').notNull(),
  size: integer('size').notNull(),
  version: text('version').notNull(),
  updatedAt: postgresTimestampMs('updated_at').notNull(),
});

export const instanceImages = pgTable('instance_images', {
  kind: text('kind').primaryKey(),
  contentType: text('content_type').notNull(),
  bytes: postgresBytes('bytes').notNull(),
  size: integer('size').notNull(),
  version: text('version').notNull(),
  updatedAt: postgresTimestampMs('updated_at').notNull(),
  updatedBy: text('updated_by'),
});

export const tokenRevocations = pgTable(
  'token_revocations',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    revokedBefore: bigint('revoked_before', { mode: 'number' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientId] })],
);

/**
 * What an app told a person (core-app §4.1): one row for each notification. `client_id` is the app that sent it and is taken from
 * its token, never from the sender. Times are milliseconds since the epoch, an integer on both dialects. `idem_key` is the sender's
 * own key for the send, so a repeat within a day is the same send. Written only by `NotificationService`.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    url: text('url'),
    category: text('category').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    readAt: bigint('read_at', { mode: 'number' }),
    dismissedAt: bigint('dismissed_at', { mode: 'number' }),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    idemKey: text('idem_key'),
  },
  (table) => [
    index('notifications_user_idx').on(table.userId, table.clientId, table.createdAt),
    index('notifications_idem_idx').on(table.clientId, table.userId, table.idemKey),
  ],
);

/** A person's switch for one app's notifications (core-app §4.1). Missing means on. */
export const notificationSettings = pgTable(
  'notification_settings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    enabled: integer('enabled').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientId] })],
);

/** A person's switch for one app's emails (core-app §4.2). Missing means on. */
export const appMailSettings = pgTable(
  'app_mail_settings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    enabled: integer('enabled').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientId] })],
);

/**
 * The keys apps gave their emails (core-app §4.2), so a repeat of a send within a day is the same send. Only a send that carried a
 * key leaves a row, and no text of the message is kept. Written only by `MailForAppsService`.
 */
export const appMailKeys = pgTable(
  'app_mail_keys',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    idemKey: text('idem_key').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('app_mail_keys_idx').on(table.clientId, table.userId, table.idemKey)],
);

/**
 * What apps recorded about a person (core-app §4.3): one row for each entry, the person's own record. `client_id` is the app that
 * recorded it, taken from its token. `at` is when it happened and `created_at` when core accepted it, both milliseconds since the
 * epoch. `idem_key` is the recorder's own key, so a repeat within a day is the same record. Written only by `ActivityService`,
 * read only for the person it is about.
 */
export const activity = pgTable(
  'activity',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    summary: text('summary').notNull(),
    link: text('link'),
    at: bigint('at', { mode: 'number' }).notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    idemKey: text('idem_key'),
  },
  (table) => [
    index('activity_user_idx').on(table.userId, table.at),
    index('activity_idem_idx').on(table.clientId, table.userId, table.idemKey),
  ],
);

/**
 * A person's lock on one device (RFC 0006 B1): the device is the browser, named by a random id in a host-only cookie, and the setting is
 * the idle time and whether leaving the app locks too. One row for each account and device; written only by `src/lock/store.ts`.
 */
export const deviceLocks = pgTable(
  'device_locks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: text('device_id').notNull(),
    idleSeconds: integer('idle_seconds').notNull(),
    onLeave: boolean('on_leave').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [uniqueIndex('device_locks_user_device_idx').on(table.userId, table.deviceId)],
);

/**
 * The lock's state of one session (RFC 0006 B2): the device whose lock it is under, when it was last used, when its page was last left
 * (hidden), and when it was locked, if it is. Written the first time the session is seen on a device with a lock, and from then on the lock follows the session, not the
 * browser's cookie. Kept beside better-auth's own `sessions` row and deleted with it. Times are milliseconds since the epoch. Written only
 * by `src/lock/store.ts`.
 */
export const sessionLocks = pgTable('session_locks', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  deviceId: text('device_id').notNull(),
  lastActiveAt: bigint('last_active_at', { mode: 'number' }).notNull(),
  lockedAt: bigint('locked_at', { mode: 'number' }),
  leftAt: bigint('left_at', { mode: 'number' }),
});

/**
 * A passkey challenge core gave a session, to check a passkey without signing in (RFC 0006 B1, B4): turning the lock on, and unlocking.
 * One at a time per session, used once, and good for five minutes. Times are milliseconds since the epoch. Written only by
 * `src/lock/passkey.ts`.
 */
export const lockChallenges = pgTable('lock_challenges', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  challenge: text('challenge').notNull(),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
});

/**
 * Telling an app that a person's session at core ended (OpenID Connect Back-Channel Logout, core-app §3.6.5): one row for each app and
 * core session (`sid`), written when the session ends and kept until the app answers, or the notice is given up. Not tied to the account
 * or the session, which may be gone. `state` is `pending`, `delivered` or `given_up`. Times are milliseconds since the epoch.
 * `last_failure` is the kind of the last failure and never what the app said. `lease_until` stops two instances of core sending one
 * notice at once. Written only by `src/oauth/logout-notices.ts`.
 */
export const logoutNotices = pgTable(
  'logout_notices',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    sub: text('sub').notNull(),
    sid: text('sid').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    state: text('state').notNull(),
    attempts: integer('attempts').notNull(),
    nextAttemptAt: bigint('next_attempt_at', { mode: 'number' }),
    leaseUntil: bigint('lease_until', { mode: 'number' }),
    lastFailure: text('last_failure'),
    doneAt: bigint('done_at', { mode: 'number' }),
  },
  (table) => [
    index('logout_notices_due_idx').on(table.state, table.nextAttemptAt),
    uniqueIndex('logout_notices_client_sid_idx').on(table.clientId, table.sid),
  ],
);

/**
 * Telling an app that a person who used it deleted their account (core-app §4.5): one row for each app that must be told, written by
 * the deletion's own transaction and kept until the app answers. It is not tied to the account, which is gone; `sub` is never reused.
 * `state` is `pending`, `delivered`, `given_up` or `resolved`. Times are milliseconds since the epoch. `last_failure` is the kind of
 * the last failure and never what the app said. `lease_until` stops two instances of core sending one notice at once. Written only by
 * `DeletionNotices`.
 */
export const accountDeletionNotices = pgTable(
  'account_deletion_notices',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    sub: text('sub').notNull(),
    deletedAt: bigint('deleted_at', { mode: 'number' }).notNull(),
    state: text('state').notNull(),
    attempts: integer('attempts').notNull(),
    nextAttemptAt: bigint('next_attempt_at', { mode: 'number' }),
    leaseUntil: bigint('lease_until', { mode: 'number' }),
    lastFailure: text('last_failure'),
    doneAt: bigint('done_at', { mode: 'number' }),
  },
  (table) => [
    index('account_deletion_notices_due_idx').on(table.state, table.nextAttemptAt),
    index('account_deletion_notices_client_idx').on(table.clientId, table.sub),
  ],
);

/**
 * That an account was deleted (core-app §4.5): its `sub` and when, so that a restore can delete it again. It is written by the deletion's
 * own transaction for every deletion, including one that had no app to tell, and removed 90 days after (`purgeDoneNotices`). It holds
 * nothing else of the person, and the `sub` is never reused.
 */
export const deletedAccounts = pgTable('deleted_accounts', {
  sub: text('sub').primaryKey(),
  deletedAt: bigint('deleted_at', { mode: 'number' }).notNull(),
});

/**
 * When an app's own tokens (core-app §3.6.6) were last revoked: its secret was rotated, or it was switched off. An app token is a
 * signed JWT that leaves no row to mark, so the time is recorded and everything issued up to it is no longer good
 * (`isAppTokenRevoked`). One row for each app; the time is milliseconds since the epoch, an integer on both dialects.
 */
export const appTokenRevocations = pgTable('app_token_revocations', {
  clientId: text('client_id').primaryKey(),
  revokedBefore: bigint('revoked_before', { mode: 'number' }).notNull(),
});

export const jwks = pgTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: date('created_at').notNull(),
  expiresAt: date('expires_at'),
  alg: text('alg'),
  crv: text('crv'),
});

export const oauthClients = pgTable(
  'oauth_clients',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: boolean('disabled').default(false),
    skipConsent: boolean('skip_consent'),
    enableEndSession: boolean('enable_end_session'),
    subjectType: text('subject_type'),
    scopes: text('scopes').array(),
    clientCredentialsScopes: text('client_credentials_scopes').array().default([]),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    createdAt: date('created_at'),
    updatedAt: date('updated_at'),
    name: text('name'),
    uri: text('uri'),
    icon: text('icon'),
    contacts: text('contacts').array(),
    tos: text('tos'),
    policy: text('policy'),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris').array().notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris').array(),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: boolean('backchannel_logout_session_required'),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text('jwks'),
    jwksUri: text('jwks_uri'),
    grantTypes: text('grant_types').array(),
    responseTypes: text('response_types').array(),
    requirePKCE: boolean('require_pkce'),
    dpopBoundAccessTokens: boolean('dpop_bound_access_tokens').default(false),
    referenceId: text('reference_id'),
    metadata: jsonb('metadata'),
  },
  (table) => [index('oauth_clients_user_id_idx').on(table.userId)],
);

/**
 * The key an operator command gives an app it manages (core-app §3.7.4), so the next run finds the same app again.
 * A table of its own, and not a column of the provider's, which holds only what the provider writes
 * (`oauth-schema.test.ts`). A key is a DNS label, and an app has at most one.
 */
export const managedClients = pgTable('managed_clients', {
  key: text('key').primaryKey(),
  clientId: text('client_id')
    .notNull()
    .unique()
    .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
  createdAt: postgresTimestampMs('created_at').notNull(),
});

export const oauthResources = pgTable('oauth_resources', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull().unique(),
  name: text('name').notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes').array(),
  customClaims: jsonb('custom_claims'),
  dpopBoundAccessTokensRequired: boolean('dpop_bound_access_tokens_required').default(false),
  disabled: boolean('disabled').default(false),
  createdAt: date('created_at'),
  updatedAt: date('updated_at'),
  policyVersion: integer('policy_version').default(1),
  metadata: jsonb('metadata'),
});

export const oauthClientResources = pgTable(
  'oauth_client_resources',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResources.identifier, { onDelete: 'cascade' }),
    metadata: jsonb('metadata'),
    createdAt: date('created_at'),
  },
  (table) => [
    uniqueIndex('oauth_client_resources_client_resource_idx').on(table.clientId, table.resourceId),
    index('oauth_client_resources_client_id_idx').on(table.clientId),
    index('oauth_client_resources_resource_id_idx').on(table.resourceId),
  ],
);

export const oauthRefreshTokens = pgTable(
  'oauth_refresh_tokens',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    expiresAt: date('expires_at').notNull(),
    createdAt: date('created_at').notNull(),
    revoked: date('revoked'),
    rotatedAt: date('rotated_at'),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: date('rotation_replay_expires_at'),
    authTime: date('auth_time'),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauth_refresh_tokens_client_id_idx').on(table.clientId),
    index('oauth_refresh_tokens_session_id_idx').on(table.sessionId),
    index('oauth_refresh_tokens_user_id_idx').on(table.userId),
    index('oauth_refresh_tokens_authorization_code_id_idx').on(table.authorizationCodeId),
  ],
);

export const oauthAccessTokens = pgTable(
  'oauth_access_tokens',
  {
    id: text('id').primaryKey(),
    token: text('token').unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    refreshId: text('refresh_id').references(() => oauthRefreshTokens.id, { onDelete: 'cascade' }),
    expiresAt: date('expires_at').notNull(),
    createdAt: date('created_at').notNull(),
    revoked: date('revoked'),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauth_access_tokens_client_id_idx').on(table.clientId),
    index('oauth_access_tokens_session_id_idx').on(table.sessionId),
    index('oauth_access_tokens_user_id_idx').on(table.userId),
    index('oauth_access_tokens_authorization_code_id_idx').on(table.authorizationCodeId),
    index('oauth_access_tokens_refresh_id_idx').on(table.refreshId),
  ],
);

export const oauthConsents = pgTable(
  'oauth_consents',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    scopes: text('scopes').array().notNull(),
    createdAt: date('created_at').notNull(),
    updatedAt: date('updated_at').notNull(),
  },
  (table) => [
    index('oauth_consents_client_id_idx').on(table.clientId),
    index('oauth_consents_user_id_idx').on(table.userId),
  ],
);

export const oauthClientAssertions = pgTable('oauth_client_assertions', {
  id: text('id').primaryKey(),
  expiresAt: date('expires_at').notNull(),
});

/**
 * The key vault (core-app §5.3): what opens a person's keys, which core keeps and can open none of. Records are the JSON of
 * `@sovereignfs/crypto/web` (a wrap, a sealed key, a wrapped pair), stored as text. Every table is deleted with the account, in the
 * transaction that deletes it (`AccountManager`).
 */
export const keyAccounts = pgTable('key_accounts', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  suite: integer('suite').notNull(),
  /** base64url, 32 bytes: the salt of the unlock key, given only to the account's own session. */
  unlockSalt: text('unlock_salt').notNull(),
  /** The account's signing key: its public half, and its private half wrapped by the account key. */
  signingPublic: text('signing_public').notNull(),
  signingPrivate: text('signing_private').notNull(),
  /** 1 once the person confirmed they kept their recovery kit; the kit itself is never kept. */
  kitConfirmed: integer('kit_confirmed').notNull().default(0),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

/** One way into the account key: the password, a passkey (with its PRF input), the kit, or escrow. */
export const keyWraps = pgTable(
  'key_wraps',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    way: text('way').notNull(),
    /** Which one of it: a passkey's credential id, the escrow key's id, or a password wrap's own id. */
    wrapId: text('wrap_id').notNull(),
    record: text('record').notNull(),
    prfSalt: text('prf_salt'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.way, table.wrapId] })],
);

/** A person's keys for one app: the app key wrapped by the account key, the app's two key pairs, and the account's signature. */
export const keyApps = pgTable(
  'key_apps',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    appKey: text('app_key').notNull(),
    identity: text('identity').notNull(),
    signature: text('signature').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientId] })],
);

/**
 * For each session, 32 random bytes that half-open what a browser keeps unlocked (core-app §5.4). Given only to a live session of
 * its own, and gone with it.
 */
export const keySessionSecrets = pgTable('key_session_secrets', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  secret: text('secret').notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

/** Launcher shortcuts (core-app §3.8.1); see the SQLite schema for what each column is. */
export const launcherShortcuts = pgTable(
  'launcher_shortcuts',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    url: text('url').notNull(),
    // An address in a native app's own scheme, opened instead of `url` from an installed core or a phone (RFC 0001 A6).
    appUrl: text('app_url'),
    description: text('description'),
    iconSymbol: text('icon_symbol'),
    iconType: text('icon_type'),
    iconBytes: postgresBytes('icon_bytes'),
    iconSize: integer('icon_size'),
    iconVersion: text('icon_version'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    createdBy: text('created_by'),
  },
  (table) => [index('launcher_shortcuts_owner_idx').on(table.ownerId)],
);

/** Exports being made or waiting to be downloaded (core-app §4.7.3); see the SQLite schema. */
export const exportJobs = pgTable(
  'export_jobs',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    sub: text('sub'),
    sessionId: text('session_id').notNull(),
    state: text('state').notNull(),
    archive: text('archive').notNull(),
    file: text('file'),
    size: bigint('size', { mode: 'number' }),
    requestedAt: bigint('requested_at', { mode: 'number' }).notNull(),
    finishedAt: bigint('finished_at', { mode: 'number' }),
    leaseUntil: bigint('lease_until', { mode: 'number' }),
    failure: text('failure'),
  },
  (table) => [
    index('export_jobs_state_idx').on(table.state),
    index('export_jobs_sub_idx').on(table.sub),
  ],
);

/**
 * Which core sessions an app opened from its own sign-in page (core-app §3.6.7): one row for such a session, deleted with it. `client_id`
 * is the app, `scopes` what its sign-in was given, separated by spaces. Times are milliseconds since the epoch. Written only by
 * `src/direct/sign-in.ts`.
 */
export const directSessions = pgTable(
  'direct_sessions',
  {
    sessionId: text('session_id')
      .primaryKey()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    scopes: text('scopes').notNull(),
    openedAt: bigint('opened_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('direct_sessions_client_idx').on(table.clientId)],
);

/**
 * A direct sign-in waiting for its second step (core-app §3.6.7): good for ten minutes, spent by the right code. `id` is the digest of the
 * continuation the app holds; `two_factor` names better-auth's own challenge and is no use without core's signature; `request` is what
 * the app first asked, as JSON, and holds no password. Written only by `src/direct/sign-in.ts`.
 */
export const directSignIns = pgTable(
  'direct_sign_ins',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    twoFactor: text('two_factor').notNull(),
    request: text('request').notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('direct_sign_ins_expires_idx').on(table.expiresAt)],
);
