import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { expectMatchesContract } from './core-api-contract';

const APP_ROOT = path.join(import.meta.dirname, '../..');
const ORIGIN = 'http://localhost:3000';
let folder: string;

// What a sign-in comes to is tested with a real provider in direct-sign-in.suite.ts; here the app is who the test says, and what the
// routes do with a request and an answer is what is under test.
const app = vi.fn();
const work = {
  start: vi.fn(),
  secondStep: vi.fn(),
  startPasskey: vi.fn(),
  answerPasskey: vi.fn(),
  check: vi.fn(),
  end: vi.fn(),
};
vi.mock('../direct/sign-in', async (original) => ({
  ...(await original<typeof import('../direct/sign-in')>()),
  DirectSignIn: class {
    app = app;
    start = work.start;
    secondStep = work.secondStep;
    startPasskey = work.startPasskey;
    answerPasskey = work.answerPasskey;
    check = work.check;
    end = work.end;
  },
}));

const forms = {
  options: vi.fn(),
  signUp: vi.fn(),
  sendVerification: vi.fn(),
  verify: vi.fn(),
  sendReset: vi.fn(),
  resetLink: vi.fn(),
  reset: vi.fn(),
  changePassword: vi.fn(),
};
vi.mock('../direct/account', () => ({
  DirectAccount: class {
    options = forms.options;
    signUp = forms.signUp;
    sendVerification = forms.sendVerification;
    verify = forms.verify;
    sendReset = forms.sendReset;
    resetLink = forms.resetLink;
    reset = forms.reset;
    changePassword = forms.changePassword;
  },
}));

type Route = { POST: (request: Request) => Promise<Response> };
let routes: Record<keyof typeof work, Route>;
let db: Awaited<ReturnType<(typeof import('../database'))['getDatabase']>>;

beforeAll(async () => {
  folder = mkdtempSync(path.join(tmpdir(), 'sv-direct-routes-'));
  vi.stubEnv('SV_URL', ORIGIN);
  vi.stubEnv('SV_AUTH_SECRET', 'a-secret-that-is-long-enough-to-pass-validation');
  vi.stubEnv('SV_DB_DIALECT', 'sqlite');
  vi.stubEnv('SV_SQLITE_URL', `file:${path.join(folder, 'core.db')}`);
  vi.spyOn(process, 'cwd').mockReturnValue(APP_ROOT);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const { migrateDatabaseOrExit } = await import('../startup');
  await migrateDatabaseOrExit();
  db = await (await import('../database')).getDatabase();
  routes = {
    start: await import('../../app/api/v1/sign-in/route'),
    secondStep: await import('../../app/api/v1/sign-in/second-step/route'),
    startPasskey: await import('../../app/api/v1/sign-in/passkey/route'),
    answerPasskey: await import('../../app/api/v1/sign-in/passkey/answer/route'),
    check: await import('../../app/api/v1/sign-in/check/route'),
    end: await import('../../app/api/v1/sign-in/end/route'),
  };
});
afterAll(async () => {
  await db.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});
beforeEach(() => {
  app.mockReset().mockResolvedValue({ clientId: 'ledger' });
  for (const mock of [...Object.values(work), ...Object.values(forms)]) mock.mockReset();
});

const post = (body: unknown) =>
  new Request(`${ORIGIN}/api/v1/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://ledger.sovereign.local' },
    body: JSON.stringify(body),
  });

describe('the direct sign-in routes', () => {
  it('ask who the app is before they read anything, and answer a refusal as the contract does', async () => {
    app.mockRejectedValue(
      new ApiError(401, 'invalid_client', 'No.', { 'www-authenticate': 'Basic realm="x"' }),
    );
    const operations = {
      start: 'startDirectSignIn',
      secondStep: 'continueDirectSignIn',
      startPasskey: 'startDirectPasskey',
      answerPasskey: 'answerDirectPasskey',
      check: 'checkDirectSession',
      end: 'endDirectSession',
    } as const;
    for (const [name, operation] of Object.entries(operations)) {
      const response = await routes[name as keyof typeof routes].POST(post({ anything: true }));
      expect(response.status).toBe(401);
      expect(response.headers.get('www-authenticate')).toContain('Basic');
      expectMatchesContract(operation, 401, await response.json());
    }
    for (const mock of Object.values(work)) expect(mock).not.toHaveBeenCalled();
  });

  it('serve the account’s other forms the same way: the app first, then only the fields there are', async () => {
    const base = '../../app/api/v1/sign-in';
    const calls = [
      ['signUp', 'signUpDirectly', await import(`${base}/sign-up/route`)],
      ['sendVerification', 'sendDirectVerification', await import(`${base}/verification/route`)],
      ['verify', 'confirmDirectVerification', await import(`${base}/verification/confirm/route`)],
      ['sendReset', 'sendDirectReset', await import(`${base}/reset/route`)],
      ['resetLink', 'readDirectResetLink', await import(`${base}/reset/link/route`)],
      ['reset', 'confirmDirectReset', await import(`${base}/reset/confirm/route`)],
      ['changePassword', 'changeDirectPassword', await import(`${base}/password/route`)],
    ] as [keyof typeof forms, string, Route][];
    for (const [name, operation, route] of calls) {
      expect((await route.POST(post({ role: 'platform:owner' }))).status).toBe(400);
      app.mockRejectedValueOnce(new ApiError(403, 'direct_sign_in_off', 'No.'));
      const off = await route.POST(post({}));
      expectMatchesContract(operation, 403, await off.json());
      expect(forms[name]).not.toHaveBeenCalled();
      forms[name].mockResolvedValue({ outcome: 'x' });
      expect((await route.POST(post({}))).status).toBe(200);
      expect(forms[name]).toHaveBeenCalledOnce();
    }
    forms.options.mockResolvedValue({ signUp: 'open' });
    const options = await import('../../app/api/v1/sign-in/options/route');
    expect((await options.GET(new Request(`${ORIGIN}/api/v1/sign-in/options`))).status).toBe(200);
  });

  it('answer with no CORS header, and are never cached', async () => {
    work.start.mockResolvedValue({ outcome: 'continue-on-core' });
    const response = await routes.start.POST(post({ email: 'ada@sovereign.local' }));
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expectMatchesContract('startDirectSignIn', 200, await response.json());
  });

  it('refuse a field the contract does not have', async () => {
    expect((await routes.start.POST(post({ password: 'secret' }))).status).toBe(400);
    expect((await routes.check.POST(post({ sid: 's', user: 'u' }))).status).toBe(400);
    expect((await routes.check.POST(post({}))).status).toBe(400);
  });

  it('let an app that lost the setting sign its people out, and nothing else', async () => {
    work.end.mockResolvedValue(true);
    const response = await routes.end.POST(post({ sid: 's' }));
    expectMatchesContract('endDirectSession', 200, await response.json());
    expect(app.mock.calls.at(-1)?.[1]).toEqual({ ending: true });
    work.check.mockResolvedValue({ live: false });
    await routes.check.POST(post({ sid: 's' }));
    expect(app.mock.calls.at(-1)?.[1]).toEqual({});
  });
});
