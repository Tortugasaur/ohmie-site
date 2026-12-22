"use client";

// Build a Beacon, five screens: the private desktop lesson on /qa/section1-l4 (Section 1 lesson 4, item 643).
//   1 Explore   two continuity probes on a bare breadboard: one connected pair, one unconnected pair
//   2 Discover  across the trench, one prompt at a time: Predict, Why?, Test, Explain
//   3 Model     the same board with its plastic peeled back: toggle the cutaway, inspect three zones
//   4 Guided    Professor Ohmie's worked build, then the learner's LED and return jumper
//   5 Check     an open board, no cues: any electrically valid protected layout; opt-in hints; fort entrance lit
// Every rule lives in the pure model (lib/lesson/buildBeacon/lesson.ts). This component keeps the latest state in a
// ref and applies each action to it at once, so two actions in one tick both count, in order. All learner-facing
// words come from the copy contract. The QA route saves nothing.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { L4 } from "@/lib/lesson/buildBeacon/contract";
import { LAYOUTS, STACKED_QUERY, type LayoutId } from "@/lib/lesson/buildBeacon/geometry";
import {
  MODE_NAMES,
  PREDICT_OPTIONS,
  RECONCILE_KEY,
  RECONCILE_OPTIONS,
  S2_REQUIRED,
  S4_STEP_LABELS,
  SCREENS,
  WHY_OPTIONS,
  ZONES,
  canAdvance,
  controlsLive,
  depthUnlocked,
  fill,
  isLit,
  otherRailsAria,
  s3LockLine,
  s3StageLine,
  powerLabel,
  reading,
  s1Done,
  s2FeedbackKey,
  s2LockLine,
  s2Observed,
  s3Done,
  s3Nudge,
  s3ZonesDone,
  s4Line,
  s4LockLine,
  s4BuildText,
  s4Prompt,
  s4Steps,
  s5Hint,
  s5View,
  screenDone,
  setupAria,
  startLesson,
  statusPill,
  step,
  type Action,
  type Lesson,
  type S2Reading,
  type S2Step,
  type Zone,
} from "@/lib/lesson/buildBeacon/lesson";
import { reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { Bench } from "./Bench";
import "./buildBeacon.css";

const SOUNDS = { switch: "ff_mode.wav", switchDark: "ff_probe_dead.wav", seat: "ff_fix.wav", lift: "ff_open.wav", look: "ff_look.wav", lit: "ff_found.wav", right: "answer_right.wav" } as const;
const PORTRAIT = { student: "/lesson/instant-loop/student-ohmie-rest-72.png", professor: "/lesson/instant-loop/professor-ohmie-80.png" } as const;
/** Screen 4: how long each step of the worked build rests before the next arrives by itself. */
/** Actions that never make an announcement of their own: a radio choice leaves the live line as it was. */
const QUIET_ACTIONS: ReadonlySet<string> = new Set(["pickPredict", "pickWhy"]);
const PROF_STEP_MS = 1300;
/** Screen 4: how long Professor Ohmie's lit beacon stays before the board is handed over. */
const PROF_LIT_MS = 1900;
const UNSURE = 3;

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [query]);
  return matches;
}

/** Text size at or above this share of the default switches the lesson to its large-text layout. */
const LARGE_TEXT = 1.2;
/** The reader's text size against the 16 px default: 1 at the default, 2 at 200 %. It follows the root font size as
 * it changes (a 1rem probe is watched), which no media query reports. */
function useTextScale(): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    if (typeof window === "undefined" || typeof ResizeObserver !== "function") return;
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:1rem;height:1rem;top:0;left:0";
    document.body.appendChild(probe);
    const read = () => {
      const px = probe.getBoundingClientRect().width;
      if (px > 0) setScale(Math.round((px / 16) * 100) / 100);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(probe);
    return () => {
      ro.disconnect();
      probe.remove();
    };
  }, []);
  return scale;
}

const S2_STEPS: Array<{ id: S2Step; label: string }> = [
  { id: "predict", label: L4["l4.s2.stepPredict"] },
  { id: "why", label: L4["l4.s2.stepWhy"] },
  { id: "test", label: L4["l4.s2.stepTest"] },
  { id: "explain", label: L4["l4.s2.stepExplain"] },
];
const S2_CHIPS: Record<S2Reading, { todo: string; done: string }> = {
  strip: { todo: L4["l4.s2.chipHalfRowNeeded"], done: L4["l4.s2.chipHalfRowDone"] },
  trench: { todo: L4["l4.s2.chipTrenchNeeded"], done: L4["l4.s2.chipTrenchDone"] },
  rows: { todo: L4["l4.s2.chipRowsNeeded"], done: L4["l4.s2.chipRowsDone"] },
};
const ZONE_BUTTONS: Record<Zone, string> = { row: L4["l4.s3.zoneRowBtn"], trench: L4["l4.s3.zoneTrenchBtn"], rail: L4["l4.s3.zoneRailBtn"] };
const PANE_ARIA = { s1: L4["l4.s1.paneAria"], s2: L4["l4.s2.paneAria"], s3: L4["l4.s3.paneAria"], s4: L4["l4.s4.paneAria"], s5: L4["l4.s5.paneAria"] } as const;

export function BuildBeaconLesson() {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  // Large text (120 % and up): one column, the stacked stage grown by the same factor as the words, and the page
  // scrolls. Below that the rail and the top bar alone follow the text size.
  const textScale = useTextScale();
  const largeText = textScale >= LARGE_TEXT;
  const stackedWindow = useMedia(STACKED_QUERY);
  const layoutId: LayoutId = stackedWindow || largeText ? "stacked" : "landscape";
  const layout = LAYOUTS[layoutId];

  const [state, setState] = useState<Lesson>(startLesson);
  /** The latest state, ahead of React's render: every action steps from here. */
  const latest = useRef(state);
  /** A bench announcement that is not a model change (a keyboard step over the trench). */
  const [note, setNote] = useState<string | null>(null);
  /** Counts announcements: the live region's text is put in afresh each time, so the same line said twice in a row is
   * a new node both times and is spoken both times. */
  const [said, setSaid] = useState(0);
  const announce = useCallback((text: string | null) => {
    setNote(text);
    setSaid((n) => n + 1);
  }, []);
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
    // A new announcement only when the action made one: a choice that leaves the line alone repeats nothing, and a
    // bench note said before it (a keyboard step over the trench) stays as it is rather than giving way to an old
    // line.
    if (after.live !== before.live || !QUIET_ACTIONS.has(action.type)) {
      setNote(null);
      setSaid((n) => n + 1);
    }
    hadFocus.current = !!rootRef.current?.contains(document.activeElement);

    // Focus: a new screen, a fresh deal or a restart goes to the heading; a new Screen 2 step goes to its prompt. A
    // Screen 5 solve locks the bench, so focus leaves the pressed control for the heading above the result.
    const s5Solved = after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved;
    if (after.screen !== before.screen || (after.attempt?.id ?? 0) !== (before.attempt?.id ?? 0)) {
      focusHeading.current = true;
      setDepthOpen(false);
    } else if (after.s2.step !== before.s2.step) focusStep.current = true;
    else if (s5Solved && hadFocus.current) focusHeading.current = true;

    const play = (file: string) => playSoundFile(file, 0.6);
    const solvedNow = (after.screen === "s4" && after.s4.done && !before.s4.done) || s5Solved;
    if (solvedNow) {
      play(SOUNDS.lit);
      if (after.screen === "s5" && (after.result?.xp ?? 0) > 0) playSfx("complete");
    } else if (action.type === "toggleSwitch") play(after.bench.switchOn && !isLit(after) ? SOUNDS.switchDark : SOUNDS.switch);
    else if (action.type === "tapHole" && after.bench !== before.bench) play(SOUNDS.seat);
    else if (action.type === "removePart" || action.type === "moveEnd" || action.type === "clearBoard") play(SOUNDS.lift);
    else if (action.type === "toggleCutaway" || action.type === "inspect" || action.type === "profBuild" || action.type === "hint" || action.type === "toggleBump") play(SOUNDS.look);
    else if (action.type === "reconcile" && action.index === RECONCILE_KEY) play(SOUNDS.right);
    return after;
  }, []);

  // Screen 4: an animated worked build moves on by itself, and no press can shorten it (the model ignores one). Under
  // reduced motion each step is a static state and the learner presses the button for the next.
  const demoStep = state.screen === "s4" ? state.s4.demoStep : 0;
  const demoRunning = state.screen === "s4" && !state.s4.instant && !state.s4.demoDone && demoStep > 0;
  useEffect(() => {
    if (!demoRunning) return;
    const timer = window.setTimeout(() => act({ type: "profBuildTick" }), demoStep === 4 ? PROF_LIT_MS : PROF_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [act, demoRunning, demoStep]);

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusStep.current = false;
      headingRef.current?.focus();
    } else if (focusStep.current) {
      focusStep.current = false;
      stepRef.current?.focus();
    } else if (hadFocus.current && document.activeElement === document.body) {
      // The focused button left the page: keep focus in the lesson, on the Screen 2 prompt or the screen heading.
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
  const progressLabel = fill(L4["l4.runner.progressAria"], { current: index + 1, total: SCREENS.length });
  const view = s5View(state);
  const hint = s5Hint(state);
  const ended = screen === "s5" && (!!state.attempt?.solved || !!state.result);
  const benchState = screen === "s4" || screen === "s5" ? (reading(state.bench)?.state ?? "off") : "probe";

  const chip = (key: string, isDone: boolean, todo: string, doneText: string) => (
    <span key={key} className="il-chip" data-chip={key} data-state={isDone ? "done" : "todo"}>
      {isDone ? doneText : todo}
    </span>
  );
  const chips: ReactNode[] = [];
  if ((screen === "s2" || screen === "s4") && !live && !done) {
    chips.push(
      <span key="lock" className="il-chip il-chip-lock" data-chip="lock">
        <span aria-hidden="true">🔒︎</span>
        {L4["l4.status.controlsLocked"]}
      </span>,
    );
  }
  if (screen === "s1") chips.push(chip("connected", state.s1.connected, L4["l4.s1.chipConnNeeded"], L4["l4.s1.chipConnDone"]), chip("gap", state.s1.open, L4["l4.s1.chipGapNeeded"], L4["l4.s1.chipGapDone"]));
  // Screens 4-5: the powered rail pair is named beside the status, in words, on every setup.
  const power = screen === "s4" || screen === "s5" ? powerLabel(state.bench) : null;
  if (power) {
    chips.push(
      <span key="power" className="il-chip l4-power-chip" data-chip="power" data-power-side={state.bench.power?.plus === "LP" ? "left" : "right"}>
        {power}
        {otherRailsAria(state.bench) ? <span className="sr-only" data-other-rails="true">{` ${otherRailsAria(state.bench)}`}</span> : null}
      </span>,
    );
  }
  if (screen === "s3") chips.push(chip("cutaway", state.s3.sawCutaway, L4["l4.s3.chipCutawayNeeded"], L4["l4.s3.chipCutawayDone"]), chip("zones", s3ZonesDone(state.s3), L4["l4.s3.chipZonesNeeded"], L4["l4.s3.chipZonesDone"]));

  /** A stage that scrolls sideways (large text, narrow windows): a control that takes keyboard focus comes into view.
   * Chromium leaves the tray's controls where they are. */
  const showFocused = (e: React.FocusEvent<HTMLElement>) => {
    const wrap = e.target.closest<HTMLElement>(".il-stage-wrap");
    if (wrap && wrap.scrollWidth > wrap.clientWidth + 1 && e.target.matches(":focus-visible")) e.target.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const benchPane = (
    <div className="il-bench il5-bench l4-bench" onFocus={showFocused} data-screen={screen} data-layout={layoutId} data-bench-state={benchState} data-power={state.bench.power?.plus} data-blocked={state.bench.blocked.length ? state.bench.blocked.join(",") : undefined}>
      <div className="il-bench-top l4-bench-top">
        <span className="il-pill" data-lit={lit || (screen !== "s4" && screen !== "s5" && pill === L4["l4.status.probeConnected"]) ? "true" : "false"} data-cutoff={benchState === "cutoff" ? "true" : undefined}>
          <span className="il-pill-dot" aria-hidden="true" />
          {pill}
        </span>
        <span className="il-chips">{chips}</span>
      </div>
      <Bench state={state} peek={() => latest.current} layout={layout} label={[PANE_ARIA[screen], screen === "s3" ? s3StageLine(state.s3) : null, setupAria(state.bench)?.replace(/\.$/, ""), otherRailsAria(state.bench)?.replace(/\.$/, ""), pill].filter(Boolean).join(". ") + "."} act={act} announce={announce} />
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const heading = (
    <div className="il-meta">
      <h2 className="il-position il5-heading" id="l4-heading" tabIndex={-1} ref={headingRef}>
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
          {L4["l4.runner.depthToggle"]}
        </button>
        {depthOpen ? <p className="il-depth-text">{text}</p> : null}
      </div>
    ) : (
      <p className="il-depth-locked">
        <span aria-hidden="true">🔒︎ </span>
        {L4["l4.runner.depthLocked"]}
      </p>
    );

  /** The standard footer: one button (Continue or the Screen 2 step button) with its lock line. A press always reaches
   * the model, which ignores it while the screen's work is unfinished, so a press in the same tick as the action
   * that finishes the screen still counts. */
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
  const goNext = () => act({ type: "continue" });
  const advance = () => act({ type: "advance" });

  let rail: ReactNode;
  let primary: ReactNode;

  if (screen === "s1") {
    rail = (
      <>
        {heading}
        <p className="il-text">{L4["l4.s1.text"]}</p>
        <Prompt text={L4["l4.s1.prompt"]} done={done} />
        {s1Done(state.s1) ? (
          <p className="il-feedback" data-tone="ok" data-s1-after="true">
            {L4["l4.s1.afterBoth"]}
          </p>
        ) : null}
      </>
    );
    primary = footer(L4["l4.runner.continue"], done, L4["l4.s1.lockContinue"], goNext);
  } else if (screen === "s2") {
    const { s2 } = state;
    const stepIndex = S2_STEPS.findIndex((s) => s.id === s2.step);
    const summary = (withReason: boolean) => (
      <div className="il-summary il5-echo">
        <p>
          <strong>{L4["l4.s2.yourPrediction"]}</strong>
          <span>{PREDICT_OPTIONS[s2.predict ?? UNSURE]}</span>
        </p>
        {withReason ? (
          <p>
            <strong>{L4["l4.s2.yourReason"]}</strong>
            <span>{WHY_OPTIONS[s2.why ?? UNSURE]}</span>
          </p>
        ) : null}
      </div>
    );
    let body: ReactNode;
    if (s2.step === "predict") {
      body = (
        <>
          <StudentGuess chip={L4["l4.s2.studentChipUntested"]} text={L4["l4.s2.studentBet"]} held />
          <p className="il-stem" id="l4-predict-stem">
            {L4["l4.s2.predict.stem"]}
          </p>
          <Choice name="l4-predict" options={PREDICT_OPTIONS} value={s2.predict} labelledBy="l4-predict-stem" onPick={(i) => act({ type: "pickPredict", index: i })} />
        </>
      );
      primary = footer(L4["l4.runner.nextStep"], canAdvance(state), s2LockLine(state), advance);
    } else if (s2.step === "why") {
      body = (
        <>
          {summary(false)}
          <p className="il-stem" id="l4-why-stem">
            {L4["l4.s2.why.stem"]}
          </p>
          <Choice name="l4-why" options={WHY_OPTIONS} value={s2.why} labelledBy="l4-why-stem" onPick={(i) => act({ type: "pickWhy", index: i })} />
        </>
      );
      primary = footer(L4["l4.s2.commitTest"], canAdvance(state), s2LockLine(state), advance);
    } else if (s2.step === "test") {
      body = (
        <>
          {summary(true)}
          <p className="il-text">{L4["l4.s2.test.text"]}</p>
          <Prompt text={L4["l4.s2.test.prompt"]} done={s2Observed(s2)} />
          <div className="l4-checks">{S2_REQUIRED.map((kind) => chip(kind, s2.observed.includes(kind), S2_CHIPS[kind].todo, S2_CHIPS[kind].done))}</div>
        </>
      );
      primary = footer(L4["l4.runner.nextStep"], canAdvance(state), s2LockLine(state), advance);
    } else {
      const picked = s2.reconcile !== null;
      const pair = s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE);
      body = (
        <>
          <StudentGuess chip={L4["l4.s2.studentChipDidNotHold"]} text={L4["l4.s2.studentDidNotHold"]} held={false} />
          {summary(true)}
          <p className="il-note il5-pair" data-pair={pair}>
            {L4[pair]}
          </p>
          <p className="il-stem" id="l4-reconcile-stem">
            {L4["l4.s2.reconcile.stem"]}
          </p>
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={picked ? undefined : "l4-reconcile-stem"}>
            {RECONCILE_OPTIONS.map((option, i) => {
              const fits = i === RECONCILE_KEY;
              return picked ? (
                <div key={option} role="listitem" className="il-evidence" data-fits={fits ? "true" : "false"} data-picked={s2.reconcile === i ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">{option}</span>
                  <span className="il-badge" data-tone={fits ? "ok" : "bad"}>
                    {fits ? L4["l4.s2.badgeFits"] : L4["l4.s2.badgeCheck"]}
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
          {picked ? <Professor text={L4["l4.s2.reconcile.explain"]} /> : null}
        </>
      );
      primary = footer(L4["l4.runner.continue"], done, s2LockLine(state), goNext);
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
        <div className="il5-step" data-step={s2.step} data-picked={s2.reconcile !== null ? "true" : undefined} tabIndex={-1} ref={stepRef}>
          {body}
        </div>
        {depth(L4["l4.s2.eng"])}
      </>
    );
  } else if (screen === "s3") {
    const nudge = s3Nudge(state.s3);
    rail = (
      <>
        {heading}
        <p className="il-text">{L4["l4.s3.text"]}</p>
        <Prompt text={L4["l4.s3.prompt"]} done={s3Done(state.s3)} />
        <div className="l4-zones" role="group" aria-label={L4["l4.s3.zonesGroupAria"]}>
          {ZONES.map((zone) => (
            <button key={zone} type="button" className="sio-btn sio-btn-quiet l4-zone-btn" data-zone-btn={zone} data-seen={state.s3.zones.includes(zone) ? "true" : "false"} aria-pressed={state.s3.zone === zone} onClick={() => act({ type: "inspect", zone })}>
              <span aria-hidden="true" className="l4-zone-mark">
                {state.s3.zones.includes(zone) ? "✓" : "○"}
              </span>
              {ZONE_BUTTONS[zone]}
            </button>
          ))}
        </div>
        {nudge ? (
          <p className="il-feedback" data-tone="hint" data-nudge="true">
            {nudge}
          </p>
        ) : null}
        {done ? <Professor text={L4["l4.s3.explain"]} /> : null}
        {depth(L4["l4.s3.eng"])}
      </>
    );
    primary = footer(L4["l4.runner.continue"], done, s3LockLine(state.s3), goNext);
  } else if (screen === "s4") {
    const { s4 } = state;
    const line = s4Line(state);
    // The three steps follow Professor Ohmie's demonstration, then the learner's own board: after the handover a step
    // is ticked only while its connection holds.
    const steps = s4Steps(state);
    rail = (
      <>
        {heading}
        <Professor text={s4.demoDone ? s4BuildText(state) : L4["l4.s4.textModel"]} />
        <ol className="il5-prof-steps" data-phase={steps.phase}>
          {S4_STEP_LABELS.map((label, i) => {
            const stepState = steps.steps[i];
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
          // An animated build runs by itself once started, so the button rests until it ends. Static steps (reduced
          // motion) take one press each.
          <button type="button" className="sio-btn sio-btn-quiet il-btn-secondary" data-action="prof-build" aria-description={L4["l4.s4.traceBtnAria"]} aria-disabled={(s4.demoStep > 0 && !s4.instant) || undefined} onClick={() => act({ type: "profBuild", instant: reduced })}>
            {L4["l4.s4.traceBtn"]}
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
    primary = footer(L4["l4.runner.continue"], done, s4LockLine(state), goNext);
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
            <Prompt text={L4["l4.s5.prompt"]} />
            <p className="il-observation" data-observation={benchState}>
              {view.line}
            </p>
            {hint ? (
              <p className="il-feedback" data-tone="hint" data-hint={hint.level} data-hint-about={hint.about ?? undefined}>
                {hint.text}
              </p>
            ) : null}
            {attempt && attempt.hintLevel < 2 ? (
              <div className="il-help-row">
                <button type="button" className="sio-btn sio-btn-quiet il5-hint-btn" data-action="hint" onClick={() => act({ type: "hint" })}>
                  {attempt.hintLevel === 0 ? L4["l4.s5.showHintBtn"] : L4["l4.s5.moreHelpBtn"]}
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
            <span className="sio-upnext-label">{L4["l4.runner.upNext"]}</span>
            <span className="sio-upnext-title">{L4["l4.runner.nextTitle"]}</span>
            <span className="sio-upnext-text">{L4["l4.s5.nextMystery"]}</span>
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
        <button type="button" className="sio-btn sio-btn-leaf" data-action="coming-soon" aria-disabled="true" aria-label={L4["l4.runner.nextLockedAria"]}>
          {L4["l4.runner.nextComingSoon"]}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" data-action="restart" onClick={() => act({ type: "restart" })}>
          {L4["l4.runner.replayStart"]}
        </button>
      </div>
    ) : null;
  }

  // QA-only skip (?review=1), in the top bar so the rail is the learner's rail. Skipping voids this run's XP.
  const skipButton =
    reviewMode && !ended ? (
      <button type="button" className="sio-btn sio-btn-quiet il-skip" data-action="skip" onClick={() => act({ type: "skip" })}>
        {L4["l4.runner.nextPage"]}
      </button>
    ) : null;

  return (
    <div ref={rootRef} className="sio-root sio-shell il-root il5-root l4-root" data-reduced-motion={reduced ? "true" : "false"} data-screen={screen} data-layout={layoutId} data-ended={ended ? "true" : undefined} data-text={largeText ? "large" : undefined} style={{ ["--l4-text" as string]: String(textScale) }}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={L4["l4.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{L4["l4.meta.chapter"]}</span>
          <h1 className="sio-lesson-name">{L4["l4.meta.title"]}</h1>
        </div>
        <div className="sio-progress" role="img" aria-label={progressLabel}>
          {SCREENS.map((id, i) => (
            <span key={id} className="sio-seg" data-state={i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
        <span className="sio-qa-tag">{L4["l4.runner.qaBadge"]}</span>
        {skipButton}
        <button type="button" className="sio-icon-btn" data-sound={sfxMuted ? "off" : "on"} aria-label={sfxMuted ? L4["l4.runner.soundOnAria"] : L4["l4.runner.soundOffAria"]} onClick={() => progress.toggleSound()}>
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      <main className="sio-main il-main">
        <section className="sio-bench-pane" aria-label={PANE_ARIA[screen]}>
          {benchPane}
          <p className="sr-only" aria-live="polite" aria-atomic="true" data-live="true">
            <span key={said} data-said={said}>
              {note ?? state.live}
              {/* A repeat differs from the line before it by one unspoken space, so a reader that compares the text
                  speaks it again. */}
              {said % 2 === 1 ? "\u00A0" : null}
            </span>
          </p>
        </section>
        <aside className="sio-rail" aria-labelledby="l4-heading">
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
        <span className="il-guess-name">{L4["l4.s2.studentGuessLabel"]}</span>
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
        <img className="l4-prof-img" src={PORTRAIT.professor} alt="" width={36} height={36} />
        <span>{L4["l4.char.professor"]}</span>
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

export default BuildBeaconLesson;
