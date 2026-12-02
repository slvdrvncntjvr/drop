import { useEffect } from "react";

export function usePolling(refresh: (signal: AbortSignal) => Promise<void>, intervalMs: number) {
  useEffect(() => {
    const controller = new AbortController();
    let timeout: number;
    async function poll() {
      try {
        await refresh(controller.signal);
      } catch {
        // The next poll retries transient network errors.
      } finally {
        if (!controller.signal.aborted) timeout = window.setTimeout(poll, intervalMs);
      }
    }
    timeout = window.setTimeout(poll, 150);
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [refresh, intervalMs]);
}
