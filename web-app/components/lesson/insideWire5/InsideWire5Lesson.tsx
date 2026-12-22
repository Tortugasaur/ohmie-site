"use client";

// Inside the Wire, five screens: the private desktop lesson on /qa/section1-l2 (Section 1 lesson 2, item 641).
//   1 Explore   the extension clip grips the plastic jacket; move it to the bare copper tip
//   2 Discover  four everyday samples across the gap, one prompt at a time: Predict, Why?, Test, Explain
//   3 Model     the same wire cut open: inspect copper core and plastic jacket, flip the switch
//   4 Guided    Professor Ohmie's two-step wire check, then both clips on bare copper
//   5 Check     four cables, no cues: connect the safe insulated wire, probe its cover, Check fort extension
// Every rule lives in the pure model (lib/lesson/insideWire5/lesson.ts). This component keeps the latest state in a
// ref and applies each action to it at once, so two actions in one tick both count in order. All learner-facing words
// come from the copy contract. The QA route saves nothing.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import Link from "next/link";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { L2 } from "@/lib/lesson/insideWire5/contract";
import {
  MODE_NAMES,
  PREDICT_OPTIONS,
  RECONCILE_KEY,
  RECONCILE_OPTIONS,
  SCREENS,
  UNSURE,
  WHY_OPTIONS,
  canAdvance,
  controlsLive,
  depthUnlocked,
  isLit,
  probeReading,
  probeStatus,
  s1PromptKey,
  s1SceneAriaKey,
  s1TextKey,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2PromptKey,
  s2TestDone,
  s3Done,
  s3LayersDone,
  s3Nudge,
  s3SwitchDone,
  s4Line,
  s4LockLine,
  s4PromptKey,
  s4TraceBtnKey,
  s5Hint,
  s5PromptKey,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  s3CaptionKey,
  type Action,
  type Lesson,
  type S2Step,
} from "@/lib/lesson/insideWire5/lesson";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { Bench } from "./Bench";
import "./insideWire5.css";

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

/** Screen 4: how long the worked check rests on step 1 before it moves to step 2 by itself. */
const PROF_STEP_MS = 1300;
/** Screen 4: how long step 2 (the cover probe on the jacket) shows before the repair opens. */
const PROF_PROBE_MS = 1100;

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

/* Browser text size. The lesson's text is sized in px, so a larger text setting would not reach it. The ratio of
   the root font size to the 16 px default is returned (1 at the default), and the lesson root is zoomed by it and
   reflows, so a larger text setting acts as page zoom for the lesson. A hidden probe one rem wide is watched, so a
   change made while the lesson is open is followed at once, with no resize or reload. */
function useTextZoom(): number {
  const [ratio, setRatio] = useState(1);
  useLayoutEffect(() => {
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;left:0;top:0;width:1rem;height:1px;visibility:hidden;pointer-events:none;";
    document.body.appendChild(probe);
    const read = () => {
      const px = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
      const next = Number.isFinite(px) ? Math.min(3, Math.max(1, px / 16)) : 1;
      setRatio(next > 1.01 ? Math.round(next * 100) / 100 : 1);
    };
    read();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(read) : null;
    ro?.observe(probe);
    window.addEventListener("resize", read);
    window.addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      ro?.disconnect();
      probe.remove();
      window.removeEventListener("resize", read);
      window.removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);
  return ratio;
}

const S2_STEPS: Array<{ id: S2Step; label: string }> = [
  { id: "predict", label: L2["l2.s2.stepPredict"] },
  { id: "why", label: L2["l2.s2.stepWhy"] },
  { id: "test", label: L2["l2.s2.stepTest"] },
  { id: "explain", label: L2["l2.s2.stepExplain"] },
];

const PANE_ARIA = { s1: L2["l2.s1.paneAria"], s2: L2["l2.s2.paneAria"], s3: L2["l2.s3.paneAria"], s4: L2["l2.s4.paneAria"], s5: L2["l2.s5.paneAria"] } as const;

export function InsideWire5Lesson() {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useReducedMotion();
  const textZoom = useTextZoom();

  const [state, setState] = useState<Lesson>(startLesson);
  /** The latest state, ahead of React's render: every action steps from here. */
  const latest = useRef(state);
  /** What the polite live region says. `seq` moves on every announcement, so the same words said twice (a second
   * rejected Check, a second probe) replace the node and are announced again. */
  const [said, setSaid] = useState({ text: "", seq: 0 });
  const [depthOpen, setDepthOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [railMore, setRailMore] = useState(false);
  const [benchMore, setBenchMore] = useState("");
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

    // Focus: a new screen, a fresh deal or a restart goes to the heading; a new Screen 2 step goes to its prompt.
    // A Screen 5 solve locks the bench, so focus leaves the pressed button for the heading above the result.
    const s5Solved = after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved;
    if (after.screen !== before.screen || (after.attempt?.id ?? 0) !== (before.attempt?.id ?? 0)) {
      focusHeading.current = true;
      setDepthOpen(false);
    } else if (after.s2.step !== before.s2.step) focusStep.current = true;
    else if (s5Solved && hadFocus.current) focusHeading.current = true;

    // Live region. A Screen 2 step that takes focus (a new step, or the reconcile pick made from the keyboard or by a
    // click, whose buttons then leave the page) is read once, from the focused step's own name, so the live region
    // stays quiet for it. Picking a Predict or Why option writes no line.
    const stepTakesFocus = focusStep.current || (action.type === "reconcile" && hadFocus.current);
    if (action.type !== "pickPredict" && action.type !== "pickWhy") setSaid((prev) => ({ text: stepTakesFocus ? "" : after.live, seq: prev.seq + 1 }));

    // Sound.
    const play = (file: string) => playSoundFile(file, 0.6);
    const solvedNow = (after.screen === "s4" && after.s4.done && !before.s4.done) || s5Solved;
    if (solvedNow) {
      play(SOUNDS.fixed);
      if (after.screen === "s5" && (after.result?.xp ?? 0) > 0) playSfx("complete");
    } else if (action.type === "toggleSwitch") play(after.bench.switchClosed && !isLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
    else if (action.type === "moveClip") play(after.bench[action.clip] === "open" ? SOUNDS.clipOff : SOUNDS.clipOn);
    else if (action.type === "placeSample" || action.type === "selectWire") play(SOUNDS.clipOn);
    else if (action.type === "inspect" || action.type === "probe" || action.type === "profCheck" || action.type === "hint") play(SOUNDS.look);
    else if (action.type === "reconcile" && action.index === RECONCILE_KEY) play(SOUNDS.right);
    // A Check fort extension that did not pass: every rejected press is heard, the second one too.
    else if (action.type === "check") play(SOUNDS.switchDark);
    return after;
  }, []);

  // Screen 4: the animated worked check moves from step 1 to step 2 by itself, and the repair opens only when step 2
  // has been on show for its full time. No press can shorten either wait (the model ignores it). Under reduced motion
  // each step is a static highlight, the learner presses the button again, and the repair opens at once.
  const demoStep = state.screen === "s4" ? state.s4.demoStep : 0;
  const demoWaiting = state.screen === "s4" && !state.s4.instant && !state.s4.demoDone;
  useEffect(() => {
    if (!demoWaiting || demoStep === 0) return;
    const timer = window.setTimeout(() => act({ type: demoStep === 1 ? "profCheckAuto" : "profCheckDone" }), demoStep === 1 ? PROF_STEP_MS : PROF_PROBE_MS);
    return () => window.clearTimeout(timer);
  }, [act, demoStep, demoWaiting]);

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusStep.current = false;
      headingRef.current?.focus();
    } else if (focusStep.current) {
      focusStep.current = false;
      stepRef.current?.focus();
    } else if (hadFocus.current && document.activeElement === document.body) {
      // The focused button left the page (reconcile options, Watch Professor check, More help, a rack cell): keep
      // focus in the lesson, on the Screen 2 prompt or the screen heading.
      (stepRef.current ?? headingRef.current)?.focus();
    }
    hadFocus.current = false;
  });

  // Bench scroll cue: on a window narrower than the stage the bench scrolls sideways; mark the edge that has more.
  useEffect(() => {
    const el = rootRef.current?.querySelector<HTMLElement>(".il-stage-wrap");
    if (!el) return;
    const check = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setBenchMore([left ? "left" : "", right ? "right" : ""].filter(Boolean).join(" "));
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, [state.screen, textZoom]);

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
  const progressLabel = fill(L2["l2.runner.progressAria"], { current: index + 1, total: SCREENS.length });
  const view = s5View(state);
  const hint = s5Hint(state);
  const ended = screen === "s5" && !!(state.attempt?.solved || state.result);

  const chips: ReactNode[] = [];
  if ((screen === "s2" || screen === "s4") && !live && !done) {
    chips.push(
      <span key="lock" className="il-chip il-chip-lock" id="iw5-controls-locked">
        <span aria-hidden="true">🔒︎</span>
        {L2["l2.status.controlsLocked"]}
      </span>,
    );
  }
  if (screen === "s3") {
    const layersDone = s3LayersDone(state.s3);
    const switchDone = s3SwitchDone(state.s3);
    chips.push(
      <span key="layers" className="il-chip" data-chip="layers" data-state={layersDone ? "done" : "todo"}>
        {layersDone ? L2["l2.s3.chipLayersDone"] : L2["l2.s3.chipLayersNeeded"]}
      </span>,
      <span key="switch" className="il-chip" data-chip="switch" data-state={switchDone ? "done" : "todo"}>
        {switchDone ? L2["l2.s3.chipSwitchDone"] : L2["l2.s3.chipSwitchNeeded"]}
      </span>,
    );
  }
  if ((screen === "s4" || screen === "s5") && !(screen === "s5" && state.attempt?.solved)) {
    const reading = probeReading(state);
    chips.push(
      <span key="probe" className="il-chip iw5-probe-chip" data-chip="probe" data-reading={reading ?? "none"}>
        {reading === "lit" ? <span aria-hidden="true">⚠︎</span> : null}
        {probeStatus(reading)}
      </span>,
    );
  }

  /** Locked stage controls say why: the "Controls locked" chip and, while it is on the page, the line under the
   *  rail's button (a picked Predict or Why choice opens the button and takes that line away). */
  const stageLocked = (screen === "s2" || screen === "s4") && !live && !done;
  let lockLineShown = false;
  const stageLabel = screen === "s1" ? L2[s1SceneAriaKey(state)] : `${PANE_ARIA[screen]}. ${pill}.`;
  const caption = screen === "s3" ? s3CaptionKey(state) : null;

  const benchPaneFor = (lockedBy: string | undefined) => (
    <div className="il-bench il5-bench iw5-bench" data-screen={screen} data-more-x={benchMore || undefined}>
      <div className="il-bench-top">
        <span className="il-pill" data-lit={lit ? "true" : "false"}>
          <span className="il-pill-dot" aria-hidden="true" />
          {pill}
        </span>
        <span className="il-chips">{chips}</span>
      </div>
      {/* The frame is the stage's own box under the status row: the sideways-scroll cues are drawn on its edges. */}
      <div className="iw5-stage-frame">
        <Bench state={state} label={stageLabel} reduced={reduced} lockedBy={lockedBy} act={act} />
      </div>
      {screen === "s3" ? (
        // The caption arrives with the first inspected layer; its slot is held from the start so the stage never
        // changes size.
        <p className="il-caption iw5-caption" data-reserve={caption ? undefined : "true"} aria-hidden={caption ? undefined : true}>
          {L2[caption ?? "l2.s3.copperCaptionOff"]}
        </p>
      ) : null}
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const heading = (
    <div className="il-meta">
      <h2 className="il-position il5-heading" id="iw5-heading" tabIndex={-1} ref={headingRef}>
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
          {L2["l2.runner.depthToggle"]}
        </button>
        {depthOpen ? <p className="il-depth-text">{text}</p> : null}
      </div>
    ) : (
      <p className="il-depth-locked">
        <span aria-hidden="true">🔒︎ </span>
        {L2["l2.runner.depthLocked"]}
      </p>
    );

  const nudgeLine = (text: string | null) =>
    text ? (
      <p className="il-feedback" id="iw5-nudge" data-tone="hint" data-nudge="true">
        {text}
      </p>
    ) : null;

  let rail: ReactNode;
  let primary: ReactNode;
  /** The standard footer: one button (Continue, the Screen 2 step button or Check fort extension) with its lock line. */
  const footer = (label: string, ready: boolean, lock: string | null, onPress: () => void, action = "primary", describedBy?: string) => {
    if (!ready && lock) lockLineShown = true;
    return (
      <div className="il-primary">
        <button type="button" className="sio-btn sio-btn-primary" data-primary="true" data-action={action} aria-disabled={!ready} aria-describedby={ready ? undefined : lock ? "il-lock-line" : describedBy} onClick={() => ready && onPress()}>
          {label}
        </button>
        {!ready && lock ? (
          <p className="il-lock-line" id="il-lock-line">
            {lock}
          </p>
        ) : null}
    </div>
    );
  };
  const goNext = () => act({ type: "continue" });

  if (screen === "s1") {
    rail = (
      <>
        {heading}
        <p className="il-text" data-s1-text={s1TextKey(state)}>
          {L2[s1TextKey(state)]}
        </p>
        {lit ? null : <Prompt text={L2[s1PromptKey(state)]} />}
      </>
    );
    primary = footer(L2["l2.runner.continue"], done, L2["l2.s1.lockContinue"], goNext);
  } else if (screen === "s2") {
    const { s2 } = state;
    const stepIndex = S2_STEPS.findIndex((s) => s.id === s2.step);
    const pairKey = s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE);
    const summary = (withReason: boolean) => (
      <div className="il-summary il5-echo">
        <p>
          <strong>{L2["l2.s2.yourPrediction"]}</strong>
          <span>{PREDICT_OPTIONS[s2.predict ?? UNSURE]}</span>
        </p>
        {withReason ? (
          <p>
            <strong>{L2["l2.s2.yourReason"]}</strong>
            <span>{WHY_OPTIONS[s2.why ?? UNSURE]}</span>
          </p>
        ) : null}
      </div>
    );
    let body: ReactNode;
    /** The step takes focus when it opens: these lines are its name, read once. */
    let stepName: string;
    if (s2.step === "predict") {
      stepName = "iw5-predict-stem";
      body = (
        <>
          <StudentGuess chip={L2["l2.s2.studentChipUntested"]} text={L2["l2.s2.studentBet"]} held />
          <p className="il-stem" id="iw5-predict-stem">
            {L2["l2.s2.predict.stem"]}
          </p>
          <Choice name="iw5-predict" options={PREDICT_OPTIONS} value={s2.predict} labelledBy="iw5-predict-stem" onPick={(i) => act({ type: "pickPredict", index: i })} />
        </>
      );
      primary = footer(L2["l2.runner.nextStep"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else if (s2.step === "why") {
      stepName = "iw5-why-stem";
      body = (
        <>
          {summary(false)}
          <p className="il-stem" id="iw5-why-stem">
            {L2["l2.s2.why.stem"]}
          </p>
          <Choice name="iw5-why" options={WHY_OPTIONS} value={s2.why} labelledBy="iw5-why-stem" onPick={(i) => act({ type: "pickWhy", index: i })} />
        </>
      );
      primary = footer(L2["l2.s2.commitTest"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else if (s2.step === "test") {
      // The nudge line is part of the step's name only while it is on the page.
      stepName = s2Nudge(state) ? "iw5-test-text iw5-nudge" : "iw5-test-text";
      body = (
        <>
          {summary(true)}
          <p className="il-text" id="iw5-test-text">
            {L2["l2.s2.test.text"]}
          </p>
          <Prompt text={L2[s2PromptKey(state)]} done={s2TestDone(s2)} />
          {nudgeLine(s2Nudge(state))}
        </>
      );
      primary = footer(L2["l2.runner.nextStep"], canAdvance(state), s2LockLine(state), () => act({ type: "advance" }));
    } else {
      const picked = s2.reconcile !== null;
      stepName = picked ? "iw5-picked iw5-prof-text" : "iw5-guess-text iw5-pair iw5-reconcile-stem";
      body = (
        <>
          <StudentGuess chip={L2["l2.s2.studentChipDidNotHold"]} text={L2["l2.s2.studentDidNotHold"]} held={false} />
          {summary(true)}
          <p className="il-note il5-pair" id="iw5-pair" data-pair={pairKey}>
            {L2[pairKey]}
          </p>
          <p className="il-stem" id="iw5-reconcile-stem">
            {L2["l2.s2.reconcile.stem"]}
          </p>
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={picked ? undefined : "iw5-reconcile-stem"}>
            {RECONCILE_OPTIONS.map((option, i) => {
              const fits = i === RECONCILE_KEY;
              return picked ? (
                <div key={option} role="listitem" id={s2.reconcile === i ? "iw5-picked" : undefined} className="il-evidence" data-fits={fits ? "true" : "false"} data-picked={s2.reconcile === i ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">{option}</span>
                  <span className="il-badge" data-tone={fits ? "ok" : "bad"}>
                    {fits ? L2["l2.s2.badgeFits"] : L2["l2.s2.badgeCheck"]}
                  </span>
                </div>
              ) : (
                <button key={option} type="button" className="il-option il-option-btn" data-reconcile={i} onClick={() => act({ type: "reconcile", index: i })}>
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
          {picked ? <Professor text={L2["l2.s2.reconcile.explain"]} id="iw5-prof-text" /> : null}
        </>
      );
      primary = footer(L2["l2.runner.continue"], done, s2LockLine(state), goNext);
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
        <div className="il5-step" role="group" aria-labelledby={stepName} data-step={s2.step} data-picked={s2.reconcile !== null ? "true" : undefined} tabIndex={-1} ref={stepRef}>
          {body}
        </div>
        {depth(L2["l2.s2.eng"])}
      </>
    );
  } else if (screen === "s3") {
    rail = (
      <>
        {heading}
        <p className="il-text">{L2["l2.s3.text"]}</p>
        <Prompt text={L2["l2.s3.prompt"]} done={done} />
        {nudgeLine(s3Nudge(state))}
        {s3Done(state.s3) ? <Professor text={L2["l2.s3.explain"]} /> : null}
        {depth(L2["l2.s3.eng"])}
      </>
    );
    primary = footer(L2["l2.runner.continue"], done, L2["l2.s3.lockContinue"], goNext);
  } else if (screen === "s4") {
    const { s4 } = state;
    const line = s4Line(state);
    rail = (
      <>
        {heading}
        <Professor text={s4.demoDone ? L2["l2.s4.textRepair"] : L2["l2.s4.textModel"]} />
        <ol className="il5-prof-steps">
          {[L2["l2.s4.step1Label"], L2["l2.s4.step2Label"]].map((label, i) => {
            const n = i + 1;
            const stepState = s4.demoStep > n || (s4.demoDone && n === 2) ? "done" : s4.demoStep === n ? "current" : "todo";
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
          <span id="iw5-desc-prof-check" hidden>
            {L2["l2.s4.traceBtnAria"]}
          </span>
        ) : null}
        {!s4.demoDone ? (
          // An animated check runs by itself once started, so the button rests until it ends. Static steps (reduced
          // motion) take one press each: step 1, step 2 with the cover probe result, then the hand over.
          <button
            type="button"
            className="sio-btn sio-btn-quiet il-btn-secondary"
            data-action="prof-check"
            aria-describedby="iw5-desc-prof-check"
            aria-disabled={(s4.demoStep > 0 && !s4.instant) || undefined}
            onClick={() => act({ type: "profCheck", instant: reduced })}
          >
            {L2[s4TraceBtnKey(state)]}
          </button>
        ) : (
          <Prompt text={L2[s4PromptKey(state)]} done={s4.done} />
        )}
        {line ? (
          <p className="il-feedback" data-tone={s4.done ? "ok" : "hint"} data-s4-line="true">
            {line}
          </p>
        ) : null}
        {s4.demoStep === 2 ? <p className="il-note iw5-probe-note">{L2["l2.s4.coverProbeNote"]}</p> : null}
      </>
    );
    primary = footer(L2["l2.runner.continue"], done, s4LockLine(state), goNext);
  } else {
    const attempt = state.attempt;
    const outcome = state.result?.outcome ?? null;
    rail = view ? (
      <>
        {heading}
        {!view.solved ? <p className="il-text">{view.text}</p> : null}
        {view.solved ? (
          <p className="il-feedback" data-tone={attempt?.assisted || outcome === "skipped" || outcome === "recovered" ? "hint" : "ok"} data-solved={outcome ?? undefined}>
            {view.line}
          </p>
        ) : outcome === "skipped" ? null : (
          <>
            <Prompt text={L2[s5PromptKey(state)]} id="iw5-s5-prompt" />
            <p className="il-observation" data-check={attempt?.feedback ?? "none"}>
              {view.line}
            </p>
            {hint ? (
              <p className="il-feedback" data-tone="hint" data-hint={hint.level}>
                {hint.text}
              </p>
            ) : null}
            {attempt && attempt.hintLevel < 2 ? (
              <div className="il-help-row">
                <button type="button" className="sio-btn sio-btn-quiet il5-hint-btn" data-action="hint" onClick={() => act({ type: "hint" })}>
                  {attempt.hintLevel === 0 ? L2["l2.s5.showHintBtn"] : L2["l2.s5.moreHelpBtn"]}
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
            <span className="sio-upnext-label">{L2["l2.runner.upNext"]}</span>
            <span className="sio-upnext-title">{L2["l2.runner.nextTitle"]}</span>
            <span className="sio-upnext-text">{L2["l2.s5.nextMystery"]}</span>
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
        {/* The next lesson stays locked in this private preview. */}
        <button type="button" className="sio-btn sio-btn-leaf" data-action="coming-soon" aria-disabled="true" aria-describedby="iw5-next-locked">
          {L2["l2.runner.nextComingSoon"]}
        </button>
        <span className="sr-only" id="iw5-next-locked">
          {L2["l2.runner.nextLockedAria"]}
        </span>
        <button type="button" className="sio-btn sio-btn-quiet" data-action="restart" onClick={() => act({ type: "restart" })}>
          {L2["l2.runner.replayStart"]}
        </button>
      </div>
    ) : (
      // Check fort extension is ready as soon as any wire lies in the gap, whichever wire it is.
      footer(L2["l2.s5.checkExtensionBtn"], !!attempt && attempt.selected !== null, null, () => act({ type: "check" }), "check", "iw5-s5-prompt")
    );
  }

  // QA-only skip (?review=1), in the top bar so the rail is the learner's rail: every screen before the end of
  // Screen 5. Skipping voids this run's XP.
  const skipButton =
    reviewMode && !ended ? (
      <button type="button" className="sio-btn sio-btn-quiet il-skip" data-action="skip" onClick={() => act({ type: "skip" })}>
        {L2["l2.runner.nextPage"]}
      </button>
    ) : null;

  /** Keyboard focus on a stage control: the browser does not scroll a sideways-scrolling bench far enough to clear
   *  the edge cue (or at all, for a control that is partly in view), so the lesson scrolls it whole into view. The
   *  control's scroll margin (insideWire5.css) keeps its focus ring clear of the cue. A pointer press scrolls nothing. */
  const showFocusedStageControl = (event: FocusEvent<HTMLElement>) => {
    const el = event.target;
    if (el.matches(".il-stage-wrap .il-hit:focus-visible")) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const benchPane = benchPaneFor(stageLocked ? (lockLineShown ? "iw5-controls-locked il-lock-line" : "iw5-controls-locked") : undefined);

  return (
    <div ref={rootRef} className="sio-root sio-shell il-root il5-root iw5-root" data-reduced-motion={reduced ? "true" : "false"} data-screen={screen} data-ended={ended ? "true" : undefined} data-reflow={textZoom > 1 ? "true" : undefined} onFocus={showFocusedStageControl} style={textZoom > 1 ? { zoom: textZoom } : undefined}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={L2["l2.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{L2["l2.meta.chapter"]}</span>
          <h1 className="sio-lesson-name">{L2["l2.meta.title"]}</h1>
        </div>
        <div className="sio-progress" role="img" aria-label={progressLabel}>
          {SCREENS.map((id, i) => (
            <span key={id} className="sio-seg" data-state={i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
        <span className="sio-qa-tag">{L2["l2.runner.qaBadge"]}</span>
        {skipButton}
        {/* One fixed name with a pressed state; the tooltip says what a press does next. */}
        <button type="button" className="sio-icon-btn" data-action="sound" aria-pressed={!sfxMuted} aria-label={L2["l2.runner.soundAria"]} title={sfxMuted ? L2["l2.runner.soundOnAria"] : L2["l2.runner.soundOffAria"]} onClick={() => progress.toggleSound()}>
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      <main className="sio-main il-main">
        <section className="sio-bench-pane" aria-label={PANE_ARIA[screen]}>
          {benchPane}
          <p className="sr-only" aria-live="polite" aria-atomic="true" data-live="true" data-seq={said.seq}>
            <span key={said.seq}>{said.text}</span>
          </p>
        </section>
        <aside className="sio-rail" aria-labelledby="iw5-heading">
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

function Prompt({ text, done = false, id }: { text: string; done?: boolean; id?: string }) {
  return (
    <p className="il-prompt" data-done={done ? "true" : "false"}>
      <span aria-hidden="true" className="il-prompt-mark">
        {done ? "✓" : "→"}
      </span>
      {/* The id sits on the words alone, so a control described by this line never reads the mark. */}
      <span id={id}>{text}</span>
    </p>
  );
}

function StudentGuess({ chip, text, held }: { chip: string; text: string; held: boolean }) {
  return (
    <div className="il-guess" data-chip={held ? "untested" : "didNotHold"}>
      <div className="il-guess-head">
        <img src={PORTRAIT.student} alt="" width={28} height={28} />
        <span className="il-guess-name">{L2["l2.s2.studentGuessLabel"]}</span>
        <span className="il-guess-chip">{chip}</span>
      </div>
      <p id={held ? undefined : "iw5-guess-text"}>{text}</p>
    </div>
  );
}

function Professor({ text, id }: { text: string; id?: string }) {
  return (
    <div className="il-prof">
      <div className="il-prof-head">
        <img src={PORTRAIT.professor} alt="" width={36} height={36} />
        <span>{L2["l2.char.professor"]}</span>
      </div>
      <p className="il-prof-text" id={id}>
        {text}
      </p>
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

export default InsideWire5Lesson;
