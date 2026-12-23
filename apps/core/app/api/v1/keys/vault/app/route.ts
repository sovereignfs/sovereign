import { bodyOf } from '../../../../../../src/api/body';
import { jsonResponse } from '../../../../../../src/api/errors';
import { getDatabase } from '../../../../../../src/database';
import { DirectVault } from '../../../../../../src/direct/vault';
import { answer } from '../../../../../../src/directory/service';
import { keysGuard } from '../../../../../../src/keys/api';

export const dynamic = 'force-dynamic';

/** Stores the caller's keys for this app, the first time (`putMyAppKeys` in the Core API contract); see `/api/v1/keys/vault`. */
export async function POST(request: Request): Promise<Response> {
  return answer(async () => {
    const principal = await keysGuard(request);
    const body = await bodyOf(request, ['appKey', 'identity', 'signature']);
    await new DirectVault(await getDatabase()).putApp(principal, body);
    return jsonResponse({ stored: true });
  });
}
