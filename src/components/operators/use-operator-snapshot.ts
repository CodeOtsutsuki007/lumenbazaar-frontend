import { useState, useEffect, useCallback, useRef } from "react";
import { loadOperatorSnapshot, type OperatorSnapshot } from "@/services/operators";
import type { CapabilityDocument } from "@/services/api/schemas";
import {
  loadOperatorRefreshInterval,
  saveOperatorRefreshInterval,
  type OperatorRefreshInterval,
  type OperatorViewKey
} from "@/services/settings";

export function useOperatorSnapshot(viewKey: OperatorViewKey = "dashboard") {
  const [snapshot, setSnapshot] = useState<(OperatorSnapshot & { capabilities?: CapabilityDocument | null }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [refreshInterval, setRefreshIntervalState] = useState<OperatorRefreshInterval>(() =>
    loadOperatorRefreshInterval(viewKey)
  );
  const [lastSuccessfulRefresh, setLastSuccessfulRefresh] = useState<string | null>(null);
  const consecutiveFailuresRef = useRef(0);

  const setRefreshInterval = useCallback(
    (interval: OperatorRefreshInterval) => {
      saveOperatorRefreshInterval(viewKey, interval);
      setRefreshIntervalState(interval);
    },
    [viewKey]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadOperatorSnapshot();
        setSnapshot(data);
        setLoading(false);
      setError(null);
      const nowStr = new Date().toISOString();
      setLastSuccessfulRefresh(nowStr);
      consecutiveFailuresRef.current = 0;
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj);
        setLoading(false);
      consecutiveFailuresRef.current += 1;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (refreshInterval === 0) {
      return;
    }

    let timeoutId: NodeJS.Timeout;

    const poll = async () => {
      const baseMs = refreshInterval * 1000;
      const failures = consecutiveFailuresRef.current;
      const backoffMultiplier = failures > 0 ? Math.min(Math.pow(2, failures - 1), 10) : 1;
      const delayMs = baseMs * backoffMultiplier;

      timeoutId = setTimeout(async () => {
        try {
          const data = await loadOperatorSnapshot();
          setSnapshot(data);
          setError(null);
          const nowStr = new Date().toISOString();
          setLastSuccessfulRefresh(nowStr);
          consecutiveFailuresRef.current = 0;
        } catch (err) {
          const errorObj = err instanceof Error ? err : new Error(String(err));
          setError(errorObj);
          consecutiveFailuresRef.current += 1;
        } finally {
          poll();
        }
      }, delayMs);
    };

    poll();

    return () => {
      clearTimeout(timeoutId);
    };
  }, [refreshInterval]);

  return {
    snapshot,
    loading,
    error,
    refreshInterval,
    setRefreshInterval,
    lastSuccessfulRefresh,
    refresh
  };
}
