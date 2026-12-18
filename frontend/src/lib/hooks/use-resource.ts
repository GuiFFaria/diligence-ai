"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api/errors";

export type Resource<T> =
  | { status: "loading" }
  | { status: "error"; error: ApiError }
  | { status: "ready"; data: T };

/**
 * Loads data for `key`, aborting the previous request when it changes.
 * `key` null means "nothing to load" and stays in the loading state.
 */
export function useResource<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
): { resource: Resource<T>; reload: () => void } {
  const [resource, setResource] = useState<Resource<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    // Re-entering the loading state is what the effect's own key change means.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResource({ status: "loading" });
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResource({ status: "ready", data });
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setResource({
          status: "error",
          error: cause instanceof ApiError ? cause : new ApiError(0, "Network error"),
        });
      },
    );
    return () => controller.abort();
    // `load` is expected to be stable per key; the key and attempt drive reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { resource, reload };
}
