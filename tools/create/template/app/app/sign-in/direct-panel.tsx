'use client';

import { useState, type ReactNode } from 'react';
import { AuthNotice, ButtonLink, SignInForm, TwoFactorForm } from '@sovereignfs/ui';
import { signInWithPassword, verifySecondStep } from '@sovereignfs/auth/client';
import { afterDirectSignIn } from '@/lib/after-sign-in';
import { deriveForCore, directClient } from '@/lib/sign-in-client';

type Secret = Parameters<typeof afterDirectSignIn>[0]['secret'];

/**
 * Signing in with the instance's accounts on this app's own page (auth.md §8.3): no redirect. The password is not sent to this app's
 * server either: what is sent is the sign-in value made from it, which core checks. What core keeps for its own pages, such as an
 * operator's account, goes on there.
 */
export function DirectPanel({
  returnTo,
  instance,
  core,
  clientId,
  problem,
}: {
  returnTo: string;
  instance: string;
  core: string;
  clientId: string;
  problem: string | undefined;
}) {
  const [step, setStep] = useState<'password' | 'code' | 'over' | 'core'>('password');
  const [secret, setSecret] = useState<Secret>();
  const [error, setError] = useState(problem);
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState<ReactNode>();

  async function signedIn(made: Secret) {
    // An app that keeps its people's data encrypted opens their keys here, and may have something to show first.
    const show = await afterDirectSignIn({ secret: made, clientId, instance, done });
    if (show) setShown(show);
    else done();
  }
  /** A full navigation, so the next page is rendered with the new session cookie. */
  const done = () => window.location.assign(returnTo);

  async function onPassword(values: { email: string; password: string }) {
    setPending(true);
    setError(undefined);
    const result = await signInWithPassword(directClient, deriveForCore, values);
    if (result.outcome === 'signed-in') return signedIn(result.secret);
    setPending(false);
    if (result.outcome === 'second-step') {
      setSecret(result.secret);
      setStep('code');
    } else if (result.outcome === 'continue-on-core') setStep('core');
    else if (result.outcome === 'refused') setError(result.message);
    else if (result.outcome === 'unverified')
      setError(`Verify your email address first, with the link ${instance} sent you.`);
    else setError('This page could not get ready. Reload it and try again.');
  }

  async function onCode(values: { code: string; backup: boolean }) {
    if (!secret) return setStep('over');
    setPending(true);
    setError(undefined);
    const result = await verifySecondStep(directClient, values);
    if (result.outcome === 'signed-in') return signedIn(secret);
    setPending(false);
    if (result.outcome === 'over') setStep('over');
    else if (result.outcome === 'continue-on-core') setStep('core');
    else setError(result.outcome === 'refused' ? result.message : 'Try again.');
  }

  if (shown) return shown;
  const onCore = (
    <ButtonLink
      href={`/api/auth/sign-in/sovereign?returnTo=${encodeURIComponent(returnTo)}`}
      variant="secondary"
    >
      Continue on {instance}
    </ButtonLink>
  );
  if (step === 'core') {
    return (
      <>
        <AuthNotice>This account signs in on {instance}’s own page.</AuthNotice>
        {onCore}
      </>
    );
  }
  if (step !== 'password') {
    return (
      <TwoFactorForm
        error={error}
        pending={pending}
        over={step === 'over'}
        onSubmit={(values) => void onCode(values)}
        onModeChange={() => setError(undefined)}
        signInAgainHref={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}
      />
    );
  }
  return (
    <SignInForm
      appName={instance}
      error={error}
      pending={pending}
      onSubmit={(values) => void onPassword(values)}
      forgotPasswordHref={`${core}/forgot-password`}
      signUpHref={`${core}/sign-up`}
      otherWays={onCore}
    />
  );
}
