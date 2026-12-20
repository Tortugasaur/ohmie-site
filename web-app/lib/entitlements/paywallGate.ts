// Headless Guest Preview Store & Soft-Browse Paywall Gate (D-1828, D-1874, D-1875).
//
// - GuestPreviewStore: tracks the Brilliant-style 1-lesson free guest preview in localStorage
//   (`ohmie_web_guest_v1`) and merges it safely into ProgressSync v2 snapshots without clobbering
//   any iOS-only keys.
// - evaluateLessonAccess: pure access decision function covering D-1874 (`ios_only`), Pro,
//   guest preview, guest signup gate, and D-1828 soft-browse paywall.
// - usePaywallGate: React hook combining evaluateLessonAccess + RevenueCat entitlement check +
//   PostHog `paywall_triggered` interaction tracking.

"use client";

import { useCallback, useEffect, useState } from "react";
import { trackInteraction } from "../analytics/posthog";
import { configureWebBilling } from "../billing/revenuecat";
import {
  createDefaultSnapshot,
  dayDiff,
  formatLocalDay,
  mergeSnapshots,
  type ProgressSnapshot,
} from "../sync/progressSync";

export const GUEST_PREVIEW_STORAGE_KEY = "ohmie_web_guest_v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface GuestPreviewState {
  completedLessonId: number | null;
  subjectId: string | null;
  xpEarned: number;
  completedAt: string | null;
}

export const EMPTY_GUEST_PREVIEW_STATE: GuestPreviewState = {
  completedLessonId: null,
  subjectId: null,
  xpEarned: 0,
  completedAt: null,
};

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hasCompletedGuestPreview(state: GuestPreviewState): boolean {
  return typeof state.completedLessonId === "number" && Number.isInteger(state.completedLessonId);
}

export class GuestPreviewStore {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? defaultStorage() : storage;
  }

  read(): GuestPreviewState {
    if (!this.storage) return { ...EMPTY_GUEST_PREVIEW_STATE };
    try {
      const raw = this.storage.getItem(GUEST_PREVIEW_STORAGE_KEY);
      if (!raw) return { ...EMPTY_GUEST_PREVIEW_STATE };
      const parsed = JSON.parse(raw) as Partial<GuestPreviewState>;
      const completedLessonId =
        typeof parsed.completedLessonId === "number" && Number.isInteger(parsed.completedLessonId)
          ? parsed.completedLessonId
          : null;
      return {
        completedLessonId,
        subjectId: typeof parsed.subjectId === "string" ? parsed.subjectId : null,
        xpEarned:
          typeof parsed.xpEarned === "number" && Number.isFinite(parsed.xpEarned)
            ? Math.max(0, parsed.xpEarned)
            : 0,
        completedAt: typeof parsed.completedAt === "string" ? parsed.completedAt : null,
      };
    } catch {
      return { ...EMPTY_GUEST_PREVIEW_STATE };
    }
  }

  recordCompletion(input: {
    lessonId: number;
    subjectId: string;
    xpEarned: number;
    completedAt?: string;
  }): GuestPreviewState {
    const existing = this.read();
    // Enforce the 1-lesson guest preview cap: never overwrite an already recorded preview lesson.
    if (hasCompletedGuestPreview(existing)) {
      return existing;
    }
    const next: GuestPreviewState = {
      completedLessonId: input.lessonId,
      subjectId: input.subjectId,
      xpEarned: Math.max(0, Math.round(input.xpEarned)),
      completedAt: input.completedAt ?? new Date().toISOString(),
    };
    if (this.storage) {
      try {
        this.storage.setItem(GUEST_PREVIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors in restricted environments.
      }
    }
    return next;
  }

  /**
   * Raise the XP of the recorded preview lesson (an assisted pass later upgraded to unaided mastery). Only the same
   * lesson, only upward: never a second lesson, never a downgrade.
   */
  upgradeXp(input: { lessonId: number; subjectId: string; xpEarned: number }): GuestPreviewState {
    const existing = this.read();
    if (existing.completedLessonId !== input.lessonId || existing.subjectId !== input.subjectId) return existing;
    const xpEarned = Math.max(0, Math.round(input.xpEarned));
    if (xpEarned <= (existing.xpEarned ?? 0)) return existing;
    const next: GuestPreviewState = { ...existing, xpEarned };
    if (this.storage) {
      try {
        this.storage.setItem(GUEST_PREVIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors in restricted environments.
      }
    }
    return next;
  }

  hasUsedPreview(): boolean {
    return hasCompletedGuestPreview(this.read());
  }

  clear(): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(GUEST_PREVIEW_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}

export const guestPreviewStore = new GuestPreviewStore();

/**
 * Produces a ProgressSync v2 merged snapshot incorporating a completed guest preview lesson
 * while preserving every unknown and iOS-only key on `remoteOrCurrentSnapshot`.
 */
export function mergeGuestPreviewIntoSnapshot(
  snapshot: Record<string, unknown>,
  guestState: GuestPreviewState,
  today: string = formatLocalDay(),
): ProgressSnapshot {
  const baseDefaults = createDefaultSnapshot(today);

  if (!hasCompletedGuestPreview(guestState)) {
    const localSeed: ProgressSnapshot = {
      ...baseDefaults,
      selectedSkin:
        typeof snapshot.selectedSkin === "string" ? snapshot.selectedSkin : baseDefaults.selectedSkin,
      selectedTopicID:
        typeof snapshot.selectedTopicID === "string"
          ? snapshot.selectedTopicID
          : baseDefaults.selectedTopicID,
      soundOn: typeof snapshot.soundOn === "boolean" ? snapshot.soundOn : baseDefaults.soundOn,
      hapticsOn:
        typeof snapshot.hapticsOn === "boolean" ? snapshot.hapticsOn : baseDefaults.hapticsOn,
    };
    return mergeSnapshots(localSeed, snapshot, today);
  }

  const completedLessonId = guestState.completedLessonId!;
  const existingCompleted = Array.isArray(snapshot.completedLessons)
    ? snapshot.completedLessons.filter((id): id is number => typeof id === "number")
    : [];
  const alreadyCompleted = existingCompleted.includes(completedLessonId);

  const remoteXp = typeof snapshot.xp === "number" && Number.isFinite(snapshot.xp) ? snapshot.xp : 0;
  const remoteStreak =
    typeof snapshot.streak === "number" && Number.isFinite(snapshot.streak) ? snapshot.streak : 0;
  const remoteLastStreakDay =
    typeof snapshot.lastStreakDay === "string" ? snapshot.lastStreakDay : undefined;
  const streakGap = remoteLastStreakDay ? dayDiff(remoteLastStreakDay, today) : null;
  let nextStreak = 1;
  if (streakGap === 0) {
    nextStreak = Math.max(remoteStreak, 1);
  } else if (streakGap === 1) {
    nextStreak = remoteStreak > 0 ? remoteStreak + 1 : 1;
  }

  const remoteLessonsToday =
    snapshot.savedDay === today &&
    typeof snapshot.lessonsToday === "number" &&
    Number.isFinite(snapshot.lessonsToday)
      ? snapshot.lessonsToday
      : 0;

  const guestPatch: ProgressSnapshot = {
    ...baseDefaults,
    xp: alreadyCompleted ? remoteXp : remoteXp + Math.max(0, guestState.xpEarned),
    coins: typeof snapshot.coins === "number" ? snapshot.coins : 0,
    streak: nextStreak,
    lastStreakDay: today,
    completedLessons: [completedLessonId],
    selectedSkin:
      typeof snapshot.selectedSkin === "string" ? snapshot.selectedSkin : baseDefaults.selectedSkin,
    selectedTopicID:
      typeof snapshot.selectedTopicID === "string"
        ? snapshot.selectedTopicID
        : guestState.subjectId || baseDefaults.selectedTopicID,
    soundOn: typeof snapshot.soundOn === "boolean" ? snapshot.soundOn : baseDefaults.soundOn,
    hapticsOn:
      typeof snapshot.hapticsOn === "boolean" ? snapshot.hapticsOn : baseDefaults.hapticsOn,
    completedLessonToday: true,
    lessonsToday: alreadyCompleted ? remoteLessonsToday : remoteLessonsToday + 1,
    studiedDays: [today],
    savedDay: today,
  };

  return mergeSnapshots(guestPatch, snapshot, today);
}

// ---------- Lesson Access & Soft-Browse Paywall Gate (D-1828, D-1874) ----------

export type LessonAccessReason =
  | "ios_only"
  | "pro"
  | "guest_preview"
  | "signup_required"
  | "paywall_required";

export interface LessonAccessInput {
  isSignedIn: boolean;
  isPro: boolean;
  hasUsedGuestPreview: boolean;
  lessonId: number;
  wave1Ready: boolean;
  playable?: boolean;
}

export interface LessonAccessDecision {
  allowed: boolean;
  reason: LessonAccessReason;
}

export function evaluateLessonAccess(input: LessonAccessInput): LessonAccessDecision {
  // D-1874: non-playable lessons are never playable on web regardless of entitlement.
  const isPlayable = input.playable ?? input.wave1Ready;
  if (!isPlayable) {
    return { allowed: false, reason: "ios_only" };
  }
  if (input.isPro) {
    return { allowed: true, reason: "pro" };
  }
  if (!input.isSignedIn) {
    if (!input.hasUsedGuestPreview) {
      return { allowed: true, reason: "guest_preview" };
    }
    return { allowed: false, reason: "signup_required" };
  }
  // D-1828: signed-in non-Pro users can soft-browse freely, but launching lessons triggers paywall.
  return { allowed: false, reason: "paywall_required" };
}

export interface SubscriptionRowLike {
  status: string | null;
  expires_at: string | null;
  store?: string | null;
  current_period_end?: string | null;
  will_renew?: boolean | null;
}

export interface OrgRecordLike {
  name?: string | null;
  status: string | null;
  expires_at: string | null;
}

export interface OrgMembershipRowLike {
  status: string | null;
  organizations?: OrgRecordLike | OrgRecordLike[] | null;
}

export interface EntitlementSupabaseLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(table: string): any;
}

export type ProEntitlementSource = "subscription" | "organization" | "revenuecat" | "none";

export interface ProEntitlementResult {
  isPro: boolean;
  source: ProEntitlementSource;
  subscriptionStore?: string | null;
  subscriptionStatus?: string | null;
  currentPeriodEnd?: string | null;
  willRenew?: boolean | null;
  orgName?: string | null;
  orgExpiresAt?: string | null;
}

export interface CheckProEntitlementOptions {
  supabase?: EntitlementSupabaseLike | null;
  now?: Date;
  checkRevenueCat?: (supabaseUserId: string) => Promise<boolean>;
}

export function isSubscriptionActive(
  row: SubscriptionRowLike,
  now: Date = new Date(),
): boolean {
  const status = (row.status ?? "").toLowerCase();
  if (status === "active" || status === "trialing") {
    if (!row.expires_at) return true;
    const exp = Date.parse(row.expires_at);
    return Number.isNaN(exp) || exp > now.getTime();
  }
  if (status === "cancelled" && row.expires_at) {
    const exp = Date.parse(row.expires_at);
    return !Number.isNaN(exp) && exp > now.getTime();
  }
  return false;
}

export function isOrgSeatActive(
  row: OrgMembershipRowLike,
  now: Date = new Date(),
): boolean {
  if ((row.status ?? "").toLowerCase() !== "active") return false;
  const org = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
  if (!org || (org.status ?? "").toLowerCase() !== "active") return false;
  if (!org.expires_at) return true;
  const exp = Date.parse(org.expires_at);
  return !Number.isNaN(exp) && exp > now.getTime();
}

/**
 * Resolves Ohmie Pro entitlement across all 3 D-1875 sources:
 *   1. Supabase `public.subscriptions` (active, trialing, or unexpired cancelled)
 *   2. Supabase `public.org_members` + `organizations` (active member in active org)
 *   3. RevenueCat Web Billing (`configureWebBilling(userId).hasPro()`)
 */
export async function resolveProEntitlement(
  supabaseUserId: string | null | undefined,
  options: CheckProEntitlementOptions = {},
): Promise<ProEntitlementResult> {
  if (!supabaseUserId?.trim()) return { isPro: false, source: "none" };
  const normalizedUserId = supabaseUserId.trim().toLowerCase();
  const now = options.now ?? new Date();

  if (options.supabase) {
    try {
      const { data: subs } = await options.supabase
        .from("subscriptions")
        .select("status, expires_at, store, will_renew")
        .eq("user_id", normalizedUserId);
      if (Array.isArray(subs)) {
        const activeSub = (subs as SubscriptionRowLike[]).find((row) =>
          isSubscriptionActive(row, now),
        );
        if (activeSub) {
          return {
            isPro: true,
            source: "subscription",
            subscriptionStore: activeSub.store ?? null,
            subscriptionStatus: activeSub.status ?? null,
            currentPeriodEnd: activeSub.current_period_end ?? activeSub.expires_at ?? null,
            willRenew: typeof activeSub.will_renew === "boolean" ? activeSub.will_renew : null,
          };
        }
      }
    } catch {
      // Fall through to org_members & RevenueCat checks.
    }

    try {
      const { data: seats } = await options.supabase
        .from("org_members")
        .select("status, organizations(name, status, expires_at)")
        .eq("user_id", normalizedUserId)
        .eq("status", "active");
      if (Array.isArray(seats)) {
        const activeSeat = (seats as OrgMembershipRowLike[]).find((row) =>
          isOrgSeatActive(row, now),
        );
        if (activeSeat) {
          const org = Array.isArray(activeSeat.organizations)
            ? activeSeat.organizations[0]
            : activeSeat.organizations;
          return {
            isPro: true,
            source: "organization",
            orgName: org?.name ?? null,
            orgExpiresAt: org?.expires_at ?? null,
          };
        }
      }
    } catch {
      // Fall through to RevenueCat check.
    }
  }

  try {
    const rcCheck =
      options.checkRevenueCat ??
      (async (uid: string) => {
        const billing = configureWebBilling(uid);
        return billing.hasPro();
      });
    if (await rcCheck(supabaseUserId)) {
      return {
        isPro: true,
        source: "revenuecat",
        subscriptionStore: "RC_BILLING",
      };
    }
  } catch {
    // RevenueCat Web Billing may be unconfigured in local dev; treat as non-Pro.
  }

  return { isPro: false, source: "none" };
}

/**
 * Checks whether a real signed-in Supabase user holds Ohmie Pro across Supabase `subscriptions`,
 * `org_members`, and RevenueCat Web Billing (D-1875).
 */
export async function checkProEntitlement(
  supabaseUserId: string | null | undefined,
  options: CheckProEntitlementOptions = {},
): Promise<boolean> {
  const result = await resolveProEntitlement(supabaseUserId, options);
  return result.isPro;
}

export interface UsePaywallGateOptions {
  userId?: string | null;
  isSignedIn: boolean;
  isPro?: boolean;
  supabase?: EntitlementSupabaseLike | null;
  store?: GuestPreviewStore;
}

export interface PaywallGateState {
  isPro: boolean;
  checkingEntitlement: boolean;
  hasUsedGuestPreview: boolean;
  paywallOpen: boolean;
  paywallSource: string | null;
  paywallLessonId: number | null;
  refreshEntitlement: () => Promise<boolean>;
  requestLessonAccess: (input: {
    lessonId: number;
    wave1Ready: boolean;
    playable?: boolean;
    source?: string;
  }) => LessonAccessDecision;
  triggerPaywall: (source: string, lessonId?: number) => void;
  closePaywall: () => void;
  recordGuestPreviewCompletion: (input: {
    lessonId: number;
    subjectId: string;
    xpEarned: number;
  }) => GuestPreviewState;
}

export function usePaywallGate(options: UsePaywallGateOptions): PaywallGateState {
  const store = options.store ?? guestPreviewStore;
  const [resolvedPro, setResolvedPro] = useState<boolean>(Boolean(options.isPro));
  const [checkingEntitlement, setCheckingEntitlement] = useState<boolean>(false);
  const [hasUsedGuestPreview, setHasUsedGuestPreview] = useState<boolean>(false);
  const [paywallOpen, setPaywallOpen] = useState<boolean>(false);
  const [paywallSource, setPaywallSource] = useState<string | null>(null);
  const [paywallLessonId, setPaywallLessonId] = useState<number | null>(null);

  const effectiveIsPro = options.isPro !== undefined ? options.isPro : resolvedPro;

  useEffect(() => {
    setHasUsedGuestPreview(store.hasUsedPreview());
  }, [store]);

  const refreshEntitlement = useCallback(async () => {
    if (!options.isSignedIn || !options.userId) {
      setResolvedPro(false);
      return false;
    }
    setCheckingEntitlement(true);
    try {
      const pro = await checkProEntitlement(options.userId, { supabase: options.supabase });
      setResolvedPro(pro);
      return pro;
    } finally {
      setCheckingEntitlement(false);
    }
  }, [options.isSignedIn, options.supabase, options.userId]);

  useEffect(() => {
    if (options.isPro !== undefined) {
      setResolvedPro(options.isPro);
      return;
    }
    void refreshEntitlement();
  }, [options.isPro, refreshEntitlement]);

  const triggerPaywall = useCallback((source: string, lessonId?: number) => {
    setPaywallOpen(true);
    setPaywallSource(source);
    setPaywallLessonId(lessonId ?? null);
    trackInteraction(source, "paywall_triggered", {
      source,
      ...(lessonId !== undefined ? { lessonId } : {}),
    });
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallOpen(false);
  }, []);

  const requestLessonAccess = useCallback(
    (input: {
      lessonId: number;
      wave1Ready: boolean;
      playable?: boolean;
      source?: string;
    }): LessonAccessDecision => {
      const used = store.hasUsedPreview();
      setHasUsedGuestPreview(used);
      const decision = evaluateLessonAccess({
        isSignedIn: options.isSignedIn,
        isPro: effectiveIsPro,
        hasUsedGuestPreview: used,
        lessonId: input.lessonId,
        wave1Ready: input.wave1Ready,
        playable: input.playable,
      });

      if (!decision.allowed && decision.reason === "paywall_required") {
        triggerPaywall(input.source ?? "lesson_launch", input.lessonId);
      }
      return decision;
    },
    [effectiveIsPro, options.isSignedIn, store, triggerPaywall],
  );

  const recordGuestPreviewCompletion = useCallback(
    (input: { lessonId: number; subjectId: string; xpEarned: number }) => {
      const next = store.recordCompletion(input);
      setHasUsedGuestPreview(hasCompletedGuestPreview(next));
      return next;
    },
    [store],
  );

  return {
    isPro: effectiveIsPro,
    checkingEntitlement,
    hasUsedGuestPreview,
    paywallOpen,
    paywallSource,
    paywallLessonId,
    refreshEntitlement,
    requestLessonAccess,
    triggerPaywall,
    closePaywall,
    recordGuestPreviewCompletion,
  };
}
