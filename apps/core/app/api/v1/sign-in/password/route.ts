import { CODE_FIELDS, directCall } from '../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Changes the password of a person signed in from the app’s own page (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(
    request,
    ['sid', 'signInValue', 'newSignInValue', 'wayIn', ...CODE_FIELDS],
    (_direct, app, body, account) => account.changePassword(app, body),
  );
