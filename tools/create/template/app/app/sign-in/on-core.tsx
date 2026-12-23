'use client';

import { AuthNotice, ButtonLink } from '@sovereignfs/ui';

/** The way on for what only the instance's own page does, such as an operator's account (auth.md §8.3). */
export function OnCore({ instance, returnTo }: { instance: string; returnTo: string }) {
  return (
    <>
      <AuthNotice>This account goes on with {instance}’s own page.</AuthNotice>
      <ContinueOnCore instance={instance} returnTo={returnTo} />
    </>
  );
}

export function ContinueOnCore({ instance, returnTo }: { instance: string; returnTo: string }) {
  return (
    <ButtonLink
      href={`/api/auth/sign-in/sovereign?returnTo=${encodeURIComponent(returnTo)}`}
      variant="secondary"
    >
      Continue on {instance}
    </ButtonLink>
  );
}
