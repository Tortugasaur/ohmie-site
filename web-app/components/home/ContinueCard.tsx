"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { SubjectIcon } from "@/components/home/SubjectIcon";
import {
  findNextPlayableLesson,
  resolveActivePlayableSubject,
} from "@/components/home/catalogHelpers";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { fetchCourse } from "@/lib/curriculum/loader";
import type { CourseFile, CurriculumManifest } from "@/lib/curriculum/types";
import {
  evaluateLessonAccess,
  guestPreviewStore,
  hasCompletedGuestPreview,
  type GuestPreviewState,
} from "@/lib/entitlements/paywallGate";
import { useDesktopOrderedProgress } from "@/lib/readiness/useDesktopChapter1";
import { useProgress } from "@/lib/sync/progressContext";

export interface ContinueCardProps {
  manifest: CurriculumManifest;
}

export function ContinueCard({ manifest }: ContinueCardProps) {
  const router = useRouter();
  const { isSignedIn, isPro } = useAuth();
  const { snapshot } = useProgress();
  const { openAuthModal } = useAuthModal();
  const { openPaywall } = usePaywallModal();

  const [course, setCourse] = useState<CourseFile | null>(null);
  const [loadingCourse, setLoadingCourse] = useState<boolean>(true);
  const [guestState, setGuestState] = useState<GuestPreviewState>(() => ({
    completedLessonId: null,
    subjectId: null,
    xpEarned: 0,
    completedAt: null,
  }));

  useEffect(() => {
    setGuestState(guestPreviewStore.read());
  }, [snapshot, isSignedIn]);

  const hasUsedGuestPreview = hasCompletedGuestPreview(guestState);
  const showGuestSaveCta = !isSignedIn && hasUsedGuestPreview;
  const guestXpToSave = guestState.xpEarned > 0 ? guestState.xpEarned : 25;

  const activeSubject = useMemo(
    () =>
      resolveActivePlayableSubject(manifest, [
        snapshot.lastActiveTopicID,
        guestState.subjectId,
        snapshot.selectedTopicID,
      ]),
    [manifest, snapshot.lastActiveTopicID, guestState.subjectId, snapshot.selectedTopicID],
  );

  useEffect(() => {
    if (!activeSubject) {
      setCourse(null);
      setLoadingCourse(false);
      return;
    }

    let cancelled = false;
    setLoadingCourse(true);

    fetchCourse(activeSubject.id)
      .then((loaded) => {
        if (!cancelled) {
          setCourse(loaded);
          setLoadingCourse(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCourse(null);
          setLoadingCourse(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeSubject]);

  // Preview builds resume Electronics in the desktop Chapter 1 order with isolated completions.
  const ordered = useDesktopOrderedProgress(activeSubject, snapshot.completedLessons);
  const progress = useMemo(() => {
    if (!ordered.subject || !course) return null;
    return findNextPlayableLesson(ordered.subject, course, ordered.completedLessons);
  }, [ordered.subject, ordered.completedLessons, course]);

  if (!activeSubject) {
    return null;
  }

  const tintHex = activeSubject.tintHex ?? "#2EA8E6";
  const playableTotal =
    progress?.totalPlayableCount ?? activeSubject.coverage.wave1ReadyLessons;
  const completedPlayable = progress?.completedPlayableCount ?? 0;
  const pct =
    playableTotal > 0
      ? Math.min(100, Math.round((completedPlayable / playableTotal) * 100))
      : 0;

  const handleLaunchNext = () => {
    const nextLesson = progress?.nextLesson;
    if (!nextLesson) {
      router.push(`/course/${activeSubject.id}`);
      return;
    }

    const playable = isLessonPlayableOnWeb(nextLesson);
    const decision = evaluateLessonAccess({
      isSignedIn,
      isPro,
      hasUsedGuestPreview,
      lessonId: nextLesson.id,
      wave1Ready: nextLesson.wave1Ready,
      playable,
    });

    trackInteraction("home", "continue_card_cta", {
      subjectId: activeSubject.id,
      lessonId: nextLesson.id,
      reason: decision.reason,
    });

    switch (decision.reason) {
      case "guest_preview":
        router.push(`/try/${activeSubject.id}?lesson=${nextLesson.id}&from=home`);
        return;
      case "signup_required":
        openAuthModal({
          mode: "signup",
          reason: "signup_required",
          xpToSave: guestXpToSave,
          nextPath: `/learn/${nextLesson.id}`,
        });
        return;
      case "paywall_required":
        openPaywall({
          source: "home_continue",
          lessonId: nextLesson.id,
          courseName: activeSubject.name,
          onUnlocked: () => router.push(`/learn/${nextLesson.id}`),
        });
        return;
      case "pro":
        router.push(`/learn/${nextLesson.id}?from=home`);
        return;
      case "ios_only":
        router.push(`/course/${activeSubject.id}`);
        return;
    }
  };

  const handleSaveGuestProgress = () => {
    trackInteraction("home", "continue_card_save_guest_xp", {
      xpToSave: guestXpToSave,
      subjectId: activeSubject.id,
    });
    openAuthModal({
      mode: "signup",
      reason: "guest_preview_complete",
      xpToSave: guestXpToSave,
      nextPath: "/home",
    });
  };

  const primaryCtaLabel = !isSignedIn
    ? "Start Free Preview"
    : progress?.allPlayableCompleted
      ? "Review Lesson"
      : completedPlayable > 0
        ? "Resume Lesson"
        : "Start Lesson";

  return (
    <section
      aria-label="Continue learning"
      className="ohmie-card overflow-hidden"
    >
      {/* Course tint top bar */}
      <div className="h-2 w-full" style={{ backgroundColor: tintHex }} />

      <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex-1 min-w-0 space-y-4">
          {/* Eyebrow: course icon + course & section name */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-white shrink-0"
              style={{ backgroundColor: tintHex }}
            >
              <SubjectIcon icon={activeSubject.icon} size={17} />
            </span>
            <span className="text-sm font-extrabold text-[var(--navy)]">
              {activeSubject.name}
            </span>
            {progress?.sectionName && (
              <>
                <span className="text-[var(--ink-soft)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-sm font-bold text-[var(--ink-mid)]">
                  {progress.sectionName}
                </span>
              </>
            )}
            {showGuestSaveCta && (
              <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] border border-[var(--amber)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--amber-text)]">
                Free preview complete · +{guestXpToSave} XP
              </span>
            )}
          </div>

          {/* Headline */}
          <div>
            {showGuestSaveCta ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--navy)]">
                  Great job on your first lesson!
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-[var(--ink-mid)]">
                  Create a free Ohmie account to keep your{" "}
                  <span className="font-extrabold text-[var(--navy)]">
                    +{guestXpToSave} XP
                  </span>
                  , sync with iOS, and keep learning {activeSubject.name}.
                </p>
              </>
            ) : loadingCourse ? (
              <div className="space-y-2 py-1" aria-busy="true">
                <div className="h-7 w-72 max-w-full rounded-lg bg-[var(--cream-deep)] animate-pulse" />
                <div className="h-4 w-48 rounded-md bg-[var(--cream)] animate-pulse" />
              </div>
            ) : (
              <>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
                  {progress?.allPlayableCompleted ? "All web lessons complete" : "Up next"}
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-[var(--navy)]">
                  {progress?.nextLesson?.title ?? activeSubject.name}
                </h1>
              </>
            )}
          </div>

          {/* Progress bar */}
          <div className="max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-[var(--ink-mid)]">
              <span>Course web progress</span>
              <span className="tabular-nums text-[var(--navy)]">
                {completedPlayable} / {playableTotal} lessons ({pct}%)
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full bg-[var(--cream-deep)] overflow-hidden"
              role="progressbar"
              aria-valuenow={completedPlayable}
              aria-valuemin={0}
              aria-valuemax={playableTotal}
              aria-label={`${activeSubject.name} progress`}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: completedPlayable > 0 ? "var(--leaf)" : tintHex,
                }}
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {showGuestSaveCta ? (
              <button
                type="button"
                onClick={handleSaveGuestProgress}
                className="ohmie-btn-amber px-5 py-3 text-sm sm:text-base"
              >
                <span>Save your +{guestXpToSave} XP &amp; unlock full access</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLaunchNext}
                disabled={loadingCourse}
                className="ohmie-btn-primary px-6 py-3 text-sm sm:text-base"
              >
                <span>{primaryCtaLabel}</span>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            )}

            <Link
              href={`/course/${activeSubject.id}`}
              onClick={() =>
                trackInteraction("home", "continue_card_roadmap", {
                  subjectId: activeSubject.id,
                })
              }
              className="ohmie-btn-outline px-4 py-3 text-sm no-underline"
            >
              View Course Roadmap
            </Link>
          </div>
        </div>

        {/* Mascot accent */}
        <div className="hidden sm:flex shrink-0 items-center justify-center rounded-2xl bg-[var(--cream)] border-2 border-[var(--stroke)] p-4">
          <OhmieAvatar
            mood={showGuestSaveCta || progress?.allPlayableCompleted ? "celebrate" : "idle"}
            size={104}
            alt="Ohmie mascot cheering you on"
          />
        </div>
      </div>
    </section>
  );
}
