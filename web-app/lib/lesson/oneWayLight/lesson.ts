// The One-Way Light, five screens (Section 1 lesson 3, item 642): the pure lesson model behind /qa/section1-l3,
// built to Leo's teaching contract (canonical copy d9ee9c8c) and Darren's design handoff.
//
//   S1 Explore   flip the powered fort bulb (it stays bright both ways) and light the protected LED tester, either
//                order. The LED cannot be flipped here, so Screen 2's prediction stays unspoiled.
//   S2 Discover  Predict, Why?, Test (see the LED reversed and dark, then forward and lit, both with the switch on),
//                Explain (one reconcile pick, either choice). Nothing seen with the switch off counts.
//   S3 Model     a magnified untrimmed LED: inspect the longer leg, the shorter leg and the flat rim edge, and align
//                the LED so the tester lights, in either order
//   S4 Guided    Professor Ohmie's two checks (closed loop, then the LED's clues against + and −), then the learner
//                lights the doorway LED: switch on, both clips closed, LED forward
//   S5 Check     a set of three rotated marker benches (plus on the right, bottom and top, in one of three orders),
//                no cues, each starting with its switch off. Each marker has one open wire clip (plus side or minus
//                side, drawn evenly and independently) and an LED that sits forward or reversed. The three LED ways
//                are one of the six mixed patterns (never all forward, never all reversed), drawn evenly when the
//                set is dealt and never changed afterwards (Leo, e6308 and e6317). So a set always needs at least
//                one LED flipped and at least one left alone: never flipping and always flipping both fail on every
//                one of the 144 deals, flipping by clip side passes on 18, and any fixed pattern on 24 (one in six).
//                The markers are not independent: after two LEDs that sit the same way the third sits the other
//                way. Changes made with the switch off are free. Switching on is the test: a dark test is counted
//                across the set and never forgotten. All three markers lit on an unseen set with no hint, no dark
//                test and no skip is unaided mastery (+30); hints or a dark test cap the set at +25; practice and
//                skipped runs pay nothing. The score records first-power-test success; it does not prove how the
//                learner got there.
//
// One protected series loop throughout: two AA cells + → built-in protection → LED → switch → −. Protection is never
// opened, adjusted or explained with numbers. Every "must never earn credit" rule is enforced here, in `step`, and
// pinned by lesson.test.ts. `step` is pure: the same state, action and random source always give the same next state,
// so two actions in one tick apply in order. All learner-facing words come from the generated copy contract.

import { L3, L3_QUESTIONS, type L3Key } from "./contract";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

/** forward: the longer leg sits in the plus clamp. */
export type LedWay = "forward" | "reversed";
export const CLIP_IDS = ["plus", "minus"] as const;
export type ClipId = (typeof CLIP_IDS)[number];
export const CLUE_IDS = ["long", "short", "flat"] as const;
export type ClueId = (typeof CLUE_IDS)[number];

/** Where battery plus sits. The whole tester is rotated (never mirrored): left 0°, bottom 90°, right 180°, top 270°. */
export type PlusSide = "left" | "right" | "top" | "bottom";
export const SET_IDS = ["rightBottomTop", "bottomTopRight", "topRightBottom"] as const;
export type SetId = (typeof SET_IDS)[number];
/** Leo's three marker sets, in marker order: where battery plus sits on each marker's bench. Every set uses right,
 * bottom and top once, and every marker slot sees each of them once across the sets. Screens 2-4 keep plus on the
 * left, so no marker does. A set is used up the moment it is dealt. */
export const SETS: Record<SetId, readonly [PlusSide, PlusSide, PlusSide]> = {
  rightBottomTop: ["right", "bottom", "top"],
  bottomTopRight: ["bottom", "top", "right"],
  topRightBottom: ["top", "right", "bottom"],
};
export const LED_WAYS = ["forward", "reversed"] as const;
/** What is wrong on one marker as it is dealt: which one wire clip is open, and which way the LED sits. */
export interface MarkerSetup {
  open: ClipId;
  led: LedWay;
}
/** Every marker setup: 2 clip sides x 2 LED ways. */
export const MARKER_SETUPS: readonly MarkerSetup[] = CLIP_IDS.flatMap((open) => LED_WAYS.map((led) => ({ open, led })));
export const MARKERS = 3;
export type MarkerIndex = 0 | 1 | 2;
export type PolarityTuple = readonly [LedWay, LedWay, LedWay];
/** The six mixed LED patterns of a set, in marker order. All forward and all reversed are left out, so every set has
 * at least one LED to leave alone and at least one to flip. */
export const MIXED_POLARITY_TUPLES: readonly PolarityTuple[] = [
  ["forward", "forward", "reversed"],
  ["forward", "reversed", "forward"],
  ["forward", "reversed", "reversed"],
  ["reversed", "forward", "forward"],
  ["reversed", "forward", "reversed"],
  ["reversed", "reversed", "forward"],
];
export type ClipTriple = readonly [ClipId, ClipId, ClipId];
/** The eight ways three markers can each have one open clip. */
export const CLIP_TRIPLES: readonly ClipTriple[] = CLIP_IDS.flatMap((a) => CLIP_IDS.flatMap((b) => CLIP_IDS.map((c) => [a, b, c] as const)));
export type SetSetups = readonly [MarkerSetup, MarkerSetup, MarkerSetup];
/** The session's first set (Darren: plus on the right opens the first deal). */
export const FIRST_SET: SetId = "rightBottomTop";

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

export const MODE_NAMES: Record<ScreenId, string> = {
  s1: L3["l3.mode.explore"],
  s2: L3["l3.mode.discover"],
  s3: L3["l3.mode.model"],
  s4: L3["l3.mode.guided"],
  s5: L3["l3.mode.check"],
};
/** Clip names: the doorway tester on Screen 4, the marker on Screen 5. */
export const CLIP_NAMES: Record<ClipId, string> = { plus: L3["l3.s4.clipPlusAria"], minus: L3["l3.s4.clipMinusAria"] };
export const S5_CLIP_NAMES: Record<ClipId, string> = { plus: L3["l3.s5.clipPlusAria"], minus: L3["l3.s5.clipMinusAria"] };
export const CLUE_BUTTONS: Record<ClueId, string> = { long: L3["l3.s3.clueLongBtn"], short: L3["l3.s3.clueShortBtn"], flat: L3["l3.s3.clueFlatBtn"] };
export const CLUE_CAPTIONS: Record<ClueId, string> = { long: L3["l3.s3.clueLongCaption"], short: L3["l3.s3.clueShortCaption"], flat: L3["l3.s3.clueFlatCaption"] };
export const CLUE_LABELS: Record<ClueId, string> = { long: L3["l3.canvas.longerLeg"], short: L3["l3.canvas.shorterLeg"], flat: L3["l3.canvas.flatRimEdge"] };

export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));

// ── State ─────────────────────────────────────────────────────────────────────

/** The protected LED tester: switch, the two wire clips on its posts, and the LED between its clamps. */
export interface Tester {
  on: boolean;
  clips: Record<ClipId, boolean>;
  led: LedWay;
}

/** The fort lamp bulb station (Screen 1). */
export interface Lamp {
  on: boolean;
  /** The bulb sits the other way round in its socket. It makes no difference to a bulb. */
  flipped: boolean;
}

export interface S1 {
  /** The bulb was flipped while its switch was on. */
  bulbDone: boolean;
  /** The learner's switch lit the protected LED. */
  ledDone: boolean;
}

export type S2Step = "predict" | "why" | "test" | "explain";

export interface S2 {
  step: S2Step;
  predict: number | null;
  why: number | null;
  /** The LED was seen reversed and dark with the switch on. */
  sawReversed: boolean;
  /** After that, it was seen forward and lit with the switch on. */
  sawForward: boolean;
  /** First and only reconcile pick. */
  reconcile: number | null;
}

export interface S3 {
  inspected: ClueId[];
  /** The clue pressed last (its caption shows in the rail). */
  last: ClueId | null;
  led: LedWay;
}

export interface S4 {
  /** Professor's worked check: 0 not started, 1 closed loop, 2 LED clues against + and −. */
  traceStep: 0 | 1 | 2;
  /** Started with static steps (reduced motion): the learner presses for step 2 and nothing runs by itself. */
  instant: boolean;
  /** Step 2 has finished. The repair opens only now, however fast the learner presses. */
  demoDone: boolean;
  /** The learner changed a clip or the switch during the repair. */
  detour: boolean;
  done: boolean;
}

/** first: the session's first independent set. fresh: a later set not seen yet. practice: unaided mastery is
 * already earned, or every set already appeared this session, so this one can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
/** recovered: all three markers lit with no hint, but at least one power test came up dark. */
export type Outcome = "unaided" | "recovered" | "assisted" | "practice" | "skipped";

/** One attempt is one set of three markers, repaired one after the other. */
export interface Attempt {
  id: number;
  set: SetId;
  /** Each marker's open clip and LED way, drawn when the set is dealt. Nothing changes it afterwards: not a hint, a
   * bench change, a dark test or Next marker. */
  setups: SetSetups;
  kind: AttemptKind;
  /** Dealt in place from the solved screen (Try a fresh marker set / Practice another marker set). */
  viaDeal: boolean;
  /** The marker on the bench: 0, then 1, then 2. */
  marker: MarkerIndex;
  /** The marker on the bench is lit: its bench is locked. On markers 0 and 1 only Next marker is open. */
  markerLit: boolean;
  /** Show hint was pressed at least once on any marker. Never cleared: not by Next marker or anything else. */
  assisted: boolean;
  /** Hint level on the marker on the bench (asked for again on the next marker). */
  hintLevel: 0 | 1 | 2;
  /** Power tests that came up dark, counted across all three markers. Never lowered: not by a change made afterwards
   * with the switch on or off, not by Next marker, not by anything else. */
  darkTests: number;
  /** The marker on the bench had a dark power test. */
  touched: boolean;
  /** Bench changes made, and how many of them were LED flips (for learning metrics; neither changes credit). */
  moves: number;
  flips: number;
  /** All three markers are lit. */
  solved: boolean;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  lamp: Lamp;
  tester: Tester;
  s1: S1;
  s2: S2;
  s3: S3;
  s4: S4;
  attempt: Attempt | null;
  /** Result of the solved attempt on screen, or the skipped recap. */
  result: RunResult | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Sets dealt as a first or fresh set this session. A set is used up the moment it is dealt: no solve, skip or
   * Replay from start gives it back. Kept across Replay from start. */
  seen: SetId[];
  lastDealt: SetId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | "recovered" | null;
  /** Polite live-region text for the latest change. */
  live: string;
  /** How many announcements this session has made. It goes up with every action that says something, so the same
   * words said twice in a row are still two announcements (the component re-reads the line when this changes). */
  said: number;
}

export type Action =
  /** Fort bulb switch (Screen 1). */
  | { type: "toggleLamp" }
  | { type: "flipBulb" }
  /** The protected LED tester's switch. */
  | { type: "toggleSwitch" }
  | { type: "flipLed" }
  | { type: "toggleClip"; clip: ClipId }
  | { type: "pickPredict"; index: number }
  | { type: "pickWhy"; index: number }
  /** The rail's explicit step button: Next (Predict), Test flipping the LED (Why?), Next (Test). */
  | { type: "advance" }
  | { type: "reconcile"; index: number }
  | { type: "inspect"; clue: ClueId }
  /** Watch Professor check. `instant` (reduced motion): static steps, one press each. Otherwise the press only starts
   * the check; step 2 and its end arrive by themselves. */
  | { type: "profTrace"; instant?: boolean }
  | { type: "profTraceAuto" }
  | { type: "profTraceDone" }
  | { type: "hint" }
  /** Screen 5: marker 1 or 2 is lit, move to the next marker. */
  | { type: "nextMarker" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const CLOSED: Record<ClipId, boolean> = { plus: true, minus: true };
const FRESH_S1: S1 = { bulbDone: false, ledDone: false };
const FRESH_S2: S2 = { step: "predict", predict: null, why: null, sawReversed: false, sawForward: false, reconcile: null };
const FRESH_S3: S3 = { inspected: [], last: null, led: "reversed" };
const FRESH_S4: S4 = { traceStep: 0, instant: false, demoDone: false, detour: false, done: false };

export function startLesson(): Lesson {
  return {
    screen: "s1",
    // Darren: the familiar fort bulb starts lit; the LED tester starts off.
    lamp: { on: true, flipped: false },
    tester: { on: false, clips: CLOSED, led: "forward" },
    s1: FRESH_S1,
    s2: FRESH_S2,
    s3: FRESH_S3,
    s4: FRESH_S4,
    attempt: null,
    result: null,
    skipped: false,
    seen: [],
    lastDealt: null,
    deals: 0,
    best: null,
    live: "",
    said: 0,
  };
}

/** The tester a marker opens with: switch off, its one clip open, its LED as dealt. */
export const setupTester = (setup: MarkerSetup): Tester => ({ on: false, clips: { plus: setup.open !== "plus", minus: setup.open !== "minus" }, led: setup.led });
/** The setup of the marker an attempt has on the bench. */
export const attemptSetup = (a: Pick<Attempt, "setups" | "marker">): MarkerSetup => a.setups[a.marker];
/** Where battery plus sits on the marker an attempt has on the bench. */
export const attemptPlus = (a: Pick<Attempt, "set" | "marker">): PlusSide => SETS[a.set][a.marker];

// ── Circuit ───────────────────────────────────────────────────────────────────

/** A filament bulb glows whichever way round it sits. */
export const lampLit = (lamp: Lamp): boolean => lamp.on;
export const clipsClosed = (tester: Tester): boolean => tester.clips.plus && tester.clips.minus;
/** The LED lights only with the switch on, both clips closed and the LED forward. */
export const testerLit = (tester: Tester): boolean => tester.on && clipsClosed(tester) && tester.led === "forward";

/** Is the LED on the current screen glowing? Screen 3's tester has no switch or clips to open. */
export const isLit = (state: Lesson): boolean => (state.screen === "s3" ? state.s3.led === "forward" : testerLit(state.tester));

/** Which way the LED on the current screen sits. */
export const ledWay = (state: Lesson): LedWay => (state.screen === "s3" ? state.s3.led : state.tester.led);

/** Where battery plus sits on the current screen. */
export const plusSide = (state: Lesson): PlusSide => (state.screen === "s5" && state.attempt ? attemptPlus(state.attempt) : "left");

export const OPPOSITE: Record<PlusSide, PlusSide> = { left: "right", right: "left", top: "bottom", bottom: "top" };
export const POS_WORDS: Record<PlusSide, string> = { left: L3["l3.pos.left"], right: L3["l3.pos.right"], top: L3["l3.pos.top"], bottom: L3["l3.pos.bottom"] };
/** The side of the tester the LED's longer leg sits on, as drawn: the plus clamp's side when forward. */
export const longLegSide = (plus: PlusSide, led: LedWay): PlusSide => (led === "forward" ? plus : OPPOSITE[plus]);

/** Screen 5, for a learner who cannot see the bench: where the battery marks, the clamps and the LED's legs sit.
 * Positions only. Nothing here says whether anything is right or wrong. */
export function s5Positions(state: Lesson): { battery: string; clamp: string; led: string } {
  const plus = plusSide(state);
  const long = longLegSide(plus, state.tester.led);
  const sides = { plusPos: POS_WORDS[plus], minusPos: POS_WORDS[OPPOSITE[plus]] };
  return {
    battery: fill(L3["l3.s5.batteryPosAria"], sides),
    clamp: fill(L3["l3.s5.clampPosAria"], sides),
    led: fill(L3["l3.s5.ledPosAria"], { longPos: POS_WORDS[long], shortPos: POS_WORDS[OPPOSITE[long]] }),
  };
}

/** A wire clip's name on the current screen. */
export const clipName = (state: Lesson, clip: ClipId): string => (state.screen === "s5" ? S5_CLIP_NAMES[clip] : CLIP_NAMES[clip]);
/** Screen 5: a clip button's whole accessible name, its state included (connected or open; never more). */
export const s5ClipLabel = (tester: Tester, clip: ClipId): string => fill(tester.clips[clip] ? L3["l3.s5.clipStateConnected"] : L3["l3.s5.clipStateOpen"], { clip: S5_CLIP_NAMES[clip] });

/** The tester switch's accessible name on each screen that has one. */
export const SWITCH_NAMES: Record<Exclude<ScreenId, "s3">, string> = { s1: L3["l3.s1.ledSwitchAria"], s2: L3["l3.s2.switchAria"], s4: L3["l3.s4.switchAria"], s5: L3["l3.s5.switchAria"] };

/** Screen 1: one status line per station. */
export const s1Status = (state: Lesson): { bulb: string; led: string } => ({
  bulb: state.lamp.on ? L3["l3.s1.bulbStatusOn"] : L3["l3.s1.bulbStatusOff"],
  led: state.tester.on ? L3["l3.s1.ledStatusOn"] : L3["l3.s1.ledStatusOff"],
});

// ── Gates ─────────────────────────────────────────────────────────────────────

export const s1Done = (s1: S1): boolean => s1.bulbDone && s1.ledDone;
/** Screen 2 Test is done once the LED was seen reversed and dark, then forward and lit, both under power. */
export const s2Observed = (s2: S2): boolean => s2.sawReversed && s2.sawForward;
/** Screen 2 Explain: the one reconcile pick is made (Professor Ohmie and Engineering depth open). */
export const s2Reconciled = (s2: S2): boolean => s2.step === "explain" && s2.reconcile !== null;
export const s3CluesDone = (s3: S3): boolean => CLUE_IDS.every((id) => s3.inspected.includes(id));
export const s3Aligned = (s3: S3): boolean => s3.led === "forward";
export const s3Done = (s3: S3): boolean => s3CluesDone(s3) && s3Aligned(s3);

/** Stage controls take input. */
export function controlsLive(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
    case "s3":
      return true;
    case "s2":
      return state.s2.step === "test" || state.s2.step === "explain";
    case "s4":
      return state.s4.traceStep === 2 && state.s4.demoDone && !state.s4.done;
    case "s5":
      return !!state.attempt && !state.attempt.markerLit && !state.attempt.solved && !state.result;
  }
}

/** The screen's own work is finished (Continue opens; Screen 5 has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return s1Done(state.s1);
    case "s2":
      return s2Reconciled(state.s2);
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

export const unseenSets = (seen: readonly SetId[]): SetId[] => SET_IDS.filter((id) => !seen.includes(id));

/** Screen 5: marker 1 or 2 is lit and the next marker is waiting. */
export const canNextMarker = (state: Lesson): boolean => state.screen === "s5" && !!state.attempt && state.attempt.markerLit && state.attempt.marker < MARKERS - 1 && !state.attempt.solved && !state.result;

/** Unaided mastery: all three markers of an unseen set lit by their first power test (switch on, both clips closed,
 * LED forward), with no hint, no dark test, no practice repeat and no skipped screen. It records what happened at
 * the bench, not how the learner worked it out. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && a.marker === MARKERS - 1 && testerLit(state.tester) && !a.assisted && a.darkTests === 0 && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

// ── Words ─────────────────────────────────────────────────────────────────────

/** Only what a person at the bench sees: switch position and whether the LED glows. Nothing names what is wrong. */
export function statusPill(state: Lesson): string {
  if (isLit(state)) return L3["l3.status.lightLit"];
  return state.screen === "s3" || state.tester.on ? L3["l3.status.lightDarkSwitchOn"] : L3["l3.status.lightOff"];
}

const PREDICT_KEY = L3_QUESTIONS.L3_S2_Predict.correctIndex;
const WHY_KEY = L3_QUESTIONS.L3_S2_Why.correctIndex;
export const UNSURE = 3;
export const RECONCILE_KEY = L3_QUESTIONS.L3_S2_Reconcile.correctIndex;

export const PREDICT_OPTIONS: readonly string[] = [L3["l3.s2.predict.opt0"], L3["l3.s2.predict.opt1"], L3["l3.s2.predict.opt2"], L3["l3.s2.predict.opt3"]];
export const WHY_OPTIONS: readonly string[] = [L3["l3.s2.why.opt0"], L3["l3.s2.why.opt1"], L3["l3.s2.why.opt2"], L3["l3.s2.why.opt3"]];
export const RECONCILE_OPTIONS: readonly string[] = [L3["l3.s2.reconcile.opt0"], L3["l3.s2.reconcile.opt1"]];

/** Leo's sixteen prediction and reason pairs (uncertainty included): one targeted line each, never a penalty. */
export function s2FeedbackKey(predict: number, why: number): L3Key {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "l3.s2.fb.bothMatched" : why === UNSURE ? "l3.s2.fb.outcomeUncertainWhy" : "l3.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "l3.s2.fb.uncertainWithReason" : "l3.s2.fb.uncertainExplored";
  return whyKey ? "l3.s2.fb.reasonOnly" : "l3.s2.fb.neitherMatched";
}

/** Screen 2 Test: the one targeted line for the tester as it stands, or null. */
export function s2NudgeKey(state: Lesson): L3Key | null {
  const { tester, s2 } = state;
  if (s2.step !== "test" || s2Observed(s2)) return null;
  if (!tester.on) return "l3.s2.test.nudgeSwitchOn";
  return tester.led === "reversed" ? "l3.s2.test.nudgeFlipBack" : null;
}
export const s2Nudge = (state: Lesson): string | null => {
  const key = s2NudgeKey(state);
  return key ? L3[key] : null;
};
/** Screen 2 Test action chip: the flips, or the switch first while it is off. */
export const s2Prompt = (state: Lesson): string => (state.tester.on || s2Observed(state.s2) ? L3["l3.s2.test.prompt"] : L3["l3.s2.test.promptSwitchOn"]);

/** The line under a disabled Screen 2 step button. */
export function s2LockLine(state: Lesson): string {
  const { step } = state.s2;
  return step === "predict" ? L3["l3.s2.lockPredict"] : step === "why" ? L3["l3.s2.lockWhy"] : step === "test" ? L3["l3.s2.test.lockContinue"] : L3["l3.s2.lockReconcile"];
}

/** Screen 1 teaching line: the task, then what both tests showed (worded for a bench with something switched off). */
export function s1Text(state: Lesson): string {
  if (!s1Done(state.s1)) return L3["l3.s1.text"];
  return state.lamp.on && state.tester.on ? L3["l3.s1.afterBoth"] : L3["l3.s1.afterBothOff"];
}

/** Screen 3: the line that says what is still missing once one of the two jobs is done. */
export function s3Nudge(s3: S3): string | null {
  if (s3Done(s3)) return null;
  if (s3CluesDone(s3)) return L3["l3.s3.nudgeAlign"];
  if (s3Aligned(s3)) return L3["l3.s3.nudgeClues"];
  return null;
}

const openCount = (tester: Tester): 0 | 1 | 2 => ((tester.clips.plus ? 0 : 1) + (tester.clips.minus ? 0 : 1)) as 0 | 1 | 2;
type S4Cell = readonly [forward: L3Key | null, reversed: L3Key | null];
/** Leo's partition of the dark doorway tester (e6175): power x open clips (0, 1, 2) x LED way. */
const S4_LINES: Record<"on" | "off", readonly [S4Cell, S4Cell, S4Cell]> = {
  on: [[null, null], ["l3.s4.wrongOpenClip", "l3.s4.wrongOpenClipAndReversed"], ["l3.s4.wrongOpenClips", "l3.s4.wrongOpenClipsAndReversed"]],
  off: [["l3.s4.wrongSwitchOff", "l3.s4.wrongSwitchAndReversed"], ["l3.s4.wrongSwitchAndClip", "l3.s4.wrongSwitchAndFault"], ["l3.s4.wrongSwitchAndClips", "l3.s4.wrongSwitchAndFaultClips"]],
};
const S4_PROMPTS: Record<"on" | "off", readonly [readonly [L3Key, L3Key], readonly [L3Key, L3Key], readonly [L3Key, L3Key]]> = {
  on: [["l3.s4.promptSolved", "l3.s4.prompt"], ["l3.s4.promptCloseClip", "l3.s4.promptFlipAndClip"], ["l3.s4.promptCloseClips", "l3.s4.promptFlipAndClips"]],
  off: [["l3.s4.promptSwitchOn", "l3.s4.promptSwitchAndFlip"], ["l3.s4.promptSwitchAndClip", "l3.s4.promptSwitchAndFix"], ["l3.s4.promptSwitchAndClips", "l3.s4.promptSwitchAndFixClips"]],
};

/** Screen 4 repair line: Leo's full partition of the tester while it is dark, the success line once fixed. Each line
 * names exactly what is still wrong: the switch, one clip or both, and the LED. */
export function s4LineKey(state: Lesson): L3Key | null {
  const { s4, tester } = state;
  if (s4.done) return s4.detour ? "l3.s4.successRestored" : "l3.s4.success";
  if (!s4.demoDone) return null;
  return S4_LINES[tester.on ? "on" : "off"][openCount(tester)][tester.led === "forward" ? 0 : 1];
}
export const s4Line = (state: Lesson): string | null => {
  const key = s4LineKey(state);
  return key ? L3[key] : null;
};

/** Screen 4: which way the doorway LED sits now, in words (it changes with every flip). */
export const s4LedLabel = (tester: Tester): string => (tester.led === "forward" ? L3["l3.s4.ledAlignedAria"] : L3["l3.s4.ledReversedAria"]);

/** Screen 4 action chip for the tester as it stands: the same partition as the repair line. */
export function s4PromptKey(state: Lesson): L3Key {
  const { s4, tester } = state;
  if (s4.done) return "l3.s4.promptSolved";
  return S4_PROMPTS[tester.on ? "on" : "off"][openCount(tester)][tester.led === "forward" ? 0 : 1];
}
export const s4Prompt = (state: Lesson): string => L3[s4PromptKey(state)];

/** Professor's instruction on Screen 4 for the tester as it stands (Leo e6453): the model text until the worked
 * check has finished, the solved line once the tester lights, and between them one line per power x clips x LED
 * cell. Only a powered, closed tester with the LED reversed is told to flip it live. */
export function s4ProfessorKey(state: Lesson): L3Key {
  const { s4, tester } = state;
  if (!s4.demoDone) return "l3.s4.textModel";
  if (s4.done) return "l3.s4.textSolved";
  const open = openCount(tester) > 0;
  if (tester.led === "reversed") {
    if (tester.on) return open ? "l3.s4.textRepairOpen" : "l3.s4.textRepair";
    return open ? "l3.s4.textRepairOffOpen" : "l3.s4.textRepairOff";
  }
  if (tester.on) return open ? "l3.s4.textAlignedOpen" : "l3.s4.textSolved";
  return open ? "l3.s4.textAlignedOffOpen" : "l3.s4.textAlignedOff";
}

/** Screen 4's Professor button. With static steps (reduced motion) and step 1 on screen, it names the press that
 * shows step 2; otherwise it is Watch Professor check. */
export function s4TraceButton(state: Lesson): { label: string; description: string; next: boolean } {
  const { s4 } = state;
  if (s4.instant && s4.traceStep === 1 && !s4.demoDone) return { label: L3["l3.s4.traceNextBtn"], description: L3["l3.s4.traceNextBtnAria"], next: true };
  return { label: L3["l3.s4.traceBtn"], description: L3["l3.s4.traceBtnAria"], next: false };
}

export type PartId = "led" | "switch" | "plusClip" | "minusClip" | "batteryPlus";

/** The parts that still need a change before the LED can light (Screen 4's guided ring, Screen 5's second hint). */
export function failingParts(tester: Tester): PartId[] {
  const parts: PartId[] = [];
  if (!tester.on) parts.push("switch");
  if (!tester.clips.plus) parts.push("plusClip");
  if (!tester.clips.minus) parts.push("minusClip");
  if (tester.led === "reversed") parts.push("led");
  return parts;
}

/** Screen 5 hint for the tester as it stands (only after the learner asked), with the parts it frames on the stage.
 * Hint 1 frames battery plus and the LED whatever is wrong. Hint 2 names what still needs a change, the same with the
 * switch off or on: open clips (one or both) and a reversed LED together, then open clips alone, then a reversed
 * LED. It sends the learner to the switch only when the bench is off with both clips closed and the LED forward, so
 * no hint ever asks for a power test that would come up dark. The frames are the parts the words name, one per part,
 * and a skipped or finished marker has no hint and no frame. */
export function s5Hint(state: Lesson): { level: 1 | 2; text: string; parts: PartId[] } | null {
  const a = state.attempt;
  if (!a || a.solved || a.markerLit || a.hintLevel === 0 || state.result) return null;
  if (a.hintLevel === 1) return { level: 1, text: L3["l3.s5.hint1"], parts: ["batteryPlus", "led"] };
  const { tester } = state;
  const openClips: PartId[] = [...(tester.clips.plus ? [] : (["plusClip"] as const)), ...(tester.clips.minus ? [] : (["minusClip"] as const))];
  const both = openClips.length > 1;
  const reversed = tester.led === "reversed";
  if (openClips.length > 0 && reversed) return { level: 2, text: both ? L3["l3.s5.hint2BothClips"] : L3["l3.s5.hint2Both"], parts: [...openClips, "led"] };
  if (openClips.length > 0) return { level: 2, text: both ? L3["l3.s5.hint2Clips"] : L3["l3.s5.hint2Clip"], parts: openClips };
  if (reversed) return { level: 2, text: L3["l3.s5.hint2Reversed"], parts: ["led"] };
  // Clips closed and LED forward: all that is left is the power test. (With the switch on the marker is lit.)
  return { level: 2, text: L3["l3.s5.hint2Switch"], parts: ["switch"] };
}

/** Why a skipped run pays nothing more. mastered: +30 is already in hand, whatever sets are left (it never says the
 * sets ran out). open: an unseen set is left, so a clean replay can still earn XP. exhausted: every set appeared. */
export type SkipReason = "mastered" | "open" | "exhausted";
export const skipReason = (state: Pick<Lesson, "best" | "seen">): SkipReason => (state.best === "unaided" ? "mastered" : unseenSets(state.seen).length > 0 ? "open" : "exhausted");

const SKIPPED_RECAP: Record<SkipReason, L3Key> = { mastered: "l3.s5.skippedRecapMastered", open: "l3.s5.skippedRecap", exhausted: "l3.s5.skippedRecapExhausted" };
const SKIPPED_PRIOR_SOLVED: Record<SkipReason, L3Key> = { mastered: "l3.s5.skippedPriorSolvedMastered", open: "l3.s5.skippedPriorSolved", exhausted: "l3.s5.skippedPriorSolvedExhausted" };

/** The skipped recap on Screen 5. It promises XP for a clean replay only while XP can still be earned, and says every
 * set appeared only when every set did. */
export const s5SkippedRecap = (state: Pick<Lesson, "best" | "seen">): string => L3[SKIPPED_RECAP[skipReason(state)]];
/** All three markers lit in a run that skipped an earlier screen. */
export const s5SkippedPriorSolved = (state: Pick<Lesson, "best" | "seen">): string => L3[SKIPPED_PRIOR_SOLVED[skipReason(state)]];

export interface S5View {
  /** Teaching line at the top of the rail. */
  text: string;
  /** Neutral observation while unsolved; the solved line after. */
  line: string;
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-set button on the solved screen. */
  dealLabel: string | null;
  /** "Marker 1 of 3" for the marker on the bench; null on the skipped recap. */
  progress: string | null;
  /** Marker 1 or 2 is lit and the next one is waiting: the Next marker button shows. */
  nextMarker: boolean;
}

const bestLine = (best: Lesson["best"]): string | null =>
  best === "unaided" ? L3["l3.s5.bestUnaided"] : best === "assisted" ? L3["l3.s5.bestAssisted"] : best === "recovered" ? L3["l3.s5.bestRecovered"] : null;

/** "Marker 1 of 3" for the marker on the bench. */
export const s5Progress = (a: Pick<Attempt, "marker">): string => fill(L3["l3.s5.markerProgress"], { current: a.marker + 1, total: MARKERS });
/** A marker before the last is lit: its number, and the next one's. Nothing about how the set is going. */
export const s5MarkerDone = (a: Pick<Attempt, "marker">): string => fill(L3["l3.s5.markerDoneLive"], { current: a.marker + 1, next: a.marker + 2, total: MARKERS });

/** Screen 5 entry line for a dealt attempt: the session's first set, a later fresh set, or practice. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? L3["l3.s5.replayTextPracticeMastered"] : L3["l3.s5.replayTextPractice"];
  return a.kind === "fresh" ? L3["l3.s5.replayTextFresh"] : L3["l3.s5.text"];
}

/** What a new set says as it arrives: the set, that marker 1 of 3 is on the bench, and that it is powered off. The
 * session's first set has one line for all three. */
export function s5DealLive(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  return a.kind === "first" ? L3["l3.s5.entryLive"] : `${s5EntryText(state)} ${s5Progress(a)}. ${L3["l3.s5.neutralInitial"]}`;
}

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  const outcome = state.result?.outcome ?? null;
  if (outcome === "skipped" && !a?.solved) {
    return { text: s5SkippedRecap(state), line: "", solved: false, thisRun: L3["l3.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null, progress: null, nextMarker: false };
  }
  if (!a) return null;
  const text = s5EntryText(state);
  const progress = s5Progress(a);
  if (!a.solved || !outcome) {
    // Marker 1 or 2 lit: only the way on to the next marker. No XP, no result, no word on how the set is going.
    // The still-dark line belongs to a bench that is on and dark. Switched off again, the bench is back to inspecting.
    const line = a.markerLit ? s5MarkerDone(a) : a.touched && state.tester.on ? L3["l3.s5.neutralStillDark"] : L3["l3.s5.neutralInitial"];
    return { text, line, solved: false, thisRun: null, best: null, dealLabel: null, progress, nextMarker: canNextMarker(state) };
  }
  const done = { text, solved: true, progress, nextMarker: false };
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start.
  if (outcome === "skipped") return { ...done, line: s5SkippedPriorSolved(state), thisRun: L3["l3.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  const unseenLeft = unseenSets(state.seen).length > 0;
  if (outcome === "practice") {
    const mastered = state.best === "unaided";
    const line = mastered
      ? a.assisted
        ? L3["l3.s5.solvedPracticeMasteredAssisted"]
        : L3["l3.s5.solvedPracticeMasteredNoHint"]
      : a.assisted
        ? L3["l3.s5.solvedPracticeAssisted"]
        : L3["l3.s5.solvedPracticeNoHint"];
    return { ...done, line, thisRun: mastered ? L3["l3.s5.xpPracticeMastered"] : L3["l3.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: L3["l3.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { ...done, line: L3["l3.s5.solvedUnaided"], thisRun: L3["l3.s5.xpUnaided"], best: null, dealLabel: L3["l3.s5.practiceAnotherBtn"] };
  // Hints or a dark test: a fresh set is promised only while an unseen one is left.
  const dealLabel = unseenLeft ? L3["l3.s5.tryFreshBtn"] : L3["l3.s5.practiceAnotherBtn"];
  if (outcome === "recovered") {
    return { ...done, line: unseenLeft ? L3["l3.s5.solvedRecovered"] : L3["l3.s5.solvedRecoveredExhausted"], thisRun: L3["l3.s5.xpRecovered"], best: null, dealLabel };
  }
  return { ...done, line: unseenLeft ? L3["l3.s5.solvedAssisted"] : L3["l3.s5.solvedAssistedExhausted"], thisRun: L3["l3.s5.xpAssisted"], best: null, dealLabel };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's set. Once unaided mastery is earned, or once every set has appeared, the set is practice: it can
 * never pay XP again. Otherwise it is an unseen set, used up as it is dealt, and the session's very first is
 * FIRST_SET. No deal repeats the set dealt last. Then the LED pattern is drawn evenly from the six mixed patterns,
 * and each marker's open clip side evenly and independently, on every deal: first, fresh and practice alike. Draw
 * order: the set (when there is a choice), the LED pattern, then the open clip of markers 1, 2 and 3. All three
 * markers start with the switch off. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenSets(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? SET_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const set = state.deals === 0 && !practice && unseen.includes(FIRST_SET) ? FIRST_SET : pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const leds = pick(MIXED_POLARITY_TUPLES, random);
  const setups: SetSetups = [
    { open: pick(CLIP_IDS, random), led: leds[0] },
    { open: pick(CLIP_IDS, random), led: leds[1] },
    { open: pick(CLIP_IDS, random), led: leds[2] },
  ];
  const attempt: Attempt = { id: state.deals + 1, set, setups, kind, viaDeal, marker: 0, markerLit: false, assisted: false, hintLevel: 0, darkTests: 0, touched: false, moves: 0, flips: 0, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    tester: setupTester(attemptSetup(attempt)),
    seen: practice || state.seen.includes(set) ? state.seen : [...state.seen, set],
    lastDealt: set,
    deals: state.deals + 1,
  };
}

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      // The same tester, closer: its switch keeps its state, and the LED sits forward.
      return { ...state, screen, s2: FRESH_S2, tester: { on: state.tester.on, clips: CLOSED, led: "forward" }, live: L3["l3.s2.entryLive"] };
    case "s3":
      return { ...state, screen, s3: FRESH_S3, live: L3["l3.s3.entryLive"] };
    case "s4":
      return { ...state, screen, s4: FRESH_S4, tester: { on: true, clips: CLOSED, led: "reversed" }, live: L3["l3.s4.entryLive"] };
    case "s5": {
      // Always a new deal: a set ended by a skip is used up and never comes back as a fresh set.
      const entered = { ...dealAttempt(state, false, random), screen };
      return { ...entered, live: s5DealLive(entered) };
    }
    default:
      return { ...state, screen };
  }
}

/** Screen 2: record what the tester shows now. Reversed counts only under power; forward counts only under power and
 * only after reversed was seen, so the learner compares dark with lit. Nothing seen with the switch off counts. */
function stepS2Tester(state: Lesson, tester: Tester, flipped: boolean): Lesson {
  let { sawReversed, sawForward } = state.s2;
  const testing = state.s2.step === "test";
  if (testing && tester.on && tester.led === "reversed") sawReversed = true;
  if (testing && tester.on && tester.led === "forward" && sawReversed) sawForward = true;
  const next = { ...state, tester, s2: { ...state.s2, sawReversed, sawForward } };
  const key = s2NudgeKey(next);
  let live: string;
  // A flip under power turns a lit LED dark, or a dark one lit. With the switch off the LED was dark already, so the
  // line says only that it is dark. Switching on shows the LED as it sits.
  let said: string;
  if (!tester.on) said = flipped ? L3["l3.s2.liveFlippedSwitchOff"] : `${statusPill(next)}.`;
  else if (tester.led === "forward") said = L3["l3.s2.liveForwardLit"];
  else said = flipped ? L3["l3.s2.liveReversedWentDark"] : L3["l3.s2.liveReversedDark"];
  return { ...next, live: key ? `${said} ${L3[key]}` : said };
}

type Change = { kind: "flip" } | { kind: "switch" } | { kind: "clip"; clip: ClipId };

/** What just happened on the bench, in words: the change and what the LED did. A line says "went dark" only when
 * the LED was lit a moment ago, and a dark LED is never taken as a sign of which way round it sits. */
function changeLine(before: Lesson, tester: Tester, change: Change): string {
  const wasLit = testerLit(before.tester);
  const lit = testerLit(tester);
  const s5 = before.screen === "s5";
  if (change.kind === "clip") {
    const clip = clipName(before, change.clip);
    const key: L3Key = tester.clips[change.clip] ? (lit ? "l3.clip.liveConnectedLit" : "l3.clip.liveConnectedDark") : wasLit ? "l3.clip.liveOpenedDark" : "l3.clip.liveOpenedStillDark";
    return fill(L3[key], { clip });
  }
  if (change.kind === "switch") {
    if (!tester.on) return s5 ? L3["l3.s5.liveSwitchOff"] : L3["l3.s4.liveSwitchOff"];
    if (!s5) return L3["l3.s4.liveSwitchOn"];
    return lit ? L3["l3.s5.liveSwitchOnLit"] : L3["l3.s5.liveSwitchOnDark"];
  }
  if (!s5) return lit ? L3["l3.s4.liveFlippedLit"] : wasLit ? L3["l3.s4.liveFlippedWentDark"] : L3["l3.s4.liveFlippedDark"];
  const long = longLegSide(plusSide(before), tester.led);
  return fill(lit ? L3["l3.s5.liveFlippedLit"] : wasLit ? L3["l3.s5.liveFlippedWentDark"] : L3["l3.s5.liveFlippedDark"], { longPos: POS_WORDS[long], shortPos: POS_WORDS[OPPOSITE[long]] });
}

/** Screens 4 and 5: a clip, the switch or the LED changed. */
function stepTesterChange(state: Lesson, tester: Tester, change: Change): Lesson {
  const lit = testerLit(tester);
  const said = changeLine(state, tester, change);
  if (state.screen === "s4") {
    const next = { ...state, tester, s4: { ...state.s4, detour: state.s4.detour || change.kind !== "flip", done: lit } };
    return { ...next, live: `${said} ${s4Line(next) ?? s4Prompt(next)}` };
  }
  // Screen 5. Changes made with the switch off are free. Switching on is the test: lit completes the marker; dark
  // is counted for the whole set and gets the same neutral line whatever is wrong.
  const a = state.attempt;
  if (!a) return state;
  const powerOn = change.kind === "switch" && tester.on;
  // A bench that is on and dark was switched on dark, so a change that lights it there always follows a counted dark
  // test. The floor of 1 keeps that true even if a powered dark bench were ever reached another way.
  const darkTests = a.darkTests + (powerOn && !lit ? 1 : 0) + (lit && !powerOn && a.darkTests === 0 ? 1 : 0);
  const moved: Attempt = { ...a, darkTests, touched: a.touched || (powerOn && !lit), moves: a.moves + 1, flips: a.flips + (change.kind === "flip" ? 1 : 0) };
  if (!lit) {
    const next = { ...state, tester, attempt: moved };
    // A second hint on screen follows the bench: when the change gives it new words, they are announced too.
    const hint = s5Hint(next);
    const hintSaid = hint && hint.level === 2 && hint.text !== s5Hint(state)?.text ? hint.text : null;
    return { ...next, live: [said, powerOn ? L3["l3.s5.neutralStillDark"] : null, hintSaid].filter(Boolean).join(" ") };
  }
  // Marker 1 or 2 lit: Next marker opens and nothing else. No XP and no result until all three markers are lit.
  if (a.marker < MARKERS - 1) return { ...state, tester, attempt: { ...moved, markerLit: true }, live: `${said} ${s5MarkerDone(a)}` };
  const attempt: Attempt = { ...moved, markerLit: true, solved: true };
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : darkTests > 0 ? "recovered" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" || outcome === "recovered" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : (outcome === "assisted" || outcome === "recovered") && state.best === null ? outcome : state.best;
  const next = { ...state, tester, attempt, result, best };
  const view = s5View(next);
  return { ...next, live: [said, view?.line, L3["l3.s5.doorwayRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
}

/** Actions that change the lesson without saying anything: a radio pick, and Replay from start (which clears the line). */
const SILENT: ReadonlySet<Action["type"]> = new Set(["pickPredict", "pickWhy", "restart"]);

/** One action. Every action that changes the lesson and says something counts as one more announcement, also when
 * its words are the same as the last ones (a clue inspected twice, a bulb flipped twice). */
export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  const next = apply(state, action, random);
  if (next === state) return state;
  return SILENT.has(action.type) ? next : { ...next, said: state.said + 1 };
}

function apply(state: Lesson, action: Action, random: () => number): Lesson {
  switch (action.type) {
    case "toggleLamp": {
      if (state.screen !== "s1") return state;
      const lamp = { ...state.lamp, on: !state.lamp.on };
      return { ...state, lamp, live: lamp.on ? L3["l3.s1.liveBulbOn"] : L3["l3.s1.liveBulbOff"] };
    }
    case "flipBulb": {
      if (state.screen !== "s1") return state;
      const lamp = { ...state.lamp, flipped: !state.lamp.flipped };
      // Only a flip of the lit bulb shows that it stays bright both ways.
      return { ...state, lamp, s1: { ...state.s1, bulbDone: state.s1.bulbDone || lamp.on }, live: lamp.on ? L3["l3.s1.liveBulbFlipped"] : L3["l3.s1.liveBulbFlippedOff"] };
    }
    case "toggleSwitch": {
      if (state.screen === "s3" || !controlsLive(state)) return state;
      const tester = { ...state.tester, on: !state.tester.on };
      if (state.screen === "s1") {
        const lit = testerLit(tester);
        return { ...state, tester, s1: { ...state.s1, ledDone: state.s1.ledDone || lit }, live: lit ? L3["l3.s1.liveLedLit"] : L3["l3.s1.liveLedOff"] };
      }
      if (state.screen === "s2") return stepS2Tester(state, tester, false);
      return stepTesterChange(state, tester, { kind: "switch" });
    }
    case "flipLed": {
      // Screen 1 never flips the LED: Screen 2's prediction stays unspoiled.
      if (state.screen === "s1" || !controlsLive(state)) return state;
      if (state.screen === "s3") {
        const s3: S3 = { ...state.s3, led: state.s3.led === "forward" ? "reversed" : "forward" };
        const next = { ...state, s3 };
        // Screen 3's tester is always powered and closed, so a flip to reversed always turns a lit LED dark.
        if (s3.led === "reversed") return { ...next, live: L3["l3.s3.liveFlippedWentDark"] };
        return { ...next, live: `${L3["l3.s3.liveFlippedLit"]} ${s3Done(s3) ? L3["l3.s3.explain"] : (s3Nudge(s3) ?? "")}`.trim() };
      }
      const tester: Tester = { ...state.tester, led: state.tester.led === "forward" ? "reversed" : "forward" };
      if (state.screen === "s2") return stepS2Tester(state, tester, true);
      return stepTesterChange(state, tester, { kind: "flip" });
    }
    case "toggleClip": {
      // The wire clips can be opened on Screens 4 and 5 only.
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state) || !CLIP_IDS.includes(action.clip)) return state;
      const tester = { ...state.tester, clips: { ...state.tester.clips, [action.clip]: !state.tester.clips[action.clip] } };
      return stepTesterChange(state, tester, { kind: "clip", clip: action.clip });
    }
    case "pickPredict":
      return state.screen === "s2" && state.s2.step === "predict" && Number.isInteger(action.index) && action.index >= 0 && action.index < PREDICT_OPTIONS.length
        ? { ...state, s2: { ...state.s2, predict: action.index } }
        : state;
    case "pickWhy":
      return state.screen === "s2" && state.s2.step === "why" && Number.isInteger(action.index) && action.index >= 0 && action.index < WHY_OPTIONS.length
        ? { ...state, s2: { ...state.s2, why: action.index } }
        : state;
    case "advance": {
      if (!canAdvance(state)) return state;
      const { s2 } = state;
      if (s2.step === "predict") return { ...state, s2: { ...s2, step: "why" }, live: L3["l3.s2.why.stem"] };
      if (s2.step === "why") {
        // Test opens on the tester as it stands. A powered forward LED is the starting point, not yet an observation.
        const next = { ...state, s2: { ...s2, step: "test" as const } };
        const nudge = s2Nudge(next);
        return { ...next, live: [L3["l3.s2.test.text"], L3["l3.s2.test.simNote"], nudge].filter(Boolean).join(" ") };
      }
      // Before the pick: only the neutral comparison with the learner's own prediction and reason, then the question.
      // What became of Student Ohmie's guess and Professor's explanation wait for the pick.
      const fb = L3[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: `${fb} ${L3["l3.s2.reconcile.stem"]}` };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? L3["l3.s2.badgeFits"] : L3["l3.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${L3["l3.s2.studentDidNotHold"]} ${L3["l3.s2.reconcile.explain"]}` };
    }
    case "inspect": {
      if (state.screen !== "s3" || !CLUE_IDS.includes(action.clue)) return state;
      // Pressing a clue again reads it again; only the first press counts it.
      const inspected = state.s3.inspected.includes(action.clue) ? state.s3.inspected : [...state.s3.inspected, action.clue];
      const s3: S3 = { ...state.s3, inspected, last: action.clue };
      const finishedNow = s3CluesDone(s3) && !s3CluesDone(state.s3);
      const tail = finishedNow ? (s3Done(s3) ? L3["l3.s3.explain"] : L3["l3.s3.nudgeAlign"]) : null;
      return { ...state, s3, live: tail ? `${CLUE_CAPTIONS[action.clue]} ${tail}` : CLUE_CAPTIONS[action.clue] };
    }
    case "profTrace":
    case "profTraceAuto": {
      if (state.screen !== "s4" || state.s4.traceStep === 2) return state;
      if (action.type === "profTraceAuto" && state.s4.traceStep !== 1) return state;
      const starting = state.s4.traceStep === 0;
      const instant = starting ? action.type === "profTrace" && !!action.instant : state.s4.instant;
      // A timed check runs by itself once started: a second press never jumps the loop check.
      if (action.type === "profTrace" && !starting && !instant) return state;
      // Static steps: step 1 stays until the next press, and the line says which press that is.
      if (starting) return { ...state, s4: { ...state.s4, traceStep: 1, instant }, live: instant ? L3["l3.s4.liveStep1Reduced"] : `${L3["l3.s4.step1Label"]}.` };
      return {
        ...state,
        s4: { ...state.s4, traceStep: 2, demoDone: instant },
        live: instant ? `${L3["l3.s4.step2Label"]}. ${L3["l3.s4.liveModelDone"]} ${L3["l3.s4.prompt"]}` : `${L3["l3.s4.step2Label"]}.`,
      };
    }
    case "profTraceDone": {
      if (state.screen !== "s4" || state.s4.traceStep !== 2 || state.s4.demoDone) return state;
      return { ...state, s4: { ...state.s4, demoDone: true }, live: `${L3["l3.s4.liveModelDone"]} ${L3["l3.s4.prompt"]}` };
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || a.solved || a.markerLit || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 } };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "nextMarker": {
      const a = state.attempt;
      if (!a || !canNextMarker(state)) return state;
      // The next marker starts off and unhinted. What the set has used so far (hints, dark tests) comes along.
      const attempt: Attempt = { ...a, marker: (a.marker + 1) as MarkerIndex, markerLit: false, hintLevel: 0, touched: false };
      return { ...state, attempt, tester: setupTester(attemptSetup(attempt)), live: `${s5Progress(attempt)}. ${L3["l3.s5.neutralInitial"]}` };
    }
    case "deal": {
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      return { ...next, live: s5DealLive(next) };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        return { ...state, skipped: true, result: { outcome: "skipped", xp: 0, kind: state.attempt?.kind ?? "first" }, live: s5SkippedRecap(state) };
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen and earned. The set that just ended, solved
      // or skipped, is used up: the next visit deals an unseen set, or practice.
      if (state.screen !== "s5" || !(state.attempt?.solved || state.result)) return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, lastDealt: state.lastDealt, deals: state.deals, best: state.best, said: state.said };
    }
    default:
      return state;
  }
}
