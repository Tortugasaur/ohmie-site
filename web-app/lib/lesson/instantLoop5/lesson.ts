// Instant Loop, five screens (item 564, Luigi approval Dec 21): the pure lesson model behind /qa/instant-loop.
//
//   S1 Explore   light the fort book with the lamp's base switch (no quiz)
//   S2 Discover  inside the same lamp: Predict, Why?, Test (open and reconnect either wire), Explain (one reconcile pick)
//   S3 Model     the same lamp unfolded into a flat loop: trace four segments, see the switch open and close the circuit
//   S4 Guided    Professor Ohmie's two-step trace finds the loose lampOut clip; the learner reconnects it
//   S5 Check     one differently located loose clip, no cues; two opt-in hint levels; assisted, practice and skipped
//                runs never count as unaided mastery
//
// One series loop throughout: two AA cells (3 V nominal) + → plus-side wire → bulb → minus-side wire → switch → −.
// Every rule Leo listed as "must never earn credit" is enforced here, in `step`, and pinned by lesson.test.ts. `step`
// is pure: the same state, action and random source always give the same next state, so two actions in one tick apply
// in order. All learner-facing words come from the generated copy contract.

import { IL5, IL5_QUESTIONS, type Il5Key } from "./contract";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

export const WIRE_IDS = ["plus", "minus"] as const;
export type WireId = (typeof WIRE_IDS)[number];

/** Six clips of the unfolded loop, clockwise from battery plus. */
export const CLIP_IDS = ["batteryPlus", "lampIn", "lampOut", "switchBulb", "switchBattery", "batteryMinus"] as const;
export type ClipId = (typeof CLIP_IDS)[number];
/** Screen 4 always opens this clip; Screen 5 never does. */
export const GUIDED_CLIP: ClipId = "lampOut";
export const MASTERY_CLIPS: readonly ClipId[] = CLIP_IDS.filter((id) => id !== GUIDED_CLIP);
export const PLUS_SIDE: readonly ClipId[] = ["batteryPlus", "lampIn"];
export const isPlusSide = (id: ClipId): boolean => PLUS_SIDE.includes(id);

export const TRACE_SEGMENTS = 4;
export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

export const CLIP_NAMES: Record<ClipId, string> = {
  batteryPlus: IL5["il5.clip.batteryPlus"],
  lampIn: IL5["il5.clip.lampIn"],
  lampOut: IL5["il5.clip.lampOut"],
  switchBulb: IL5["il5.clip.switchBulb"],
  switchBattery: IL5["il5.clip.switchBattery"],
  batteryMinus: IL5["il5.clip.batteryMinus"],
};
export const WIRE_NAMES: Record<WireId, string> = {
  plus: IL5["il5.s2.clipPlusAria"],
  minus: IL5["il5.s2.clipMinusAria"],
};
export const SEGMENT_NAMES: readonly string[] = [IL5["il5.s3.seg1Aria"], IL5["il5.s3.seg2Aria"], IL5["il5.s3.seg3Aria"], IL5["il5.s3.seg4Aria"]];
export const MODE_NAMES: Record<ScreenId, string> = {
  s1: IL5["il5.mode.explore"],
  s2: IL5["il5.mode.discover"],
  s3: IL5["il5.mode.model"],
  s4: IL5["il5.mode.guided"],
  s5: IL5["il5.mode.check"],
};

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

// ── State ─────────────────────────────────────────────────────────────────────

/** The all-in-one fort lamp (Screens 1-2): base switch and its two internal wires. */
export interface Lamp {
  switchClosed: boolean;
  wires: Record<WireId, boolean>;
}

/** The unfolded loop model (Screens 3-5). */
export interface Loop {
  switchClosed: boolean;
  clips: Record<ClipId, boolean>;
}

export type S2Step = "predict" | "why" | "test" | "explain";

export interface S2 {
  step: S2Step;
  predict: number | null;
  why: number | null;
  /** The wire of a clean powered open that is still waiting for its reconnect (lit → dark, nothing else touched). */
  cycle: WireId | null;
  /** Wires with one clean powered open and reconnect. One is enough; both are allowed. */
  observed: WireId[];
  /** First and only reconcile pick. */
  reconcile: number | null;
}

export interface S3 {
  /** Segments traced so far, in loop order (0..4). */
  traced: number;
  /** The learner's own toggle opened the circuit / closed it. */
  sawOpen: boolean;
  sawClosed: boolean;
}

export interface S4 {
  /** Professor's worked trace: 0 not started, 1 "Confirm switch is on", 2 "Trace both lamp wires" (done). */
  traceStep: 0 | 1 | 2;
  /** The learner changed something other than the loose clip during the repair. */
  detour: boolean;
  note: "wrongSwitch" | "wrongOtherClip" | null;
  done: boolean;
}

/** first: the session's first independent fault. fresh: a later fault on a clip not seen yet. practice: every
 * mastery clip already appeared this session, so this repeat can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
export type Outcome = "unaided" | "assisted" | "practice" | "skipped";

export interface Attempt {
  id: number;
  clip: ClipId;
  kind: AttemptKind;
  /** Dealt in place from the solved screen (Try a fresh fault / Practice another fault). */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  touched: boolean;
  solved: boolean;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  hasLit: boolean;
  lamp: Lamp;
  s2: S2;
  s3: S3;
  s4: S4;
  loop: Loop;
  attempt: Attempt | null;
  /** Result of the solved attempt on screen, or the skipped recap. */
  result: RunResult | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Mastery clips dealt this session. Kept across Replay from start. */
  seen: ClipId[];
  lastDealt: ClipId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | null;
  /** Polite live-region text for the latest change. */
  live: string;
}

export type Action =
  | { type: "toggleSwitch" }
  | { type: "toggleWire"; wire: WireId }
  | { type: "toggleClip"; clip: ClipId }
  | { type: "pickPredict"; index: number }
  | { type: "pickWhy"; index: number }
  /** The rail's explicit step button: Next (Predict), Test inside the lamp (Why?), Next (Test). */
  | { type: "advance" }
  | { type: "reconcile"; index: number }
  | { type: "traceSegment"; index: number }
  | { type: "traceNext" }
  | { type: "profTrace" }
  /** The animated worked trace reaching its second step by itself (never starts the trace). */
  | { type: "profTraceAuto" }
  | { type: "hint" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const allClips = (on = true): Record<ClipId, boolean> => Object.fromEntries(CLIP_IDS.map((id) => [id, on])) as Record<ClipId, boolean>;
const FRESH_S2: S2 = { step: "predict", predict: null, why: null, cycle: null, observed: [], reconcile: null };
const FRESH_S3: S3 = { traced: 0, sawOpen: false, sawClosed: false };
const FRESH_S4: S4 = { traceStep: 0, detour: false, note: null, done: false };

export function startLesson(): Lesson {
  return {
    screen: "s1",
    hasLit: false,
    lamp: { switchClosed: false, wires: { plus: true, minus: true } },
    s2: FRESH_S2,
    s3: FRESH_S3,
    s4: FRESH_S4,
    loop: { switchClosed: false, clips: allClips() },
    attempt: null,
    result: null,
    skipped: false,
    seen: [],
    lastDealt: null,
    deals: 0,
    best: null,
    live: "",
  };
}

// ── Circuit ───────────────────────────────────────────────────────────────────

export const lampLit = (lamp: Lamp): boolean => lamp.switchClosed && lamp.wires.plus && lamp.wires.minus;
export const openClips = (loop: Loop): ClipId[] => CLIP_IDS.filter((id) => !loop.clips[id]);
export const loopLit = (loop: Loop): boolean => loop.switchClosed && openClips(loop).length === 0;

/** Is the lamp on the current screen lit? */
export function isLit(state: Lesson): boolean {
  return state.screen === "s1" || state.screen === "s2" ? lampLit(state.lamp) : loopLit(state.loop);
}

// ── Gates ─────────────────────────────────────────────────────────────────────

export const s2Observed = (s2: S2): boolean => s2.observed.length > 0;
export const s3TraceDone = (s3: S3): boolean => s3.traced >= TRACE_SEGMENTS;
export const s3SwitchDone = (s3: S3): boolean => s3.sawOpen && s3.sawClosed;
export const s3Done = (s3: S3): boolean => s3TraceDone(s3) && s3SwitchDone(s3);

/** Stage controls (switch, wires, clips) take input. */
export function controlsLive(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
    case "s3":
      return true;
    case "s2":
      return state.s2.step === "test" || state.s2.step === "explain";
    case "s4":
      return state.s4.traceStep === 2 && !state.s4.done;
    case "s5":
      return !!state.attempt && !state.attempt.solved && !state.result;
  }
}

/** The screen's own work is finished (Continue opens; Screen 5 has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return state.hasLit;
    case "s2":
      return state.s2.step === "explain" && state.s2.reconcile !== null;
    case "s3":
      return s3Done(state.s3);
    case "s4":
      return state.s4.done;
    case "s5":
      return !!state.attempt?.solved;
  }
}

/** Engineering depth (Screens 2 and 3) opens only once the screen is finished. */
export const depthUnlocked = (state: Lesson): boolean => (state.screen === "s2" || state.screen === "s3") && screenDone(state);

/** The rail's step button is ready (Screen 2). */
export function canAdvance(state: Lesson): boolean {
  if (state.screen !== "s2") return false;
  const { step, predict, why } = state.s2;
  return step === "predict" ? predict !== null : step === "why" ? why !== null : step === "test" ? s2Observed(state.s2) : false;
}

export const unseenMasteryClips = (seen: readonly ClipId[]): ClipId[] => MASTERY_CLIPS.filter((id) => !seen.includes(id));

/** Unaided mastery: a fresh, unseen, unhinted, unskipped repair of the single loose clip. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

// ── Words ─────────────────────────────────────────────────────────────────────

export function statusPill(state: Lesson): string {
  if (state.screen === "s1" || state.screen === "s2") {
    if (!state.lamp.switchClosed) return IL5["il5.status.lampOff"];
    return lampLit(state.lamp) ? IL5["il5.status.lampLit"] : IL5["il5.status.lampDarkSwitchOn"];
  }
  if (state.screen === "s3") return state.loop.switchClosed ? IL5["il5.status.closedCircuit"] : IL5["il5.status.openCircuit"];
  // Screens 4-5: only what a person at the bench sees. One open clip or several read the same; no gap is ever named.
  if (!state.loop.switchClosed) return IL5["il5.status.lampOff"];
  return loopLit(state.loop) ? IL5["il5.status.closedCircuit"] : IL5["il5.status.lampDarkSwitchOn"];
}

const PREDICT_KEY = IL5_QUESTIONS.S2_Predict.correctIndex;
const WHY_KEY = IL5_QUESTIONS.S2_Why.correctIndex;
const UNSURE = 3;
export const RECONCILE_KEY = IL5_QUESTIONS.S2_Reconcile.correctIndex;

export const PREDICT_OPTIONS: readonly string[] = [IL5["il5.s2.predict.opt0"], IL5["il5.s2.predict.opt1"], IL5["il5.s2.predict.opt2"], IL5["il5.s2.predict.opt3"]];
export const WHY_OPTIONS: readonly string[] = [IL5["il5.s2.why.opt0"], IL5["il5.s2.why.opt1"], IL5["il5.s2.why.opt2"], IL5["il5.s2.why.opt3"]];
export const RECONCILE_OPTIONS: readonly string[] = [IL5["il5.s2.reconcile.opt0"], IL5["il5.s2.reconcile.opt1"]];

/** Leo's sixteen prediction and reason pairs (uncertainty included): one targeted line each, never a penalty. */
export function s2FeedbackKey(predict: number, why: number): Il5Key {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "il5.s2.fb.bothMatched" : why === UNSURE ? "il5.s2.fb.outcomeUncertainWhy" : "il5.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "il5.s2.fb.uncertainWithReason" : "il5.s2.fb.uncertainExplored";
  return whyKey ? "il5.s2.fb.reasonOnly" : "il5.s2.fb.neitherMatched";
}

/** Screen 2 Test: the one targeted line for the lamp as it stands, or null. */
export function s2Nudge(state: Lesson): string | null {
  const { lamp } = state;
  const anyOpen = !lamp.wires.plus || !lamp.wires.minus;
  if (!anyOpen) return null;
  return lamp.switchClosed ? IL5["il5.s2.test.nudgeReconnect"] : IL5["il5.s2.test.nudgeSwitchOn"];
}

/** Screen 3: the line that says what is still missing once one of the two jobs is done. */
export function s3Nudge(s3: S3): string | null {
  if (s3Done(s3)) return null;
  if (s3TraceDone(s3)) return IL5["il5.s3.nudgeSwitch"];
  if (s3SwitchDone(s3)) return IL5["il5.s3.nudgeTrace"];
  return null;
}

/** Screen 4 repair line: targeted guidance while open, the success line once fixed. */
export function s4Line(state: Lesson): string | null {
  const { s4 } = state;
  if (s4.done) return s4.detour ? IL5["il5.s4.successRestored"] : IL5["il5.s4.success"];
  return s4.note === "wrongSwitch" ? IL5["il5.s4.wrongSwitch"] : s4.note === "wrongOtherClip" ? IL5["il5.s4.wrongOtherClip"] : null;
}

/** Screen 5 hint for the loop as it stands (only after the learner asked). Never names a clip. */
export function s5Hint(state: Lesson): { level: 1 | 2; text: string; region: "plus" | "minus" | null } | null {
  const a = state.attempt;
  if (!a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return { level: 1, text: IL5["il5.s5.hint1"], region: null };
  const open = openClips(state.loop);
  if (!state.loop.switchClosed) return { level: 2, text: IL5["il5.s5.hint2Switch"], region: null };
  if (open.length >= 2) return { level: 2, text: IL5["il5.s5.hint2Both"], region: null };
  if (open.length === 1 && isPlusSide(open[0])) return { level: 2, text: IL5["il5.s5.hint2Plus"], region: "plus" };
  return { level: 2, text: IL5["il5.s5.hint2Minus"], region: "minus" };
}

export interface S5View {
  /** Teaching line at the top of the rail. */
  text: string;
  /** Neutral observation while unsolved; the solved line after. */
  line: string;
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-fault button on the solved screen. */
  dealLabel: string | null;
}

const bestLine = (best: Lesson["best"]): string | null => (best === "unaided" ? IL5["il5.s5.bestUnaided"] : best === "assisted" ? IL5["il5.s5.bestAssisted"] : null);

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  if (state.result?.outcome === "skipped" && !a?.solved) {
    return { text: IL5["il5.s5.skippedRecap"], line: "", solved: false, thisRun: null, best: bestLine(state.best), dealLabel: null };
  }
  if (!a) return null;
  const text = a.kind === "practice" ? IL5["il5.s5.replayTextPractice"] : a.viaDeal ? IL5["il5.s5.replayTextFresh"] : IL5["il5.s5.text"];
  if (!a.solved || !state.result) {
    return { text, line: a.touched ? IL5["il5.s5.neutralStillDark"] : IL5["il5.s5.neutralInitial"], solved: false, thisRun: null, best: null, dealLabel: null };
  }
  const { outcome } = state.result;
  const practice = a.kind === "practice";
  const line = practice
    ? a.assisted
      ? IL5["il5.s5.solvedPracticeAssisted"]
      : IL5["il5.s5.solvedPracticeNoHint"]
    : a.assisted
      ? IL5["il5.s5.solvedAssisted"]
      : IL5["il5.s5.solvedUnaided"];
  const thisRun = outcome === "skipped" ? null : outcome === "practice" ? IL5["il5.s5.xpPracticeOnly"] : outcome === "unaided" ? IL5["il5.s5.xpUnaided"] : IL5["il5.s5.xpAssisted"];
  // The session-best line shows only where it adds something: a practice repeat, or a run below the earlier best.
  const best = outcome === "practice" || (outcome === "assisted" && state.best === "unaided") ? bestLine(state.best) : null;
  // A skipped run offers only Replay from start; an assisted solve offers a fresh fault while an unseen spot is left.
  const dealLabel = outcome === "skipped" ? null : outcome === "assisted" && unseenMasteryClips(state.seen).length > 0 ? IL5["il5.s5.tryFreshBtn"] : IL5["il5.s5.practiceAnotherBtn"];
  return { text: outcome === "skipped" ? IL5["il5.s5.skippedRecap"] : text, line, solved: true, thisRun, best, dealLabel };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's single loose clip: an unseen mastery clip while one is left, otherwise a practice repeat that never
 * reuses the clip dealt last. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenMasteryClips(state.seen);
  const practice = unseen.length === 0;
  const clip = practice ? pick(MASTERY_CLIPS.filter((id) => id !== state.lastDealt), random) : pick(unseen, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, clip, kind, viaDeal, assisted: false, hintLevel: 0, touched: false, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    loop: { switchClosed: true, clips: { ...allClips(), [clip]: false } },
    seen: state.seen.includes(clip) ? state.seen : [...state.seen, clip],
    lastDealt: clip,
    deals: state.deals + 1,
  };
}

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      return { ...state, screen, s2: FRESH_S2, lamp: { switchClosed: state.lamp.switchClosed, wires: { plus: true, minus: true } }, live: IL5["il5.s2.entryLive"] };
    case "s3":
      // The rocker's state carries from the lamp into its unfolded model.
      return { ...state, screen, s3: FRESH_S3, loop: { switchClosed: state.lamp.switchClosed, clips: allClips() }, live: IL5["il5.s3.entryLive"] };
    case "s4":
      return { ...state, screen, s4: FRESH_S4, loop: { switchClosed: true, clips: { ...allClips(), [GUIDED_CLIP]: false } }, live: IL5["il5.s4.entryLive"] };
    case "s5": {
      // An unsolved attempt (left by a skip) comes back as dealt, still assisted if it was.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      const next = pending
        ? { ...state, attempt: { ...pending, touched: false, viaDeal: false }, result: null, loop: { switchClosed: true, clips: { ...allClips(), [pending.clip]: false } } }
        : dealAttempt(state, false, random);
      const practice = next.attempt?.kind === "practice";
      return { ...next, screen, live: practice ? `${IL5["il5.s5.replayTextPractice"]} ${IL5["il5.s5.neutralInitial"]}` : IL5["il5.s5.entryLive"] };
    }
    default:
      return { ...state, screen };
  }
}

function stepS2Wire(state: Lesson, wire: WireId): Lesson {
  const wasLit = lampLit(state.lamp);
  const lamp: Lamp = { ...state.lamp, wires: { ...state.lamp.wires, [wire]: !state.lamp.wires[wire] } };
  const opened = !lamp.wires[wire];
  const nowLit = lampLit(lamp);
  let { cycle, observed } = state.s2;
  let live: string;
  if (opened) {
    // A clean cycle starts only from a lit lamp: this wire's opening is what turned it dark.
    cycle = wasLit ? wire : null;
    live = wasLit ? fill(IL5["il5.s2.liveOpenedDark"], { clip: WIRE_NAMES[wire] }) : fill(IL5["il5.clip.stateOpen"], { name: WIRE_NAMES[wire] });
  } else {
    if (cycle === wire && nowLit && !observed.includes(wire)) observed = [...observed, wire];
    cycle = null;
    live = nowLit ? fill(IL5["il5.s2.liveReconnectedLit"], { clip: WIRE_NAMES[wire] }) : fill(IL5["il5.clip.stateClosed"], { name: WIRE_NAMES[wire] });
  }
  const next = { ...state, lamp, s2: { ...state.s2, cycle, observed } };
  const nudge = s2Nudge(next);
  return { ...next, live: nudge ? `${live} ${nudge}` : live };
}

function stepLoopChange(state: Lesson, loop: Loop, changed: { clip?: ClipId; live: string }): Lesson {
  if (state.screen === "s4") {
    const lit = loopLit(loop);
    const soleFix = changed.clip === GUIDED_CLIP;
    const detour = state.s4.detour || !soleFix;
    // Guidance follows the loop as it stands: switch off first, then any clip other than the loose one left open.
    const note: S4["note"] = lit ? null : !loop.switchClosed ? "wrongSwitch" : openClips(loop).some((id) => id !== GUIDED_CLIP) ? "wrongOtherClip" : null;
    const next = { ...state, loop, s4: { ...state.s4, detour, note, done: lit } };
    const line = s4Line(next);
    return { ...next, live: line ? `${changed.live} ${line}` : changed.live };
  }
  // Screen 5.
  const a = state.attempt;
  if (!a) return state;
  const solved = loopLit(loop);
  const attempt: Attempt = { ...a, touched: true, solved };
  if (!solved) return { ...state, loop, attempt, live: `${changed.live} ${IL5["il5.s5.neutralStillDark"]}` };
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : outcome === "assisted" && state.best === null ? "assisted" : state.best;
  const next = { ...state, loop, attempt, result, best };
  const view = s5View(next);
  return { ...next, live: [changed.live, view?.line, IL5["il5.s5.bookRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
}

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  switch (action.type) {
    case "toggleSwitch": {
      if (!controlsLive(state)) return state;
      if (state.screen === "s1" || state.screen === "s2") {
        const lamp = { ...state.lamp, switchClosed: !state.lamp.switchClosed };
        const lit = lampLit(lamp);
        if (state.screen === "s1") return { ...state, lamp, hasLit: state.hasLit || lit, live: lit ? IL5["il5.s1.liveLit"] : IL5["il5.s1.liveOff"] };
        // Any switch change voids a powered open that is waiting for its reconnect.
        const next = { ...state, lamp, s2: { ...state.s2, cycle: null } };
        const nudge = s2Nudge(next);
        return { ...next, live: nudge ? `${statusPill(next)}. ${nudge}` : `${statusPill(next)}.` };
      }
      const loop = { ...state.loop, switchClosed: !state.loop.switchClosed };
      if (state.screen === "s3") {
        const s3 = { ...state.s3, sawOpen: state.s3.sawOpen || !loop.switchClosed, sawClosed: state.s3.sawClosed || loop.switchClosed };
        const base = loop.switchClosed ? IL5["il5.s3.liveClosed"] : IL5["il5.s3.liveOpen"];
        const tail = !s3SwitchDone(s3) || s3SwitchDone(state.s3) ? null : s3Done(s3) ? IL5["il5.s3.explain"] : s3Nudge(s3);
        return { ...state, loop, s3, live: tail ? `${base} ${tail}` : base };
      }
      return stepLoopChange(state, loop, { live: `${statusPillFor(state, loop)}.` });
    }
    case "toggleWire":
      return state.screen === "s2" && controlsLive(state) ? stepS2Wire(state, action.wire) : state;
    case "toggleClip": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state)) return state;
      const on = !state.loop.clips[action.clip];
      const loop = { ...state.loop, clips: { ...state.loop.clips, [action.clip]: on } };
      return stepLoopChange(state, loop, { clip: action.clip, live: fill(on ? IL5["il5.clip.stateClosed"] : IL5["il5.clip.stateOpen"], { name: CLIP_NAMES[action.clip] }) });
    }
    case "pickPredict":
      return state.screen === "s2" && state.s2.step === "predict" && action.index >= 0 && action.index < PREDICT_OPTIONS.length
        ? { ...state, s2: { ...state.s2, predict: action.index } }
        : state;
    case "pickWhy":
      return state.screen === "s2" && state.s2.step === "why" && action.index >= 0 && action.index < WHY_OPTIONS.length ? { ...state, s2: { ...state.s2, why: action.index } } : state;
    case "advance": {
      if (!canAdvance(state)) return state;
      const { s2 } = state;
      if (s2.step === "predict") return { ...state, s2: { ...s2, step: "why" }, live: IL5["il5.s2.why.stem"] };
      if (s2.step === "why") return { ...state, s2: { ...s2, step: "test" }, live: `${IL5["il5.s2.test.text"]} ${IL5["il5.s2.test.simNote"]}` };
      const fb = IL5[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: `${IL5["il5.s2.studentDidNotHold"]} ${fb} ${IL5["il5.s2.reconcile.stem"]}` };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? IL5["il5.s2.badgeFits"] : IL5["il5.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${IL5["il5.s2.reconcile.explain"]}` };
    }
    case "traceSegment":
    case "traceNext": {
      if (state.screen !== "s3" || s3TraceDone(state.s3)) return state;
      // Segments trace in loop order only: pressing a later one does nothing.
      if (action.type === "traceSegment" && action.index !== state.s3.traced) return state;
      const s3 = { ...state.s3, traced: state.s3.traced + 1 };
      const name = SEGMENT_NAMES[state.s3.traced];
      if (!s3TraceDone(s3)) return { ...state, s3, live: `${name}.` };
      return { ...state, s3, live: [`${name}.`, IL5["il5.s3.liveTraced"], s3Done(s3) ? IL5["il5.s3.explain"] : s3Nudge(s3)].filter(Boolean).join(" ") };
    }
    case "profTrace":
    case "profTraceAuto": {
      if (state.screen !== "s4" || state.s4.traceStep === 2) return state;
      if (action.type === "profTraceAuto" && state.s4.traceStep !== 1) return state;
      const traceStep = state.s4.traceStep === 0 ? 1 : 2;
      return {
        ...state,
        s4: { ...state.s4, traceStep },
        live: traceStep === 1 ? `${IL5["il5.s4.step1Label"]}.` : `${IL5["il5.s4.step2Label"]}. ${IL5["il5.s4.liveModelDone"]} ${IL5["il5.s4.textRepair"]}`,
      };
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 } };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "deal": {
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      const practice = next.attempt?.kind === "practice";
      return { ...next, live: `${practice ? IL5["il5.s5.replayTextPractice"] : IL5["il5.s5.replayTextFresh"]} ${IL5["il5.s5.neutralInitial"]}` };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        return { ...state, skipped: true, result: { outcome: "skipped", xp: 0, kind: state.attempt?.kind ?? "first" }, live: IL5["il5.s5.skippedRecap"] };
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen and earned, and an unsolved attempt stays
      // exactly as assisted as it was.
      if (state.screen !== "s5" || !(state.attempt?.solved || state.result)) return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, lastDealt: state.lastDealt, deals: state.deals, best: state.best, attempt: state.attempt && !state.attempt.solved ? state.attempt : null };
    }
    default:
      return state;
  }
}

function statusPillFor(state: Lesson, loop: Loop): string {
  return statusPill({ ...state, loop });
}
