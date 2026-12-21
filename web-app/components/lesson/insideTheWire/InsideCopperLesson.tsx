"use client";

// "Inside Copper & Insulation": desktop Chapter 1 lesson 2 (source Electronics id 2), eight cards beside the persistent
// fort-lamp bench. Leo's revised Section 1 spec and Darren's Part A item 2 (Collin msg_8ca01667fb58): detached virtual
// wire sample, copper atom pulls, two-step +/- push/pull, IN/OUT predict, five solid samples in a test bay, the guided
// jacket fault, an unaided two-layer classifier with replays, and the recap. Progress is isolated: completion goes only
// to desktopPreviewStore("inside-copper-insulation"), never to lesson progress, the guest slot or session telemetry.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { CircuitBench, type CenterBox } from "@/components/lesson/switchItOn/CircuitBench";
import { AtomZoom, ClipCloseUp, InOutCounter, Lattice, TraySample } from "@/components/lesson/insideTheWire/WireInsets";
import { ChargePairs, MaterialBay, MaterialSwatch, TwoLayerSample } from "@/components/lesson/insideTheWire/MaterialInsets";
import { OhmieAvatar, type OhmieMood } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { requestHelp, resetAttempt } from "@/lib/lesson/switchItOn/attempt";
import { CLIP_NAMES, isLampLit, type BenchAction, type ClipId } from "@/lib/lesson/switchItOn/circuit";
import { CHARACTER_NAMES, LESSON_CHAPTER_LABEL } from "@/lib/lesson/switchItOn/script";
import {
  EMPTY_BAY,
  FIRST_CLASSIFIER,
  MATERIALS,
  MATERIAL_ORDER,
  NO_CHARGE_TESTS,
  applyClassifierAction,
  bayConducts,
  bayElectrical,
  bayGoalDone,
  chargeTestsDone,
  conducts,
  dealClassifierReplay,
  lampReading,
  placeInBay,
  probeReading,
  pushPullGoalDone,
  recordChargeTest,
  type BayState,
  type ChargePairTest,
  type ClassifierAction,
  type ClassifierState,
  type ClassifierVariant,
  type MaterialId,
  type PushPullProgress,
} from "@/lib/lesson/insideTheWire/materials";
import {
  CLASSIFIER_COPY,
  MATERIAL_BAY_COPY,
  PUSH_PULL_COPY,
  WIRE_ACTION_CARDS,
  WIRE_GUIDED_FAULT_COPY,
  WIRE_PREDICT,
  WIRE_RECAP,
  classifierHintFor,
  classifierReadingsLine,
  type WireActionCardCopy,
  type WireCardId,
} from "@/lib/lesson/insideTheWire/script";
import {
  TRAY_SAMPLE,
  applyWireAction,
  atomGoalDone,
  isWireRestored,
  makeWireBench,
  pullResult,
  recordPull,
  stripTraySample,
  wireDrift,
  wireStatusPill,
  type AtomPulls,
  type WireAction,
  type WireBenchState,
} from "@/lib/lesson/insideTheWire/wireBench";
import {
  CLIP_SHORT_NAMES,
  WIRE_CARD_ORDER,
  benchForCard,
  classifierAttemptState,
  classifierBench,
  classifierSolvedLine,
  classifierStatusPill,
  clipEndObservation,
  describeClassifierChange,
  describeWireChange,
  electricalBench,
  guidedWireWrong,
  guidedWrongLine,
  hasUnaidedMastery,
  jacketedEnds,
  noteClassifierChange,
  startClassifierAttempt,
  type ClassifierAttempt,
  type GuidedWireWrong,
} from "@/lib/lesson/insideTheWire/wireLesson";
import { desktopEntryForSource, nextDesktopEntry, type DesktopLessonKey } from "@/lib/readiness/desktopChapter1";
import { desktopPreviewStore } from "@/lib/readiness/desktopPreviewStore";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";

const DESKTOP_KEY: DesktopLessonKey = "inside-copper-insulation";
const UNAIDED_XP = 30;
const ASSISTED_XP = 25;
const SCREEN = "inside_copper";

const SOUNDS = {
  strip: "ff_inside.wav",
  inspect: "ff_look.wav",
  refused: "ff_denied.wav",
  innerPull: "board_pluck_1.wav",
  outerPull: "ff_away.wav",
  switch: "ff_mode.wav",
  switchDark: "ff_probe_dead.wav",
  clipOn: "ff_fix.wav",
  clipOff: "ff_open.wav",
  fixed: "ff_found.wav",
  right: "answer_right.wav",
  wrong: "answer_wrong.wav",
} as const;

const CARD_MODE: Record<WireCardId, string> = {
  "strip-sample": "Explore",
  "copper-atoms": "Explore",
  "push-pull": "Explore",
  "predict-count": "Predict",
  "material-bay": "Explore",
  "fault-guided": "Diagnose",
  classifier: "Check",
  recap: "Recap",
};

function actionCopy(id: WireCardId): WireActionCardCopy | null {
  return WIRE_ACTION_CARDS.find((card) => card.id === id) ?? null;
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

/** CircuitBench speaks BenchAction; the wire bench speaks WireAction. */
function toWireAction(action: BenchAction, bench: WireBenchState): WireAction | null {
  switch (action.type) {
    case "toggleSwitch":
    case "setPush":
    case "inspectBattery":
    case "toggleClip":
      return action;
    case "setSwitch":
      return action.closed === bench.switchClosed ? null : { type: "toggleSwitch" };
    case "setClip":
      return action.on === bench.clips[action.id] ? null : { type: "toggleClip", id: action.id };
    default:
      return null;
  }
}

function toClassifierAction(action: BenchAction, state: ClassifierState): ClassifierAction | null {
  if (action.type === "setPush") return { type: "setPush", push: action.push };
  if (action.type === "toggleSwitch") return { type: "toggleSwitch" };
  if (action.type === "setSwitch") return action.closed === state.switchClosed ? null : { type: "toggleSwitch" };
  return null;
}

type ReplayState = { active: boolean; previous: ClassifierVariant | null; count: number };

interface CompletionInfo {
  xp: number;
  unaided: boolean;
}

export interface InsideCopperLessonProps extends LessonRunnerProps {
  /** Private QA route: nothing is saved, and the exit goes Home. */
  qa?: boolean;
}

export function InsideCopperLesson({ lesson, course, mode, qa = false }: InsideCopperLessonProps) {
  const cards = WIRE_CARD_ORDER;
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reducedMotion = useReducedMotion();

  const [cardIndex, setCardIndex] = useState(0);
  const cardId = cards[cardIndex];
  const [bench, setBench] = useState<WireBenchState>(() => benchForCard("strip-sample", makeWireBench()));
  const [cardDone, setCardDone] = useState(false);
  // Card 1
  const [sample, setSample] = useState(TRAY_SAMPLE);
  // Card 2
  const [pulls, setPulls] = useState<AtomPulls>({ inner: false, outer: false });
  const [pullPulse, setPullPulse] = useState(0);
  const [pullNote, setPullNote] = useState<string | null>(null);
  // Card 3
  const [charges, setCharges] = useState<PushPullProgress>(NO_CHARGE_TESTS);
  // Card 4
  const [picked, setPicked] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  // Card 5
  const [bay, setBay] = useState<BayState>(EMPTY_BAY);
  // Card 6
  const [selectedClip, setSelectedClip] = useState<ClipId | null>(null);
  const [guidedWrong, setGuidedWrong] = useState<GuidedWireWrong | null>(null);
  const [guidedWrongCount, setGuidedWrongCount] = useState(0);
  // Card 7 and replays
  const [attempt, setAttempt] = useState<ClassifierAttempt | null>(null);
  const [layers, setLayers] = useState<ClassifierState | null>(null);
  const [slot, setSlot] = useState<"core" | "jacket">("core");
  const [classifierPassed, setClassifierPassed] = useState(false);
  const [mastery, setMastery] = useState(false);
  const [replay, setReplay] = useState<ReplayState>({ active: false, previous: null, count: 0 });
  // Shared
  const [engineering, setEngineering] = useState(false);
  const [live, setLive] = useState("");
  const [completion, setCompletion] = useState<CompletionInfo | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [fromHome, setFromHome] = useState(false);

  const attemptIdRef = useRef(1);
  const startedAtRef = useRef(Date.now());
  const helpCountRef = useRef(0);
  const wrongCountRef = useRef(0);
  const railHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const desktopEntry = desktopEntryForSource(course.subjectID, lesson.id);
  const lessonTitle = desktopEntry?.title ?? "Inside Copper & Insulation";
  // Exit returns to where the lesson was opened: Home (from=home, and the QA route) or the course roadmap.
  const courseHref = qa || fromHome ? "/" : `/course/${encodeURIComponent(course.subjectID)}`;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setReviewMode(params.get("review") === "1" && isPreviewBuild());
    setFromHome(params.get("from") === "home");
  }, []);

  const sound = useCallback((file: string) => playSoundFile(file, 0.6), []);
  const classifierActive = (cardId === "classifier" || replay.active) && attempt !== null && layers !== null;

  // ── Card 4: IN/OUT counter (fine under reduced motion: it is a number) ───────────────
  const drift = wireDrift(bench);
  useEffect(() => {
    if (cardId !== "predict-count" || !cardDone || drift <= 0) return;
    const id = window.setInterval(() => setCount((n) => n + 0.25 * 12 * drift), 250);
    return () => window.clearInterval(id);
  }, [cardDone, cardId, drift]);

  // ── Card entry ───────────────────────────────────────────────────────────────
  const enterCard = useCallback(
    (index: number, current: WireBenchState) => {
      const next = cards[index];
      setCardIndex(index);
      setCardDone(false);
      setSelectedClip(null);
      setGuidedWrong(null);
      setGuidedWrongCount(0);
      setPicked(null);
      setPullNote(null);
      setReplay((r) => ({ ...r, active: false }));
      let nextBench = benchForCard(next, current);
      if (next === "strip-sample") setSample(TRAY_SAMPLE);
      if (next === "copper-atoms") setPulls({ inner: false, outer: false });
      if (next === "push-pull") setCharges(NO_CHARGE_TESTS);
      if (next === "predict-count") setCount(0);
      if (next === "material-bay") setBay(EMPTY_BAY);
      if (next === "classifier") {
        // Navigation inside the same attempt keeps it (assisted flag included) and puts the sample back as dealt.
        const keep =
          attempt && !attempt.solved ? resetAttempt(attempt) : startClassifierAttempt(FIRST_CLASSIFIER, attemptIdRef.current++);
        const state = classifierAttemptState(keep);
        setAttempt(keep);
        setLayers(state);
        setSlot("core");
        nextBench = classifierBench(keep.setup, state);
      }
      setBench(nextBench);
      setLive(`Card ${index + 1} of ${cards.length}.`);
      trackInteraction(SCREEN, "card_enter", { lessonId: lesson.id, card: next, qa });
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    },
    [attempt, cards, lesson.id, qa],
  );

  // ── Completion: isolated desktop preview store only ─────────────────────────────────
  const recordCompletion = useCallback(
    (unaided: boolean) => {
      if (completion) return;
      const xp = unaided ? UNAIDED_XP : ASSISTED_XP;
      setCompletion({ xp, unaided });
      playSfx("complete");
      const seconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      trackInteraction(SCREEN, "lesson_complete", {
        lessonId: lesson.id,
        subjectId: course.subjectID,
        desktopKey: DESKTOP_KEY,
        mode,
        xpEarned: xp,
        unaided,
        helpCount: helpCountRef.current,
        wrongCount: wrongCountRef.current,
        seconds,
        qa,
      });
      if (qa) return;
      desktopPreviewStore.recordCompletion(DESKTOP_KEY, { xpEarned: xp, unaided });
    },
    [completion, course.subjectID, lesson.id, mode, qa],
  );

  /** An unaided replay solve after an assisted pass raises the same record to mastery, once, never down. */
  const upgradeCompletion = useCallback(() => {
    if (!completion || completion.unaided) return;
    setCompletion({ xp: UNAIDED_XP, unaided: true });
    trackInteraction(SCREEN, "mastery_upgrade", { lessonId: lesson.id, desktopKey: DESKTOP_KEY, qa });
    if (qa) return;
    desktopPreviewStore.upgradeToUnaided(DESKTOP_KEY, UNAIDED_XP);
  }, [completion, lesson.id, qa]);

  const goNext = useCallback(() => {
    const nextIndex = cardIndex + 1;
    if (nextIndex >= cards.length) return;
    if (cards[nextIndex] === "recap") recordCompletion(mastery);
    enterCard(nextIndex, bench);
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  // ── Replay (fresh classifier sample) ────────────────────────────────────────────────
  const dealFresh = useCallback(() => {
    const previous = replay.previous ?? (attempt ? attempt.setup.variant : null);
    const setup = dealClassifierReplay(previous);
    const fresh = startClassifierAttempt(setup, attemptIdRef.current++);
    const state = classifierAttemptState(fresh);
    setAttempt(fresh);
    setLayers(state);
    setSlot("core");
    setBench(classifierBench(setup, state));
    setReplay({ active: true, previous: setup.variant, count: replay.count + 1 });
    setLive(`${CLASSIFIER_COPY.replayText} ${classifierReadingsLine(state)}`);
    trackInteraction(SCREEN, "replay_deal", { lessonId: lesson.id, variant: setup.variant, layout: setup.layout });
    requestAnimationFrame(() => railHeadingRef.current?.focus());
  }, [attempt, lesson.id, replay.count, replay.previous]);

  const backToRecap = useCallback(() => {
    setReplay((r) => ({ ...r, active: false }));
    const recapIndex = cards.indexOf("recap");
    if (cardIndex !== recapIndex) {
      recordCompletion(mastery);
      enterCard(recapIndex, bench);
    } else {
      // Leaving a replay, solved or not, returns to the recap as it was: the working lit bench, the result unchanged.
      setBench(benchForCard("recap", bench));
      requestAnimationFrame(() => railHeadingRef.current?.focus());
    }
  }, [bench, cardIndex, cards, enterCard, mastery, recordCompletion]);

  // ── Classifier changes (Card 7 and replays) ─────────────────────────────────────────
  const onClassifier = useCallback(
    (action: ClassifierAction) => {
      if (!attempt || !layers) return;
      const after = applyClassifierAction(layers, action);
      let message = describeClassifierChange(layers, after, action);
      if (action.type === "toggleSwitch") sound(lampReading(after) === "bright" ? SOUNDS.switch : SOUNDS.switchDark);
      if (action.type === "setCore" || action.type === "setJacket") sound(SOUNDS.clipOn);
      const nextAttempt = after === layers ? attempt : noteClassifierChange(attempt, after);
      if (nextAttempt.solved && !attempt.solved) {
        sound(SOUNDS.fixed);
        message += ` ${classifierSolvedLine(nextAttempt, after)}`;
        if (hasUnaidedMastery(nextAttempt)) {
          setMastery(true);
          upgradeCompletion();
        }
        if (!replay.active) setClassifierPassed(true);
        trackInteraction(SCREEN, "classifier_solved", {
          lessonId: lesson.id,
          assisted: nextAttempt.assisted,
          variant: nextAttempt.setup.variant,
          replay: replay.active,
        });
      }
      setAttempt(nextAttempt);
      setLayers(after);
      setBench(classifierBench(attempt.setup, after));
      setLive(message);
    },
    [attempt, layers, lesson.id, replay.active, sound, upgradeCompletion],
  );

  const onHelp = useCallback(() => {
    if (!attempt || !layers) return;
    helpCountRef.current += 1;
    setAttempt(requestHelp(attempt));
    setLive(classifierHintFor(layers) ?? "");
    trackInteraction(SCREEN, "help_open", { lessonId: lesson.id, replay: replay.active });
  }, [attempt, layers, lesson.id, replay.active]);

  const onResetSample = useCallback(() => {
    if (!attempt || attempt.solved) return;
    const next = resetAttempt(attempt);
    const state = classifierAttemptState(next);
    setAttempt(next);
    setLayers(state);
    setBench(classifierBench(next.setup, state));
    setLive(`Sample reset. ${classifierReadingsLine(state)}`);
  }, [attempt]);

  // ── Bench actions from the drawing ──────────────────────────────────────────────────
  const predictLocked = cardId === "predict-count" && !cardDone;

  const applyWire = useCallback(
    (action: WireAction) => {
      const before = bench;
      const result = applyWireAction(before, action);
      const after = result.state;
      if (action.type === "toggleSwitch") sound(after.switchClosed && !isWireRestored(after) ? SOUNDS.switchDark : SOUNDS.switch);
      if (action.type === "toggleClip") sound(after.clips[action.id] ? SOUNDS.clipOn : SOUNDS.clipOff);
      if (action.type === "inspectBattery" || action.type === "inspectClip") sound(SOUNDS.inspect);
      if (action.type === "stripEnd") sound(result.refused ? SOUNDS.refused : SOUNDS.strip);
      let message = describeWireChange(before, result, action);

      if (cardId === "fault-guided" && !cardDone) {
        const wrong = guidedWireWrong(before, action);
        if (wrong) {
          setGuidedWrong(wrong);
          setGuidedWrongCount((n) => n + 1);
          wrongCountRef.current += 1;
          message += ` ${guidedWrongLine(wrong)}`;
        }
        if (isWireRestored(after)) {
          setCardDone(true);
          setGuidedWrong(null);
          sound(SOUNDS.fixed);
          message += ` ${WIRE_GUIDED_FAULT_COPY.success}`;
        }
      }
      if (cardId === "push-pull" && !cardDone && pushPullGoalDone(charges, wireDrift(after))) {
        setCardDone(true);
        message += ` ${actionCopy("push-pull")?.actionFeedback ?? ""}`;
      }
      if (cardId === "material-bay") {
        const was = isLampLit(bayElectrical({ ...before, conducting: bayConducts(bay) }));
        const now = isLampLit(bayElectrical({ ...after, conducting: bayConducts(bay) }));
        if (action.type === "toggleSwitch") message = `Switch ${after.switchClosed ? "on" : "off"}. ${now ? "Lamp bright." : was ? "Lamp went off." : "Lamp stays off."}`;
      }
      if (after !== before) setBench(after);
      setLive(message);
    },
    [bay, bench, cardDone, cardId, charges, sound],
  );

  const onBenchAction = useCallback(
    (action: BenchAction) => {
      if (predictLocked) return;
      if (classifierActive && layers) {
        const c = toClassifierAction(action, layers);
        if (c) onClassifier(c);
        return;
      }
      const wire = toWireAction(action, bench);
      if (wire) applyWire(wire);
    },
    [applyWire, bench, classifierActive, layers, onClassifier, predictLocked],
  );

  // Card 6: a clip is an Inspect button; the close-up toolbar acts on the selected clip.
  const onClipActivate = useCallback(
    (id: ClipId) => {
      setSelectedClip(id);
      applyWire({ type: "inspectClip", id });
      requestAnimationFrame(() => toolbarRef.current?.querySelector<HTMLButtonElement>("button")?.focus());
    },
    [applyWire],
  );

  const closeInspect = useCallback(() => {
    const id = selectedClip;
    setSelectedClip(null);
    if (!id) return;
    requestAnimationFrame(() => {
      const target = document.querySelector<SVGGElement>(`.sio-bench-svg [role="button"][aria-label^="${CLIP_NAMES[id]},"]`);
      target?.focus();
    });
  }, [selectedClip]);

  // ── Card-specific learner moves ──────────────────────────────────────────────────────
  const onStrip = useCallback(() => {
    if (sample.stripped) return;
    setSample(stripTraySample(sample));
    sound(SOUNDS.strip);
    setCardDone(true);
    setLive(`Sample stripped. ${actionCopy("strip-sample")?.actionFeedback ?? ""}`);
  }, [sample, sound]);

  const onPull = useCallback(
    (shell: "inner" | "outer") => {
      const next = recordPull(pulls, shell);
      setPullPulse((n) => n + 1);
      sound(shell === "inner" ? SOUNDS.innerPull : SOUNDS.outerPull);
      const result = pullResult(shell) === "snapsBack" ? "The inner electron snaps back." : "The outer electron wanders off.";
      if (shell === "outer" && !pulls.inner) {
        // Leo's order is inner, then outer: say so instead of counting it.
        const note = "Pull an inner electron first."; // web copy, not Leo's
        setPullNote(note);
        setLive(`${result} ${note}`);
        return;
      }
      setPullNote(null);
      setPulls(next);
      if (atomGoalDone(next) && !cardDone) {
        setCardDone(true);
        setLive(`${result} ${actionCopy("copper-atoms")?.actionFeedback ?? ""}`);
      } else {
        setLive(result);
      }
    },
    [cardDone, pulls, sound],
  );

  const onChargeTest = useCallback(
    (test: ChargePairTest) => {
      const next = recordChargeTest(charges, test);
      setCharges(next);
      sound(test === "minusMinus" ? SOUNDS.outerPull : SOUNDS.innerPull);
      const line = test === "minusMinus" ? PUSH_PULL_COPY.pushApart : PUSH_PULL_COPY.pullTogether;
      setLive(chargeTestsDone(next) ? `${line} ${PUSH_PULL_COPY.nowPush}` : line);
    },
    [charges, sound],
  );

  const onPick = useCallback(
    (index: number) => {
      if (cardId !== "predict-count" || cardDone) return;
      const option = WIRE_PREDICT.options[index];
      setPicked(index);
      if (option.correct) {
        setCardDone(true);
        sound(SOUNDS.right);
      } else {
        wrongCountRef.current += 1;
        sound(SOUNDS.wrong);
      }
      setLive(option.feedback);
      trackInteraction(SCREEN, "predict_pick", { lessonId: lesson.id, index, correct: option.correct });
    },
    [cardDone, cardId, lesson.id, sound],
  );

  const onBaySample = useCallback(
    (id: MaterialId) => {
      const next = placeInBay(bay, id);
      setBay(next);
      sound(SOUNDS.clipOn);
      const lit = isLampLit(bayElectrical({ ...bench, conducting: conducts(id) }));
      let message = `${MATERIALS[id].name} in the bay. ${lit ? "Lamp bright." : "Lamp off."} Tested ${next.tested.length} of 5.`;
      if (bayGoalDone(next) && !cardDone) {
        setCardDone(true);
        message += ` ${actionCopy("material-bay")?.actionFeedback ?? ""}`;
      }
      setLive(message);
    },
    [bay, bench, cardDone, sound],
  );

  const handleToggleSound = useCallback(() => progress.toggleSound(), [progress]);

  // ── Derived view state ─────────────────────────────────────────────────────────
  const towardLeft = bench.layout !== "b";
  const pushPullStep3 = cardId === "push-pull" && chargeTestsDone(charges);
  const canContinue = cardId === "classifier" ? classifierPassed : cardId !== "recap" && cardDone;

  let electrical = electricalBench(bench);
  let statusText = wireStatusPill(bench);
  if (classifierActive && layers) {
    electrical = bayElectrical({ ...bench, conducting: conducts(layers.core) });
    statusText = classifierStatusPill(layers);
  } else if (cardId === "material-bay") {
    electrical = bayElectrical({ ...bench, conducting: bayConducts(bay) });
    statusText = `Bay: ${bay.sample ? MATERIALS[bay.sample].name : "empty"} · Lamp ${isLampLit(electrical) ? "bright" : "off"}`;
  }

  const pushControl =
    classifierActive || cardId === "fault-guided" || (cardId === "predict-count" && cardDone) || pushPullStep3;
  const cutaway = classifierActive || ["predict-count", "material-bay", "fault-guided", "recap"].includes(cardId) || pushPullStep3;
  const guidedTrace = cardId === "fault-guided" && !cardDone && guidedWrongCount > 0;

  const center = (box: CenterBox) => {
    if (classifierActive && layers) {
      return (
        <TwoLayerSample
          box={box}
          core={layers.core}
          jacket={layers.jacket}
          slot={slot}
          lampBright={lampReading(layers) === "bright"}
          probeConducting={probeReading(layers) === "conducting"}
        />
      );
    }
    switch (cardId) {
      case "strip-sample":
        return <TraySample box={box} stripped={sample.stripped} interactive onStrip={onStrip} />;
      case "copper-atoms":
        return (
          <AtomZoom
            box={box}
            innerPulled={pulls.inner}
            outerPulled={pulls.outer}
            pulse={pullPulse}
            interactive
            reducedMotion={reducedMotion}
            onPull={onPull}
          />
        );
      case "push-pull":
        // Step 3 swaps the pairs for the copper grid only once the learner raises the push, so both results stay seen.
        return pushPullStep3 && bench.push > 0 ? (
          <Lattice box={box} drift={drift} towardLeft={towardLeft} reducedMotion={reducedMotion} />
        ) : (
          <ChargePairs
            box={box}
            minusMinus={charges.minusMinus}
            minusPlus={charges.minusPlus}
            reducedMotion={reducedMotion}
            labels={{ minusMinus: PUSH_PULL_COPY.minusMinusLabel, minusPlus: PUSH_PULL_COPY.minusPlusLabel }}
            onTest={onChargeTest}
          />
        );
      case "predict-count":
        return (
          <InOutCounter
            box={box}
            count={cardDone ? Math.floor(count) : null}
            running={cardDone && drift > 0}
            labels={WIRE_PREDICT.counterLabels}
          />
        );
      case "material-bay":
        return (
          <MaterialBay
            box={box}
            sample={bay.sample}
            lampBright={isLampLit(electrical)}
            drift={isLampLit(electrical) ? bench.push : 0}
            towardLeft={towardLeft}
            reducedMotion={reducedMotion}
            tested={bay.tested.length}
          />
        );
      case "fault-guided":
        return selectedClip ? (
          <ClipCloseUp
            box={box}
            title={`Close-up · ${CLIP_SHORT_NAMES[selectedClip]}`}
            caption={clipEndObservation(bench, selectedClip)}
            on={bench.clips[selectedClip]}
            stripped={bench.stripped[selectedClip]}
            insulation={selectedClip === "lampOut" || selectedClip === "batteryMinus" ? "return" : "supply"}
          />
        ) : null;
      default:
        return null;
    }
  };

  let toolbar: React.ReactNode = null;
  if (classifierActive && layers) {
    toolbar = (
      <div className="icw-toolbar" ref={toolbarRef}>
        <div className="icw-row" role="radiogroup" aria-label="Sample layer to fill">
          <span className="icw-label">Fill</span>
          {(["core", "jacket"] as const).map((which) => (
            <button
              key={which}
              type="button"
              role="radio"
              aria-checked={slot === which}
              tabIndex={slot === which ? 0 : -1}
              className="icw-slot"
              onClick={() => setSlot(which)}
              onKeyDown={(event) => {
                // Radio pattern: arrows move between the two layers; Tab leaves the group.
                if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                const other = which === "core" ? "jacket" : "core";
                setSlot(other);
                const group = event.currentTarget.parentElement;
                requestAnimationFrame(() => group?.querySelector<HTMLButtonElement>(`[data-slot="${other}"]`)?.focus());
              }}
              data-slot={which}
            >
              {which === "core" ? "Inner core" : "Outer jacket"}: {MATERIALS[which === "core" ? layers.core : layers.jacket].name}
            </button>
          ))}
        </div>
        <div className="icw-row" role="group" aria-label={`Sample tray: place into the ${slot === "core" ? "inner core" : "outer jacket"}`}>
          {MATERIAL_ORDER.map((id) => {
            const current = (slot === "core" ? layers.core : layers.jacket) === id;
            return (
              <button
                key={id}
                type="button"
                className="icw-sample"
                aria-pressed={current}
                onClick={() => onClassifier(slot === "core" ? { type: "setCore", id } : { type: "setJacket", id })}
              >
                <MaterialSwatch id={id} />
                <span>{MATERIALS[id].name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  } else if (cardId === "material-bay") {
    toolbar = (
      <div className="icw-toolbar" ref={toolbarRef}>
        <div className="icw-row" role="group" aria-label="Sample tray: clip a sample into the bay">
          {MATERIAL_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className="icw-sample"
              aria-pressed={bay.sample === id}
              data-tested={bay.tested.includes(id) ? "true" : "false"}
              onClick={() => onBaySample(id)}
            >
              <MaterialSwatch id={id} />
              <span>{MATERIALS[id].name}</span>
              {bay.tested.includes(id) ? (
                <span className="icw-check" aria-label="tested">
                  ✓
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>
    );
  } else if (cardId === "fault-guided") {
    toolbar = (
      <div
        className="icw-toolbar"
        ref={toolbarRef}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeInspect();
          }
        }}
      >
        {selectedClip ? (
          <div className="icw-row" role="group" aria-label={`${CLIP_SHORT_NAMES[selectedClip]} actions`}>
            <button type="button" className="icw-tool" onClick={() => applyWire({ type: "toggleClip", id: selectedClip })}>
              {bench.clips[selectedClip] ? "Unclip" : "Clip on"}
            </button>
            <button
              type="button"
              className="icw-tool"
              aria-disabled={bench.stripped[selectedClip] ? true : undefined}
              onClick={() => applyWire({ type: "stripEnd", id: selectedClip })}
            >
              Strip jacket
            </button>
            <button type="button" className="icw-tool icw-tool-quiet" onClick={closeInspect}>
              Close
            </button>
          </div>
        ) : (
          <p className="icw-note">Select a clip on the bench to inspect it.</p> // web copy, not Leo's
        )}
      </div>
    );
  }

  // Up next is the following desktop lesson; it opens only once readiness lists its source lesson.
  const nextEntry = nextDesktopEntry(DESKTOP_KEY);
  const nextLesson = useMemo(
    () => course.lessons.find((item) => item.id === nextEntry?.sourceLessonId) ?? null,
    [course.lessons, nextEntry?.sourceLessonId],
  );
  const nextOpen = nextLesson ? isLessonPlayableOnWeb(nextLesson) : false;
  const nextTitle = nextEntry?.title ?? WIRE_RECAP.upNextTitle;
  const nextHref = nextLesson ? `/learn/${nextLesson.id}${fromHome ? "?from=home" : ""}` : courseHref;

  const segments = cards.map((_, i) => (i < cardIndex ? "done" : i === cardIndex ? "current" : "todo"));
  const position = `Card ${cardIndex + 1} of ${cards.length}`;

  // ── Rail ───────────────────────────────────────────────────────────────────────
  let rail: React.ReactNode;
  if (classifierActive && attempt && layers) {
    const solvedLine = classifierSolvedLine(attempt, layers);
    const hint = attempt.helpOpen ? classifierHintFor(layers) : null;
    const isReplay = replay.active;
    rail = (
      <>
        <CardHeader mode="Check" position={isReplay ? CLASSIFIER_COPY.replayHeading : position} headingRef={railHeadingRef}>
          {isReplay ? CLASSIFIER_COPY.replayText : CLASSIFIER_COPY.text}
        </CardHeader>
        {!isReplay ? <CharacterStrip character="student" mood={attempt.solved ? "celebrate" : "sad"} /> : null}
        <Prompt text={isReplay ? CLASSIFIER_COPY.replayPrompt : CLASSIFIER_COPY.prompt} done={attempt.solved} />
        {solvedLine ? (
          <p className="sio-feedback" data-tone={attempt.solvedAssisted ? "warn" : "ok"} role="status">
            {solvedLine}
          </p>
        ) : (
          <p className="sio-observation">{classifierReadingsLine(layers)}</p>
        )}
        {hint ? (
          <p className="sio-feedback" data-tone="hint">
            {hint}
          </p>
        ) : null}
        {!attempt.solved ? (
          <div className="sio-help-row">
            <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onHelp} aria-expanded={attempt.helpOpen}>
              {CLASSIFIER_COPY.showHintLabel}
            </button>
            <button type="button" className="sio-btn sio-btn-quiet sio-btn-small" onClick={onResetSample}>
              Reset sample
            </button>
            {attempt.assisted ? <span className="sio-assisted-tag">Assisted attempt</span> : null}
          </div>
        ) : null}
        {isReplay ? (
          <div className="sio-actions">
            {attempt.solved ? (
              <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
                {attempt.solvedAssisted ? CLASSIFIER_COPY.replayUnaidedLabel : "Another sample"}
              </button>
            ) : null}
            <button type="button" className="sio-btn sio-btn-quiet" onClick={backToRecap}>
              {cardIndex === cards.length - 1 ? "Back to recap" : "Continue"}
            </button>
          </div>
        ) : attempt.solved && attempt.solvedAssisted ? (
          <div className="sio-actions">
            <button type="button" className="sio-btn sio-btn-quiet" onClick={dealFresh}>
              {CLASSIFIER_COPY.replayUnaidedLabel}
            </button>
          </div>
        ) : null}
      </>
    );
  } else if (cardId === "predict-count") {
    const pickedOption = picked !== null ? WIRE_PREDICT.options[picked] : null;
    rail = (
      <>
        <CardHeader mode={CARD_MODE[cardId]} position={position} headingRef={railHeadingRef}>
          {WIRE_PREDICT.stem}
        </CardHeader>
        <div className="sio-options" role="group" aria-label="Answer choices">
          {WIRE_PREDICT.options.map((option, index) => {
            const state = picked === index ? (option.correct ? "right" : "wrong") : cardDone && option.correct ? "right" : "idle";
            return (
              <button
                key={option.text}
                type="button"
                className="sio-option"
                data-state={state}
                aria-pressed={picked === index}
                aria-disabled={cardDone}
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
          <p className="sio-observation">Answer first. The bench unlocks after your prediction.</p> // web copy, not Leo's
        )}
        {cardDone && engineering ? <Engineering text={WIRE_PREDICT.engineering} /> : null}
      </>
    );
  } else if (cardId === "fault-guided") {
    const wrongLine = guidedWrongLine(guidedWrong);
    rail = (
      <>
        <CardHeader mode={CARD_MODE[cardId]} position={position} headingRef={railHeadingRef}>
          {WIRE_GUIDED_FAULT_COPY.text}
        </CardHeader>
        <CharacterStrip character="student" mood={cardDone ? "celebrate" : "sad"} />
        <Prompt text={WIRE_GUIDED_FAULT_COPY.prompt} done={cardDone} />
        {cardDone ? (
          <p className="sio-feedback" data-tone="ok" role="status">
            {WIRE_GUIDED_FAULT_COPY.success}
          </p>
        ) : wrongLine ? (
          <p className="sio-feedback" data-tone="hint" role="status">
            {wrongLine}
          </p>
        ) : null}
      </>
    );
  } else if (cardId === "recap") {
    rail = (
      <>
        <CardHeader mode="Recap" position={position} headingRef={railHeadingRef}>
          {WIRE_RECAP.text}
        </CardHeader>
        <CharacterStrip character="professor" mood="celebrate" />
        {completion ? (
          <p className="sio-complete" role="status">
            <span className="sio-complete-xp">+{completion.xp} XP</span>
            <span>{completion.unaided ? "Unaided sample check passed" : "Sample check passed with help"}</span>
          </p>
        ) : null}
        <div className="sio-upnext">
          <span className="sio-upnext-label">Up next</span>
          <span className="sio-upnext-title">{nextTitle}</span>
          <span className="sio-upnext-text">{nextEntry?.teaser ?? WIRE_RECAP.upNext}</span>
        </div>
        <div className="sio-actions sio-actions-stack">
          {nextOpen ? (
            <Link href={nextHref} className="sio-btn sio-btn-leaf no-underline">
              Continue: {nextTitle}
            </Link>
          ) : (
            <button type="button" className="sio-btn sio-btn-leaf" aria-disabled="true">
              Continue: {nextTitle} · Coming soon
            </button>
          )}
          <button type="button" className="sio-btn sio-btn-primary" onClick={dealFresh}>
            {WIRE_RECAP.replayLabel}
          </button>
          <button
            type="button"
            className="sio-btn sio-btn-quiet"
            onClick={() => {
              setAttempt(null);
              setLayers(null);
              setClassifierPassed(false);
              enterCard(0, bench);
            }}
          >
            {WIRE_RECAP.replayLessonLabel}
          </button>
        </div>
      </>
    );
  } else {
    const copy = actionCopy(cardId);
    const nudge =
      cardId === "copper-atoms" ? pullNote : cardId === "push-pull" && pushPullStep3 && !cardDone ? PUSH_PULL_COPY.nowPush : null;
    const observation = cardId === "material-bay" && !bay.sample ? MATERIAL_BAY_COPY.emptyBay : null;
    rail = copy ? (
      <>
        <CardHeader mode={CARD_MODE[cardId]} position={position} headingRef={railHeadingRef}>
          {copy.text}
        </CardHeader>
        <Prompt text={copy.prompt} done={cardDone} />
        {observation ? <p className="sio-observation">{observation}</p> : null}
        {nudge ? (
          <p className="sio-feedback" data-tone="hint">
            {nudge}
          </p>
        ) : null}
        {cardDone ? (
          <p className="sio-feedback" data-tone="ok" role="status">
            {copy.actionFeedback}
          </p>
        ) : null}
        {cardDone && engineering ? <Engineering text={copy.engineering} /> : null}
      </>
    ) : null;
  }

  return (
    <div className="sio-root sio-shell" data-reduced-motion={reducedMotion ? "true" : "false"}>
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
            <li key={cards[i]} className="sio-seg" data-state={state} aria-hidden="true" />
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
            onAction={onBenchAction}
            cutaway={cutaway}
            pushControl={pushControl}
            clipsEnabled={cardId === "fault-guided"}
            locked={predictLocked}
            engineering={engineering}
            continuity={false}
            guidedTrace={guidedTrace}
            reducedMotion={reducedMotion}
            statusText={statusText}
            electrical={electrical}
            jackets={jacketedEnds(bench)}
            onClipActivate={cardId === "fault-guided" ? onClipActivate : undefined}
            selectedClip={cardId === "fault-guided" ? selectedClip : null}
            center={center}
            toolbar={toolbar}
          />
          <p className="sr-only" aria-live="polite">
            {live}
          </p>
        </section>

        <aside className="sio-rail" aria-label="Lesson card">
          <div className="sio-card sio-card-enter" key={`${cardId}-${replay.active ? `r${replay.count}` : "c"}`}>
            {rail}
            {!replay.active && cardId !== "recap" ? (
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

// ── Rail pieces ─────────────────────────────────────────────────────────────────────

function CharacterStrip({ character, mood }: { character: "professor" | "student"; mood: OhmieMood }) {
  return (
    <div className="sio-character" data-character={character}>
      <OhmieAvatar mood={mood} size={44} alt="" />
      <span className="sio-character-name">{CHARACTER_NAMES[character]}</span>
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

function Engineering({ text }: { text: string }) {
  return (
    <p className="sio-engineering">
      <span className="sio-engineering-label">Engineering depth</span>
      {text}
    </p>
  );
}

export default InsideCopperLesson;
