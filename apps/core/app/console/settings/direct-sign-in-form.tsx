'use client';

import { startTransition, useActionState, useState } from 'react';
import { Alert, Button, Checkbox, FormLayout } from '@sovereignfs/ui';
import { saveDirectSignInAction, type SettingsResult } from './actions';
import styles from './settings.module.css';

/** Whether the owner and admins may sign in from an app's own page (core-app §3.6.7). Shown to the owner only. */
export function DirectSignInForm({ allowed }: { allowed: boolean }) {
  const [checked, setChecked] = useState(allowed);
  const [state, save, saving] = useActionState<SettingsResult | null, FormData>(
    saveDirectSignInAction,
    null,
  );
  return (
    <FormLayout
      onSubmit={(event) => {
        // A form action would reset the checkbox when it finished, undoing what a refusal should leave.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => save(data));
      }}
      actions={
        <Button type="submit" loading={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      }
      message={
        state ? (
          <Alert variant={state.ok ? 'success' : 'error'}>
            {state.ok ? state.message : state.error}
          </Alert>
        ) : null
      }
    >
      <input type="hidden" name="allowed" value={String(checked)} />
      <Checkbox
        label="Let the owner and admins use an app’s own sign-in page"
        checked={checked}
        onChange={setChecked}
      />
      <p className={styles.hint}>
        Some apps you trust can show their own sign-in page. That page sees the password, and yours
        can change this whole instance. While this is off, those apps send you here to sign in.
      </p>
    </FormLayout>
  );
}
