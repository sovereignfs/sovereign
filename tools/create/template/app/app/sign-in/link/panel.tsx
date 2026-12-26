'use client';

import { useEffect, useRef, useState } from 'react';
import { AuthNotice, ButtonLink, ResetPasswordForm } from '@sovereignfs/ui';
import { emailedLink, resetPassword } from '@sovereignfs/auth/client';
import type { PasswordPolicy } from '@sovereignfs/auth';
import { directClient, signInValueForCore } from '@/lib/sign-in-client';

type State =
  | { step: 'opening' | 'verified' | 'changed' | 'expired' }
  | { step: 'reset'; token: string; address: string; hasKeys: boolean };

/** Opens a link the instance emailed: an address to verify, or a new password to choose. */
export function LinkPanel({
  instance,
  policy,
  hint,
}: {
  instance: string;
  policy: PasswordPolicy;
  hint: string;
}) {
  const [state, setState] = useState<State>({ step: 'opening' });
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    // Read once: it takes the token out of the address, and a link works once.
    if (opened.current) return;
    opened.current = true;
    const link = emailedLink();
    void (async () => {
      if (!link) return setState({ step: 'expired' });
      if (link.kind === 'verify') {
        const { error: refused } = await directClient.verifyEmail(link);
        return setState({ step: refused ? 'expired' : 'verified' });
      }
      const { data } = await directClient.resetLink(link);
      setState(
        data
          ? { step: 'reset', token: link.token, address: data.email, hasKeys: data.hasKeys }
          : { step: 'expired' },
      );
    })();
  }, []);

  async function onSubmit(values: { password: string; confirm: string }) {
    if (state.step !== 'reset') return;
    setPending(true);
    setError(undefined);
    const { token, address } = state;
    const result = await resetPassword(directClient, signInValueForCore, {
      ...values,
      address,
      token,
      policy,
    });
    setPending(false);
    if (result.outcome === 'done') setState({ step: 'changed' });
    else if (result.outcome === 'expired') setState({ step: 'expired' });
    else setError(result.message);
  }

  if (state.step === 'opening') return <AuthNotice>Opening your link…</AuthNotice>;
  if (state.step === 'verified' || state.step === 'changed') {
    return (
      <div className="stack">
        <AuthNotice>
          {state.step === 'verified'
            ? 'Your email address is verified. Sign in to go on.'
            : `Your password is changed, for every app of ${instance}. Sign in with the new one.`}
        </AuthNotice>
        <ButtonLink href="/sign-in">Sign in</ButtonLink>
      </div>
    );
  }
  return (
    <div className="stack">
      {state.step === 'reset' && state.hasKeys ? (
        <AuthNotice tone="warning">
          Your encrypted data opens with your recovery kit after this. Have it at hand when you sign
          in.
        </AuthNotice>
      ) : null}
      <ResetPasswordForm
        passwordHint={hint}
        error={error}
        expired={state.step === 'expired'}
        pending={pending}
        onSubmit={(values) => void onSubmit(values)}
        signInHref="/sign-in"
        newLinkHref="/forgot-password"
      />
    </div>
  );
}
