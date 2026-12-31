import { afterEach, describe, expect, it, vi } from 'vitest';
import { generatePushKeys } from '../keys';
import { enqueuePush } from '../outbox';
import { pushSender, SEND_EVERY_MS } from '../sender';
import type { PushSettings } from '../settings';
import type { PushStore } from '../store';
import { memoryPushStore, sampleSubscription } from '../testing';

const settings: PushSettings = { ...generatePushKeys(), subject: 'https://app.example.com' };
const T0 = 1_800_000_000_000;
// RFC 8291's example receiver, so a push can be encrypted.
const device = {
  endpoint: sampleSubscription(1).endpoint,
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};
const queue = (store: PushStore, times = 1) =>
  Promise.all(
    Array.from({ length: times }, () =>
      enqueuePush(store, { account: 'sama', message: { title: 'Hi' }, now: T0 }),
    ),
  );
async function withDevice() {
  const store = memoryPushStore();
  await store.saveDevice('sama', device, T0);
  return store;
}
const taken = () => vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }));
afterEach(() => void vi.useRealTimers());

describe('pushSender', () => {
  it('sends all that is due, in as many batches as it takes, and says what it did', async () => {
    const store = await withDevice();
    await queue(store, 5);
    const [fetch, onPass] = [taken(), vi.fn()];
    await pushSender({ store, settings, fetch, now: () => T0, batch: 2, onPass }).now();
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(onPass.mock.calls.map(([pass]) => pass.sent)).toEqual([2, 2, 1, 0]);
  });

  it('runs one pass at a time, which looks again for what came meanwhile', async () => {
    const store = await withDevice();
    await queue(store);
    let atOnce = 0;
    let most = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      most = Math.max(most, (atOnce += 1));
      if (fetch.mock.calls.length === 1) {
        await queue(store);
        void sender.now();
      }
      atOnce -= 1;
      return new Response(null, { status: 201 });
    });
    const sender = pushSender({ store, settings, fetch, now: () => T0 });
    await sender.now();
    expect([fetch.mock.calls.length, most]).toEqual([2, 1]);
  });

  it('leaves nothing for the timer that is queued as a pass ends', async () => {
    const store = await withDevice();
    const fetch = taken();
    const sender = pushSender({ store, settings, fetch, now: () => T0 });
    // At every step a pass may be at, down to one microtask after its last look.
    for (let steps = 0; steps < 30; steps += 1) {
      fetch.mockClear();
      const first = sender.now();
      await store.enqueue([
        {
          id: `p${steps}`,
          account: 'sama',
          endpoint: device.endpoint,
          message: { title: 'Hi' },
          dueAt: T0,
          expiresAt: T0 + 9e6,
        },
      ]);
      for (let step = 0; step < steps; step += 1) await Promise.resolve();
      await sender.now();
      await first;
      expect(fetch, `after ${steps} steps`).toHaveBeenCalledTimes(1);
    }
  });

  it('does not reject when the store fails, says so, and goes on the next time', async () => {
    const store = await withDevice();
    await queue(store);
    const failure = new Error('no database');
    const claim = vi.spyOn(store, 'claim').mockRejectedValueOnce(failure);
    const [fetch, onError] = [taken(), vi.fn()];
    const sender = pushSender({ store, settings, fetch, now: () => T0, onError });
    await sender.now();
    expect(onError).toHaveBeenCalledWith(failure);
    await sender.now();
    expect(claim.mock.calls.length).toBeGreaterThan(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('sends by itself once started, once however often, and not once stopped', async () => {
    vi.useFakeTimers();
    const store = await withDevice();
    const claim = vi.spyOn(store, 'claim');
    const sender = pushSender({ store, settings, fetch: taken(), now: () => T0 });
    sender.start();
    sender.start();
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
    expect(claim).toHaveBeenCalledTimes(1);
    sender.stop();
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 3);
    expect(claim).toHaveBeenCalledTimes(1);
  });

  it('sends everything with one urgency, normal unless the app says otherwise', async () => {
    for (const urgency of [undefined, 'high'] as const) {
      const store = await withDevice();
      await queue(store);
      const fetch = taken();
      await pushSender({
        store,
        settings,
        fetch,
        now: () => T0,
        ...(urgency && { urgency }),
      }).now();
      const headers = new Headers(fetch.mock.calls[0]?.[1]?.headers);
      expect(headers.get('urgency')).toBe(urgency ?? 'normal');
    }
  });
});
