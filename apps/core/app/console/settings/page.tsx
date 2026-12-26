import type { Metadata } from 'next';
import { Alert, Section, Stack, Typography } from '@sovereignfs/ui';
import { BrandingStore } from '../../../src/branding/store';
import { getFieldCipher } from '../../../src/config';
import { requireConsole } from '../../../src/console/guard';
import { getDatabase } from '../../../src/database';
import { describeInstance } from '../../../src/instance/describe';
import { getMailService } from '../../../src/mail';
import { can } from '../../../src/roles/capabilities';
import { getCapabilityMatrix } from '../../../src/roles/matrix';
import { getSettings } from '../../../src/settings';
import { NameForm } from './name-form';
import { Pictures } from './pictures';
import { RegistrationForm } from './registration-form';
import styles from './settings.module.css';
import { SmtpForm } from './smtp-form';
import { DirectSignInForm } from './direct-sign-in-form';
import { EscrowForm } from './escrow-form';
import { getInstanceManager } from '../../../src/instance/service';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { session } = await requireConsole('instance:view', { returnTo: '/console/settings' });
  const matrix = await getCapabilityMatrix();
  const canConfigure = can(session.user.role, 'instance:configure', matrix);
  const canSeeMail = can(session.user.role, 'instance:configure-secrets', matrix);

  const [database, settings, mail] = await Promise.all([
    getDatabase(),
    getSettings(),
    getMailService().then((service) => service.status()),
  ]);
  const instance = await describeInstance(settings, new BrandingStore(database), {
    withMail: canSeeMail,
  });
  const escrow = canSeeMail
    ? await (await getInstanceManager()).escrowUncovered(session.user)
    : undefined;

  return (
    <Stack gap="xl" className={styles.page}>
      <Typography variant="h1">Settings</Typography>
      <p className={styles.lead}>
        How this instance looks and who can join it.
        {canConfigure ? '' : ' You can look at these settings, but not change them.'}
      </p>

      <Section title="Name" divided>
        <NameForm
          name={instance.name.value ?? 'Sovereign'}
          source={instance.name.source}
          canEdit={canConfigure}
        />
      </Section>

      <Section title="Logo and favicon" divided>
        <Pictures
          canEdit={canConfigure}
          images={{
            'logo-light': instance.images['logo-light']?.path,
            'logo-dark': instance.images['logo-dark']?.path,
            favicon: instance.images.favicon?.path,
            'app-icon': instance.images['app-icon']?.path,
            'app-icon-maskable': instance.images['app-icon-maskable']?.path,
          }}
        />
      </Section>

      <Section title="Sign-up" divided>
        <RegistrationForm
          inviteOnly={instance.inviteOnly.value ?? true}
          source={instance.inviteOnly.source}
          canEdit={canConfigure}
        />
      </Section>

      <Section title="Sign-in on apps’ own pages" divided>
        {instance.directSignInForOperators === undefined ? (
          <p className={styles.hint}>Only the owner can see or change where operators sign in.</p>
        ) : (
          <DirectSignInForm allowed={instance.directSignInForOperators} />
        )}
      </Section>

      <Section title="Email" divided>
        {mail.state === 'configured' ? (
          <Alert variant="success">Email is set up. Sign-in links and invitations are sent.</Alert>
        ) : (
          <Alert variant="warning">
            Email is not set up, so nothing that needs it can be sent: {mail.reasons.join('; ')}.
          </Alert>
        )}
        {instance.smtp ? (
          <SmtpForm smtp={instance.smtp} encryptionReady={getFieldCipher() !== undefined} />
        ) : (
          <p className={styles.hint}>Only the owner can see or change how email is sent.</p>
        )}
      </Section>

      <Section title="Recovery of encrypted data" divided>
        {escrow ? (
          <EscrowForm line={escrow.line} uncovered={escrow.uncovered} />
        ) : (
          <p className={styles.hint}>Only the owner can see or change recovery.</p>
        )}
      </Section>
    </Stack>
  );
}
