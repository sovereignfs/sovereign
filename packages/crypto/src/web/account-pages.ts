/**
 * An account's pages and its key vault, joined (core-app §5.3, §5.4): what a sign-in form, the second step, a password change, the
 * recovery kit, key release and signing out call. For whichever server holds the account, which passes in the calls to itself. Browser
 * only, and only in handlers. Nothing here ever stops what called it: keys that cannot be set up or opened now are set up or opened
 * later, and signing in says nothing about them.
 */
import { releaseToApp, type ReleaseActions, type ReleaseRequest } from './hand-over.js';
import type { KeyStore } from './keystore.js';
import { localPasskeyCeremony } from './passkey-page.js';
import type { WebKey } from './password.js';
import {
  addPasskeyWayIn,
  coverEscrowNow,
  escrowPending,
  finishNewPassword,
  keepKit,
  keptAccountKey,
  kitPending,
  prepareNewPassword,
  unlockWithKit,
  unlockWithPasskey,
  unlockWithPassword,
  type PreparedChange,
} from './unlock.js';

export interface AccountPagesOptions {
  /** The calls to the account's own server. */
  readonly actions: ReleaseActions;
  /** Where this browser keeps the account key. Asked for in a handler, never while a page is drawn on a server. */
  readonly store: () => KeyStore;
  /** What the server's passkeys and passwords are derived with (RFC 0005 §1.1): 32 bytes. */
  readonly instanceId: () => Promise<Uint8Array>;
}

const quietly = async <T>(run: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await run();
  } catch {
    return undefined;
  }
};

export function accountPages({ actions, store, instanceId }: AccountPagesOptions) {
  /** After the server accepted a password and opened a session: set the keys up, or open them, and keep them for this session. */
  const afterPasswordAccepted = (secret: WebKey) =>
    quietly(() => unlockWithPassword(secret, actions, store()));

  /** The password was right but a second step is asked for: the secret waits for it, once. */
  const handOverSecret = (secret: WebKey) => quietly(() => store().handOver(secret));

  /**
   * The second step was passed some other way than the one the password expected (a passkey, which may be
   * another account's): the password's secret is dropped unused.
   */
  const dropHandOver = () => quietly(() => store().dropHandOver());

  /** After the second step: unlock with the secret the password left, if it is there. */
  const afterSecondStep = () =>
    quietly(async () => {
      const secret = await store().takeHandOver();
      return secret ? unlockWithPassword(secret, actions, store()) : undefined;
    });

  /**
   * A sign-in page that loads starts afresh (core-app §5.4): a hand-over nobody took is dropped, and when there is no session, what this
   * browser kept is forgotten. It opens nothing without the session's secret, which went with the session; a page that finds none
   * deletes it. Someone signed in who is asked to sign in again (an app's `prompt=login`) keeps theirs.
   */
  const startAfresh = () =>
    quietly(async () => {
      const kept = store();
      await kept.dropHandOver();
      if (!(await kept.holds())) return;
      // With no session the action says no (it requires one), and any failure counts the same: there is no secret to keep the key with.
      const secret = await actions.sessionSecret().catch(() => undefined);
      if (!secret?.ok || !secret.value) await kept.forget();
    });

  /** Before a password change: the new password's way in, beside the old ones. */
  const beforePasswordChange = (current: WebKey, next: WebKey) =>
    quietly(() => prepareNewPassword(current, next, actions));

  /** After it: the old ways in go if it was accepted, the new one if not. */
  const afterPasswordChange = (prepared: PreparedChange | undefined, accepted: boolean) =>
    prepared
      ? quietly(() => finishNewPassword(prepared, accepted, actions))
      : Promise.resolve(undefined);

  /** Signing out: this browser forgets what it kept. */
  const forgetKeys = () => quietly(() => store().forget());

  /** After signing in with a passkey that answered the PRF extension: open the keys with its way in, if it has one (core-app §5.5). */
  const afterPasskeyAccepted = (credentialId: string, output: Uint8Array) =>
    quietly(() => unlockWithPasskey(credentialId, output, actions, store()));

  /** Whether this browser holds the person's keys open for this session. */
  const isUnlocked = async (): Promise<boolean> =>
    (await quietly(async () => {
      const key = await keptAccountKey(actions, store());
      key?.fill(0);
      return key !== undefined;
    })) ?? false;

  /** A passkey just added answered the extension: give it its way in, while this browser is unlocked. */
  const givePasskeyWayIn = (credentialId: string, output: Uint8Array) =>
    quietly(() => addPasskeyWayIn(credentialId, output, actions, store()));

  /**
   * Lets a passkey the person already has unlock: a ceremony with that passkey alone, whose answer is sent nowhere, then its way in.
   * `true` once it unlocks.
   */
  const letPasskeyUnlock = async (rpId: string, credentialId: string): Promise<boolean> =>
    (await quietly(async () => {
      const answer = await localPasskeyCeremony(rpId, await instanceId(), [credentialId]);
      return answer?.credentialId === credentialId
        ? addPasskeyWayIn(credentialId, answer.output, actions, store())
        : false;
    })) ?? false;

  /** Unlocks a browser already signed in with any passkey that unlocks: a ceremony whose answer is sent nowhere (core-app §5.5). */
  const unlockWithAnyPasskey = async (rpId: string): Promise<boolean> =>
    (await quietly(async () => {
      const answer = await localPasskeyCeremony(rpId, await instanceId());
      if (!answer) return false;
      return (
        (await unlockWithPasskey(answer.credentialId, answer.output, actions, store())) ===
        'unlocked'
      );
    })) ?? false;

  /** Unlocks a browser already signed in with the password, asked for again (core-app §5.3). */
  const unlockWithPasswordAgain = async (secret: WebKey): Promise<boolean> =>
    (await quietly(async () => {
      const result = await unlockWithPassword(secret, actions, store());
      return result === 'unlocked' || result === 'set-up';
    })) ?? false;

  /** Releases an app's key to the page that asked (core-app §5.7). */
  const releaseKey = async (target: ReleaseRequest) =>
    (await quietly(() => releaseToApp(target, actions, store()))) ?? 'failed';

  /** Whether the person has still to keep their recovery kit. */
  const isKitPending = async () => (await quietly(() => kitPending(actions))) ?? false;

  /** Whether the kit is to be kept now: still to be kept, with this browser holding the keys open, as keeping it needs. */
  const isKitDue = async () => (await isKitPending()) && (await isUnlocked());

  /** The kit was kept: give it its way in. */
  const kitKept = async (kit: Uint8Array) =>
    (await quietly(() => keepKit(kit, actions, store()))) ?? false;

  /** Unlocks with the recovery kit, and gives the password the person signed in with its way in again (core-app §5.3). */
  const unlockWithKitTyped = async (typed: string, password: WebKey) =>
    (await quietly(() => unlockWithKit(typed, password, actions, store()))) ?? 'locked';

  /** Whether the person is to be told escrow is on before their data is covered by it (core-app §5.8). */
  const isEscrowPending = async () => (await quietly(() => escrowPending(actions))) ?? false;

  /**
   * Whether the instance's owner turned on recovery (core-app §5.8), covered or not: the recovery kit then says it is not the only way
   * back (§5.3). `false` when it cannot be read, which shows the kit's words without escrow; the escrow notice that follows still tells.
   */
  const isEscrowOn = async () =>
    (await quietly(async () => {
      const read = await actions.read();
      return read.ok && read.value.escrow !== undefined;
    })) ?? false;

  /** The person was told: add the escrow way in. */
  const escrowAccepted = async () =>
    (await quietly(() => coverEscrowNow(actions, store()))) ?? false;

  return {
    afterPasswordAccepted,
    handOverSecret,
    dropHandOver,
    afterSecondStep,
    startAfresh,
    beforePasswordChange,
    afterPasswordChange,
    forgetKeys,
    afterPasskeyAccepted,
    isUnlocked,
    givePasskeyWayIn,
    letPasskeyUnlock,
    unlockWithAnyPasskey,
    unlockWithPasswordAgain,
    releaseKey,
    isKitPending,
    isKitDue,
    kitKept,
    unlockWithKitTyped,
    isEscrowPending,
    isEscrowOn,
    escrowAccepted,
  };
}
