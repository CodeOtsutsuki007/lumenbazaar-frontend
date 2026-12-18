"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { ErrorState, LoadingState } from "@/components/ui/surfaces";
import { apiClient } from "@/services/api/client";
import { normalizeUiError } from "@/services/ui-state";
import { cacheFinalizedReceipt, readCachedReceipt } from "@/services/offline-receipts";

import { ReceiptDetailSummary } from "./receipt-detail-summary";

export function ReceiptDetailPage({ receiptId }: { receiptId: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cached = readCachedReceipt(receiptId);
  const { data, error, isLoading, refetch } = useQuery({
    queryFn: async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const offline = readCachedReceipt(receiptId);
        if (offline) return offline.receipt;
        throw new Error("No saved finalized receipt is available offline.");
      }
      const receipt = await apiClient.getReceipt(receiptId);
      cacheFinalizedReceipt(receipt);
      return receipt;
    },
    queryKey: ["receipt", receiptId],
    initialData: cached?.receipt
  });

  // Move focus to the receipt heading once data arrives so keyboard and
  // screen-reader users are oriented without losing context after the async
  // transition from loading to content.
  useEffect(() => {
    if (data !== undefined) {
      headingRef.current?.focus();
    }
  }, [data]);

  if (isLoading) {
    return <LoadingState label="Loading receipt details" />;
  }

  if (error !== null && data === undefined) {
    const state = normalizeUiError(error, {
      code: "RECEIPT_UNAVAILABLE",
      description:
        "The receipt could not be retrieved from the backend. Please verify the receipt ID and try again.",
      title: "Receipt unavailable"
    });

    return (
      <div aria-live="assertive" aria-relevant="additions text" role="alert">
        <ErrorState
          code={state.code}
          description={state.description}
          onRetry={() => void refetch()}
          requestId={state.requestId}
          title={state.title}
        />
      </div>
    );
  }

  if (data === undefined) {
    return <LoadingState label="Loading receipt details" />;
  }

  return (
    <div className="space-y-5">
      {typeof navigator !== "undefined" && !navigator.onLine ? (
        <p
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          role="status"
        >
          Offline read-only copy
          {cached ? " saved " + new Date(cached.cachedAt).toLocaleString() : ""}. Only finalized
          receipt evidence is saved. Reconnect to confirm the latest status.
        </p>
      ) : null}
      {error !== null && data !== undefined ? (
        <p className="text-sm text-amber-800" role="status">
          Showing the last saved receipt because refresh failed. Reconnect to confirm the latest
          status.
        </p>
      ) : null}
      <div aria-live="polite" aria-relevant="additions text" role="status">
        <ReceiptDetailSummary headingRef={headingRef} receipt={data} />
      </div>
    </div>
  );
}
