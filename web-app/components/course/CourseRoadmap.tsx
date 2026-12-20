"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { SubjectIcon } from "@/components/home/SubjectIcon";
import {
  findNextPlayableLesson,
  getLessonNodeState,
  groupSectionsByChapter,
  type LessonNodeState,
} from "@/components/home/catalogHelpers";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import {
  getLessonPlayableStatus,
  isLessonPlayableOnWeb,
} from "@/lib/curriculum/engines";
import {
  IOS_ONLY_BADGE_LABEL,
  type CourseFile,
  type Lesson,
  type SubjectSummary,
} from "@/lib/curriculum/types";
import {
  evaluateLessonAccess,
  guestPreviewStore,
  hasCompletedGuestPreview,
  type GuestPreviewState,
} from "@/lib/entitlements/paywallGate";
import { useProgress } from "@/lib/sync/progressContext";

export interface CourseRoadmapProps {
  subject: SubjectSummary;
  course: CourseFile;
}

export function CourseRoadmap({ subject, course }: CourseRoadmapProps) {
  const router = useRouter();
  const { isSignedIn, isPro } = useAuth();
  const { snapshot } = useProgress();
  const { openAuthModal } = useAuthModal();
  const { openPaywall } = usePaywallModal();

  const [iosHandoffLesson, setIosHandoffLesson] = useState<Lesson | null>(null);
  const [guestState, setGuestState] = useState<GuestPreviewState>(() => ({
    completedLessonId: null,
    subjectId: null,
    xpEarned: 0,
    completedAt: null,
  }));

  useEffect(() => {
    setGuestState(guestPreviewStore.read());
  }, [snapshot, isSignedIn]);

  useEffect(() => {
    if (!iosHandoffLesson) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIosHandoffLesson(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [iosHandoffLesson]);

  const hasUsedGuestPreview = hasCompletedGuestPreview(guestState);
  const guestXpToSave = guestState.xpEarned > 0 ? guestState.xpEarned : 25;
  const tintHex = subject.tintHex ?? "#2EA8E6";

  const completedSet = useMemo(
    () => new Set<number>(snapshot.completedLessons),
    [snapshot.completedLessons],
  );

  const lessonsById = useMemo(
    () => new Map<number, Lesson>(course.lessons.map((l) => [l.id, l])),
    [course.lessons],
  );

  const chapterGroups = useMemo(
    () => groupSectionsByChapter(subject),
    [subject],
  );

  const nextInfo = useMemo(
    () => findNextPlayableLesson(subject, course, snapshot.completedLessons),
    [subject, course, snapshot.completedLessons],
  );

  const nextUpLessonId = nextInfo.allPlayableCompleted
    ? null
    : (nextInfo.nextLesson?.id ?? null);

  const totals = useMemo(() => {
    const totalLessons = course.lessons.length || subject.coverage.lessons;
    const playableLessons = course.lessons.filter((lesson) =>
      isLessonPlayableOnWeb(lesson),
    ).length;
    const completedCount = course.lessons.filter((lesson) =>
      completedSet.has(lesson.id),
    ).length;
    const pct =
      totalLessons > 0
        ? Math.min(100, Math.round((completedCount / totalLessons) * 100))
        : 0;
    return { totalLessons, playableLessons, completedCount, pct };
  }, [course.lessons, subject.coverage.lessons, completedSet]);

  const launchPlayableLesson = useCallback(
    (lesson: Lesson, nodeState: LessonNodeState | "header_preview" | "ios_handoff_jump") => {
      const playable = isLessonPlayableOnWeb(lesson);
      const decision = evaluateLessonAccess({
        isSignedIn,
        isPro,
        hasUsedGuestPreview,
        lessonId: lesson.id,
        wave1Ready: lesson.wave1Ready,
        playable,
      });

      trackInteraction("course_roadmap", "lesson_click", {
        subjectId: subject.id,
        lessonId: lesson.id,
        state: nodeState,
        reason: decision.reason,
      });

      switch (decision.reason) {
        case "guest_preview":
          router.push(`/try/${subject.id}?lesson=${lesson.id}`);
          return;
        case "signup_required":
          openAuthModal({
            mode: "signup",
            reason: "signup_required",
            xpToSave: guestXpToSave,
            nextPath: `/learn/${lesson.id}`,
          });
          return;
        case "paywall_required":
          openPaywall({
            source: "course_roadmap",
            lessonId: lesson.id,
            courseName: course.subjectName,
            onUnlocked: () => router.push(`/learn/${lesson.id}`),
          });
          return;
        case "pro":
          router.push(`/learn/${lesson.id}`);
          return;
        case "ios_only":
          // Not open on the web (readiness source): nothing launches.
          return;
      }
    },
    [
      course.subjectName,
      guestXpToSave,
      hasUsedGuestPreview,
      isPro,
      isSignedIn,
      openAuthModal,
      openPaywall,
      router,
      subject.id,
    ],
  );

  const handleLessonClick = (lesson: Lesson, state: LessonNodeState) => {
    const playableStatus = getLessonPlayableStatus(lesson);
    if (!playableStatus.playable) {
      // Coming soon: disabled, no handoff and no runner (lib/readiness/webReadiness.ts).
      return;
    }
    launchPlayableLesson(lesson, state);
  };

  let runningSectionIndex = 0;

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <Link
          href="/courses"
          className="inline-flex items-center gap-1.5 font-extrabold text-[var(--ink-mid)] hover:text-[var(--electric-dk)] transition-colors no-underline"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          <span>All Courses</span>
        </Link>
        <span className="text-[var(--ink-soft)]" aria-hidden="true">
          /
        </span>
        <span className="font-extrabold text-[var(--navy)]">
          {subject.name}
        </span>
      </nav>

      {/* Course header banner */}
      <header className="ohmie-card overflow-hidden">
        <div className="h-2.5 w-full" style={{ backgroundColor: tintHex }} />
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <span
                className="inline-flex h-14 w-14 items-center justify-center rounded-2xl text-white shrink-0 shadow-xs"
                style={{ backgroundColor: tintHex }}
              >
                <SubjectIcon icon={subject.icon} size={28} />
              </span>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--navy)]">
                    {subject.name}
                  </h1>
                  {subject.visibleInCatalog === false && (
                    <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] border border-[var(--amber)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--amber-text)]">
                      Hidden Catalog Preview
                    </span>
                  )}
                </div>
                <p className="text-sm sm:text-base text-[var(--ink-mid)] max-w-2xl leading-relaxed">
                  {subject.blurb}
                </p>
              </div>
            </div>

            {nextInfo.nextLesson && (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    launchPlayableLesson(nextInfo.nextLesson!, "header_preview")
                  }
                  className="ohmie-btn-primary px-5 py-3 text-sm"
                >
                  <span>
                    {!isSignedIn && !hasUsedGuestPreview
                      ? "Start Free Preview"
                      : totals.completedCount > 0
                        ? "Continue Course"
                        : "Start Course"}
                  </span>
                  <svg
                    width="16"
                    height="16"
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
              </div>
            )}
          </div>

          {/* Stats row & progress bar */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--leaf-tint)] px-3 py-1 text-xs font-extrabold text-[var(--leaf-text)] tabular-nums">
              <span>
                {totals.completedCount} / {totals.totalLessons} completed
              </span>
            </span>

            {totals.playableLessons > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--electric-tint)] px-3 py-1 text-xs font-extrabold text-[var(--electric-dk)] tabular-nums">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[var(--electric)]"
                  aria-hidden="true"
                />
                <span>
                  {totals.playableLessons === totals.totalLessons
                    ? `${totals.playableLessons} interactive lessons on web`
                    : `${totals.playableLessons} of ${totals.totalLessons} interactive on web`}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--cream)] border border-[var(--stroke)] px-3 py-1 text-xs font-bold text-[var(--ink-mid)]">
                <span>{IOS_ONLY_BADGE_LABEL}</span>
              </span>
            )}
          </div>

          {totals.totalLessons > 0 && (
            <div className="max-w-lg">
              <div
                className="h-2 w-full rounded-full bg-[var(--cream-deep)] overflow-hidden"
                role="progressbar"
                aria-valuenow={totals.completedCount}
                aria-valuemin={0}
                aria-valuemax={totals.totalLessons}
                aria-label={`${subject.name} completion`}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${totals.pct}%`,
                    backgroundColor:
                      totals.completedCount > 0 ? "var(--leaf)" : tintHex,
                  }}
                />
              </div>
            </div>
          )}

          {/* Subtle 1-Free-Lesson Preview banner for guests */}
          {!isSignedIn && !hasUsedGuestPreview && totals.playableLessons > 0 && (
            <div className="rounded-2xl border-2 border-[var(--electric)]/30 bg-[var(--electric-tint)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-bold text-[var(--electric-dk)]">
                <span className="font-black">1 Free Interactive Preview:</span>{" "}
                Click any web-playable lesson below to try it immediately — no account needed.
              </div>
              {nextInfo.nextLesson && (
                <button
                  type="button"
                  onClick={() =>
                    launchPlayableLesson(nextInfo.nextLesson!, "header_preview")
                  }
                  className="shrink-0 rounded-xl bg-[var(--electric)] text-white px-3.5 py-1.5 text-xs font-extrabold cursor-pointer border-0 hover:brightness-105 transition"
                >
                  Try first lesson
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Chapters & Sections Roadmap */}
      {chapterGroups.length === 0 ? (
        <div className="ohmie-card p-8 text-center space-y-3">
          <p className="text-base font-extrabold text-[var(--navy)]">
            Curriculum outline coming soon
          </p>
          <p className="text-sm text-[var(--ink-mid)]">
            This track doesn&apos;t have published web sections yet. Explore our web-playable courses in the meantime.
          </p>
          <div className="pt-1">
            <Link
              href="/courses"
              className="ohmie-btn-outline px-4 py-2.5 text-sm no-underline"
            >
              Back to Course Catalog
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {chapterGroups.map((group, groupIdx) => {
            const chapterTint = group.chapter?.tintHex ?? tintHex;
            return (
              <section
                key={group.chapter?.id ?? `ungrouped-${groupIdx}`}
                className="space-y-5"
              >
                {group.chapter && (
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black text-white shrink-0"
                      style={{ backgroundColor: chapterTint }}
                    >
                      {groupIdx + 1}
                    </span>
                    <div>
                      <h2 className="text-xl font-black tracking-tight text-[var(--navy)]">
                        {group.chapter.name}
                      </h2>
                      {group.chapter.blurb && (
                        <p className="text-sm text-[var(--ink-mid)]">
                          {group.chapter.blurb}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-5">
                  {group.sections.map((section) => {
                    runningSectionIndex += 1;
                    const sectionNumber = runningSectionIndex;

                    const sectionLessons: Lesson[] = section.lessonIDs
                      .map((id) => lessonsById.get(id))
                      .filter((lesson): lesson is Lesson => Boolean(lesson));

                    const secCompleted = sectionLessons.filter((l) =>
                      completedSet.has(l.id),
                    ).length;
                    const secPlayable = sectionLessons.filter((l) =>
                      isLessonPlayableOnWeb(l),
                    ).length;

                    return (
                      <div key={section.id} className="ohmie-card p-5 sm:p-6 space-y-5">
                        {/* Section header */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[var(--stroke)] pb-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
                                Section {sectionNumber}
                              </span>
                              {secCompleted === sectionLessons.length &&
                                sectionLessons.length > 0 && (
                                  <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--leaf-text)]">
                                    Complete
                                  </span>
                                )}
                            </div>
                            <h3 className="text-lg font-black text-[var(--navy)]">
                              {section.name}
                            </h3>
                            {(section.objective || section.blurb) && (
                              <p className="text-sm text-[var(--ink-mid)] leading-relaxed max-w-3xl">
                                {section.objective || section.blurb}
                              </p>
                            )}
                          </div>

                          <div className="shrink-0 flex items-center gap-2 text-xs font-extrabold">
                            <span className="rounded-full bg-[var(--cream)] border border-[var(--stroke)] px-2.5 py-1 text-[var(--navy)] tabular-nums">
                              {secCompleted}/{sectionLessons.length} done
                            </span>
                            {secPlayable > 0 &&
                              secPlayable < sectionLessons.length && (
                                <span className="rounded-full bg-[var(--electric-tint)] px-2.5 py-1 text-[var(--electric-dk)] tabular-nums">
                                  {secPlayable} on web
                                </span>
                              )}
                          </div>
                        </div>

                        {/* Lesson nodes grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {sectionLessons.map((lesson, idx) => {
                            const state = getLessonNodeState(
                              lesson,
                              completedSet,
                              nextUpLessonId,
                            );
                            const displayPos = idx + 1;

                            if (state === "completed") {
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => handleLessonClick(lesson, state)}
                                  className="group w-full text-left rounded-2xl border-2 border-[var(--leaf)] bg-[var(--leaf-tint)]/45 hover:bg-[var(--leaf-tint)] px-4 py-3.5 flex items-center gap-3.5 transition-all cursor-pointer"
                                >
                                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--leaf)] text-white ring-4 ring-[var(--leaf-tint)]">
                                    <svg
                                      width="18"
                                      height="18"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="3"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M20 6L9 17l-5-5" />
                                    </svg>
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-extrabold text-[var(--leaf-text)]">
                                      Lesson {displayPos} · Completed
                                    </div>
                                    <div className="text-sm sm:text-base font-extrabold text-[var(--navy)] truncate">
                                      {lesson.title}
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-full bg-[var(--card)] border border-[var(--leaf)]/40 px-2.5 py-1 text-xs font-extrabold text-[var(--leaf-text)]">
                                    Review
                                  </span>
                                </button>
                              );
                            }

                            if (state === "next_up") {
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => handleLessonClick(lesson, state)}
                                  className="group w-full text-left rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)]/75 hover:bg-[var(--electric-tint)] px-4 py-3.5 flex items-center gap-3.5 shadow-[0_3px_0_var(--electric)] active:translate-y-0.5 transition-all cursor-pointer"
                                >
                                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--electric)] text-white font-black text-sm ring-4 ring-[var(--electric-tint)]">
                                    {displayPos}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-extrabold text-[var(--electric-dk)]">
                                      Lesson {displayPos} · Up Next
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-[var(--navy)] truncate">
                                      {lesson.title}
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-xl bg-[var(--electric)] px-3 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_var(--electric-dk)]">
                                    {!isSignedIn && !hasUsedGuestPreview
                                      ? "Free Preview"
                                      : "Start"}
                                  </span>
                                </button>
                              );
                            }

                            if (state === "playable") {
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => handleLessonClick(lesson, state)}
                                  className="group w-full text-left rounded-2xl border-2 border-[var(--stroke)] bg-[var(--card)] hover:border-[var(--electric)] hover:-translate-y-0.5 px-4 py-3.5 flex items-center gap-3.5 shadow-[0_2px_0_var(--stroke)] transition-all cursor-pointer"
                                >
                                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--cream)] border-2 border-[var(--stroke)] text-sm font-black text-[var(--navy)] group-hover:border-[var(--electric)] group-hover:text-[var(--electric-dk)] transition-colors">
                                    {displayPos}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-[var(--ink-soft)]">
                                      Lesson {displayPos}
                                    </div>
                                    <div className="text-sm sm:text-base font-extrabold text-[var(--navy)] group-hover:text-[var(--electric-dk)] transition-colors truncate">
                                      {lesson.title}
                                    </div>
                                  </div>
                                  <span
                                    className="text-[var(--ink-soft)] group-hover:text-[var(--electric-dk)] transition-colors"
                                    aria-hidden="true"
                                  >
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="M9 6l6 6-6 6" />
                                    </svg>
                                  </span>
                                </button>
                              );
                            }

                            // state === "ios_only": Coming soon. Focusable and announced, but disabled: no click, key,
                            // resume or handoff opens it (lib/readiness/webReadiness.ts).
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                aria-disabled="true"
                                aria-label={`${displayPos}. ${lesson.title}. ${IOS_ONLY_BADGE_LABEL}`}
                                data-readiness="coming-soon"
                                onClick={(event) => event.preventDefault()}
                                className="group w-full text-left rounded-2xl border-2 border-dashed border-[var(--stroke)] bg-[var(--cream)] px-4 py-3.5 flex items-center gap-3.5 cursor-not-allowed"
                              >
                                <span
                                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--cream-deep)] text-[var(--ink-soft)]"
                                  aria-hidden="true"
                                >
                                  <svg
                                    width="17"
                                    height="17"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
                                    <path d="M11 18h2" />
                                  </svg>
                                </span>
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="text-sm font-extrabold text-[var(--ink-mid)] truncate">
                                    {displayPos}. {lesson.title}
                                  </div>
                                  <span className="inline-flex items-center rounded-full bg-[var(--card)] border border-[var(--stroke)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-mid)]">
                                    {IOS_ONLY_BADGE_LABEL}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* iOS-Only Handoff Modal */}
      {iosHandoffLesson && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-handoff-title"
          onClick={() => setIosHandoffLesson(null)}
        >
          <div
            className="ohmie-card max-w-md w-full p-6 space-y-5 relative"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIosHandoffLesson(null)}
              aria-label="Close"
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--cream)] hover:bg-[var(--cream-deep)] text-[var(--ink-mid)] cursor-pointer border-0"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>

            <div className="flex items-center gap-4 pr-6">
              <div className="rounded-2xl bg-[var(--cream)] border border-[var(--stroke)] p-2 shrink-0">
                <OhmieAvatar mood="idle" size={64} alt="Ohmie mascot" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-[var(--cream)] border border-[var(--stroke)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-mid)]">
                  {IOS_ONLY_BADGE_LABEL}
                </span>
                <h2
                  id="ios-handoff-title"
                  className="mt-1.5 text-lg font-black text-[var(--navy)] leading-snug"
                >
                  {iosHandoffLesson.title}
                </h2>
              </div>
            </div>

            <p className="text-sm text-[var(--ink-mid)] leading-relaxed">
              This lesson uses an iOS-native interactive bench that&apos;s coming to web
              soon. You can play it today on Ohmie for iPhone &amp; iPad — your XP and
              streak stay synced automatically across devices.
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              <a
                href="https://ohmie.io"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackInteraction("course_roadmap", "ios_handoff_app_store", {
                    subjectId: subject.id,
                    lessonId: iosHandoffLesson.id,
                  })
                }
                className="ohmie-btn-primary w-full px-4 py-3 text-sm no-underline"
              >
                Open Ohmie on the App Store
              </a>

              {nextInfo.nextLesson ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = nextInfo.nextLesson!;
                    setIosHandoffLesson(null);
                    launchPlayableLesson(target, "ios_handoff_jump");
                  }}
                  className="ohmie-btn-outline w-full px-4 py-2.5 text-sm"
                >
                  Jump to next web-playable lesson
                </button>
              ) : (
                <Link
                  href="/course/programming"
                  onClick={() => {
                    trackInteraction("course_roadmap", "ios_handoff_try_programming", {
                      subjectId: subject.id,
                    });
                    setIosHandoffLesson(null);
                  }}
                  className="ohmie-btn-outline w-full px-4 py-2.5 text-sm no-underline"
                >
                  Try Programming on Web (67 lessons)
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
