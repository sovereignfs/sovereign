import {
  accountPages,
  indexedDbBackend,
  KeyStore,
  type ReleaseActions,
} from '@sovereignfs/crypto/web';
import {
  confirmKitAction,
  putAppKeysAction,
  putWayInAction,
  readAppKeysAction,
  readVaultAction,
  removeWayInAction,
  sessionSecretAction,
  setUpVaultAction,
} from '../../app/keys/actions';
import { readInstanceId } from '../auth/derive';

/**
 * Core's pages and the key vault, joined (core-app §5.3, §5.4): `@sovereignfs/crypto`'s `accountPages` over core's server actions. What
 * each of them does is said there. Browser only, and only in handlers.
 */

let store: KeyStore | undefined;
const keyStore = () => (store ??= new KeyStore(indexedDbBackend('sovereign-keys')));

const actions: ReleaseActions = {
  read: () => readVaultAction(),
  setUp: (account, waysIn) => setUpVaultAction(account, waysIn),
  putWayIn: (wayIn) => putWayInAction(wayIn),
  removeWayIn: (way, id) => removeWayInAction(way, id),
  sessionSecret: () => sessionSecretAction(),
  readApp: (clientId) => readAppKeysAction(clientId),
  putApp: (app) => putAppKeysAction(app),
  confirmKit: (record) => confirmKitAction(record),
};

export const {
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
} = accountPages({ actions, store: keyStore, instanceId: readInstanceId });
