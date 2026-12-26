import { redirect } from 'next/navigation';
import { describePasswordPolicy } from '@sovereignfs/auth';
import { directOptions } from '@/lib/direct';
import { waysIn } from '@/lib/sign-in';
import { AuthCard, AuthNotice, BrandBadge } from '../../ui';
import { LinkPanel } from './panel';

export const dynamic = 'force-dynamic';

/** The page the instance's emailed links lead to (`signIn.directReturn` in the manifest). The token follows `#`: no server sees it. */
export default async function LinkPage() {
  if (!waysIn().direct) redirect('/sign-in');
  const found = await directOptions();
  return (
    <main>
      <AuthCard brand={<BrandBadge name="__TITLE__" />} title="Your account" legal={false}>
        {found ? (
          <LinkPanel
            instance={found.instance}
            policy={found.options.passwordPolicy}
            hint={describePasswordPolicy(found.options.passwordPolicy)}
          />
        ) : (
          <AuthNotice tone="warning">
            Your accounts could not be reached. Open the link again in a moment.
          </AuthNotice>
        )}
      </AuthCard>
    </main>
  );
}
