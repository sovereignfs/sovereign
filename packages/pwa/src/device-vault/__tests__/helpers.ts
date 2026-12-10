import { createHmac, randomBytes } from 'node:crypto';
import { toBase64Url } from '../bytes';
import type { LockEnvironment } from '../lock';
import type { PasskeyCredentials } from '../passkey';

/** What a passkey gives with the PRF extension: `create` with the new credential, only on `get`, or nothing at all. */
export type PrfMode = 'create' | 'get' | 'none';

const domError = (name: string) => Object.assign(new Error(name), { name });

/**
 * A passkey provider of this test's own, as `navigator.credentials` sees one: each credential has a secret, and its PRF output is an
 * HMAC of the input with that secret, so the same credential and input always agree and no two credentials do.
 */
export function fakePasskeys(mode: PrfMode = 'create') {
  const secrets = new Map<string, Buffer>();
  const calls = {
    create: [] as CredentialCreationOptions[],
    get: [] as CredentialRequestOptions[],
  };
  const state = {
    mode,
    /** The next call throws a `NotAllowedError`, as when the person closes the sheet. */
    cancelNext: false,
    /** `get` answers with this credential instead of the first allowed one. */
    answerWith: undefined as string | undefined,
  };

  const output = (id: string, salt: Uint8Array) =>
    new Uint8Array(
      createHmac('sha256', secrets.get(id) as Buffer)
        .update('WebAuthn PRF\0')
        .update(salt)
        .digest(),
    ).buffer;
  const credential = (id: string, prf: ArrayBuffer | undefined, enabled?: boolean) => ({
    rawId: new Uint8Array(Buffer.from(id, 'base64url')).buffer,
    getClientExtensionResults: () => ({
      prf: {
        ...(enabled === undefined ? {} : { enabled }),
        ...(prf ? { results: { first: prf } } : {}),
      },
    }),
  });

  const credentials: PasskeyCredentials = {
    create: (options) => {
      calls.create.push(options as CredentialCreationOptions);
      if (state.cancelNext) {
        state.cancelNext = false;
        return Promise.reject(domError('NotAllowedError'));
      }
      const rawId = randomBytes(16);
      const id = toBase64Url(rawId);
      secrets.set(id, randomBytes(32));
      const extensions = options?.publicKey?.extensions as unknown as {
        prf: { eval: { first: Uint8Array } };
      };
      return Promise.resolve(
        credential(
          id,
          state.mode === 'create' ? output(id, extensions.prf.eval.first) : undefined,
          state.mode === 'create' ? true : undefined,
        ) as unknown as Credential,
      );
    },
    get: (options) => {
      calls.get.push(options as CredentialRequestOptions);
      if (state.cancelNext) {
        state.cancelNext = false;
        return Promise.reject(domError('NotAllowedError'));
      }
      const publicKey = options?.publicKey as PublicKeyCredentialRequestOptions;
      const allowed = (publicKey.allowCredentials ?? []).map((one) =>
        toBase64Url(new Uint8Array(one.id as ArrayBuffer)),
      );
      const id = state.answerWith ?? allowed[0];
      if (!id || !secrets.has(id)) return Promise.reject(domError('NotAllowedError'));
      const extensions = publicKey.extensions as unknown as {
        prf: { evalByCredential: Record<string, { first: Uint8Array }> };
      };
      const input = extensions.prf.evalByCredential[id];
      return Promise.resolve(
        credential(
          id,
          state.mode === 'none' || !input ? undefined : output(id, input.first),
        ) as unknown as Credential,
      );
    },
  };
  return { credentials, calls, state, secrets };
}

/**
 * A page's clock, timers and events, run by hand. `advance` moves time and fires the timers that fall due, in order; `suspend`
 * moves time and fires nothing, as a phone does with an installed app in the background.
 */
export function fakePage() {
  let time = 1_000_000;
  let isVisible = true;
  let nextHandle = 1;
  const timers = new Map<number, { due: number; run: () => void }>();
  const visibility = new Set<() => void>();
  const pagehide = new Set<() => void>();

  const environment: LockEnvironment = {
    now: () => time,
    setTimer: (run, ms) => {
      const handle = nextHandle++;
      timers.set(handle, { due: time + ms, run });
      return handle;
    },
    clearTimer: (handle) => {
      timers.delete(handle as number);
    },
    visible: () => isVisible,
    onVisibility: (listener) => {
      visibility.add(listener);
      return () => visibility.delete(listener);
    },
    onPageHide: (listener) => {
      pagehide.add(listener);
      return () => pagehide.delete(listener);
    },
  };

  const advance = (ms: number) => {
    const target = time + ms;
    for (;;) {
      const next = [...timers.entries()]
        .filter(([, timer]) => timer.due <= target)
        .sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      timers.delete(next[0]);
      time = Math.max(time, next[1].due);
      next[1].run();
    }
    time = target;
  };

  return {
    environment,
    now: () => time,
    advance,
    suspend: (ms: number) => {
      time += ms;
    },
    hide: () => {
      isVisible = false;
      for (const listener of [...visibility]) listener();
    },
    show: () => {
      isVisible = true;
      for (const listener of [...visibility]) listener();
    },
    pagehide: () => {
      for (const listener of [...pagehide]) listener();
    },
    listeners: () => visibility.size + pagehide.size,
    timers: () => timers.size,
  };
}

export const PASSPHRASE = 'a long passphrase for tests';
