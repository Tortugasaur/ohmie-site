import { describe, expect, it } from "vitest";
import {
  GuestPreviewStore,
  hasCompletedGuestPreview,
  mergeGuestPreviewIntoSnapshot,
  type StorageLike,
} from "../entitlements/paywallGate";
import {
  PROGRESS_SCHEMA_VERSION,
  ProgressSyncController,
  createDefaultSnapshot,
  getDayOfWeekIndex,
  getIsoWeekKey,
  hasRequiredSnapshotFields,
  mergeSnapshots,
  recordLessonCompletion,
  type PlayerProgressRow,
  type ProgressSyncTransport,
} from "./progressSync";

describe("ProgressSync v2 (iOS GameState.Snapshot parity)", () => {
  it("always emits all 13 non-optional keys required by iOS JSONDecoder", () => {
    const snap = createDefaultSnapshot("2026-12-12");
    expect(hasRequiredSnapshotFields(snap)).toBe(true);
  });

  it("preserves ALL unknown and iOS-only keys on round-trip merge", () => {
    const local = createDefaultSnapshot("2026-12-12");
    local.xp = 150;
    local.completedLessons = [101, 202];

    const remote: Record<string, unknown> = {
      ...createDefaultSnapshot("2026-12-11"),
      xp: 120,
      completedLessons: [101, 303],
      // Wire-only iOS sub-saves that web must never wipe
      ohmieWorld: { townLevel: 4, unlockedRooms: ["grove", "workshop"] },
      ohmieCity: { buildings: ["lab-1"] },
      roverWorkshop: { chassis: "mk2", wheels: 4 },
      gameSaves: { logicLab: { level: 7 } },
      savedItems: [{ id: "card-1" }],
      userSubjects: [{ id: "sub-1", title: "RF Exam" }],
      opAmpsRebuild: 1,
      futureIosKey: { nested: true },
    };

    const merged = mergeSnapshots(local, remote, "2026-12-12");
    expect(merged.xp).toBe(150);
    expect(merged.completedLessons).toEqual([101, 202, 303]);
    expect(merged.ohmieWorld).toEqual(remote.ohmieWorld);
    expect(merged.ohmieCity).toEqual(remote.ohmieCity);
    expect(merged.roverWorkshop).toEqual(remote.roverWorkshop);
    expect(merged.gameSaves).toEqual(remote.gameSaves);
    expect(merged.savedItems).toEqual(remote.savedItems);
    expect(merged.userSubjects).toEqual(remote.userSubjects);
    expect(merged.opAmpsRebuild).toBe(1);
    expect(merged.futureIosKey).toEqual({ nested: true });
    expect(hasRequiredSnapshotFields(merged)).toBe(true);
  });

  it("uses monotonic earned/spent coin algebra instead of plain max", () => {
    // Device A earned 100, spent 0 (coins=100, coinsSpent=0)
    // Device B earned 120, spent 80 (coins=40, coinsSpent=80)
    // Merged earned = max(100, 120) = 120; spent = max(0, 80) = 80; coins = 40
    const local = { ...createDefaultSnapshot("2026-12-12"), coins: 100, coinsSpent: 0 };
    const remote = { ...createDefaultSnapshot("2026-12-12"), coins: 40, coinsSpent: 80 };
    const merged = mergeSnapshots(local, remote, "2026-12-12");
    expect(merged.coins).toBe(40);
    expect(merged.coinsSpent).toBe(80);
  });

  it("merges (streak, lastStreakDay) as a unit across gaps and streak freezes", () => {
    // Local did a 3-day streak ending Dec 10; Remote did a 2-day streak ending Dec 12 (gap=2 <= 2)
    const local = { ...createDefaultSnapshot("2026-12-12"), streak: 3, lastStreakDay: "2026-12-10" };
    const remote = { ...createDefaultSnapshot("2026-12-12"), streak: 2, lastStreakDay: "2026-12-12" };
    const merged = mergeSnapshots(local, remote, "2026-12-12");
    expect(merged.streak).toBe(5);
    expect(merged.lastStreakDay).toBe("2026-12-12");

    // Stale equal day (< yesterday) with one device broken to 0 kills chain without freeze
    const staleA = { ...createDefaultSnapshot("2026-12-12"), streak: 5, lastStreakDay: "2026-12-09" };
    const staleB = { ...createDefaultSnapshot("2026-12-12"), streak: 0, lastStreakDay: "2026-12-09" };
    const killed = mergeSnapshots(staleA, staleB, "2026-12-12");
    expect(killed.streak).toBe(0);

    // Freeze days covering Dec 10 and Dec 11 preserve the streak
    const frozen = mergeSnapshots(
      { ...staleA, frozenDays: ["2026-12-10", "2026-12-11"] },
      staleB,
      "2026-12-12",
    );
    expect(frozen.streak).toBe(5);
  });

  it("merges weeklyXP by newer week winning wholesale and same week taking element-wise max", () => {
    const olderWeek = {
      ...createDefaultSnapshot("2026-12-12"),
      weeklyXPWeek: "2026-W49",
      weeklyXP: 500,
      weeklyXPByDay: [100, 100, 100, 100, 100, 0, 0],
    };
    const newerWeek = {
      ...createDefaultSnapshot("2026-12-12"),
      weeklyXPWeek: "2026-W50",
      weeklyXP: 80,
      weeklyXPByDay: [80, 0, 0, 0, 0, 0, 0],
    };
    const crossWeek = mergeSnapshots(olderWeek, newerWeek, "2026-12-12");
    expect(crossWeek.weeklyXPWeek).toBe("2026-W50");
    expect(crossWeek.weeklyXP).toBe(80);

    const sameWeek = mergeSnapshots(
      { ...newerWeek, weeklyXP: 120, weeklyXPByDay: [80, 40, 0, 0, 0, 0, 0] },
      { ...newerWeek, weeklyXP: 110, weeklyXPByDay: [60, 0, 50, 0, 0, 0, 0] },
      "2026-12-12",
    );
    expect(sameWeek.weeklyXP).toBe(120);
    expect(sameWeek.weeklyXPByDay).toEqual([80, 40, 50, 0, 0, 0, 0]);
  });

  it("enforces pull-before-push, refuses anonymous users, and locks pushes when remote schema_version > 2", async () => {
    const remoteBox: { row: PlayerProgressRow | null } = { row: null };
    const transport: ProgressSyncTransport = {
      async pull() {
        return remoteBox.row;
      },
      async push(row) {
        remoteBox.row = row;
      },
    };

    const ctrl = new ProgressSyncController(transport, createDefaultSnapshot("2026-12-12"));

    // Cannot push before pulling
    expect(await ctrl.push("user-1")).toBe("blockedNotPulled");
    // Anonymous users refused
    expect(await ctrl.pull("anon-1", { isAnonymous: true })).toBe("rejectedAnonymous");

    // Clean pull with no remote row unlocks push
    expect(await ctrl.pull("user-1", { today: "2026-12-12" })).toBe("noRow");
    ctrl.applyLocalUpdate((s) => ({ ...s, xp: 40, completedLessons: [101] }));
    expect(await ctrl.push("user-1", new Date("2026-12-12T20:00:00Z"))).toBe("pushed");
    expect(remoteBox.row?.schema_version).toBe(PROGRESS_SCHEMA_VERSION);
    expect(remoteBox.row?.snapshot.xp).toBe(40);

    // Remote schema_version = 3 locks pushes so web never downgrades newer iOS schemas
    remoteBox.row = {
      user_id: "user-1",
      schema_version: 3,
      device_updated_at: "2026-12-12T21:00:00Z",
      snapshot: createDefaultSnapshot("2026-12-12"),
    };
    expect(await ctrl.pull("user-1", { today: "2026-12-12" })).toBe("schemaAhead");
    expect(ctrl.canPush).toBe(false);
    expect(await ctrl.push("user-1")).toBe("blockedSchemaAhead");
  });

  it("computes ISO-8601 week keys and Mon..Sun day-of-week indices accurately", () => {
    // 2026-12-12 is Saturday of ISO week 50
    expect(getIsoWeekKey("2026-12-12")).toBe("2026-W50");
    expect(getDayOfWeekIndex("2026-12-12")).toBe(5);
    // 2026-12-07 is Monday of ISO week 50
    expect(getIsoWeekKey("2026-12-07")).toBe("2026-W50");
    expect(getDayOfWeekIndex("2026-12-07")).toBe(0);
    // 2026-12-13 is Sunday of ISO week 50
    expect(getIsoWeekKey("2026-12-13")).toBe("2026-W50");
    expect(getDayOfWeekIndex("2026-12-13")).toBe(6);
    // 2026-12-14 rolls over to ISO week 51
    expect(getIsoWeekKey("2026-12-14")).toBe("2026-W51");
    expect(getDayOfWeekIndex("2026-12-14")).toBe(0);
    // Year-boundary ISO weeks
    expect(getIsoWeekKey("2025-12-29")).toBe("2026-W01");
    expect(getIsoWeekKey("2023-01-01")).toBe("2022-W52");
    expect(getIsoWeekKey("2020-12-31")).toBe("2020-W53");
  });

  it("records lesson completions with defaults, streak progression, weekly/league XP buckets, and iOS key preservation", () => {
    const initial = {
      ...createDefaultSnapshot("2026-12-11"),
      xp: 100,
      coins: 30,
      streak: 3,
      lastStreakDay: "2026-12-11",
      completedLessons: [10],
      ohmieWorld: { townLevel: 5 },
      customIosFlag: "keep",
    };

    // Next-day completion (Saturday 2026-12-12 -> W50, dayIdx 5)
    const afterFirst = recordLessonCompletion(initial, {
      lessonId: 4000,
      subjectId: "programming",
      sectionId: "prog-basics",
      today: "2026-12-12",
    });

    expect(hasRequiredSnapshotFields(afterFirst)).toBe(true);
    expect(afterFirst.xp).toBe(125); // +25 default
    expect(afterFirst.coins).toBe(40); // +10 default
    expect(afterFirst.streak).toBe(4); // consecutive day
    expect(afterFirst.lastStreakDay).toBe("2026-12-12");
    expect(afterFirst.completedLessons).toEqual([10, 4000]);
    expect(afterFirst.startedSections).toEqual(["prog-basics"]);
    expect(afterFirst.studiedDays).toEqual(["2026-12-12"]);
    expect(afterFirst.savedDay).toBe("2026-12-12");
    expect(afterFirst.completedLessonToday).toBe(true);
    expect(afterFirst.lessonsToday).toBe(1);
    expect(afterFirst.weeklyXPWeek).toBe("2026-W50");
    expect(afterFirst.weeklyXP).toBe(25);
    expect(afterFirst.weeklyXPByDay).toEqual([0, 0, 0, 0, 0, 25, 0]);
    expect(afterFirst.weeklyXPBySubject).toEqual({ programming: 25 });
    expect(afterFirst.leagueXPWeek).toBe("2026-W50");
    expect(afterFirst.leagueXP).toBe(25);
    expect(afterFirst.lastActiveTopicID).toBe("programming");
    expect(afterFirst.selectedTopicID).toBe("programming");
    expect(afterFirst.ohmieWorld).toEqual({ townLevel: 5 });
    expect(afterFirst.customIosFlag).toBe("keep");

    // Same-day second completion (replay or new lesson): streak stays 4, lessonsToday increments, XP accumulates
    const afterSecond = recordLessonCompletion(afterFirst, {
      lessonId: 4000, // deduped in completedLessons
      subjectId: "arduino-coding",
      xpEarned: 15,
      coinsEarned: 5,
      today: "2026-12-12",
    });
    expect(afterSecond.xp).toBe(140);
    expect(afterSecond.coins).toBe(45);
    expect(afterSecond.streak).toBe(4);
    expect(afterSecond.lessonsToday).toBe(2);
    expect(afterSecond.completedLessons).toEqual([10, 4000]);
    expect(afterSecond.weeklyXP).toBe(40);
    expect(afterSecond.weeklyXPByDay).toEqual([0, 0, 0, 0, 0, 40, 0]);
    expect(afterSecond.weeklyXPBySubject).toEqual({ programming: 25, "arduino-coding": 15 });
    expect(afterSecond.leagueXP).toBe(40);
    expect(afterSecond.selectedTopicID).toBe("arduino-coding");
    expect(afterSecond.lastActiveTopicID).toBe("arduino-coding");

    // Gap > 1 day AND new ISO week (Monday 2026-12-14 -> W51, dayIdx 0): streak resets to 1, weekly buckets reset
    const afterGap = recordLessonCompletion(afterSecond, {
      lessonId: 4001,
      subjectId: "circuits",
      xpEarned: 30,
      coinsEarned: 12,
      today: "2026-12-14",
    });
    expect(afterGap.streak).toBe(1);
    expect(afterGap.lastStreakDay).toBe("2026-12-14");
    expect(afterGap.lessonsToday).toBe(1);
    expect(afterGap.weeklyXPWeek).toBe("2026-W51");
    expect(afterGap.weeklyXP).toBe(30);
    expect(afterGap.weeklyXPByDay).toEqual([30, 0, 0, 0, 0, 0, 0]);
    expect(afterGap.weeklyXPBySubject).toEqual({ circuits: 30 });
    expect(afterGap.leagueXPWeek).toBe("2026-W51");
    expect(afterGap.leagueXP).toBe(30);
    expect(afterGap.studiedDays).toEqual(["2026-12-12", "2026-12-14"]);
    expect(afterGap.completedLessons).toEqual([10, 4000, 4001]);
  });

  it("preserves guest preview XP and completedLessons across pull-merge-push and offline retry", async () => {
    const map = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => (map.has(k) ? map.get(k)! : null),
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };
    const guestStore = new GuestPreviewStore(storage);
    guestStore.recordCompletion({
      lessonId: 4000,
      subjectId: "programming",
      xpEarned: 25,
      completedAt: "2026-12-12T20:00:00.000Z",
    });

    const remoteBox: { row: PlayerProgressRow | null; failNextPush: boolean } = {
      row: null,
      failNextPush: true,
    };
    const transport: ProgressSyncTransport = {
      async pull() {
        return remoteBox.row;
      },
      async push(row) {
        if (remoteBox.failNextPush) {
          remoteBox.failNextPush = false;
          throw new Error("Simulated offline push failure");
        }
        remoteBox.row = row;
      },
    };

    // First sign-in pull hits `noRow`, merges pending guest preview, but push fails offline:
    // guest store MUST stay populated so nothing is lost.
    const ctrl1 = new ProgressSyncController(transport, createDefaultSnapshot("2026-12-12"));
    const pull1 = await ctrl1.pull("user-new", { isAnonymous: false, today: "2026-12-12" });
    expect(pull1).toBe("noRow");

    const pending1 = guestStore.read();
    expect(hasCompletedGuestPreview(pending1)).toBe(true);
    ctrl1.applyLocalUpdate((cur) => mergeGuestPreviewIntoSnapshot(cur, pending1, "2026-12-12"));
    expect(ctrl1.snapshot.xp).toBe(25);
    expect(ctrl1.snapshot.completedLessons).toEqual([4000]);

    await expect(ctrl1.push("user-new")).rejects.toThrow("Simulated offline push failure");
    expect(guestStore.hasUsedPreview()).toBe(true);
    expect(remoteBox.row).toBeNull();

    // Retry on fresh controller (e.g., ProgressProvider pull after reconnect):
    // pulls `noRow`, merges pending guest preview, pushes cleanly, and clears guest store.
    const ctrl2 = new ProgressSyncController(transport, createDefaultSnapshot("2026-12-12"));
    const pull2 = await ctrl2.pull("user-new", { isAnonymous: false, today: "2026-12-12" });
    expect(pull2).toBe("noRow");

    const pending2 = guestStore.read();
    expect(hasCompletedGuestPreview(pending2)).toBe(true);
    ctrl2.applyLocalUpdate((cur) => mergeGuestPreviewIntoSnapshot(cur, pending2, "2026-12-12"));
    const push2 = await ctrl2.push("user-new", new Date("2026-12-12T20:05:00Z"));
    expect(push2).toBe("pushed");
    guestStore.clear();

    expect(guestStore.hasUsedPreview()).toBe(false);
    expect(remoteBox.row?.snapshot.xp).toBe(25);
    expect(remoteBox.row?.snapshot.completedLessons).toEqual([4000]);

    // Subsequent pull by a third controller never drops the merged XP or completedLessons.
    const ctrl3 = new ProgressSyncController(transport, createDefaultSnapshot("2026-12-12"));
    const pull3 = await ctrl3.pull("user-new", { isAnonymous: false, today: "2026-12-12" });
    expect(pull3).toBe("merged");
    expect(ctrl3.snapshot.xp).toBe(25);
    expect(ctrl3.snapshot.completedLessons).toEqual([4000]);
  });
});

describe("recordLessonCompletion topUpOnly", () => {
  it("adds only XP and coins; lesson count, streak and days stay as they were", () => {
    const base = recordLessonCompletion(createDefaultSnapshot("2026-12-20"), {
      lessonId: 0,
      subjectId: "electronics",
      xpEarned: 25,
      today: "2026-12-20",
    });
    const topped = recordLessonCompletion(base, {
      lessonId: 0,
      subjectId: "electronics",
      xpEarned: 5,
      coinsEarned: 0,
      today: "2026-12-20",
      topUpOnly: true,
    });
    expect(topped.xp).toBe(base.xp + 5);
    expect(topped.coins).toBe(base.coins);
    expect(topped.weeklyXP).toBe(num(base.weeklyXP) + 5);
    expect(topped.lessonsToday).toBe(base.lessonsToday);
    expect(topped.streak).toBe(base.streak);
    expect(topped.studiedDays).toEqual(base.studiedDays);
  });
});

function num(value: unknown): number {
  return typeof value === "number" ? value : 0;
}
