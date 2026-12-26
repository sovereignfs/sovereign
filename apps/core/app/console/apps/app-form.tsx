'use client';

import Link from 'next/link';
import { startTransition, useActionState, useState } from 'react';
import {
  Alert,
  Button,
  ButtonLink,
  Checkbox,
  Collapsible,
  CopyButton,
  FormField,
  Input,
  Select,
  Textarea,
} from '@sovereignfs/ui';
import { APP_SCOPE_TEXT, SCOPE_TEXT } from '../../../src/clients/form';
import type { ClientView } from '../../../src/clients/registry';
import { registerAppAction, updateAppAction, type AppFormResult } from './actions';
import styles from './apps.module.css';
import { SecretBox } from './secret-box';

const SCOPES = [
  'openid',
  'profile',
  'email',
  'roles',
  'directory',
  'notifications',
  'offline_access',
];
const APP_SCOPES = Object.keys(APP_SCOPE_TEXT);

/** What a new app starts as: the scopes most apps want, shown in the launcher, nothing trusted. */
export const NEW_APP: Pick<
  ClientView,
  | 'name'
  | 'type'
  | 'secretIn'
  | 'idTokenAlgorithm'
  | 'redirectUris'
  | 'postLogoutRedirectUris'
  | 'backchannelLogoutUri'
  | 'accountDeletedUri'
  | 'exportUri'
  | 'keyReturnUri'
  | 'endSession'
  | 'signOutOfCore'
  | 'directSignIn'
  | 'directReturnUri'
  | 'scopes'
  | 'appScopes'
  | 'trusted'
  | 'launcher'
> = {
  name: '',
  type: 'confidential',
  secretIn: 'header',
  idTokenAlgorithm: 'EdDSA',
  redirectUris: [],
  postLogoutRedirectUris: [],
  backchannelLogoutUri: undefined,
  accountDeletedUri: undefined,
  exportUri: undefined,
  keyReturnUri: undefined,
  endSession: false,
  // A new app here starts off: signing out of it leaves the person's core session (core-app §3.6.5).
  signOutOfCore: false,
  directSignIn: false,
  directReturnUri: undefined,
  scopes: ['openid', 'profile', 'email'],
  appScopes: [],
  trusted: false,
  launcher: { description: undefined, icon: undefined, launchUrl: undefined, show: true },
};

type Initial = typeof NEW_APP;

/**
 * Adds an app, or changes one. Every field is held here, so a refusal leaves what was typed and each thing wrong is
 * shown beside its field. The settings an app author needs (logout notices, scopes, trust) are under "Technical
 * settings"; "client" is a word that appears only there.
 */
export function AppForm({ id, initial }: { id?: string; initial: Initial }) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.launcher.description ?? '');
  const [launchUrl, setLaunchUrl] = useState(initial.launcher.launchUrl ?? '');
  const [icon, setIcon] = useState(initial.launcher.icon ?? '');
  const [show, setShow] = useState(initial.launcher.show);
  const [type, setType] = useState<string>(initial.type);
  const [secretIn, setSecretIn] = useState<string>(initial.secretIn);
  const [idTokenAlgorithm, setIdTokenAlgorithm] = useState<string>(initial.idTokenAlgorithm);
  const [redirectUris, setRedirectUris] = useState(initial.redirectUris.join('\n'));
  const [postLogout, setPostLogout] = useState(initial.postLogoutRedirectUris.join('\n'));
  const [backchannel, setBackchannel] = useState(initial.backchannelLogoutUri ?? '');
  const [accountDeleted, setAccountDeleted] = useState(initial.accountDeletedUri ?? '');
  const [exportAddress, setExportAddress] = useState(initial.exportUri ?? '');
  const [keyReturn, setKeyReturn] = useState(initial.keyReturnUri ?? '');
  const [endSession, setEndSession] = useState(initial.endSession);
  const [signOutOfCore, setSignOutOfCore] = useState(initial.signOutOfCore);
  const [directSignIn, setDirectSignIn] = useState(initial.directSignIn);
  const [directReturn, setDirectReturn] = useState(initial.directReturnUri ?? '');
  const [scopes, setScopes] = useState(new Set(initial.scopes));
  const [appScopes, setAppScopes] = useState(new Set(initial.appScopes));
  const [trusted, setTrusted] = useState(initial.trusted);
  const [open, setOpen] = useState(false);

  const [state, act, pending] = useActionState<AppFormResult | null, FormData>(
    id === undefined ? registerAppAction : updateAppAction.bind(null, id),
    null,
  );
  const fields = state && !state.ok ? state.fields : {};
  const created = state?.ok === true && state.id !== undefined ? state : undefined;

  const toggleScope = (scope: string, on: boolean) =>
    setScopes((before) => {
      const next = new Set(before);
      if (on) next.add(scope);
      else next.delete(scope);
      return next;
    });
  const changeTrust = (on: boolean) => {
    setTrusted(on);
    // Without trust an app cannot be given the role scope.
    if (!on) toggleScope('roles', false);
    // Nor may it sign people in on its own page.
    if (!on) setDirectSignIn(false);
  };

  if (created) {
    return (
      <div className={styles.form}>
        <Alert variant="success">{created.message}</Alert>
        {created.secret ? (
          <SecretBox
            secret={created.secret}
            message="This is the app’s secret. Put it in the app’s settings now. We keep only a scrambled copy, so we cannot show it again."
          />
        ) : null}
        <p className={styles.hint}>
          The app’s ID is <code className={styles.code}>{created.id}</code>{' '}
          <CopyButton text={created.id ?? ''} label="Copy ID" />
        </p>
        <div className={styles.buttons}>
          <ButtonLink
            href={`/console/apps/${created.id}`}
            renderLink={(props) => <Link {...props} />}
          >
            Open the app
          </ButtonLink>
          <ButtonLink
            href="/console/apps"
            variant="secondary"
            renderLink={(props) => <Link {...props} />}
          >
            Back to apps
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        // A form action would reset the boxes when it finished, undoing what a refusal should leave.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => act(data));
      }}
    >
      <FormField label="Name" required error={fields.name}>
        {(field) => (
          <Input
            {...field}
            name="name"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </FormField>
      <FormField
        label="Description"
        hint="A line about what it is, shown in the launcher."
        error={fields.description}
      >
        {(field) => (
          <Input
            {...field}
            name="description"
            maxLength={280}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </FormField>
      <FormField
        label="Launch address"
        hint="Where the launcher sends people to open the app."
        error={fields.launchUrl}
      >
        {(field) => (
          <Input
            {...field}
            name="launchUrl"
            inputMode="url"
            placeholder="https://app.sovereign.local"
            value={launchUrl}
            onChange={(event) => setLaunchUrl(event.target.value)}
          />
        )}
      </FormField>
      <FormField
        label="Icon address"
        hint="A picture for the launcher. Without one, a letter is drawn from the name."
        error={fields.icon}
      >
        {(field) => (
          <Input
            {...field}
            name="icon"
            inputMode="url"
            value={icon}
            onChange={(event) => setIcon(event.target.value)}
          />
        )}
      </FormField>
      <Checkbox name="show" label="Show in the launcher" checked={show} onChange={setShow} />

      <h2 className={styles.subheading}>Signing in</h2>
      <FormField
        label="Sign-in addresses"
        required
        hint="One per line. After signing in, people are sent back to one of these, exactly as written."
        error={fields.redirectUris}
      >
        {(field) => (
          <Textarea
            {...field}
            name="redirectUris"
            rows={3}
            placeholder="https://app.sovereign.local/auth/callback"
            value={redirectUris}
            onChange={(event) => setRedirectUris(event.target.value)}
          />
        )}
      </FormField>
      {id === undefined ? (
        <FormField
          label="Kind of app"
          hint="A server-side app keeps a secret. An app that runs only in the browser or on a phone cannot keep one. This cannot be changed later."
          error={fields.type}
        >
          {(field) => (
            <Select {...field} name="type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="confidential">Has a server that can keep a secret</option>
              <option value="public">Runs only in the browser or on a device</option>
            </Select>
          )}
        </FormField>
      ) : null}

      <Collapsible
        open={open}
        onOpenChange={setOpen}
        trigger="Technical settings, for the people who build the app"
      >
        <div className={styles.technical}>
          {type === 'confidential' ? (
            <FormField
              label="How the app sends its secret"
              hint="Most apps send it in a header. Some libraries can only put it in the request body: if sign-in gets as far as the app and then fails with a message that mentions secret_post, choose that. The app’s own settings have to match whatever you choose here."
              error={fields.secretIn}
            >
              {(field) => (
                <Select
                  {...field}
                  name="secretIn"
                  value={secretIn}
                  onChange={(event) => setSecretIn(event.target.value)}
                >
                  <option value="header">In a header (the usual way)</option>
                  <option value="body">In the request body</option>
                </Select>
              )}
            </FormField>
          ) : null}
          <FormField
            label="How tokens are signed"
            hint="Most apps read the usual way. Some libraries can only read RSA signatures: if sign-in fails with a message about the algorithm or the key, choose RSA. Logout notices (the back-channel address below) are always signed the usual way, so an app that needs RSA cannot use them."
            error={fields.idTokenAlgorithm}
          >
            {(field) => (
              <Select
                {...field}
                name="idTokenAlgorithm"
                value={idTokenAlgorithm}
                onChange={(event) => setIdTokenAlgorithm(event.target.value)}
              >
                <option value="EdDSA">The usual way (EdDSA)</option>
                <option value="RS256">RSA, for apps that cannot read the usual way (RS256)</option>
              </Select>
            )}
          </FormField>
          <FormField
            label="Addresses after sign-out"
            hint="One per line. The only places core sends people back to after the app asks it to sign them out."
            error={fields.postLogoutRedirectUris}
          >
            {(field) => (
              <Textarea
                {...field}
                name="postLogoutRedirectUris"
                rows={2}
                value={postLogout}
                onChange={(event) => setPostLogout(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            label="Back-channel logout address"
            hint="Core calls this with a signed logout notice when a person’s session ends or their account is deactivated, so the app can end its own session for them."
            error={fields.backchannelLogoutUri}
          >
            {(field) => (
              <Input
                {...field}
                name="backchannelLogoutUri"
                inputMode="url"
                value={backchannel}
                onChange={(event) => setBackchannel(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            label="Account-deleted address"
            hint="When a person who used the app deletes their account, core calls this with a signed notice, and keeps trying until the app answers, so the app can delete what it holds of them. Leave it empty if the app holds nothing of people."
            error={fields.accountDeletedUri}
          >
            {(field) => (
              <Input
                {...field}
                name="accountDeletedUri"
                inputMode="url"
                value={accountDeleted}
                onChange={(event) => setAccountDeleted(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            label="Export address"
            hint="When a person downloads their data, core calls this with a signed request, and the app answers with what it holds of them, which goes into their download. Leave it empty if the app holds nothing of people; their download then says this app’s part is missing."
            error={fields.exportUri}
          >
            {(field) => (
              <Input
                {...field}
                name="exportUri"
                inputMode="url"
                value={exportAddress}
                onChange={(event) => setExportAddress(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            label="Key return address"
            hint="Set for an app that keeps what people give it encrypted so this server cannot read it. Core sends a person back here with the app’s own key. Setting it lets the app use encryption; clearing it stops new keys, and makes nothing stored readable or unreadable. Not yet reviewed or audited."
            error={fields.keyReturnUri}
          >
            {(field) => (
              <Input
                {...field}
                name="keyReturnUri"
                inputMode="url"
                value={keyReturn}
                onChange={(event) => setKeyReturn(event.target.value)}
              />
            )}
          </FormField>
          <Checkbox
            name="endSession"
            label="Let the app send people to core’s sign-out"
            checked={
              endSession || directSignIn || postLogout.trim() !== '' || backchannel.trim() !== ''
            }
            disabled={directSignIn || postLogout.trim() !== '' || backchannel.trim() !== ''}
            onChange={setEndSession}
          />
          <Checkbox
            name="signOutOfCore"
            label="Signing out of this app signs people out of core, and of every other app"
            checked={signOutOfCore}
            onChange={setSignOutOfCore}
          />
          <fieldset className={styles.scopes}>
            <legend className={styles.legend}>What the app may ask to see</legend>
            {SCOPES.map((scope) => {
              const text = SCOPE_TEXT[scope];
              if (!text) return null;
              const locked = text.locked === true;
              const needsTrust = scope === 'roles' && !trusted;
              if (text.derived) {
                // Never sent: the registry gives `keys` to an app exactly when it has a key return address.
                return (
                  <div key={scope} className={styles.scope}>
                    <Checkbox
                      id={`scope-${scope}`}
                      label={`${text.label} (${scope})`}
                      checked={keyReturn.trim() !== ''}
                      disabled
                      onChange={() => undefined}
                    />
                    <span className={styles.hint}>{text.description}</span>
                  </div>
                );
              }
              return (
                <div key={scope} className={styles.scope}>
                  {locked ? <input type="hidden" name="scope" value={scope} /> : null}
                  <Checkbox
                    id={`scope-${scope}`}
                    {...(locked ? {} : { name: 'scope', value: scope })}
                    label={`${text.label} (${scope})`}
                    checked={locked || scopes.has(scope)}
                    disabled={locked || needsTrust}
                    onChange={(on) => toggleScope(scope, on)}
                  />
                  <span className={styles.hint}>{text.description}</span>
                </div>
              );
            })}
            {fields.scope ? <p className={styles.error}>{fields.scope}</p> : null}
          </fieldset>
          {type === 'confidential' ? (
            <fieldset className={styles.scopes}>
              <legend className={styles.legend}>What the app may do on its own</legend>
              <p className={styles.hint}>
                With nobody there, such as a reminder. No one is asked about these, so give them
                only to an app you run or vouch for. Changing the secret or switching the app off
                ends what it holds.
              </p>
              {APP_SCOPES.map((scope) => {
                const text = APP_SCOPE_TEXT[scope];
                if (!text) return null;
                return (
                  <div key={scope} className={styles.scope}>
                    <Checkbox
                      id={`app-scope-${scope}`}
                      name="appScope"
                      value={scope}
                      label={text.label}
                      checked={appScopes.has(scope)}
                      onChange={(on) =>
                        setAppScopes((before) => {
                          const next = new Set(before);
                          if (on) next.add(scope);
                          else next.delete(scope);
                          return next;
                        })
                      }
                    />
                    <span className={styles.hint}>{text.description}</span>
                  </div>
                );
              })}
              {fields.appScope ? <p className={styles.error}>{fields.appScope}</p> : null}
            </fieldset>
          ) : null}
          <div className={styles.scope}>
            {' '}
            <Checkbox
              name="trusted"
              label="Trust this app"
              checked={trusted}
              onChange={changeTrust}
            />
            <p className={styles.hint}>
              A trusted app is one you run or vouch for: people are not asked to agree before it
              signs them in, and it may be given their role. Leave this off for anyone else’s app.
            </p>
          </div>
          {type === 'confidential' ? (
            <div className={styles.scope}>
              <Checkbox
                name="directSignIn"
                label="Let the app use its own sign-in page"
                checked={directSignIn}
                disabled={!trusted}
                onChange={setDirectSignIn}
              />
              <p className={styles.hint}>
                People type their password on the app’s page instead of this instance’s, so the app
                could reach everything in their account, in every app. Only for a trusted app you
                run yourself.
              </p>
              {fields.directSignIn ? <p className={styles.error}>{fields.directSignIn}</p> : null}
              {directSignIn ? (
                <FormField
                  label="Address for emailed links"
                  hint="The app’s page that opens links to verify an address or choose a new password. Leave empty to use this instance’s own pages."
                  error={fields.directReturnUri}
                >
                  {(field) => (
                    <Input
                      {...field}
                      name="directReturnUri"
                      inputMode="url"
                      value={directReturn}
                      onChange={(event) => setDirectReturn(event.target.value)}
                    />
                  )}
                </FormField>
              ) : null}
            </div>
          ) : null}
        </div>
      </Collapsible>

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      {state?.ok && id !== undefined ? <Alert variant="success">{state.message}</Alert> : null}
      <div className={styles.buttons}>
        <Button type="submit" loading={pending}>
          {pending ? 'Saving…' : id === undefined ? 'Add the app' : 'Save changes'}
        </Button>
        <ButtonLink
          href="/console/apps"
          variant="secondary"
          renderLink={(props) => <Link {...props} />}
        >
          {id === undefined ? 'Cancel' : 'Back to apps'}
        </ButtonLink>
      </div>
    </form>
  );
}
