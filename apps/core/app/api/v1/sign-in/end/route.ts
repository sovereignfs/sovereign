import { directCall } from '../../../../../src/direct/service';
import { text } from '../../../../../src/direct/sign-in';

export const dynamic = 'force-dynamic';

/** Signs a person out of a session the app opened directly (core-app §3.6.7). An app that lost the setting may still do this. */
export const POST = (request: Request) =>
  directCall(
    request,
    ['sid'],
    async (direct, app, body) => ({ ended: await direct.end(app, text(body, 'sid', 1, 255)) }),
    { ending: true },
  );
