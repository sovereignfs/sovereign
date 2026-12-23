'use client';

import { useState } from 'react';
import { ForgotPasswordForm } from '@sovereignfs/ui';
import { requestPasswordReset } from '@sovereignfs/auth/client';
import { directClient } from '@/lib/sign-in-client';

/** Asking for a link to choose a new password: the same words whether or not the address has an account. */
export function ForgotPasswordPanel() {
  const [sentTo, setSentTo] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function onSubmit(email: string) {
    setPending(true);
    setError(undefined);
    const result = await requestPasswordReset(directClient, { email, redirectTo: '/sign-in/link' });
    setPending(false);
    if (result.sent) setSentTo(email);
    else setError(result.message);
  }

  return (
    <ForgotPasswordForm
      sentTo={sentTo}
      error={error}
      pending={pending}
      onSubmit={(email) => void onSubmit(email)}
      signInHref="/sign-in"
    />
  );
}
