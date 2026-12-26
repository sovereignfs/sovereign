import { directCall } from '../../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Says whose account a reset link is for (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, ['token'], (_direct, _app, body, account) => account.resetLink(body));
