import { describe, expect, it } from 'vitest';
import { CoreApiError, CoreUnavailableError, SignInError, createSovereign } from '../index';
import { createFakeCore, memorySessionStore } from '../testing';
import { checkedAgainstContract, clock, memoryStore } from './helpers';

const VALUE = `svp1.${'A'.repeat(43)}`;
const EMAIL = 'ada@sovereign.local';

function setup(api?: { versions: string[]; capabilities: string[] }) {
  const time = clock();
  const core = createFakeCore({ now: time.environment.now, ...(api ? { api } : {}) });
  core.addPerson({ sub: 'u1', name: 'Ada Lovelace', email: EMAIL });
  core.setSignIn('u1', { signInValue: VALUE });
  const tokens = memoryStore();
  const logged: unknown[] = [];
  const sv = createSovereign({
    appUrl: 'https://ledger.sovereign.local',
    coreUrl: core.url,
    ...core.credentials,
    sessionStore: memorySessionStore(time.environment.now),
    tokenStore: tokens.store,
    fetch: checkedAgainstContract(core.fetch),
    environment: time.environment,
    timeoutMs: 100,
    logger: (event) => logged.push(event),
  });
  return { time, core, sv, tokens, logged };
}
const ada = { email: EMAIL, signInValue: VALUE };
const failure = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('it did not fail');
};

describe('signing in from the app’s own page (sdk §9.10)', () => {
  it('gives who signed in, as the callback does, with the refresh token kept', async () => {
    const { sv, tokens, core } = setup();
    const done = await sv.auth.directSignIn(ada);
    if (done.outcome !== 'signed-in') throw new Error(done.outcome);
    expect(done).toMatchObject({ sub: 'u1', user: { name: 'Ada Lovelace', email: EMAIL } });
    expect(done.sid).toBe(core.sessionIdOf('u1'));
    expect(tokens.tokens.get('u1')).toBeTruthy();
  });

  it('refuses a password before anything is sent, and logs no value', async () => {
    const { sv, core, logged } = setup();
    const error = await failure(() =>
      sv.auth.directSignIn({ email: EMAIL, signInValue: 'correct horse battery' }),
    );
    expect(error).toBeInstanceOf(TypeError);
    expect(String(error)).not.toContain('correct horse');
    expect(core.seen.requests).toHaveLength(0);
    await sv.auth.directSignIn(ada);
    expect(JSON.stringify(logged)).not.toContain(VALUE);
    expect(JSON.stringify(logged)).not.toContain(EMAIL);
  });

  it('gives core’s refusal by its code', async () => {
    const { sv } = setup();
    for (const wrong of [
      { ...ada, signInValue: `svp1.${'A'.repeat(42)}E` },
      { ...ada, email: 'nobody@sovereign.local' },
    ]) {
      expect(await failure(() => sv.auth.directSignIn(wrong))).toMatchObject({
        status: 401,
        code: 'access_denied',
      });
    }
  });

  it('says to continue on core, and nothing else', async () => {
    const { sv, core } = setup();
    core.setSignIn('u1', { signInValue: VALUE, continueOnCore: true });
    expect(await sv.auth.directSignIn(ada)).toEqual({ outcome: 'continue-on-core' });
  });

  it('takes a second step, whose continuation shows nothing and cannot be changed', async () => {
    const { sv, core } = setup();
    core.setSignIn('u1', { signInValue: VALUE, secondStep: '123456' });
    const asked = await sv.auth.directSignIn(ada);
    if (asked.outcome !== 'second-step') throw new Error(asked.outcome);
    expect(asked.methods).toContain('totp');
    const { continuation } = asked;
    expect(continuation).not.toContain('step_');
    const answer = (code: string, given = continuation) =>
      sv.auth.directSecondStep({ continuation: given, method: 'totp', code });
    expect(await failure(() => answer('000000'))).toMatchObject({ code: 'access_denied' });
    const changed = `${continuation.slice(0, -2)}${continuation.endsWith('AA') ? 'BB' : 'AA'}`;
    expect(await failure(() => answer('123456', changed))).toBeInstanceOf(SignInError);
    expect(await answer('123456')).toMatchObject({ outcome: 'signed-in', sub: 'u1' });
    expect(await failure(() => answer('123456'))).toMatchObject({ code: 'continuation_expired' });
  });

  it('is not sent to a core that does not offer it', async () => {
    const { sv, core } = setup({ versions: ['v1'], capabilities: ['directory'] });
    expect(await failure(() => sv.auth.directSignIn(ada))).toMatchObject({
      name: 'NotSupportedError',
      capability: 'sign-in',
    });
    expect(core.seen.requests.map(({ path }) => path)).not.toContain('/api/v1/sign-in');
  });

  it('is never sent twice: a lost answer is core being unavailable', async () => {
    const { sv, core } = setup();
    await sv.instance.getBranding();
    core.fail({ kind: 'lost-answer' }, { target: 'api' });
    expect(await failure(() => sv.auth.directSignIn(ada))).toBeInstanceOf(CoreUnavailableError);
    expect(core.seen.requests.filter(({ path }) => path === '/api/v1/sign-in')).toHaveLength(1);
  });
});

describe('the session afterwards', () => {
  const signedIn = async (world: ReturnType<typeof setup>, replaces?: string) => {
    const done = await world.sv.auth.directSignIn({ ...ada, ...(replaces ? { replaces } : {}) });
    if (done.outcome !== 'signed-in') throw new Error(done.outcome);
    return done.sid;
  };

  it('is checked, with who the person is now, until it ends', async () => {
    const world = setup();
    const sid = await signedIn(world);
    world.core.addPerson({ sub: 'u1', name: 'Ada King', email: EMAIL });
    expect((await world.sv.auth.checkSession(sid))?.user.name).toBe('Ada King');
    world.core.endDirectSession(sid);
    expect(await world.sv.auth.checkSession(sid)).toBeNull();
  });

  it('does not take core being down for a session that ended', async () => {
    const world = setup();
    const sid = await signedIn(world);
    world.core.fail({ kind: 'down' });
    expect(await failure(() => world.sv.auth.checkSession(sid))).toBeInstanceOf(
      CoreUnavailableError,
    );
  });

  it('is ended by the app, once, and by a sign-in that replaces it', async () => {
    const world = setup();
    const first = await signedIn(world);
    const second = await signedIn(world, first);
    expect(await world.sv.auth.checkSession(first)).toBeNull();
    expect(await world.sv.auth.endSession(second)).toBe(true);
    expect(await world.sv.auth.endSession(second)).toBe(false);
  });

  it('refuses an app core does not know', async () => {
    const { core, time } = setup();
    const sv = createSovereign({
      appUrl: 'https://ledger.sovereign.local',
      coreUrl: core.url,
      clientId: core.credentials.clientId,
      clientSecret: 'not it',
      sessionStore: memorySessionStore(time.environment.now),
      fetch: checkedAgainstContract(core.fetch),
      environment: time.environment,
    });
    const error = await failure(() => sv.auth.checkSession('x'));
    expect(error).toBeInstanceOf(CoreApiError);
    expect(error).toMatchObject({ status: 401, code: 'invalid_client' });
  });
});

describe('an account’s other forms on the app’s own page (sdk §9.10)', () => {
  const grace = {
    name: 'Grace',
    email: 'grace@sovereign.local',
    signInValue: VALUE,
    agreedToTerms: true as const,
  };

  it('makes an account whose address is verified by the emailed link, then signs in', async () => {
    const { sv, core } = setup();
    expect((await sv.auth.directOptions()).signUp).toBe('open');
    expect(await sv.auth.directSignUp(grace)).toEqual({ outcome: 'verify-email' });
    expect(await failure(() => sv.auth.directSignIn(grace))).toMatchObject({
      code: 'email_not_verified',
    });
    const first = core.linkToken('verify', grace.email) ?? '';
    await sv.auth.directSendLink('verify', grace.email);
    expect(await failure(() => sv.auth.directVerify(first))).toMatchObject({
      code: 'link_expired',
    });
    await sv.auth.directVerify(core.linkToken('verify', grace.email) ?? '');
    expect((await sv.auth.directSignIn(grace)).outcome).toBe('signed-in');
  });

  it('answers an address that has an account as a new one, and needs an invitation where core does', async () => {
    const { sv, core } = setup();
    expect(await sv.auth.directSignUp({ ...grace, email: EMAIL })).toEqual({
      outcome: 'verify-email',
    });
    expect(core.linkToken('verify', EMAIL)).toBeUndefined();
    core.setSignUp('invite-only');
    expect(await failure(() => sv.auth.directSignUp(grace))).toMatchObject({
      code: 'sign_up_closed',
    });
    core.setSignUp('on-core');
    expect(await sv.auth.directSignUp(grace)).toEqual({ outcome: 'continue-on-core' });
  });

  it('sends no password where a derived value belongs', async () => {
    const { sv, core } = setup();
    const signInValue = 'correct horse';
    for (const run of [
      () => sv.auth.directSignUp({ ...grace, signInValue }),
      () => sv.auth.directReset({ token: 't', signInValue }),
      () =>
        sv.auth.directChangePassword({ sid: 's', signInValue: VALUE, newSignInValue: signInValue }),
    ]) {
      expect(await failure(run)).toBeInstanceOf(TypeError);
    }
    expect(core.seen.requests).toHaveLength(0);
  });

  it('changes the password into a new session, and says when the old one is over', async () => {
    const { sv } = setup();
    const before = await sv.auth.directSignIn(ada);
    if (before.outcome !== 'signed-in') throw new Error(before.outcome);
    const next = `svp1.${'A'.repeat(42)}E`;
    const change = { sid: before.sid, signInValue: VALUE, newSignInValue: next };
    expect(
      await failure(() => sv.auth.directChangePassword({ ...change, signInValue: next })),
    ).toMatchObject({ code: 'access_denied' });
    const after = await sv.auth.directChangePassword(change);
    if (after.outcome !== 'signed-in') throw new Error(after.outcome);
    expect(after.sid).not.toBe(before.sid);
    expect(await sv.auth.checkSession(before.sid)).toBeNull();
    expect(await failure(() => sv.auth.directChangePassword(change))).toMatchObject({
      code: 'sign_in_again',
    });
  });
});

describe('signing in with a passkey from the app’s own page (sdk §9.10)', () => {
  const answerTo = (challenge: string, id = 'the-passkey') => ({
    id,
    rawId: id,
    type: 'public-key',
    clientExtensionResults: { prf: { results: { first: 'what opens the keys' } } },
    response: {
      clientDataJSON: Buffer.from(JSON.stringify({ challenge })).toString('base64url'),
      authenticatorData: 'x',
      signature: 'x',
    },
  });

  it('gives who signed in, once, and never passes on what opens the keys', async () => {
    const { sv, core } = setup();
    core.setSignIn('u1', { signInValue: VALUE, passkey: 'the-passkey' });
    const begun = await sv.auth.directPasskey();
    expect(begun.rpId).toBe(new URL(core.url).hostname);
    const answer = { continuation: begun.continuation, response: answerTo(begun.challenge) };
    // The fake core throws when it is sent an extension's result.
    const done = await sv.auth.directPasskeyAnswer(answer);
    expect(done).toMatchObject({ outcome: 'signed-in', sub: 'u1' });
    expect(await failure(() => sv.auth.directPasskeyAnswer(answer))).toMatchObject({
      code: 'continuation_expired',
    });
  });

  it('refuses another passkey and another challenge', async () => {
    const { sv, core } = setup();
    core.setSignIn('u1', { signInValue: VALUE, passkey: 'the-passkey' });
    for (const [challenge, id] of [
      [undefined, 'another'],
      ['another', 'the-passkey'],
    ] as const) {
      const begun = await sv.auth.directPasskey();
      const response = answerTo(challenge ?? begun.challenge, id);
      expect(
        await failure(() =>
          sv.auth.directPasskeyAnswer({ continuation: begun.continuation, response }),
        ),
      ).toMatchObject({ code: 'access_denied' });
    }
  });
});
