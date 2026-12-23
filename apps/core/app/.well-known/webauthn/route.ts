import { getAuth } from '../../../src/auth';
import { getConfig } from '../../../src/config';
import { passkeyOrigins } from '../../../src/direct/origins';

// What operators allow now, read on every request.
export const dynamic = 'force-dynamic';

/**
 * The other sites whose pages may ask for this instance's passkeys (core-app §3.6.7). Public by its nature: a browser reads it with no
 * cookie. It names the addresses of the apps allowed their own sign-in page and nothing else, and there is none while no app is.
 */
export async function GET(): Promise<Response> {
  const origins = await passkeyOrigins(await getAuth(), new URL(getConfig().url).origin);
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (origins.length === 0) return new Response(null, { status: 404, headers });
  return Response.json({ origins }, { headers });
}
