import type { ReactNode } from 'react';
import type { deriveForCore } from './sign-in-client';

/** What a sign-in on this app's own page leaves the page with. */
export type DirectlySignedIn = {
  /** The password's secret, in this page's memory only: it opens the person's keys. This app keeps nothing encrypted, so it is not used. */
  secret: Awaited<ReturnType<typeof deriveForCore>>['secret'];
  clientId: string;
  instance: string;
  /** Goes on to where the person was going. */
  done: () => void;
};

/** Something to show before going on, or nothing. An app made with `--encryption` opens the person's keys here (auth.md §8.3). */
export async function afterDirectSignIn(_signedIn: DirectlySignedIn): Promise<ReactNode> {
  return undefined;
}
