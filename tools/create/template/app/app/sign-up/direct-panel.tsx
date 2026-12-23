'use client';

import { useState } from 'react';
import { AuthLinkButton, SignUpForm, type SignUpValues } from '@sovereignfs/ui';
import { signUp, signUpProblem } from '@sovereignfs/auth/client';
import type { PasswordPolicy } from '@sovereignfs/auth';
import { afterDirectSignIn, type DirectlySignedIn } from '@/lib/after-sign-in';
import { deriveForCore, directClient } from '@/lib/sign-in-client';
import { OnCore } from '../sign-in/on-core';

/**
 * Making an account of the instance's on this app's own page (auth.md §8.3). The instance decides who may, emails the link that verifies
 * the address, and keeps the account: it opens every app of the instance's, and the page says so.
 */
export function DirectSignUpPanel({
  returnTo,
  instance,
  clientId,
  policy,
  hint,
  terms,
}: {
  returnTo: string;
  instance: string;
  clientId: string;
  policy: PasswordPolicy;
  hint: string;
  terms: { privacyHref: string; tosHref: string };
}) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [waitingFor, setWaitingFor] = useState<string>();
  const [onCore, setOnCore] = useState(false);
  const [shown, setShown] = useState<Awaited<ReturnType<typeof afterDirectSignIn>>>();
  /** A full navigation, so the next page is rendered with the new session cookie. */
  const done = () => window.location.assign(returnTo);

  async function signedIn(secret: DirectlySignedIn['secret']) {
    const show = await afterDirectSignIn({ secret, clientId, instance, done });
    if (show) setShown(show);
    else done();
  }

  async function onSubmit(values: SignUpValues) {
    setError(undefined);
    const problem = signUpProblem({ ...values, policy });
    if (problem) return setError(problem);
    setPending(true);
    const { name, email, password } = values;
    const result = await signUp(
      directClient,
      deriveForCore,
      { name, email, password },
      { agreedToTerms: values.agreed },
    );
    if (result.outcome === 'signed-in') return signedIn(result.secret);
    setPending(false);
    if (result.outcome === 'waiting') setWaitingFor(email);
    else if (result.outcome === 'continue-on-core') setOnCore(true);
    else if (result.outcome === 'refused') setError(result.message);
    else setError('This page could not get ready. Reload it and try again.');
  }

  if (shown) return shown;
  if (onCore) return <OnCore instance={instance} returnTo={returnTo} />;
  return (
    <SignUpForm
      appName={instance}
      passwordHint={hint}
      terms={terms}
      error={error}
      pending={pending}
      waitingFor={waitingFor}
      renderWaiting={(email) => <SendAgain email={email} />}
      onSubmit={(values) => void onSubmit(values)}
      signInHref={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}
    />
  );
}

/** Sends the link that verifies an address again. The answer never says whether the address has an account. */
export function SendAgain({ email }: { email: string }) {
  const [said, setSaid] = useState<string>();
  async function send() {
    setSaid('Sending…');
    const { error } = await directClient.sendVerificationEmail({ email });
    setSaid(
      error
        ? 'The link could not be sent. Wait a while, then try again.'
        : 'Another link is on its way.',
    );
  }
  return (
    <p role="status">
      {said ?? <AuthLinkButton onClick={() => void send()}>Send the link again</AuthLinkButton>}
    </p>
  );
}
