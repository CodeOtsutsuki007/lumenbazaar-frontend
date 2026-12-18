import { useState, useEffect } from "react";
import { loadOperatorSnapshot, type OperatorSnapshot } from "@/services/operators";
import type { CapabilityDocument } from "@/services/api/schemas";

export function useOperatorSnapshot() {
  const [snapshot, setSnapshot] = useState<(OperatorSnapshot & { capabilities?: CapabilityDocument | null }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    loadOperatorSnapshot()
      .then((data) => {
        setSnapshot(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });
  }, []);

  return { snapshot, loading, error };
}
