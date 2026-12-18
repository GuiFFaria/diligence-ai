/**
 * Polls while something is in flight. Backs off between checks, pauses while the tab is hidden,
 * survives a few transient errors and never leaves a timer behind after `stop()`.
 */

export interface VisibilitySource {
  isHidden(): boolean;
  /** Calls back when visibility changes; returns the unsubscribe function. */
  subscribe(callback: () => void): () => void;
}

export const browserVisibility: VisibilitySource = {
  isHidden: () => typeof document !== "undefined" && document.hidden,
  subscribe(callback) {
    document.addEventListener("visibilitychange", callback);
    return () => document.removeEventListener("visibilitychange", callback);
  },
};

/** Waits (ms) before each successive check; the last value repeats. */
export const DEFAULT_DELAYS = [1500, 2000, 3000, 5000, 8000];
export const DEFAULT_MAX_ERRORS = 5;

export interface PollerOptions {
  /** Runs one check. Resolve `true` while there is still something to wait for. */
  tick: (signal: AbortSignal) => Promise<boolean>;
  delays?: readonly number[];
  /** Consecutive failed checks tolerated before giving up. */
  maxErrors?: number;
  visibility?: VisibilitySource;
  /** A check failed but the poller will try again. */
  onRetrying?: (consecutiveErrors: number) => void;
  /** Too many consecutive failures; the poller has stopped. */
  onGiveUp?: () => void;
  /** The last check said nothing is in flight any more. */
  onIdle?: () => void;
}

export interface Poller {
  /** Starts polling, or restarts the backoff when already running (new work arrived). */
  start(): void;
  stop(): void;
  readonly running: boolean;
}

export function createPoller(options: PollerOptions): Poller {
  const delays = options.delays?.length ? options.delays : DEFAULT_DELAYS;
  const maxErrors = options.maxErrors ?? DEFAULT_MAX_ERRORS;
  const visibility = options.visibility ?? browserVisibility;

  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let unsubscribe: (() => void) | null = null;
  let step = 0;
  let errors = 0;
  /** Distinguishes a check still in flight from one that was stopped and restarted. */
  let generation = 0;

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const schedule = (delay: number) => {
    clearTimer();
    if (!running || visibility.isHidden()) return; // resumed by the visibility listener
    timer = setTimeout(run, delay);
  };

  const finish = () => {
    running = false;
    generation += 1;
    clearTimer();
    controller?.abort();
    controller = null;
    unsubscribe?.();
    unsubscribe = null;
  };

  async function run() {
    timer = null;
    if (!running) return;
    if (visibility.isHidden()) return;
    const mine = generation;
    controller = new AbortController();
    const { signal } = controller;
    let more: boolean;
    try {
      more = await options.tick(signal);
    } catch {
      if (mine !== generation || !running) return;
      errors += 1;
      if (errors > maxErrors) {
        finish();
        options.onGiveUp?.();
        return;
      }
      options.onRetrying?.(errors);
      step += 1;
      schedule(delays[Math.min(step, delays.length - 1)]);
      return;
    }
    if (mine !== generation || !running) return;
    errors = 0;
    if (!more) {
      finish();
      options.onIdle?.();
      return;
    }
    step += 1;
    schedule(delays[Math.min(step, delays.length - 1)]);
  }

  const onVisibility = () => {
    if (!running || visibility.isHidden()) return;
    // Back in view: check now instead of waiting out the rest of the delay.
    clearTimer();
    void run();
  };

  return {
    get running() {
      return running;
    },
    start() {
      if (!running) {
        running = true;
        unsubscribe = visibility.subscribe(onVisibility);
      }
      step = 0;
      errors = 0;
      generation += 1; // a check already in flight is superseded
      controller?.abort();
      schedule(delays[0]);
    },
    stop: finish,
  };
}
