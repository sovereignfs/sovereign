'use client';

import type { ReactNode } from 'react';
import { RecoveryKit } from '@sovereignfs/ui';
import { directVault } from '@sovereignfs/sdk/local-vault';
import type { deriveForCore } from './sign-in-client';

export type DirectlySignedIn = {
  /** The password's secret, in this page's memory only. */
  secret: Awaited<ReturnType<typeof deriveForCore>>['secret'];
  clientId: string;
  instance: string;
  done: () => void;
};

/**
 * Opens the person's key for this app on this page (sdk §9.10), so the notes open with no visit to core, and shows the recovery kit until
 * they have kept one. When the keys stay locked the sign-in still stands: the notes offer to unlock on core's page, as they always do.
 */
export async function afterDirectSignIn({
  secret,
  clientId,
  instance,
  done,
}: DirectlySignedIn): Promise<ReactNode> {
  const opened = await directVault({ clientId }).afterSignIn(secret);
  if (opened.state !== 'open' || !opened.kit) return undefined;
  const { kit } = opened;
  return (
    <RecoveryKit
      kit={kit.text}
      instanceName={instance}
      // Not kept (it took longer than core waits): it is shown again at the next sign-in.
      onContinue={() => void kit.keep().finally(done)}
    />
  );
}
