import { bodyOf } from '../../../../../../src/api/body';
import { jsonResponse } from '../../../../../../src/api/errors';
import { getDatabase } from '../../../../../../src/database';
import { DirectVault } from '../../../../../../src/direct/vault';
import { answer } from '../../../../../../src/directory/service';
import { keysGuard } from '../../../../../../src/keys/api';

export const dynamic = 'force-dynamic';

/** Puts the password's way in again after the kit opened the keys (`replaceMyPasswordWay` in the Core API contract); see `/api/v1/keys/vault`. */
export async function POST(request: Request): Promise<Response> {
  return answer(async () => {
    const principal = await keysGuard(request);
    const body = await bodyOf(request, ['id', 'record']);
    await new DirectVault(await getDatabase()).replacePassword(principal, body);
    return jsonResponse({ stored: true });
  });
}
