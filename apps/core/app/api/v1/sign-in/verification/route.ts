import { directCall } from '../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Sends the link that verifies an address again (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, ['email'], (_direct, app, body, account) =>
    account.sendVerification(app, body),
  );
