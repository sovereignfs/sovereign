'use client';

import { useState, type ReactNode } from 'react';
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthForm,
  AuthNotice,
  Input,
  RecoveryKit,
} from '@sovereignfs/ui';
import { directVault, type KitToKeep } from '@sovereignfs/sdk/local-vault';
import type { PasskeyKeys } from '@sovereignfs/auth/client';
import { directClient, type deriveForCore } from './sign-in-client';

type Secret = Awaited<ReturnType<typeof deriveForCore>>['secret'];

export type DirectlySignedIn = {
  /** The password's secret, in this page's memory only. */
  secret: Secret;
  clientId: string;
  instance: string;
  done: () => void;
};

/**
 * Opens the person's key for this app on this page (sdk §9.10), so the notes open with no visit to core. It shows the recovery kit until
 * they have kept one, and asks for it after a reset, when the password no longer opens the keys. When the keys stay locked the sign-in
 * still stands: the notes offer to unlock on core's page, as they always do.
 */
export async function afterDirectSignIn(signedIn: DirectlySignedIn): Promise<ReactNode> {
  const opened = await directVault({ clientId: signedIn.clientId }).afterSignIn(signedIn.secret);
  if (opened.state === 'needs-kit') return <OpenWithKit {...signedIn} />;
  if (opened.state !== 'open' || !opened.kit) return undefined;
  return <KeepKit kit={opened.kit} instance={signedIn.instance} done={signedIn.done} />;
}

/**
 * A passkey's part in opening the keys: the same touch opens them, if the person let that passkey unlock on core's Security page. When it
 * does not, the notes offer to unlock on core's page.
 */
export const passkeyKeys = (clientId: string): PasskeyKeys =>
  directVault({ clientId }).passkeys(directClient.readSalt, () => undefined);

/** The new password's way into the keys, for a change of password (sdk §9.10). */
export const newPasswordWayIn = (clientId: string) => directVault({ clientId }).wayInFor;

function KeepKit({ kit, instance, done }: { kit: KitToKeep; instance: string; done: () => void }) {
  return (
    <RecoveryKit
      kit={kit.text}
      instanceName={instance}
      // Not kept (it took longer than core waits): it is shown again at the next sign-in.
      onContinue={() => void kit.keep().finally(done)}
    />
  );
}

function OpenWithKit({ secret, clientId, done }: DirectlySignedIn) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function open() {
    setPending(true);
    setError(undefined);
    const opened = await directVault({ clientId }).openWithKit(typed, secret);
    if (opened.state === 'open') return done();
    setPending(false);
    setError(
      opened.state === 'mistyped'
        ? 'That is not a whole recovery kit. Check what you typed.'
        : 'That recovery kit does not open your data. Sign in again if you have been here a while.',
    );
  }

  return (
    <AuthForm
      onSubmit={(event) => {
        event.preventDefault();
        void open();
      }}
    >
      <AuthNotice>
        Your password was changed with an emailed link, so your encrypted data needs your recovery
        kit once.
      </AuthNotice>
      {error ? <AuthError>{error}</AuthError> : null}
      <AuthField label="Recovery kit">
        {(control) => (
          <Input
            {...control}
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
      </AuthField>
      <AuthButton type="submit" loading={pending}>
        Open my data
      </AuthButton>
      <AuthButton variant="secondary" disabled={pending} onClick={done}>
        Not now
      </AuthButton>
    </AuthForm>
  );
}
