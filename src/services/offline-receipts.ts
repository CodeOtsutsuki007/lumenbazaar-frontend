import { receiptSchema, type Receipt } from "@/services/api/schemas";

const CACHE_PREFIX = "lumenbazaar:finalized-receipt:v1:";
export type CachedReceipt = { receipt: Receipt; cachedAt: string };
type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storage(): StorageLike | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readCachedReceipt(
  id: string,
  target: StorageLike | undefined = storage()
): CachedReceipt | undefined {
  try {
    const raw = target?.getItem(CACHE_PREFIX + encodeURIComponent(id));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { receipt?: unknown; cachedAt?: unknown };
    const receipt = receiptSchema.safeParse(parsed.receipt);
    if (
      !receipt.success ||
      receipt.data.id !== id ||
      receipt.data.status !== "finalized" ||
      typeof parsed.cachedAt !== "string"
    )
      return undefined;
    return { receipt: receipt.data, cachedAt: parsed.cachedAt };
  } catch {
    return undefined;
  }
}

export function cacheFinalizedReceipt(
  receipt: Receipt,
  target: StorageLike | undefined = storage(),
  now = new Date()
): void {
  if (receipt.status !== "finalized") return;
  try {
    target?.setItem(
      CACHE_PREFIX + encodeURIComponent(receipt.id),
      JSON.stringify({ receipt, cachedAt: now.toISOString() })
    );
  } catch {
    /* Private browsing or quota limits: online receipt remains usable. */
  }
}
