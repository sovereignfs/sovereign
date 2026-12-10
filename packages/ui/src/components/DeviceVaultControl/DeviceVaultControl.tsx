'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';
import { ConfirmDialog } from '../ConfirmDialog/ConfirmDialog';
import { FormField } from '../FormField/FormField';
import { Input } from '../Input/Input';
import styles from './DeviceVaultControl.module.css';

/** A passkey that opens the vault, as the control lists it. */
export interface DeviceVaultPasskey {
  id: string;
  name: string;
  /** Milliseconds since 1970. */
  addedAt: number;
  lastUsedAt?: number;
}

/** What shows it is the person: their passphrase, or nothing, to be asked for a passkey. */
export interface DeviceVaultProof {
  passphrase?: string;
}

export interface DeviceVaultControlProps {
  /** The app's name, as people know it. */
  appName: string;
  passkeys: readonly DeviceVaultPasskey[];
  /** This device can make a passkey: "Add a passkey" is offered. */
  passkeyAvailable?: boolean;
  minPassphraseLength?: number;
  /** A change is under way: everything is busy. */
  working?: boolean;
  /** Why the last change did not work, in words, from the app. */
  error?: string | null;
  onAddPasskey: (name: string, proof: DeviceVaultProof) => void;
  onRemovePasskey: (id: string, proof: DeviceVaultProof) => void;
  onChangePassphrase: (next: string, proof: DeviceVaultProof) => void;
  onLockNow: () => void;
  /** Deletes the vault and everything in it. Asked twice: this button, then a confirmation. */
  onErase: () => void;
  className?: string;
}

type Task = { kind: 'add' } | { kind: 'remove'; passkey: DeviceVaultPasskey } | { kind: 'change' };

const characters = (text: string) => [...text.normalize('NFKC')].length;
const day = (ms: number) => new Date(ms).toLocaleDateString();

/**
 * DeviceVaultControl — "Lock on this device", for an app's settings (RFC 0012 §5): the passkeys that open the vault, a new passkey, a
 * new passphrase, locking now and erasing. Each change asks the person to prove it is them again, with the passphrase or, where there is
 * a passkey, with that. Framework-agnostic: the vault and its words of a failure are the app's (`useDeviceVault`).
 */
export function DeviceVaultControl({
  appName,
  passkeys,
  passkeyAvailable = true,
  minPassphraseLength = 14,
  working = false,
  error,
  onAddPasskey,
  onRemovePasskey,
  onChangePassphrase,
  onLockNow,
  onErase,
  className,
}: DeviceVaultControlProps) {
  const [task, setTask] = useState<Task | null>(null);
  const [erasing, setErasing] = useState(false);
  const [name, setName] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [current, setCurrent] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  // When what the person asked for is done (the app stops working and has no error), the form and the confirmation close.
  const wasWorking = useRef(false);
  useEffect(() => {
    if (wasWorking.current && !working && !error) {
      setTask(null);
      setErasing(false);
      setName('');
      setNext('');
      setRepeat('');
      setCurrent('');
    }
    wasWorking.current = working;
  }, [working, error]);

  const open = (to: Task) => {
    setTask(to);
    setProblem(null);
    setName('');
    setNext('');
    setRepeat('');
    setCurrent('');
  };

  const run = (proof: DeviceVaultProof) => {
    if (!task) return;
    if (task.kind === 'change') {
      if (characters(next) < minPassphraseLength) {
        return setProblem(`The new passphrase needs at least ${minPassphraseLength} characters.`);
      }
      if (next !== repeat) return setProblem('The two passphrases don’t match.');
    }
    if (proof.passphrase !== undefined && proof.passphrase === '') {
      return setProblem('Enter your current passphrase to confirm.');
    }
    setProblem(null);
    if (task.kind === 'add') onAddPasskey(name.trim() || 'This device', proof);
    else if (task.kind === 'remove') onRemovePasskey(task.passkey.id, proof);
    else onChangePassphrase(next, proof);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run({ passphrase: current });
  };

  const titles = {
    add: 'Add a passkey',
    remove: 'Remove this passkey',
    change: 'Change the passphrase',
  } as const;
  const shown = problem ?? error;

  return (
    <section
      aria-label="Lock on this device"
      className={[styles.control, className].filter(Boolean).join(' ')}
    >
      <p className={styles.title}>Lock on this device</p>
      <p className={styles.text}>
        What {appName} keeps on this device is encrypted. It opens with a passkey (this device’s
        fingerprint, face or PIN) or your passphrase.
      </p>

      {passkeys.length > 0 ? (
        <ul className={styles.list} aria-label="Passkeys">
          {passkeys.map((passkey) => (
            <li key={passkey.id} className={styles.item}>
              <div>
                <p className={styles.name}>{passkey.name}</p>
                <p className={styles.meta}>
                  Added {day(passkey.addedAt)}
                  {passkey.lastUsedAt === undefined
                    ? ''
                    : ` · Last used ${day(passkey.lastUsedAt)}`}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={working}
                aria-label={`Remove the passkey ${passkey.name}`}
                onClick={() => open({ kind: 'remove', passkey })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.text}>No passkey yet: {appName} opens with your passphrase.</p>
      )}

      {task ? (
        <form className={styles.panel} onSubmit={submit} noValidate>
          <p className={styles.panelTitle}>
            {titles[task.kind]}
            {task.kind === 'remove' ? `: ${task.passkey.name}` : ''}
          </p>
          {task.kind === 'add' ? (
            <FormField label="Name" hint="So you can tell it from another, such as “iPhone”.">
              {(field) => (
                <Input
                  {...field}
                  value={name}
                  maxLength={60}
                  disabled={working}
                  onChange={(event) => setName(event.target.value)}
                />
              )}
            </FormField>
          ) : null}
          {task.kind === 'change' ? (
            <>
              <FormField
                label="New passphrase"
                hint={`At least ${minPassphraseLength} characters. Write it down somewhere safe.`}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="password"
                    autoComplete="new-password"
                    value={next}
                    disabled={working}
                    onChange={(event) => setNext(event.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Repeat the new passphrase">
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
            </>
          ) : null}
          <FormField label="Your current passphrase" hint="To confirm it’s you.">
            {(field) => (
              <Input
                {...field}
                type="password"
                autoComplete="current-password"
                value={current}
                disabled={working}
                onChange={(event) => setCurrent(event.target.value)}
              />
            )}
          </FormField>
          {shown ? (
            <p role="alert" className={styles.error}>
              {shown}
            </p>
          ) : null}
          <div className={styles.actions}>
            <Button type="submit" size="sm" loading={working}>
              {working ? 'Working…' : titles[task.kind]}
            </Button>
            {passkeys.length > 0 && passkeyAvailable ? (
              <Button size="sm" variant="secondary" disabled={working} onClick={() => run({})}>
                Use a passkey instead
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" disabled={working} onClick={() => setTask(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : shown ? (
        <p role="alert" className={styles.error}>
          {shown}
        </p>
      ) : null}

      {task ? null : (
        <div className={styles.actions}>
          {passkeyAvailable ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={working}
              onClick={() => open({ kind: 'add' })}
            >
              Add a passkey
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            disabled={working}
            onClick={() => open({ kind: 'change' })}
          >
            Change passphrase
          </Button>
          <Button size="sm" variant="secondary" disabled={working} onClick={onLockNow}>
            Lock now
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={working}
            onClick={() => setErasing(true)}
          >
            Erase data on this device
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={erasing}
        onClose={() => setErasing(false)}
        title="Erase data on this device?"
        message={`This deletes everything ${appName} keeps on this device, and the lock with it. It can’t be undone. Anything saved elsewhere, such as on a server, isn’t touched.`}
        confirmLabel={working ? 'Erasing…' : 'Erase data'}
        destructive
        pending={working}
        onConfirm={onErase}
        error={erasing ? error : null}
      />
    </section>
  );
}
