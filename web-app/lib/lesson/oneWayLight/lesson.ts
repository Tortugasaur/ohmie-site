// The One-Way Light, five screens (Section 1 lesson 3, item 642): the pure lesson model behind /qa/section1-l3,
// built to Leo's teaching contract (canonical copy de7a6e55) and Darren's design handoff.
//
//   S1 Explore   flip the powered fort bulb (it stays bright both ways) and light the protected LED tester, either
//                order. The LED cannot be flipped here, so Screen 2's prediction stays unspoiled.
//   S2 Discover  Predict, Why?, Test (see the LED reversed and dark, then forward and lit, both with the switch on),
//                Explain (one reconcile pick, either choice). Nothing seen with the switch off counts.
//   S3 Model     a magnified untrimmed LED: inspect the longer leg, the shorter leg and the flat rim edge, and align
//                the LED so the tester lights, in either order
//   S4 Guided    Professor Ohmie's two checks (closed loop, then the LED's clues against + and −), then the learner
//                lights the doorway LED: switch on, both clips closed, LED forward
//   S5 Check     one of four rotated layouts, no cues. Three have a reversed LED; one has a forward LED and an open
//                minus-side clip, where flipping the LED only makes it worse. Two opt-in hint levels; assisted,
//                practice and skipped runs never count as unaided mastery.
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
export type Fault = "reversed" | "minusClip";
export const VARIANT_IDS = ["rightReversed", "bottomReversed", "rightClip", "topReversed"] as const;
export type VariantId = (typeof VARIANT_IDS)[number];
/** Screen 5's pool. Screens 2-4 keep plus on the left, so no variant does. */
export const VARIANTS: Record<VariantId, { plus: PlusSide; fault: Fault }> = {
  rightReversed: { plus: "right", fault: "reversed" },
  bottomReversed: { plus: "bottom", fault: "reversed" },
  rightClip: { plus: "right", fault: "minusClip" },
  topReversed: { plus: "top", fault: "reversed" },
};
/** The session's first layout: plus on the right with a reversed LED (Darren: Variant 1 is the first deal). */
export const FIRST_VARIANT: VariantId = "rightReversed";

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

/** first: the session's first independent layout. fresh: a later layout not seen yet. practice: unaided mastery is
 * already earned, or every layout already appeared this session, so this one can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
export type Outcome = "unaided" | "assisted" | "practice" | "skipped";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt in place from the solved screen (Try a fresh layout / Practice another layout). */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  touched: boolean;
  /** Bench changes made, and how many of them were LED flips (for learning metrics; neither changes credit). */
  moves: number;
  flips: number;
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
  /** Layouts dealt as a first or fresh fault this session (a solve in a skipped run gives its layout back). Kept
   * across Replay from start. */
  seen: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | null;
  /** Polite live-region text for the latest change. */
  live: string;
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
  };
}

/** The tester a variant opens with: switch on; a reversed LED with both clips closed, or a forward LED with the
 * minus-side clip open. */
export const variantTester = (id: VariantId): Tester =>
  VARIANTS[id].fault === "reversed" ? { on: true, clips: CLOSED, led: "reversed" } : { on: true, clips: { plus: true, minus: false }, led: "forward" };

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
export const plusSide = (state: Lesson): PlusSide => (state.screen === "s5" && state.attempt ? VARIANTS[state.attempt.variant].plus : "left");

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
      return !!state.attempt && !state.attempt.solved && !state.result;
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

export const unseenVariants = (seen: readonly VariantId[]): VariantId[] => VARIANT_IDS.filter((id) => !seen.includes(id));

/** Unaided mastery: an unseen layout lit with the switch on, both clips closed and the LED forward, with no hint, no
 * practice repeat and no skipped screen. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && testerLit(state.tester) && !a.assisted && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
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

/** Screen 4 repair line: Leo's full partition of the tester while it is dark, the success line once fixed. */
export function s4LineKey(state: Lesson): L3Key | null {
  const { s4, tester } = state;
  if (s4.done) return s4.detour ? "l3.s4.successRestored" : "l3.s4.success";
  if (!s4.demoDone) return null;
  const closed = clipsClosed(tester);
  const forward = tester.led === "forward";
  if (!tester.on) return closed && forward ? "l3.s4.wrongSwitchOff" : "l3.s4.wrongSwitchAndFault";
  if (!closed) return forward ? "l3.s4.wrongOpenClip" : "l3.s4.wrongOpenClipAndReversed";
  return null;
}
export const s4Line = (state: Lesson): string | null => {
  const key = s4LineKey(state);
  return key ? L3[key] : null;
};

/** Screen 4 action chip for the tester as it stands. */
export function s4PromptKey(state: Lesson): L3Key {
  const { s4, tester } = state;
  if (s4.done) return "l3.s4.promptSolved";
  const closed = clipsClosed(tester);
  const forward = tester.led === "forward";
  if (!tester.on) return closed && forward ? "l3.s4.promptSwitchOn" : "l3.s4.promptSwitchAndFix";
  if (!closed) return forward ? "l3.s4.promptCloseClip" : "l3.s4.promptFlipAndClip";
  return "l3.s4.prompt";
}
export const s4Prompt = (state: Lesson): string => L3[s4PromptKey(state)];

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

/** Screen 5 hint for the tester as it stands (only after the learner asked), with the parts it frames on the stage:
 * hint 1 frames battery plus and the switch whatever is wrong; hint 2 frames what still needs a change. */
export function s5Hint(state: Lesson): { level: 1 | 2; text: string; parts: PartId[] } | null {
  const a = state.attempt;
  if (!a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return { level: 1, text: L3["l3.s5.hint1"], parts: ["batteryPlus", "switch"] };
  const { tester } = state;
  const parts = failingParts(tester);
  if (!tester.on) return { level: 2, text: L3["l3.s5.hint2Switch"], parts: ["switch"] };
  const open = !clipsClosed(tester);
  const reversed = tester.led === "reversed";
  return { level: 2, text: open && reversed ? L3["l3.s5.hint2Both"] : open ? L3["l3.s5.hint2Clip"] : L3["l3.s5.hint2Reversed"], parts };
}

export interface S5View {
  /** Teaching line at the top of the rail. */
  text: string;
  /** Neutral observation while unsolved; the solved line after. */
  line: string;
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-layout button on the solved screen. */
  dealLabel: string | null;
}

const bestLine = (best: Lesson["best"]): string | null => (best === "unaided" ? L3["l3.s5.bestUnaided"] : best === "assisted" ? L3["l3.s5.bestAssisted"] : null);

/** Screen 5 entry line for a dealt attempt. The first-visit line says battery plus is "on the opposite side", which
 * is true of the plus-right layouts only; the top and bottom layouts use the fresh-layout line. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? L3["l3.s5.replayTextPracticeMastered"] : L3["l3.s5.replayTextPractice"];
  return a.viaDeal || VARIANTS[a.variant].plus !== "right" ? L3["l3.s5.replayTextFresh"] : L3["l3.s5.text"];
}

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  const outcome = state.result?.outcome ?? null;
  if (outcome === "skipped" && !a?.solved) {
    return { text: L3["l3.s5.skippedRecap"], line: "", solved: false, thisRun: L3["l3.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  if (!a) return null;
  const text = s5EntryText(state);
  if (!a.solved || !outcome) {
    return { text, line: a.touched ? L3["l3.s5.neutralStillDark"] : L3["l3.s5.neutralInitial"], solved: false, thisRun: null, best: null, dealLabel: null };
  }
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start.
  if (outcome === "skipped") return { text, line: L3["l3.s5.skippedPriorSolved"], solved: true, thisRun: L3["l3.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  const unseenLeft = unseenVariants(state.seen).length > 0;
  if (outcome === "practice") {
    const mastered = state.best === "unaided";
    const line = mastered
      ? a.assisted
        ? L3["l3.s5.solvedPracticeMasteredAssisted"]
        : L3["l3.s5.solvedPracticeMasteredNoHint"]
      : a.assisted
        ? L3["l3.s5.solvedPracticeAssisted"]
        : L3["l3.s5.solvedPracticeNoHint"];
    return { text, line, solved: true, thisRun: mastered ? L3["l3.s5.xpPracticeMastered"] : L3["l3.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: L3["l3.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { text, line: L3["l3.s5.solvedUnaided"], solved: true, thisRun: L3["l3.s5.xpUnaided"], best: null, dealLabel: L3["l3.s5.practiceAnotherBtn"] };
  // Assisted: a fresh layout is promised only while an unseen one is left.
  return {
    text,
    line: unseenLeft ? L3["l3.s5.solvedAssisted"] : L3["l3.s5.solvedAssistedExhausted"],
    solved: true,
    thisRun: L3["l3.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? L3["l3.s5.tryFreshBtn"] : L3["l3.s5.practiceAnotherBtn"],
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's layout. Once unaided mastery is earned, or once every layout has appeared, the fault is practice:
 * it can never pay XP again. Otherwise it is an unseen layout, and the session's very first is FIRST_VARIANT. No deal
 * repeats the layout dealt last while another choice exists. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = state.deals === 0 && !practice && unseen.includes(FIRST_VARIANT) ? FIRST_VARIANT : pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: false, hintLevel: 0, touched: false, moves: 0, flips: 0, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    tester: variantTester(variant),
    seen: practice || state.seen.includes(variant) ? state.seen : [...state.seen, variant],
    lastDealt: variant,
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
      // An unsolved attempt (left by a skip) comes back as dealt, still assisted if it was.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      const next = pending ? { ...state, attempt: { ...pending, touched: false, viaDeal: false }, result: null, tester: variantTester(pending.variant) } : dealAttempt(state, false, random);
      const entered = { ...next, screen };
      return { ...entered, live: entered.attempt?.kind === "practice" ? `${s5EntryText(entered)} ${L3["l3.s5.neutralInitial"]}` : L3["l3.s5.entryLive"] };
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
  // Screen 5.
  const a = state.attempt;
  if (!a) return state;
  const attempt: Attempt = { ...a, touched: true, moves: a.moves + 1, flips: a.flips + (change.kind === "flip" ? 1 : 0), solved: lit };
  // Still dark: only what happened. No line here says what to change.
  if (!lit) return { ...state, tester, attempt, live: said };
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : outcome === "assisted" && state.best === null ? "assisted" : state.best;
  // A solve in a skipped run certifies nothing, so its layout is not used up: it can still be a fresh fault later.
  const seen = outcome === "skipped" ? state.seen.filter((id) => id !== a.variant) : state.seen;
  const next = { ...state, tester, attempt, result, best, seen };
  const view = s5View(next);
  return { ...next, live: [said, view?.line, L3["l3.s5.doorwayRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
}

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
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
      const fb = L3[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: `${L3["l3.s2.studentDidNotHold"]} ${fb} ${L3["l3.s2.reconcile.stem"]}` };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? L3["l3.s2.badgeFits"] : L3["l3.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${L3["l3.s2.reconcile.explain"]}` };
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
      if (starting) return { ...state, s4: { ...state.s4, traceStep: 1, instant }, live: `${L3["l3.s4.step1Label"]}.` };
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
      if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 } };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "deal": {
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      return { ...next, live: `${s5EntryText(next)} ${L3["l3.s5.neutralInitial"]}` };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        return { ...state, skipped: true, result: { outcome: "skipped", xp: 0, kind: state.attempt?.kind ?? "first" }, live: L3["l3.s5.skippedRecap"] };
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
