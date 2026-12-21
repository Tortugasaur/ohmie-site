"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import type { LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { CircuitBench, type ShellState } from "@/components/lesson/switchItOn/CircuitBench";
import { OhmieAvatar, type OhmieMood } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { engineeringNeutral, mayRecordCompletion, reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import {
  attemptBench,
  earnsUnaidedMastery,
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
} from "@/lib/lesson/switchItOn/circuit";
import { sideCycles, startGoal, trackGoal, type GoalProgress } from "@/lib/lesson/switchItOn/goals";
import {
  FRESH_REPLAY,
  bestOf,
  benchLocked,
  betChipLabel,
  cardCaveat,
  cardLiveDone,
  cardNudge,
  liveLine,
  recapResultLines,
  recapReturnLine,
  studentBet,
  type ReplayState,
  type RunResult,
  type StudentBet,
} from "@/lib/lesson/switchItOn/run";
import {
  BENCH_COPY,
  CHARACTER_NAMES,
  LAMP_REPLAY_FAULT_COPY,
  LAMP_UNAIDED_CHECK_COPY,
  LESSON_CHAPTER_LABEL,
  OPENER_COPY,
  REPLAY_FAULT_COPY,
  UNAIDED_CHECK_COPY,
  instantLoopCards,
  type InstantLoopVariant,
  type LessonCard,
  type SideProgressLabels,
  type UnaidedCheckCopy,
} from "@/lib/lesson/switchItOn/script";
import { desktopPreviewStore } from "@/lib/readiness/desktopPreviewStore";
import { desktopEntryForSource, nextDesktopEntry } from "@/lib/readiness/desktopChapter1";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";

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
  /**
   * "fort": the existing preview (/learn, /try, /qa/switch-it-on). "lamp": the battery lamp candidate on
   * /qa/instant-loop (Darren synthesis msg_228d83d61209, Neon Deck D). Behavior is shared; words, the Card 1 lamp
   * scene and the character rail differ.
   */
  variant?: InstantLoopVariant;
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

export function SwitchItOnLesson({ lesson, course, mode, qa = false, variant = "fort" }: SwitchItOnLessonProps) {
  const cards = useMemo(() => instantLoopCards(variant), [variant]);
  const lamp = variant === "lamp";
  const checkCopy: UnaidedCheckCopy = lamp ? LAMP_UNAIDED_CHECK_COPY : UNAIDED_CHECK_COPY;
  const replayCopy = lamp ? LAMP_REPLAY_FAULT_COPY : REPLAY_FAULT_COPY;
  const progress = useProgress();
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
  const [replay, setReplay] = useState<ReplayState>(FRESH_REPLAY);
  const [engineering, setEngineering] = useState(false);
  const [live, setLive] = useState("");
  const [completion, setCompletion] = useState<RunResult | null>(null);
  /** Best result on record (the preview store, or this session on the QA route), shown only when it beats this run. */
  const [best, setBest] = useState<RunResult | null>(null);
  const [reviewMode, setReviewMode] = useState(false);

  const attemptIdRef = useRef(1);
  const startedAtRef = useRef(Date.now());
  const helpCountRef = useRef(0);
  const wrongCountRef = useRef(0);
  /** A card was passed with the review button in this run: no completion may be recorded (lessonGates). */
  const skippedRef = useRef(false);
  /** QA route only: the best result in this session, since the QA route stores nothing. */
  const sessionBestRef = useRef<RunResult | null>(null);
  const railHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const coreRef = useRef<HTMLButtonElement | null>(null);
  const engRef = useRef<HTMLButtonElement | null>(null);

  const card: LessonCard = cards[cardIndex];
  // Desktop Section 1 (preview only): this bench is "Instant Loop", built from Electronics lesson 0. Its result lives
  // in the isolated desktop preview store, never in iOS lesson progress (Collin, 2026-12-20, msg f5ca35e06b8a).
  const desktopEntry = desktopEntryForSource(course.subjectID, lesson.id);
  const desktopKey = desktopEntry?.key ?? "instant-loop";
  const lessonTitle = desktopEntry?.title ?? lesson.title;
  // Exit returns to where the lesson was opened: Home (from=home, and the QA route) or the course roadmap.
  const [fromHome, setFromHome] = useState(false);
  const courseHref = qa || fromHome ? "/" : `/course/${encodeURIComponent(course.subjectID)}`;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    // "Next page" only on the private QA route in a preview build (Astra P1): never on /learn or /try.
    setReviewMode(reviewSkipAllowed({ qa, previewBuild: isPreviewBuild(), reviewParam: params.get("review") }));
    setFromHome(params.get("from") === "home");
  }, [qa]);

  const sound = useCallback((file: string) => playSoundFile(file, 0.6), []);

  /** Card 1 of the battery lamp candidate: the blanket fort covers the bench until Continue (Luigi, msg_4f5bbfcfc408). */
  const fortScene = lamp && card.id === "switch-on";

  // ── Card entry ───────────────────────────────────────────────────────────────
  const enterCard = useCallback(
    (index: number, current: BenchState, liveText = "") => {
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
      // The focused heading already says "Mode · Card n of 8"; the live region only carries what the heading does not.
      setLive(liveText);
      trackInteraction("switch_it_on", "card_enter", { lessonId: lesson.id, card: next.id, qa, variant });
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    },
    [attempt, cards, lesson.id, qa, variant],
  );

  // ── Completion: isolated desktop preview store only ─────────────────────────────────
  // No progress.completeLesson, guest preview slot or lesson-session log: the desktop preview lessons share nothing
  // with iOS progress (no XP totals, completion inheritance or migration). The QA route saves nothing at all.
  // A completion needs Card 7 actually passed in this run, with nothing skipped by the review button (lessonGates).
  const recordCompletion = useCallback(
    (unaided: boolean): { thisRun: RunResult; best: RunResult | null } | null => {
      if (completion) return { thisRun: completion, best };
      if (!mayRecordCompletion({ checkPassed: card7Solved, skipped: skippedRef.current })) return null;
      const xp = unaided ? UNAIDED_XP : ASSISTED_XP;
      const result: RunResult = { xp, unaided };
      setCompletion(result);
      playSfx("complete");
      const seconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      trackInteraction("switch_it_on", "lesson_complete", {
        lessonId: lesson.id,
        subjectId: course.subjectID,
        desktopKey,
        mode,
        xpEarned: xp,
        unaided,
        helpCount: helpCountRef.current,
        wrongCount: wrongCountRef.current,
        seconds,
        qa,
        variant,
      });
      let stored: RunResult | null;
      if (qa) {
        stored = bestOf(sessionBestRef.current, result);
        sessionBestRef.current = stored;
      } else {
        const record = desktopPreviewStore.recordCompletion(desktopKey, { xpEarned: xp, unaided });
        stored = { xp: record.xpEarned, unaided: record.unaided };
      }
      setBest(stored);
      return { thisRun: result, best: stored };
    },
    [best, card7Solved, completion, course.subjectID, desktopKey, lesson.id, mode, qa, variant],
  );

  /**
   * An unaided compound solve after an assisted pass (a replay from Card 7 or the recap) upgrades this run to unaided
   * mastery: the same preview record goes up, once; never a second completion, never a downgrade.
   */
  const upgradeCompletion = useCallback(() => {
    if (!completion || completion.unaided) return;
    const upgraded: RunResult = { xp: UNAIDED_XP, unaided: true };
    setCompletion(upgraded);
    trackInteraction("switch_it_on", "mastery_upgrade", { lessonId: lesson.id, desktopKey, delta: UNAIDED_XP - completion.xp, qa });
    if (qa) {
      sessionBestRef.current = bestOf(sessionBestRef.current, upgraded);
      setBest(sessionBestRef.current);
      return;
    }
    const record = desktopPreviewStore.upgradeToUnaided(desktopKey, UNAIDED_XP);
    if (record) setBest({ xp: record.xpEarned, unaided: record.unaided });
  }, [completion, desktopKey, lesson.id, qa]);

  const recapLine = (result: { thisRun: RunResult; best: RunResult | null } | null): string => {
    const lines = recapResultLines(result?.thisRun ?? null, result?.best ?? null);
    return liveLine(lines.thisRun, lines.best);
  };

  const goNext = useCallback(() => {
    const nextIndex = cardIndex + 1;
    if (nextIndex >= cards.length) return;
    let text = "";
    if (cards[nextIndex].kind === "recap") text = recapLine(recordCompletion(mastery));
    enterCard(nextIndex, bench, text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  const skipPage = useCallback(() => {
    skippedRef.current = true;
    goNext();
  }, [goNext]);

  // ── Replay ───────────────────────────────────────────────────────────────────
  const dealFresh = useCallback(() => {
    // While mastery is open every deal is compound and never the setup dealt last (Card 7's counts); after mastery,
    // single-fault practice deals that never repeat the last variant (Fable IL-E1).
    const previous = replay.previous ?? attempt?.setup ?? null;
    const setup = dealReplayFault(previous, Math.random, { mastery: !mastery });
    const fresh = startAttempt(setup, attemptIdRef.current++);
    setAttempt(fresh);
    setBench(attemptBench(fresh));
    setReplay({ active: true, previous: setup, count: replay.count + 1 });
    setLive(`${replayCopy.text} ${checkCopy.neutralInitial}`);
    trackInteraction("switch_it_on", "replay_deal", {
      lessonId: lesson.id,
      variant: setup.variant,
      layout: setup.layout,
      masteryDeal: !mastery,
    });
    requestAnimationFrame(() => railHeadingRef.current?.focus());
  }, [attempt, checkCopy.neutralInitial, lesson.id, mastery, replay.count, replay.previous, replayCopy.text]);

  const backToRecap = useCallback(() => {
    setReplay((r) => ({ ...r, active: false }));
    const recapIndex = cards.findIndex((c) => c.kind === "recap");
    if (cardIndex !== recapIndex) {
      enterCard(recapIndex, bench, recapLine(recordCompletion(mastery)));
    } else {
      // Leaving a replay, solved or not, returns to the recap as it was: the working lit lamp, the result unchanged.
      const recap = cards[recapIndex];
      const restored = recap.setup ? recap.setup(bench) : bench;
      setBench(restored);
      setLive(recapReturnLine(recapIndex + 1, cards.length, restored));
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  /** A full restart: a fresh run with its own result. The stored best stays, shown apart from this run. */
  const replayLesson = useCallback(() => {
    setAttempt(null);
    setCard7Solved(false);
    setMastery(false);
    setCompletion(null);
    setReplay(FRESH_REPLAY);
    skippedRef.current = false;
    helpCountRef.current = 0;
    wrongCountRef.current = 0;
    startedAtRef.current = Date.now();
    enterCard(0, bench);
  }, [bench, enterCard]);

  // ── Bench actions ──────────────────────────────────────────────────────────────
  const unaidedActive = replay.active || (card.kind === "fault" && !card.guided);
  const predictLocked = card.kind === "predict" && !predictSolved;
  const goalDone = goal?.done ?? false;
  const locked = benchLocked({
    predictLocked,
    unaidedActive,
    attempt,
    guidedDone: !replay.active && card.kind === "fault" && card.guided && goalDone,
  });

  const onAction = useCallback(
    (action: BenchAction) => {
      if (locked) return;
      const before = bench;
      const after = applyBenchAction(before, action);
      const isSwitch = action.type === "toggleSwitch" || action.type === "setSwitch";

      // Sounds carry what changed, never why.
      if (isSwitch) {
        sound(after.switchClosed && !isLampLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
      } else if (action.type === "toggleClip" || action.type === "setClip") {
        sound(after.clips[action.id] ? SOUNDS.clipOn : SOUNDS.clipOff);
      } else if (action.type === "inspectBattery") {
        sound(SOUNDS.battery);
      }

      const message = describeChange(before, after, action, { engineering });
      const extras: Array<string | null | undefined> = [];
      // Cards 3 and 5 completion (Leo P2 Finding 2): only the liveDone line is announced, never mixed with the change.
      let doneLive: string | null = null;

      // Card 1, natural fort (Neon High msg_b4c8d0e9959c): each light-on announces one effect line, l1.c1.liveLit, and
      // a switch-off announces nothing, since the focused switch's aria-checked already says on or off. Clearing on off
      // makes the next light-on a fresh announcement. The rail's bet and bridge appear without being announced.
      if (fortScene && isSwitch) {
        if (goal) setGoal(trackGoal(goal, before, after, action));
        setBench(after);
        setLive(isLampLit(after) ? OPENER_COPY.c1LiveLit : "");
        return;
      }

      if (unaidedActive && attempt) {
        const nextAttempt = noteBenchChange(attempt, after);
        if (nextAttempt.solved && !attempt.solved) {
          sound(SOUNDS.fixed);
          extras.push(solvedLine(nextAttempt, checkCopy));
          if (earnsUnaidedMastery(nextAttempt)) {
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
            extras.push(card.success);
          } else if (card.kind === "action") {
            doneLive = cardLiveDone(card, after);
            extras.push(card.actionFeedback);
          }
        } else {
          // A guidance line is announced when it appears or changes, never repeated while it stays.
          const nudgeBefore = cardNudge(card, goal, before);
          const nudgeAfter = cardNudge(card, nextGoal, after);
          if (nudgeAfter && nudgeAfter !== nudgeBefore) extras.push(nudgeAfter);
        }
        const caveat = cardCaveat(card, nextGoal);
        if (caveat && !cardCaveat(card, goal)) extras.push(caveat);
        if (lamp) {
          const betBefore = studentBet(card, goal);
          const betAfter = studentBet(card, nextGoal);
          if (betBefore && betAfter && betBefore.chip !== betAfter.chip) {
            extras.push(`${OPENER_COPY.sketchCaption}: ${betChipLabel(betAfter.chip)}.`);
          }
        }
        if (card.kind === "fault" && nextGoal.wrongCount > goal.wrongCount) wrongCountRef.current += 1;
        setGoal(nextGoal);
      }

      if (after !== before) setBench(after);
      setLive(doneLive ?? liveLine(message, ...extras));
    },
    [
      attempt,
      bench,
      card,
      checkCopy,
      engineering,
      goal,
      fortScene,
      lamp,
      lesson.id,
      locked,
      replay.active,
      sound,
      unaidedActive,
      upgradeCompletion,
    ],
  );

  const onHelp = useCallback(() => {
    if (!attempt || attempt.solved) return;
    helpCountRef.current += 1;
    const next = requestHelp(attempt);
    setAttempt(next);
    setLive(hintFor(bench, checkCopy) ?? "");
    trackInteraction("switch_it_on", "help_open", { lessonId: lesson.id, replay: replay.active });
  }, [attempt, bench, checkCopy, lesson.id, replay.active]);

  const onResetFault = useCallback(() => {
    if (!attempt || attempt.solved) return;
    const next = resetAttempt(attempt);
    setAttempt(next);
    setBench(attemptBench(next));
    setLive(`Bench reset. ${checkCopy.neutralInitial}`);
  }, [attempt, checkCopy.neutralInitial]);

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

  // Detail level: a radio group with roving focus (Astra P1: arrow keys move between Core and Engineering depth).
  const onDepthKey = useCallback((event: ReactKeyboardEvent) => {
    let next: boolean | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "End") next = true;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "Home") next = false;
    if (next === null) return;
    event.preventDefault();
    setEngineering(next);
    (next ? engRef : coreRef).current?.focus();
  }, []);

  // ── Derived view state ─────────────────────────────────────────────────────────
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

  // Battery lamp candidate: the blanket fort room fills the pane on Card 1 (dark, then lit by the learner); on Card 2 its
  // parts trace onto the bench while the room fades. Card 1 never names the loop: the pill says only switch and lamp.
  const shell: ShellState | null = fortScene
    ? { state: isLampLit(bench) ? "lit" : "dark" }
    : lamp && card.id === "inside-the-cord" && !replay.active
      ? { state: "leaving" }
      : null;
  const revealLoop = unaidedActive || fortScene ? false : card.revealLoop;
  const statusText = statusPill(bench, revealLoop);
  const guidedTrace = !replay.active && card.kind === "fault" && card.guided && !goalDone && (goal?.wrongCount ?? 0) > 0;
  const clipsEnabled =
    replay.active || card.kind === "fault" || card.kind === "recap" || (card.kind === "action" && card.goal === "twoGaps");
  // Neutral Engineering depth during an unaided check (no schematic gap marks, no loop resistance) until Help or the
  // solve; also on the fort scene, where Engineering keeps the same scene with no instruments at all.
  const neutral = engineeringNeutral({ unaidedActive, attempt }) || fortScene;

  // Up next is the following desktop Section 1 lesson; it opens only once readiness lists its source lesson.
  const nextEntry = nextDesktopEntry(desktopKey);
  const nextLesson = useMemo(
    () => course.lessons.find((item) => item.id === nextEntry?.sourceLessonId) ?? null,
    [course.lessons, nextEntry?.sourceLessonId],
  );
  const nextOpen = nextLesson ? isLessonPlayableOnWeb(nextLesson) : false;

  const segments = cards.map((c, i) => (i < cardIndex ? "done" : i === cardIndex ? "current" : "todo"));

  return (
    <div className="sio-root sio-shell" data-reduced-motion={reducedMotion ? "true" : "false"} data-variant={variant}>
      <header className="sio-chrome">
        <Link href={courseHref} className="sio-exit" aria-label={qa || fromHome ? "Exit lesson to Home" : `Exit lesson to ${course.subjectName}`}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{LESSON_CHAPTER_LABEL}</span>
          <span className="sio-lesson-name">{lessonTitle}</span>
        </div>
        <ol className="sio-progress" aria-label={`Card ${cardIndex + 1} of ${cards.length}`}>
          {segments.map((state, i) => (
            <li key={cards[i].id} className="sio-seg" data-state={state} aria-hidden="true" />
          ))}
        </ol>
        {qa ? <span className="sio-qa-tag">Private QA preview</span> : null}
        <div className="sio-depth" role="radiogroup" aria-label="Detail level" onKeyDown={onDepthKey}>
          <button
            ref={coreRef}
            type="button"
            role="radio"
            aria-checked={!engineering}
            tabIndex={engineering ? -1 : 0}
            onClick={() => setEngineering(false)}
          >
            Core
          </button>
          <button
            ref={engRef}
            type="button"
            role="radio"
            aria-checked={engineering}
            tabIndex={engineering ? 0 : -1}
            onClick={() => setEngineering(true)}
          >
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
        <section className="sio-bench-pane" aria-label={fortScene ? OPENER_COPY.c1PaneAria : OPENER_COPY.paneAria}>
          <CircuitBench
            bench={bench}
            onAction={onAction}
            cutaway={card.cutaway || replay.active}
            pushControl={card.pushControl || replay.active}
            clipsEnabled={clipsEnabled}
            locked={locked}
            engineering={engineering}
            continuity={engineering && revealLoop}
            guidedTrace={guidedTrace}
            neutral={neutral}
            reducedMotion={reducedMotion}
            statusText={statusText}
            benchLabel={
              lamp
                ? fortScene
                  ? isLampLit(bench)
                    ? OPENER_COPY.c1SceneAriaLit
                    : OPENER_COPY.c1SceneAriaOff
                  : BENCH_COPY.lampAria
                : BENCH_COPY.fortAria
            }
            switchLabel={lamp && !fortScene ? BENCH_COPY.lampSwitchAria : BENCH_COPY.fortSwitchAria}
            cells={2}
            electronLegend={BENCH_COPY.electronLegend}
            simCue={BENCH_COPY.simCueTag}
            offIndicator={card.id === "inside-the-cord" && !replay.active ? OPENER_COPY.c2ReducedMotionOff : undefined}
            tracer={lamp && card.id === "inside-the-cord" && !replay.active}
            shell={shell}
            instruments={!fortScene}
            batteryInteractive={!fortScene}
            lampStyle={lamp ? "lantern" : "plain"}
          />
          <p className="sr-only" aria-live="polite">
            {live}
          </p>
        </section>

        <aside className="sio-rail" aria-label="Lesson card">
          <div
            className="sio-card sio-card-enter"
            data-card={card.id}
            key={`${card.id}-${replay.active ? `r${replay.count}` : "c"}`}
          >
            <div className="sio-card-body">
            {replay.active && attempt ? (
              <FaultCheckBody
                heading="Troubleshoot another fault"
                text={replayCopy.text}
                prompt={replayCopy.prompt}
                attempt={attempt}
                bench={bench}
                copy={checkCopy}
                headingRef={railHeadingRef}
                onHelp={onHelp}
                onReset={onResetFault}
                character={lamp ? <StudentNote bet={null} solved={attempt.solved} /> : undefined}
                drawnArrow={lamp}
                footer={
                  <div className="sio-actions">
                    {attempt.solved ? (
                      <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
                        {attempt.solvedAssisted ? checkCopy.replayUnaidedLabel : "Another fault"}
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
                variant={variant}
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
                copy={checkCopy}
                onHelp={onHelp}
                onReset={onResetFault}
                onReplayFresh={dealFresh}
                completion={completion}
                best={best}
                nextOpen={nextOpen}
                nextHref={nextLesson ? `/learn/${nextLesson.id}${fromHome ? "?from=home" : ""}` : courseHref}
                nextTitle={nextEntry?.title ?? null}
                nextTeaser={nextEntry?.teaser ?? null}
                onReplayLesson={replayLesson}
              />
            )}
            </div>

            {!replay.active && card.kind !== "recap" ? (
              <div className="sio-actions sio-card-foot">
                <button
                  type="button"
                  className="sio-btn sio-btn-primary sio-continue"
                  aria-disabled={!canContinue}
                  // While locked, Continue points at what unlocks it (Darren item 622).
                  aria-describedby={!canContinue && hasPromptLine(card) ? PROMPT_ID : undefined}
                  // A disabled Continue is not a Tab stop (Astra P1): Tab from the card heading never parks on it.
                  tabIndex={canContinue ? 0 : -1}
                  onClick={() => canContinue && goNext()}
                >
                  Continue
                </button>
                {reviewMode ? (
                  <button type="button" className="sio-btn sio-btn-quiet" onClick={skipPage}>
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

/** The card's prompt (or the Card 4 lock note): what a locked Continue is described by. */
const PROMPT_ID = "sio-card-prompt";

function hasPromptLine(card: LessonCard): boolean {
  return card.kind === "action" || card.kind === "fault" || card.kind === "predict";
}

/**
 * Classic Ohmie stills for Instant Loop (Darren msg_6ef393e63442): exported from the app's lesson rig (ohmie_lesson.riv,
 * classic skin). Encourage for an untested bet or a solve, rest for neutral checks and replays, Professor only after
 * evidence. Never the archived preview sprite.
 */
const PORTRAITS = {
  professor: "/lesson/instant-loop/professor-ohmie",
  studentRest: "/lesson/instant-loop/student-ohmie-rest",
  studentEncourage: "/lesson/instant-loop/student-ohmie-encourage",
} as const;

type PortraitKey = keyof typeof PORTRAITS;

function Portrait({ who }: { who: PortraitKey }) {
  const base = PORTRAITS[who];
  const professor = who === "professor";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fixed-size decorative stills with their own srcSet
    <img
      className={`sio-portrait ${professor ? "sio-portrait-professor" : "sio-portrait-student"}`}
      src={`${base}-80.png`}
      srcSet={`${base}-72.png 72w, ${base}-80.png 80w, ${base}-120.png 120w`}
      sizes={professor ? "(min-width: 1280px) 40px, 36px" : "32px"}
      width={professor ? 40 : 32}
      height={professor ? 40 : 32}
      alt=""
      draggable={false}
    />
  );
}

/** Fort preview fallbacks (reduced motion, or before the animation loads): the classic stills, not the archived sprite. */
function classicFallback(mood: OhmieMood): string {
  return mood === "thumbsup" || mood === "celebrate"
    ? `${PORTRAITS.studentEncourage}-120.png`
    : `${PORTRAITS.studentRest}-120.png`;
}

/** Existing preview: a small strip with the shared mascot and the speaker's name. */
function CharacterStrip({ card, mood }: { card: LessonCard; mood: OhmieMood }) {
  if (!card.showCharacter) return null;
  return (
    <div className="sio-character" data-character={card.character}>
      <OhmieAvatar mood={mood} size={44} alt="" fallbackSrc={classicFallback(mood)} />
      <span className="sio-character-name">{CHARACTER_NAMES[card.character]}</span>
    </div>
  );
}

/** Student Ohmie's empty-cord guess: a short cord section, empty, or redrawn with charges once disproved. */
function CordSketch({ filled }: { filled: boolean }) {
  return (
    <svg width={132} height={34} viewBox="0 0 132 34" aria-hidden="true" className="sio-sketch-svg">
      <path d="M 4 9 Q 66 5 128 9 M 4 25 Q 66 29 128 25" fill="none" stroke="#8A5A00" strokeWidth={1.8} strokeLinecap="round" />
      <path d="M 4 9 Q 1 17 4 25 M 128 9 Q 131 17 128 25" fill="none" stroke="#8A5A00" strokeWidth={1.4} strokeDasharray="3 3" />
      {filled
        ? [16, 34, 52, 70, 88, 106, 120].map((x, i) => (
            <g key={x} transform={`translate(${x} ${i % 2 ? 19 : 15})`}>
              <circle r={4.6} fill="#2EA8E6" stroke="#FFFFFF" strokeWidth={1} />
              <line x1={-2.2} x2={2.2} y1={0} y2={0} stroke="#0B2A3A" strokeWidth={1.4} strokeLinecap="round" />
            </g>
          ))
        : null}
    </svg>
  );
}

/**
 * Battery lamp candidate: Student Ohmie as a bench bet note (Darren 1C). The chip is driven by the bench only; with no
 * bet (Card 7) the note is neutral: no chip, no sketch, no reaction until the solve. On Cards 1 and 2 it carries the
 * empty-cord guess (l1.c1.studentBet) beside the sketch.
 */
function StudentNote({ bet, solved = false, text }: { bet: StudentBet | null; solved?: boolean; text?: string }) {
  const encourage = bet ? bet.chip === "untested" : solved;
  // The bet text already opens with "Student Ohmie guesses", so the name label shows only without it (Fable 5.2: one
  // line back at 1024 x 768, no duplicate name).
  const named = !(bet && text);
  return (
    <div className="sio-student-note" data-neutral={bet ? "false" : "true"} data-chip={bet?.chip}>
      <div className="sio-student-row">
        <Portrait who={encourage ? "studentEncourage" : "studentRest"} />
        {named ? <h3 className="sio-student-name">{CHARACTER_NAMES.student}</h3> : null}
        {bet ? (
          <span className="sio-bet-chip" data-state={bet.chip}>
            {betChipLabel(bet.chip)}
          </span>
        ) : null}
      </div>
      {bet && text ? <p className="sio-student-bet">{text}</p> : null}
      {bet?.sketch ? (
        <figure className="sio-sketch">
          <CordSketch filled={bet.sketch === "filled"} />
          <figcaption>{OPENER_COPY.sketchCaption}</figcaption>
        </figure>
      ) : null}
    </div>
  );
}

/** Professor Ohmie's portrait and name, shown only once there is evidence to explain (Darren item 622). */
function ProfessorTag() {
  return (
    <span className="sio-prof-tag">
      <Portrait who="professor" />
      <span className="sio-prof-name">{CHARACTER_NAMES.professor}</span>
    </span>
  );
}

/** Battery lamp rail sections: Observe frames what to watch; What you saw (with Professor Ohmie) follows the evidence. */
function RailLabel({ label, professor = false }: { label: string; professor?: boolean }) {
  return (
    <div className="sio-rail-head">
      {professor ? <ProfessorTag /> : null}
      <h3 className="sio-rail-label">{label}</h3>
    </div>
  );
}

/**
 * Card 5's two visible side pills (l1.c5.progress.*): each reads "needed" until a powered lit-open-reclose-lit cycle on
 * that side of the bulb counts. Text carries the state (forced colors and screen readers), the fill only repeats it.
 */
function SideProgress({ labels, goal }: { labels: SideProgressLabels; goal: GoalProgress }) {
  const { plus, minus } = sideCycles(goal);
  return (
    <ul className="sio-side-progress" aria-label="Gap tests">
      <li data-state={plus ? "counted" : "needed"}>{plus ? labels.plusCounted : labels.plusNeeded}</li>
      <li data-state={minus ? "counted" : "needed"}>{minus ? labels.minusCounted : labels.minusNeeded}</li>
    </ul>
  );
}

/** A small drawn arrow for the battery lamp prompt (Darren item 622: crisp SVG, not a text glyph). */
function PromptArrow() {
  return (
    <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true" className="sio-prompt-arrow">
      <path d="M2 7h9M7.5 3.5 11 7l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CardHeader({
  mode,
  position,
  headingRef,
}: {
  mode: string;
  position: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  // A short heading ("Explore · Card 2 of 8"); the teaching text follows in a paragraph (Darren 1D).
  return (
    <h2 className="sio-card-meta" ref={headingRef} tabIndex={-1}>
      <span className="sio-mode">{mode}</span>
      <span className="sr-only"> · </span>
      <span className="sio-position">{position}</span>
    </h2>
  );
}

function Prompt({ text, done, drawnArrow = false }: { text: string; done: boolean; drawnArrow?: boolean }) {
  return (
    <p className="sio-prompt" id={PROMPT_ID} data-done={done ? "true" : "false"}>
      <span aria-hidden="true" className="sio-prompt-mark">
        {done ? "✓" : drawnArrow ? <PromptArrow /> : "→"}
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
  copy,
  headingRef,
  onHelp,
  onReset,
  footer,
  character,
  drawnArrow = false,
}: {
  heading: string;
  text: string;
  prompt: string;
  attempt: FaultAttempt;
  bench: BenchState;
  copy: UnaidedCheckCopy;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onHelp: () => void;
  onReset: () => void;
  footer?: React.ReactNode;
  character?: React.ReactNode;
  drawnArrow?: boolean;
}) {
  const hint = attempt.helpOpen ? hintFor(bench, copy) : null;
  const solved = solvedLine(attempt, copy);
  return (
    <>
      <CardHeader mode="Check" position={heading} headingRef={headingRef} />
      {character}
      <p className="sio-card-text">{text}</p>
      <Prompt text={prompt} done={attempt.solved} drawnArrow={drawnArrow} />
      {solved ? (
        <p className="sio-feedback" data-tone={attempt.solvedAssisted ? "warn" : "ok"}>
          {solved}
        </p>
      ) : (
        <p className="sio-observation">{neutralLine(attempt, copy)}</p>
      )}
      {hint ? (
        <p className="sio-feedback" data-tone="hint">
          {hint}
        </p>
      ) : null}
      {!attempt.solved ? (
        <div className="sio-help-row">
          <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onHelp} aria-expanded={attempt.helpOpen}>
            {copy.showHintLabel}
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
  variant: InstantLoopVariant;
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
  copy: UnaidedCheckCopy;
  onHelp: () => void;
  onReset: () => void;
  onReplayFresh: () => void;
  completion: RunResult | null;
  best: RunResult | null;
  nextOpen: boolean;
  nextHref: string;
  /** Desktop Section 1 title of the next lesson; replaces the script's up-next title and continue label. */
  nextTitle: string | null;
  nextTeaser: string | null;
  onReplayLesson: () => void;
}

function CardBody(props: CardBodyProps) {
  const { card, variant, cardIndex, total, headingRef, goal, goalDone, engineering, bench } = props;
  const lamp = variant === "lamp";
  const position = `Card ${cardIndex + 1} of ${total}`;
  const nudge = cardNudge(card, goal, bench);

  if (card.kind === "action") {
    const caveat = cardCaveat(card, goal);
    const engineeringLine =
      goalDone && engineering && card.engineeringCarried ? (
        // Battery lamp Card 2: its own line plus l1.c1.eng, held back from Card 1 until off then on (Leo msg_4fed8ddd9755).
        <div className="sio-engineering">
          <span className="sio-engineering-label">Engineering depth</span>
          {card.engineering ? <p className="sio-engineering-line">{card.engineering}</p> : null}
          <p className="sio-engineering-line">{card.engineeringCarried}</p>
        </div>
      ) : goalDone && engineering && card.engineering ? (
        <p className="sio-engineering">
          <span className="sio-engineering-label">Engineering depth</span>
          {card.engineering}
        </p>
      ) : null;
    const guidance = (
      <>
        <Prompt text={card.prompt} done={goalDone} drawnArrow={lamp} />
        {card.sideProgress && goal ? <SideProgress labels={card.sideProgress} goal={goal} /> : null}
        {nudge ? (
          <p className="sio-feedback" data-tone="hint">
            {nudge}
          </p>
        ) : null}
        {caveat ? <p className="sio-caveat">{caveat}</p> : null}
      </>
    );

    if (lamp && card.id === "switch-on") {
      // Battery lamp Card 1 (Darren item 622, Luigi msg_1fa707d085f6): before the press only the header, the text, the
      // prompt and a locked Continue, no portraits. After it the prompt folds away, the text steps back, and Student
      // Ohmie's untested bet then Professor Ohmie's bridge appear after a calm lit hold (staggered; opacity only under
      // reduced motion). Nothing here explains the light: no Engineering line on this card.
      const bet = studentBet(card, goal);
      return (
        <>
          <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
          <p className="sio-card-text" data-opener="true" data-demoted={goalDone ? "true" : "false"}>
            {card.text}
          </p>
          <div className="sio-collapse" data-collapsed={goalDone ? "true" : "false"} aria-hidden={goalDone || undefined}>
            <div>{guidance}</div>
          </div>
          {goalDone && bet ? (
            <>
              <div className="sio-reveal" style={{ ["--sio-reveal-delay" as string]: "850ms" }}>
                <StudentNote bet={bet} text={OPENER_COPY.c1StudentBet} />
              </div>
              <section className="sio-prof-block sio-reveal" style={{ ["--sio-reveal-delay" as string]: "970ms" }}>
                <div className="sio-prof-head">
                  <Portrait who="professor" />
                  <h3 className="sio-prof-h">{CHARACTER_NAMES.professor}</h3>
                </div>
                <p className="sio-bridge">{card.actionFeedback}</p>
              </section>
            </>
          ) : null}
        </>
      );
    }

    if (lamp) {
      // Battery lamp candidate: Student's bet note on Card 2, Professor's Observe / What you saw split. Professor Ohmie
      // appears only with the evidence (What you saw), never on Observe.
      const bet = studentBet(card, goal);
      return (
        <>
          <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
          {bet ? <StudentNote bet={bet} text={OPENER_COPY.c1StudentBet} /> : null}
          <section className="sio-observe">
            <RailLabel label={OPENER_COPY.railObserve} />
            <p className="sio-card-text">{card.text}</p>
            {guidance}
          </section>
          {goalDone ? (
            <section className="sio-result">
              <RailLabel label={OPENER_COPY.railResult} professor={card.showCharacter} />
              <p className="sio-feedback" data-tone="ok">
                {card.actionFeedback}
              </p>
              {engineeringLine}
            </section>
          ) : null}
        </>
      );
    }

    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
        <p className="sio-card-text">{card.text}</p>
        <CharacterStrip card={card} mood={goalDone ? "thumbsup" : "idle"} />
        {guidance}
        {goalDone ? (
          <p className="sio-feedback" data-tone="ok">
            {card.actionFeedback}
          </p>
        ) : null}
        {engineeringLine}
      </>
    );
  }

  if (card.kind === "predict") {
    const { picked, predictSolved, onPick } = props;
    const pickedOption = picked !== null ? card.options[picked] : null;
    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
        <p className="sio-card-text">{card.stem}</p>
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
                {/* Visible result words (Astra P1, l1.c4.badge.*): the state survives forced colors, not only the tint. */}
                {state !== "idle" ? (
                  <span className="sio-option-badge" data-tone={state === "right" ? "ok" : "bad"}>
                    <span className="sr-only">, </span>
                    {state === "right" ? card.badge.correct : card.badge.retry}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {pickedOption ? (
          <p className="sio-feedback" data-tone={pickedOption.correct ? "ok" : "bad"}>
            {pickedOption.feedback}
          </p>
        ) : null}
        {/* Stays mounted while Continue is locked so its aria-describedby never dangles (Astra P1, l1.c4.lockedRetry). */}
        {!predictSolved ? (
          <p className="sio-observation" id={PROMPT_ID}>
            {picked === null ? card.lockedNote : card.lockedRetry}
          </p>
        ) : null}
      </>
    );
  }

  if (card.kind === "fault" && card.guided) {
    const character = lamp ? (
      <StudentNote bet={studentBet(card, goal)} />
    ) : (
      <CharacterStrip card={card} mood={goalDone ? "thumbsup" : "idle"} />
    );
    return (
      <>
        <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
        {lamp ? character : null}
        <p className="sio-card-text">{card.text}</p>
        {lamp ? null : character}
        <Prompt text={card.prompt} done={goalDone} drawnArrow={lamp} />
        {goalDone ? (
          <p className="sio-feedback" data-tone="ok">
            {card.success}
          </p>
        ) : nudge ? (
          <p className="sio-feedback" data-tone="hint">
            {nudge}
          </p>
        ) : null}
      </>
    );
  }

  if (card.kind === "fault") {
    const { attempt, copy, onHelp, onReset, onReplayFresh } = props;
    if (!attempt) return null;
    // Unaided check: Student stays neutral (no bet, no reaction) until the solve; Professor does not appear.
    const mood: OhmieMood = attempt.solved ? "thumbsup" : "idle";
    return (
      <FaultCheckBody
        heading={position}
        text={card.text}
        prompt={card.prompt}
        attempt={attempt}
        bench={bench}
        copy={copy}
        headingRef={headingRef}
        onHelp={onHelp}
        onReset={onReset}
        character={lamp ? <StudentNote bet={null} solved={attempt.solved} /> : <CharacterStrip card={card} mood={mood} />}
        drawnArrow={lamp}
        footer={
          attempt.solved && attempt.solvedAssisted ? (
            <div className="sio-actions">
              <button type="button" className="sio-btn sio-btn-quiet" onClick={onReplayFresh}>
                {copy.replayUnaidedLabel}
              </button>
            </div>
          ) : null
        }
      />
    );
  }

  // Recap
  const { completion, best, nextOpen, nextHref, nextTitle, nextTeaser, onReplayFresh, onReplayLesson } = props;
  const nextLabel = nextTitle ? `Continue: ${nextTitle}` : card.nextLabel;
  const result = recapResultLines(completion, best);
  return (
    <>
      <CardHeader mode={card.mode} position={position} headingRef={headingRef} />
      {lamp ? <ProfessorTag /> : null}
      <p className="sio-card-text">{card.text}</p>
      {lamp ? null : <CharacterStrip card={card} mood="celebrate" />}
      {result.thisRun ? (
        <div className="sio-results">
          <p className="sio-complete">{result.thisRun}</p>
          {result.best ? <p className="sio-best">{result.best}</p> : null}
        </div>
      ) : null}
      <div className="sio-upnext">
        <span className="sio-upnext-label">Up next</span>
        <span className="sio-upnext-title">{nextTitle ?? card.upNextTitle}</span>
        <span className="sio-upnext-text">{nextTeaser ?? card.upNext}</span>
      </div>
      <div className="sio-actions sio-actions-stack">
        {nextOpen ? (
          <Link href={nextHref} className="sio-btn sio-btn-leaf no-underline">
            {nextLabel}
          </Link>
        ) : (
          <button type="button" className="sio-btn sio-btn-leaf" aria-disabled="true">
            {nextLabel} · Coming soon
          </button>
        )}
        <button type="button" className="sio-btn sio-btn-primary" onClick={onReplayFresh}>
          {card.replayLabel}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" onClick={onReplayLesson}>
          {card.replayLessonLabel}
        </button>
      </div>
    </>
  );
}

export default SwitchItOnLesson;
