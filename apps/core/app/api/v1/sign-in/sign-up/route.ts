import { CODE_FIELDS, directCall } from '../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Makes an account from an app’s own page (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(
    request,
    [
      'name',
      'email',
      'signInValue',
      'agreedToTerms',
      'invite',
      'timezone',
      'locale',
      ...CODE_FIELDS,
    ],
    (_direct, app, body, account) => account.signUp(app, body),
  );
