import { directCall } from '../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** What the app’s pages need to know to draw an account’s forms (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const GET = (request: Request) =>
  directCall(request, [], (_direct, _app, _body, account) => account.options());
