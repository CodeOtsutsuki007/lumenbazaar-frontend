import { describe, it, expect, beforeEach } from "vitest";
import { loadSavedResourceSnapshot, saveSavedResourceSnapshot, removeSavedResourceSnapshot, type SavedResourceSnapshot } from "./bookmarks";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => { map.set(key, val); },
    removeItem: (key: string) => { map.delete(key); },
    clear: () => { map.clear(); }
  };
}

describe("Saved resource snapshots", () => {
  let storage: ReturnType<typeof memoryStorage>;

  beforeEach(() => {
    storage = memoryStorage();
});

  it("persists and loads snapshot correctly", () => {
    const snapshot: SavedResourceSnapshot = {
      price: "100",
      asset: "USDC:G...",
      endpoint: "https://api.example/v1",
      schema: "{}",
      availability: "active",
      capturedAt: Date.now()
    };

    saveSavedResourceSnapshot("res_1", snapshot, storage);
    const loaded = loadSavedResourceSnapshot("res_1", storage);
    expect(loaded).toEqual(snapshot);
  });

  it("removes snapshot correctly", () => {
    const snapshot: SavedResourceSnapshot = {
      price: "100",
      asset: "USDC:G...",
      endpoint: "https://api.example/v1",
      schema: "{}",
      availability: "active",
      capturedAt: Date.now()
    };

    saveSavedResourceSnapshot(
      "res_1",
      snapshot,
      storage
    );
    removeSavedResourceSnapshot("res_1", storage);
    expect(loadSavedResourceSnapshot("res_1", storage)).toBeNull();
  });
});
