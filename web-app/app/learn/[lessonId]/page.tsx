"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { LessonExperience } from "@/components/lesson/LessonExperience";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { SlowLoadNotice } from "@/components/shell/SlowLoadNotice";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { findNextPlayableInCourse } from "@/lib/curriculum/nextLesson";
import { isHiddenOnDesktopRoadmap } from "@/lib/readiness/desktopChapter1";
import { usesDesktopChapter1 } from "@/lib/readiness/useDesktopChapter1";
import { findLessonById, type FoundLesson } from "@/lib/curriculum/loader";
import { IOS_ONLY_BADGE_LABEL } from "@/lib/curriculum/types";
import {
  evaluateLessonAccess,
  guestPreviewStore,
  hasCompletedGuestPreview,
  type GuestPreviewState,
} from "@/lib/entitlements/paywallGate";
import { useProgress } from "@/lib/sync/progressContext";

export default function LearnLessonPage() {
  const params = useParams<{ lessonId?: string | string[] }>();
  const rawLessonId = Array.isArray(params?.lessonId) ? params.lessonId[0] : params?.lessonId;
  const parsedLessonId = rawLessonId ? Number(rawLessonId) : Number.NaN;
  // 0 is a real lesson id (Electronics "Switch it on", shown on desktop as Instant Loop).
  const isValidLessonId = Number.isInteger(parsedLessonId) && parsedLessonId >= 0;

  const auth = useAuth();
  const { snapshot } = useProgress();
  const { openAuthModal } = useAuthModal();
  const { openPaywall } = usePaywallModal();

  const [found, setFound] = useState<FoundLesson | null>(null);
  const [loadingLesson, setLoadingLesson] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);

  const [guestHydrated, setGuestHydrated] = useState<boolean>(false);
  const [guestState, setGuestState] = useState<GuestPreviewState>({
    completedLessonId: null,
    subjectId: null,
    xpEarned: 0,
    completedAt: null,
  });

  // Latch active runner mode per lessonId so finishing a guest preview keeps the celebration screen mounted.
  const [activeSession, setActiveSession] = useState<{
    lessonId: number;
    mode: "lesson" | "preview";
  } | null>(null);

  const loadLesson = useCallback(async () => {
    if (!isValidLessonId) {
      setFound(null);
      setNotFound(true);
      setError(null);
      setLoadingLesson(false);
      return;
    }

    setLoadingLesson(true);
    setError(null);
    setNotFound(false);

    try {
      const result = await findLessonById(parsedLessonId);
      if (!result) {
        setFound(null);
        setNotFound(true);
      } else {
        setFound(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load this lesson right now.");
    } finally {
      setLoadingLesson(false);
    }
  }, [isValidLessonId, parsedLessonId]);

  useEffect(() => {
    setActiveSession(null);
    void loadLesson();
  }, [loadLesson]);

  useEffect(() => {
    setGuestState(guestPreviewStore.read());
    setGuestHydrated(true);
  }, [auth.isSignedIn, snapshot]);

  // If a signed-in Pro session logs out mid-route, clear the latched "lesson" mode.
  useEffect(() => {
    if (!auth.loading && !auth.isSignedIn && activeSession?.mode === "lesson") {
      setActiveSession(null);
    }
  }, [activeSession?.mode, auth.isSignedIn, auth.loading]);

  const playable = useMemo(
    () => (found ? isLessonPlayableOnWeb(found.lesson) : false),
    [found],
  );

  const nextPlayableLessonId = useMemo(
    () => (found ? findNextPlayableInCourse(found.course, found.lesson.id) : null),
    [found],
  );

  const hasUsedGuestPreview = hasCompletedGuestPreview(guestState);
  const guestXpToSave = guestState.xpEarned > 0 ? guestState.xpEarned : 25;

  const decision = useMemo(() => {
    if (!found) return null;
    return evaluateLessonAccess({
      isSignedIn: auth.isSignedIn,
      isPro: auth.isPro,
      hasUsedGuestPreview,
      lessonId: found.lesson.id,
      wave1Ready: found.lesson.wave1Ready,
      playable,
    });
  }, [auth.isPro, auth.isSignedIn, found, hasUsedGuestPreview, playable]);

  // Latch access once granted for this lesson so completing a guest preview does not unmount LessonRunner.
  useEffect(() => {
    if (auth.loading || loadingLesson || !guestHydrated || !found || !decision) return;
    if (activeSession?.lessonId === found.lesson.id) return;

    if (decision.reason === "pro") {
      setActiveSession({ lessonId: found.lesson.id, mode: "lesson" });
    } else if (decision.reason === "guest_preview") {
      setActiveSession({ lessonId: found.lesson.id, mode: "preview" });
    }
  }, [activeSession?.lessonId, auth.loading, decision, found, guestHydrated, loadingLesson]);

  // Wait until lesson data, auth state, and guest storage are ready before locking anyone out.
  if (loadingLesson || auth.loading || !guestHydrated) {
    return (
      <DesktopShell>
        <div
          className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center"
          aria-busy="true"
          aria-label="Loading lesson"
        >
          <OhmieAvatar mood="loading" size={88} alt="Loading your lesson" />
          <p className="text-base font-extrabold text-[var(--navy)]">Loading lesson…</p>
          <SlowLoadNotice />
        </div>
      </DesktopShell>
    );
  }

  if (notFound || !found) {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-lg py-10">
          <div className="ohmie-card p-8 text-center space-y-4">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
              <OhmieAvatar mood="sad" size={68} alt="Lesson not found" />
            </div>
            <h1 className="text-2xl font-black text-[var(--navy)]">Lesson not found</h1>
            <p className="text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
              We couldn&apos;t find lesson{" "}
              <code className="rounded bg-[var(--cream)] px-1.5 py-0.5 font-extrabold text-[var(--navy)]">
                {rawLessonId || "(empty)"}
              </code>
              . Head back to the catalog to pick an available course.
            </p>
            <div className="pt-1">
              <Link href="/courses" className="ohmie-btn-primary px-6 py-2.5 text-sm no-underline">
                Browse Courses
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  if (error) {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-lg py-10">
          <div className="ohmie-card p-8 text-center space-y-4">
            <h1 className="text-xl font-black text-[var(--navy)]">Couldn&apos;t load lesson</h1>
            <p className="text-sm font-semibold text-[var(--ink-mid)]">{error}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void loadLesson()}
                className="ohmie-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
              <Link href="/courses" className="ohmie-btn-outline px-4 py-2.5 text-sm no-underline">
                Back to Catalog
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  const { lesson, course } = found;
  const courseHref = `/course/${encodeURIComponent(course.subjectID)}`;

  // Active latched runner (or immediate Pro/guest_preview grant).
  if (activeSession?.lessonId === lesson.id) {
    return (
      <LessonExperience
        key={lesson.id}
        lesson={lesson}
        course={course}
        mode={activeSession.mode}
        nextPlayableLessonId={nextPlayableLessonId}
      />
    );
  }

  if (decision?.reason === "pro") {
    return (
      <LessonExperience
        key={lesson.id}
        lesson={lesson}
        course={course}
        mode="lesson"
        nextPlayableLessonId={nextPlayableLessonId}
      />
    );
  }

  if (decision?.reason === "guest_preview") {
    return (
      <LessonExperience
        key={lesson.id}
        lesson={lesson}
        course={course}
        mode="preview"
        nextPlayableLessonId={nextPlayableLessonId}
      />
    );
  }

  if (decision?.reason === "ios_only") {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-xl py-8 sm:py-12">
          <div className="ohmie-card p-7 sm:p-9 text-center space-y-5">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
              <OhmieAvatar mood="idle" size={84} alt="Ohmie mascot" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-[var(--amber)] bg-[var(--amber-tint)] px-3 py-1 text-xs font-black tracking-wide text-[var(--amber-text)]">
                {IOS_ONLY_BADGE_LABEL}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--navy)]">
                {lesson.title}
              </h1>
              {usesDesktopChapter1(course.subjectID) && isHiddenOnDesktopRoadmap(course.subjectID, lesson.id) ? (
                // Stale link to a lesson folded out of the desktop Chapter 1 path: never a runner.
                <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                  This lesson is not on the desktop Chapter 1 path. Pick a lesson from the{" "}
                  <span className="font-extrabold text-[var(--navy)]">{course.subjectName}</span> roadmap.
                </p>
              ) : (
              <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                This interactive bench is available today in the Ohmie iOS app and is being brought
                to Ohmie Desktop next. You can keep learning with the web-ready lessons in{" "}
                <span className="font-extrabold text-[var(--navy)]">{course.subjectName}</span>.
              </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              {nextPlayableLessonId !== null && (
                <Link
                  href={`/learn/${nextPlayableLessonId}`}
                  onClick={() =>
                    trackInteraction("learn_route", "ios_only_next_playable", {
                      lessonId: lesson.id,
                      nextLessonId: nextPlayableLessonId,
                    })
                  }
                  className="ohmie-btn-primary px-6 py-3 text-sm no-underline"
                >
                  Next Web-Ready Lesson →
                </Link>
              )}
              <Link
                href={courseHref}
                onClick={() =>
                  trackInteraction("learn_route", "ios_only_back_to_course", {
                    lessonId: lesson.id,
                    subjectId: course.subjectID,
                  })
                }
                className="ohmie-btn-outline px-6 py-3 text-sm no-underline"
              >
                Back to {course.subjectName}
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  if (decision?.reason === "signup_required") {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-xl py-8 sm:py-12">
          <div className="ohmie-card p-7 sm:p-9 text-center space-y-5">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--electric-tint)]">
              <OhmieAvatar mood="thumbsup" size={84} alt="Ohmie mascot" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-[var(--electric)]/40 bg-[var(--electric-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--electric-dk)]">
                Create Free Account
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--navy)]">
                Sign up to continue {course.subjectName}
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                You&apos;ve already completed your free guest preview lesson. Create a free Ohmie
                account to save your{" "}
                <span className="font-extrabold text-[var(--navy)]">+{guestXpToSave} XP</span> and
                continue to{" "}
                <span className="font-extrabold text-[var(--navy)]">{lesson.title}</span>.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  trackInteraction("learn_route", "signup_required_cta", {
                    lessonId: lesson.id,
                    subjectId: course.subjectID,
                  });
                  openAuthModal({
                    mode: "signup",
                    reason: "signup_required",
                    xpToSave: guestXpToSave,
                    nextPath: `/learn/${lesson.id}`,
                  });
                }}
                className="ohmie-btn-primary px-6 py-3 text-sm sm:text-base"
              >
                Create Free Account
              </button>
              <Link
                href={courseHref}
                className="ohmie-btn-outline px-6 py-3 text-sm sm:text-base no-underline"
              >
                Back to Course
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  // decision.reason === "paywall_required" (soft-browse: never dead-end)
  return (
    <DesktopShell>
      <div className="mx-auto max-w-xl py-8 sm:py-12">
        <div className="ohmie-card p-7 sm:p-9 text-center space-y-5">
          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--amber)] bg-[var(--amber-tint)]">
            <OhmieAvatar mood="celebrate" size={84} alt="Ohmie Pro mascot" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--amber)] bg-[var(--amber-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--amber-text)]">
              <span aria-hidden="true">★</span>
              <span>Ohmie Pro</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--navy)]">
              Unlock {lesson.title}
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
              Upgrade to Ohmie Pro for unlimited access to{" "}
              <span className="font-extrabold text-[var(--navy)]">{course.subjectName}</span>,
              Ask Ohmie AI Tutor, and synced progress across Desktop and iOS.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                trackInteraction("learn_route", "paywall_unlock_cta", {
                  lessonId: lesson.id,
                  subjectId: course.subjectID,
                });
                openPaywall({
                  source: "learn_route",
                  lessonId: lesson.id,
                  courseName: course.subjectName,
                });
              }}
              className="ohmie-btn-amber px-6 py-3 text-sm sm:text-base"
            >
              Unlock with Ohmie Pro
            </button>
            <Link
              href={courseHref}
              className="ohmie-btn-outline px-6 py-3 text-sm sm:text-base no-underline"
            >
              Back to Course
            </Link>
          </div>
        </div>
      </div>
    </DesktopShell>
  );
}
