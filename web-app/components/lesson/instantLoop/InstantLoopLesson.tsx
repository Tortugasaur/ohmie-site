"use client";

// Instant Loop v4: the private eight-card desktop lesson on /qa/instant-loop (item 564, Luigi approval Dec 21).
// Sheets A v4.2, B v4.4 and C v4.3 with Leo's v4.1 contract. Card 1 lights the fort; Continue magnifies the same lamp
// (switch state kept) into Card 2's veiled cutaway. Cards 2-5 run PEOE / POE: predict (and why), lock, observe on the
// bench, then reconcile; either reconcile pick reveals Professor Ohmie, the evidence badges and collapsed depth.
// Cards 6-7 are Diagnose / Check, Card 8 the recap with fresh-fault replay. The QA route saves nothing.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import Link from "next/link";
import type { LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { mayRecordCompletion, reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { noteChange, requestHelp, startAttempt, type FaultAttempt } from "@/lib/lesson/switchItOn/attempt";
import { IL } from "@/lib/lesson/instantLoop/contract";
import {
  CHECK_FAULT,
  GUIDED_FAULT,
  applyAction,
  benchForFault,
  checkFaultFor,
  benchPill,
  markPractice,
  unseenCompound,
  clipStateLine,
  dealFault,
  driftLevel,
  isLit,
  lampGlow,
  isRestored,
  makeBench,
  openClips,
  readoutLive,
  readoutVisual,
  sliderValueText,
  supplyPill,
  type Bench,
  type BenchAction,
  type ClipId,
  type FaultSetup,
} from "@/lib/lesson/instantLoop/bench";
import {
  ASSISTED_XP,
  C3_NUDGE_TEXT,
  C5_NUDGE_TEXT,
  CARDS,
  CARRIED,
  CHARACTER,
  FRESH_DISCOVERY,
  FRESH_GUIDED,
  PRACTICE_RUN,
  UNAIDED_XP,
  VERDICT_TEXT,
  bestOf,
  c2ObserveCopy,
  c3DoneLive,
  c3Nudge,
  c5Nudge,
  canCommit,
  commit,
  earnsMastery,
  faultIntro,
  guidedLine,
  hintFor,
  lockLine,
  markObserved,
  phaseOf,
  pickPredict,
  pickReconcile,
  pickWhy,
  reconcileRows,
  replayLabel,
  resultLines,
  sideCycles,
  solvedText,
  startObserve,
  trackGuided,
  trackObserve,
  verdict,
  type Discovery,
  type DiscoveryCard,
  type DiscoveryId,
  type Guided,
  type LessonCard,
  type Observe,
  type Phase,
  type RunResult,
} from "@/lib/lesson/instantLoop/lesson";
import { nextDesktopEntry } from "@/lib/readiness/desktopChapter1";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { FortScene } from "./FortScene";
import { LampCutaway } from "./LampCutaway";
import { StripGlyph } from "./parts";
import { SupplyBench } from "./SupplyBench";

const isClipId = (id: ClipId | null): id is ClipId => id !== null;

const SOUNDS = {
  switch: "ff_mode.wav",
  switchDark: "ff_probe_dead.wav",
  clipOn: "ff_fix.wav",
  clipOff: "ff_open.wav",
  look: "ff_look.wav",
  fixed: "ff_found.wav",
  right: "answer_right.wav",
} as const;

const PORTRAIT = {
  student: "/lesson/instant-loop/student-ohmie-rest-72.png",
  professor: "/lesson/instant-loop/professor-ohmie-72.png",
} as const;

const ZOOM_MS = 460;
/** Card 4 slow-motion timeline (ms after the switch closes): drift starts at once, the filament heats, then glow. */
const C4_HEAT_AT = 2200;
const C4_GLOW_AT = 3200;

type C4Phase = "off" | "drift" | "heating" | "glow";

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

function setupFor(card: LessonCard, current: Bench): Bench {
  switch (card.id) {
    case "c1":
      return makeBench({ switchClosed: false, pct: 100 });
    case "c2":
      return makeBench({ switchClosed: current.switchClosed, pct: 100 });
    case "c3":
      return makeBench({ switchClosed: current.switchClosed, pct: 50 });
    case "c4":
      return makeBench({ switchClosed: false, pct: 100 });
    case "c5":
      return makeBench({ switchClosed: true, pct: 100 });
    case "c6":
      return benchForFault(GUIDED_FAULT);
    case "c7":
      return benchForFault(CHECK_FAULT);
    case "c8":
    default:
      return makeBench({ switchClosed: true, pct: 100 });
  }
}

export function InstantLoopLesson({ course }: Pick<LessonRunnerProps, "course">) {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useReducedMotion();

  const [cardIndex, setCardIndex] = useState(0);
  const [bench, setBench] = useState<Bench>(() => setupFor(CARDS[0], makeBench()));
  const [c1Lit, setC1Lit] = useState(false);
  const [disc, setDisc] = useState<Discovery>(FRESH_DISCOVERY);
  const [observe, setObserve] = useState<Observe | null>(null);
  const [c4Phase, setC4Phase] = useState<C4Phase>("off");
  const [c4Run, setC4Run] = useState(0);
  const [guided, setGuided] = useState<Guided>(FRESH_GUIDED);
  const [attempt, setAttempt] = useState<FaultAttempt<FaultSetup> | null>(null);
  // Same-tick safety: onAction chains off the latest values, so two actions before a render (a double click, Home then
  // End) both count. Render resets it to the committed state.
  const latest = useRef({ bench, observe, guided, attempt });
  latest.current = { bench, observe, guided, attempt };
  const [card7Solved, setCard7Solved] = useState(false);
  const [mastery, setMastery] = useState(false);
  const [replay, setReplay] = useState<{ active: boolean; previous: FaultSetup | null; count: number }>({ active: false, previous: null, count: 0 });
  const [completion, setCompletion] = useState<RunResult | null>(null);
  const [best, setBest] = useState<RunResult | null>(null);
  const [live, setLive] = useState("");
  const [paused, setPaused] = useState(false);
  const [depthOpen, setDepthOpen] = useState(false);
  // Rail scroll cue: a bottom fade while more of the card is below the fold (Fable V3/V4, Astra P2 short height).
  const railRef = useRef<HTMLDivElement | null>(null);
  const [railMore, setRailMore] = useState(false);
  const [zooming, setZooming] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [entryCaption, setEntryCaption] = useState<string | null>(null);

  const attemptId = useRef(1);
  /** Compound clips dealt this session (Card 7 and replays); Replay lesson keeps it so a remembered fix is never re-dealt. */
  const dealtCompound = useRef<FaultSetup["openClip"][]>([]);
  const card7Setup = useRef<FaultSetup | null>(null);
  const skipped = useRef(false);
  const sessionBest = useRef<RunResult | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  /** Card entry and a fresh deal move focus to the heading in the same commit (layout effect), not a frame later. */
  const focusHeading = useRef(false);
  const observeRef = useRef<HTMLParagraphElement | null>(null);
  const c4Elapsed = useRef(0);
  const zoomTimer = useRef<number | null>(null);

  const card = CARDS[cardIndex];
  const discovery: DiscoveryCard | null = card.kind === "discovery" ? card : null;
  const phase: Phase | null = discovery ? phaseOf(disc) : null;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReviewMode(reviewSkipAllowed({ qa: true, previewBuild: isPreviewBuild(), reviewParam: params.get("review") }));
    return () => {
      if (zoomTimer.current) window.clearTimeout(zoomTimer.current);
    };
  }, []);

  const sound = useCallback((file: string) => playSoundFile(file, 0.6), []);

  // ── Card 4 timeline: paused with the electrons. Reduced motion holds the static dark drift frame until the learner
  // presses Show filament glow (Sheet C C8: both states are seen before Reconcile). ─────────────────────────────────
  useEffect(() => {
    if (card.id !== "c4" || c4Phase === "off" || c4Phase === "glow") return;
    if (reduced || paused) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      c4Elapsed.current += now - last;
      last = now;
      const t = c4Elapsed.current;
      setC4Phase(t >= C4_GLOW_AT ? "glow" : t >= C4_HEAT_AT ? "heating" : "drift");
    }, 80);
    return () => window.clearInterval(timer);
  }, [c4Phase, card.id, paused, reduced]);

  // Card 4 observe completes when glow follows the drift (the learner saw all three steps).
  useEffect(() => {
    if (card.id === "c4" && c4Phase === "glow" && disc.committed && !disc.observed) {
      setDisc((d) => markObserved(d));
      setObserve((o) => (o ? { ...o, done: true } : o));
    }
  }, [c4Phase, card.id, disc.committed, disc.observed]);

  // Card 4 live feedback follows the strip as each step is reached; the result line waits for the glow.
  useEffect(() => {
    if (card.id !== "c4" || !disc.committed) return;
    // Step 2 stays the announced step through drift and heating; Step 3 (visible glow) only once the bulb glows, the
    // same moment the strip marks it current (Leo r2).
    if (c4Phase === "drift") setLive(`${IL["l1.c4.stripT1Title"]}. ${IL["l1.c4.stripT1Body"]}.`);
    else if (c4Phase === "glow") setLive(`${IL["l1.c4.stripT2Title"]}. ${IL["l1.c4.liveDone"]}`);
  }, [c4Phase, card.id, disc.committed]);

  // ── Card entry ─────────────────────────────────────────────────────────────────
  const enterCard = useCallback(
    (index: number, current: Bench, liveText?: string) => {
      const next = CARDS[index];
      let nextBench = setupFor(next, current);
      let practiceEntry: string | null = null;
      setCardIndex(index);
      setDisc(FRESH_DISCOVERY);
      setObserve(null);
      setDepthOpen(false);
      setGuided(FRESH_GUIDED);
      setC4Phase("off");
      c4Elapsed.current = 0;
      setReplay((r) => ({ ...r, active: false }));
      setZooming(false);
      if (next.id === "c7") {
        const reuse = attempt && !attempt.solved && card7Setup.current !== null && attempt.setup === card7Setup.current;
        const keep = reuse ? attempt : startAttempt(checkFaultFor(dealtCompound.current.filter(isClipId)), attemptId.current++);
        practiceEntry = keep.setup.practiceOnly ? faultIntro(keep.setup, IL["l1.c7.text"]) : null;
        if (!reuse) {
          card7Setup.current = keep.setup;
          dealtCompound.current = [...dealtCompound.current, keep.setup.openClip];
        }
        setAttempt({ ...keep, touched: false });
        nextBench = benchForFault(keep.setup);
      }
      setBench(nextBench);
      let entry: string | null = null;
      if (next.id === "c2") entry = nextBench.switchClosed ? IL["l1.c2.entryVeiledOn"] : IL["l1.c2.entryVeiledOff"];
      setEntryCaption(entry);
      const entryLive =
        next.id === "c2"
          ? entry
          : next.id === "c3"
            ? nextBench.switchClosed
              ? IL["l1.c3.entryOn"]
              : IL["l1.c3.entryOff"]
            : next.id === "c4"
              ? IL["l1.c4.entryOff"]
              : next.id === "c5"
                ? IL["l1.c5.entryLit"]
                : next.id === "c7"
                  ? [practiceEntry, IL["l1.c7.neutralInitial"]].filter(Boolean).join(" ")
                  : null;
      setLive(liveText ?? entryLive ?? "");
      focusHeading.current = true;
    },
    [attempt],
  );

  // ── Completion (QA: this session only, nothing stored) ─────────────────────────────
  const recordCompletion = useCallback(
    (unaided: boolean): { thisRun: RunResult; best: RunResult | null } | null => {
      if (completion) return { thisRun: completion, best };
      if (!mayRecordCompletion({ checkPassed: card7Solved, skipped: skipped.current })) return null;
      // This run's Card 7 repeated an exhausted compound setup: practice only, no XP, earlier best kept (Leo r2).
      if (card7Setup.current?.practiceOnly && !unaided) {
        setCompletion(PRACTICE_RUN);
        return { thisRun: PRACTICE_RUN, best: sessionBest.current };
      }
      const result: RunResult = { xp: unaided ? UNAIDED_XP : ASSISTED_XP, unaided };
      setCompletion(result);
      playSfx("complete");
      const stored = bestOf(sessionBest.current, result);
      sessionBest.current = stored;
      setBest(stored);
      return { thisRun: result, best: stored };
    },
    [best, card7Solved, completion],
  );

  const upgradeCompletion = useCallback(() => {
    setCompletion((c) => {
      if (!c || c.unaided || c.practice) return c;
      const upgraded: RunResult = { xp: UNAIDED_XP, unaided: true };
      sessionBest.current = bestOf(sessionBest.current, upgraded);
      setBest(sessionBest.current);
      return upgraded;
    });
  }, []);

  const recapLive = (result: { thisRun: RunResult; best: RunResult | null } | null) => {
    const lines = resultLines(result?.thisRun ?? null, result?.best ?? null);
    return [skipped.current ? IL["l1.c8.textSkipped"] : IL["l1.c8.text"], lines.thisRun, lines.best].filter(Boolean).join(" ");
  };

  const goNext = useCallback(() => {
    const nextIndex = cardIndex + 1;
    if (nextIndex >= CARDS.length) return;
    if (card.id === "c1" && !reduced) {
      // Continue magnifies the fort lamp, switch state kept, into Card 2's cutaway.
      setZooming(true);
      zoomTimer.current = window.setTimeout(() => enterCard(1, bench), ZOOM_MS);
      return;
    }
    const text = CARDS[nextIndex].kind === "recap" ? recapLive(recordCompletion(mastery)) : undefined;
    enterCard(nextIndex, bench, text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, card.id, cardIndex, enterCard, mastery, recordCompletion, reduced]);

  const skipPage = useCallback(() => {
    skipped.current = true;
    if (zooming) return;
    const nextIndex = cardIndex + 1;
    if (nextIndex >= CARDS.length) return;
    enterCard(nextIndex, bench, CARDS[nextIndex].kind === "recap" ? recapLive(recordCompletion(mastery)) : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, cardIndex, enterCard, mastery, recordCompletion, zooming]);

  // ── Replay ───────────────────────────────────────────────────────────────────
  const dealFresh = useCallback(() => {
    const previous = replay.previous ?? attempt?.setup ?? null;
    const dealt = dealtCompound.current;
    const setup = markPractice(dealFault(previous, Math.random, { mastery: !mastery, avoid: dealt.filter(isClipId) }), dealt, mastery);
    if (setup.variant === "compound") dealtCompound.current = [...dealt, setup.openClip];
    const fresh = startAttempt(setup, attemptId.current++);
    latest.current = { ...latest.current, attempt: fresh, bench: benchForFault(setup) };
    setAttempt(fresh);
    setBench(benchForFault(setup));
    setReplay({ active: true, previous: setup, count: replay.count + 1 });
    setLive(`${faultIntro(setup, IL["l1.replay.text"])} ${IL["l1.c7.neutralInitial"]}`);
    focusHeading.current = true;
  }, [attempt, mastery, replay.count, replay.previous]);

  const leaveReplay = useCallback(() => {
    const recapIndex = CARDS.findIndex((c) => c.kind === "recap");
    enterCard(recapIndex, bench, recapLive(recordCompletion(mastery)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, enterCard, mastery, recordCompletion]);

  const replayLesson = useCallback(() => {
    setAttempt(null);
    setCard7Solved(false);
    setMastery(false);
    setCompletion(null);
    setC1Lit(false);
    setReplay({ active: false, previous: null, count: 0 });
    skipped.current = false;
    enterCard(0, makeBench());
  }, [enterCard]);

  // ── Bench lock ─────────────────────────────────────────────────────────────────
  const unaided = replay.active || card.id === "c7";
  const locked =
    (discovery !== null && phase === "predict") ||
    (unaided && Boolean(attempt?.solved)) ||
    (!replay.active && card.id === "c6" && guided.done) ||
    (!replay.active && card.id === "c8") ||
    zooming;

  // ── Bench actions ──────────────────────────────────────────────────────────────
  const onAction = useCallback(
    (action: BenchAction) => {
      if (locked) return;
      // Locks read the latest state, not the render: a solve and a second edit in the same tick must leave the solved
      // lamp lit and locked (Neon blocker 2).
      if (unaided && latest.current.attempt?.solved) return;
      if (!replay.active && card.id === "c6" && latest.current.guided.done) return;
      const { bench: before, observe, guided, attempt } = latest.current;
      const after = applyAction(before, action);
      latest.current = { ...latest.current, bench: after };
      const parts: string[] = [];
      if (action.type === "toggleSwitch") sound(after.switchClosed && !isLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
      else if (action.type === "toggleClip") sound(after.clips[action.id] ? SOUNDS.clipOn : SOUNDS.clipOff);
      else if (action.type === "checkSupply") sound(SOUNDS.look);

      if (action.type === "toggleClip") parts.push(clipStateLine(action.id, after.clips[action.id]));
      if (action.type === "checkSupply") parts.push(readoutLive(after));

      // Card 1: the light goes on (and off); the bet and bridge appear in the rail once lit.
      if (card.id === "c1" && action.type === "toggleSwitch") {
        setBench(after);
        if (after.switchClosed) setC1Lit(true);
        setLive(after.switchClosed ? IL["l1.c1.liveLit"] : IL["l1.c1.liveOff"]);
        return;
      }

      if (unaided && attempt) {
        const nextAttempt = noteChange(attempt, isRestored(after));
        latest.current.attempt = nextAttempt;
        if (nextAttempt.solved && !attempt.solved) {
          sound(SOUNDS.fixed);
          parts.push(solvedText(nextAttempt.setup, nextAttempt.solvedAssisted));
          if (earnsMastery(nextAttempt)) {
            setMastery(true);
            upgradeCompletion();
          }
          if (!replay.active) setCard7Solved(true);
        } else if (!nextAttempt.solved && action.type !== "checkSupply" && !isLit(after)) {
          parts.push(IL["l1.c7.neutralAfterChange"]);
        }
        setAttempt(nextAttempt);
        setBench(after);
        setLive(parts.join(" "));
        return;
      }

      if (card.id === "c6") {
        const next = trackGuided(guided, after, action);
        latest.current.guided = next;
        const lineBefore = guidedLine(guided, before);
        const lineAfter = guidedLine(next, after);
        if (next.done && !guided.done) sound(SOUNDS.fixed);
        if (lineAfter && lineAfter !== lineBefore) parts.push(lineAfter);
        setGuided(next);
        setBench(after);
        setLive(parts.join(" "));
        return;
      }

      if (discovery && observe && phase === "observe") {
        const id = discovery.id as DiscoveryId;
        if (id === "c4") {
          if (action.type === "toggleSwitch") {
            c4Elapsed.current = 0;
            setC4Run((n) => n + 1);
            setC4Phase(after.switchClosed ? "drift" : "off");
          }
          setBench(after);
          setLive(parts.join(" "));
          return;
        }
        const next = trackObserve(id, observe, before, after, action);
        latest.current.observe = next;
        if (id === "c2" && action.type === "toggleSwitch") parts.push(after.switchClosed ? IL["l1.c2.liveLit"] : IL["l1.c2.liveOff"]);
        if (next.done && !observe.done) {
          setDisc((d) => markObserved(d));
          if (id === "c2") parts.push(IL["l1.c2.liveDidNotHold"]);
          if (id === "c3") {
            parts.length = 0;
            parts.push(c3DoneLive(before, after, action));
          }
          if (id === "c5") {
            parts.length = 0;
            parts.push(CARRIED.c5LiveDone);
          }
        } else if (id === "c3") {
          const a = c3Nudge(observe, before);
          const b = c3Nudge(next, after);
          if (b && b !== a) parts.push(C3_NUDGE_TEXT[b]);
        } else if (id === "c5") {
          const was = sideCycles(observe);
          const now = sideCycles(next);
          // The side pill labels carry no final stop; end them so the live line reads as separate sentences.
          if (now.plus && !was.plus) parts.push(`${IL["l1.c5.sideProgress.plusCounted"]}.`);
          if (now.minus && !was.minus) parts.push(`${IL["l1.c5.sideProgress.minusCounted"]}.`);
          const a = c5Nudge(observe, before);
          const b = c5Nudge(next, after);
          if (b && b !== a) parts.push(C5_NUDGE_TEXT[b]);
        }
        setObserve(next);
        setBench(after);
        setLive(parts.join(" "));
        return;
      }

      // After a discovery card is complete the bench stays live (Sheet A Row 4: evidence stays latched).
      if (discovery && card.id === "c2" && action.type === "toggleSwitch") parts.push(after.switchClosed ? IL["l1.c2.liveLit"] : IL["l1.c2.liveOff"]);
      if (discovery && card.id === "c4" && action.type === "toggleSwitch") {
        c4Elapsed.current = 0;
        setC4Run((n) => n + 1);
        setC4Phase(after.switchClosed ? "drift" : "off");
      }
      setBench(after);
      setLive(parts.join(" "));
    },
    [attempt, bench, card.id, discovery, guided, locked, observe, phase, reduced, replay.active, sound, unaided, upgradeCompletion],
  );

  /** Lock moves focus to the Observe text in the same commit (layout effect), so a fast next key never loses focus. */
  const focusObserve = useRef(false);
  const onCommit = useCallback(() => {
    if (!discovery || !canCommit(discovery, disc)) return;
    const next = commit(discovery, disc);
    setDisc(next);
    setObserve(startObserve(discovery.id, bench));
    setEntryCaption(null);
    setLive("");
    focusObserve.current = true;
  }, [bench, disc, discovery]);
  /** A reconcile pick removes the focused option, so focus lands on the revealed summary (depth toggle comes next). */
  const focusSummary = useRef(false);
  /** Reduced motion, Card 4: Show filament glow ends the static drift frame; the button goes, so focus moves to the
   * evidence summary in the same commit (Reconcile options follow it in Tab order). */
  const onShowGlow = useCallback(() => {
    setC4Phase("glow");
    if (disc.committed && !disc.observed) {
      setDisc((d) => markObserved(d));
      setObserve((o) => (o ? { ...o, done: true } : o));
    }
    focusSummary.current = true;
  }, [disc.committed, disc.observed]);
  /** Card 4 animated: Replay turn-on replays Step 2 to first glow from a fresh marker at A; the Observe and Reconcile
   * latches are untouched (Leo r2). */
  const onReplayGlow = useCallback(() => {
    c4Elapsed.current = 0;
    setC4Run((n) => n + 1);
    setC4Phase("drift");
  }, []);
  useLayoutEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    headingRef.current?.focus();
  });
  useLayoutEffect(() => {
    if (!focusSummary.current) return;
    focusSummary.current = false;
    document.querySelector<HTMLElement>(".il-card .il-summary")?.focus();
  });
  useLayoutEffect(() => {
    if (!focusObserve.current || !observeRef.current) return;
    focusObserve.current = false;
    observeRef.current.focus();
  });

  const onReconcile = useCallback(
    (index: number) => {
      if (!discovery || phase !== "reconcile") return;
      setDisc(pickReconcile(disc, index));
      const fits = index === discovery.reconcile.correct;
      if (fits) sound(SOUNDS.right);
      setLive(`${fits ? IL["l1.peoe.badgeFits"] : IL["l1.peoe.badgeCheck"]}. ${CHARACTER.professor}: ${discovery.explain}`);
      focusSummary.current = true;
    },
    [disc, discovery, phase, sound],
  );

  /** Help records on the latest attempt at once, so a bench action in the same tick keeps it assisted (Neon blocker 3). */
  const onHelp = useCallback(() => {
    const current = latest.current.attempt;
    if (!current || current.solved) return;
    const next = requestHelp(current);
    latest.current.attempt = next;
    setAttempt(next);
    setLive(hintFor(latest.current.bench) ?? "");
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const check = () => setRailMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      el.removeEventListener("scroll", check);
      ro.disconnect();
      mo.disconnect();
    };
  }, [card.id, replay.active, replay.count]);

  // Opening Engineering depth scrolls its text into view inside the rail (Fable V3: it opened below the fold).
  useLayoutEffect(() => {
    if (!depthOpen) return;
    railRef.current?.querySelector<HTMLElement>(".il-depth-text")?.scrollIntoView({ block: "nearest" });
  }, [depthOpen]);

  // ── Derived view state ─────────────────────────────────────────────────────────
  const c4Drifting = card.id === "c4" && c4Phase !== "off";
  /** Card 4 animated: the whole comparison (electrons, ringed marker, ghost, leader) freezes at first glow (Leo r2), so
   * a long Reconcile dwell never walks the marker along the 3 m wire. Replay turn-on runs it again. */
  const c4Frozen = card.id === "c4" && !replay.active && c4Phase === "glow" && !reduced;
  /** Card 8 recap: the bench is a still picture, so its stage and slider leave the Tab order; Pause stays operable. */
  const benchInert = card.id === "c8" && !replay.active;
  const glow =
    card.id === "c4" ? (c4Phase === "glow" ? 1 : 0) : lampGlow(bench);
  const drift = card.id === "c4" ? (c4Drifting ? 1 : 0) : driftLevel(bench);
  const lampOn = card.id === "c1" || card.id === "c2" ? bench.switchClosed : glow > 0;

  let pill: string;
  if (card.id === "c1" || card.id === "c2") pill = bench.switchClosed ? IL["l1.c1.statusPillLit"] : IL["l1.c1.statusPillOff"];
  else if (card.id === "c3") pill = supplyPill(bench);
  else if (card.id === "c4") pill = c4Phase === "off" ? IL["l1.c4.statusPillOff"] : c4Phase === "glow" ? IL["l1.c1.statusPillLit"] : IL["l1.c4.statusPillDrift"];
  else if (card.id === "c5") pill = benchPill(bench, { card5: true, card5Relit: (observe?.reclosed.length ?? 0) > 0 || disc.observed });
  else pill = benchPill(bench);

  const electronsShown = card.id !== "c1" && !(card.id === "c2" && phase === "predict");
  const sliderShown = card.id === "c3" || card.id === "c5" || card.id === "c6" || card.id === "c7" || card.id === "c8" || replay.active;
  const sliderLocked = locked;

  const benchLabel =
    card.id === "c4"
      ? `${IL["l1.c4.benchAria"]}. ${IL["l1.c4.fixedSupplyAria"]}. ${IL["l1.c4.segmentAria"]}. ${pill}.`
      : `${IL["l1.bench.supplyBenchAria"]}. ${pill}.`;

  const nextEntry = nextDesktopEntry("instant-loop");
  const nextLesson = useMemo(
    () => course.lessons.find((item) => item.id === nextEntry?.sourceLessonId) ?? null,
    [course.lessons, nextEntry?.sourceLessonId],
  );
  const nextOpen = nextLesson ? isLessonPlayableOnWeb(nextLesson) : false;

  const continueEnabled =
    card.kind === "explore"
      ? c1Lit
      : discovery
        ? phase === "done"
        : card.id === "c6"
          ? guided.done
          : card.id === "c7"
            ? card7Solved
            : false;

  const segments = CARDS.map((c, i) => (i < cardIndex ? "done" : i === cardIndex ? "current" : "todo"));

  // ── Bench pane ─────────────────────────────────────────────────────────────────
  let stage: ReactNode;
  if (card.id === "c1") {
    stage = <FortScene lit={bench.switchClosed} onToggle={() => onAction({ type: "toggleSwitch" })} switchLabel={IL["l1.c1.switchAria"]} zooming={zooming} />;
  } else if (card.id === "c2") {
    stage = (
      <LampCutaway
        on={bench.switchClosed}
        veiled={phase === "predict"}
        locked={locked}
        paused={paused}
        reduced={reduced}
        onToggle={() => onAction({ type: "toggleSwitch" })}
        switchLabel={IL["l1.c1.switchAria"]}
      />
    );
  } else {
    stage = (
      <SupplyBench
        bench={bench}
        kind={card.id === "c4" && !replay.active ? "fixed" : "adjustable"}
        glow={glow}
        heating={card.id === "c4" && c4Phase === "heating"}
        drift={drift}
        clips={!(card.id === "c3" || card.id === "c4") || replay.active}
        locked={locked}
        readoutButton={card.id !== "c3"}
        paused={paused || c4Frozen}
        reduced={reduced}
        inert={benchInert}
        label={benchLabel}
        switchLabel={IL["l1.bench.supplySwitchAria"]}
        onAction={onAction}
        swapGhost={card.id === "c3" && phase === "predict"}
        socketCallout={card.id === "c3" && phase === "predict"}
        card4={card.id === "c4" && !replay.active ? { drifting: c4Drifting, glowing: c4Phase === "glow", markerKey: `c4-${c4Run}` } : null}
        clipCallouts={card.id === "c5" && !replay.active}
        clipLegend={card.id === "c5" && !replay.active && disc.observed && openClips(bench).length === 0}
      />
    );
  }

  const chips: ReactNode[] = [];
  if (discovery && phase === "predict") {
    chips.push(
      <span key="lock" className="il-chip il-chip-lock">
        <span aria-hidden="true">🔒︎ </span>
        {card.id === "c2" || card.id === "c4" ? IL["l1.canvas.lockChipSwitch"] : IL["l1.canvas.lockChipControls"]}
      </span>,
    );
  }
  if (card.id === "c3" && phase !== "predict" && observe) {
    const high = observe.sawHigh;
    const zero = observe.sawZero;
    chips.push(
      <span key="hi" className="il-chip" data-state={high ? "done" : "todo"} aria-label={high ? IL["l1.c3.chipHighTestedAria"] : IL["l1.c3.chipHighNeededAria"]}>
        {high ? IL["l1.c3.chipHighTested"] : IL["l1.c3.chipHighNeeded"]}
      </span>,
      <span key="zero" className="il-chip" data-state={zero ? "done" : "todo"} aria-label={zero ? IL["l1.c3.chipZeroTestedAria"] : IL["l1.c3.chipZeroNeededAria"]}>
        {zero ? IL["l1.c3.chipZeroTested"] : IL["l1.c3.chipZeroNeeded"]}
      </span>,
    );
  }
  if (c4Frozen) {
    chips.push(
      <span key="frozen" className="il-chip il-chip-paused">
        {IL["l1.c4.frozenChip"]}
      </span>,
    );
  } else if (paused && electronsShown && !reduced) {
    chips.push(
      <span key="paused" className="il-chip il-chip-paused">
        {IL["l1.motion.pausedChip"]}
      </span>,
    );
  }

  const sides = card.id === "c5" && phase !== "predict" && observe ? sideCycles(observe) : null;
  // Card 5 side pills appear at Lock; before it an empty pill row (no text) holds their place so the stage keeps one
  // size (Fable D3).
  const sidesReserved = card.id === "c5" && !sides && !replay.active;

  const benchPane = (
    <div
      className={`il-bench ${card.id === "c1" ? "il-bench-dark" : ""}`}
      data-card={card.id}
      data-legend={card.id === "c5" && !replay.active && disc.observed && openClips(bench).length === 0 ? "true" : undefined}
    >
      <div className="il-bench-top">
        <span className="il-pill" data-lit={lampOn ? "true" : "false"}>
          <span className="il-pill-dot" aria-hidden="true" />
          {pill}
        </span>
        <span className="il-chips">{chips}</span>
      </div>
      {sides ? (
        <ul className="il-side-pills" aria-label={IL["l1.c5.observe.prompt"]}>
          <li data-state={sides.minus ? "done" : "todo"}>{sides.minus ? IL["l1.c5.sideProgress.minusCounted"] : IL["l1.c5.sideProgress.minusNeeded"]}</li>
          <li data-state={sides.plus ? "done" : "todo"}>{sides.plus ? IL["l1.c5.sideProgress.plusCounted"] : IL["l1.c5.sideProgress.plusNeeded"]}</li>
        </ul>
      ) : sidesReserved ? (
        <ul className="il-side-pills" data-reserve="true" aria-hidden="true">
          <li>{"\u00a0"}</li>
        </ul>
      ) : null}
      {/* The swap stays true for the whole card, so the banner stays and the stage keeps one size across Lock (Fable D3). */}
      {card.id === "c3" && !replay.active ? <p className="il-banner">{IL["l1.c3.supplySwap"]}</p> : null}
      {stage}
      {card.id === "c4" ? <C4Strip phase={phase ?? "predict"} c4={c4Phase} /> : null}
      {sliderShown ? (
        <SupplySlider
          bench={bench}
          locked={sliderLocked}
          inert={benchInert}
          onSet={(pct) => onAction({ type: "setPct", pct })}
          onStep={(delta) => onAction({ type: "stepPct", delta })}
        />
      ) : null}
      {entryCaption && card.id === "c2" && phase === "predict" ? <p className="il-caption">{entryCaption}</p> : null}
      {electronsShown ? (
        <div className="il-legend-row">
          <p className="il-legend">
            <span className="il-legend-dot" aria-hidden="true">
              −
            </span>
            {drift > 0 ? IL["l1.c2.legendOn"] : IL["l1.c2.legendOff"]}
          </p>
          {/* One button in one place: Pause / Play, or Replay turn-on while Card 4 is frozen at first glow, so focus
              stays on it when it changes. */}
          {!reduced ? (
            c4Frozen ? (
              <button type="button" className="il-pause" aria-label={IL["l1.c4.replayGlowAria"]} onClick={onReplayGlow}>
                <span aria-hidden="true">↻ </span>
                {IL["l1.c4.replayGlowButton"]}
              </button>
            ) : (
              <button type="button" className="il-pause" aria-label={paused ? IL["l1.motion.playLabel"] : IL["l1.motion.pauseLabel"]} onClick={() => setPaused((p) => !p)}>
                <span aria-hidden="true">{paused ? "▶ " : "❚❚ "}</span>
                {paused ? IL["l1.motion.playButtonText"] : IL["l1.motion.pauseButtonText"]}
              </button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const position = `${cardIndex + 1}/${CARDS.length}`;
  const positionLong = `Card ${cardIndex + 1} of ${CARDS.length}`;

  let rail: ReactNode;
  let primary: ReactNode = null;
  const unseen = unseenCompound(dealtCompound.current).length;
  if (replay.active && attempt) {
    rail = (
      <CheckBody
        heading={<Heading headingRef={headingRef} chips={<ModeChip label={IL["l1.runner.modeCheck"]} />} position={position} positionLong={positionLong} />}
        text={faultIntro(attempt.setup, IL["l1.replay.text"])}
        prompt={IL["l1.replay.prompt"]}
        attempt={attempt}
        bench={bench}
        onHelp={onHelp}
      />
    );
    primary = (
      <div className="il-primary il-primary-stack">
        {attempt.solved ? (
          <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
            {replayLabel({ mastery, unseen, promiseFresh: attempt.solvedAssisted })}
          </button>
        ) : null}
        <button type="button" className="sio-btn sio-btn-quiet" onClick={leaveReplay}>
          {IL["l1.runner.continue"]}
        </button>
      </div>
    );
  } else if (card.kind === "explore") {
    rail = (
      <>
        <Heading headingRef={headingRef} chips={<ModeChip label={IL["l1.runner.modeExplore"]} />} position={`Card 1 of ${CARDS.length}`} positionLong={positionLong} />
        {c1Lit ? null : <p className="il-text">{IL["l1.c1.text"]}</p>}
        {c1Lit ? (
          <>
            <StudentGuess chip={CARRIED.betUntested} text={IL["l1.c1.studentBet"]} />
            <Professor text={IL["l1.c1.bridge"]} />
          </>
        ) : (
          <Prompt text={IL["l1.c1.prompt"]} id="il-lock-line" />
        )}
        <p className="il-depth-locked">
          <span aria-hidden="true">🔒︎ </span>
          {IL["l1.depth.lockedC1"]}
        </p>
      </>
    );
  } else if (discovery && phase) {
    rail = (
      <DiscoveryBody
        c4PausedAdvance={card.id === "c4" && !reduced && paused && (c4Phase === "drift" || c4Phase === "heating")}
        c4Running={card.id === "c4" && c4Phase !== "off"}
        c4StaticStep={card.id === "c4" && reduced && c4Phase === "drift" ? onShowGlow : null}
        card={discovery}
        state={disc}
        phase={phase}
        bench={bench}
        observe={observe}
        headingRef={headingRef}
        observeRef={observeRef}
        position={position}
        positionLong={positionLong}
        depthOpen={depthOpen}
        onDepth={() => setDepthOpen((o) => !o)}
        onPredict={(i) => setDisc((d) => pickPredict(d, i))}
        onWhy={(i) => setDisc((d) => pickWhy(d, i))}
        onReconcile={onReconcile}
      />
    );
    if (phase === "predict") {
      const ready = canCommit(discovery, disc);
      primary = (
        <div className="il-primary">
          <button
            type="button"
            className="sio-btn sio-btn-primary"
            aria-disabled={!ready}
            aria-describedby={!ready ? "il-lock-line" : undefined}
            onClick={onCommit}
          >
            {IL["l1.peoe.commitButton"]}
          </button>
          {!ready ? (
            <p className="il-lock-line" id="il-lock-line">
              {lockLine(discovery, phase)}
            </p>
          ) : null}
        </div>
      );
    }
  } else if (card.id === "c6") {
    const line = guidedLine(guided, bench);
    rail = (
      <>
        <Heading headingRef={headingRef} chips={<ModeChip label={IL["l1.runner.modeDiagnose"]} />} position={position} positionLong={positionLong} />
        <p className="il-text">{IL["l1.c6.text"]}</p>
        <Prompt text={CARRIED.c6Prompt} done={guided.done} id="il-lock-line" />
        {line ? (
          <p className="il-feedback" data-tone={guided.done ? "ok" : "hint"}>
            {line}
          </p>
        ) : null}
      </>
    );
  } else if (card.id === "c7" && attempt) {
    rail = (
      <CheckBody
        heading={<Heading headingRef={headingRef} chips={<ModeChip label={IL["l1.runner.modeCheck"]} />} position={position} positionLong={positionLong} />}
        text={faultIntro(attempt.setup, IL["l1.c7.text"])}
        prompt={IL["l1.c7.prompt"]}
        attempt={attempt}
        bench={bench}
        onHelp={onHelp}
        footer={
          attempt.solved && attempt.solvedAssisted ? (
            <button type="button" className="sio-btn sio-btn-quiet il-btn-secondary" onClick={dealFresh}>
              {replayLabel({ mastery, unseen, promiseFresh: true })}
            </button>
          ) : null
        }
      />
    );
  } else if (card.kind === "recap") {
    const lines = resultLines(completion, best);
    const nextTitle = nextEntry?.title ?? null;
    rail = (
      <>
        <Heading headingRef={headingRef} chips={<ModeChip label={IL["l1.runner.modeRecap"]} />} position={position} positionLong={positionLong} />
        <Professor text={skipped.current ? IL["l1.c8.textSkipped"] : IL["l1.c8.text"]} />
        {lines.thisRun ? (
          <div className="il-results">
            <p className="il-result">{lines.thisRun}</p>
            {lines.best ? <p className="il-result il-result-best">{lines.best}</p> : null}
          </div>
        ) : null}
        {nextTitle ? (
          <div className="sio-upnext">
            <span className="sio-upnext-label">{IL["l1.runner.upNextHeading"]}</span>
            <span className="sio-upnext-title">{nextTitle}</span>
            {nextEntry?.teaser ? <span className="sio-upnext-text">{nextEntry.teaser}</span> : null}
          </div>
        ) : null}
      </>
    );
    primary = (
      <div className="il-primary il-primary-stack">
        {nextTitle ? (
          nextOpen && nextLesson ? (
            <Link href={`/learn/${nextLesson.id}?from=home`} className="sio-btn sio-btn-leaf no-underline">
              Continue: {nextTitle}
            </Link>
          ) : (
            <button type="button" className="sio-btn sio-btn-leaf" aria-disabled="true">
              {IL["l1.runner.nextComingSoon"].replace("{title}", nextTitle)}
            </button>
          )
        ) : null}
        <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
          {replayLabel({ mastery, unseen, promiseFresh: false })}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" onClick={replayLesson}>
          {IL["l1.runner.replayLesson"]}
        </button>
      </div>
    );
  }

  if (!primary) {
    const lock = discovery && phase ? lockLine(discovery, phase) : null;
    primary = (
      <div className="il-primary">
        <button
          type="button"
          className="sio-btn sio-btn-primary"
          aria-disabled={!continueEnabled}
          aria-describedby={!continueEnabled ? "il-lock-line" : undefined}
          onClick={() => continueEnabled && !zooming && goNext()}
        >
          {IL["l1.runner.continue"]}
        </button>
        {!continueEnabled && lock ? (
          <p className="il-lock-line" id="il-lock-line">
            {lock}
          </p>
        ) : null}
      </div>
    );
  }
  // QA-only skip (?review=1) on every page before the recap, Predict included; skipping still suppresses XP.
  const skipButton =
    reviewMode && card.kind !== "recap" && !replay.active ? (
      <button type="button" className="sio-btn sio-btn-quiet il-skip" onClick={skipPage}>
        {IL["l1.runner.nextPage"]}
      </button>
    ) : null;

  return (
    <div className="sio-root sio-shell il-root" data-reduced-motion={reduced ? "true" : "false"}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={IL["l1.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">Electronics · Chapter 1</span>
          <span className="sio-lesson-name">Instant Loop</span>
        </div>
        <ol className="sio-progress" aria-label={positionLong}>
          {segments.map((state, i) => (
            <li key={CARDS[i].id} className="sio-seg" data-state={state} aria-hidden="true" />
          ))}
        </ol>
        <span className="sio-qa-tag">{IL["l1.runner.qaBadge"]}</span>
        <button
          type="button"
          className="sio-icon-btn"
          aria-pressed={!sfxMuted}
          aria-label={sfxMuted ? IL["l1.runner.soundOnAria"] : IL["l1.runner.soundOffAria"]}
          onClick={() => progress.toggleSound()}
        >
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      <main className="sio-main il-main">
        <section
          className="sio-bench-pane"
          aria-label={card.id === "c1" ? undefined : card.id === "c2" ? IL["l1.c2.paneAria"] : card.id === "c4" ? IL["l1.c4.benchAria"] : IL["l1.bench.supplyBenchAria"]}
        >
          {benchPane}
          <p className="sr-only" aria-live="polite">
            {live}
          </p>
        </section>
        <aside className="sio-rail" aria-label="Lesson card">
          <div className="sio-card il-card" key={`${card.id}-${replay.active ? `r${replay.count}` : "c"}`}>
            <div className="il-card-body" ref={railRef} data-more={railMore ? "true" : undefined}>
              {rail}
            </div>
            {primary}
          {skipButton}
          </div>
        </aside>
      </main>
    </div>
  );
}

// ── Rail pieces ─────────────────────────────────────────────────────────────────

function ModeChip({ label }: { label: string }) {
  return <span className="il-phase" data-state="current">{label}</span>;
}

function Heading({
  headingRef,
  chips,
  position,
  positionLong,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  chips: ReactNode;
  position: string;
  positionLong: string;
}) {
  return (
    <div className="il-meta">
      <div className="il-phases">{chips}</div>
      <h2 className="il-position" tabIndex={-1} ref={headingRef}>
        <span aria-hidden="true">{position}</span>
        <span className="sr-only">{positionLong}</span>
      </h2>
    </div>
  );
}

function Prompt({ text, done = false, id }: { text: string; done?: boolean; id?: string }) {
  return (
    <p className="il-prompt" data-done={done ? "true" : "false"} id={id}>
      <span aria-hidden="true" className="il-prompt-mark">
        {done ? "✓" : "→"}
      </span>
      {text}
    </p>
  );
}

function StudentGuess({ chip, text, label = IL["l1.peoe.studentGuess"] }: { chip: string; text: string; label?: string }) {
  return (
    <div className="il-guess" data-chip={chip === CARRIED.betDidNotHold ? "didNotHold" : "untested"}>
      <div className="il-guess-head">
        <img src={PORTRAIT.student} alt="" width={28} height={28} />
        <span className="il-guess-name">{label}</span>
        <span className="il-guess-chip">{chip}</span>
      </div>
      <p>{text}</p>
    </div>
  );
}

function Professor({ text, boxed = false }: { text: string; boxed?: boolean }) {
  return (
    <div className="il-prof" data-boxed={boxed ? "true" : "false"}>
      <div className="il-prof-head">
        <img src={PORTRAIT.professor} alt="" width={30} height={30} />
        <span>{CHARACTER.professor}</span>
      </div>
      <p className="il-prof-text">{text}</p>
    </div>
  );
}

function PhaseChips({ card, phase }: { card: DiscoveryCard; phase: Phase }) {
  const order: Array<{ key: string; label: string; at: Phase[] }> = [
    { key: "p", label: IL["l1.peoe.phasePredict"], at: ["predict"] },
    ...(card.why ? [{ key: "w", label: IL["l1.peoe.phaseWhy"], at: ["predict"] as Phase[] }] : []),
    { key: "o", label: IL["l1.peoe.phaseObserve"], at: ["observe"] },
    { key: "r", label: IL["l1.peoe.phaseReconcile"], at: ["reconcile", "done"] },
  ];
  const rank: Record<Phase, number> = { predict: 0, observe: 1, reconcile: 2, done: 3 };
  const stepRank = (at: Phase[]) => rank[at[0]];
  return (
    <>
      {order.map((step) => {
        const state = step.at.includes(phase) ? (phase === "done" ? "done" : "current") : stepRank(step.at) < rank[phase] ? "done" : "todo";
        return (
          <span key={step.key} className="il-phase" data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {step.label}
          </span>
        );
      })}
    </>
  );
}

function Choice({
  name,
  question,
  value,
  onPick,
  labelledBy,
}: {
  name: string;
  question: { options: readonly string[] };
  value: number | null;
  onPick: (index: number) => void;
  labelledBy: string;
}) {
  return (
    <div className="il-options" role="radiogroup" aria-labelledby={labelledBy}>
      {question.options.map((option, index) => (
        <label key={option} className="il-option" data-checked={value === index ? "true" : "false"}>
          <input type="radio" name={name} checked={value === index} onChange={() => onPick(index)} />
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

function Summary({ card, state }: { card: DiscoveryCard; state: Discovery }) {
  const v = verdict(card, state);
  return (
    <div className="il-summary" tabIndex={-1}>
      <p>
        <strong>{IL["l1.peoe.yourPrediction"]}:</strong> {state.predict !== null ? card.predict.options[state.predict] : ""}
      </p>
      {card.why ? (
        <p>
          <strong>{IL["l1.peoe.yourReason"]}:</strong> {state.why !== null ? card.why.options[state.why] : ""}
        </p>
      ) : null}
      {v ? (
        <p className="il-verdict" data-tone={v === "bothHeld" || v === "held" ? "ok" : v === "neitherHeld" || v === "notHeld" ? "plain" : "warn"}>
          {VERDICT_TEXT[v]}
        </p>
      ) : null}
    </div>
  );
}

function DiscoveryBody({
  card,
  state,
  phase,
  bench,
  observe,
  headingRef,
  observeRef,
  position,
  positionLong,
  depthOpen,
  onDepth,
  onPredict,
  onWhy,
  onReconcile,
  c4PausedAdvance = false,
  c4Running = false,
  c4StaticStep = null,
}: {
  /** Card 4 reduced motion, switched on: the static dark drift step, explained here in the rail with its Show filament
   * glow action, so the stage keeps one size and the bulb stays clear at short heights (Astra blocker 1). */
  c4StaticStep?: (() => void) | null;
  /** Card 4 paused before glow in normal motion: l1.c4.pausedAdvancePrompt replaces the switch prompt (Correction.md 3). */
  c4PausedAdvance?: boolean;
  /** Card 4 switch already on: the "flip switch on" prompt is stale, so it is not shown (Astra Card 4 item 3). */
  c4Running?: boolean;
  card: DiscoveryCard;
  state: Discovery;
  phase: Phase;
  bench: Bench;
  observe: Observe | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  observeRef: React.RefObject<HTMLParagraphElement | null>;
  position: string;
  positionLong: string;
  depthOpen: boolean;
  onDepth: () => void;
  onPredict: (index: number) => void;
  onWhy: (index: number) => void;
  onReconcile: (index: number) => void;
}) {
  const heading = <Heading headingRef={headingRef} chips={<PhaseChips card={card} phase={phase} />} position={position} positionLong={positionLong} />;

  if (phase === "predict") {
    return (
      <>
        {heading}
        <p className="il-stem" id={`${card.id}-predict-stem`}>
          {card.predict.stem}
        </p>
        <Choice name={`${card.id}-predict`} question={card.predict} value={state.predict} onPick={onPredict} labelledBy={`${card.id}-predict-stem`} />
        {card.why ? (
          <>
            <p className="il-why" id={`${card.id}-why-stem`}>
              {card.why.stem}
            </p>
            <Choice name={`${card.id}-why`} question={card.why} value={state.why} onPick={onWhy} labelledBy={`${card.id}-why-stem`} />
          </>
        ) : null}
      </>
    );
  }

  const evidence = phase === "reconcile" || phase === "done";
  let text = "";
  let prompt: string | null = null;
  let nudgeAmber: string | null = null;
  if (card.id === "c2") {
    const copy = c2ObserveCopy(bench);
    text = copy.text;
    prompt = copy.prompt;
  } else if (card.id === "c3") {
    text = IL["l1.c3.observe.text"];
    const n = observe ? c3Nudge(observe, bench) : null;
    if (n === "closedFirst") nudgeAmber = C3_NUDGE_TEXT[n];
    else prompt = n ? C3_NUDGE_TEXT[n] : IL["l1.c3.observe.prompt"];
  } else if (card.id === "c4") {
    text = IL["l1.c4.observe.text"];
    prompt = c4PausedAdvance ? IL["l1.c4.pausedAdvancePrompt"] : c4Running ? null : IL["l1.c4.observe.prompt"];
  } else {
    text = IL["l1.c5.observe.text"];
    const n = observe ? c5Nudge(observe, bench) : null;
    // Every Card 5 nudge, closeToRestore included, is the amber nudge card of Sheet C v4.3 C5.
    if (n === null) prompt = IL["l1.c5.observe.prompt"];
    else nudgeAmber = C5_NUDGE_TEXT[n];
  }

  const rows = reconcileRows(card, state);
  const picked = state.reconcile !== null;
  const staticStep = c4StaticStep ? (
    <div className="il-static-step">
      <p className="il-note">{IL["l1.c4.staticCompare"]}</p>
      <button type="button" className="sio-btn sio-btn-primary il-show-glow" aria-label={IL["l1.c4.showGlowAria"]} onClick={c4StaticStep}>
        {IL["l1.c4.showGlowButton"]}
      </button>
    </div>
  ) : null;

  return (
    <>
      {heading}
      {phase === "observe" ? (
        <>
          <p className="il-text" tabIndex={-1} ref={observeRef}>
            {text}
          </p>
          {prompt ? <Prompt text={prompt} /> : null}
          {nudgeAmber ? <p className="il-feedback" data-tone="hint">{nudgeAmber}</p> : null}
          {staticStep}
          {card.id === "c3" ? <p className="il-note">{IL["l1.c3.simCaveat"]}</p> : null}
          {card.id === "c5" ? <p className="il-note">{IL["l1.c5.simBoundary"]}</p> : null}
        </>
      ) : null}
      {card.id === "c2" ? (
        <StudentGuess chip={evidence ? CARRIED.betDidNotHold : CARRIED.betUntested} text={evidence ? IL["l1.c2.liveDidNotHold"] : IL["l1.c1.studentBet"]} />
      ) : phase === "observe" ? (
        <Summary card={card} state={state} />
      ) : null}
      {evidence ? (
        <>
          {staticStep}
          <Summary card={card} state={state} />
          {!picked ? (
            <p className="il-stem" id={`${card.id}-reconcile-stem`}>
              {card.reconcile.stem}
            </p>
          ) : null}
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={!picked ? `${card.id}-reconcile-stem` : undefined}>
            {rows.map((row) => {
              const isPick = state.reconcile === row.index;
              const badge = picked ? (row.fits ? IL["l1.peoe.badgeFits"] : IL["l1.peoe.badgeCheck"]) : null;
              return picked ? (
                <div key={row.index} role="listitem" className="il-evidence" data-fits={row.fits ? "true" : "false"} data-picked={isPick ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">
                    {card.reconcile.options[row.index]}
                    {isPick ? <span className="sr-only"> (your pick)</span> : null}
                  </span>
                  <span className="il-badge" data-tone={row.fits ? "ok" : "bad"}>
                    {badge}
                  </span>
                </div>
              ) : (
                <button key={row.index} type="button" className="il-option il-option-btn" onClick={() => onReconcile(row.index)}>
                  <span className="il-radio-ring" aria-hidden="true" />
                  <span>{card.reconcile.options[row.index]}</span>
                </button>
              );
            })}
          </div>
          {picked ? (
            <>
              <Professor text={card.explain} boxed />
              {card.id === "c3" ? <p className="il-note">{IL["l1.c3.simCaveat"]}</p> : null}
              {card.id === "c5" ? <p className="il-note">{IL["l1.c5.simBoundary"]}</p> : null}
              <div className="il-depth">
                <button type="button" className="il-depth-toggle" aria-expanded={depthOpen} onClick={onDepth}>
                  <span aria-hidden="true">{depthOpen ? "▾ " : "▸ "}</span>
                  {IL["l1.runner.depthToggle"]}
                </button>
                {depthOpen ? <p className="il-depth-text">{card.eng}</p> : null}
              </div>
            </>
          ) : null}
        </>
      ) : null}
      {phase === "observe" || (phase === "reconcile" && !picked) ? (
        <p className="il-depth-locked">
          <span aria-hidden="true">🔒︎ </span>
          {IL["l1.depth.lockedAfterReconcile"]}
        </p>
      ) : null}
    </>
  );
}

function CheckBody({
  heading,
  text,
  prompt,
  attempt,
  bench,
  onHelp,
  footer,
}: {
  heading: ReactNode;
  text: string;
  prompt: string;
  attempt: FaultAttempt<FaultSetup>;
  bench: Bench;
  onHelp: () => void;
  footer?: ReactNode;
}) {
  const hint = attempt.helpOpen && !attempt.solved ? hintFor(bench) : null;
  return (
    <>
      {heading}
      <p className="il-text">{text}</p>
      <Prompt text={prompt} done={attempt.solved} id="il-lock-line" />
      {attempt.solved ? (
        <p className="il-feedback" data-tone={attempt.solvedAssisted ? "hint" : "ok"}>
          {solvedText(attempt.setup, attempt.solvedAssisted)}
        </p>
      ) : (
        <p className="il-observation">{attempt.touched ? IL["l1.c7.neutralAfterChange"] : IL["l1.c7.neutralInitial"]}</p>
      )}
      {hint ? (
        <p className="il-feedback" data-tone="hint">
          {hint}
        </p>
      ) : null}
      {!attempt.solved ? (
        <div className="il-help-row">
          <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onHelp} aria-expanded={attempt.helpOpen}>
            {CARRIED.showHint}
          </button>
        </div>
      ) : null}
      {footer}
    </>
  );
}

function C4Strip({ phase, c4 }: { phase: Phase; c4: C4Phase }) {
  const committed = phase !== "predict";
  // Step 2 stays current through drift and heating; Step 3 only once the bulb visibly glows (Leo r2, Astra blocker 2).
  const active = c4 === "off" ? 1 : c4 === "glow" ? 3 : 2;
  const steps = [
    { title: IL["l1.c4.stripT0Title"], body: IL["l1.c4.stripT0Body"] },
    { title: IL["l1.c4.stripT1Title"], body: IL["l1.c4.stripT1Body"] },
    { title: IL["l1.c4.stripT2Title"], body: IL["l1.c4.stripT2Body"] },
  ];
  return (
    <>
    <ol className="il-strip">
      {steps.map((step, i) => {
        const n = i + 1;
        if (!committed && n > 1) {
          return (
            <li key={n} className="il-strip-step" data-state="locked">
              <span className="il-strip-body">{IL["l1.c4.lockedSlotNote"]}</span>
            </li>
          );
        }
        return (
          <li key={n} className="il-strip-step" data-state={committed && n === active ? "active" : committed && n < active ? "seen" : "idle"} aria-current={committed && n === active ? "step" : undefined}>
            <span className="il-strip-head">
              <span className="il-strip-title">{step.title}</span>
              {committed ? <StripGlyph step={n as 1 | 2 | 3} /> : null}
            </span>
            <span className="il-strip-body">{step.body}</span>
          </li>
        );
      })}
    </ol>
    {/* Before Lock the note would answer the prediction, so an empty one-line note holds its place (no text in the
        DOM) and the stage keeps one size across Lock (Fable D3). */}
    {committed ? (
      <p className="il-note il-strip-note">{IL["l1.c4.schematicNote"]}</p>
    ) : (
      <p className="il-note il-strip-note" data-reserve="true" aria-hidden="true">
        {"\u00a0"}
      </p>
    )}
    </>
  );
}

function SupplySlider({
  bench,
  locked,
  inert = false,
  onSet,
  onStep,
}: {
  bench: Bench;
  locked: boolean;
  inert?: boolean;
  onSet: (pct: number) => void;
  /** Relative steps go through the bench action on the latest setting (two presses in one tick both count). */
  onStep: (delta: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);
  const fromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    onSet(((clientX - rect.left) / rect.width) * 100);
  };
  const onKey = (event: ReactKeyboardEvent) => {
    if (locked) return;
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -10, PageUp: 10 };
    const ends: Record<string, number> = { Home: 0, End: 100 };
    if (event.key in steps) {
      event.preventDefault();
      onStep(steps[event.key]);
    } else if (event.key in ends) {
      event.preventDefault();
      onSet(ends[event.key]);
    }
  };
  const onDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (locked) return;
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    fromPointer(event.clientX);
  };
  return (
    <div className="il-slider" data-locked={locked ? "true" : "false"} inert={inert || undefined}>
      <div className="il-slider-head">
        <span id="il-slider-label">{IL["l1.c3.sliderAria"]}</span>
        <span className="il-slider-value" aria-hidden="true">
          {readoutVisual(bench)}
        </span>
      </div>
      <div className="il-slider-row">
        <button type="button" className="il-step" tabIndex={-1} aria-hidden="true" disabled={locked || bench.pct === 0} onClick={() => onStep(-5)}>
          −
        </button>
        <div
          className="il-track"
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-labelledby="il-slider-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={bench.pct}
          aria-valuetext={sliderValueText(bench)}
          aria-disabled={locked || undefined}
          onKeyDown={onKey}
          onPointerDown={onDown}
          onPointerMove={(event) => dragging.current && fromPointer(event.clientX)}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
        >
          <span className="il-track-fill" style={{ width: `${bench.pct}%` }} />
          <span className="il-thumb" style={{ left: `${bench.pct}%` }} />
        </div>
        <button type="button" className="il-step" tabIndex={-1} aria-hidden="true" disabled={locked || bench.pct === 100} onClick={() => onStep(5)}>
          +
        </button>
      </div>
      <div className="il-slider-ticks" aria-hidden="true">
        <span>{readoutVisual({ pct: 0 })}</span>
        <span>{readoutVisual({ pct: 50 })}</span>
        <span>{readoutVisual({ pct: 100 })}</span>
      </div>
    </div>
  );
}

export default InstantLoopLesson;
