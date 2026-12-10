'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import styles from './DeviceVaultUnlock.module.css';

export interface DeviceVaultUnlockProps {
  /** The app's name, as people know it. */
  appName: string;
  /** The vault has a passkey and this device can use it: "Unlock" is the main button. With none, only the passphrase is asked. */
  passkeyAvailable: boolean;
  /** Opening is under way: the buttons are busy. */
  working?: boolean;
  /** Why opening did not work, in words, from the app. */
  error?: string | null;
  /** Called from the person's tap: a browser asks for a passkey only after one. */
  onUnlockWithPasskey: () => void;
  onUnlockWithPassphrase: (passphrase: string) => void;
  className?: string;
}

/**
 * DeviceVaultUnlock — "{app} is locked" (RFC 0012 §5): an Unlock button for the passkey, and "Use your passphrase". It is a button
 * because the browser lets a page ask for a passkey only after a tap. The vault itself is the app's (`DeviceVaultGate`).
 */
export function DeviceVaultUnlock({
  appName,
  passkeyAvailable,
  working = false,
  error,
  onUnlockWithPasskey,
  onUnlockWithPassphrase,
  className,
}: DeviceVaultUnlockProps) {
  const [showPassphrase, setShowPassphrase] = useState(!passkeyAvailable);
  const [passphrase, setPassphrase] = useState('');
  const alertId = useId();
  const withPassphrase = showPassphrase || !passkeyAvailable;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (passphrase) onUnlockWithPassphrase(passphrase);
  };

  const errorText = error ? (
    <p id={alertId} role="alert" className={styles.error}>
      {error}
    </p>
  ) : null;

  return (
    <section
      aria-label={`${appName} is locked`}
      className={[styles.unlock, className].filter(Boolean).join(' ')}
    >
      <h2 className={styles.title}>{appName} is locked</h2>
      {withPassphrase ? (
        <form className={styles.form} onSubmit={submit} noValidate>
          <FormField label="Passphrase">
            {(field) => (
              <Input
                {...field}
                type="password"
                autoComplete="current-password"
                value={passphrase}
                disabled={working}
                aria-describedby={error ? alertId : undefined}
                onChange={(event) => setPassphrase(event.target.value)}
              />
            )}
          </FormField>
          {errorText}
          <div className={styles.actions}>
            <Button type="submit" loading={working} disabled={!passphrase}>
              {working ? 'Unlocking…' : 'Unlock'}
            </Button>
            {passkeyAvailable ? (
              <Button variant="ghost" disabled={working} onClick={() => setShowPassphrase(false)}>
                Use your passkey
              </Button>
            ) : null}
          </div>
        </form>
      ) : (
        <>
          <p className={styles.text}>Use this device’s fingerprint, face or PIN to open it.</p>
          {errorText}
          <div className={styles.actions}>
            <Button loading={working} onClick={onUnlockWithPasskey}>
              {working ? 'Unlocking…' : 'Unlock'}
            </Button>
            <Button variant="ghost" disabled={working} onClick={() => setShowPassphrase(true)}>
              Use your passphrase
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
