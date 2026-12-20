"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { LessonExperience } from "@/components/lesson/LessonExperience";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { fetchCourse, getFirstPlayableLesson } from "@/lib/curriculum/loader";
import { IOS_ONLY_BADGE_LABEL, type CourseFile, type Lesson } from "@/lib/curriculum/types";
import {
  guestPreviewStore,
  hasCompletedGuestPreview,
  type GuestPreviewState,
} from "@/lib/entitlements/paywallGate";
import { useProgress } from "@/lib/sync/progressContext";

function findNextPlayableInCourse(course: CourseFile, currentLessonId: number): number | null {
  const currentIdx = course.lessons.findIndex((item) => item.id === currentLessonId);
  const start = currentIdx >= 0 ? currentIdx + 1 : 0;
  for (let i = start; i < course.lessons.length; i++) {
    const candidate = course.lessons[i];
    if (candidate.id !== currentLessonId && isLessonPlayableOnWeb(candidate)) {
      return candidate.id;
    }
  }
  return null;
}

function TryCourseLoadingView() {
  return (
    <DesktopShell>
      <div
        className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center"
        aria-busy="true"
        aria-label="Preparing your preview lesson"
      >
        <OhmieAvatar mood="loading" size={88} alt="Preparing your preview lesson" />
        <p className="text-base font-extrabold text-[var(--navy)]">
          Preparing your lesson preview…
        </p>
      </div>
    </DesktopShell>
  );
}

function TryCourseContent() {
  const params = useParams<{ course?: string | string[] }>();
  const searchParams = useSearchParams();

  const rawCourse = Array.isArray(params?.course) ? params.course[0] : params?.course;
  const courseSlug = rawCourse ? decodeURIComponent(rawCourse).trim() : "";

  const rawLessonParam = searchParams?.get("lesson");
  const requestedLessonId =
    rawLessonParam && /^\d+$/.test(rawLessonParam.trim())
      ? Number(rawLessonParam.trim())
      : null;

  const auth = useAuth();
  const { snapshot } = useProgress();
  const { openAuthModal } = useAuthModal();
  const { openPaywall } = usePaywallModal();

  const [course, setCourse] = useState<CourseFile | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loadingCourse, setLoadingCourse] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);

  const [guestHydrated, setGuestHydrated] = useState<boolean>(false);
  const [guestState, setGuestState] = useState<GuestPreviewState>({
    completedLessonId: null,
    subjectId: null,
    xpEarned: 0,
    completedAt: null,
  });

  // Latch active runner mode per lessonId so finishing a preview stays on the celebration screen.
  const [activeSession, setActiveSession] = useState<{
    lessonId: number;
    mode: "lesson" | "preview";
  } | null>(null);

  const loadCourseAndLesson = useCallback(async () => {
    if (!courseSlug) {
      setCourse(null);
      setLesson(null);
      setNotFound(true);
      setError(null);
      setLoadingCourse(false);
      return;
    }

    setLoadingCourse(true);
    setError(null);
    setNotFound(false);

    try {
      const loadedCourse = await fetchCourse(courseSlug);
      setCourse(loadedCourse);

      let chosen: Lesson | null = null;
      if (requestedLessonId !== null) {
        const candidate = loadedCourse.lessons.find((item) => item.id === requestedLessonId);
        if (candidate && isLessonPlayableOnWeb(candidate)) {
          chosen = candidate;
        }
      }
      if (!chosen) {
        chosen = await getFirstPlayableLesson(courseSlug);
      }
      setLesson(chosen);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to load this course right now.";
      if (msg.includes("(404)")) {
        setNotFound(true);
      } else {
        setError(msg);
      }
      setCourse(null);
      setLesson(null);
    } finally {
      setLoadingCourse(false);
    }
  }, [courseSlug, requestedLessonId]);

  useEffect(() => {
    setActiveSession(null);
    void loadCourseAndLesson();
  }, [loadCourseAndLesson]);

  useEffect(() => {
    setGuestState(guestPreviewStore.read());
    setGuestHydrated(true);
  }, [auth.isSignedIn, snapshot]);

  // Clear a latched Pro session if the user signs out on this route.
  useEffect(() => {
    if (!auth.loading && !auth.isSignedIn && activeSession?.mode === "lesson") {
      setActiveSession(null);
    }
  }, [activeSession?.mode, auth.isSignedIn, auth.loading]);

  const hasUsedGuestPreview = hasCompletedGuestPreview(guestState);
  const guestXpToSave = guestState.xpEarned > 0 ? guestState.xpEarned : 25;

  const nextPlayableLessonId = useMemo(
    () => (course && lesson ? findNextPlayableInCourse(course, lesson.id) : null),
    [course, lesson],
  );

  // Latch access once granted so recording preview completion inside LessonRunner keeps the summary mounted.
  useEffect(() => {
    if (auth.loading || loadingCourse || !guestHydrated || !lesson) return;
    if (activeSession?.lessonId === lesson.id) return;

    if (auth.isSignedIn && auth.isPro) {
      setActiveSession({ lessonId: lesson.id, mode: "lesson" });
    } else if (!auth.isSignedIn && !hasUsedGuestPreview) {
      setActiveSession({ lessonId: lesson.id, mode: "preview" });
    }
  }, [
    activeSession?.lessonId,
    auth.isPro,
    auth.isSignedIn,
    auth.loading,
    guestHydrated,
    hasUsedGuestPreview,
    lesson,
    loadingCourse,
  ]);

  if (loadingCourse || auth.loading || !guestHydrated) {
    return <TryCourseLoadingView />;
  }

  if (notFound || !course) {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-lg py-10">
          <div className="ohmie-card p-8 text-center space-y-4">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
              <OhmieAvatar mood="sad" size={68} alt="Course not found" />
            </div>
            <h1 className="text-2xl font-black text-[var(--navy)]">Course not found</h1>
            <p className="text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
              We couldn&apos;t find a course matching{" "}
              <code className="rounded bg-[var(--cream)] px-1.5 py-0.5 font-extrabold text-[var(--navy)]">
                {courseSlug || "(empty)"}
              </code>
              .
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
            <h1 className="text-xl font-black text-[var(--navy)]">
              Couldn&apos;t load {course.subjectName}
            </h1>
            <p className="text-sm font-semibold text-[var(--ink-mid)]">{error}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void loadCourseAndLesson()}
                className="ohmie-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
              <Link href="/courses" className="ohmie-btn-outline px-4 py-2.5 text-sm no-underline">
                Browse Courses
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  const courseHref = `/course/${encodeURIComponent(course.subjectID)}`;

  if (!lesson) {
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
                {course.subjectName}
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                This course&apos;s interactive labs are available today on the Ohmie iOS app and are
                coming to Ohmie Desktop soon.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <Link href="/courses" className="ohmie-btn-primary px-6 py-3 text-sm no-underline">
                Browse Web-Ready Courses
              </Link>
              <Link href={courseHref} className="ohmie-btn-outline px-6 py-3 text-sm no-underline">
                View Course Syllabus
              </Link>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  // Active latched runner (keeps celebration screen mounted when guest finishes their preview).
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

  // Signed-in Pro learner -> launch immediately in lesson mode.
  if (auth.isSignedIn && auth.isPro) {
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

  // Signed-out visitor who already completed their 1-lesson free preview.
  if (!auth.isSignedIn && hasUsedGuestPreview) {
    return (
      <DesktopShell>
        <div className="mx-auto max-w-xl py-8 sm:py-12">
          <div className="ohmie-card p-7 sm:p-9 text-center space-y-5">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--electric-tint)]">
              <OhmieAvatar mood="celebrate" size={84} alt="Ohmie mascot" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-[var(--electric)]/40 bg-[var(--electric-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--electric-dk)]">
                +{guestXpToSave} XP Waiting
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--navy)]">
                You already completed your free preview lesson!
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                Create your free Ohmie account to save your{" "}
                <span className="font-extrabold text-[var(--navy)]">+{guestXpToSave} XP</span> and
                keep learning across {course.subjectName} and all Ohmie courses.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  trackInteraction("try_route", "preview_used_signup_cta", {
                    subjectId: course.subjectID,
                    lessonId: lesson.id,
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
                Sign up to save your XP
              </button>
              <Link
                href="/courses"
                className="ohmie-btn-outline px-6 py-3 text-sm sm:text-base no-underline"
              >
                Browse Courses
              </Link>
            </div>

            <div className="pt-1 text-xs font-bold text-[var(--ink-soft)]">
              Already have an Ohmie account?{" "}
              <button
                type="button"
                onClick={() => {
                  trackInteraction("try_route", "preview_used_signin_cta", {
                    subjectId: course.subjectID,
                    lessonId: lesson.id,
                  });
                  openAuthModal({
                    mode: "signin",
                    reason: "general",
                    nextPath: `/learn/${lesson.id}`,
                  });
                }}
                className="font-extrabold text-[var(--electric-dk)] hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </div>
          </div>
        </div>
      </DesktopShell>
    );
  }

  // Signed-in free learner -> soft-browse paywall prompt.
  if (auth.isSignedIn && !auth.isPro) {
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
                Unlock {course.subjectName} with Ohmie Pro
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
                Start learning <span className="font-extrabold text-[var(--navy)]">{lesson.title}</span>{" "}
                plus every interactive lesson, 3D lab, and Ask Ohmie AI Tutor across Desktop and iOS.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  trackInteraction("try_route", "paywall_unlock_cta", {
                    subjectId: course.subjectID,
                    lessonId: lesson.id,
                  });
                  openPaywall({
                    source: "try_route",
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

  // Fresh guest -> launch zero-friction free preview immediately!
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

export default function TryCoursePage() {
  return (
    <Suspense fallback={<TryCourseLoadingView />}>
      <TryCourseContent />
    </Suspense>
  );
}
