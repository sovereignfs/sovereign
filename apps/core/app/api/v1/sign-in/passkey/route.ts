import { CODE_FIELDS, directCall } from '../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Begins a direct sign-in with a passkey (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, [...CODE_FIELDS, 'replaces'], (direct, app, body) =>
    direct.startPasskey(app, body),
  );
