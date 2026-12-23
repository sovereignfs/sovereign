'use client';

import { AuthNotice, ButtonLink } from '@sovereignfs/ui';

/** The way on for what only the instance's own page does, such as an operator's account (auth.md §8.3). */
export function OnCore({ instance, returnTo }: { instance: string; returnTo: string }) {
  return (
    <div className="stack">
      <AuthNotice>Sign in to this account on {instance}’s own page.</AuthNotice>
      <ContinueOnCore instance={instance} returnTo={returnTo} />
    </div>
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
