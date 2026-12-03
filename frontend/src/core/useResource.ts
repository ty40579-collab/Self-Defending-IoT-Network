/**
 * core/useResource.ts
 * ------------------------------------------------------------
 * Loads one backend route and decides how honestly the UI may
 * present it:
 *
 *   loading — request in flight
 *   live    — backend answered, data is real
 *   demo    — backend unreachable, a clearly-labelled
 *             demonstration dataset is shown instead
 *   error   — backend unreachable and no demo dataset exists
 *
 * The demo dataset is NEVER presented as live: every consumer
 * receives `isDemo` and must badge the surface accordingly.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiError, ApiResult } from "./api";

export type ResourceStatus = "loading" | "live" | "demo" | "error";

export interface Resource<T> {
  data: T;
  status: ResourceStatus;
  error?: ApiError;
  isDemo: boolean;
  isLoading: boolean;
  refetch: () => void;
}

export function useResource<T>(
  loader: (signal: AbortSignal) => Promise<ApiResult<T>>,
  sample: T | null,
  deps: readonly unknown[] = [],
  pollMs = 0,
): Resource<T> {
  const [status, setStatus] = useState<ResourceStatus>("loading");
  const [data, setData] = useState<T>(() => (sample ?? (undefined as unknown)) as T);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const run = async () => {
      setStatus((s) => (s === "loading" ? s : "loading"));
      const res = await loaderRef.current(controller.signal);
      if (cancelled) return;
      if (res.ok) {
        setData(res.data);
        setError(undefined);
        setStatus("live");
      } else if (res.error.kind === "aborted") {
        return;
      } else if (sample !== null) {
        setData(sample);
        setError(res.error);
        setStatus("demo");
      } else {
        setError(res.error);
        setStatus("error");
      }
    };

    void run();

    let timer = 0;
    if (pollMs > 0) {
      timer = window.setInterval(() => void run(), pollMs);
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (timer) window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, pollMs]);

  return {
    data,
    status,
    error,
    isDemo: status === "demo",
    isLoading: status === "loading",
    refetch,
  };
}

/** Resolve an endpoint with an explicit manual refresh (no polling). */
export function useAction<Args extends unknown[], R>(
  fn: (...args: Args) => Promise<R>,
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (...args: Args): Promise<R | null> => {
      setPending(true);
      setError(null);
      try {
        return await fn(...args);
      } catch (e) {
        setError((e as Error)?.message || "Operation failed");
        return null;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );
  return { run, pending, error, setError };
}
