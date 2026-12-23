import { redirect } from 'next/navigation';
import { sendOnIfSignedIn } from '@/lib/session';
import { waysIn } from '@/lib/sign-in';
import { AuthCard, BrandBadge } from '../ui';
import { ForgotPasswordPanel } from './panel';

export const dynamic = 'force-dynamic';

/** Only for the instance's accounts on this app's own page: an app with accounts of its own sends no mail (auth.md §8.3). */
export default async function ForgotPasswordPage() {
  await sendOnIfSignedIn('/');
  if (!waysIn().direct) redirect('/sign-in');
  return (
    <main>
      <AuthCard brand={<BrandBadge name="__TITLE__" />} title="Choose a new password" legal={false}>
        <ForgotPasswordPanel />
      </AuthCard>
    </main>
  );
}
