"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { AskOhmieDrawer } from "@/components/lesson/AskOhmieDrawer";
import { StepDispatcher } from "@/components/lesson/StepDispatcher";
import { isTypingInField, type StepResult } from "@/components/lesson/steps/stepTypes";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { isStepPlayableOnWeb } from "@/lib/curriculum/engines";
import { playSfx, useSfxMuted } from "@/lib/curriculum/sfx";
import type { CourseFile, Lesson } from "@/lib/curriculum/types";
import { guestPreviewStore } from "@/lib/entitlements/paywallGate";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useProgress } from "@/lib/sync/progressContext";
import { logWebLessonSession } from "@/lib/telemetry/learnerEvents";

export interface LessonRunnerProps {
  lesson: Lesson;
  course: CourseFile;
  mode: "lesson" | "preview";
  nextPlayableLessonId?: number | null;
}

interface CompletionSummary {
  xpEarned: number;
  coinsEarned: number;
  accuracyPct: number;
  seconds: number;
  firstTryCount: number;
  interactiveCount: number;
  wrongCount: number;
}

function generateSessionUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
}

export function LessonRunner({
  lesson,
  course,
  mode,
  nextPlayableLessonId = null,
}: LessonRunnerProps) {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const { isOpen: authModalOpen, openAuthModal } = useAuthModal();
  const { isOpen: paywallOpen } = usePaywallModal();

  const totalSteps = lesson.steps.length;
  const courseHref = `/course/${encodeURIComponent(course.subjectID)}`;

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [completed, setCompleted] = useState<boolean>(false);
  const [completionSummary, setCompletionSummary] = useState<CompletionSummary | null>(null);
  const [tutorOpen, setTutorOpen] = useState<boolean>(false);
  const [exitModalOpen, setExitModalOpen] = useState<boolean>(false);

  // Per-sitting telemetry refs (reset whenever lesson.id changes).
  const sessionUuidRef = useRef<string>(generateSessionUuid());
  const startedAtRef = useRef<number>(Date.now());
  const firstTryRef = useRef<number>(0);
  const interactiveDoneRef = useRef<number>(0);
  const wrongRef = useRef<number>(0);
  const hintsRef = useRef<number>(0);
  const reachedRef = useRef<number>(1);
  const stepWrongMapRef = useRef<Map<number, number>>(new Map());
  const sessionLoggedRef = useRef<boolean>(false);

  useEffect(() => {
    sessionUuidRef.current = generateSessionUuid();
    startedAtRef.current = Date.now();
    firstTryRef.current = 0;
    interactiveDoneRef.current = 0;
    wrongRef.current = 0;
    hintsRef.current = 0;
    reachedRef.current = 1;
    stepWrongMapRef.current = new Map();
    sessionLoggedRef.current = false;

    setStepIndex(0);
    setCompleted(false);
    setCompletionSummary(null);
    setTutorOpen(false);
    setExitModalOpen(false);
  }, [lesson.id]);

  const currentStep = lesson.steps[stepIndex] ?? null;

  const progressRatio = useMemo(() => {
    if (totalSteps === 0) return 1;
    if (completed) return 1;
    return Math.min(1, Math.max(0, stepIndex / totalSteps));
  }, [completed, stepIndex, totalSteps]);

  const fireTelemetrySession = useCallback(
    (payload: { finished: boolean; stepsDone: number; reached: number; seconds: number }) => {
      if (!isSignedIn || sessionLoggedRef.current) return;
      sessionLoggedRef.current = true;
      try {
        const supabase = getSupabaseBrowserClient();
        void logWebLessonSession(supabase, {
          id: sessionUuidRef.current,
          lessonId: lesson.id,
          sectionId: lesson.sectionID,
          seconds: payload.seconds,
          stepsDone: payload.stepsDone,
          stepCount: totalSteps,
          firstTry: firstTryRef.current,
          wrong: wrongRef.current,
          hints: hintsRef.current,
          finished: payload.finished,
          reached: payload.reached,
          mode,
        }).catch(() => {
          // Best-effort telemetry: never block or surface errors in local/offline dev.
        });
      } catch {
        // Supabase env vars may be unset in local preview builds.
      }
    },
    [isSignedIn, lesson.id, lesson.sectionID, mode, totalSteps],
  );

  const handleToggleSfx = useCallback(() => {
    const nextMuted = !sfxMuted;
    progress.toggleSound();
    trackInteraction("lesson_runner", "sfx_toggle", {
      muted: nextMuted,
      lessonId: lesson.id,
    });
  }, [lesson.id, progress, sfxMuted]);

  const handleToggleTutor = useCallback(() => {
    if (completed) return;
    setTutorOpen((prev) => {
      const next = !prev;
      trackInteraction("lesson_runner", "ask_ohmie_toggle", {
        open: next,
        lessonId: lesson.id,
        stepIndex,
      });
      return next;
    });
  }, [completed, lesson.id, stepIndex]);

  const handleCloseTutor = useCallback(() => {
    setTutorOpen(false);
  }, []);

  const handleHintUsed = useCallback(() => {
    hintsRef.current += 1;
  }, []);

  const handleRequestExit = useCallback(() => {
    if (stepIndex > 0 && !completed) {
      trackInteraction("lesson_runner", "exit_prompt_open", {
        lessonId: lesson.id,
        stepIndex,
      });
      setExitModalOpen(true);
      return;
    }
    trackInteraction("lesson_runner", "exit_direct", {
      lessonId: lesson.id,
      completed,
    });
    router.push(courseHref);
  }, [completed, courseHref, lesson.id, router, stepIndex]);

  const handleConfirmExit = useCallback(() => {
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    fireTelemetrySession({
      finished: false,
      stepsDone: stepIndex,
      reached: Math.max(reachedRef.current, stepIndex + 1),
      seconds: elapsedSeconds,
    });
    trackInteraction("lesson_runner", "exit_confirm", {
      lessonId: lesson.id,
      stepIndex,
      totalSteps,
    });
    setExitModalOpen(false);
    router.push(courseHref);
  }, [courseHref, fireTelemetrySession, lesson.id, router, stepIndex, totalSteps]);

  const handleStepAttempt = useCallback(
    (correct: boolean, detail?: Record<string, string | number | boolean>) => {
      if (!currentStep) return;
      if (!correct) {
        wrongRef.current += 1;
        const prevWrong = stepWrongMapRef.current.get(stepIndex) ?? 0;
        stepWrongMapRef.current.set(stepIndex, prevWrong + 1);
      }
      trackInteraction("lesson_runner", "step_attempt", {
        lessonId: lesson.id,
        stepIndex,
        stepType: currentStep.stepType,
        correct,
        ...(detail ?? {}),
      });
    },
    [currentStep, lesson.id, stepIndex],
  );

  const handleStepAdvance = useCallback(
    (result: StepResult) => {
      if (!currentStep) return;

      const hadWrongAttempt = (stepWrongMapRef.current.get(stepIndex) ?? 0) > 0;
      if (currentStep.isInteractive) {
        interactiveDoneRef.current += 1;
        if (result.correct && !hadWrongAttempt && result.attempts <= 1) {
          firstTryRef.current += 1;
        }
      }

      trackInteraction("lesson_runner", "step_advance", {
        lessonId: lesson.id,
        stepIndex,
        stepType: currentStep.stepType,
        correct: result.correct,
        attempts: result.attempts,
        playableOnWeb: isStepPlayableOnWeb(currentStep),
      });

      const nextIndex = stepIndex + 1;
      if (nextIndex < totalSteps) {
        reachedRef.current = Math.max(reachedRef.current, nextIndex + 1);
        setStepIndex(nextIndex);
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }

      // Final step finished -> celebrate, persist progress, and log session telemetry.
      playSfx("complete");
      setTutorOpen(false);

      const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const interactiveTotal = interactiveDoneRef.current;
      const firstTryCount = firstTryRef.current;
      const accuracyPct =
        interactiveTotal > 0 ? Math.round((firstTryCount / interactiveTotal) * 100) : 100;
      const xpEarned = accuracyPct >= 85 ? 30 : 25;
      const coinsEarned = 10;

      setCompletionSummary({
        xpEarned,
        coinsEarned,
        accuracyPct,
        seconds: elapsedSeconds,
        firstTryCount,
        interactiveCount: interactiveTotal,
        wrongCount: wrongRef.current,
      });
      setCompleted(true);

      trackInteraction("lesson_runner", "lesson_complete", {
        lessonId: lesson.id,
        subjectId: course.subjectID,
        mode,
        xpEarned,
        accuracyPct,
        seconds: elapsedSeconds,
      });

      if (mode === "preview" && !isSignedIn) {
        guestPreviewStore.recordCompletion({
          lessonId: lesson.id,
          subjectId: course.subjectID,
          xpEarned,
        });
        progress.refreshGuestSnapshot();
      } else if (isSignedIn) {
        void progress
          .completeLesson({
            lessonId: lesson.id,
            subjectId: course.subjectID,
            sectionId: lesson.sectionID,
            xpEarned,
            coinsEarned,
          })
          .catch(() => {
            // ProgressProvider already marks syncStatus offline on remote error.
          });

        fireTelemetrySession({
          finished: true,
          stepsDone: totalSteps,
          reached: totalSteps,
          seconds: elapsedSeconds,
        });
      } else {
        guestPreviewStore.recordCompletion({
          lessonId: lesson.id,
          subjectId: course.subjectID,
          xpEarned,
        });
        progress.refreshGuestSnapshot();
      }

      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [
      course.subjectID,
      currentStep,
      fireTelemetrySession,
      isSignedIn,
      lesson.id,
      lesson.sectionID,
      mode,
      progress,
      stepIndex,
      totalSteps,
    ],
  );

  // Global desktop keyboard shortcuts: H (Ask Ohmie), M (Mute SFX), Esc (Close drawer / Exit).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        if (authModalOpen || paywallOpen) return;
        if (exitModalOpen) {
          event.preventDefault();
          setExitModalOpen(false);
          return;
        }
        if (tutorOpen) {
          event.preventDefault();
          setTutorOpen(false);
          return;
        }
        event.preventDefault();
        handleRequestExit();
        return;
      }

      if (exitModalOpen || authModalOpen || paywallOpen) return;
      if (isTypingInField(event.target)) return;

      const keyLower = event.key.toLowerCase();
      if (keyLower === "h" && !completed) {
        event.preventDefault();
        handleToggleTutor();
      } else if (keyLower === "m") {
        event.preventDefault();
        handleToggleSfx();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    authModalOpen,
    completed,
    exitModalOpen,
    handleRequestExit,
    handleToggleSfx,
    handleToggleTutor,
    paywallOpen,
    tutorOpen,
  ]);

  const keyboardDisabled = exitModalOpen || authModalOpen || paywallOpen;
  const showGuestConversionGate = mode === "preview" && !isSignedIn;
  const useSegmentedBar = totalSteps > 0 && totalSteps <= 24;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--base)] text-[var(--ink)]">
      {/* Sticky Top Bar (h-16, max-w-[1440px]) */}
      <header className="sticky top-0 z-30 h-16 border-b-2 border-[var(--stroke)] bg-[var(--card)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-3 sm:gap-5 px-4 sm:px-6">
          {/* Left: Exit button + Course/Lesson title pill + Preview badge */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-[42%] sm:max-w-[34%]">
            <button
              type="button"
              onClick={handleRequestExit}
              aria-label="Exit lesson"
              title="Exit lesson (Esc)"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] text-[var(--ink-mid)] hover:bg-[var(--cream)] hover:text-[var(--navy)] cursor-pointer transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex items-center gap-2 min-w-0 rounded-xl border border-[var(--stroke)] bg-[var(--cream)] px-3 py-1.5">
                <span className="hidden lg:inline shrink-0 text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  {course.subjectName}
                </span>
                <span className="hidden lg:inline text-[var(--stroke)]" aria-hidden="true">
                  /
                </span>
                <span className="truncate text-xs font-extrabold text-[var(--navy)]">
                  {lesson.title}
                </span>
              </div>

              {mode === "preview" && (
                <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--electric)]/40 bg-[var(--electric-tint)] px-2.5 py-0.5 text-[11px] font-black tracking-wide text-[var(--electric-dk)]">
                  Free Preview
                </span>
              )}
            </div>
          </div>

          {/* Center: Segmented Step Progress Bar + Step Counter */}
          <div className="flex flex-1 flex-col items-center justify-center max-w-[460px] min-w-[120px] gap-1">
            {useSegmentedBar ? (
              <div
                role="progressbar"
                aria-label="Lesson progress"
                aria-valuemin={0}
                aria-valuemax={totalSteps}
                aria-valuenow={completed ? totalSteps : stepIndex}
                className="flex w-full items-center gap-1"
              >
                {lesson.steps.map((stepItem, idx) => {
                  const isDone = completed || idx < stepIndex;
                  const isCurrent = !completed && idx === stepIndex;
                  return (
                    <span
                      key={stepItem.index}
                      className={`h-2.5 flex-1 rounded-full transition-colors duration-300 ${
                        isDone
                          ? "bg-[var(--leaf)]"
                          : isCurrent
                            ? "bg-[var(--electric)]"
                            : "bg-[var(--cream-deep)]"
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div
                role="progressbar"
                aria-label="Lesson progress"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, totalSteps)}
                aria-valuenow={completed ? totalSteps : stepIndex}
                className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--cream-deep)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--leaf)] transition-all duration-300 ease-out"
                  style={{ width: `${Math.round(progressRatio * 100)}%` }}
                />
              </div>
            )}

            <div className="text-[11px] font-extrabold tracking-wide text-[var(--ink-mid)] tabular-nums">
              {completed
                ? `Completed · ${totalSteps} of ${totalSteps}`
                : totalSteps > 0
                  ? `Step ${stepIndex + 1} of ${totalSteps}`
                  : "Lesson"}
            </div>
          </div>

          {/* Right: SFX Mute Toggle (M) + Ask Ohmie Button (H) */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSfx}
              aria-pressed={sfxMuted}
              aria-label={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
              title={sfxMuted ? "Unmute sound effects (M)" : "Mute sound effects (M)"}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-2.5 text-xs font-extrabold transition-colors cursor-pointer ${
                sfxMuted
                  ? "border-[var(--stroke)] bg-[var(--cream)] text-[var(--ink-soft)] hover:text-[var(--navy)]"
                  : "border-[var(--stroke)] bg-[var(--card)] text-[var(--ink-mid)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
              }`}
            >
              {sfxMuted ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
              <kbd className="ohmie-kbd hidden md:inline-flex">M</kbd>
            </button>

            {!completed && currentStep && (
              <button
                type="button"
                onClick={handleToggleTutor}
                aria-expanded={tutorOpen}
                aria-label={tutorOpen ? "Close Ask Ohmie tutor" : "Open Ask Ohmie tutor"}
                title="Ask Ohmie AI Tutor (H)"
                className={`inline-flex h-9 items-center gap-2 rounded-xl border-2 px-3 text-xs sm:text-sm font-black transition-all cursor-pointer ${
                  tutorOpen
                    ? "border-[var(--electric-dk)] bg-[var(--electric)] text-white shadow-[0_2px_0_var(--electric-dk)]"
                    : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] shadow-[0_2px_0_var(--stroke)] hover:border-[var(--electric)] hover:bg-[var(--electric-tint)]"
                }`}
              >
                <span aria-hidden="true" className="text-sm leading-none">
                  ✦
                </span>
                <span>Ask Ohmie</span>
                <kbd
                  className={`ohmie-kbd hidden md:inline-flex ${
                    tutorOpen
                      ? "border-white/30 bg-black/15 text-white shadow-none"
                      : ""
                  }`}
                >
                  H
                </kbd>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace: 60/40 Step Bench + Docked 360px AskOhmieDrawer */}
      <div className="flex flex-1 w-full min-h-[calc(100dvh-4rem)]">
        <main className="flex-1 min-w-0">
          {completed && completionSummary ? (
            <div className="mx-auto w-full max-w-[680px] px-4 sm:px-6 py-8 sm:py-12">
              <section
                aria-label="Lesson completion summary"
                className="ohmie-card p-6 sm:p-9 text-center space-y-6"
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-36 w-36 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
                    <OhmieAvatar
                      mood="celebrate"
                      size={140}
                      alt="Ohmie celebrating lesson completion"
                    />
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--leaf)]/40 bg-[var(--leaf-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--leaf-text)]">
                    <span>✓</span>
                    <span>{course.subjectName}</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--navy)]">
                    Lesson Complete!
                  </h1>
                  <p className="text-sm sm:text-base font-bold text-[var(--ink-mid)] max-w-md">
                    You wrapped up <span className="text-[var(--navy)]">{lesson.title}</span>.
                  </p>
                </div>

                {/* Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                  <div className="rounded-2xl border-2 border-[var(--electric)]/35 bg-[var(--electric-tint)] p-4">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[var(--electric-dk)]">
                      XP Earned
                    </div>
                    <div className="mt-1 text-2xl font-black text-[var(--navy)] tabular-nums">
                      +{completionSummary.xpEarned} XP
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold text-[var(--ink-mid)]">
                      {completionSummary.xpEarned > 25
                        ? "Includes +5 accuracy bonus"
                        : `+${completionSummary.coinsEarned} Ohmie coins`}
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[var(--leaf)]/40 bg-[var(--leaf-tint)] p-4">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[var(--leaf-text)]">
                      Accuracy
                    </div>
                    <div className="mt-1 text-2xl font-black text-[var(--navy)] tabular-nums">
                      {completionSummary.accuracyPct}%
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold text-[var(--ink-mid)]">
                      {completionSummary.interactiveCount > 0
                        ? `${completionSummary.firstTryCount}/${completionSummary.interactiveCount} on first try`
                        : "All concepts reviewed"}
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[var(--amber)]/45 bg-[var(--amber-tint)] p-4">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[var(--amber-text)]">
                      Time Spent
                    </div>
                    <div className="mt-1 text-2xl font-black text-[var(--navy)] tabular-nums">
                      {formatDuration(completionSummary.seconds)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold text-[var(--ink-mid)]">
                      {totalSteps} {totalSteps === 1 ? "step" : "steps"} completed
                    </div>
                  </div>
                </div>

                {/* Post-Lesson Action Area */}
                {showGuestConversionGate ? (
                  <div className="rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] p-5 sm:p-6 text-left space-y-4">
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center rounded-full bg-[var(--card)] border border-[var(--electric)]/40 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--electric-dk)]">
                        Free Preview Complete
                      </span>
                      <h2 className="text-xl font-black text-[var(--navy)]">
                        Save your +{completionSummary.xpEarned} XP &amp; keep learning
                      </h2>
                      <p className="text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                        Create your free Ohmie account to keep your XP, unlock your streak, and sync
                        progress across Ohmie Desktop and iOS.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          trackInteraction("lesson_complete", "guest_signup_cta", {
                            lessonId: lesson.id,
                            subjectId: course.subjectID,
                            xpEarned: completionSummary.xpEarned,
                          });
                          openAuthModal({
                            mode: "signup",
                            reason: "guest_preview_complete",
                            xpToSave: completionSummary.xpEarned,
                            nextPath: courseHref,
                          });
                        }}
                        className="ohmie-btn-primary flex-1 px-5 py-3 text-sm sm:text-base"
                      >
                        Create Free Account
                      </button>

                      <Link
                        href={courseHref}
                        onClick={() =>
                          trackInteraction("lesson_complete", "back_to_course", {
                            lessonId: lesson.id,
                            subjectId: course.subjectID,
                            mode,
                          })
                        }
                        className="ohmie-btn-outline px-5 py-3 text-sm no-underline"
                      >
                        Back to Course
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
                    {nextPlayableLessonId !== null ? (
                      <>
                        <Link
                          href={`/learn/${nextPlayableLessonId}`}
                          onClick={() =>
                            trackInteraction("lesson_complete", "next_lesson", {
                              lessonId: lesson.id,
                              nextLessonId: nextPlayableLessonId,
                            })
                          }
                          className="ohmie-btn-leaf flex-1 sm:flex-initial px-7 py-3 text-sm sm:text-base no-underline"
                        >
                          Next Lesson →
                        </Link>
                        <Link
                          href={courseHref}
                          onClick={() =>
                            trackInteraction("lesson_complete", "back_to_course", {
                              lessonId: lesson.id,
                              subjectId: course.subjectID,
                              mode,
                            })
                          }
                          className="ohmie-btn-outline px-6 py-3 text-sm sm:text-base no-underline"
                        >
                          Back to {course.subjectName}
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link
                          href={courseHref}
                          onClick={() =>
                            trackInteraction("lesson_complete", "back_to_course", {
                              lessonId: lesson.id,
                              subjectId: course.subjectID,
                              mode,
                            })
                          }
                          className="ohmie-btn-primary px-7 py-3 text-sm sm:text-base no-underline"
                        >
                          Back to {course.subjectName}
                        </Link>
                        <Link
                          href="/home"
                          className="ohmie-btn-outline px-6 py-3 text-sm sm:text-base no-underline"
                        >
                          Explore Courses
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </section>
            </div>
          ) : currentStep ? (
            <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
              <StepDispatcher
                key={`${lesson.id}-${currentStep.index}`}
                step={currentStep}
                onAttempt={handleStepAttempt}
                onAdvance={handleStepAdvance}
                keyboardDisabled={keyboardDisabled}
              />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[560px] px-4 py-14">
              <div className="ohmie-card p-8 text-center space-y-4">
                <h1 className="text-xl font-black text-[var(--navy)]">
                  This lesson has no steps yet
                </h1>
                <p className="text-sm font-semibold text-[var(--ink-mid)]">
                  Head back to {course.subjectName} to pick another lesson.
                </p>
                <div>
                  <Link href={courseHref} className="ohmie-btn-primary px-5 py-2.5 text-sm no-underline">
                    Back to {course.subjectName}
                  </Link>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Far-right docked Ask Ohmie Drawer (360px on desktop, overlay on < lg) */}
        {currentStep && !completed && (
          <AskOhmieDrawer
            isOpen={tutorOpen}
            onClose={handleCloseTutor}
            lessonId={lesson.id}
            lessonTitle={lesson.title}
            courseTitle={course.subjectName}
            step={currentStep}
            onHintUsed={handleHintUsed}
          />
        )}
      </div>

      {/* Exit Confirmation Modal */}
      {exitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14213D]/55 backdrop-blur-xs p-4"
          onClick={() => setExitModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-lesson-title"
            onClick={(event) => event.stopPropagation()}
            className="ohmie-card w-full max-w-[420px] p-6 sm:p-7 text-center space-y-5 shadow-2xl"
          >
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
              <OhmieAvatar mood="sad" size={68} alt="Ohmie waiting for you to stay" />
            </div>

            <div className="space-y-1.5">
              <h2
                id="exit-lesson-title"
                className="text-xl font-black text-[var(--navy)]"
              >
                Leave this lesson?
              </h2>
              <p className="text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                You&apos;re on step {stepIndex + 1} of {totalSteps}. Exiting now won&apos;t save your
                progress for this sitting.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  trackInteraction("lesson_runner", "exit_cancel", {
                    lessonId: lesson.id,
                    stepIndex,
                  });
                  setExitModalOpen(false);
                }}
                className="ohmie-btn-primary flex-1 px-4 py-2.5 text-sm"
              >
                Keep Learning
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="ohmie-btn-outline px-4 py-2.5 text-sm text-[var(--heart-dk)]"
              >
                Leave Lesson
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LessonRunner;
