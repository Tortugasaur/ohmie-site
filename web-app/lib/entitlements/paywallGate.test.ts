import { describe, expect, it } from "vitest";
import {
  clearSharedComputerUserStorage,
  COPPA_STORAGE_KEY,
  readCoppaStatus,
  readCoppaStatusFromUser,
  writeCoppaStatus,
} from "../auth/coppaStorage";
import { SFX_MUTED_STORAGE_KEY } from "../curriculum/sfx";
import { hasRequiredSnapshotFields } from "../sync/progressSync";
import {
  checkProEntitlement,
  evaluateLessonAccess,
  GUEST_PREVIEW_STORAGE_KEY,
  GuestPreviewStore,
  mergeGuestPreviewIntoSnapshot,
  resolveProEntitlement,
  type EntitlementSupabaseLike,
  type StorageLike,
} from "./paywallGate";

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
}

describe("GuestPreviewStore & 1-lesson free preview cap", () => {
  it("records the first completed preview lesson and refuses overwriting after cap is reached", () => {
    const storage = new MemoryStorage();
    const store = new GuestPreviewStore(storage);

    expect(store.hasUsedPreview()).toBe(false);
    expect(store.read().completedLessonId).toBeNull();

    const first = store.recordCompletion({
      lessonId: 4000,
      subjectId: "programming",
      xpEarned: 25,
      completedAt: "2026-12-12T20:00:00.000Z",
    });
    expect(first.completedLessonId).toBe(4000);
    expect(first.xpEarned).toBe(25);
    expect(store.hasUsedPreview()).toBe(true);

    // Attempting a second preview lesson keeps the first record intact
    const second = store.recordCompletion({
      lessonId: 4001,
      subjectId: "programming",
      xpEarned: 30,
    });
    expect(second.completedLessonId).toBe(4000);
    expect(second.xpEarned).toBe(25);

    store.clear();
    expect(store.hasUsedPreview()).toBe(false);
    expect(storage.has(GUEST_PREVIEW_STORAGE_KEY)).toBe(false);
  });
});

describe("mergeGuestPreviewIntoSnapshot (ProgressSync v2 safety)", () => {
  it("merges guest preview XP + completedLesson while preserving all unknown iOS-only keys and all 13 required v2 keys", () => {
    const iosRemoteSnapshot: Record<string, unknown> = {
      xp: 120,
      coins: 50,
      streak: 3,
      lastStreakDay: "2026-12-11",
      completedLessons: [10, 20],
      ownedSkins: ["classic", "neon"],
      selectedSkin: "neon",
      selectedTopicID: "circuits",
      soundOn: false,
      hapticsOn: true,
      hasSeenFirstMistakeModal: true,
      completedLessonToday: false,
      dailyQuestDone: false,
      savedDay: "2026-12-11",
      // iOS-only nested subsystems that Web MUST preserve untouched:
      ohmieWorld: { islandLevel: 4, unlockedBuildings: ["lab", "tower"] },
      ohmieCity: { powerGrid: [1, 0, 1] },
      roverWorkshop: { chassis: "mk2", wheels: 6 },
      gameSaves: { faultFinder: { bestScore: 980 } },
      savedItems: ["formula_ohms_law"],
      customFutureKey: { nested: true },
    };

    const guestState = {
      completedLessonId: 4000,
      subjectId: "programming",
      xpEarned: 25,
      completedAt: "2026-12-12T20:00:00.000Z",
    };

    const merged = mergeGuestPreviewIntoSnapshot(iosRemoteSnapshot, guestState, "2026-12-12");

    expect(hasRequiredSnapshotFields(merged)).toBe(true);
    expect(merged.xp).toBe(145);
    expect(merged.completedLessons).toEqual([10, 20, 4000]);
    expect(merged.completedLessonToday).toBe(true);
    expect(merged.selectedSkin).toBe("neon");
    expect(merged.soundOn).toBe(false);
    expect(merged.streak).toBe(4);
    expect(merged.lastStreakDay).toBe("2026-12-12");

    // Verify all iOS-only keys survive untouched
    expect(merged.ohmieWorld).toEqual({ islandLevel: 4, unlockedBuildings: ["lab", "tower"] });
    expect(merged.ohmieCity).toEqual({ powerGrid: [1, 0, 1] });
    expect(merged.roverWorkshop).toEqual({ chassis: "mk2", wheels: 6 });
    expect(merged.gameSaves).toEqual({ faultFinder: { bestScore: 980 } });
    expect(merged.savedItems).toEqual(["formula_ohms_law"]);
    expect(merged.customFutureKey).toEqual({ nested: true });

    // Re-merging the same guest lesson is idempotent (does not double-add XP)
    const mergedAgain = mergeGuestPreviewIntoSnapshot(merged, guestState, "2026-12-12");
    expect(mergedAgain.xp).toBe(145);
    expect(mergedAgain.completedLessons).toEqual([10, 20, 4000]);
  });

  it("does not revive a broken remote streak (lastStreakDay older than yesterday), but preserves an active streak", () => {
    const guestState = {
      completedLessonId: 4000,
      subjectId: "programming",
      xpEarned: 25,
      completedAt: "2026-12-12T20:00:00.000Z",
    };

    // Broken streak: lastStreakDay was 5 days ago -> must reset to 1, NOT revive 9 + 5
    const brokenMerged = mergeGuestPreviewIntoSnapshot(
      {
        xp: 200,
        streak: 9,
        lastStreakDay: "2026-12-07",
        completedLessons: [1],
        savedDay: "2026-12-07",
      },
      guestState,
      "2026-12-12",
    );
    expect(brokenMerged.streak).toBe(1);
    expect(brokenMerged.lastStreakDay).toBe("2026-12-12");

    // Active streak from today -> preserves existing streak without double-incrementing
    const todayMerged = mergeGuestPreviewIntoSnapshot(
      {
        xp: 200,
        streak: 5,
        lastStreakDay: "2026-12-12",
        completedLessons: [1],
        savedDay: "2026-12-12",
      },
      guestState,
      "2026-12-12",
    );
    expect(todayMerged.streak).toBe(5);
    expect(todayMerged.lastStreakDay).toBe("2026-12-12");
  });
});

function createMockSupabase(tables: {
  subscriptions?: Array<{
    status: string | null;
    expires_at: string | null;
    store?: string | null;
    current_period_end?: string | null;
    will_renew?: boolean | null;
  }>;
  org_members?: Array<{
    status: string | null;
    organizations?: { name?: string | null; status: string | null; expires_at: string | null } | null;
  }>;
}): EntitlementSupabaseLike {
  return {
    from(table: string) {
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        then(resolve: (value: { data: unknown; error: null }) => unknown) {
          const data =
            table === "subscriptions"
              ? (tables.subscriptions ?? [])
              : table === "org_members"
                ? (tables.org_members ?? [])
                : [];
          return Promise.resolve(resolve({ data, error: null }));
        },
      };
      return chain;
    },
  };
}

describe("checkProEntitlement & resolveProEntitlement (D-1875 3-source check)", () => {
  const now = new Date("2026-12-12T20:00:00.000Z");

  it("grants Pro via active/trialing Supabase subscriptions", async () => {
    const supabase = createMockSupabase({
      subscriptions: [{ status: "active", expires_at: "2027-01-01T00:00:00.000Z" }],
    });
    const res = await resolveProEntitlement("user-1", {
      supabase,
      now,
      checkRevenueCat: async () => false,
    });
    expect(res).toEqual({
      isPro: true,
      source: "subscription",
      subscriptionStore: null,
      subscriptionStatus: "active",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      willRenew: null,
    });
    expect(
      await checkProEntitlement("user-1", { supabase, now, checkRevenueCat: async () => false }),
    ).toBe(true);

    // Populates optional subscription metadata when present
    const richSupabase = createMockSupabase({
      subscriptions: [
        {
          status: "trialing",
          expires_at: "2027-02-01T00:00:00.000Z",
          store: "APP_STORE",
          will_renew: true,
        },
      ],
    });
    const richRes = await resolveProEntitlement("user-1", {
      supabase: richSupabase,
      now,
      checkRevenueCat: async () => false,
    });
    expect(richRes).toEqual({
      isPro: true,
      source: "subscription",
      subscriptionStore: "APP_STORE",
      subscriptionStatus: "trialing",
      currentPeriodEnd: "2027-02-01T00:00:00.000Z",
      willRenew: true,
    });
  });

  it("grants Pro via active Supabase org_members seat in an active organization", async () => {
    const supabase = createMockSupabase({
      subscriptions: [{ status: "expired", expires_at: "2026-01-01T00:00:00.000Z" }],
      org_members: [
        {
          status: "active",
          organizations: {
            name: "MIT Robotics Club",
            status: "active",
            expires_at: "2027-06-30T00:00:00.000Z",
          },
        },
      ],
    });
    const res = await resolveProEntitlement("user-2", {
      supabase,
      now,
      checkRevenueCat: async () => false,
    });
    expect(res).toEqual({
      isPro: true,
      source: "organization",
      orgName: "MIT Robotics Club",
      orgExpiresAt: "2027-06-30T00:00:00.000Z",
    });
  });

  it("falls back to RevenueCat Web Billing when Supabase has no active sub or org seat", async () => {
    const supabase = createMockSupabase({
      subscriptions: [],
      org_members: [
        {
          status: "active",
          organizations: { status: "active", expires_at: "2026-01-01T00:00:00.000Z" },
        },
      ],
    });
    const res = await resolveProEntitlement("user-3", {
      supabase,
      now,
      checkRevenueCat: async () => true,
    });
    expect(res).toEqual({
      isPro: true,
      source: "revenuecat",
      subscriptionStore: "RC_BILLING",
    });
  });

  it("returns non-Pro when all 3 sources are inactive or expired", async () => {
    const supabase = createMockSupabase({
      subscriptions: [{ status: "active", expires_at: "2026-01-01T00:00:00.000Z" }],
      org_members: [
        {
          status: "inactive",
          organizations: { status: "active", expires_at: null },
        },
      ],
    });
    const res = await resolveProEntitlement("user-4", {
      supabase,
      now,
      checkRevenueCat: async () => false,
    });
    expect(res).toEqual({ isPro: false, source: "none" });
    expect(
      await checkProEntitlement("user-4", { supabase, now, checkRevenueCat: async () => false }),
    ).toBe(false);
  });
});

describe("evaluateLessonAccess (D-1828 & D-1874)", () => {
  it("blocks non-Wave-1 lessons as ios_only even for Pro users", () => {
    expect(
      evaluateLessonAccess({
        isSignedIn: true,
        isPro: true,
        hasUsedGuestPreview: false,
        lessonId: 0,
        wave1Ready: false,
      }),
    ).toEqual({ allowed: false, reason: "ios_only" });
  });

  it("allows Pro users into any Wave 1 lesson", () => {
    expect(
      evaluateLessonAccess({
        isSignedIn: true,
        isPro: true,
        hasUsedGuestPreview: true,
        lessonId: 4000,
        wave1Ready: true,
      }),
    ).toEqual({ allowed: true, reason: "pro" });
  });

  it("allows guests 1 free preview lesson, then requires signup", () => {
    expect(
      evaluateLessonAccess({
        isSignedIn: false,
        isPro: false,
        hasUsedGuestPreview: false,
        lessonId: 4000,
        wave1Ready: true,
      }),
    ).toEqual({ allowed: true, reason: "guest_preview" });

    expect(
      evaluateLessonAccess({
        isSignedIn: false,
        isPro: false,
        hasUsedGuestPreview: true,
        lessonId: 4001,
        wave1Ready: true,
      }),
    ).toEqual({ allowed: false, reason: "signup_required" });
  });

  it("triggers soft-browse paywall for signed-in non-Pro users (D-1828)", () => {
    expect(
      evaluateLessonAccess({
        isSignedIn: true,
        isPro: false,
        hasUsedGuestPreview: false,
        lessonId: 4000,
        wave1Ready: true,
      }),
    ).toEqual({ allowed: false, reason: "paywall_required" });
  });

  it("respects optional playable override when evaluating Wave 2 lesson access", () => {
    expect(
      evaluateLessonAccess({
        isSignedIn: true,
        isPro: true,
        hasUsedGuestPreview: false,
        lessonId: 5000,
        wave1Ready: false,
        playable: true,
      }),
    ).toEqual({ allowed: true, reason: "pro" });

    expect(
      evaluateLessonAccess({
        isSignedIn: true,
        isPro: true,
        hasUsedGuestPreview: false,
        lessonId: 4000,
        wave1Ready: true,
        playable: false,
      }),
    ).toEqual({ allowed: false, reason: "ios_only" });
  });
});

describe("COPPA 13+ storage helper & shared school computer sign-out cleanup", () => {
  it("persists and reads COPPA 13+ status from storage and Supabase user_metadata", () => {
    const storage = new MemoryStorage();
    expect(readCoppaStatus(storage)).toBe("unknown");

    expect(writeCoppaStatus(true, storage)).toBe("confirmed_13_plus");
    expect(readCoppaStatus(storage)).toBe("confirmed_13_plus");

    expect(writeCoppaStatus(false, storage)).toBe("under_13");
    expect(readCoppaStatus(storage)).toBe("under_13");

    expect(
      readCoppaStatusFromUser({
        user_metadata: { coppa_13_plus_confirmed: true },
      } as never),
    ).toBe("confirmed_13_plus");
    expect(
      readCoppaStatusFromUser({
        user_metadata: { coppa_13_plus_confirmed: false },
      } as never),
    ).toBe("under_13");
    expect(readCoppaStatusFromUser({ user_metadata: {} } as never)).toBe("unknown");
  });

  it("clears all user/guest-scoped storage keys on sign-out while leaving unrelated keys intact", () => {
    const storage = new MemoryStorage();
    storage.setItem(GUEST_PREVIEW_STORAGE_KEY, JSON.stringify({ completedLessonId: 4000 }));
    storage.setItem(COPPA_STORAGE_KEY, JSON.stringify({ is13Plus: true }));
    storage.setItem(SFX_MUTED_STORAGE_KEY, "1");
    storage.setItem("unrelated_app_key", "keep-me");

    clearSharedComputerUserStorage(storage);

    expect(storage.has(GUEST_PREVIEW_STORAGE_KEY)).toBe(false);
    expect(storage.has(COPPA_STORAGE_KEY)).toBe(false);
    expect(storage.has(SFX_MUTED_STORAGE_KEY)).toBe(false);
    expect(storage.getItem("unrelated_app_key")).toBe("keep-me");
  });
});

describe("GuestPreviewStore.upgradeXp (assisted pass upgraded to unaided mastery)", () => {
  it("raises the same lesson's XP once, never downgrades, never records another lesson", () => {
    const store = new GuestPreviewStore(new MemoryStorage());
    store.recordCompletion({ lessonId: 0, subjectId: "electronics", xpEarned: 25 });
    expect(store.upgradeXp({ lessonId: 0, subjectId: "electronics", xpEarned: 30 }).xpEarned).toBe(30);
    expect(store.upgradeXp({ lessonId: 0, subjectId: "electronics", xpEarned: 30 }).xpEarned).toBe(30);
    expect(store.upgradeXp({ lessonId: 0, subjectId: "electronics", xpEarned: 25 }).xpEarned).toBe(30);
    expect(store.upgradeXp({ lessonId: 2, subjectId: "electronics", xpEarned: 30 }).completedLessonId).toBe(0);
    expect(store.read().xpEarned).toBe(30);
  });

  it("does nothing before any preview lesson is recorded", () => {
    const store = new GuestPreviewStore(new MemoryStorage());
    expect(store.upgradeXp({ lessonId: 0, subjectId: "electronics", xpEarned: 30 }).completedLessonId).toBeNull();
  });
});
