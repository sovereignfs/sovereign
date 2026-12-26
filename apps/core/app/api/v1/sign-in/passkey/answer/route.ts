import { directCall } from '../../../../../../src/direct/service';

export const dynamic = 'force-dynamic';

/** Answers a direct sign-in's passkey (core-app §3.6.7). For the app's server, with the app's ID and secret. */
export const POST = (request: Request) =>
  directCall(request, ['continuation', 'response'], (direct, app, body) =>
    direct.answerPasskey(app, body),
  );
