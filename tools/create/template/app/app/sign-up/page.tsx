import { describePasswordPolicy, safeReturnTo } from '@sovereignfs/auth';
import { sendOnIfSignedIn } from '@/lib/session';
import { required } from '@/lib/config';
import { directOptions } from '@/lib/direct';
import { signIn, signInSettings, waysIn } from '@/lib/sign-in';
import { AuthCard, AuthFooter, AuthLink, AuthNotice, BrandBadge } from '../ui';
import { DirectSignUpPanel } from './direct-panel';
import { SignUpPanel } from './panel';

export const dynamic = 'force-dynamic';

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const returnTo = safeReturnTo((await searchParams).returnTo);
  await sendOnIfSignedIn(returnTo);
  const ways = waysIn();
  if (ways.direct) return <DirectSignUp returnTo={returnTo} core={ways.core ?? ''} />;
  const { database } = await signIn();
  const first = (await database.run('SELECT 1 AS found FROM users LIMIT 1')).rows.length === 0;
  const open = ways.local && (ways.signUp === 'open' || first);
  const policy = signInSettings().passwordPolicy;
  return (
    <main>
      <AuthCard brand={<BrandBadge name="__TITLE__" />} title="Create your account" legal={false}>
        {open ? (
          <SignUpPanel returnTo={returnTo} policy={policy} hint={describePasswordPolicy(policy)} />
        ) : (
          <>
            <AuthNotice tone="warning">Making an account here is closed.</AuthNotice>
            <AuthFooter>
              <AuthLink href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>
                Back to sign in
              </AuthLink>
            </AuthFooter>
          </>
        )}
      </AuthCard>
    </main>
  );
}

/** The instance's accounts, made on this app's page (auth.md §8.3). The instance says who may, and what its terms are. */
async function DirectSignUp({ returnTo, core }: { returnTo: string; core: string }) {
  const found = await directOptions();
  const back = (
    <AuthFooter>
      <AuthLink href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>
        Back to sign in
      </AuthLink>
    </AuthFooter>
  );
  return (
    <main>
      <AuthCard
        brand={<BrandBadge name="__TITLE__" />}
        title={found ? `Create your ${found.instance} account` : 'Create your account'}
        legal={false}
      >
        {!found ? (
          <>
            <AuthNotice tone="warning">
              Accounts cannot be reached now. Try again in a moment.
            </AuthNotice>
            {back}
          </>
        ) : found.options.signUp === 'open' ? (
          <DirectSignUpPanel
            returnTo={returnTo}
            instance={found.instance}
            clientId={required('__PREFIX___CORE_CLIENT_ID')}
            policy={found.options.passwordPolicy}
            hint={describePasswordPolicy(found.options.passwordPolicy)}
            terms={{ privacyHref: found.options.privacyUrl, tosHref: found.options.termsUrl }}
          />
        ) : (
          <>
            <AuthNotice>
              {found.options.signUp === 'on-core' ? (
                <>
                  The first account is made on{' '}
                  <AuthLink href={`${core}/sign-up`}>{found.instance}’s own page</AuthLink>.
                </>
              ) : (
                `Accounts are by invitation. Open the link in the email ${found.instance} sent you.`
              )}
            </AuthNotice>
            {back}
          </>
        )}
      </AuthCard>
    </main>
  );
}
