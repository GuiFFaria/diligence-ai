"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api/errors";

export type Resource<T> =
  | { status: "loading" }
  | { status: "error"; error: ApiError }
  | { status: "ready"; data: T };

type Settled<T> = { key: string; attempt: number; value: Exclude<Resource<T>, { status: "loading" }> };

/**
 * Loads data for `key`, aborting the previous request when it changes.
 * `key` null means "nothing to load". A result for an older key (or an older
 * reload) is never returned: it reads as loading until the new one settles.
 */
export function useResource<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
): { resource: Resource<T>; reload: () => void } {
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ key, attempt, value: { status: "ready", data } });
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        const error = cause instanceof ApiError ? cause : new ApiError(0, "Network error");
        setSettled({ key, attempt, value: { status: "error", error } });
      },
    );
    return () => controller.abort();
    // `load` is expected to be stable per key; the key and attempt drive reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = settled && settled.key === key && settled.attempt === attempt ? settled.value : null;
  return { resource: current ?? { status: "loading" }, reload };
}
