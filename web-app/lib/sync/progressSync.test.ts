import { describe, expect, it } from "vitest";
import {
  PROGRESS_SCHEMA_VERSION,
  ProgressSyncController,
  createDefaultSnapshot,
  hasRequiredSnapshotFields,
  mergeSnapshots,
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
});
