import type { Database } from '@sovereignfs/database';
import { ApiError, invalidRequest } from '../api/errors';
import type { Principal } from '../api/token';
import { parseMetadata } from '../oauth/client-metadata';
import { NAMES } from '../oauth/schema-names';
import { KeyVault, VaultError, type VaultAccount, type VaultWayIn } from '../keys/vault';
import { text } from './sign-in';

/** How long after a direct sign-in the app's page may open the person's keys (core-app §5.7). */
export const VAULT_OPEN_MS = 5 * 60_000;

type SignsIn =
  | { way: 'password'; id: string; record: string }
  | { way: 'passkey'; id: string; record: string; prfSalt: string };

/** A way in that a person signs in with, as the app's page is given it; the kit and escrow are none. */
function signsIn({ way, id, record, prfSalt }: VaultWayIn): SignsIn[] {
  if (way === 'password') return [{ way, id, record }];
  return way === 'passkey' && prfSalt ? [{ way, id, record, prfSalt }] : [];
}

/** The records an app's page opens the person's key for the app with. Core opens none of them. */
export type DirectVaultView = {
  sub: string;
  account: VaultAccount | null;
  /** The ways a person signs in with: the password's, and those of the passkeys that unlock. */
  waysIn: SignsIn[];
  /** The recovery kit's way in, for someone whose password no longer opens the keys. It opens nothing without the kit. */
  kit: string | null;
  /** This app's keys, once the person has opened it. */
  app: { appKey: string; identity: string; signature: string } | null;
};

/**
 * The person's key vault, for the page of an app they have just signed in to directly (core-app §5.7, RFC 0014 §4). The token names the
 * person, the app and the session; a request names none of them. It adds what is missing, and replaces
 * no way in but the password's, for someone who opened the keys with their recovery kit.
 */
export class DirectVault {
  readonly #database: Database;
  readonly #vault: KeyVault;
  readonly #now: () => number;

  constructor(database: Database, now: () => number = Date.now) {
    this.#database = database;
    this.#vault = new KeyVault(database, now);
    this.#now = now;
  }

  /**
   * Refuses every token but one of a session this app opened directly, less than five minutes ago: one kept for later opens nothing. An
   * app the operator has since taken the setting from is refused too (it goes with the app's trust, which the registry sees to).
   */
  async #mayOpen(who: Principal): Promise<void> {
    const { rows } = who.sessionId
      ? await this.#database.run(
          `select d.opened_at, a.${NAMES.client.metadata} as metadata from direct_sessions d
            join sessions s on s.id = d.session_id
            join ${NAMES.clients} a on a.${NAMES.client.clientId} = d.client_id
            where d.session_id = ? and d.client_id = ? and s.user_id = ?`,
          [who.sessionId, who.clientId, who.userId],
        )
      : { rows: [] };
    const allowed = parseMetadata(rows[0]?.metadata).directSignIn === true;
    if (!rows[0] || !allowed || this.#now() - Number(rows[0].opened_at) >= VAULT_OPEN_MS) {
      throw new ApiError(
        403,
        'sign_in_again',
        'The keys open only just after signing in from the app’s own page.',
      );
    }
  }

  async read(who: Principal): Promise<DirectVaultView> {
    await this.#mayOpen(who);
    const { account, waysIn } = await this.#vault.read(who.userId);
    const app = await this.#vault.app(who.userId, who.clientId);
    return {
      sub: who.userId,
      account: account ?? null,
      waysIn: waysIn.flatMap(signsIn),
      kit: waysIn.find((wayIn) => wayIn.way === 'kit')?.record ?? null,
      app: app ? { appKey: app.appKey, identity: app.identity, signature: app.signature } : null,
    };
  }

  /** Sets the vault up with the password's way in, for a person who has none. */
  async setUp(who: Principal, body: Record<string, unknown>): Promise<void> {
    await this.#mayOpen(who);
    const account = part(body, 'account', [
      'suite',
      'unlockSalt',
      'signingPublic',
      'signingPrivate',
    ]);
    const password = part(body, 'password', ['id', 'record']);
    await stored(() =>
      this.#vault.setUp(
        who.userId,
        {
          suite: Number(account.suite),
          unlockSalt: String(account.unlockSalt),
          signingPublic: String(account.signingPublic),
          signingPrivate: String(account.signingPrivate),
        },
        [{ way: 'password', id: text(password, 'id', 1, 255), record: String(password.record) }],
      ),
    );
  }

  /** Stores the recovery kit's way in once the person says they kept it. A kit already kept stays the one that works. */
  async keepKit(who: Principal, body: Record<string, unknown>): Promise<void> {
    await this.#mayOpen(who);
    await stored(() => this.#vault.confirmFirstKit(who.userId, String(body.record)));
  }

  /**
   * Puts the password's way in again after a reset, for a page that opened the account key with the recovery kit: it takes the place of the
   * ways the old passwords left. Refused where no kit is kept, so whatever a page sends, the kit still opens everything.
   */
  async replacePassword(who: Principal, body: Record<string, unknown>): Promise<void> {
    await this.#mayOpen(who);
    const id = text(body, 'id', 1, 255);
    const { account, waysIn } = await this.#vault.read(who.userId);
    if (!account?.kitConfirmed || !waysIn.some((wayIn) => wayIn.way === 'kit')) {
      throw new ApiError(409, 'conflict', 'There is no recovery kit to have opened these keys.');
    }
    await stored(() =>
      this.#vault.putWayIn(who.userId, { way: 'password', id, record: String(body.record) }),
    );
    for (const wayIn of waysIn) {
      if (wayIn.way === 'password' && wayIn.id !== id)
        await this.#vault.removeWayIn(who.userId, 'password', wayIn.id);
    }
  }

  /** Stores the person's keys for this app, the first time they open it. */
  async putApp(who: Principal, body: Record<string, unknown>): Promise<void> {
    await this.#mayOpen(who);
    await stored(() =>
      this.#vault.putApp(who.userId, {
        clientId: who.clientId,
        appKey: String(body.appKey),
        identity: String(body.identity),
        signature: String(body.signature),
      }),
    );
  }
}

function part(
  body: Record<string, unknown>,
  field: string,
  allowed: readonly string[],
): Record<string, unknown> {
  const value = body[field];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidRequest(`${field} must be an object.`);
  }
  const extra = Object.keys(value).filter((key) => !allowed.includes(key));
  if (extra.length > 0) throw invalidRequest(`${field} has no ${extra.join(', ')}.`);
  return value as Record<string, unknown>;
}

async function stored(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof VaultError)) throw error;
    throw error.code === 'invalid'
      ? invalidRequest(error.message)
      : new ApiError(409, 'conflict', error.message);
  }
}
