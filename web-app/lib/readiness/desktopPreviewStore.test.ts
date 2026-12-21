import { describe, expect, it } from "vitest";
import { GUEST_PREVIEW_STORAGE_KEY } from "@/lib/entitlements/paywallGate";
import { DesktopPreviewStore, type DesktopPreviewStorage } from "./desktopPreviewStore";
import { desktopPreviewStorageKey } from "./desktopChapter1";

function memoryStorage(): DesktopPreviewStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("DesktopPreviewStore (isolated desktop Section 1 progress)", () => {
  it("writes only its own namespaced key, never the guest preview slot", () => {
    const storage = memoryStorage();
    const store = new DesktopPreviewStore(storage);
    store.recordCompletion("instant-loop", { xpEarned: 25, unaided: false, completedAt: "2026-12-20T10:00:00Z" });
    expect([...storage.data.keys()]).toEqual([desktopPreviewStorageKey("instant-loop")]);
    expect(storage.data.has(GUEST_PREVIEW_STORAGE_KEY)).toBe(false);
    expect(store.isComplete("instant-loop")).toBe(true);
    expect(store.isComplete("inside-copper-insulation")).toBe(false);
  });

  it("keeps the best result: an assisted rerun never downgrades mastery", () => {
    const store = new DesktopPreviewStore(memoryStorage());
    store.recordCompletion("instant-loop", { xpEarned: 30, unaided: true, completedAt: "2026-12-20T10:00:00Z" });
    const after = store.recordCompletion("instant-loop", { xpEarned: 25, unaided: false, completedAt: "2026-12-20T11:00:00Z" });
    expect(after).toMatchObject({ xpEarned: 30, unaided: true, completions: 2 });
    expect(after.firstCompletedAt).toBe("2026-12-20T10:00:00Z");
    expect(after.lastCompletedAt).toBe("2026-12-20T11:00:00Z");
  });

  it("upgrades an assisted pass to mastery once, without a second completion", () => {
    const store = new DesktopPreviewStore(memoryStorage());
    store.recordCompletion("instant-loop", { xpEarned: 25, unaided: false });
    expect(store.upgradeToUnaided("instant-loop", 30)).toMatchObject({ xpEarned: 30, unaided: true, completions: 1 });
    expect(store.upgradeToUnaided("instant-loop", 30)).toMatchObject({ xpEarned: 30, unaided: true, completions: 1 });
    expect(store.upgradeToUnaided("instant-loop", 10)).toMatchObject({ xpEarned: 30 });
  });

  it("does not invent a completion when upgrading a lesson never finished", () => {
    const storage = memoryStorage();
    const store = new DesktopPreviewStore(storage);
    expect(store.upgradeToUnaided("ship-and-debug", 30)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it("ignores corrupt or mismatched records and survives no storage", () => {
    const storage = memoryStorage();
    storage.setItem(desktopPreviewStorageKey("instant-loop"), "{not json");
    storage.setItem(desktopPreviewStorageKey("wire-first-circuit"), JSON.stringify({ key: "instant-loop", lastCompletedAt: "x" }));
    const store = new DesktopPreviewStore(storage);
    expect(store.read("instant-loop")).toBeNull();
    expect(store.read("wire-first-circuit")).toBeNull();
    const none = new DesktopPreviewStore(null);
    expect(none.recordCompletion("instant-loop", { xpEarned: 30, unaided: true }).xpEarned).toBe(30);
    expect(none.read("instant-loop")).toBeNull();
  });

  it("clear removes only that lesson", () => {
    const storage = memoryStorage();
    const store = new DesktopPreviewStore(storage);
    store.recordCompletion("instant-loop", { xpEarned: 30, unaided: true });
    store.recordCompletion("inside-copper-insulation", { xpEarned: 25, unaided: false });
    store.clear("instant-loop");
    expect(store.isComplete("instant-loop")).toBe(false);
    expect(store.isComplete("inside-copper-insulation")).toBe(true);
  });
});
