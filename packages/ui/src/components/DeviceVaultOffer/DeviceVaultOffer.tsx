'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import styles from './DeviceVaultOffer.module.css';

export interface DeviceVaultOfferProps {
  /** The app's name, as people know it. */
  appName: string;
  /**
   * Why a passkey was not added just now, in words, from the app: shown above the offer, so the person is told at the moment it
   * matters. Not an error of the form below.
   */
  notice?: string | null;
  /** Adding is under way: the buttons are busy. */
  working?: boolean;
  /** Why adding did not work, in words, from the app. */
  error?: string | null;
  /** The passphrase is asked for again: a passkey is a way back in that outlasts the lock, so it is added only with proof. */
  onAdd: (passphrase: string) => void;
  /** The person goes on without one. */
  onSkip: () => void;
  className?: string;
}

/**
 * DeviceVaultOffer — "Open {app} with this device next time?" (RFC 0012 §3): shown once a vault with no passkey is open, after the
 * passphrase opened it, or after a passkey could not be added. It asks for the passphrase once more and adds nothing without it. The
 * vault itself is the app's (`DeviceVaultGate`).
 */
export function DeviceVaultOffer({
  appName,
  notice,
  working = false,
  error,
  onAdd,
  onSkip,
  className,
}: DeviceVaultOfferProps) {
  const [passphrase, setPassphrase] = useState('');
  const alertId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (passphrase) onAdd(passphrase);
  };

  return (
    <section
      aria-label={`Open ${appName} with this device`}
      className={[styles.offer, className].filter(Boolean).join(' ')}
    >
      <h2 className={styles.title}>Open {appName} with this device next time?</h2>
      {notice ? (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      ) : null}
      <p className={styles.text}>
        Use this device’s fingerprint, face or PIN instead of typing the passphrase. The passphrase
        still works.
      </p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <FormField label="Your passphrase, once more">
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
        {error ? (
          <p id={alertId} role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button type="submit" loading={working} disabled={!passphrase}>
            {working ? 'Adding…' : 'Add a passkey'}
          </Button>
          <Button variant="ghost" disabled={working} onClick={onSkip}>
            Not now
          </Button>
        </div>
      </form>
    </section>
  );
}
