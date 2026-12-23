import { directCall } from '../../../../../src/direct/service';
import { text } from '../../../../../src/direct/sign-in';

export const dynamic = 'force-dynamic';

/** Whether a session the app opened directly is open still (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, ['sid'], (direct, app, body) => direct.check(app, text(body, 'sid', 1, 255)));
