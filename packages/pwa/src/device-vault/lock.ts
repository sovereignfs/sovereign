/**
 * When an open vault locks itself (RFC 0012 §3, "Locking"): after it has gone unused for the idle time, after the page has been
 * hidden for the background time, and when the page is put away. Times are compared, never trusted to timers alone: a suspended
 * installed app runs no timer, so coming back to the page compares now with the last use and with when the page was hidden, as RFC
 * 0006 B2 decides for the lock at core. Everything the page offers comes through `LockEnvironment`, resolved when a vault opens, never
 * when the module is imported.
 */
import type { VaultSettings } from './types.js';

export interface LockEnvironment {
  now(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  /** Whether the page is being shown. */
  visible(): boolean;
  /** `visibilitychange`: returns how to stop listening. */
  onVisibility(listener: () => void): () => void;
  /** `pagehide`: returns how to stop listening. */
  onPageHide(listener: () => void): () => void;
}

/** The page's own clock, timers and events. Called when a vault opens; with no window it listens to nothing. */
export function browserEnvironment(): LockEnvironment {
  const doc = typeof document === 'undefined' ? undefined : document;
  const win = typeof window === 'undefined' ? undefined : window;
  return {
    now: () => Date.now(),
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    visible: () => doc?.visibilityState !== 'hidden',
    onVisibility: (listener) => {
      doc?.addEventListener('visibilitychange', listener);
      return () => doc?.removeEventListener('visibilitychange', listener);
    },
    onPageHide: (listener) => {
      win?.addEventListener('pagehide', listener);
      return () => win?.removeEventListener('pagehide', listener);
    },
  };
}

export interface LockManager {
  /** Starts watching an open vault. */
  start(): void;
  /** The vault was used: the idle time starts again. */
  touch(): void;
  /** Stops watching. Safe to call twice. */
  stop(): void;
}

/** Calls `lock` when the vault should lock. `settings` is read each time, so a change takes effect at once. */
export function createLockManager(
  environment: LockEnvironment,
  settings: () => VaultSettings,
  lock: () => void,
): LockManager {
  let running = false;
  let lastUse = 0;
  let hiddenAt: number | undefined;
  let idleTimer: unknown;
  let hiddenTimer: unknown;
  let removers: Array<() => void> = [];

  const clearTimers = () => {
    if (idleTimer !== undefined) environment.clearTimer(idleTimer);
    if (hiddenTimer !== undefined) environment.clearTimer(hiddenTimer);
    idleTimer = undefined;
    hiddenTimer = undefined;
  };

  const expired = () => {
    const { idleLockMs, backgroundLockMs } = settings();
    const now = environment.now();
    return (
      now - lastUse >= idleLockMs || (hiddenAt !== undefined && now - hiddenAt >= backgroundLockMs)
    );
  };

  const arm = () => {
    if (idleTimer !== undefined) environment.clearTimer(idleTimer);
    const { idleLockMs } = settings();
    idleTimer = environment.setTimer(
      check,
      Math.max(idleLockMs - (environment.now() - lastUse), 0),
    );
  };

  // A timer that fires early or late is no matter: the stored times decide.
  function check() {
    if (!running) return;
    if (expired()) lock();
    else arm();
  }

  const onVisibility = () => {
    if (!running) return;
    if (!environment.visible()) {
      hiddenAt ??= environment.now();
      if (hiddenTimer !== undefined) environment.clearTimer(hiddenTimer);
      // What is left of the background time from when the page was first hidden, not a whole one from now.
      const left = settings().backgroundLockMs - (environment.now() - hiddenAt);
      hiddenTimer = environment.setTimer(check, Math.max(left, 0));
      return;
    }
    if (expired()) {
      lock();
      return;
    }
    hiddenAt = undefined;
    if (hiddenTimer !== undefined) environment.clearTimer(hiddenTimer);
    hiddenTimer = undefined;
    arm();
  };

  return {
    start() {
      if (running) return;
      running = true;
      lastUse = environment.now();
      hiddenAt = undefined;
      removers = [
        environment.onVisibility(onVisibility),
        environment.onPageHide(() => {
          if (running) lock();
        }),
      ];
      arm();
      if (!environment.visible()) onVisibility();
    },
    touch() {
      if (!running) return;
      lastUse = environment.now();
      arm();
    },
    stop() {
      running = false;
      clearTimers();
      for (const remove of removers) remove();
      removers = [];
      hiddenAt = undefined;
    },
  };
}
