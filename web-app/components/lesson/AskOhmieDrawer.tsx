"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import type {
  BlankLessonStep,
  CodeLessonStep,
  DragLessonStep,
  LessonStep,
  MatchLessonStep,
  OrderLessonStep,
  QuizLessonStep,
  RevealLessonStep,
  SliderLessonStep,
  SortLessonStep,
} from "@/lib/curriculum/types";
import {
  askOhmie,
  mapStepTypeToPageKind,
  type AskOhmieContext,
  type AskOhmieErrorCode,
  type TutorMessage,
  type TutorMode,
} from "@/lib/tutor/askOhmie";

export interface AskOhmieDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lessonId: number;
  lessonTitle: string;
  courseTitle: string;
  step: LessonStep;
  onHintUsed?: () => void;
}

type HintStage = "nudge" | "step" | "worked";

interface ChatTurn extends TutorMessage {
  id: string;
  stage?: HintStage | null;
}

interface DrawerError {
  code: AskOhmieErrorCode;
  message: string;
}

const HAS_SUPABASE_CONFIG = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const STAGE_META: Record<HintStage, { label: string; badgeClass: string }> = {
  nudge: {
    label: "Nudge",
    badgeClass: "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--electric-dk)]",
  },
  step: {
    label: "Step-by-step",
    badgeClass: "border-[var(--amber)] bg-[var(--amber-tint)] text-[var(--amber-text)]",
  },
  worked: {
    label: "Worked example",
    badgeClass: "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--leaf-text)]",
  },
};

function isQuizStep(step: LessonStep): step is QuizLessonStep {
  return step.stepType === "quiz" && typeof (step as QuizLessonStep).quiz === "object" && (step as QuizLessonStep).quiz !== null;
}

function isSliderStep(step: LessonStep): step is SliderLessonStep {
  return step.stepType === "slider" && typeof (step as SliderLessonStep).slider === "object" && (step as SliderLessonStep).slider !== null;
}

function isRevealStep(step: LessonStep): step is RevealLessonStep {
  return step.stepType === "reveal" && Array.isArray((step as RevealLessonStep).stages);
}

function isBlankStep(step: LessonStep): step is BlankLessonStep {
  return step.stepType === "blank" && typeof (step as BlankLessonStep).blank === "object" && (step as BlankLessonStep).blank !== null;
}

function isCodeStep(step: LessonStep): step is CodeLessonStep {
  return step.stepType === "code" && typeof (step as CodeLessonStep).code === "object" && (step as CodeLessonStep).code !== null;
}

function isOrderStep(step: LessonStep): step is OrderLessonStep {
  return step.stepType === "order" && typeof (step as OrderLessonStep).order === "object" && (step as OrderLessonStep).order !== null;
}

function isSortStep(step: LessonStep): step is SortLessonStep {
  return step.stepType === "sort" && typeof (step as SortLessonStep).sort === "object" && (step as SortLessonStep).sort !== null;
}

function isDragStep(step: LessonStep): step is DragLessonStep {
  return step.stepType === "drag" && typeof (step as DragLessonStep).drag === "object" && (step as DragLessonStep).drag !== null;
}

function isMatchStep(step: LessonStep): step is MatchLessonStep {
  return step.stepType === "match" && Array.isArray((step as MatchLessonStep).pairs);
}

function extractStepQuestion(step: LessonStep): string | undefined {
  if (typeof step.prompt === "string" && step.prompt.trim().length > 0) {
    return step.prompt.trim();
  }
  if (isSliderStep(step)) {
    return step.slider.goalText?.trim() || undefined;
  }
  if (isRevealStep(step)) {
    return step.title?.trim() || step.stages[0]?.trim() || undefined;
  }
  const titleCandidate =
    "title" in step && typeof step.title === "string" ? step.title.trim() : "";
  if (titleCandidate) return titleCandidate;

  const textCandidate =
    "text" in step && typeof step.text === "string" ? step.text.trim() : "";
  return textCandidate || undefined;
}

function extractStepOptions(step: LessonStep): string[] | undefined {
  if (isQuizStep(step)) {
    if (step.quiz.options.length > 0) return step.quiz.options;
    if (step.quiz.pairs && step.quiz.pairs.length > 0) {
      return step.quiz.pairs.map((pair) => `${pair.left} → ${pair.right}`);
    }
    return undefined;
  }
  if (isBlankStep(step)) {
    return step.blank.options.length > 0 ? step.blank.options : undefined;
  }
  if (isCodeStep(step)) {
    if (step.code.options && step.code.options.length > 0) return step.code.options;
    if (step.code.chips && step.code.chips.length > 0) return step.code.chips;
    return undefined;
  }
  if (isOrderStep(step)) {
    return step.order.steps.length > 0 ? step.order.steps : undefined;
  }
  if (isSortStep(step)) {
    return step.sort.items.length > 0 ? step.sort.items.map((item) => item.label) : undefined;
  }
  if (isDragStep(step)) {
    return step.drag.chips.length > 0 ? step.drag.chips.map((chip) => chip.label) : undefined;
  }
  if (isMatchStep(step) && step.pairs && step.pairs.length > 0) {
    return step.pairs.map((pair) => `${pair.left} → ${pair.right}`);
  }
  return undefined;
}

function extractAuthoredHint(step: LessonStep): string | undefined {
  const maybeHint = (step as { hint?: unknown }).hint;
  if (typeof maybeHint === "string" && maybeHint.trim().length > 0) {
    return maybeHint.trim();
  }
  if (isDragStep(step)) {
    const slotHints = step.drag.slots
      .map((slot) => slot.hint?.trim())
      .filter((hint): hint is string => Boolean(hint));
    if (slotHints.length > 0) {
      return slotHints.join("; ");
    }
  }
  return undefined;
}

function buildStepContext(
  lessonId: number,
  lessonTitle: string,
  courseTitle: string,
  step: LessonStep,
): AskOhmieContext {
  const quizKind = isQuizStep(step) ? step.quiz.kind : undefined;
  return {
    lessonID: lessonId,
    lessonTitle,
    courseTitle,
    question: extractStepQuestion(step),
    options: extractStepOptions(step),
    concept: step.explanation,
    pageKind: mapStepTypeToPageKind(step.stepType, quizKind),
    authoredHint: extractAuthoredHint(step),
  };
}

export function AskOhmieDrawer({
  isOpen,
  onClose,
  lessonId,
  lessonTitle,
  courseTitle,
  step,
  onHintUsed,
}: AskOhmieDrawerProps) {
  const { coppaStatus, confirmCoppa13Plus, isSignedIn, isPro, session } = useAuth();
  const { isOpen: authModalOpen, openAuthModal } = useAuthModal();
  const { isOpen: paywallOpen, openPaywall } = usePaywallModal();

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [threadMode, setThreadMode] = useState<TutorMode>(step.isInteractive ? "hint" : "explain");
  const [currentStage, setCurrentStage] = useState<HintStage | null>(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  const [inputValue, setInputValue] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [coppaSaving, setCoppaSaving] = useState<boolean>(false);
  const [proRequired, setProRequired] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<DrawerError | null>(null);

  const requestSeqRef = useRef<number>(0);
  const wasOpenRef = useRef<boolean>(false);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Track drawer open event (transitions from closed -> open).
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      trackInteraction("ask_ohmie", "drawer_open", {
        lessonId,
        stepIndex: step.index,
        stepType: step.stepType,
      });
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, lessonId, step.index, step.stepType]);

  // Reset conversation thread whenever the learner moves to a different lesson or step.
  useEffect(() => {
    requestSeqRef.current += 1;
    setMessages([]);
    setThreadMode(step.isInteractive ? "hint" : "explain");
    setCurrentStage(null);
    setInputValue("");
    setIsSending(false);
    setProRequired(false);
    setErrorState(null);
  }, [lessonId, step.index, step.isInteractive]);

  // Clear Pro callout automatically if entitlement unlocks while drawer is open.
  useEffect(() => {
    if (isPro && proRequired) {
      setProRequired(false);
    }
  }, [isPro, proRequired]);

  // Escape key to close drawer (defer when an Auth or Paywall modal sits on top).
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (authModalOpen || paywallOpen) return;
      trackInteraction("ask_ohmie", "close_escape", { lessonId, stepIndex: step.index });
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, authModalOpen, paywallOpen, onClose, lessonId, step.index]);

  // Keep latest message scrolled into view.
  useEffect(() => {
    if (!isOpen) return;
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [isOpen, messages.length, isSending, errorState, proRequired]);

  const handleCoppaChoice = async (is13Plus: boolean) => {
    if (coppaSaving) return;
    setCoppaSaving(true);
    trackInteraction("ask_ohmie", is13Plus ? "coppa_confirm_13_plus" : "coppa_confirm_under_13", {
      lessonId,
      stepIndex: step.index,
    });
    try {
      await confirmCoppa13Plus(is13Plus);
    } finally {
      setCoppaSaving(false);
    }
  };

  const handleStartFreshChat = () => {
    requestSeqRef.current += 1;
    setMessages([]);
    setCurrentStage(null);
    setErrorState(null);
    setIsSending(false);
    trackInteraction("ask_ohmie", "reset_thread", { lessonId, stepIndex: step.index });
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const sendMessage = useCallback(
    async (
      rawPrompt: string,
      mode: TutorMode,
      source: "quick_hint" | "quick_explain" | "free_text",
    ) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || isSending) return;
      if (coppaStatus !== "confirmed_13_plus" || !isSignedIn) return;

      const seq = ++requestSeqRef.current;
      const userTurn: ChatTurn = {
        id: `user-${seq}-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const nextThread = [...messages, userTurn];

      setMessages(nextThread);
      setThreadMode(mode);
      setErrorState(null);
      setProRequired(false);
      setIsSending(true);
      if (source === "free_text") {
        setInputValue("");
      }

      const apiMessages: TutorMessage[] = nextThread.map(({ role, content }) => ({
        role,
        content,
      }));
      const context = buildStepContext(lessonId, lessonTitle, courseTitle, step);

      const result = await askOhmie({
        mode,
        messages: apiMessages,
        context,
        accessToken: session?.access_token ?? null,
        coppaStatus,
      });

      // Ignore stale replies if the step changed or thread was reset mid-flight.
      if (requestSeqRef.current !== seq) return;
      setIsSending(false);

      if (result.ok) {
        const assistantTurn: ChatTurn = {
          id: `assistant-${seq}-${Date.now()}`,
          role: "assistant",
          content: result.reply,
          stage: result.stage,
        };
        setMessages((prev) => [...prev, assistantTurn]);
        setRemainingToday(result.remainingToday);
        setDailyLimit(result.dailyLimit);
        if (result.stage) {
          setCurrentStage(result.stage);
        }
        onHintUsed?.();
        return;
      }

      // Roll back the unanswered user turn so the thread stays clean on error.
      setMessages(messages);
      if (
        source === "free_text" &&
        (result.code === "network" || result.code === "too_fast" || result.code === "server")
      ) {
        setInputValue(trimmed);
      }

      if (typeof result.remainingToday === "number") {
        setRemainingToday(result.remainingToday);
      }
      if (typeof result.dailyLimit === "number") {
        setDailyLimit(result.dailyLimit);
      }

      if (result.code === "pro_required") {
        setProRequired(true);
        trackInteraction("ask_ohmie", "pro_required", { lessonId, stepIndex: step.index });
        openPaywall({
          source: "ask_ohmie",
          lessonId,
          courseName: courseTitle,
          onUnlocked: () => setProRequired(false),
        });
        return;
      }

      setErrorState({ code: result.code, message: result.message });
      trackInteraction("ask_ohmie", "reply_error", {
        lessonId,
        stepIndex: step.index,
        errorCode: result.code,
      });
    },
    [
      isSending,
      coppaStatus,
      isSignedIn,
      messages,
      lessonId,
      lessonTitle,
      courseTitle,
      step,
      session?.access_token,
      onHintUsed,
      openPaywall,
    ],
  );

  const handleQuickChip = (mode: "hint" | "explain") => {
    trackInteraction(
      "ask_ohmie",
      mode === "hint" ? "quick_chip_hint" : "quick_chip_explain",
      { lessonId, stepIndex: step.index },
    );
    const prompt =
      mode === "hint"
        ? "Can you give me a hint for this step?"
        : "Can you explain the concept behind this step?";
    void sendMessage(prompt, mode, mode === "hint" ? "quick_hint" : "quick_explain");
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isSending) return;
    // Never log learner free text — only static control metadata.
    trackInteraction("ask_ohmie", "send_message", {
      lessonId,
      stepIndex: step.index,
      mode: threadMode,
    });
    void sendMessage(trimmed, threadMode, "free_text");
  };

  if (!isOpen) return null;

  const dailyLimitReached = errorState?.code === "daily_limit" || remainingToday === 0;
  const threadLimitReached = errorState?.code === "thread_limit";
  const inputDisabled = isSending || dailyLimitReached || threadLimitReached;
  const stageMeta = currentStage ? STAGE_META[currentStage] : null;
  const authoredHint = extractAuthoredHint(step);

  return (
    <>
      {/* Mobile / tablet backdrop scrim (< lg) */}
      <div
        aria-hidden="true"
        onClick={() => {
          trackInteraction("ask_ohmie", "close_backdrop", { lessonId, stepIndex: step.index });
          onClose();
        }}
        className="fixed inset-0 z-40 bg-[#14213D]/40 backdrop-blur-[1px] lg:hidden"
      />

      <aside
        role="complementary"
        aria-label="Ask Ohmie AI Tutor"
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[360px] flex-col border-l-2 border-[var(--stroke)] bg-[var(--card)] shadow-2xl lg:sticky lg:top-16 lg:inset-auto lg:z-20 lg:h-[calc(100dvh-4rem)] lg:w-[360px] lg:shrink-0 lg:shadow-none"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-2 border-b-2 border-[var(--stroke)] bg-[var(--cream)] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)]">
              <OhmieAvatar
                mood={isSending ? "loading" : currentStage === "worked" ? "thumbsup" : "idle"}
                size={34}
                alt="Ohmie AI Tutor"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-sm font-black text-[var(--navy)]">Ask Ohmie</h2>
                {isPro && (
                  <span className="rounded-full border border-[var(--amber)] bg-[var(--amber-tint)] px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-[var(--amber-text)]">
                    Pro
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] font-bold text-[var(--ink-mid)]">
                Step {step.index + 1} · {lessonTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              trackInteraction("ask_ohmie", "close_button", { lessonId, stepIndex: step.index });
              onClose();
            }}
            aria-label="Close Ask Ohmie"
            title="Close (Esc)"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] text-[var(--ink-mid)] hover:bg-[var(--cream-deep)] hover:text-[var(--navy)] cursor-pointer transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        {/* Sub-bar: Progressive Stage Pill & Daily Quota */}
        {coppaStatus === "confirmed_13_plus" &&
          isSignedIn &&
          (stageMeta || (remainingToday !== null && dailyLimit !== null)) && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--stroke)] bg-[var(--base)] px-4 py-2">
              <div>
                {stageMeta ? (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-black tracking-wide ${stageMeta.badgeClass}`}
                  >
                    {stageMeta.label}
                  </span>
                ) : (
                  <span className="text-[11px] font-extrabold text-[var(--ink-soft)]">
                    AI Tutor
                  </span>
                )}
              </div>

              {remainingToday !== null && dailyLimit !== null && (
                <span className="text-[11px] font-extrabold tabular-nums text-[var(--ink-mid)]">
                  {remainingToday} / {dailyLimit} left today
                </span>
              )}
            </div>
          )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {/* 1. COPPA 13+ Gate: Unknown */}
          {coppaStatus === "unknown" && (
            <section className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)] p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
                  <OhmieAvatar mood="idle" size={42} alt="Ohmie mascot" />
                </div>
                <h3 className="text-base font-black text-[var(--navy)] leading-snug">
                  Confirm you&apos;re 13 or older to use Ask Ohmie AI
                </h3>
              </div>

              <p className="text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                Before starting an AI tutor chat, please confirm your age. Authored lesson
                explanations and interactive steps remain available for learners of all ages.
              </p>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={coppaSaving}
                  onClick={() => void handleCoppaChoice(true)}
                  className="ohmie-btn-primary w-full py-2.5 px-4 text-sm"
                >
                  I am 13 or older
                </button>
                <button
                  type="button"
                  disabled={coppaSaving}
                  onClick={() => void handleCoppaChoice(false)}
                  className="ohmie-btn-outline w-full py-2.5 px-4 text-sm"
                >
                  I am under 13
                </button>
              </div>
            </section>
          )}

          {/* 2. COPPA 13+ Gate: Under 13 */}
          {coppaStatus === "under_13" && (
            <section className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-5 space-y-3">
              <div className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--ink-mid)]">
                Learner Safety
              </div>
              <h3 className="text-base font-black text-[var(--navy)] leading-snug">
                Ask Ohmie AI chat is disabled for learners under 13
              </h3>
              <p className="text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                To protect younger learners, open-ended AI chat is turned off. All authored lesson
                explanations, step hints, and interactive labs stay completely available!
              </p>
              {authoredHint && (
                <div className="rounded-xl border border-[var(--stroke)] bg-[var(--card)] p-3 text-xs font-bold text-[var(--ink)] leading-relaxed">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[var(--electric-dk)]">
                    Lesson Hint
                  </div>
                  <p className="mt-1">{authoredHint}</p>
                </div>
              )}
            </section>
          )}

          {/* 3. Signed-out State (only after 13+ confirmed) */}
          {coppaStatus === "confirmed_13_plus" && !isSignedIn && (
            <section className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)] p-5 text-center space-y-3.5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
                <OhmieAvatar mood="idle" size={56} alt="Ohmie mascot" />
              </div>
              <div>
                <h3 className="text-base font-black text-[var(--navy)]">
                  Sign in to ask Ohmie
                </h3>
                <p className="mt-1 text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                  Get step-by-step nudges, concept explanations, and worked examples tailored to
                  this exact lesson step.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  trackInteraction("ask_ohmie", "sign_in_cta", {
                    lessonId,
                    stepIndex: step.index,
                  });
                  openAuthModal({ mode: "signin", reason: "ask_ohmie" });
                }}
                className="ohmie-btn-primary w-full py-2.5 px-4 text-sm"
              >
                Sign in to ask Ohmie
              </button>
            </section>
          )}

          {/* 4. Signed-in & 13+ Confirmed Chat Flow */}
          {coppaStatus === "confirmed_13_plus" && isSignedIn && (
            <>
              {/* Empty Welcome State */}
              {messages.length === 0 && !proRequired && (
                <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)] p-4 space-y-3">
                  <p className="text-sm font-extrabold text-[var(--navy)] leading-snug">
                    Stuck on this step? I&apos;ll nudge you forward without spoiling the answer.
                  </p>
                  <p className="text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                    Start with a quick prompt below or ask your own question about{" "}
                    <span className="font-extrabold text-[var(--navy)]">{courseTitle}</span>.
                  </p>

                  {!HAS_SUPABASE_CONFIG && (
                    <div className="rounded-xl border border-[var(--stroke)] bg-[var(--cream)] px-3 py-2 text-[11px] font-bold text-[var(--ink-mid)]">
                      Local preview mode: live Ask Ohmie replies require{" "}
                      <code className="rounded bg-[var(--cream-deep)] px-1">
                        NEXT_PUBLIC_SUPABASE_ANON_KEY
                      </code>
                      .
                    </div>
                  )}
                </div>
              )}

              {/* Quick Action Chips */}
              {!proRequired && !dailyLimitReached && !threadLimitReached && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => handleQuickChip("hint")}
                    className="rounded-full border-2 border-[var(--electric)] bg-[var(--electric-tint)] px-3.5 py-1.5 text-xs font-black text-[var(--electric-dk)] hover:brightness-95 transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    Give me a hint
                  </button>
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => handleQuickChip("explain")}
                    className="rounded-full border-2 border-[var(--stroke)] bg-[var(--cream)] px-3.5 py-1.5 text-xs font-black text-[var(--navy)] hover:bg-[var(--cream-deep)] transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    Explain this concept
                  </button>
                </div>
              )}

              {/* Message Thread */}
              {messages.length > 0 && (
                <div className="space-y-3" aria-live="polite">
                  {messages.map((turn) => {
                    const isUser = turn.role === "user";
                    const turnStage = turn.stage ? STAGE_META[turn.stage] : null;
                    return (
                      <div
                        key={turn.id}
                        className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                      >
                        {!isUser && turnStage && (
                          <span
                            className={`mb-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wide ${turnStage.badgeClass}`}
                          >
                            {turnStage.label}
                          </span>
                        )}
                        <div
                          className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                            isUser
                              ? "rounded-br-md bg-[var(--electric)] font-bold text-white shadow-[0_2px_0_var(--electric-dk)]"
                              : "rounded-bl-md border-2 border-[var(--stroke)] bg-[var(--base)] font-semibold text-[var(--ink)]"
                          }`}
                        >
                          {turn.content}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Thinking indicator */}
              {isSending && (
                <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--ink-mid)]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full bg-[var(--electric)] motion-safe:animate-pulse"
                  />
                  <span>Ohmie is thinking…</span>
                </div>
              )}

              {/* 403 pro_required Callout */}
              {proRequired && (
                <section
                  role="status"
                  className="rounded-2xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] p-4 space-y-3"
                >
                  <div className="inline-flex items-center rounded-full border border-[var(--amber)] bg-[var(--card)] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[var(--amber-text)]">
                    ★ Ohmie Pro Feature
                  </div>
                  <h3 className="text-sm font-black text-[var(--navy)] leading-snug">
                    Unlock Ask Ohmie AI with Ohmie Pro
                  </h3>
                  <p className="text-xs font-bold text-[var(--ink)] leading-relaxed">
                    Get progressive hints, concept breakdowns, and worked examples across every
                    lesson on desktop and iOS.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      trackInteraction("ask_ohmie", "upgrade_pro_cta", {
                        lessonId,
                        stepIndex: step.index,
                      });
                      openPaywall({
                        source: "ask_ohmie",
                        lessonId,
                        courseName: courseTitle,
                        onUnlocked: () => setProRequired(false),
                      });
                    }}
                    className="ohmie-btn-amber w-full py-2.5 px-4 text-xs"
                  >
                    Upgrade to Ohmie Pro
                  </button>
                </section>
              )}

              {/* Error / Rate-limit Banners */}
              {errorState && (
                <div
                  role="alert"
                  className={`rounded-2xl border-2 p-3.5 space-y-2.5 ${
                    errorState.code === "too_fast" ||
                    errorState.code === "thread_limit" ||
                    errorState.code === "daily_limit"
                      ? "border-[var(--amber)] bg-[var(--amber-tint)]"
                      : "border-[var(--heart)] bg-[var(--heart-tint)]"
                  }`}
                >
                  <p
                    className={`text-xs font-extrabold leading-relaxed ${
                      errorState.code === "too_fast" ||
                      errorState.code === "thread_limit" ||
                      errorState.code === "daily_limit"
                        ? "text-[var(--amber-text)]"
                        : "text-[var(--heart-dk)]"
                    }`}
                  >
                    {errorState.message}
                  </p>

                  {errorState.code === "network" && !HAS_SUPABASE_CONFIG && (
                    <p className="text-[11px] font-semibold text-[var(--ink-mid)] leading-snug">
                      Local dev note: configure{" "}
                      <code className="rounded bg-[var(--card)] px-1">
                        NEXT_PUBLIC_SUPABASE_ANON_KEY
                      </code>{" "}
                      to reach the <code className="rounded bg-[var(--card)] px-1">question-help</code>{" "}
                      edge function.
                    </p>
                  )}

                  {errorState.code === "thread_limit" && (
                    <button
                      type="button"
                      onClick={handleStartFreshChat}
                      className="ohmie-btn-outline w-full py-2 px-3 text-xs"
                    >
                      Start Fresh Chat
                    </button>
                  )}

                  {errorState.code === "unauthorized" && (
                    <button
                      type="button"
                      onClick={() => {
                        trackInteraction("ask_ohmie", "reauth_cta", {
                          lessonId,
                          stepIndex: step.index,
                        });
                        openAuthModal({ mode: "signin", reason: "ask_ohmie" });
                      }}
                      className="ohmie-btn-outline w-full py-2 px-3 text-xs"
                    >
                      Sign In Again
                    </button>
                  )}
                </div>
              )}

              <div ref={scrollAnchorRef} />
            </>
          )}
        </div>

        {/* Footer Input Bar (only when 13+ confirmed & signed in) */}
        {coppaStatus === "confirmed_13_plus" && isSignedIn && (
          <form
            onSubmit={handleFormSubmit}
            className="border-t-2 border-[var(--stroke)] bg-[var(--cream)] p-3"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="ask-ohmie-input" className="sr-only">
                Ask Ohmie a question about this step
              </label>
              <input
                ref={inputRef}
                id="ask-ohmie-input"
                type="text"
                disabled={inputDisabled}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={
                  dailyLimitReached
                    ? "Daily limit reached"
                    : threadLimitReached
                      ? "Start a fresh chat above"
                      : "Ask a question about this step…"
                }
                className="min-w-0 flex-1 rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-sm font-bold text-[var(--navy)] placeholder:font-semibold placeholder:text-[var(--ink-soft)] focus:border-[var(--electric)] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={inputDisabled || inputValue.trim().length === 0}
                aria-label="Send message"
                className="ohmie-btn-primary h-10 px-3.5 text-xs shrink-0"
              >
                Send
              </button>
            </div>
          </form>
        )}
      </aside>
    </>
  );
}

export default AskOhmieDrawer;
