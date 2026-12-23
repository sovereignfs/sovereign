import { bodyOf } from '../../../../../src/api/body';
import { jsonResponse } from '../../../../../src/api/errors';
import { getDatabase } from '../../../../../src/database';
import { DirectVault } from '../../../../../src/direct/vault';
import { answer } from '../../../../../src/directory/service';
import { keysGuard } from '../../../../../src/keys/api';

export const dynamic = 'force-dynamic';

/**
 * The caller's key vault, for the app they have just signed in to directly (`getMyVault` and `setUpMyVault` in the Core API contract,
 * core-app §5.7). Wrapped records only. The person, the app and the session are the token's, never the request's.
 */
export async function GET(request: Request): Promise<Response> {
  return answer(async () => {
    const principal = await keysGuard(request);
    return jsonResponse(await new DirectVault(await getDatabase()).read(principal));
  });
}

export async function POST(request: Request): Promise<Response> {
  return answer(async () => {
    const principal = await keysGuard(request);
    const body = await bodyOf(request, ['account', 'password']);
    await new DirectVault(await getDatabase()).setUp(principal, body);
    return jsonResponse({ stored: true });
  });
}
