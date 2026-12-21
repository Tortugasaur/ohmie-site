"use client";

// Instant Loop, five screens: the private desktop lesson on /qa/instant-loop (item 564, Luigi approval Dec 21).
//   1 Explore   light the fort book with the lamp's base switch
//   2 Discover  inside the same lamp, one prompt at a time: Predict, Why?, Test, Explain
//   3 Model     the lamp unfolded into a flat loop: trace four segments, flip the switch
//   4 Guided    Professor Ohmie's worked trace, then one repair
//   5 Check     one loose clip in a new spot, no cues; opt-in hints; fort book restored
// Every rule lives in the pure model (lib/lesson/instantLoop5/lesson.ts). This component keeps the latest state in a
// ref and applies each action to it at once, so two actions in one tick (a double click, a hint and a clip) both
// count in order. All learner-facing words come from the copy contract. The QA route saves nothing.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { IL5 } from "@/lib/lesson/instantLoop5/contract";
import {
  MODE_NAMES,
  PREDICT_OPTIONS,
  RECONCILE_KEY,
  RECONCILE_OPTIONS,
  SCREENS,
  WHY_OPTIONS,
  canAdvance,
  controlsLive,
  depthUnlocked,
  isLit,
  lampLit,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Observed,
  s2RetryText,
  s2StudentKey,
  s2TestPrompt,
  s3Nudge,
  s3SwitchDone,
  s3TraceDone,
  s4Line,
  s4LockLine,
  s4Prompt,
  s5Hint,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  type Action,
  type Lesson,
  type S2Step,
} from "@/lib/lesson/instantLoop5/lesson";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { FortScene } from "./FortScene";
import { LampCutaway } from "./LampCutaway";
import { LoopModel } from "./LoopModel";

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
/** Screen 4: how long the worked trace rests on step 1 before it moves to step 2 by itself. */
const PROF_STEP_MS = 1300;
/** Screen 4: the step 2 sweep (globals.css il5-sweep), or the static step 2 highlight under reduced motion. The
 * repair opens when it has ended. */
const PROF_SWEEP_MS = 1100;
const UNSURE = 3;

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));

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
  { id: "predict", label: IL5["il5.s2.stepPredict"] },
  { id: "why", label: IL5["il5.s2.stepWhy"] },
  { id: "test", label: IL5["il5.s2.stepTest"] },
  { id: "explain", label: IL5["il5.s2.stepExplain"] },
];

export function InstantLoop5Lesson() {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useReducedMotion();

  const [state, setState] = useState<Lesson>(startLesson);
  /** The latest state, ahead of React's render: every action steps from here. */
  const latest = useRef(state);
  const [zooming, setZooming] = useState(false);
  const zoomingRef = useRef(false);
  const zoomTimer = useRef<number | null>(null);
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
    return () => {
      if (zoomTimer.current) window.clearTimeout(zoomTimer.current);
    };
  }, []);

  const dispatch = useCallback((action: Action): Lesson => {
    const before = latest.current;
    const after = step(before, action);
    if (after === before) return before;
    latest.current = after;
    setState(after);
    hadFocus.current = !!rootRef.current?.contains(document.activeElement);

    // Focus: a new screen, a fresh deal or a restart goes to the heading; a new Screen 2 step goes to its prompt.
    // A Screen 5 solve locks the bench, so focus leaves the pressed clip for the heading above the result.
    // The Screen 4 repair locks its bench the same way.
    const s5Solved = after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved;
    const s4Solved = after.screen === "s4" && after.s4.done && !before.s4.done;
    if (after.screen !== before.screen || (after.attempt?.id ?? 0) !== (before.attempt?.id ?? 0)) {
      focusHeading.current = true;
      setDepthOpen(false);
    } else if (after.s2.step !== before.s2.step) focusStep.current = true;
    else if ((s5Solved || s4Solved) && hadFocus.current) focusHeading.current = true;

    // Sound.
    const play = (file: string) => playSoundFile(file, 0.6);
    const solvedNow = (after.screen === "s4" && after.s4.done && !before.s4.done) || (after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved);
    if (solvedNow) {
      play(SOUNDS.fixed);
      if (after.screen === "s5" && (after.result?.xp ?? 0) > 0) playSfx("complete");
    } else if (action.type === "toggleSwitch") {
      const closed = after.screen === "s1" || after.screen === "s2" ? after.lamp.switchClosed : after.loop.switchClosed;
      play(closed && !isLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
    } else if (action.type === "toggleWire") play(after.lamp.wires[action.wire] ? SOUNDS.clipOn : SOUNDS.clipOff);
    else if (action.type === "toggleClip") play(after.loop.clips[action.clip] ? SOUNDS.clipOn : SOUNDS.clipOff);
    else if (action.type === "traceSegment" || action.type === "traceNext" || action.type === "profTrace" || action.type === "hint") play(SOUNDS.look);
    else if (action.type === "reconcile" && action.index === RECONCILE_KEY) play(SOUNDS.right);
    return after;
  }, []);

  /** Screen 1 Continue magnifies the same lamp into Screen 2 (instant under reduced motion). */
  const goNext = useCallback(() => {
    const current = latest.current;
    if (zoomingRef.current || !screenDone(current)) return;
    if (current.screen === "s1" && !reduced) {
      zoomingRef.current = true;
      setZooming(true);
      zoomTimer.current = window.setTimeout(() => {
        zoomTimer.current = null;
        zoomingRef.current = false;
        setZooming(false);
        dispatch({ type: "continue" });
      }, ZOOM_MS);
      return;
    }
    dispatch({ type: "continue" });
  }, [dispatch, reduced]);

  /** Stage and rail actions wait out the zoom, so nothing changes under it. */
  const act = useCallback(
    (action: Action) => {
      if (zoomingRef.current) return;
      dispatch(action);
    },
    [dispatch],
  );

  // Screen 4: the worked trace moves from step 1 to step 2 by itself, and the repair opens only when step 2 has run
  // its time. No press can shorten either wait (the model ignores it). Under reduced motion the steps are static
  // highlights on the same clock. The presentation is fixed when the trace starts (s4.instant) and the clock does not
  // read the motion preference, so a preference change in the middle of the demo cannot open the bench early.
  const traceStep = state.screen === "s4" ? state.s4.traceStep : 0;
  const traceWaiting = state.screen === "s4" && !state.s4.demoDone;
  useEffect(() => {
    if (!traceWaiting || traceStep === 0) return;
    const timer = window.setTimeout(() => dispatch({ type: traceStep === 1 ? "profTraceAuto" : "profTraceDone" }), traceStep === 1 ? PROF_STEP_MS : PROF_SWEEP_MS);
    return () => window.clearTimeout(timer);
  }, [dispatch, traceStep, traceWaiting]);

  /** Focus put on the heading or the Screen 2 prompt by the lesson sits in the rail, after the bench in the page. A
   * forward Tab from there goes to the bench's first live control, so the keyboard order is bench, then rail. */
  const tabToBench = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.target !== event.currentTarget) return;
    if (!controlsLive(latest.current)) return;
    const first = rootRef.current?.querySelector<HTMLElement>('.sio-bench-pane .il-hit:not([aria-disabled="true"])');
    if (!first) return;
    event.preventDefault();
    first.focus();
  }, []);

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusStep.current = false;
      headingRef.current?.focus();
    } else if (focusStep.current) {
      focusStep.current = false;
      stepRef.current?.focus();
    } else if (hadFocus.current && document.activeElement === document.body) {
      // The focused button left the page (reconcile options, Watch Professor trace, More help): keep focus in the
      // lesson, on the Screen 2 prompt or the screen heading.
      (stepRef.current ?? headingRef.current)?.focus();
    }
    hadFocus.current = false;
  });

  // Rail scroll cue: a bottom fade while more of the card is below the fold.
  const attemptId = state.attempt?.id ?? 0;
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
  }, [state.screen, attemptId]);

  useLayoutEffect(() => {
    if (!depthOpen) return;
    railRef.current?.querySelector<HTMLElement>(".il-depth-text")?.scrollIntoView({ block: "nearest" });
  }, [depthOpen]);

  // ── View ───────────────────────────────────────────────────────────────────────
  const { screen } = state;
  const index = SCREENS.indexOf(screen);
  const live = controlsLive(state);
  const lit = isLit(state);
  const pill = statusPill(state);
  const done = screenDone(state);
  const progressLabel = fill(IL5["il5.runner.progressAria"], { current: index + 1, total: SCREENS.length });

  const chips: ReactNode[] = [];
  if ((screen === "s2" || screen === "s4") && !live && !done) {
    chips.push(
      <span key="lock" className="il-chip il-chip-lock">
        <span aria-hidden="true">🔒︎</span>
        {IL5["il5.status.controlsLocked"]}
      </span>,
    );
  }
  if (screen === "s3") {
    const traceDone = s3TraceDone(state.s3);
    const switchDone = s3SwitchDone(state.s3);
    chips.push(
      <span key="trace" className="il-chip" data-chip="trace" data-state={traceDone ? "done" : "todo"}>
        {traceDone ? IL5["il5.s3.chipTraceDone"] : IL5["il5.s3.chipTraceNeeded"]}
      </span>,
      <span key="switch" className="il-chip" data-chip="switch" data-state={switchDone ? "done" : "todo"}>
        {switchDone ? IL5["il5.s3.chipSwitchDone"] : IL5["il5.s3.chipSwitchNeeded"]}
      </span>,
    );
  }

  const paneAria = screen === "s1" ? IL5["il5.s1.paneAria"] : screen === "s2" ? IL5["il5.s2.paneAria"] : screen === "s3" ? IL5["il5.s3.paneAria"] : screen === "s4" ? IL5["il5.s4.paneAria"] : IL5["il5.s5.paneAria"];
  const hint = s5Hint(state);
  const view = s5View(state);

  let stage: ReactNode;
  if (screen === "s1") stage = <FortScene on={state.lamp.switchClosed} zooming={zooming} onToggle={() => act({ type: "toggleSwitch" })} />;
  else if (screen === "s2") stage = <LampCutaway lamp={state.lamp} locked={!live} onSwitch={() => act({ type: "toggleSwitch" })} onWire={(wire) => act({ type: "toggleWire", wire })} />;
  else
    stage = (
      <LoopModel
        loop={state.loop}
        screen={screen}
        label={`${paneAria}. ${pill}.`}
        locked={!live}
        traced={state.s3.traced}
        onSegment={(i) => act({ type: "traceSegment", index: i })}
        profStep={state.s4.traceStep}
        profDone={state.s4.demoDone}
        profStatic={state.s4.instant || reduced}
        hintRegion={hint?.region ?? null}
        solved={!!view?.solved}
        onSwitch={() => act({ type: "toggleSwitch" })}
        onClip={(clip) => act({ type: "toggleClip", clip })}
      />
    );

  const benchPane = (
    <div className={`il-bench il5-bench ${screen === "s1" ? "il-bench-dark" : ""}`} data-screen={screen}>
      <div className="il-bench-top">
        <span className="il-pill" data-lit={lit ? "true" : "false"}>
          <span className="il-pill-dot" aria-hidden="true" />
          {pill}
        </span>
        <span className="il-chips">{chips}</span>
      </div>
      {stage}
      {screen === "s2" ? (
        // The note arrives with Test; its slot is held from the start so the stage never changes size.
        <p className="il-caption" data-reserve={state.s2.step === "predict" || state.s2.step === "why" ? "true" : undefined} aria-hidden={state.s2.step === "predict" || state.s2.step === "why" ? true : undefined}>
          {IL5["il5.s2.test.simNote"]}
        </p>
      ) : null}
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const heading = (
    <div className="il-meta">
      <h2 className="il-position il5-heading" id="il5-heading" tabIndex={-1} ref={headingRef} onKeyDown={tabToBench}>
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
          {IL5["il5.runner.depthToggle"]}
        </button>
        {depthOpen ? <p className="il-depth-text">{text}</p> : null}
      </div>
    ) : (
      <p className="il-depth-locked">
        <span aria-hidden="true">🔒︎ </span>
        {IL5["il5.runner.depthLocked"]}
      </p>
    );

  let rail: ReactNode;
  let primary: ReactNode;
  /** The standard footer: one button (Continue or the Screen 2 step button) with its lock line. `ready` is how the
   * button looks; the press itself is judged by the model on the latest state, so a press in the same tick as the
   * action that unlocked it counts, and a press on a locked button does nothing. */
  const footer = (label: string, ready: boolean, lock: string | null, onPress: () => void) => (
    <div className="il-primary">
      <button type="button" className="sio-btn sio-btn-primary" data-primary="true" aria-disabled={!ready} aria-describedby={!ready && lock ? "il-lock-line" : undefined} onClick={onPress}>
        {label}
      </button>
      {!ready && lock ? (
        <p className="il-lock-line" id="il-lock-line">
          {lock}
        </p>
      ) : null}
    </div>
  );

  if (screen === "s1") {
    rail = (
      <>
        {heading}
        {state.hasLit ? (
          <p className="il-text" data-s1={lampLit(state.lamp) ? "lit" : "off"}>
            {IL5[lampLit(state.lamp) ? "il5.s1.afterLit" : "il5.s1.afterLitOff"]}
          </p>
        ) : (
          <>
            <p className="il-text">{IL5["il5.s1.text"]}</p>
            <Prompt text={IL5["il5.s1.prompt"]} />
          </>
        )}
      </>
    );
    // During the zoom the button rests, with no lock line: the lamp is lit and the work is done.
    primary = footer(IL5["il5.runner.continue"], done && !zooming, done ? null : IL5["il5.s1.lockContinue"], goNext);
  } else if (screen === "s2") {
    const { s2 } = state;
    const stepIndex = S2_STEPS.findIndex((s) => s.id === s2.step);
    const summary = (withReason: boolean) => (
      <div className="il-summary il5-echo">
        <p>
          <strong>{IL5["il5.s2.yourPrediction"]}</strong>
          <span>{PREDICT_OPTIONS[s2.predict ?? UNSURE]}</span>
        </p>
        {withReason ? (
          <p>
            <strong>{IL5["il5.s2.yourReason"]}</strong>
            <span>{WHY_OPTIONS[s2.why ?? UNSURE]}</span>
          </p>
        ) : null}
      </div>
    );
    let body: ReactNode;
    if (s2.step === "predict") {
      body = (
        <>
          <StudentGuess chip={IL5["il5.s2.studentChipUntested"]} text={IL5["il5.s2.studentBet"]} held />
          <p className="il-stem" id="il5-predict-stem">
            {IL5["il5.s2.predict.stem"]}
          </p>
          <Choice name="il5-predict" options={PREDICT_OPTIONS} value={s2.predict} labelledBy="il5-predict-stem" onPick={(i) => act({ type: "pickPredict", index: i })} />
        </>
      );
      primary = footer(IL5["il5.runner.nextStep"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else if (s2.step === "why") {
      body = (
        <>
          {summary(false)}
          <p className="il-stem" id="il5-why-stem">
            {IL5["il5.s2.why.stem"]}
          </p>
          <Choice name="il5-why" options={WHY_OPTIONS} value={s2.why} labelledBy="il5-why-stem" onPick={(i) => act({ type: "pickWhy", index: i })} />
        </>
      );
      primary = footer(IL5["il5.s2.commitTest"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else if (s2.step === "test") {
      const nudge = s2Nudge(state);
      const retry = s2RetryText(state);
      body = (
        <>
          {summary(true)}
          {/* After an attempt that could not count, the same instruction is shown as the nudge. */}
          {retry ? (
            <p className="il-feedback" data-tone="hint" data-nudge="true" data-retry="true">
              {retry}
            </p>
          ) : (
            <p className="il-text">{IL5["il5.s2.test.text"]}</p>
          )}
          <Prompt text={s2TestPrompt(state)} done={s2Observed(s2)} />
          {nudge ? (
            <p className="il-feedback" data-tone="hint" data-nudge="true">
              {nudge}
            </p>
          ) : null}
        </>
      );
      primary = footer(IL5["il5.runner.nextStep"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else {
      const picked = s2.reconcile !== null;
      const nudge = s2Nudge(state);
      body = (
        <>
          <StudentGuess chip={IL5["il5.s2.studentChipDidNotHold"]} text={IL5[s2StudentKey(s2.observed)]} held={false} />
          {summary(true)}
          <p className="il-note il5-pair" data-pair={s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)}>
            {IL5[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)]}
          </p>
          <p className="il-stem" id="il5-reconcile-stem">
            {IL5["il5.s2.reconcile.stem"]}
          </p>
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={picked ? undefined : "il5-reconcile-stem"}>
            {RECONCILE_OPTIONS.map((option, i) => {
              const fits = i === RECONCILE_KEY;
              return picked ? (
                <div key={option} role="listitem" className="il-evidence" data-fits={fits ? "true" : "false"} data-picked={s2.reconcile === i ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">{option}</span>
                  <span className="il-badge" data-tone={fits ? "ok" : "bad"}>
                    {fits ? IL5["il5.s2.badgeFits"] : IL5["il5.s2.badgeCheck"]}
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
          {picked ? <Professor text={IL5["il5.s2.reconcile.explain"]} /> : null}
          {nudge ? (
            <p className="il-feedback" data-tone="hint" data-nudge="true">
              {nudge}
            </p>
          ) : null}
        </>
      );
      primary = footer(IL5["il5.runner.continue"], done, s2LockLine(state), goNext);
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
        <div className="il5-step" data-step={s2.step} data-picked={s2.reconcile !== null ? "true" : undefined} data-reconnect={s2.step === "explain" && s2Nudge(state) ? "true" : undefined} data-depth={depthOpen ? "true" : undefined} tabIndex={-1} ref={stepRef} onKeyDown={tabToBench}>
          {body}
        </div>
        {depth(IL5["il5.s2.eng"])}
      </>
    );
  } else if (screen === "s3") {
    const traceDone = s3TraceDone(state.s3);
    const nudge = s3Nudge(state.s3);
    rail = (
      <>
        {heading}
        <p className="il-text">{IL5["il5.s3.text"]}</p>
        <Prompt text={IL5["il5.s3.prompt"]} done={done} />
        <button type="button" className="sio-btn sio-btn-quiet il-btn-secondary" data-action="trace" aria-description={IL5["il5.s3.traceStepAria"]} aria-disabled={traceDone} onClick={() => !traceDone && act({ type: "traceNext" })}>
          {IL5["il5.s3.traceStepBtn"]}
        </button>
        {nudge ? (
          <p className="il-feedback" data-tone="hint" data-nudge="true">
            {nudge}
          </p>
        ) : null}
        {done ? <Professor text={IL5["il5.s3.explain"]} /> : null}
        {depth(IL5["il5.s3.eng"])}
      </>
    );
    primary = footer(IL5["il5.runner.continue"], done, IL5["il5.s3.lockContinue"], goNext);
  } else if (screen === "s4") {
    const { s4 } = state;
    const line = s4Line(state);
    rail = (
      <>
        {heading}
        <Professor text={s4.demoDone ? IL5["il5.s4.textRepair"] : IL5["il5.s4.textModel"]} />
        <ol className="il5-prof-steps">
          {[IL5["il5.s4.step1Label"], IL5["il5.s4.step2Label"]].map((label, i) => {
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
          // The trace runs by itself once started (with motion or as static steps), so the button rests until it ends.
          <button
            type="button"
            className="sio-btn sio-btn-quiet il-btn-secondary"
            data-action="prof-trace"
            aria-description={IL5["il5.s4.traceBtnAria"]}
            aria-disabled={s4.traceStep > 0 || undefined}
            onClick={() => act({ type: "profTrace", instant: reduced })}
          >
            {IL5["il5.s4.traceBtn"]}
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
    primary = footer(IL5["il5.runner.continue"], done, s4LockLine(state), goNext);
  } else {
    const attempt = state.attempt;
    const outcome = state.result?.outcome ?? null;
    const ended = !!view && (view.solved || outcome === "skipped");
    rail = view ? (
      <>
        {heading}
        {!view.solved ? <p className="il-text">{view.text}</p> : null}
        {view.solved ? (
          <p className="il-feedback" data-tone={attempt?.assisted || outcome === "skipped" ? "hint" : "ok"} data-solved={outcome ?? undefined}>
            {view.line}
          </p>
        ) : outcome === "skipped" ? null : (
          <>
            <Prompt text={IL5["il5.s5.prompt"]} />
            <p className="il-observation">{view.line}</p>
            {hint ? (
              <p className="il-feedback" data-tone="hint" data-hint={hint.level}>
                {hint.text}
              </p>
            ) : null}
            {attempt && attempt.hintLevel < 2 ? (
              <div className="il-help-row">
                <button type="button" className="sio-btn sio-btn-quiet il5-hint-btn" data-action="hint" onClick={() => act({ type: "hint" })}>
                  {attempt.hintLevel === 0 ? IL5["il5.s5.showHintBtn"] : IL5["il5.s5.moreHelpBtn"]}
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
            <span className="sio-upnext-label">{IL5["il5.runner.upNext"]}</span>
            <span className="sio-upnext-title">{IL5["il5.runner.nextTitle"]}</span>
            <span className="sio-upnext-text">{IL5["il5.s5.nextMystery"]}</span>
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
          {IL5["il5.runner.nextComingSoon"]}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" data-action="restart" onClick={() => act({ type: "restart" })}>
          {IL5["il5.runner.replayStart"]}
        </button>
      </div>
    ) : null;
  }

  // QA-only skip (?review=1), in the top bar so the rail is the learner's rail: every screen before the end of
  // Screen 5. Skipping voids this run's XP.
  const canSkip = reviewMode && !(screen === "s5" && (state.attempt?.solved || state.result));
  const skipButton = canSkip ? (
    <button type="button" className="sio-btn sio-btn-quiet il-skip" data-action="skip" onClick={() => act({ type: "skip" })}>
      {IL5["il5.runner.nextPage"]}
    </button>
  ) : null;

  return (
    <div ref={rootRef} className="sio-root sio-shell il-root il5-root" data-reduced-motion={reduced ? "true" : "false"} data-screen={screen} data-ended={screen === "s5" && (state.attempt?.solved || state.result) ? "true" : undefined}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={IL5["il5.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{IL5["il5.meta.chapter"]}</span>
          <h1 className="sio-lesson-name">{IL5["il5.meta.title"]}</h1>
        </div>
        <div className="sio-progress" role="img" aria-label={progressLabel}>
          {SCREENS.map((id, i) => (
            <span key={id} className="sio-seg" data-state={i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
        <span className="sio-qa-tag">{IL5["il5.runner.qaBadge"]}</span>
        {skipButton}
        <button type="button" className="sio-icon-btn" aria-pressed={!sfxMuted} aria-label={sfxMuted ? IL5["il5.runner.soundOnAria"] : IL5["il5.runner.soundOffAria"]} onClick={() => progress.toggleSound()}>
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      <main className="sio-main il-main">
        <section className="sio-bench-pane" aria-label={paneAria}>
          {benchPane}
          <p className="sr-only" aria-live="polite" data-live="true">
            {state.live}
          </p>
        </section>
        <aside className="sio-rail" aria-labelledby="il5-heading">
          <div className="sio-card il-card" key={`${screen}-${attemptId}`}>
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
        <span className="il-guess-name">{IL5["il5.s2.studentGuessLabel"]}</span>
        <span className="il-guess-chip">{chip}</span>
      </div>
      <p>{text}</p>
    </div>
  );
}

function Professor({ text }: { text: string }) {
  return (
    <div className="il-prof">
      <div className="il-prof-head">
        <img src={PORTRAIT.professor} alt="" width={30} height={30} />
        <span>{IL5["il5.char.professor"]}</span>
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

export default InstantLoop5Lesson;
