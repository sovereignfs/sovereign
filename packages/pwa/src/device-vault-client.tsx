'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DeviceVaultControl,
  DeviceVaultOffer,
  DeviceVaultSetup,
  DeviceVaultUnlock,
  type DeviceVaultProof,
} from '@sovereignfs/ui';
import {
  deviceVault,
  DeviceVaultError,
  MIN_PASSPHRASE_LENGTH,
  type DeviceVault,
  type DeviceVaultOptions,
  type PasskeyInfo,
} from './device-vault/index.js';

/**
 * What a page can say about its vault (RFC 0012 §4):
 * - `checking`: not known yet (the server, and the first render). Nothing is shown.
 * - `unsupported`: this browser can't keep an encrypted store (no WebCrypto, or no IndexedDB, or not a secure context).
 * - `none`: this device has no vault for the app yet. `locked`: it has one, shut. `unlocked`: open.
 */
export type DeviceVaultState = 'checking' | 'unsupported' | 'none' | 'locked' | 'unlocked';

export interface UseDeviceVault {
  /** The vault itself, for `put`, `get`, `delete` and `keys` once `state` is `unlocked`. */
  vault: DeviceVault;
  state: DeviceVaultState;
  /** This device can make a passkey: setup offers one and the control can add one. */
  passkeyAvailable: boolean;
  /** The vault has a passkey, so unlocking by passkey is possible. */
  hasPasskey: boolean;
  passkeys: PasskeyInfo[];
  /** A call is under way. */
  working: boolean;
  /** Why the last call did not work, in words a person can read. Cleared by the next call. */
  error: string | null;
  /**
   * Set once the vault is open with no passkey, after the passphrase opened it or a passkey could not be added: the person is to be
   * offered one (`DeviceVaultGate` does). `reason` says why a passkey was not added just now. Cleared by `dismissOffer`, by adding a
   * passkey and by locking.
   */
  offer: { reason?: string } | null;
  dismissOffer(): void;
  create(passphrase: string, withPasskey: boolean): Promise<void>;
  /** Needs a tap: call it from a click. */
  unlock(): Promise<void>;
  unlockWithPassphrase(passphrase: string): Promise<void>;
  lock(): void;
  addPasskey(label: string, proof?: DeviceVaultProof): Promise<void>;
  removePasskey(credentialId: string, proof?: DeviceVaultProof): Promise<void>;
  changePassphrase(next: string, proof?: DeviceVaultProof): Promise<void>;
  /** Deletes the vault and everything in it. */
  erase(): Promise<void>;
}

const WORDS_FOR_THE_UNEXPECTED = 'That didn’t work. Try again.';

/** The vault's own messages are plain and carry no secret; anything else is not shown, whatever it says. */
const wordsFor = (error: unknown) =>
  error instanceof DeviceVaultError ? error.message : WORDS_FOR_THE_UNEXPECTED;

const supported = (options: DeviceVaultOptions) =>
  typeof crypto !== 'undefined' &&
  !!crypto.subtle &&
  (options.storage !== undefined || typeof indexedDB !== 'undefined');

/**
 * The state of an app's device vault and what a person can do to it, for a page (RFC 0012 §4). It reads no browser global until the
 * page has mounted, so the server and the first render say `checking`. Opening the vault asks for a passkey, which a browser allows
 * only after a tap: call `unlock` from a click. Leaving the page locks the vault.
 */
export function useDeviceVault(options: DeviceVaultOptions): UseDeviceVault {
  // Made once. `deviceVault` reads nothing from the page until a method is called.
  const [vault] = useState(() => deviceVault(options));
  const [state, setState] = useState<DeviceVaultState>('checking');
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ reason?: string } | null>(null);
  const mounted = useRef(false);
  // While a call that opens the vault decides what to offer, the page is told the vault is open only when it has: the children never
  // show for a moment before the offer does.
  const holdOpen = useRef(false);

  const refresh = useCallback(async () => {
    const found = await vault.listPasskeys().catch(() => []);
    if (mounted.current) setPasskeys(found);
  }, [vault]);

  useEffect(() => {
    mounted.current = true;
    const stops = [
      vault.on('unlocked', () => {
        if (!mounted.current || holdOpen.current) return;
        setState('unlocked');
        void refresh();
      }),
      vault.on('locked', () => {
        if (!mounted.current) return;
        setOffer(null);
        setError(null);
        setState('locked');
      }),
    ];
    void (async () => {
      if (!supported(options)) {
        if (mounted.current) setState('unsupported');
        return;
      }
      try {
        const [capabilities, exists] = await Promise.all([vault.capabilities(), vault.exists()]);
        if (!mounted.current) return;
        setPasskeyAvailable(capabilities.webauthn && capabilities.platformAuthenticator);
        setState((now) => (now === 'unlocked' ? now : exists ? 'locked' : 'none'));
        await refresh();
      } catch {
        if (mounted.current) setState('unsupported');
      }
    })();
    return () => {
      mounted.current = false;
      for (const stop of stops) stop();
      // The key is in this page's memory only: a page that is gone has no use for it.
      vault.lock();
    };
    // `options` is read once, with the vault: a vault does not change identity mid-page.
  }, [vault, refresh]);

  const run = useCallback(async (job: () => Promise<void>) => {
    setWorking(true);
    setError(null);
    try {
      await job();
    } catch (cause) {
      if (mounted.current) setError(wordsFor(cause));
    } finally {
      if (mounted.current) setWorking(false);
    }
  }, []);

  return useMemo<UseDeviceVault>(
    () => ({
      vault,
      state,
      passkeyAvailable,
      hasPasskey: passkeys.length > 0,
      passkeys,
      working,
      error,
      offer,
      dismissOffer: () => {
        setOffer(null);
        setError(null);
      },
      create: (passphrase, withPasskey) =>
        run(async () => {
          holdOpen.current = true;
          try {
            const result = await vault.create({
              passphrase,
              ...(withPasskey ? { passkey: { label: 'This device' } } : {}),
            });
            if (!mounted.current) return;
            // The vault exists and is open with the passphrase; only the passkey is missing. The person is told why, as the
            // vault opens, and offered another try.
            if (result.passkeyError) {
              setOffer({
                reason: `Locked with your passphrase, but the passkey wasn’t added. ${result.passkeyError.message}`,
              });
            }
            await refresh();
            if (vault.isUnlocked()) setState('unlocked');
          } finally {
            holdOpen.current = false;
          }
        }),
      unlock: () => run(() => vault.unlock()),
      unlockWithPassphrase: (passphrase) =>
        run(async () => {
          holdOpen.current = true;
          try {
            await vault.unlockWithPassphrase(passphrase);
            const found = await vault.listPasskeys().catch(() => []);
            if (!mounted.current) return;
            setPasskeys(found);
            // A vault opened by its passphrase that has no passkey is offered one, on a device that can make one.
            if (found.length === 0 && passkeyAvailable) setOffer({});
            if (vault.isUnlocked()) setState('unlocked');
          } finally {
            holdOpen.current = false;
          }
        }),
      lock: () => vault.lock(),
      addPasskey: (label, proof) =>
        run(async () => {
          await vault.addPasskey(label, proof);
          if (mounted.current) setOffer(null);
          await refresh();
        }),
      removePasskey: (id, proof) =>
        run(async () => {
          await vault.removePasskey(id, proof);
          await refresh();
        }),
      changePassphrase: (next, proof) => run(() => vault.changePassphrase(next, proof)),
      erase: () =>
        run(async () => {
          await vault.destroy();
          if (mounted.current) {
            setPasskeys([]);
            setState('none');
          }
        }),
    }),
    [vault, state, passkeyAvailable, passkeys, working, error, offer, run, refresh],
  );
}

const DeviceVaultContext = createContext<UseDeviceVault | null>(null);

/** The vault of the nearest `DeviceVaultGate`: for what its children do with it (`put`, `get`, locking). */
export function useDeviceVaultContext(): UseDeviceVault {
  const found = useContext(DeviceVaultContext);
  if (!found) throw new Error('useDeviceVaultContext is used inside a DeviceVaultGate.');
  return found;
}

export interface DeviceVaultGateProps extends DeviceVaultOptions {
  children: ReactNode;
  /**
   * Shown where this browser can't keep an encrypted store. By default a sentence that says so, and none of the children: an app that
   * would rather go on without the lock gives its children here.
   */
  unsupported?: ReactNode;
  /**
   * Ask for the passkey once, as soon as the page opens and finds the vault locked, and say nothing if the browser refuses (it asks for
   * a tap, and Safari can't be relied on to allow it without one). A later lock, one the person asked for or an idle one, is not
   * followed by another ask. The Unlock button is always there. Off by default.
   */
  tryPasskeyFirst?: boolean;
}

/**
 * DeviceVaultGate — puts setup or unlock in front of an app's pages until the vault is open, and takes the children away again
 * when it locks, so nothing of what they show outlasts the lock (RFC 0012 §4). Put it in the root layout: the key lives in the
 * page's memory, so a page that loads a whole new document asks again. Inside it `useDeviceVaultContext()` is the open vault.
 */
export function DeviceVaultGate({
  children,
  unsupported,
  tryPasskeyFirst = false,
  ...options
}: DeviceVaultGateProps) {
  const device = useDeviceVault(options);
  const { state, hasPasskey, passkeyAvailable, vault } = device;

  // Once for each time the page is opened, and only for a vault that has a passkey to ask for: a lock the person asked for (Lock now),
  // or that came from being left alone, is not followed by a passkey sheet nobody asked for.
  const tried = useRef(false);
  useEffect(() => {
    if (state !== 'locked') return;
    if (!tryPasskeyFirst || !hasPasskey || !passkeyAvailable || tried.current) return;
    tried.current = true;
    vault.unlock().catch(() => undefined);
  }, [state, tryPasskeyFirst, hasPasskey, passkeyAvailable, vault]);

  let content: ReactNode = null;
  if (state === 'unsupported') {
    content = unsupported ?? (
      <p role="status">This browser can’t lock {options.appName} on this device.</p>
    );
  } else if (state === 'none') {
    content = (
      <DeviceVaultSetup
        appName={options.appName}
        passkeyAvailable={passkeyAvailable}
        minPassphraseLength={MIN_PASSPHRASE_LENGTH}
        working={device.working}
        error={device.error}
        onCreate={({ passphrase, withPasskey }) => void device.create(passphrase, withPasskey)}
      />
    );
  } else if (state === 'locked') {
    content = (
      <DeviceVaultUnlock
        appName={options.appName}
        passkeyAvailable={hasPasskey && passkeyAvailable}
        working={device.working}
        error={device.error}
        onUnlockWithPasskey={() => void device.unlock()}
        onUnlockWithPassphrase={(passphrase) => void device.unlockWithPassphrase(passphrase)}
      />
    );
  } else if (state === 'unlocked') {
    content = device.offer ? (
      <DeviceVaultOffer
        appName={options.appName}
        notice={device.offer.reason ?? null}
        working={device.working}
        error={device.error}
        onAdd={(passphrase) => void device.addPasskey('This device', { passphrase })}
        onSkip={device.dismissOffer}
      />
    ) : (
      children
    );
  }

  return <DeviceVaultContext value={device}>{content}</DeviceVaultContext>;
}

export interface DeviceVaultSettingsProps {
  appName: string;
  className?: string;
}

/**
 * DeviceVaultSettings — "Lock on this device" for an app's settings page: `DeviceVaultControl` wired to the nearest
 * `DeviceVaultGate`'s vault. Renders nothing until the vault is open.
 */
export function DeviceVaultSettings({ appName, className }: DeviceVaultSettingsProps) {
  const device = useDeviceVaultContext();
  if (device.state !== 'unlocked') return null;
  return (
    <DeviceVaultControl
      appName={appName}
      {...(className === undefined ? {} : { className })}
      passkeys={device.passkeys.map((one) => ({
        id: one.credentialId,
        name: one.label,
        addedAt: one.createdAt,
        ...(one.lastUsedAt === undefined ? {} : { lastUsedAt: one.lastUsedAt }),
      }))}
      passkeyAvailable={device.passkeyAvailable}
      minPassphraseLength={MIN_PASSPHRASE_LENGTH}
      working={device.working}
      error={device.error}
      onAddPasskey={(name, proof) => void device.addPasskey(name, proof)}
      onRemovePasskey={(id, proof) => void device.removePasskey(id, proof)}
      onChangePassphrase={(next, proof) => void device.changePassphrase(next, proof)}
      onLockNow={device.lock}
      onErase={() => void device.erase()}
    />
  );
}
