'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { AuthNotice, SignInForm, TwoFactorForm } from '@sovereignfs/ui';
import {
  passkeysWork,
  signInWithDirectPasskey,
  signInWithPassword,
  verifySecondStep,
} from '@sovereignfs/auth/client';
import { afterDirectSignIn, passkeyKeys } from '@/lib/after-sign-in';
import { deriveForCore, directClient } from '@/lib/sign-in-client';
import { SendAgain } from '../sign-up/direct-panel';
import { ContinueOnCore, OnCore } from './on-core';

type Secret = Parameters<typeof afterDirectSignIn>[0]['secret'];

/**
 * Signing in with the instance's accounts on this app's own page (auth.md §8.3): no redirect. The password is not sent to this app's
 * server either: what is sent is the sign-in value made from it, which core checks. What core keeps for its own pages, such as an
 * operator's account, goes on there.
 */
export function DirectPanel({
  returnTo,
  instance,
  clientId,
  rpId,
  problem,
}: {
  returnTo: string;
  instance: string;
  clientId: string;
  /** The site the instance's passkeys belong to, or nothing while it cannot be reached. */
  rpId: string | undefined;
  problem: string | undefined;
}) {
  const [step, setStep] = useState<'password' | 'code' | 'over' | 'core' | 'verify'>('password');
  const [address, setAddress] = useState('');
  const [secret, setSecret] = useState<Secret>();
  const [error, setError] = useState(problem);
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState<ReactNode>();
  const [passkeys, setPasskeys] = useState(false);
  const [asking, setAsking] = useState(false);

  // Passkeys belong to the instance's own site: they are offered here only where the browser lets this one ask for them.
  useEffect(() => {
    if (rpId) void passkeysWork(rpId).then(setPasskeys);
  }, [rpId]);

  async function onPasskey() {
    setAsking(true);
    setError(undefined);
    const result = await signInWithDirectPasskey(directClient, passkeyKeys(clientId));
    if (result.outcome === 'signed-in') return done();
    setAsking(false);
    if (result.outcome === 'continue-on-core') setStep('core');
    else if (result.outcome === 'refused') setError(result.message);
  }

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
    else if (result.outcome === 'unverified') {
      setAddress(values.email);
      setStep('verify');
    } else setError('This page could not get ready. Reload it and try again.');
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
  if (step === 'core') return <OnCore instance={instance} returnTo={returnTo} />;
  if (step === 'verify') {
    return (
      <div className="stack">
        <AuthNotice>Open the link {instance} sent to your address, then sign in here.</AuthNotice>
        <SendAgain email={address} />
      </div>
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
      passkey={passkeys ? { pending: asking, onClick: () => void onPasskey() } : undefined}
      forgotPasswordHref="/forgot-password"
      signUpHref={`/sign-up?returnTo=${encodeURIComponent(returnTo)}`}
      otherWays={<ContinueOnCore instance={instance} returnTo={returnTo} />}
    />
  );
}
