"use client";

// Opening Night, five screens: the private desktop lesson on /qa/section1-l5 (Section 1 lesson 5, item 644).
//   1 Explore   the dark fort entrance: switch the beacon on, inspect the bumped board
//   2 Discover  a reversed LED and an off-row jumper: Predict, Why?, Test (the first fix stays dark), Explain
//   3 Model     Professor Ohmie's four-point check on the same beacon
//   4 Guided    Professor's worked check, then three single-fault rounds
//   5 Check     a changed two-fault beacon, no cues; opt-in hints; the fort relit and the two-lamp tease
// Every rule lives in the pure model (lib/lesson/openingNight5/lesson.ts). This component keeps the latest state in a
// ref and applies each action to it at once, so two actions in one tick both count in order. All learner-facing words
// come from the copy contract. The QA route saves nothing. Lesson styles are local (openingNight5.css).

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { playSfx, playSoundFile, useSfxMuted } from "@/lib/curriculum/sfx";
import { reviewSkipAllowed } from "@/lib/lesson/lessonGates";
import { L5 } from "@/lib/lesson/openingNight5/contract";
import { DOCK, MAX_SCALE, STAGE, checkZone, type StageMode } from "@/lib/lesson/openingNight5/geometry";
import {
  BENCH_BOARD,
  CHECK_CAPTIONS,
  CHECK_IDS,
  MODE_NAMES,
  PREDICT_OPTIONS,
  RECONCILE_KEY,
  RECONCILE_OPTIONS,
  ROUNDS,
  SCREENS,
  UNSURE,
  WHY_OPTIONS,
  canAdvance,
  controls,
  depthOpen as depthUnlocked,
  faultBanner,
  fill,
  isLit,
  s2FeedbackKey,
  s2LineKey,
  s2Prompt,
  s2TextKey,
  s3Done,
  s3TextKey,
  s4Chips,
  s4View,
  SWITCH_NAME,
  s5EntryText,
  s5Hint,
  s5Prompt,
  s5ObservationKey,
  s5Result,
  screenDone,
  startLesson,
  statusPill,
  step,
  type Action,
  type Lesson,
  type S2Step,
} from "@/lib/lesson/openingNight5/lesson";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";
import { useProgress } from "@/lib/sync/progressContext";
import { BoardStage } from "./BoardStage";
import { FortEntrance, TwoLampTease } from "./FortEntrance";
import "./openingNight5.css";

const SOUNDS = { switch: "ff_mode.wav", switchDark: "ff_probe_dead.wav", part: "ff_fix.wav", look: "ff_look.wav", fixed: "ff_found.wav", right: "answer_right.wav" } as const;
const PORTRAIT = { student: "/lesson/instant-loop/student-ohmie-rest-72.png", professor: "/lesson/instant-loop/professor-ohmie-72.png" } as const;

/** Screen 4: how long Professor's check rests on step 1, then on step 2, before the rounds open. */
const PROF_STEP_MS = 1300;
const PROF_FIND_MS = 1100;
/** Screen 5: the lit beacon holds this long before the view pulls back to the fort. */
const RELIT_HOLD_MS = 500;
/** The wide stage needs 880 px beside the rail, which narrows from 352 px to 316 px between 1264 and 1226 px of
 * window width (openingNight5.css); narrower windows stack the dock under the board. */
const WIDE_QUERY = "(min-width: 1226px)";
/** One column with the page scrolling (openingNight5.css): a window under 1024 px wide or under 620 px tall, which is
 * what 125% to 200% browser zoom makes of a desktop window; also up to 1226 px wide when under 635 px tall. */
const ONE_COLUMN_QUERY = "(max-width: 1023px), (max-height: 619px), (max-width: 1226px) and (max-height: 634px)";

/** The browser's default font size over 16 px (1 unless the person raised it in the browser's settings). Type here and
 * in the shared shell is set in px, so the lesson scales its rail by this itself (openingNight5.css). */
function useFontScale(): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const read = () => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;visibility:hidden;font-size:medium;width:1em;height:0";
      document.body.appendChild(probe);
      const px = probe.getBoundingClientRect().width;
      probe.remove();
      setScale(px > 0 ? Math.min(3, Math.max(1, Math.round((px / 16) * 100) / 100)) : 1);
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return scale;
}

function useMedia(query: string, fallback: boolean): boolean {
  const [matches, setMatches] = useState(fallback);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [query]);
  return matches;
}

const S2_STEPS: Array<{ id: S2Step; label: string }> = [
  { id: "predict", label: L5["l5.s2.stepPredict"] },
  { id: "why", label: L5["l5.s2.stepWhy"] },
  { id: "test", label: L5["l5.s2.stepTest"] },
  { id: "explain", label: L5["l5.s2.stepExplain"] },
];

export function OpeningNight5Lesson() {
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const reduced = useMedia("(prefers-reduced-motion: reduce)", false);
  const mode: StageMode = useMedia(WIDE_QUERY, true) ? "wide" : "stacked";
  const fontScale = useFontScale();
  const fontScaled = fontScale >= 1.1;
  const oneColumn = useMedia(ONE_COLUMN_QUERY, false) || fontScaled;

  const [state, setState] = useState<Lesson>(startLesson);
  /** The latest state, ahead of React's render: every action steps from here. */
  const latest = useRef(state);
  const [depthOpen, setDepthOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  /** Screen 5: the attempt whose fort view is showing (after the lit beacon has held). */
  const [fortFor, setFortFor] = useState(0);
  /** Bench words that change no lesson state (a lifted leg, a full hole, the trench). They hold until the next change. */
  const [benchNote, setBenchNote] = useState<{ text: string; at: Lesson; show: boolean; seq: number } | null>(null);
  // Every announcement gets a new number, so the same sentence twice is still a new node in the live region (it is
  // said again) and a new line in the rail.
  const announce = useCallback((text: string, show = false) => setBenchNote((was) => ({ text, at: latest.current, show, seq: (was?.seq ?? 0) + 1 })), []);
  const railRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const stepRef = useRef<HTMLDivElement | null>(null);
  const focusHeading = useRef(false);
  const focusStep = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const benchRef = useRef<HTMLDivElement | null>(null);
  const faultRef = useRef<HTMLDivElement | null>(null);
  /** Screen 1: closing the close-up says the same line the switch already said. A new number makes it a new node in
   * the live region, so it is said again. */
  const [liveSeq, setLiveSeq] = useState(0);
  const hadFocus = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReviewMode(reviewSkipAllowed({ qa: true, previewBuild: isPreviewBuild(), reviewParam: params.get("review") }));
    // Both portraits are fetched ahead of the first card that shows them.
    for (const src of [PORTRAIT.professor, PORTRAIT.student]) new Image().src = src;
  }, []);

  const dispatch = useCallback((action: Action): Lesson => {
    const before = latest.current;
    const after = step(before, action);
    if (after === before) return before;
    latest.current = after;
    setState(after);
    if (action.type === "inspect" && after.live === before.live) setLiveSeq((n) => n + 1);
    hadFocus.current = !!rootRef.current?.contains(document.activeElement);

    // Focus: a new screen, a fresh deal or a restart goes to the heading; a new Screen 2 step goes to its prompt.
    // A Screen 5 solve locks the bench, so focus leaves the pressed part for the heading above the result.
    const s5Solved = after.screen === "s5" && !!after.attempt?.solved && !before.attempt?.solved;
    if (after.screen !== before.screen || (after.attempt?.id ?? 0) !== (before.attempt?.id ?? 0)) {
      focusHeading.current = true;
      setDepthOpen(false);
    } else if (after.s2.step !== before.s2.step) focusStep.current = true;
    else if (s5Solved && hadFocus.current) focusHeading.current = true;
    // A lit Screen 2 test or guided round locks the part just pressed, and a new round turns the pressed footer
    // button into a locked Continue: focus goes to the heading rather than stay on a dead control.
    else if (hadFocus.current && ((after.screen === "s4" && (after.s4.round !== before.s4.round || (after.s4.roundDone && !before.s4.roundDone))) || (after.screen === "s2" && after.s2.tested && !before.s2.tested))) focusHeading.current = true;
    // Screen 3's fourth checkpoint, pressed on the board, stays mounted but goes dead: the same.
    else if (hadFocus.current && after.screen === "s3" && s3Done(after.s3) && !s3Done(before.s3)) focusHeading.current = true;

    // Sound. A fix that leaves the beacon dark makes the same plain part sound as any other move: no praise.
    const play = (file: string) => playSoundFile(file, 0.6);
    const solvedNow = (after.screen === "s4" && after.s4.roundDone && !before.s4.roundDone) || (after.screen === "s2" && after.s2.tested && !before.s2.tested) || s5Solved;
    if (solvedNow) {
      play(SOUNDS.fixed);
      if (s5Solved && (after.result?.xp ?? 0) > 0) playSfx("complete");
    } else if (action.type === "toggleSwitch") play(isLit(after) ? SOUNDS.switch : SOUNDS.switchDark);
    else if (action.type === "toggleClip" || action.type === "moveEnd" || action.type === "flipLed") play(SOUNDS.part);
    else if (action.type === "check" || action.type === "checkNext" || action.type === "profCheck" || action.type === "hint" || action.type === "inspect") play(SOUNDS.look);
    else if (action.type === "reconcile" && action.index === RECONCILE_KEY) play(SOUNDS.right);
    return after;
  }, []);
  const act = dispatch;

  // Screen 4: the animated check moves from step 1 to step 2 by itself, and the rounds open only when step 2 has been
  // shown. No press can shorten either wait (the model ignores it). Under reduced motion each step is a static
  // highlight and the learner presses the button again.
  const modelStep = state.screen === "s4" ? state.s4.modelStep : 0;
  const modelWaiting = state.screen === "s4" && !state.s4.instant && !state.s4.modelDone;
  useEffect(() => {
    if (!modelWaiting || modelStep === 0) return;
    const timer = window.setTimeout(() => dispatch({ type: modelStep === 1 ? "profCheckAuto" : "profCheckDone" }), modelStep === 1 ? PROF_STEP_MS : PROF_FIND_MS);
    return () => window.clearTimeout(timer);
  }, [dispatch, modelStep, modelWaiting]);

  // Screen 5: the solved beacon holds lit, then the view pulls back to the relit fort. Nothing waits on it.
  const attemptId = state.attempt?.id ?? 0;
  const solved = state.screen === "s5" && !!state.attempt?.solved;
  useEffect(() => {
    if (!solved) return;
    const timer = window.setTimeout(() => setFortFor(attemptId), reduced ? 0 : RELIT_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [attemptId, reduced, solved]);

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusStep.current = false;
      headingRef.current?.focus();
    } else if (focusStep.current) {
      focusStep.current = false;
      stepRef.current?.focus();
    } else if (hadFocus.current && document.activeElement === document.body) {
      (stepRef.current ?? headingRef.current)?.focus();
    }
    hadFocus.current = false;
  });

  // A short stacked window scrolls the bench (openingNight5.css). Each new screen, beacon and view starts at its top.
  const benchView = `${state.screen}-${state.attempt?.id ?? 0}-${state.s4.round}-${state.screen === "s1" ? state.s1.closeUp : state.screen === "s5" && !!state.attempt?.solved && fortFor === (state.attempt?.id ?? 0)}`;
  useLayoutEffect(() => {
    if (benchRef.current) benchRef.current.scrollTop = 0;
  }, [benchView]);

  // In that scrolling bench, what the rail is asking about is brought into view: the framed region (Screen 3 checks,
  // Professor's steps, a guided round, a Screen 5 hint), Screen 3's next numbered checkpoint, and on Screen 2 the LED
  // flip and the switch while the first test is still to be made. Only the bench moves, never the page, by the least
  // that shows the target, at once (no animated scroll), and focus stays where it is.
  const s2FirstTest = state.screen === "s2" && state.s2.step === "test" && !state.s2.seenDark;
  // Screen 4 round 3 frames the LED and asks for the Flip LED tile, which sits in the dock.
  const s4AsksFlip = state.screen === "s4" && state.s4.round === 2 && s4View(state).diagnosis === "clean";
  const FOCUS_MARGIN = 6;
  const benchTarget = `${benchView}|${mode}|${state.s3.visited}|${state.s4.modelStep}|${s2FirstTest}|${s4AsksFlip}|${s4View(state).zone ?? ""}|${s5Hint(state)?.check ?? ""}`;
  useLayoutEffect(() => {
    const bench = benchRef.current;
    if (!bench || bench.scrollHeight <= bench.clientHeight + 1) return;
    const zoneEl = bench.querySelector(".on5-view .on5-zone");
    const spot = bench.querySelector('.on5-view [data-check][data-state="current"]');
    const targets = [zoneEl, spot, ...(s2FirstTest ? [bench.querySelector('.on5-view [data-control="flip"]'), bench.querySelector('.on5-view [data-control="switch"]')] : []), ...(s4AsksFlip ? [bench.querySelector('.on5-view [data-control="flip"]')] : [])].filter((e): e is Element => !!e);
    if (targets.length === 0) return;
    const frame = bench.getBoundingClientRect();
    const MARGIN = 10;
    const boxes = targets.map((e) => e.getBoundingClientRect());
    const span = (list: DOMRect[]) => ({ top: Math.min(...list.map((b) => b.top)) - frame.top + bench.scrollTop, bottom: Math.max(...list.map((b) => b.bottom)) - frame.top + bench.scrollTop });
    // Everything asked about when it fits the bench together; otherwise the frame (or the first target) alone.
    let want = span(boxes);
    if (want.bottom - want.top > bench.clientHeight - 2 * MARGIN) want = span([boxes[0]]);
    let top = bench.scrollTop;
    if (want.bottom > top + bench.clientHeight - MARGIN) top = want.bottom - bench.clientHeight + MARGIN;
    if (want.top < top + MARGIN) top = want.top - MARGIN;
    // Keyboard focus inside the bench wins over the frame: the focused part is never scrolled out of view.
    const focused = document.activeElement;
    if (focused && focused !== bench && bench.contains(focused) && focused.matches(":focus-visible")) {
      const f = span([focused.getBoundingClientRect()]);
      if (f.bottom - f.top <= bench.clientHeight - 2 * FOCUS_MARGIN) {
        if (f.bottom > top + bench.clientHeight - FOCUS_MARGIN) top = f.bottom - bench.clientHeight + FOCUS_MARGIN;
        if (f.top < top + FOCUS_MARGIN) top = f.top - FOCUS_MARGIN;
      }
    }
    bench.scrollTop = Math.max(0, top);
  }, [benchTarget, s2FirstTest, s4AsksFlip]);

  // The scrolling bench marks itself while more lies below (openingNight5.css draws the edge).
  const markMore = useCallback(() => {
    const bench = benchRef.current;
    if (!bench) return;
    const more = bench.scrollHeight > bench.clientHeight + 1 && bench.scrollTop + bench.clientHeight < bench.scrollHeight - 4;
    if ((bench.dataset.more === "true") !== more) bench.dataset.more = String(more);
    // The edge itself is drawn on the pane, which does not scroll, so it stays on the bench's bottom edge.
    const pane = bench.parentElement;
    if (pane && (pane.dataset.more === "true") !== more) pane.dataset.more = String(more);
  }, []);
  useLayoutEffect(() => {
    markMore();
    window.addEventListener("resize", markMore);
    return () => window.removeEventListener("resize", markMore);
  });

  useLayoutEffect(() => {
    if (!depthOpen) return;
    railRef.current?.querySelector<HTMLElement>(".il-depth-text")?.scrollIntoView({ block: "nearest" });
  }, [depthOpen]);

  // A wiring fault (tripped, waiting behind the power, or one LED flip away) keeps its warning in view at the point of
  // action. Two columns: the rail's own line is scrolled into view inside the rail, by the least that shows it. One
  // column (a zoomed window): a banner sticks to the top of the window, and the focused part is kept clear of it.
  // Only scroll positions move: focus stays where it is and nothing is said twice (the banner is aria-hidden).
  const fault = faultBanner(state);
  const faultKey = fault ? `${fault.kind}|${fault.lineKey}` : "";
  const keepFocusClear = useCallback(() => {
    const banner = faultRef.current;
    const focused = document.activeElement;
    if (!banner || !focused || focused === document.body || !rootRef.current?.contains(focused)) return;
    if (getComputedStyle(banner).display === "none") return;
    const b = banner.getBoundingClientRect();
    const f = focused.getBoundingClientRect();
    const GAP = 6;
    if (f.height > window.innerHeight - b.height - 2 * GAP) return;
    if (f.top < b.bottom + GAP) window.scrollBy(0, f.top - b.bottom - GAP);
    else if (f.bottom > window.innerHeight - GAP) window.scrollBy(0, f.bottom - window.innerHeight + GAP);
  }, []);
  useLayoutEffect(() => {
    if (!faultKey) return;
    const body = railRef.current;
    const lineEl = body?.querySelector<HTMLElement>('[data-fault-line="true"]');
    if (body && lineEl && body.scrollHeight > body.clientHeight + 1) {
      const frame = body.getBoundingClientRect();
      const box = lineEl.getBoundingClientRect();
      const PAD = 8;
      if (box.bottom > frame.bottom - PAD) body.scrollTop += box.bottom - frame.bottom + PAD;
      else if (box.top < frame.top + PAD) body.scrollTop += box.top - frame.top - PAD;
    }
    keepFocusClear();
    const root = rootRef.current;
    const onFocus = () => window.requestAnimationFrame(keepFocusClear);
    root?.addEventListener("focusin", onFocus);
    return () => root?.removeEventListener("focusin", onFocus);
  }, [faultKey, keepFocusClear, oneColumn]);

  // ── View ───────────────────────────────────────────────────────────────────────
  const { screen } = state;
  const index = SCREENS.indexOf(screen);
  const live = controls(state);
  const lit = isLit(state);
  const pill = statusPill(state);
  const done = screenDone(state);
  const progressLabel = fill(L5["l5.runner.progressAria"], { current: index + 1, total: SCREENS.length });
  const paneAria = screen === "s1" ? L5["l5.s1.paneAria"] : screen === "s2" ? L5["l5.s2.paneAria"] : screen === "s3" ? L5["l5.s3.paneAria"] : screen === "s4" ? L5["l5.s4.paneAria"] : L5["l5.s5.paneAria"];
  const hint = s5Hint(state);
  const result = s5Result(state);
  const fortView = screen === "s1" ? !state.s1.closeUp : solved && fortFor === attemptId;
  const locked = (screen === "s2" || screen === "s4") && live === "none" && !done && !(screen === "s2" && state.s2.tested) && !(screen === "s4" && state.s4.roundDone);

  const s4Now = s4View(state);
  const bench = screen === "s1" ? { ...state.board, switchOn: state.s1.switchOn } : state.board;
  let zone: { box: ReturnType<typeof checkZone>; tone: "model" | "soft" } | null = null;
  if (screen === "s3" && state.s3.visited > 0) zone = { box: checkZone(mode, BENCH_BOARD, CHECK_IDS[state.s3.visited - 1], true), tone: "model" };
  else if (screen === "s4" && !state.s4.modelDone && state.s4.modelStep > 0) zone = { box: checkZone(mode, bench, CHECK_IDS[state.s4.modelStep - 1], true), tone: "model" };
  // A guided round frames what its one diagnosis points at: the round's own check, the switch, the clips, the LED and
  // resistor (cutoff), every hole with the rails (a rail short), or nothing at all.
  else if (screen === "s4" && s4Now.zone) zone = { box: s4Now.zone === "board" ? checkZone(mode, bench, "row", false) : checkZone(mode, bench, s4Now.zone, true), tone: "soft" };
  else if (screen === "s5" && hint?.check) zone = { box: checkZone(mode, bench, hint.check, false), tone: "soft" };

  const board = (inert: boolean) => (
    <BoardStage
      key={`${screen}-${attemptId}-${state.s4.round}`}
      mode={mode}
      board={bench}
      lit={lit}
      live={inert ? "none" : live}
      label={`${paneAria}. ${pill}.`}
      switchLabel={SWITCH_NAME[screen]}
      onAnnounce={announce}
      inert={inert}
      zone={inert ? null : zone}
      checks={screen === "s3" && !inert ? { visited: state.s3.visited, board: BENCH_BOARD, onCheck: (i) => act({ type: "check", index: i }) } : null}
      onSwitch={() => act({ type: "toggleSwitch" })}
      onClip={(lead) => act({ type: "toggleClip", lead })}
      onFlip={() => act({ type: "flipLed" })}
      onMove={(end, hole) => act({ type: "moveEnd", end, hole })}
    />
  );
  const note = benchNote && benchNote.at === state ? benchNote : null;
  const stage = STAGE[mode];
  const stageStyle = { "--on5-w": stage.w, "--on5-h": stage.h, "--on5-max": MAX_SCALE } as CSSProperties;
  const pillAt = fortView ? { left: "1.4%", top: "1.8%" } : { left: `${(DOCK[mode].pill.x / stage.w) * 100}%`, top: `${(DOCK[mode].pill.y / stage.h) * 100}%` };

  const lockPoint = fortView ? undefined : DOCK[mode].lock;
  const lockAt = lockPoint ? { left: `${(lockPoint.x / stage.w) * 100}%`, top: `${(lockPoint.y / stage.h) * 100}%` } : null;
  const lockChip = (
    <span className="il-chip il-chip-lock">
      <span aria-hidden="true">🔒︎</span>
      {L5["l5.status.controlsLocked"]}
    </span>
  );

  const benchPane = (
    <div className="on5-bench" ref={benchRef} onScroll={markMore} data-screen={screen} data-view={fortView ? "fort" : "board"} data-dark={fortView && !lit ? "true" : "false"}>
      <div className="on5-stage" style={stageStyle} data-mode={mode}>
        <div className="on5-view" key={fortView ? "fort" : "board"}>
          {fortView ? <FortEntrance lit={lit} switchOn={state.s1.switchOn} onSwitch={screen === "s1" ? () => act({ type: "toggleSwitch" }) : undefined} label={`${paneAria}. ${pill}.`} switchLabel={SWITCH_NAME[screen]} /> : board(false)}
        </div>
        {fortView && screen === "s5" ? <div className="on5-inset">{board(true)}</div> : null}
        <div className="on5-top" style={pillAt}>
          <span className="il-pill" data-lit={lit ? "true" : "false"} data-cutoff={pill === L5["l5.status.cutoffTripped"] ? "true" : undefined}>
            <span className="il-pill-dot" aria-hidden="true" />
            {pill}
          </span>
          {locked && !lockAt ? lockChip : null}
        </div>
        {locked && lockAt ? (
          <div className="on5-top" style={lockAt} data-lock="true">
            {lockChip}
          </div>
        ) : null}
        {screen === "s1" ? (
          <button type="button" className="sio-btn sio-btn-quiet on5-inspect" data-action="inspect" aria-pressed={state.s1.closeUp} onClick={() => act({ type: "inspect" })}>
            {L5["l5.s1.inspectBtn"]}
          </button>
        ) : null}
      </div>
    </div>
  );

  // ── Rail ───────────────────────────────────────────────────────────────────────
  const heading = (
    <div className="il-meta">
      <h2 className="il-position il5-heading" id="on5-heading" tabIndex={-1} ref={headingRef}>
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
          {L5["l5.runner.depthToggle"]}
        </button>
        {depthOpen ? <p className="il-depth-text">{text}</p> : null}
      </div>
    ) : (
      <p className="il-depth-locked">
        <span aria-hidden="true">🔒︎ </span>
        {L5["l5.runner.depthLocked"]}
      </p>
    );

  const footer = (label: string, ready: boolean, lock: string | null, onPress: () => void) => (
    <div className="il-primary">
      <button type="button" className="sio-btn sio-btn-primary" data-primary="true" aria-disabled={!ready} aria-describedby={!ready && lock ? "on5-lock-line" : undefined} onClick={() => ready && onPress()}>
        {label}
      </button>
      {!ready && lock ? (
        <p className="il-lock-line" id="on5-lock-line">
          {lock}
        </p>
      ) : null}
    </div>
  );
  const goNext = () => act({ type: "continue" });
  const advance = () => act({ type: "advance" });
  const chip = (key: string, text: string, isDone: boolean) => (
    <span key={key} className="il-chip" data-chip={key} data-state={isDone ? "done" : "todo"}>
      {text}
    </span>
  );
  const faultLine: Record<string, string> = fault ? { "data-fault-line": "true" } : {};
  const line = (text: string, tone: "ok" | "hint", attrs: Record<string, string> = {}) => (
    <p className="il-feedback" data-tone={tone} {...attrs}>
      {text}
    </p>
  );
  // A full hole's refusal, on screen as well as spoken (the live region says it once). It sits in the rail with the
  // rest of the feedback, on the rail's own surface, so it can never cover the status, a wire or the dock.
  const refusal = note?.show ? (
    <p className="il-feedback on5-refusal" data-tone="hint" data-bench-note="true" key={note.seq}>
      {note.text}
    </p>
  ) : null;

  let rail: ReactNode;
  let primary: ReactNode;

  if (screen === "s1") {
    const { s1 } = state;
    rail = (
      <>
        {heading}
        <p className="il-text">{done ? L5["l5.s1.afterBoth"] : L5["l5.s1.text"]}</p>
        <Prompt text={L5["l5.s1.prompt"]} done={done} />
        <div className="on5-chips">
          {chip("switch", s1.switchOn ? L5["l5.s1.chipSwitchDone"] : L5["l5.s1.chipSwitchNeeded"], s1.switchOn)}
          {chip("inspect", s1.inspected ? L5["l5.s1.chipInspectDone"] : L5["l5.s1.chipInspectNeeded"], s1.inspected)}
        </div>
        {s1.inspected && s1.closeUp ? line(L5["l5.s1.liveInspected"], "hint", { "data-s1-line": "inspected" }) : s1.switchOn && !done ? line(L5["l5.s1.liveSwitchOnDark"], "hint", { "data-s1-line": "switch" }) : null}
      </>
    );
    primary = footer(L5["l5.runner.continue"], done, L5["l5.s1.lockContinue"], goNext);
  } else if (screen === "s2") {
    const { s2 } = state;
    const stepIndex = S2_STEPS.findIndex((s) => s.id === s2.step);
    const summary = (withReason: boolean) => (
      <div className="il-summary il5-echo">
        <p>
          <strong>{L5["l5.s2.yourPrediction"]}</strong>
          <span>{PREDICT_OPTIONS[s2.predict ?? UNSURE]}</span>
        </p>
        {withReason ? (
          <p>
            <strong>{L5["l5.s2.yourReason"]}</strong>
            <span>{WHY_OPTIONS[s2.why ?? UNSURE]}</span>
          </p>
        ) : null}
      </div>
    );
    let body: ReactNode;
    if (s2.step === "predict") {
      body = (
        <>
          <StudentGuess chip={L5["l5.s2.studentChipUntested"]} text={L5["l5.s2.studentBet"]} held />
          <p className="il-stem" id="on5-predict-stem">
            {L5["l5.s2.predict.stem"]}
          </p>
          <Choice name="on5-predict" options={PREDICT_OPTIONS} value={s2.predict} labelledBy="on5-predict-stem" onPick={(i) => act({ type: "pickPredict", index: i })} />
        </>
      );
      primary = footer(L5["l5.runner.nextStep"], canAdvance(state), L5["l5.s2.lockPredict"], advance);
    } else if (s2.step === "why") {
      body = (
        <>
          {summary(false)}
          <p className="il-stem" id="on5-why-stem">
            {L5["l5.s2.why.stem"]}
          </p>
          <Choice name="on5-why" options={WHY_OPTIONS} value={s2.why} labelledBy="on5-why-stem" onPick={(i) => act({ type: "pickWhy", index: i })} />
        </>
      );
      primary = footer(L5["l5.s2.commitTest"], canAdvance(state), L5["l5.s2.lockWhy"], advance);
    } else if (s2.step === "test") {
      const key = s2LineKey(state);
      body = (
        <>
          {summary(true)}
          <p className="il-text" data-s2-text={s2TextKey(state)}>
            {L5[s2TextKey(state)]}
          </p>
          {s2Prompt(state) ? <Prompt text={s2Prompt(state)!} /> : null}
          {/* The dark first fix is held still for a beat before its line arrives (openingNight5.css on5-still). */}
          {key ? line(L5[key], s2.tested ? "ok" : "hint", { "data-nudge": key, "data-still": key === "l5.s2.test.nudgeSecondFault" ? "true" : "false", ...faultLine }) : null}
          {refusal}
        </>
      );
      primary = footer(L5["l5.runner.nextStep"], canAdvance(state), L5["l5.s2.test.lockContinue"], advance);
    } else {
      const picked = s2.reconcile !== null;
      const fb = s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE);
      body = (
        <>
          <StudentGuess chip={L5["l5.s2.studentChipDidNotHold"]} text={L5["l5.s2.studentDidNotHold"]} held={false} />
          {summary(true)}
          <p className="il-note il5-pair" data-pair={fb}>
            {L5[fb]}
          </p>
          <p className="il-stem" id="on5-reconcile-stem">
            {L5["l5.s2.reconcile.stem"]}
          </p>
          <div className="il-reconcile" role={picked ? "list" : "group"} aria-labelledby={picked ? undefined : "on5-reconcile-stem"}>
            {RECONCILE_OPTIONS.map((option, i) => {
              const fits = i === RECONCILE_KEY;
              return picked ? (
                <div key={option} role="listitem" className="il-evidence" data-fits={fits ? "true" : "false"} data-picked={s2.reconcile === i ? "true" : "false"}>
                  <span className="il-evidence-mark" aria-hidden="true" />
                  <span className="il-evidence-text">{option}</span>
                  <span className="il-badge" data-tone={fits ? "ok" : "bad"}>
                    {fits ? L5["l5.s2.badgeFits"] : L5["l5.s2.badgeCheck"]}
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
          {picked ? <Professor text={L5["l5.s2.reconcile.explain"]} /> : null}
        </>
      );
      primary = footer(L5["l5.runner.continue"], done, L5["l5.s2.lockReconcile"], goNext);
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
        {depth(L5["l5.s2.eng"])}
      </>
    );
  } else if (screen === "s3") {
    const all = s3Done(state.s3);
    rail = (
      <>
        {heading}
        <p className="il-text" data-s3-text={s3TextKey(state)}>
          {L5[s3TextKey(state)]}
        </p>
        <Prompt text={L5["l5.s3.prompt"]} done={all} />
        <div className="on5-chips">{chip("checks", all ? L5["l5.s3.chipChecksDone"] : L5["l5.s3.chipChecksNeeded"], all)}</div>
        {state.s3.visited > 0 ? (
          <p className="il-note" data-caption={state.s3.visited}>
            {CHECK_CAPTIONS[state.s3.visited - 1]}
          </p>
        ) : null}
        {/* Once the fourth point is checked the button has nothing left to do: it goes, and its room goes to the
            wrap-up and Engineering depth (focus moves to the heading). */}
        {all ? null : (
          <button type="button" className="sio-btn sio-btn-quiet il-btn-secondary" data-action="check-next" onClick={() => act({ type: "checkNext" })}>
            {L5["l5.s3.stepBtn"]}
          </button>
        )}
        {all ? <Professor text={L5["l5.s3.explain"]} /> : null}
        {depth(L5["l5.s3.eng"])}
      </>
    );
    primary = footer(L5["l5.runner.continue"], done, L5["l5.s3.lockContinue"], goNext);
  } else if (screen === "s4") {
    const { s4 } = state;
    const view = s4Now;
    rail = (
      <>
        {heading}
        <Professor text={view.text} diagnosis={view.diagnosis ?? undefined} />
        <div className="on5-chips">{s4Chips(state).map((c, i) => chip(`round${i + 1}`, c.text, c.done))}</div>
        {!s4.modelDone ? (
          <>
            {s4.modelStep > 0 ? (
              <p className="il-note" data-caption={s4.modelStep}>
                {CHECK_CAPTIONS[s4.modelStep - 1]}
              </p>
            ) : null}
            <button
              type="button"
              className="sio-btn sio-btn-quiet il-btn-secondary"
              data-action="prof-check"
              aria-label={L5["l5.s4.traceBtnAria"]}
              aria-disabled={(s4.modelStep > 0 && !s4.instant) || undefined}
              onClick={() => act({ type: "profCheck", instant: reduced })}
            >
              {L5["l5.s4.traceBtn"]}
            </button>
          </>
        ) : view.prompt ? (
          <Prompt text={view.prompt} />
        ) : null}
        {view.line ? line(view.line.text, view.line.tone, { "data-s4-line": "true", ...faultLine }) : null}
        {refusal}
      </>
    );
    primary = s4.roundDone && s4.round < ROUNDS - 1 ? footer(L5["l5.runner.nextStep"], true, null, advance) : footer(L5["l5.runner.continue"], done, L5["l5.s4.lockContinue"], goNext);
  } else {
    const attempt = state.attempt;
    rail = result ? (
      <>
        {heading}
        {line(result.line, result.tone, { "data-solved": state.result?.outcome ?? "" })}
        <div className="il-results">
          <p className="il-result">{result.thisRun}</p>
          {result.best ? <p className="il-result il-result-best">{result.best}</p> : null}
        </div>
        {result.solved ? (
          <div className="sio-upnext on5-upnext">
            <span className="sio-upnext-label">{L5["l5.runner.upNext"]}</span>
            <span className="sio-upnext-title">{L5["l5.runner.nextTitle"]}</span>
            <TwoLampTease />
            <span className="sio-upnext-text">{L5["l5.s5.nextMystery"]}</span>
          </div>
        ) : null}
      </>
    ) : (
      <>
        {heading}
        <p className="il-text">{s5EntryText(state)}</p>
        <Prompt text={s5Prompt(state)} />
        <p className="il-observation" data-observation={s5ObservationKey(state)} {...faultLine}>
          {L5[s5ObservationKey(state)]}
        </p>
        {hint ? line(hint.text, "hint", { "data-hint": String(hint.level) }) : null}
        {refusal}
        {attempt && attempt.hintLevel < 2 ? (
          <div className="il-help-row">
            <button type="button" className="sio-btn sio-btn-quiet il5-hint-btn" data-action="hint" onClick={() => act({ type: "hint" })}>
              {attempt.hintLevel === 0 ? L5["l5.s5.showHintBtn"] : L5["l5.s5.moreHelpBtn"]}
            </button>
          </div>
        ) : null}
      </>
    );
    primary = result ? (
      <div className="il-primary il-primary-stack">
        {result.dealLabel ? (
          <button type="button" className="sio-btn sio-btn-primary" data-action="deal" onClick={() => act({ type: "deal" })}>
            {result.dealLabel}
          </button>
        ) : null}
        <button type="button" className="sio-btn sio-btn-leaf" data-action="coming-soon" aria-disabled="true" aria-label={L5["l5.runner.nextLockedAria"]}>
          {L5["l5.runner.nextComingSoon"]}
        </button>
        <button type="button" className="sio-btn sio-btn-quiet" data-action="restart" onClick={() => act({ type: "restart" })}>
          {L5["l5.runner.replayStart"]}
        </button>
      </div>
    ) : null;
  }

  // QA-only skip (?review=1), in the top bar: every screen until Screen 5 has a result. Skipping voids this run's XP.
  const skipButton =
    reviewMode && !(screen === "s5" && state.result) ? (
      <button type="button" className="sio-btn sio-btn-quiet il-skip" data-action="skip" onClick={() => act({ type: "skip" })}>
        {L5["l5.runner.nextPage"]}
      </button>
    ) : null;

  return (
    <div ref={rootRef} className="sio-root sio-shell il-root il5-root on5-root" data-reduced-motion={reduced ? "true" : "false"} data-screen={screen} data-mode={mode} data-columns={oneColumn ? "1" : "2"} data-font-scaled={fontScaled ? "true" : undefined} style={fontScaled ? ({ "--on5-font-scale": fontScale } as CSSProperties) : undefined} data-s2-step={screen === "s2" && state.s2.step === "explain" && state.s2.reconcile === null ? "explain-open" : undefined} data-ended={screen === "s5" && state.result ? "true" : undefined}>
      <header className="sio-chrome">
        <Link href="/" className="sio-exit" aria-label={L5["l5.runner.exitAria"]}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sio-title">
          <span className="sio-chapter">{L5["l5.meta.chapter"]}</span>
          <h1 className="sio-lesson-name">{L5["l5.meta.title"]}</h1>
        </div>
        <div className="sio-progress" role="img" aria-label={progressLabel}>
          {SCREENS.map((id, i) => (
            <span key={id} className="sio-seg" data-state={i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
        <span className="sio-qa-tag">{L5["l5.runner.qaBadge"]}</span>
        {skipButton}
        <button type="button" className="sio-icon-btn" aria-label={sfxMuted ? L5["l5.runner.soundOnAria"] : L5["l5.runner.soundOffAria"]} onClick={() => progress.toggleSound()}>
          <span aria-hidden="true">{sfxMuted ? "🔇" : "🔊"}</span>
        </button>
      </header>
      {/* Sighted only: the live region below says the same line once. Never focusable, never in the way of a press. */}
      {fault ? (
        <div className="on5-fault" ref={faultRef} aria-hidden="true" data-fault={fault.kind} data-fault-key={fault.lineKey}>
          <strong className="on5-fault-head">{fault.header}</strong>
          <span className="on5-fault-text">{L5[fault.lineKey]}</span>
        </div>
      ) : null}
      <main className="sio-main il-main">
        <section className="sio-bench-pane" aria-label={paneAria}>
          {benchPane}
          <p className="sr-only" aria-live="polite" data-live="true">
            {note ? <span key={note.seq}>{note.text}</span> : <span key={`live-${liveSeq}`}>{state.live}</span>}
          </p>
        </section>
        <aside className="sio-rail" aria-labelledby="on5-heading">
          <div className="sio-card il-card" key={`${screen}-${attemptId}`}>
            <div className="il-card-body" ref={railRef}>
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
        <img src={PORTRAIT.student} alt={L5["l5.char.student"]} width={28} height={28} />
        <span className="il-guess-name">{L5["l5.s2.studentGuessLabel"]}</span>
        <span className="il-guess-chip">{chip}</span>
      </div>
      <p>{text}</p>
    </div>
  );
}

/** Professor Ohmie speaks in the rail only, never on the circuit stage. The portrait is decorative (the label beside it
    names the speaker); if the image cannot load the header is the label alone. */
function Professor({ text, diagnosis }: { text: string; diagnosis?: string }) {
  const [portrait, setPortrait] = useState(true);
  return (
    <div className="il-prof" data-s4-diagnosis={diagnosis}>
      <div className="il-prof-head">
        {portrait ? <img className="on5-portrait" src={PORTRAIT.professor} alt="" width={38} height={38} onError={() => setPortrait(false)} /> : null}
        <span>{L5["l5.char.professor"]}</span>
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

export default OpeningNight5Lesson;
