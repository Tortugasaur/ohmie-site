"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import type { LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { CircuitBench } from "@/components/lesson/switchItOn/CircuitBench";
import { OhmieAvatar, type OhmieMood } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { guestPreviewStore } from "@/lib/entitlements/paywallGate";
import {
  attemptBench,
  hasUnaidedMastery,
  hintFor,
  neutralLine,
  noteBenchChange,
  requestHelp,
  resetAttempt,
  solvedLine,
  startAttempt,
  type FaultAttempt,
} from "@/lib/lesson/switchItOn/attempt";
import {
  applyBenchAction,
  dealReplayFault,
  describeChange,
  isLampLit,
  makeBenchState,
  statusPill,
  type BenchAction,
  type BenchState,
  type FaultVariant,
} from "@/lib/lesson/switchItOn/circuit";
import { startGoal, trackGoal, twoGapsNudge, type GoalProgress } from "@/lib/lesson/switchItOn/goals";
import {
  CHARACTER_NAMES,
  LESSON_CHAPTER_LABEL,
  REPLAY_FAULT_COPY,
  SWITCH_IT_ON_CARDS,
  UNAIDED_CHECK_COPY,
  type LessonCard,
} from "@/lib/lesson/switchItOn/script";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useProgress } from "@/lib/sync/progressContext";
import { logWebLessonSession } from "@/lib/telemetry/learnerEvents";

/** The lesson after this one on the roadmap (Chapter 1, item 564). */
const NEXT_LESSON_ID = 2;

const UNAIDED_XP = 30;
const ASSISTED_XP = 25;

const SOUNDS = {
  switch: "ff_mode.wav",
  switchDark: "ff_probe_dead.wav",
  clipOn: "ff_fix.wav",
  clipOff: "ff_open.wav",
  battery: "ff_look.wav",
  fixed: "ff_found.wav",
  right: "answer_right.wav",
  wrong: "answer_wrong.wav",
} as const;

export interface SwitchItOnLessonProps extends LessonRunnerProps {
  /** Private QA route: nothing is saved, and the exit goes Home. */
  qa?: boolean;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

function newSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    return (char === "x" ? rand : (rand & 0x3) | 0x8).toString(16);
  });
}

type ReplayState = { active: boolean; previous: FaultVariant | null; count: number };

interface CompletionInfo {
  xp: number;
  unaided: boolean;
}

export function SwitchItOnLesson({ lesson, course, mode, qa = false }: SwitchItOnLessonProps) {
  const cards = SWITCH_IT_ON_CARDS;
  const { isSignedIn } = useAuth();
  const progress = useProgress();
  const { openAuthModal } = useAuthModal();
  const [sfxMuted] = useSfxMuted();
  const reducedMotion = useReducedMotion();

  const [cardIndex, setCardIndex] = useState(0);
  const [bench, setBench] = useState<BenchState>(() => (cards[0].setup ? cards[0].setup(makeBenchState()) : makeBenchState()));
  const [goal, setGoal] = useState<GoalProgress | null>(() =>
    cards[0].kind === "action" ? startGoal(cards[0].goal, bench) : null,
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [predictSolved, setPredictSolved] = useState(false);
  const [attempt, setAttempt] = useState<FaultAttempt | null>(null);
  const [card7Solved, setCard7Solved] = useState(false);
  const [mastery, setMastery] = useState(false);
  const [replay, setReplay] = useState<ReplayState>({ active: false, previous: null, count: 0 });
  const [engineering, setEngineering] = useState(false);
  const [live, setLive] = useState("");
  const [completion, setCompletion] = useState<CompletionInfo | null>(null);
  const [reviewMode, setReviewMode] = useState(false);

  const attemptIdRef = useRef(1);
  const startedAtRef = useRef(Date.now());
  const sessionIdRef = useRef(newSessionId());
  const helpCountRef = useRef(0);
  const wrongCountRef = useRef(0);
  const railHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const card: LessonCard = cards[cardIndex];
  const courseHref = qa ? "/" : `/course/${encodeURIComponent(course.subjectID)}`;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setReviewMode(params.get("review") === "1" && isPreviewBuild());
  }, []);

  const sound = useCallback((file: string) => playSoundFile(file, 0.6), []);

  // ── Card entry ───────────────────────────────────────────────────────────────
  const enterCard = useCallback(
    (index: number, current: BenchState) => {
      const next = cards[index];
      const nextBench = next.setup ? next.setup(current) : current;
      setCardIndex(index);
      setBench(nextBench);
      setPicked(null);
      setPredictSolved(false);
      setReplay((r) => ({ ...r, active: false }));
      if (next.kind === "action") {
        setGoal(startGoal(next.goal, nextBench));
      } else if (next.kind === "fault" && next.guided) {
        setGoal(startGoal("restore", nextBench));
      } else {
        setGoal(null);
      }
      if (next.kind === "fault" && !next.guided) {
        // Navigation inside the same attempt keeps it, assisted flag included; the bench goes back to the dealt fault.
        const keep = attempt && !attempt.solved ? resetAttempt(attempt) : startAttempt(next.fault, attemptIdRef.current++);
        setAttempt(keep);
        setBench(attemptBench(keep));
      }
      setLive(`Card ${index + 1} of ${cards.length}.`);
      trackInteraction("switch_it_on", "card_enter", { lessonId: lesson.id, card: next.id, qa });
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    },
    [attempt, cards, lesson.id, qa],
  );

  // ── Completion (copied from LessonRunner.handleStepAdvance's persistence) ─────────────
  const recordCompletion = useCallback(
    (unaided: boolean) => {
      if (completion) return;
      const xp = unaided ? UNAIDED_XP : ASSISTED_XP;
      setCompletion({ xp, unaided });
      playSfx("complete");
      const seconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      trackInteraction("switch_it_on", "lesson_complete", {
        lessonId: lesson.id,
        subjectId: course.subjectID,
        mode,
        xpEarned: xp,
        unaided,
        helpCount: helpCountRef.current,
        seconds,
        qa,
      });
      if (qa) return;
      if (isSignedIn) {
        void progress
          .completeLesson({
            lessonId: lesson.id,
            subjectId: course.subjectID,
            sectionId: lesson.sectionID,
            xpEarned: xp,
            coinsEarned: 10,
          })
          .catch(() => {
            // ProgressProvider marks sync offline on a remote error.
          });
        try {
          void logWebLessonSession(getSupabaseBrowserClient(), {
            id: sessionIdRef.current,
            lessonId: lesson.id,
            sectionId: lesson.sectionID,
            seconds,
            stepsDone: cards.length,
            stepCount: cards.length,
            firstTry: unaided ? 1 : 0,
            wrong: wrongCountRef.current,
            hints: helpCountRef.current,
            finished: true,
            reached: cards.length,
            mode,
          }).catch(() => undefined);
        } catch {
          // Supabase may be unconfigured in local preview builds.
        }
      } else {
        guestPreviewStore.recordCompletion({ lessonId: lesson.id, subjectId: course.subjectID, xpEarned: xp });
        progress.refreshGuestSnapshot();
      }
    },
    [cards.length, completion, course.subjectID, isSignedIn, lesson.id, lesson.sectionID, mode, progress, qa],
  );

  /**
   * An unaided solve after an assisted pass (a replay from Card 7 or the recap) upgrades the result to unaided mastery.
   * Persists only the XP difference, once, as a top-up: no second lesson completion, never a downgrade.
   */
  const upgradeCompletion = useCallback(() => {
    if (!completion || completion.unaided) return;
    const delta = UNAIDED_XP - completion.xp;
    setCompletion({ xp: UNAIDED_XP, unaided: true });
    trackInteraction("switch_it_on", "mastery_upgrade", { lessonId: lesson.id, delta, qa });
    if (qa || delta <= 0) return;
    if (isSignedIn) {
      void progress
        .completeLesson({
          lessonId: lesson.id,
          subjectId: course.subjectID,
          sectionId: lesson.sectionID,
          xpEarned: delta,
          coinsEarned: 0,
          topUpOnly: true,
        })
        .catch(() => undefined);
    } else {
      guestPreviewStore.upgradeXp({ lessonId: lesson.id, subjectId: course.subjectID, xpEarned: UNAIDED_XP });
      progress.refreshGuestSnapshot();
    }
  }, [completion, course.subjectID, isSignedIn, lesson.id, lesson.sectionID, progress, qa]);

  const goNext = useCallback(() => {
    const nextIndex = cardIndex + 1;
    if (nextIndex >= cards.length) return;
    if (cards[nextIndex].kind === "recap") recordCompletion(mastery);
    enterCard(nextIndex, bench);
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  // ── Replay ───────────────────────────────────────────────────────────────────
  const dealFresh = useCallback(() => {
    // Never repeats the last variant dealt, counting Card 7's compound fault as the first.
    const previous = replay.previous ?? (attempt ? attempt.setup.variant : null);
    const setup = dealReplayFault(previous);
    const fresh = startAttempt(setup, attemptIdRef.current++);
    setAttempt(fresh);
    setBench(attemptBench(fresh));
    setReplay({ active: true, previous: setup.variant, count: replay.count + 1 });
    setLive(`${REPLAY_FAULT_COPY.text} ${UNAIDED_CHECK_COPY.neutralInitial}`);
    trackInteraction("switch_it_on", "replay_deal", { lessonId: lesson.id, variant: setup.variant, layout: setup.layout });
    requestAnimationFrame(() => railHeadingRef.current?.focus());
  }, [attempt, lesson.id, replay.count, replay.previous]);

  const backToRecap = useCallback(() => {
    setReplay((r) => ({ ...r, active: false }));
    const recapIndex = cards.findIndex((c) => c.kind === "recap");
    if (cardIndex !== recapIndex) {
      recordCompletion(mastery);
      enterCard(recapIndex, bench);
    } else {
      // Leaving a replay, solved or not, returns to the recap as it was: the working lit lamp, the result unchanged.
      const recap = cards[recapIndex];
      setBench(recap.setup ? recap.setup(bench) : bench);
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    }
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  // ── Bench actions ──────────────────────────────────────────────────────────────
  const unaidedActive = replay.active || (card.kind === "fault" && !card.guided);
  const predictLocked = card.kind === "predict" && !predictSolved;

  const onAction = useCallback(
    (action: BenchAction) => {
      if (predictLocked) return;
      const before = bench;
      const after = applyBenchAction(before, action);

      // Sounds carry what changed, never why.
      if (action.type === "toggleSwitch" || action.type === "setSwitch") {
        sound(after.switchClosed && !isLampLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
      } else if (action.type === "toggleClip" || action.type === "setClip") {
        sound(after.clips[action.id] ? SOUNDS.clipOn : SOUNDS.clipOff);
      } else if (action.type === "inspectBattery") {
        sound(SOUNDS.battery);
      }

      let message = describeChange(before, after, action);

      if (unaidedActive && attempt) {
        const nextAttempt = noteBenchChange(attempt, after);
        if (nextAttempt.solved && !attempt.solved) {
          sound(SOUNDS.fixed);
          message += ` ${solvedLine(nextAttempt)}`;
          if (hasUnaidedMastery(nextAttempt)) {
            setMastery(true);
            upgradeCompletion();
          }
          if (!replay.active) setCard7Solved(true);
          trackInteraction("switch_it_on", "fault_solved", {
            lessonId: lesson.id,
            assisted: nextAttempt.assisted,
            variant: nextAttempt.setup.variant,
            replay: replay.active,
          });
        }
        setAttempt(nextAttempt);
      } else if (goal) {
        const nextGoal = trackGoal(goal, before, after, action);
        if (nextGoal.done && !goal.done) {
          if (card.kind === "fault") {
            sound(SOUNDS.fixed);
            message += ` ${card.success}`;
          } else if (card.kind === "action") {
            message += ` ${card.actionFeedback}`;
          }
        }
        if (card.kind === "fault" && nextGoal.wrongCount > goal.wrongCount) wrongCountRef.current += 1;
        setGoal(nextGoal);
      }

      if (after !== before) setBench(after);
      setLive(message);
    },
    [attempt, bench, card, goal, lesson.id, predictLocked, replay.active, sound, unaidedActive, upgradeCompletion],
  );

  const onHelp = useCallback(() => {
    if (!attempt) return;
    helpCountRef.current += 1;
    const next = requestHelp(attempt);
    setAttempt(next);
    setLive(hintFor(bench) ?? "");
    trackInteraction("switch_it_on", "help_open", { lessonId: lesson.id, replay: replay.active });
  }, [attempt, bench, lesson.id, replay.active]);

  const onResetFault = useCallback(() => {
    if (!attempt || attempt.solved) return;
    const next = resetAttempt(attempt);
    setAttempt(next);
    setBench(attemptBench(next));
    setLive(`Bench reset. ${UNAIDED_CHECK_COPY.neutralInitial}`);
  }, [attempt]);

  const onPick = useCallback(
    (index: number) => {
      if (card.kind !== "predict" || predictSolved) return;
      const option = card.options[index];
      setPicked(index);
      if (option.correct) {
        setPredictSolved(true);
        sound(SOUNDS.right);
      } else {
        wrongCountRef.current += 1;
        sound(SOUNDS.wrong);
      }
      setLive(option.feedback);
      trackInteraction("switch_it_on", "predict_pick", { lessonId: lesson.id, index, correct: option.correct });
    },
    [card, lesson.id, predictSolved, sound],
  );

  const handleToggleSound = useCallback(() => {
    progress.toggleSound();
  }, [progress]);

  // ── Derived view state ─────────────────────────────────────────────────────────
  const goalDone = goal?.done ?? false;
  const canContinue =
    card.kind === "action"
      ? goalDone
      : card.kind === "predict"
        ? predictSolved
        : card.kind === "fault"
          ? card.guided
            ? goalDone
            : card7Solved
          : false;

  const revealLoop = unaidedActive ? false : card.revealLoop;
  const statusText = statusPill(bench, revealLoop);
  const guidedTrace = card.kind === "fault" && card.guided && !goalDone && (goal?.wrongCount ?? 0) > 0;
  const clipsEnabled =
    replay.active || card.kind === "fault" || card.kind === "recap" || (card.kind === "action" && card.goal === "twoGaps");

  const nextLesson = useMemo(() => course.lessons.find((item) => item.id === NEXT_LESSON_ID) ?? null, [course.lessons]);
  const nextOpen = nextLesson ? isLessonPlayableOnWeb(nextLesson) : false;

  const segments = cards.map((c, i) => (i < cardIndex ? "done" : i === cardIndex ? "current" : "todo"));

  return (
    <div className="sio-root sio-shell" data-reduced-motion={reducedMotion ? "true" : "false"}>
      <header className="sio-chrome">
        <Link href={courseHref} className="sio-exit" aria-label={qa ? "Exit lesson to Home" : `Exit lesson to ${course.subjectName}`}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{LESSON_CHAPTER_LABEL}</span>
          <span className="sio-lesson-name">{lesson.title}</span>
        </div>
        <ol className="sio-progress" aria-label={`Card ${cardIndex + 1} of ${cards.length}`}>
          {segments.map((state, i) => (
            <li key={cards[i].id} className="sio-seg" data-state={state} aria-hidden="true" />
          ))}
        </ol>
        {qa ? <span className="sio-qa-tag">Private QA preview</span> : null}
        <div className="sio-depth" role="radiogroup" aria-label="Detail level">
          <button type="button" role="radio" aria-checked={!engineering} onClick={() => setEngineering(false)}>
            Core
          </button>
          <button type="button" role="radio" aria-checked={engineering} onClick={() => setEngineering(true)}>
            Engineering depth
          </button>
        </div>
        <button
          type="button"
          className="sio-icon-btn"
          aria-pressed={!sfxMuted}
          aria-label={sfxMuted ? "Turn sound on" : "Turn sound off"}
          onClick={handleToggleSound}
        >
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>

      <main className="sio-main">
        <section className="sio-bench-pane" aria-label="Circuit bench">
          <CircuitBench
            bench={bench}
            onAction={onAction}
            cutaway={card.cutaway || replay.active}
            pushControl={card.pushControl || replay.active}
            clipsEnabled={clipsEnabled}
            locked={predictLocked}
            engineering={engineering}
            continuity={engineering && revealLoop}
            guidedTrace={guidedTrace}
            reducedMotion={reducedMotion}
            statusText={statusText}
          />
          <p className="sr-only" aria-live="polite">
            {live}
          </p>
        </section>

        <aside className="sio-rail" aria-label="Lesson card">
          <div className="sio-card sio-card-enter" key={`${card.id}-${replay.active ? `r${replay.count}` : "c"}`}>
            {replay.active && attempt ? (
              <FaultCheckBody
                heading="Troubleshoot another fault"
                text={REPLAY_FAULT_COPY.text}
                prompt={REPLAY_FAULT_COPY.prompt}
                attempt={attempt}
                bench={bench}
                headingRef={railHeadingRef}
                onHelp={onHelp}
                onReset={onResetFault}
                footer={
                  <div className="sio-actions">
                    {attempt.solved ? (
                      <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
                        {attempt.solvedAssisted ? UNAIDED_CHECK_COPY.replayUnaidedLabel : "Another fault"}
                      </button>
                    ) : null}
                    <button type="button" className="sio-btn sio-btn-quiet" onClick={backToRecap}>
                      {cardIndex === cards.length - 1 ? "Back to recap" : "Continue"}
                    </button>
                  </div>
                }
              />
            ) : (
              <CardBody
                card={card}
                cardIndex={cardIndex}
                total={cards.length}
                headingRef={railHeadingRef}
                goal={goal}
                goalDone={goalDone}
                engineering={engineering}
                picked={picked}
                predictSolved={predictSolved}
                onPick={onPick}
                attempt={attempt}
                bench={bench}
                onHelp={onHelp}
                onReset={onResetFault}
                card7Solved={card7Solved}
                onReplayFresh={dealFresh}
                completion={completion}
                isSignedIn={isSignedIn}
                nextOpen={nextOpen}
                nextHref={`/learn/${NEXT_LESSON_ID}`}
                onSignUp={() =>
                  openAuthModal({
                    mode: "signup",
                    reason: "signup_required",
                    xpToSave: completion?.xp ?? 25,
                    nextPath: "/",
                  })
                }
                onReplayLesson={() => {
                  setAttempt(null);
                  setCard7Solved(false);
                  enterCard(0, bench);
                }}
              />
            )}

            {!replay.active && card.kind !== "recap" ? (
              <div className="sio-actions">
                <button
                  type="button"
                  className="sio-btn sio-btn-primary sio-continue"
                  aria-disabled={!canContinue}
                  onClick={() => canContinue && goNext()}
                >
                  Continue
                </button>
                {reviewMode ? (
                  <button type="button" className="sio-btn sio-btn-quiet" onClick={goNext}>
                    Next page
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </aside>
      </main>
    </div>
  );
}

// ── Card bodies ───────────────────────────────────────────────────────────────────

function CharacterStrip({ card, mood }: { card: LessonCard; mood: OhmieMood }) {
  if (!card.showCharacter) return null;
  return (
    <div className="sio-character" data-character={card.character}>
      <OhmieAvatar mood={mood} size={44} alt="" />
      <span className="sio-character-name">{CHARACTER_NAMES[card.character]}</span>
    </div>
  );
}

function CardHeader({
  mode,
  position,
  headingRef,
  children,
}: {
  mode: string;
  position: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="sio-card-meta">
        <span className="sio-mode">{mode}</span>
        <span className="sio-position">{position}</span>
      </div>
      <h2 className="sio-card-text" ref={headingRef} tabIndex={-1}>
        {children}
      </h2>
    </>
  );
}

function Prompt({ text, done }: { text: string; done: boolean }) {
  return (
    <p className="sio-prompt" data-done={done ? "true" : "false"}>
      <span aria-hidden="true" className="sio-prompt-mark">
        {done ? "✓" : "→"}
      </span>
      <span>
        {text}
        {done ? <span className="sr-only"> Done.</span> : null}
      </span>
    </p>
  );
}

function FaultCheckBody({
  heading,
  text,
  prompt,
  attempt,
  bench,
  headingRef,
  onHelp,
  onReset,
  footer,
  character,
}: {
  heading: string;
  text: string;
  prompt: string;
  attempt: FaultAttempt;
  bench: BenchState;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onHelp: () => void;
  onReset: () => void;
  footer?: React.ReactNode;
  character?: React.ReactNode;
}) {
  const hint = attempt.helpOpen ? hintFor(bench) : null;
  const solved = solvedLine(attempt);
  return (
    <>
      <CardHeader mode="Check" position={heading} headingRef={headingRef}>
        {text}
      </CardHeader>
      {character}
      <Prompt text={prompt} done={attempt.solved} />
      {solved ? (
        <p className="sio-feedback" data-tone={attempt.solvedAssisted ? "warn" : "ok"} role="status">
          {solved}
        </p>
      ) : (
        <p className="sio-observation">{neutralLine(attempt)}</p>
      )}
      {hint ? (
        <p className="sio-feedback" data-tone="hint">
          {hint}
        </p>
      ) : null}
      {!attempt.solved ? (
        <div className="sio-help-row">
          <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onHelp} aria-expanded={attempt.helpOpen}>
            {UNAIDED_CHECK_COPY.showHintLabel}
          </button>
          <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onReset}>
            Reset bench
          </button>
          {attempt.assisted ? <span className="sio-assisted-tag">Assisted attempt</span> : null}
        </div>
      ) : null}
      {footer}
    </>
  );
}

interface CardBodyProps {
  card: LessonCard;
  cardIndex: number;
  total: number;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  goal: GoalProgress | null;
  goalDone: boolean;
  engineering: boolean;
  picked: number | null;
  predictSolved: boolean;
  onPick: (index: number) => void;
  attempt: FaultAttempt | null;
  bench: BenchState;
  onHelp: () => void;
  onReset: () => void;
  card7Solved: boolean;
  onReplayFresh: () => void;
  completion: CompletionInfo | null;
  isSignedIn: boolean;
  nextOpen: boolean;
  nextHref: string;
  onSignUp: () => void;
  onReplayLesson: () => void;
}

function CardBody(props: CardBodyProps) {
  const { card, cardIndex, total, headingRef, goal, goalDone, engineering } = props;
  const position = `Card ${cardIndex + 1} of ${total}`;

  if (card.kind === "action") {
    const which = goal && card.nudge ? twoGapsNudge(goal, props.bench) : null;
    const nudge = which && card.nudge ? card.nudge[which] : null;
    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef}>
          {card.text}
        </CardHeader>
        <CharacterStrip card={card} mood={goalDone ? "thumbsup" : "idle"} />
        <Prompt text={card.prompt} done={goalDone} />
        {nudge ? (
          <p className="sio-feedback" data-tone="hint">
            {nudge}
          </p>
        ) : null}
        {goalDone ? (
          <p className="sio-feedback" data-tone="ok" role="status">
            {card.actionFeedback}
          </p>
        ) : null}
        {goalDone && engineering && card.engineering ? (
          <p className="sio-engineering">
            <span className="sio-engineering-label">Engineering depth</span>
            {card.engineering}
          </p>
        ) : null}
      </>
    );
  }

  if (card.kind === "predict") {
    const { picked, predictSolved, onPick } = props;
    const pickedOption = picked !== null ? card.options[picked] : null;
    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef}>
          {card.stem}
        </CardHeader>
        <div className="sio-options" role="group" aria-label="Answer choices">
          {card.options.map((option, index) => {
            const state =
              picked === index ? (option.correct ? "right" : "wrong") : predictSolved && option.correct ? "right" : "idle";
            return (
              <button
                key={option.text}
                type="button"
                className="sio-option"
                data-state={state}
                aria-pressed={picked === index}
                aria-disabled={predictSolved}
                onClick={() => onPick(index)}
              >
                <span className="sio-option-letter" aria-hidden="true">
                  {String.fromCharCode(65 + index)}
                </span>
                <span>{option.text}</span>
                {state === "right" ? <span className="sr-only"> Correct.</span> : null}
                {state === "wrong" ? <span className="sr-only"> Not quite.</span> : null}
              </button>
            );
          })}
        </div>
        {pickedOption ? (
          <p className="sio-feedback" data-tone={pickedOption.correct ? "ok" : "bad"} role="status">
            {pickedOption.feedback}
          </p>
        ) : (
          <p className="sio-observation">{card.lockedNote}</p>
        )}
      </>
    );
  }

  if (card.kind === "fault" && card.guided) {
    const lastWrong = goal?.lastWrong ?? null;
    const wrongLine = lastWrong === "battery" ? card.wrongBattery : lastWrong === "switchOnly" ? card.wrongSwitchOnly : null;
    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef}>
          {card.text}
        </CardHeader>
        <CharacterStrip card={card} mood={goalDone ? "celebrate" : "sad"} />
        <Prompt text={card.prompt} done={goalDone} />
        {goalDone ? (
          <p className="sio-feedback" data-tone="ok" role="status">
            {card.success}
          </p>
        ) : wrongLine ? (
          <p className="sio-feedback" data-tone="hint" role="status">
            {wrongLine}
          </p>
        ) : null}
      </>
    );
  }

  if (card.kind === "fault") {
    const { attempt, bench, onHelp, onReset, onReplayFresh } = props;
    if (!attempt) return null;
    return (
      <FaultCheckBody
        heading={position}
        text={card.text}
        prompt={card.prompt}
        attempt={attempt}
        bench={bench}
        headingRef={headingRef}
        onHelp={onHelp}
        onReset={onReset}
        character={<CharacterStrip card={card} mood={attempt.solved ? "celebrate" : "sad"} />}
        footer={
          attempt.solved && attempt.solvedAssisted ? (
            <div className="sio-actions">
              <button type="button" className="sio-btn sio-btn-quiet" onClick={onReplayFresh}>
                {UNAIDED_CHECK_COPY.replayUnaidedLabel}
              </button>
            </div>
          ) : null
        }
      />
    );
  }

  // Recap
  const { completion, isSignedIn, nextOpen, nextHref, onSignUp, onReplayFresh, onReplayLesson } = props;
  return (
    <>
      <CardHeader mode={card.mode} position={position} headingRef={headingRef}>
        {card.text}
      </CardHeader>
      <CharacterStrip card={card} mood="celebrate" />
      {completion ? (
        <p className="sio-complete" role="status">
          <span className="sio-complete-xp">+{completion.xp} XP</span>
          <span>{completion.unaided ? "Unaided fault check passed" : "Fault check passed with help"}</span>
        </p>
      ) : null}
      <div className="sio-upnext">
        <span className="sio-upnext-label">Up next</span>
        <span className="sio-upnext-title">{card.upNextTitle}</span>
        <span className="sio-upnext-text">{card.upNext}</span>
      </div>
      <div className="sio-actions sio-actions-stack">
        {nextOpen ? (
          <Link href={nextHref} className="sio-btn sio-btn-leaf no-underline">
            {card.nextLabel}
          </Link>
        ) : (
          <button type="button" className="sio-btn sio-btn-leaf" aria-disabled="true">
            {card.nextLabel} · Coming soon
          </button>
        )}
        <button type="button" className="sio-btn sio-btn-primary" onClick={onReplayFresh}>
          {card.replayLabel}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" onClick={onReplayLesson}>
          {card.replayLessonLabel}
        </button>
      </div>
      {!isSignedIn ? (
        <div className="sio-guest">
          <span>{card.guestNote}</span>
          <button type="button" className="sio-link-btn" onClick={onSignUp}>
            Create a free account
          </button>
        </div>
      ) : null}
    </>
  );
}

export default SwitchItOnLesson;
