// Exact TypeScript port of Ohmie iOS `GameState.Snapshot` & `ProgressSync` (schema_version = 2).
//
// Invariants enforced for safe bidirectional Web <-> iOS sync:
//   1. Always write `schema_version: 2`; refuse pushing if remote `schema_version > 2`.
//   2. Pull-before-push gate: never upsert until a clean pull (`merged` or `noRow`) finishes for this user.
//   3. Always emit all 13 non-optional Swift `Snapshot` keys so iOS `JSONDecoder.decode(Snapshot.self)` never fails.
//   4. Preserve ALL unknown and iOS-only keys (`ohmieWorld`, `ohmieCity`, `roverWorkshop`, `gameSaves`,
//      `badges`, `savedItems`, `userSubjects`, `reviewShelf`, migration markers, etc.) untouched on round-trip.
//   5. Monotonic coin/freeze balances (earned - spent) and `(streak, lastStreakDay)` unit merge algebra.

export const PROGRESS_SCHEMA_VERSION = 2;

export interface BadgeStateLike {
  freezesUsed?: number;
  [key: string]: unknown;
}

export interface ProgressSnapshot {
  // 13 non-optional keys REQUIRED by iOS GameState.Snapshot
  xp: number;
  coins: number;
  streak: number;
  completedLessons: number[];
  ownedSkins: string[];
  selectedSkin: string;
  selectedTopicID: string;
  soundOn: boolean;
  hapticsOn: boolean;
  hasSeenFirstMistakeModal: boolean;
  completedLessonToday: boolean;
  dailyQuestDone: boolean;
  savedDay: string;

  // Known optional keys shared between Web and iOS
  displayName?: string;
  coinsSpent?: number;
  streakFreezes?: number;
  lastStreakDay?: string;
  streakCelebratedDay?: string;
  startedSections?: string[];
  testedOutLessons?: number[];
  ownedWear?: string[];
  studiedDays?: string[];
  frozenDays?: string[];
  lessonsToday?: number;
  weeklyXP?: number;
  weeklyXPWeek?: string;
  weeklyXPByDay?: number[];
  previousWeekXPByDay?: number[];
  previousWeekXPWeek?: string;
  weeklyXPBySubject?: Record<string, number>;
  leagueXP?: number;
  leagueXPWeek?: string;
  lastActiveTopicID?: string;
  lastActiveTopicByGroup?: Record<string, string>;
  badges?: BadgeStateLike;

  // Preserve all iOS-only & future keys (ohmieWorld, ohmieCity, roverWorkshop, gameSaves, etc.)
  [key: string]: unknown;
}

export interface PlayerProgressRow {
  user_id: string;
  snapshot: Record<string, unknown>;
  schema_version: number;
  device_updated_at: string;
}

export function formatLocalDay(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dayDiff(olderDay: string, newerDay: string): number | null {
  const a = parseUtcDay(olderDay);
  const b = parseUtcDay(newerDay);
  if (a === null || b === null) return null;
  return Math.round((b - a) / 86_400_000);
}

function parseUtcDay(day: string | undefined): number | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Returns the ISO-8601 week key (e.g. `"2026-W50"`) for a `YYYY-MM-DD` date string.
 */
export function getIsoWeekKey(day: string): string {
  const ms = parseUtcDay(day) ?? parseUtcDay(formatLocalDay())!;
  const date = new Date(ms);
  const isoDayNum = date.getUTCDay() || 7; // Mon=1 .. Sun=7
  date.setUTCDate(date.getUTCDate() + 4 - isoDayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const weekNo = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Returns the day-of-week index for a `YYYY-MM-DD` date string: 0 = Monday .. 6 = Sunday.
 */
export function getDayOfWeekIndex(day: string): number {
  const ms = parseUtcDay(day) ?? parseUtcDay(formatLocalDay())!;
  const utcDay = new Date(ms).getUTCDay(); // 0 = Sun .. 6 = Sat
  return (utcDay + 6) % 7;
}

export interface RecordLessonCompletionInput {
  lessonId: number;
  subjectId: string;
  sectionId?: string;
  xpEarned?: number;
  coinsEarned?: number;
  today?: string;
  /**
   * An XP top-up for a lesson already recorded (e.g. an assisted pass later upgraded to unaided mastery): adds the XP
   * and coins only, and leaves lesson counts, streak and studied days exactly as they were.
   */
  topUpOnly?: boolean;
}

/**
 * Pure updater applying a completed lesson to a `ProgressSnapshot` while preserving
 * all existing and iOS-only keys.
 */
export function recordLessonCompletion(
  snapshot: ProgressSnapshot,
  input: RecordLessonCompletionInput,
): ProgressSnapshot {
  const xpEarned = Math.max(0, input.xpEarned ?? 25);
  const coinsEarned = Math.max(0, input.coinsEarned ?? 10);
  const today = input.today ?? formatLocalDay();

  const completedLessons = unionNumbers(snapshot.completedLessons, [input.lessonId]);
  const studiedDays = unionStrings(snapshot.studiedDays, [today]);
  const startedSections = input.sectionId
    ? unionStrings(snapshot.startedSections, [input.sectionId])
    : snapshot.startedSections;

  const lessonsToday = (snapshot.savedDay === today ? num(snapshot.lessonsToday) : 0) + 1;

  let nextStreak = 1;
  if (snapshot.lastStreakDay === today) {
    nextStreak = Math.max(num(snapshot.streak), 1);
  } else if (
    typeof snapshot.lastStreakDay === "string" &&
    dayDiff(snapshot.lastStreakDay, today) === 1
  ) {
    nextStreak = Math.max(num(snapshot.streak), 0) + 1;
  }

  const weekKey = getIsoWeekKey(today);
  const dayIdx = getDayOfWeekIndex(today);

  const sameWeeklyBucket = snapshot.weeklyXPWeek === weekKey;
  const weeklyXP = (sameWeeklyBucket ? num(snapshot.weeklyXP) : 0) + xpEarned;
  const weeklyXPByDay = [0, 0, 0, 0, 0, 0, 0];
  if (sameWeeklyBucket && Array.isArray(snapshot.weeklyXPByDay)) {
    for (let i = 0; i < 7; i++) {
      const existing = snapshot.weeklyXPByDay[i];
      weeklyXPByDay[i] = typeof existing === "number" && Number.isFinite(existing) ? existing : 0;
    }
  }
  weeklyXPByDay[dayIdx] += xpEarned;

  const weeklyXPBySubject: Record<string, number> = {};
  if (
    sameWeeklyBucket &&
    snapshot.weeklyXPBySubject &&
    typeof snapshot.weeklyXPBySubject === "object" &&
    !Array.isArray(snapshot.weeklyXPBySubject)
  ) {
    for (const [k, v] of Object.entries(snapshot.weeklyXPBySubject)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        weeklyXPBySubject[k] = v;
      }
    }
  }
  weeklyXPBySubject[input.subjectId] = (weeklyXPBySubject[input.subjectId] ?? 0) + xpEarned;

  const sameLeagueBucket = snapshot.leagueXPWeek === weekKey;
  const leagueXP = (sameLeagueBucket ? num(snapshot.leagueXP) : 0) + xpEarned;

  const next: ProgressSnapshot = {
    ...snapshot,
    xp: num(snapshot.xp) + xpEarned,
    coins: num(snapshot.coins) + coinsEarned,
    streak: nextStreak,
    lastStreakDay: today,
    completedLessons,
    studiedDays,
    savedDay: today,
    completedLessonToday: true,
    lessonsToday,
    weeklyXPWeek: weekKey,
    weeklyXP,
    weeklyXPByDay,
    weeklyXPBySubject,
    leagueXPWeek: weekKey,
    leagueXP,
    lastActiveTopicID: input.subjectId,
    selectedTopicID: input.subjectId,
  };

  if (startedSections !== undefined) {
    next.startedSections = startedSections;
  }

  if (input.topUpOnly) {
    next.streak = snapshot.streak;
    next.lastStreakDay = snapshot.lastStreakDay;
    next.studiedDays = snapshot.studiedDays;
    next.savedDay = snapshot.savedDay;
    next.completedLessonToday = snapshot.completedLessonToday;
    next.lessonsToday = snapshot.lessonsToday;
  }

  return next;
}

export function createDefaultSnapshot(today: string = formatLocalDay()): ProgressSnapshot {
  return {
    xp: 0,
    coins: 0,
    streak: 0,
    completedLessons: [],
    ownedSkins: ["classic"],
    selectedSkin: "classic",
    selectedTopicID: "circuits",
    soundOn: true,
    hapticsOn: true,
    hasSeenFirstMistakeModal: false,
    completedLessonToday: false,
    dailyQuestDone: false,
    savedDay: today,
  };
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function bool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function unionNumbers(a: unknown, b: unknown): number[] {
  const out = new Set<number>();
  if (Array.isArray(a)) for (const x of a) if (typeof x === "number" && Number.isInteger(x)) out.add(x);
  if (Array.isArray(b)) for (const x of b) if (typeof x === "number" && Number.isInteger(x)) out.add(x);
  return Array.from(out).sort((x, y) => x - y);
}

function unionStrings(a: unknown, b: unknown): string[] {
  const out = new Set<string>();
  if (Array.isArray(a)) for (const x of a) if (typeof x === "string") out.add(x);
  if (Array.isArray(b)) for (const x of b) if (typeof x === "string") out.add(x);
  return Array.from(out).sort();
}

function mergeWeeklyByDay(a: unknown, b: unknown): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 7; i++) {
    const va = Array.isArray(a) && typeof a[i] === "number" ? a[i] : 0;
    const vb = Array.isArray(b) && typeof b[i] === "number" ? b[i] : 0;
    out[i] = Math.max(va, vb);
  }
  return out;
}

function mergeSubjectXP(
  a: unknown,
  b: unknown,
): Record<string, number> | undefined {
  const ra = a && typeof a === "object" && !Array.isArray(a) ? (a as Record<string, unknown>) : null;
  const rb = b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  if (!ra && !rb) return undefined;
  const out: Record<string, number> = {};
  for (const src of [ra, rb]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        out[k] = Math.max(out[k] ?? 0, v);
      }
    }
  }
  return out;
}

function mergeStreakPair(
  localStreak: number,
  localDay: string | undefined,
  remoteStreak: number,
  remoteDay: string | undefined,
  frozenDays: Set<string>,
  today: string,
): { streak: number; lastStreakDay?: string } {
  const lValid = parseUtcDay(localDay) !== null;
  const rValid = parseUtcDay(remoteDay) !== null;

  if (!lValid && !rValid) {
    return { streak: Math.max(localStreak, remoteStreak) };
  }
  if (!lValid) {
    return { streak: remoteStreak, lastStreakDay: remoteDay };
  }
  if (!rValid) {
    return { streak: localStreak, lastStreakDay: localDay };
  }

  const lDay = localDay!;
  const rDay = remoteDay!;
  if (lDay === rDay) {
    const gapToToday = dayDiff(lDay, today) ?? 0;
    // Mirror iOS: equal stale day (< yesterday) with either side at 0 kills the chain unless freezes bridged it.
    if (gapToToday > 1 && (localStreak === 0 || remoteStreak === 0)) {
      const covered = countMissingDaysCovered(lDay, today, frozenDays);
      if (!covered) return { streak: 0, lastStreakDay: lDay };
    }
    return { streak: Math.max(localStreak, remoteStreak), lastStreakDay: lDay };
  }

  const [oStreak, oDay, nStreak, nDay] =
    lDay < rDay
      ? [localStreak, lDay, remoteStreak, rDay]
      : [remoteStreak, rDay, localStreak, lDay];

  const gap = dayDiff(oDay, nDay) ?? 0;
  if (gap <= nStreak) {
    return { streak: Math.max(nStreak, gap + oStreak), lastStreakDay: nDay };
  }
  if (oStreak > 0 && countMissingDaysCovered(oDay, nDay, frozenDays)) {
    return { streak: Math.max(nStreak, oStreak + nStreak), lastStreakDay: nDay };
  }
  return { streak: nStreak, lastStreakDay: nDay };
}

function countMissingDaysCovered(fromDay: string, toDay: string, frozenDays: Set<string>): boolean {
  const start = parseUtcDay(fromDay);
  const end = parseUtcDay(toDay);
  if (start === null || end === null || end <= start + 86_400_000) return false;
  for (let ms = start + 86_400_000; ms < end; ms += 86_400_000) {
    const d = new Date(ms);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    if (!frozenDays.has(key)) return false;
  }
  return true;
}

/**
 * Validates that a snapshot has all 13 non-optional keys required by iOS `GameState.Snapshot`.
 */
export function hasRequiredSnapshotFields(raw: Record<string, unknown>): boolean {
  return (
    typeof raw.xp === "number" &&
    typeof raw.coins === "number" &&
    typeof raw.streak === "number" &&
    Array.isArray(raw.completedLessons) &&
    Array.isArray(raw.ownedSkins) &&
    typeof raw.selectedSkin === "string" &&
    typeof raw.selectedTopicID === "string" &&
    typeof raw.soundOn === "boolean" &&
    typeof raw.hapticsOn === "boolean" &&
    typeof raw.hasSeenFirstMistakeModal === "boolean" &&
    typeof raw.completedLessonToday === "boolean" &&
    typeof raw.dailyQuestDone === "boolean" &&
    typeof raw.savedDay === "string"
  );
}

/**
 * Additively merges a remote `player_progress.snapshot` with local state while preserving
 * EVERY unknown and iOS-only key intact.
 */
export function mergeSnapshots(
  local: ProgressSnapshot,
  remoteRaw: Record<string, unknown>,
  today: string = formatLocalDay(),
): ProgressSnapshot {
  const base: Record<string, unknown> = {
    ...remoteRaw,
    ...local,
  };

  // Preserve remote-only nested objects (ohmieWorld, ohmieCity, roverWorkshop, gameSaves, badges, etc.)
  // whenever local doesn't carry them (which is always true for iOS-only subsystems on Web).
  for (const [k, v] of Object.entries(remoteRaw)) {
    if (local[k] === undefined && v !== undefined) {
      base[k] = v;
    }
  }

  // Monotonic coin balance: earned = max(localEarned, remoteEarned), spent = max(localSpent, remoteSpent)
  const lCoins = num(local.coins);
  const rCoins = num(remoteRaw.coins);
  const lSpent = num(local.coinsSpent);
  const rSpent = num(remoteRaw.coinsSpent);
  const mergedSpent = Math.max(lSpent, rSpent);
  const mergedEarned = Math.max(lCoins + lSpent, rCoins + rSpent);
  const mergedCoins = Math.max(0, mergedEarned - mergedSpent);

  // Monotonic streak freezes (using badges.freezesUsed if present)
  const lFreezes = num(local.streakFreezes);
  const rFreezes = num(remoteRaw.streakFreezes);
  const lUsed = num((local.badges as BadgeStateLike | undefined)?.freezesUsed);
  const rUsed = num((remoteRaw.badges as BadgeStateLike | undefined)?.freezesUsed);
  const mergedFreezesUsed = Math.max(lUsed, rUsed);
  const mergedFreezesEarned = Math.max(lFreezes + lUsed, rFreezes + rUsed);
  const mergedFreezes = Math.max(0, mergedFreezesEarned - mergedFreezesUsed);

  const frozenDays = unionStrings(local.frozenDays, remoteRaw.frozenDays);
  const studiedDays = unionStrings(local.studiedDays, remoteRaw.studiedDays);

  const streakMerged = mergeStreakPair(
    num(local.streak),
    typeof local.lastStreakDay === "string" ? local.lastStreakDay : undefined,
    num(remoteRaw.streak),
    typeof remoteRaw.lastStreakDay === "string" ? remoteRaw.lastStreakDay : undefined,
    new Set(frozenDays),
    today,
  );

  // Weekly XP: newer week string wins wholesale; same week merges element-wise max.
  const lWeek = typeof local.weeklyXPWeek === "string" ? local.weeklyXPWeek : undefined;
  const rWeek = typeof remoteRaw.weeklyXPWeek === "string" ? remoteRaw.weeklyXPWeek : undefined;
  let weeklyXPWeek = lWeek ?? rWeek;
  let weeklyXP = Math.max(num(local.weeklyXP), num(remoteRaw.weeklyXP));
  let weeklyXPByDay = mergeWeeklyByDay(local.weeklyXPByDay, remoteRaw.weeklyXPByDay);
  let weeklyXPBySubject = mergeSubjectXP(local.weeklyXPBySubject, remoteRaw.weeklyXPBySubject);

  if (lWeek && rWeek && lWeek !== rWeek) {
    if (rWeek > lWeek) {
      weeklyXPWeek = rWeek;
      weeklyXP = num(remoteRaw.weeklyXP);
      weeklyXPByDay = mergeWeeklyByDay(undefined, remoteRaw.weeklyXPByDay);
      weeklyXPBySubject = mergeSubjectXP(undefined, remoteRaw.weeklyXPBySubject);
    } else {
      weeklyXPWeek = lWeek;
      weeklyXP = num(local.weeklyXP);
      weeklyXPByDay = mergeWeeklyByDay(local.weeklyXPByDay, undefined);
      weeklyXPBySubject = mergeSubjectXP(local.weeklyXPBySubject, undefined);
    }
  }

  // League XP: same week-comparison rule
  const lLeagueWeek = typeof local.leagueXPWeek === "string" ? local.leagueXPWeek : undefined;
  const rLeagueWeek = typeof remoteRaw.leagueXPWeek === "string" ? remoteRaw.leagueXPWeek : undefined;
  let leagueXPWeek = lLeagueWeek ?? rLeagueWeek;
  let leagueXP = Math.max(num(local.leagueXP), num(remoteRaw.leagueXP));
  if (lLeagueWeek && rLeagueWeek && lLeagueWeek !== rLeagueWeek) {
    if (rLeagueWeek > lLeagueWeek) {
      leagueXPWeek = rLeagueWeek;
      leagueXP = num(remoteRaw.leagueXP);
    } else {
      leagueXPWeek = lLeagueWeek;
      leagueXP = num(local.leagueXP);
    }
  }

  // Daily flags only merge when remote's savedDay matches today
  const remoteIsToday = remoteRaw.savedDay === today;
  const localIsToday = local.savedDay === today;
  const completedLessonToday =
    (localIsToday && bool(local.completedLessonToday)) ||
    (remoteIsToday && bool(remoteRaw.completedLessonToday));
  const dailyQuestDone =
    (localIsToday && bool(local.dailyQuestDone)) ||
    (remoteIsToday && bool(remoteRaw.dailyQuestDone));
  const lessonsToday = Math.max(
    localIsToday ? num(local.lessonsToday) : 0,
    remoteIsToday ? num(remoteRaw.lessonsToday) : 0,
  );

  const mergedBadges: BadgeStateLike | undefined =
    local.badges || (remoteRaw.badges && typeof remoteRaw.badges === "object")
      ? {
          ...(remoteRaw.badges && typeof remoteRaw.badges === "object"
            ? (remoteRaw.badges as BadgeStateLike)
            : {}),
          ...(local.badges ?? {}),
          ...(mergedFreezesUsed > 0 ? { freezesUsed: mergedFreezesUsed } : {}),
        }
      : undefined;

  const result: ProgressSnapshot = {
    ...base,
    xp: Math.max(num(local.xp), num(remoteRaw.xp)),
    coins: mergedCoins,
    streak: streakMerged.streak,
    completedLessons: unionNumbers(local.completedLessons, remoteRaw.completedLessons),
    ownedSkins: unionStrings(local.ownedSkins, remoteRaw.ownedSkins),
    selectedSkin: str(local.selectedSkin, str(remoteRaw.selectedSkin, "classic")),
    selectedTopicID: str(local.selectedTopicID, str(remoteRaw.selectedTopicID, "circuits")),
    soundOn: bool(local.soundOn, bool(remoteRaw.soundOn, true)),
    hapticsOn: bool(local.hapticsOn, bool(remoteRaw.hapticsOn, true)),
    hasSeenFirstMistakeModal:
      bool(local.hasSeenFirstMistakeModal) || bool(remoteRaw.hasSeenFirstMistakeModal),
    completedLessonToday,
    dailyQuestDone,
    savedDay: today,
  };

  if (mergedSpent > 0 || local.coinsSpent !== undefined || remoteRaw.coinsSpent !== undefined) {
    result.coinsSpent = mergedSpent;
  }
  if (mergedFreezes > 0 || local.streakFreezes !== undefined || remoteRaw.streakFreezes !== undefined) {
    result.streakFreezes = mergedFreezes;
  }
  if (streakMerged.lastStreakDay) result.lastStreakDay = streakMerged.lastStreakDay;
  if (studiedDays.length > 0) result.studiedDays = studiedDays;
  if (frozenDays.length > 0) result.frozenDays = frozenDays;
  const startedSections = unionStrings(local.startedSections, remoteRaw.startedSections);
  if (startedSections.length > 0) result.startedSections = startedSections;
  const testedOutLessons = unionNumbers(local.testedOutLessons, remoteRaw.testedOutLessons);
  if (testedOutLessons.length > 0) result.testedOutLessons = testedOutLessons;
  const ownedWear = unionStrings(local.ownedWear, remoteRaw.ownedWear);
  if (ownedWear.length > 0) result.ownedWear = ownedWear;
  if (lessonsToday > 0 || local.lessonsToday !== undefined || remoteRaw.lessonsToday !== undefined) {
    result.lessonsToday = lessonsToday;
  }
  if (weeklyXPWeek) {
    result.weeklyXPWeek = weeklyXPWeek;
    result.weeklyXP = weeklyXP;
    result.weeklyXPByDay = weeklyXPByDay;
    if (weeklyXPBySubject) result.weeklyXPBySubject = weeklyXPBySubject;
  }
  if (leagueXPWeek) {
    result.leagueXPWeek = leagueXPWeek;
    result.leagueXP = leagueXP;
  }
  if (mergedBadges) result.badges = mergedBadges;

  return result;
}

export interface ProgressSyncTransport {
  pull(userId: string): Promise<PlayerProgressRow | null>;
  push(row: PlayerProgressRow): Promise<void>;
}

export type PullOutcome = "merged" | "noRow" | "schemaAhead" | "rejectedAnonymous";
export type PushOutcome = "pushed" | "blockedNotPulled" | "blockedSchemaAhead" | "blockedInvalidSnapshot";

/**
 * Pull-before-push coordinator mirroring `ProgressSync.swift`.
 */
export class ProgressSyncController {
  private pulledUserId: string | null = null;
  private remoteSchemaAhead = false;
  private state: ProgressSnapshot;

  constructor(
    private readonly transport: ProgressSyncTransport,
    initial: ProgressSnapshot = createDefaultSnapshot(),
  ) {
    this.state = initial;
  }

  get snapshot(): ProgressSnapshot {
    return this.state;
  }

  get canPush(): boolean {
    return this.pulledUserId !== null && !this.remoteSchemaAhead;
  }

  /** Reset local in-memory account state on sign-out or foreign user switch. */
  resetForUserSwitch(today: string = formatLocalDay()): void {
    this.pulledUserId = null;
    this.remoteSchemaAhead = false;
    this.state = createDefaultSnapshot(today);
  }

  async pull(
    userId: string,
    options: { isAnonymous?: boolean; today?: string } = {},
  ): Promise<PullOutcome> {
    if (options.isAnonymous) return "rejectedAnonymous";
    if (this.pulledUserId && this.pulledUserId !== userId) {
      this.resetForUserSwitch(options.today);
    }

    const row = await this.transport.pull(userId);
    if (!row) {
      this.pulledUserId = userId;
      this.remoteSchemaAhead = false;
      return "noRow";
    }
    if (row.schema_version > PROGRESS_SCHEMA_VERSION) {
      this.pulledUserId = userId;
      this.remoteSchemaAhead = true;
      return "schemaAhead";
    }

    this.state = mergeSnapshots(this.state, row.snapshot, options.today);
    this.pulledUserId = userId;
    this.remoteSchemaAhead = false;
    return "merged";
  }

  applyLocalUpdate(updater: (current: ProgressSnapshot) => ProgressSnapshot): void {
    this.state = updater(this.state);
  }

  async push(userId: string, now: Date = new Date()): Promise<PushOutcome> {
    if (this.pulledUserId !== userId) return "blockedNotPulled";
    if (this.remoteSchemaAhead) return "blockedSchemaAhead";
    if (!hasRequiredSnapshotFields(this.state)) return "blockedInvalidSnapshot";

    await this.transport.push({
      user_id: userId,
      snapshot: this.state,
      schema_version: PROGRESS_SCHEMA_VERSION,
      device_updated_at: now.toISOString(),
    });
    return "pushed";
  }
}
