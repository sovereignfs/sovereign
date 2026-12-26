import { directCall } from '../../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Sets the new password with a reset link’s token (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, ['token', 'signInValue'], (_direct, _app, body, account) =>
    account.reset(body),
  );
