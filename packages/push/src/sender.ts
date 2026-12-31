import { type OutboxPass, runPushOutbox, type RunPushOutboxOptions } from './outbox.js';
import type { PushSettings } from './settings.js';

/** How often a sender looks for what is due by itself: what was put off, and what could not be sent the first time. */
export const SEND_EVERY_MS = 15_000;

export interface PushSender {
  /**
   * Sends all that is due, one pass at a time in this process; several processes do not send one push twice (the lease). Called during a
   * pass, it has that pass look once more. It does not reject for what the store or a push service does.
   */
  now(): Promise<void>;
  /** Goes on doing so by itself. It keeps no process alive that wants to stop. */
  start(): void;
  stop(): void;
}

export interface PushSenderOptions extends Omit<RunPushOutboxOptions, 'settings' | 'now'> {
  readonly settings: PushSettings;
  /** Default {@link SEND_EVERY_MS}. */
  readonly everyMs?: number | undefined;
  /** Milliseconds since the epoch; default the clock. */
  readonly now?: (() => number) | undefined;
  /** What each pass did, in counts only: for the app's log. The package itself logs nothing. */
  readonly onPass?: ((pass: OutboxPass) => void) | undefined;
  /** The store failed; what is due is tried again. The app logs what it knows to hold nothing of a person. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/** Runs the outbox for an app: at once when it is told to (`now`), and on a timer (`start`). */
export function pushSender(options: PushSenderOptions): PushSender {
  const { everyMs = SEND_EVERY_MS, now = Date.now, onPass, onError, ...outbox } = options;
  let running: Promise<void> | undefined;
  let again = false;
  let timer: NodeJS.Timeout | undefined;

  const run = async (): Promise<void> => {
    try {
      do {
        again = false;
        const pass = await runPushOutbox({ ...outbox, now: now() });
        onPass?.(pass);
        // There may be more than one batch.
        if (pass.sent + pass.retry + pass.dropped + pass.forgotten > 0) again = true;
      } while (again);
    } catch (error) {
      onError?.(error);
    } finally {
      // With nothing awaited since `again` was looked at, or a push queued in between would wait for the timer.
      running = undefined;
    }
  };
  const send = (): Promise<void> => {
    again = true;
    return (running ??= run());
  };

  return {
    now: send,
    start() {
      timer ??= setInterval(() => void send(), everyMs).unref();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
  };
}
