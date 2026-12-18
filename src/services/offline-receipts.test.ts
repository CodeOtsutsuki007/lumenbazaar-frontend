import { describe, expect, it } from "vitest";
import { demoReceipts } from "@/fixtures/lumenbazaar";
import { cacheFinalizedReceipt, readCachedReceipt } from "@/services/offline-receipts";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  };
}

describe("offline receipt cache", () => {
  it("stores only finalized receipts and returns their freshness", () => {
    const storage = createStorage();
    const receipt = demoReceipts[0]!;
    cacheFinalizedReceipt(receipt, storage, new Date("2026-12-17T10:00:00.000Z"));
    expect(readCachedReceipt(receipt.id, storage)).toEqual({
      receipt,
      cachedAt: "2026-12-17T10:00:00.000Z"
    });
  });

  it("never caches a pending receipt", () => {
    const storage = createStorage();
    const pending = {
      ...demoReceipts[0]!,
      id: "pending_receipt",
      status: "pending" as const,
      transactionHash: null,
      ledger: null,
      settledAt: null
    };
    cacheFinalizedReceipt(pending, storage);
    expect(readCachedReceipt(pending.id, storage)).toBeUndefined();
  });

  it("rejects a cache entry that does not match the requested receipt id", () => {
    const storage = createStorage();
    cacheFinalizedReceipt(demoReceipts[0]!, storage);
    expect(readCachedReceipt("another-id", storage)).toBeUndefined();
  });
});
