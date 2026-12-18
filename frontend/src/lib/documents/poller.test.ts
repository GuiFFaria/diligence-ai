import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller, type VisibilitySource } from "./poller";

function visibility(initiallyHidden = false) {
  let hidden = initiallyHidden;
  const listeners = new Set<() => void>();
  const source: VisibilitySource = {
    isHidden: () => hidden,
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return {
    source,
    listeners,
    set(value: boolean) {
      hidden = value;
      listeners.forEach((cb) => cb());
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const DELAYS = [100, 200, 400];

describe("createPoller", () => {
  it("checks, backs off, and stops once nothing is in flight", async () => {
    const results = [true, true, false];
    const tick = vi.fn(async () => results.shift() ?? false);
    const onIdle = vi.fn();
    const poller = createPoller({ tick, delays: DELAYS, visibility: visibility().source, onIdle });
    poller.start();

    await vi.advanceTimersByTimeAsync(99);
    expect(tick).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(199);
    expect(tick).toHaveBeenCalledTimes(1); // second wait is 200, not 100
    await vi.advanceTimersByTimeAsync(1);
    expect(tick).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(400);
    expect(tick).toHaveBeenCalledTimes(3);

    expect(onIdle).toHaveBeenCalledTimes(1);
    expect(poller.running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it("keeps the last delay once the schedule runs out", async () => {
    const tick = vi.fn(async () => true);
    const poller = createPoller({ tick, delays: [10, 20], visibility: visibility().source });
    poller.start();
    await vi.advanceTimersByTimeAsync(10 + 20 + 20 + 20);
    expect(tick).toHaveBeenCalledTimes(4);
    poller.stop();
  });

  it("leaves no timer behind after stop (unmount)", async () => {
    const tick = vi.fn(async () => true);
    const vis = visibility();
    const poller = createPoller({ tick, delays: DELAYS, visibility: vis.source });
    poller.start();
    await vi.advanceTimersByTimeAsync(100);
    poller.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(vis.listeners.size).toBe(0);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it("aborts a check in flight when stopped and ignores its late result", async () => {
    let signalSeen: AbortSignal | undefined;
    let resolve!: (more: boolean) => void;
    const tick = vi.fn((signal: AbortSignal) => {
      signalSeen = signal;
      return new Promise<boolean>((r) => (resolve = r));
    });
    const poller = createPoller({ tick, delays: DELAYS, visibility: visibility().source });
    poller.start();
    await vi.advanceTimersByTimeAsync(100);
    poller.stop();
    expect(signalSeen?.aborted).toBe(true);
    resolve(true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("survives transient errors and recovers", async () => {
    const outcomes: (boolean | Error)[] = [new Error("net"), new Error("net"), true, false];
    const tick = vi.fn(async () => {
      const next = outcomes.shift();
      if (next instanceof Error) throw next;
      return next ?? false;
    });
    const onRetrying = vi.fn();
    const onGiveUp = vi.fn();
    const onIdle = vi.fn();
    const poller = createPoller({ tick, delays: [10], maxErrors: 3, visibility: visibility().source, onRetrying, onGiveUp, onIdle });
    poller.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(onRetrying.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    expect(onGiveUp).not.toHaveBeenCalled();
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("gives up after too many consecutive errors and stops cleanly", async () => {
    const tick = vi.fn(async () => {
      throw new Error("down");
    });
    const onGiveUp = vi.fn();
    const poller = createPoller({ tick, delays: [10], maxErrors: 2, visibility: visibility().source, onGiveUp });
    poller.start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tick).toHaveBeenCalledTimes(3); // initial + 2 retries tolerated, the third failure gives up
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    expect(poller.running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("pauses while the tab is hidden and checks at once when it is shown", async () => {
    const tick = vi.fn(async () => true);
    const vis = visibility();
    const poller = createPoller({ tick, delays: [100], visibility: vis.source });
    poller.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(tick).toHaveBeenCalledTimes(1);

    vis.set(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(tick).toHaveBeenCalledTimes(1); // the wake-up that was due finds the tab hidden and does nothing
    expect(vi.getTimerCount()).toBe(0);

    vis.set(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(tick).toHaveBeenCalledTimes(2);
    poller.stop();
  });

  it("does not poll at all when started in a hidden tab", async () => {
    const tick = vi.fn(async () => true);
    const vis = visibility(true);
    const poller = createPoller({ tick, delays: [10], visibility: vis.source });
    poller.start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tick).not.toHaveBeenCalled();
    vis.set(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(tick).toHaveBeenCalledTimes(1);
    poller.stop();
  });

  it("start() while running restarts the backoff instead of stacking timers", async () => {
    const tick = vi.fn(async () => true);
    const poller = createPoller({ tick, delays: [100, 1000], visibility: visibility().source });
    poller.start();
    await vi.advanceTimersByTimeAsync(100); // first check, next wait would be 1000
    poller.start();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(tick).toHaveBeenCalledTimes(2);
    poller.stop();
  });
});
