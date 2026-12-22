'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { plainLink, type AuthLinkRenderer } from './AuthLinkRenderer';

export type { AuthLinkRenderer };
import { Input } from '../Input/Input';
import { AuthField } from './AuthField';
import { AuthButton, AuthDivider, AuthFooter, AuthForm } from './AuthForm';
import { AuthError, AuthNotice } from './AuthNotice';
import styles from './Auth.module.css';

export interface SignInFormProps {
  /** The app's name, for "New to … ?". */
  appName: string;
  /** What the person arrived to be told (signed out, a link that did not work), above the form. */
  notice?: ReactNode;
  /** What went wrong with the last attempt, in one sentence. */
  error?: string | undefined;
  /** The address must be verified before signing in: what to show, with the address typed (a way to send the link again). */
  renderUnverified?: ((email: string) => ReactNode) | undefined;
  /** Whether that is the case now. */
  unverified?: boolean;
  /** A sign-in is under way: the boxes are off and the button says so. */
  pending?: boolean;
  /** Signing in with a passkey, when the browser offers one. Leave out to offer none. */
  passkey?: { pending: boolean; onClick: () => void } | undefined;
  /** The email and password, once the person submits them. The form never sends anything itself. */
  onSubmit: (values: { email: string; password: string }) => void;
  /** Where to ask for a reset link. Leave out where the app cannot send one (no mail). */
  forgotPasswordHref?: string | undefined;
  /** Other ways in, under the passkey: "Continue with Sovereign" for an app that signs in through core too. */
  otherWays?: ReactNode;
  /** Where to create an account. Leave out where nobody may. */
  signUpHref?: string | undefined;
  renderLink?: AuthLinkRenderer;
}

/**
 * The sign-in form of core and every app (auth.md §7): an email, a password, a passkey if the browser has one, and a way to create an
 * account. It draws and collects; the consumer signs in (`@sovereignfs/auth/client`) and says what happened through its props.
 *
 * The boxes keep their own values and are read when the form is sent. A password manager can fill them without telling the page
 * (AutoFill on iOS, until a box is focused): a copy kept in state would then be sent in their place, and written back over them.
 */
export function SignInForm({
  appName,
  notice,
  error,
  renderUnverified,
  unverified = false,
  pending = false,
  passkey,
  onSubmit,
  forgotPasswordHref,
  otherWays,
  signUpHref,
  renderLink = plainLink,
}: SignInFormProps) {
  // The address as last typed or sent, for `renderUnverified`.
  const [email, setEmail] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const boxes = new FormData(event.currentTarget);
    const values = {
      email: String(boxes.get('email') ?? ''),
      password: String(boxes.get('password') ?? ''),
    };
    setEmail(values.email);
    onSubmit(values);
  }

  return (
    <>
      {notice}
      <AuthForm onSubmit={submit}>
        <AuthField label="Email">
          {(control) => (
            <Input
              {...control}
              type="email"
              name="email"
              autoComplete="username"
              required
              disabled={pending}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </AuthField>
        <AuthField
          label="Password"
          aside={
            forgotPasswordHref
              ? renderLink({ href: forgotPasswordHref, children: 'Forgot password?' })
              : undefined
          }
        >
          {(control) => (
            <Input
              {...control}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              disabled={pending}
            />
          )}
        </AuthField>
        {error ? <AuthError>{error}</AuthError> : null}
        {unverified ? (
          <>
            <AuthNotice tone="warning">
              Verify your email address before signing in: follow the link we sent when you made the
              account.
            </AuthNotice>
            {renderUnverified?.(email)}
          </>
        ) : null}
        <AuthButton type="submit" loading={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </AuthButton>
      </AuthForm>
      {passkey ? (
        <>
          <AuthDivider />
          <AuthButton variant="secondary" loading={passkey.pending} onClick={passkey.onClick}>
            {passkey.pending ? 'Waiting for your device…' : 'Sign in with a passkey'}
          </AuthButton>
        </>
      ) : null}
      {otherWays ? (
        <>
          <AuthDivider />
          {otherWays}
        </>
      ) : null}
      {signUpHref ? (
        <AuthFooter>
          New to {appName}?{' '}
          {renderLink({ href: signUpHref, className: styles.link, children: 'Create account' })}
        </AuthFooter>
      ) : null}
    </>
  );
}
