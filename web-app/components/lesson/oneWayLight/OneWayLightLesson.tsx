"use client";

// The One-Way Light, five screens: the private desktop lesson on /qa/section1-l3 (item 642).
//   1 Explore   flip the lit fort bulb, switch on the protected LED tester
//   2 Discover  Predict, Why?, Test (reversed and dark, then forward and lit, under power), Explain
//   3 Model     three clues on a magnified untrimmed LED, and align it on the tester
//   4 Guided    Professor Ohmie's two checks, then the learner lights the doorway LED
//   5 Check     a pair of turned marker benches that start off, no cues; opt-in hints; the loose clip that asks for a
//               breadboard
// Every rule lives in the pure model (lib/lesson/oneWayLight/lesson.ts). This component keeps the latest state in a
// ref and applies each action to it at once, so two actions in one tick both count in order. All learner-facing
// words come from the copy contract. The QA route saves nothing.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { L3 } from "@/lib/lesson/oneWayLight/contract";
import { S2 as S2_AT, S4 as S4_AT, S5 as S5_AT } from "@/lib/lesson/oneWayLight/geometry";
import {
  CLIP_NAMES,
  CLUE_CAPTIONS,
  MODE_NAMES,
  PREDICT_OPTIONS,
  RECONCILE_KEY,
  RECONCILE_OPTIONS,
  SCREENS,
  SWITCH_NAMES,
  UNSURE,
  WHY_OPTIONS,
  canAdvance,
  controlsLive,
  depthUnlocked,
  failingParts,
  fill,
  isLit,
  lampLit,
  plusSide,
  s1Done,
  s1Status,
  s1Text,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Observed,
  s2Prompt,
  s3Aligned,
  s3CluesDone,
  s3Nudge,
  s4LedLabel,
  s4Line,
  s4Prompt,
  s5ClipLabel,
  s4TraceButton,
  s5Hint,
  s5Positions,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  testerLit,
  type Action,
  type Lesson,
  type S2Step,
} from "@/lib/lesson/oneWayLight/lesson";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { BenchScene, ClueScene, LoopScene } from "./scenes";
import "./oneWayLight.css";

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

/** Screen 4: how long Professor's check rests on step 1 before it moves to step 2 by itself. */
const PROF_STEP_MS = 1300;
/** Screen 4: the step 2 sweep. The repair opens when it has reached the plus clamp. */
const PROF_SWEEP_MS = 1100;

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

const S2_STEPS: Array<{ id: S2Step; label: string }> = [
  { id: "predict", label: L3["l3.s2.stepPredict"] },
  { id: "why", label: L3["l3.s2.stepWhy"] },
  { id: "test", label: L3["l3.s2.stepTest"] },
  { id: "explain", label: L3["l3.s2.stepExplain"] },
];

/** The line that names each Screen 2 step when focus moves to it. */
const S2_STEP_NAME: Record<S2Step, string> = { predict: "owl-predict-stem", why: "owl-why-stem", test: "owl-test-text", explain: "owl-reconcile-stem" };

const PANE_ARIA = {
  s1: L3["l3.s1.paneAria"],
  s2: L3["l3.s2.paneAria"],
  s3: L3["l3.s3.paneAria"],
  s4: L3["l3.s4.paneAria"],
  s5: L3["l3.s5.paneAria"],
} as const;

export function OneWayLightLesson() {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useReducedMotion();

  const [state, setState] = useState<Lesson>(startLesson);
  /** The latest state, ahead of React's render: every action steps from here. */
  const latest = useRef(state);
  const [depthOpen, setDepthOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [railMore, setRailMore] = useState(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const stepRef = useRef<HTMLDivElement | null>(null);
  const focusHeading = useRef(false);
  const focusStep = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  /** Focus was inside the lesson when the last action ran: if its button then goes away, focus is put back. */
  const hadFocus = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReviewMode(reviewSkipAllowed({ qa: true, previewBuild: isPreviewBuild(), reviewParam: params.get("review") }));
  }, []);

  const act = useCallback((action: Action): Lesson => {
    const before = latest.current;
    const after = step(before, action);
    if (after === before) return before;
    latest.current = after;
    setState(after);
    hadFocus.current = !!rootRef.current?.contains(document.activeElement);

    // Focus: a new screen, a fresh deal, the next marker or a restart goes to the heading; a new Screen 2 step goes
    // to its prompt. A lit Screen 5 marker locks the bench, so focus leaves the pressed control for the heading above
    // the line that says what is next.
    const s5Solved = after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved;
    const markerLitNow = after.screen === "s5" && !!after.attempt?.markerLit && !before.attempt?.markerLit;
    if (after.screen !== before.screen || (after.attempt?.id ?? 0) !== (before.attempt?.id ?? 0) || (after.attempt?.marker ?? 0) !== (before.attempt?.marker ?? 0)) {
      focusHeading.current = true;
      setDepthOpen(false);
    } else if (after.s2.step !== before.s2.step) focusStep.current = true;
    else if (markerLitNow && hadFocus.current) focusHeading.current = true;

    // Sound.
    const play = (file: string) => playSoundFile(file, 0.6);
    const solvedNow = (after.screen === "s4" && after.s4.done && !before.s4.done) || markerLitNow;
    if (solvedNow) {
      play(SOUNDS.fixed);
      if (s5Solved && (after.result?.xp ?? 0) > 0) playSfx("complete");
    } else if (action.type === "toggleLamp") play(SOUNDS.switch);
    else if (action.type === "toggleSwitch") play(after.tester.on && !testerLit(after.tester) ? SOUNDS.switchDark : SOUNDS.switch);
    else if (action.type === "toggleClip") play(after.tester.clips[action.clip] ? SOUNDS.clipOn : SOUNDS.clipOff);
    else if (action.type === "flipLed") play(isLit(after) ? SOUNDS.switch : SOUNDS.switchDark);
    else if (action.type === "flipBulb" || action.type === "inspect" || action.type === "profTrace" || action.type === "hint") play(SOUNDS.look);
    else if (action.type === "reconcile" && action.index === RECONCILE_KEY) play(SOUNDS.right);
    return after;
  }, []);

  // Screen 4: Professor's animated check moves from step 1 to step 2 by itself, and the repair opens only when the
  // step 2 sweep has finished. Both waits are timers, not animation events, and no press can shorten either (the
  // model ignores it). Under reduced motion each step is a static highlight and takes one press.
  const traceStep = state.screen === "s4" ? state.s4.traceStep : 0;
  const traceWaiting = state.screen === "s4" && !state.s4.instant && !state.s4.demoDone;
  useEffect(() => {
    if (!traceWaiting || traceStep === 0) return;
    const timer = window.setTimeout(() => act({ type: traceStep === 1 ? "profTraceAuto" : "profTraceDone" }), reduced ? 0 : traceStep === 1 ? PROF_STEP_MS : PROF_SWEEP_MS);
    return () => window.clearTimeout(timer);
  }, [act, reduced, traceStep, traceWaiting]);

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusStep.current = false;
      headingRef.current?.focus();
    } else if (focusStep.current) {
      focusStep.current = false;
      stepRef.current?.focus();
    } else if (hadFocus.current && document.activeElement === document.body) {
      // The focused button left the page (reconcile options, Watch Professor check, More help): keep focus in the
      // lesson, on the Screen 2 prompt or the screen heading.
      (stepRef.current ?? headingRef.current)?.focus();
    }
    hadFocus.current = false;
  });

  // Rail scroll cue: a bottom fade while more of the card is below the fold.
  const attemptId = state.attempt?.id ?? 0;
  /** The bench on screen: a new one for every screen, every deal and every marker. */
  const benchKey = `${state.screen}-${attemptId}-${state.attempt?.marker ?? 0}`;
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
  }, [benchKey]);

  useLayoutEffect(() => {
    if (!depthOpen) return;
    railRef.current?.querySelector<HTMLElement>(".il-depth-text")?.scrollIntoView({ block: "nearest" });
  }, [depthOpen]);

  // ── View ───────────────────────────────────────────────────────────────────────
  const { screen, tester } = state;
  const index = SCREENS.indexOf(screen);
  const live = controlsLive(state);
  const lit = isLit(state);
  const pill = statusPill(state);
  const done = screenDone(state);
  const progressLabel = fill(L3["l3.runner.progressAria"], { current: index + 1, total: SCREENS.length });
  const paneAria = PANE_ARIA[screen];
  const hint = s5Hint(state);
  const view = s5View(state);
  const positions = screen === "s5" && state.attempt ? s5Positions(state) : null;

  const chip = (id: string, isDone: boolean, text: string) => (
    <span key={id} className="il-chip" data-chip={id} data-state={isDone ? "done" : "todo"}>
      {text}
    </span>
  );
  const chips: ReactNode[] = [];
  if ((screen === "s2" || screen === "s4") && !live && !done) {
    chips.push(
      <span key="lock" className="il-chip il-chip-lock">
        <span aria-hidden="true">🔒︎</span>
        {L3["l3.status.controlsLocked"]}
      </span>,
    );
  }
  if (screen === "s3") {
    const cluesDone = s3CluesDone(state.s3);
    const aligned = s3Aligned(state.s3);
    chips.push(chip("clues", cluesDone, cluesDone ? L3["l3.s3.chipCluesDone"] : L3["l3.s3.chipCluesNeeded"]), chip("align", aligned, aligned ? L3["l3.s3.chipAlignDone"] : L3["l3.s3.chipAlignNeeded"]));
  }

  const onSwitch = () => act({ type: "toggleSwitch" });
  const onFlip = () => act({ type: "flipLed" });

  let stage: ReactNode;
  if (screen === "s1") {
    stage = <BenchScene label={`${paneAria}. ${L3["l3.s1.sceneAria"]}`} lamp={state.lamp} tester={tester} ledLit={lit} onFlipBulb={() => act({ type: "flipBulb" })} onLamp={() => act({ type: "toggleLamp" })} onSwitch={onSwitch} />;
  } else if (screen === "s2") {
    stage = (
      <LoopScene
        key={benchKey}
        screen="s2"
        label={`${paneAria}. ${pill}.`}
        at={S2_AT.loop}
        tester={tester}
        lit={lit}
        locked={!live}
        switchLabel={SWITCH_NAMES.s2}
        flipButton={{ center: S2_AT.flip, text: L3["l3.s2.flipLedBtn"] }}
        onSwitch={onSwitch}
        onFlip={onFlip}
      />
    );
  } else if (screen === "s3") {
    stage = <ClueScene label={`${paneAria}. ${pill}.`} inspected={state.s3.inspected} last={state.s3.last} led={state.s3.led} lit={lit} onInspect={(clue) => act({ type: "inspect", clue })} onFlip={onFlip} />;
  } else if (screen === "s4") {
    stage = (
      <LoopScene
        key={benchKey}
        screen="s4"
        label={`${paneAria}. ${pill}. ${s4LedLabel(tester)}.`}
        at={S4_AT.loop}
        tester={tester}
        lit={lit}
        locked={!live}
        switchLabel={SWITCH_NAMES.s4}
        flipLabel={L3["l3.s4.flipLedAria"]}
        flipDescribedBy="owl-led-pos"
        clips={CLIP_NAMES}
        clipSwitch
        // Professor's rings and sweep belong to the check: once it ends, only the guided ring is drawn.
        profStep={state.s4.demoDone ? 0 : state.s4.traceStep}
        rings={state.s4.demoDone && !state.s4.done ? { kind: "guide", parts: failingParts(tester) } : null}
        doorway={S4_AT.doorway}
        onSwitch={onSwitch}
        onFlip={onFlip}
        onClip={(clip) => act({ type: "toggleClip", clip })}
      />
    );
  } else {
    stage = (
      // A new scene for every marker: the LED of a new bench is shown as it sits, never as if it had just been turned.
      <LoopScene
        key={benchKey}
        screen="s5"
        label={positions && view?.progress ? `${paneAria}. ${view.progress}. ${pill}. ${positions.battery} ${positions.clamp}` : `${paneAria}. ${pill}.`}
        at={S5_AT.loop(plusSide(state))}
        tester={tester}
        lit={lit}
        locked={!live}
        switchLabel={SWITCH_NAMES.s5}
        flipLabel={L3["l3.s5.flipLedAria"]}
        flipDescribedBy={positions ? "owl-led-pos" : undefined}
        clips={{ plus: s5ClipLabel(tester, "plus"), minus: s5ClipLabel(tester, "minus") }}
        rings={hint ? { kind: "hint", parts: hint.parts } : null}
        doorway={S5_AT.doorway}
        teaser={view?.solved ? S5_AT.teaser : null}
        onSwitch={onSwitch}
        onFlip={onFlip}
        onClip={(clip) => act({ type: "toggleClip", clip })}
      />
    );
  }

  const status = s1Status(state);
  const pillEl = (id: string, isLitNow: boolean, text: string) => (
    <span className="il-pill" data-pill={id} data-lit={isLitNow ? "true" : "false"}>
      <span className="il-pill-dot" aria-hidden="true" />
      {text}
    </span>
  );
  const s2Waiting = state.s2.step === "predict" || state.s2.step === "why";

  const benchPane = (
    <div className="il-bench il5-bench owl-bench" data-screen={screen}>
      <div className="il-bench-top">
        {screen === "s1" ? (
          <span className="owl-pills">
            {pillEl("bulb", lampLit(state.lamp), status.bulb)}
            {pillEl("led", lit, status.led)}
          </span>
        ) : (
          pillEl("tester", lit, pill)
        )}
        <span className="il-chips">{chips}</span>
      </div>
      {stage}
      {positions ? (
        <p className="sr-only" id="owl-led-pos" data-led-pos="true">
          {positions.led}
        </p>
      ) : screen === "s4" ? (
        // Which way the doorway LED sits now: it follows every flip.
        <p className="sr-only" id="owl-led-pos" data-led-way={tester.led}>
          {s4LedLabel(tester)}
        </p>
      ) : null}
      {screen === "s2" ? (
        // The note arrives with Test; its slot is held from the start so the stage never changes size.
        <p className="il-caption" data-reserve={s2Waiting ? "true" : undefined} aria-hidden={s2Waiting ? true : undefined}>
          {L3["l3.s2.test.simNote"]}
        </p>
      ) : null}
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const heading = (
    <div className="il-meta">
      <h2 className="il-position il5-heading" id="owl-heading" tabIndex={-1} ref={headingRef}>
        <span className="il-phase" data-state="current">
          {MODE_NAMES[screen]}
        </span>
        <span aria-hidden="true" className="il5-count">
          {index + 1} / {SCREENS.length}
        </span>
        <span className="sr-only">{progressLabel}</span>
      </h2>
    </div>
  );

  const depth = (text: string) =>
    depthUnlocked(state) ? (
      <div className="il-depth">
        <button type="button" className="il-depth-toggle" aria-expanded={depthOpen} onClick={() => setDepthOpen((o) => !o)}>
          <span aria-hidden="true">{depthOpen ? "▾ " : "▸ "}</span>
          {L3["l3.runner.depthToggle"]}
        </button>
        {depthOpen ? <p className="il-depth-text">{text}</p> : null}
      </div>
    ) : (
      <p className="il-depth-locked">
        <span aria-hidden="true">🔒︎ </span>
        {L3["l3.runner.depthLocked"]}
      </p>
    );

  const nudgeLine = (text: string | null) =>
    text ? (
      <p className="il-feedback" data-tone="hint" data-nudge="true">
        {text}
      </p>
    ) : null;

  let rail: ReactNode;
  let primary: ReactNode;
  /** The standard footer: one button (Continue or the Screen 2 step button) with its lock line. */
  const footer = (label: string, ready: boolean, lock: string | null, onPress: () => void) => (
    <div className="il-primary">
      <button type="button" className="sio-btn sio-btn-primary" data-primary="true" aria-disabled={!ready} aria-describedby={!ready && lock ? "il-lock-line" : undefined} onClick={() => ready && onPress()}>
        {label}
      </button>
      {!ready && lock ? (
        <p className="il-lock-line" id="il-lock-line">
          {lock}
        </p>
      ) : null}
    </div>
  );
  const goNext = () => act({ type: "continue" });
  const advance = () => act({ type: "advance" });

  if (screen === "s1") {
    const both = s1Done(state.s1);
    rail = (
      <>
        {heading}
        <div className="owl-student">
          <div className="owl-student-head">
            <img src={PORTRAIT.student} alt="" width={30} height={30} />
            <span>{L3["l3.char.student"]}</span>
          </div>
          <p className="il-text" data-s1-text={both ? "after" : "task"}>
            {s1Text(state)}
          </p>
        </div>
        <Prompt text={L3["l3.s1.prompt"]} done={both} />
        <div className="owl-rail-chips">
          {chip("bulb", state.s1.bulbDone, state.s1.bulbDone ? L3["l3.s1.chipBulbDone"] : L3["l3.s1.chipBulbNeeded"])}
          {chip("led", state.s1.ledDone, state.s1.ledDone ? L3["l3.s1.chipLedDone"] : L3["l3.s1.chipLedNeeded"])}
        </div>
      </>
    );
    primary = footer(L3["l3.runner.continue"], done, L3["l3.s1.lockContinue"], goNext);
  } else if (screen === "s2") {
    const { s2 } = state;
    const stepIndex = S2_STEPS.findIndex((s) => s.id === s2.step);
    const summary = (withReason: boolean) => (
      <div className="il-summary il5-echo">
        <p>
          <strong>{L3["l3.s2.yourPrediction"]}</strong>
          <span>{PREDICT_OPTIONS[s2.predict ?? UNSURE]}</span>
        </p>
        {withReason ? (
          <p>
            <strong>{L3["l3.s2.yourReason"]}</strong>
            <span>{WHY_OPTIONS[s2.why ?? UNSURE]}</span>
          </p>
        ) : null}
      </div>
    );
    let body: ReactNode;
    if (s2.step === "predict") {
      body = (
        <>
          <StudentGuess chip={L3["l3.s2.studentChipUntested"]} text={L3["l3.s2.studentBet"]} held />
          <p className="il-stem" id="owl-predict-stem">
            {L3["l3.s2.predict.stem"]}
          </p>
          <Choice name="owl-predict" options={PREDICT_OPTIONS} value={s2.predict} labelledBy="owl-predict-stem" onPick={(i) => act({ type: "pickPredict", index: i })} />
        </>
      );
      primary = footer(L3["l3.runner.nextStep"], canAdvance(state), s2LockLine(state), advance);
    } else if (s2.step === "why") {
      body = (
        <>
          {summary(false)}
          <p className="il-stem" id="owl-why-stem">
            {L3["l3.s2.why.stem"]}
          </p>
          <Choice name="owl-why" options={WHY_OPTIONS} value={s2.why} labelledBy="owl-why-stem" onPick={(i) => act({ type: "pickWhy", index: i })} />
        </>
      );
      primary = footer(L3["l3.s2.commitTest"], canAdvance(state), s2LockLine(state), advance);
    } else if (s2.step === "test") {
      body = (
        <>
          {summary(true)}
          <p className="il-text" id="owl-test-text">
            {L3["l3.s2.test.text"]}
          </p>
          <Prompt text={s2Prompt(state)} done={s2Observed(s2)} />
          {nudgeLine(s2Nudge(state))}
        </>
      );
      primary = footer(L3["l3.runner.nextStep"], canAdvance(state), s2LockLine(state), advance);
    } else {
      const picked = s2.reconcile !== null;
      const pair = s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE);
      body = (
        <>
          {/* Before the pick: only the learner's own prediction and reason, and the neutral comparison. What became
              of Student Ohmie's guess, Professor's explanation and Engineering depth wait for the pick. */}
          {picked ? <StudentGuess chip={L3["l3.s2.studentChipDidNotHold"]} text={L3["l3.s2.studentDidNotHold"]} held={false} /> : null}
          {summary(true)}
          <p className="il-note il5-pair" data-pair={pair}>
            {L3[pair]}
          </p>
          <p className="il-stem" id="owl-reconcile-stem">
            {L3["l3.s2.reconcile.stem"]}
          </p>
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={picked ? undefined : "owl-reconcile-stem"}>
            {RECONCILE_OPTIONS.map((option, i) => {
              const fits = i === RECONCILE_KEY;
              return picked ? (
                <div key={option} role="listitem" className="il-evidence" data-fits={fits ? "true" : "false"} data-picked={s2.reconcile === i ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">{option}</span>
                  <span className="il-badge" data-tone={fits ? "ok" : "bad"}>
                    {fits ? L3["l3.s2.badgeFits"] : L3["l3.s2.badgeCheck"]}
                  </span>
                </div>
              ) : (
                <button key={option} type="button" className="il-option il-option-btn" data-reconcile={i} onClick={() => act({ type: "reconcile", index: i })}>
                  <span className="il-radio-ring" aria-hidden="true" />
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
          {picked ? <Professor text={L3["l3.s2.reconcile.explain"]} /> : null}
        </>
      );
      primary = footer(L3["l3.runner.continue"], done, s2LockLine(state), goNext);
    }
    rail = (
      <>
        {heading}
        <ol className="il-phases il5-steps" aria-label={MODE_NAMES.s2}>
          {S2_STEPS.map((s, i) => (
            <li key={s.id} className="il-phase" data-state={i < stepIndex || (i === stepIndex && done) ? "done" : i === stepIndex ? "current" : "todo"} aria-current={i === stepIndex ? "step" : undefined}>
              {s.label}
            </li>
          ))}
        </ol>
        {/* Focus lands here on a new step. Named by the step's own question, so a screen reader hears that line and
            not every word in the step. */}
        <div className="il5-step" role="group" aria-labelledby={S2_STEP_NAME[s2.step]} data-step={s2.step} data-picked={s2.reconcile !== null ? "true" : undefined} tabIndex={-1} ref={stepRef}>
          {body}
        </div>
        {depth(L3["l3.s2.eng"])}
      </>
    );
  } else if (screen === "s3") {
    const { s3 } = state;
    rail = (
      <>
        {heading}
        <p className="il-text">{L3["l3.s3.text"]}</p>
        <Prompt text={L3["l3.s3.prompt"]} done={done} />
        {s3.last ? (
          <p className="il-note owl-clue-caption" data-caption={s3.last}>
            {CLUE_CAPTIONS[s3.last]}
          </p>
        ) : null}
        {nudgeLine(s3Nudge(s3))}
        {done ? <Professor text={L3["l3.s3.explain"]} /> : null}
        {depth(L3["l3.s3.eng"])}
      </>
    );
    primary = footer(L3["l3.runner.continue"], done, L3["l3.s3.lockContinue"], goNext);
  } else if (screen === "s4") {
    const { s4 } = state;
    const line = s4Line(state);
    rail = (
      <>
        {heading}
        <Professor text={s4.demoDone ? L3["l3.s4.textRepair"] : L3["l3.s4.textModel"]} />
        <ol className="il5-prof-steps">
          {[L3["l3.s4.step1Label"], L3["l3.s4.step2Label"]].map((label, i) => {
            const n = i + 1;
            const stepState = s4.traceStep > n || (s4.demoDone && n === 2) ? "done" : s4.traceStep === n ? "current" : "todo";
            return (
              <li key={label} data-state={stepState} aria-current={stepState === "current" ? "step" : undefined}>
                <span aria-hidden="true" className="il5-prof-mark">
                  {stepState === "done" ? "✓" : stepState === "current" ? "→" : "○"}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
        {!s4.demoDone ? (
          // An animated check runs by itself once started, so the button rests until it ends. Static steps (reduced
          // motion) take one press each.
          <button
            type="button"
            className="sio-btn sio-btn-quiet il-btn-secondary"
            data-action="prof-trace"
            data-trace-next={s4TraceButton(state).next || undefined}
            aria-description={s4TraceButton(state).description}
            aria-disabled={(s4.traceStep > 0 && !s4.instant) || undefined}
            onClick={() => act({ type: "profTrace", instant: reduced })}
          >
            {s4TraceButton(state).label}
          </button>
        ) : (
          <Prompt text={s4Prompt(state)} done={s4.done} />
        )}
        {line ? (
          <p className="il-feedback" data-tone={s4.done ? "ok" : "hint"} data-s4-line="true">
            {line}
          </p>
        ) : null}
      </>
    );
    primary = footer(L3["l3.runner.continue"], done, s4.demoDone ? L3["l3.s4.lockFixLed"] : L3["l3.s4.lockContinue"], goNext);
  } else {
    const attempt = state.attempt;
    const outcome = state.result?.outcome ?? null;
    const ended = !!view && (view.solved || outcome === "skipped");
    rail = view ? (
      <>
        {heading}
        {view.progress ? (
          <p className="owl-marker" data-marker={(attempt?.marker ?? 0) + 1}>
            {view.progress}
          </p>
        ) : null}
        {!view.solved ? <p className="il-text">{view.text}</p> : null}
        {view.solved ? (
          <p className="il-feedback" data-tone={attempt?.assisted || outcome === "skipped" ? "hint" : "ok"} data-solved={outcome ?? undefined}>
            {view.line}
          </p>
        ) : outcome === "skipped" ? null : view.nextMarker ? (
          // Marker 1 is lit: one neutral line and the way on. No XP, no result.
          <p className="il-observation" data-marker-done="true">
            {view.line}
          </p>
        ) : (
          <>
            <Prompt text={L3["l3.s5.prompt"]} />
            <p className="il-observation">{view.line}</p>
            {hint ? (
              <p className="il-feedback" data-tone="hint" data-hint={hint.level}>
                {hint.text}
              </p>
            ) : null}
            {attempt && attempt.hintLevel < 2 ? (
              <div className="il-help-row">
                <button type="button" className="sio-btn sio-btn-quiet il5-hint-btn" data-action="hint" onClick={() => act({ type: "hint" })}>
                  {attempt.hintLevel === 0 ? L3["l3.s5.showHintBtn"] : L3["l3.s5.moreHelpBtn"]}
                </button>
              </div>
            ) : null}
          </>
        )}
        {view.thisRun || view.best ? (
          <div className="il-results">
            {view.thisRun ? <p className="il-result">{view.thisRun}</p> : null}
            {view.best ? <p className="il-result il-result-best">{view.best}</p> : null}
          </div>
        ) : null}
        {view.solved ? (
          <div className="sio-upnext">
            <span className="sio-upnext-label">{L3["l3.runner.upNext"]}</span>
            <span className="sio-upnext-title">{L3["l3.runner.nextTitle"]}</span>
            <span className="sio-upnext-text">{L3["l3.s5.nextMystery"]}</span>
          </div>
        ) : null}
      </>
    ) : (
      heading
    );
    primary = ended ? (
      <div className="il-primary il-primary-stack">
        {view?.dealLabel ? (
          <button type="button" className="sio-btn sio-btn-primary" data-action="deal" onClick={() => act({ type: "deal" })}>
            {view.dealLabel}
          </button>
        ) : null}
        <button type="button" className="sio-btn sio-btn-leaf" data-action="coming-soon" aria-disabled="true">
          {L3["l3.runner.nextComingSoon"]}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" data-action="restart" onClick={() => act({ type: "restart" })}>
          {L3["l3.runner.replayStart"]}
        </button>
      </div>
    ) : view?.nextMarker ? (
      <div className="il-primary">
        <button type="button" className="sio-btn sio-btn-primary" data-action="next-marker" onClick={() => act({ type: "nextMarker" })}>
          {L3["l3.s5.nextMarkerBtn"]}
        </button>
      </div>
    ) : null;
  }

  // QA-only skip (?review=1), in the top bar so the rail is the learner's rail: every screen before the end of
  // Screen 5. Skipping voids this run's XP.
  const canSkip = reviewMode && !(screen === "s5" && (state.attempt?.solved || state.result));
  const skipButton = canSkip ? (
    <button type="button" className="sio-btn sio-btn-quiet il-skip" data-action="skip" onClick={() => act({ type: "skip" })}>
      {L3["l3.runner.nextPage"]}
    </button>
  ) : null;

  return (
    <div ref={rootRef} className="sio-root sio-shell il-root il5-root owl-root" data-reduced-motion={reduced ? "true" : "false"} data-screen={screen} data-ended={screen === "s5" && (state.attempt?.solved || state.result) ? "true" : undefined} data-bench-lit={(screen === "s4" || screen === "s5") && lit ? "true" : undefined}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={L3["l3.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{L3["l3.meta.chapter"]}</span>
          <h1 className="sio-lesson-name">{L3["l3.meta.title"]}</h1>
        </div>
        <div className="sio-progress" role="img" aria-label={progressLabel}>
          {SCREENS.map((id, i) => (
            <span key={id} className="sio-seg" data-state={i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
        <span className="sio-qa-tag">{L3["l3.runner.qaBadge"]}</span>
        {skipButton}
        <button type="button" className="sio-icon-btn" data-action="sound" aria-label={sfxMuted ? L3["l3.runner.soundOnAria"] : L3["l3.runner.soundOffAria"]} onClick={() => progress.toggleSound()}>
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      <main className="sio-main il-main">
        <section className="sio-bench-pane" aria-label={paneAria}>
          {benchPane}
          {/* One polite region. Its line is a new node for every announcement, so the same words said twice in a row
              (a clue inspected again, a bulb flipped again) are read twice. */}
          <div className="sr-only" aria-live="polite" data-live="true" data-said={state.said}>
            {state.live ? <p key={state.said}>{state.live}</p> : null}
          </div>
        </section>
        <aside className="sio-rail" aria-labelledby="owl-heading">
          <div className="sio-card il-card" key={benchKey}>
            <div className="il-card-body" ref={railRef} data-more={railMore ? "true" : undefined}>
              {rail}
            </div>
            {primary}
          </div>
        </aside>
      </main>
    </div>
  );
}

// ── Rail pieces ─────────────────────────────────────────────────────────────────

function Prompt({ text, done = false }: { text: string; done?: boolean }) {
  return (
    <p className="il-prompt" data-done={done ? "true" : "false"}>
      <span aria-hidden="true" className="il-prompt-mark">
        {done ? "✓" : "→"}
      </span>
      {text}
    </p>
  );
}

function StudentGuess({ chip, text, held }: { chip: string; text: string; held: boolean }) {
  return (
    <div className="il-guess" data-chip={held ? "untested" : "didNotHold"}>
      <div className="il-guess-head">
        <img src={PORTRAIT.student} alt="" width={28} height={28} />
        <span className="il-guess-name">{L3["l3.s2.studentGuessLabel"]}</span>
        <span className="il-guess-chip">{chip}</span>
      </div>
      <p>{text}</p>
    </div>
  );
}

/** Professor Ohmie's rail block. The portrait is the approved Instant Loop export, decorative, in the rail only. */
function Professor({ text }: { text: string }) {
  return (
    <div className="il-prof">
      <div className="il-prof-head">
        <img src={PORTRAIT.professor} alt="" width={36} height={36} data-candidate="professor-ohmie" />
        <span>{L3["l3.char.professor"]}</span>
      </div>
      <p className="il-prof-text">{text}</p>
    </div>
  );
}

/** A radio group. Arrow keys move the pick and nothing else: only the rail's step button commits. */
function Choice({ name, options, value, onPick, labelledBy }: { name: string; options: readonly string[]; value: number | null; onPick: (index: number) => void; labelledBy: string }) {
  return (
    <div className="il-options" role="radiogroup" aria-labelledby={labelledBy}>
      {options.map((option, index) => (
        <label key={option} className="il-option" data-checked={value === index ? "true" : "false"}>
          <input type="radio" name={name} checked={value === index} onChange={() => onPick(index)} />
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

export default OneWayLightLesson;
