import { directCall } from '../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Signs a person in from an app's own page (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(
    request,
    [
      'email',
      'signInValue',
      'redirectUri',
      'scope',
      'nonce',
      'codeChallenge',
      'replaces',
      'device',
    ],
    (direct, app, body) => direct.start(app, body),
  );
