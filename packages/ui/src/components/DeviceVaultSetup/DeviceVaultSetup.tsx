'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';
import { Checkbox } from '../Checkbox/Checkbox';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import styles from './DeviceVaultSetup.module.css';

export interface DeviceVaultSetupProps {
  /** The app's name, as people know it. */
  appName: string;
  /** This device can make a passkey (a fingerprint, a face or the device's PIN): offered, and on by default. */
  passkeyAvailable?: boolean;
  /** The fewest characters a passphrase may have. Fourteen, as `@sovereignfs/pwa/device-vault` asks. */
  minPassphraseLength?: number;
  /** Setting up is under way: the form is busy. */
  working?: boolean;
  /** Why setting up did not work, in words, from the app. */
  error?: string | null;
  onCreate: (input: { passphrase: string; withPasskey: boolean }) => void;
  className?: string;
}

/** Characters as people count them, after the same normalising the vault applies. */
const characters = (text: string) => [...text.normalize('NFKC')].length;

/**
 * DeviceVaultSetup — "Lock {app} on this device" (RFC 0012 §5): the passphrase that is the way back in, and whether to also open with
 * this device's passkey. It takes the person's input and calls `onCreate`; the vault, WebAuthn and the words of a failure are the app's
 * (`useDeviceVault` in `@sovereignfs/pwa/client`). Framework-agnostic.
 */
export function DeviceVaultSetup({
  appName,
  passkeyAvailable = true,
  minPassphraseLength = 14,
  working = false,
  error,
  onCreate,
  className,
}: DeviceVaultSetupProps) {
  const [passphrase, setPassphrase] = useState('');
  const [repeat, setRepeat] = useState('');
  const [withPasskey, setWithPasskey] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const alertId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (characters(passphrase) < minPassphraseLength) {
      setProblem(`The passphrase needs at least ${minPassphraseLength} characters.`);
    } else if (passphrase !== repeat) {
      setProblem('The two passphrases don’t match.');
    } else {
      setProblem(null);
      onCreate({ passphrase, withPasskey: passkeyAvailable && withPasskey });
    }
  };

  const shown = problem ?? error;

  return (
    <section
      aria-label={`Lock ${appName} on this device`}
      className={[styles.setup, className].filter(Boolean).join(' ')}
    >
      <h2 className={styles.title}>Lock {appName} on this device</h2>
      <p className={styles.text}>
        What {appName} keeps on this device will be encrypted, and opened only with your passphrase
        {passkeyAvailable ? ' or this device’s fingerprint, face or PIN' : ''}. If you lose both,
        what is kept on this device can’t be recovered.
      </p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <FormField
          label="Passphrase"
          hint={`At least ${minPassphraseLength} characters. Write it down somewhere safe.`}
        >
          {(field) => (
            <Input
              {...field}
              type="password"
              autoComplete="new-password"
              value={passphrase}
              disabled={working}
              aria-describedby={
                [field['aria-describedby'], shown ? alertId : undefined]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              onChange={(event) => setPassphrase(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Repeat the passphrase">
          {(field) => (
            <Input
              {...field}
              type="password"
              autoComplete="new-password"
              value={repeat}
              disabled={working}
              onChange={(event) => setRepeat(event.target.value)}
            />
          )}
        </FormField>
        {passkeyAvailable ? (
          <Checkbox
            label="Also open with this device’s fingerprint, face or PIN"
            checked={withPasskey}
            disabled={working}
            onChange={setWithPasskey}
          />
        ) : null}
        {shown ? (
          <p id={alertId} role="alert" className={styles.error}>
            {shown}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button type="submit" loading={working}>
            {working ? 'Setting up…' : 'Lock on this device'}
          </Button>
        </div>
      </form>
    </section>
  );
}
