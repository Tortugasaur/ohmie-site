// Opening Night, five screens (Section 1 lesson 5, private desktop build): the pure lesson model behind
// /qa/section1-l5. One blanket fort story: friends arrive, the entrance beacon is dark, the fort is relit.
//
//   S1 Explore   the fort entrance at night: open the dark beacon's cover (no quiz)
//   S2 Guided    Professor Ohmie's check, always in the same order (clips, rows, LED), finds one wrong row on Student
//                Ohmie's lantern; the learner makes the repair
//   S3 Practice  three friends' lanterns, one joint each: an insulation contact (Predict, then one clean test of the
//                plus clip on the plastic cover and back), a wire end in the wrong breadboard row, a reversed LED
//   S4 Check     the entrance beacon with two faults of different kinds, no cues; two opt-in hint levels
//   S5 Finale    the fort relit, one Explain pick (never graded), the result, and two lamps of different brightness
//
// One series loop throughout, with no meter, no numbers and no schematic: two AA cells + → plus clip → plus jumper →
// breadboard row 2 → resistor → row 5 → LED → row 6 → minus jumper → minus clip → −. `evaluate` works the loop out
// from the nets, so "lit" is an electrical fact and not a comparison with a stored answer.
//
// Every "must never earn credit" rule is enforced here, in `step`, and pinned by lesson.test.ts: a hint, a repeated
// variant, a deal after unaided mastery and a skipped run can never certify unaided mastery. `step` is pure: the same
// state, action and random source always give the same next state, so two actions in one tick apply in order. All
// learner-facing words come from the generated copy contract (scaffold wording until the canonical copy lands).

import { ON5, ON5_QUESTIONS, type On5Key } from "./contract";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

// ── Board ─────────────────────────────────────────────────────────────────────

export const LEAD_IDS = ["plus", "minus"] as const;
export type LeadId = (typeof LEAD_IDS)[number];
export type Grip = "copper" | "insulation";

/** Breadboard rows on the left of the trench. Each row is one hidden metal strip. */
export const ROWS = [1, 2, 3, 4, 5, 6, 7] as const;
/** The rows each jumper's end can reach. */
export const LEAD_ROWS: Record<LeadId, readonly number[]> = { plus: [1, 2, 3], minus: [5, 6, 7] };
/** Fixed parts: the resistor joins rows 2 and 5; the LED's legs sit in rows 5 and 6. */
export const RESISTOR_ROWS = [2, 5] as const;
export const LED_ROWS = [5, 6] as const;

export interface Board {
  /** What each battery clip grips on its jumper: the stripped copper end or the plastic cover. */
  grips: Record<LeadId, Grip>;
  /** The breadboard row each jumper's far end is pushed into. */
  rows: Record<LeadId, number>;
  /** false: long leg in row 5 (toward plus). true: turned around. */
  ledFlipped: boolean;
}

export const GOOD_BOARD: Board = { grips: { plus: "copper", minus: "copper" }, rows: { plus: 2, minus: 6 }, ledFlipped: false };

export type Fault = { type: "grip"; lead: LeadId } | { type: "row"; lead: LeadId; row: number } | { type: "led" };
export type FaultType = Fault["type"];

export function applyFaults(faults: readonly Fault[]): Board {
  const board: Board = { grips: { ...GOOD_BOARD.grips }, rows: { ...GOOD_BOARD.rows }, ledFlipped: false };
  for (const fault of faults) {
    if (fault.type === "grip") board.grips[fault.lead] = "insulation";
    else if (fault.type === "row") board.rows[fault.lead] = fault.row;
    else board.ledFlipped = true;
  }
  return board;
}

export type Circuit = "lit" | "open" | "reversed" | "bypassed" | "unprotected" | "shorted";

/**
 * Works the loop out from the nets. Nodes: battery plus, battery minus and the seven row strips. A clip joins its
 * battery end to its jumper's row only when it grips copper. The resistor joins its two rows. The LED conducts one
 * way, from the long leg's row to the short leg's row.
 *   lit          plus reaches the long leg, the short leg reaches minus, and the resistor is in the way
 *   open         some part of that path is missing
 *   reversed     the path is complete but the LED faces the wrong way
 *   bypassed     plus and minus are joined through the resistor with the LED left out (a closed loop, LED dark)
 *   unprotected  the LED would sit across the cells with no resistor (cannot be reached with these jumpers)
 *   shorted      plus and minus share a strip (cannot be reached with these jumpers)
 */
export function evaluate(board: Board): Circuit {
  const P = 0;
  const N = 8;
  const joined = (withResistor: boolean) => {
    const parent = Array.from({ length: 9 }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (a: number, b: number) => {
      parent[find(a)] = find(b);
    };
    if (board.grips.plus === "copper") join(P, board.rows.plus);
    if (board.grips.minus === "copper") join(N, board.rows.minus);
    if (withResistor) join(RESISTOR_ROWS[0], RESISTOR_ROWS[1]);
    return (a: number, b: number) => find(a) === find(b);
  };
  const wired = joined(true);
  const bare = joined(false);
  if (bare(P, N)) return "shorted";
  const [a, b] = LED_ROWS;
  const anode = board.ledFlipped ? b : a;
  const cathode = board.ledFlipped ? a : b;
  if (wired(P, N)) return "bypassed";
  if (wired(P, anode) && wired(N, cathode)) return bare(P, anode) && bare(N, cathode) ? "unprotected" : "lit";
  if (wired(P, cathode) && wired(N, anode)) return "reversed";
  return "open";
}

export const boardLit = (board: Board): boolean => evaluate(board) === "lit";

/** The check, always in this order. */
export const CHECK_IDS = ["contact", "rows", "led"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export function checkPasses(board: Board, check: CheckId): boolean {
  if (check === "contact") return board.grips.plus === "copper" && board.grips.minus === "copper";
  if (check === "rows") return board.rows.plus === GOOD_BOARD.rows.plus && board.rows.minus === GOOD_BOARD.rows.minus;
  return !board.ledFlipped;
}
export const failingChecks = (board: Board): CheckId[] => CHECK_IDS.filter((id) => !checkPasses(board, id));

/** Joints that are not as the good board has them. */
export function wrongJoints(board: Board): number {
  return LEAD_IDS.filter((id) => board.grips[id] !== "copper").length + LEAD_IDS.filter((id) => board.rows[id] !== GOOD_BOARD.rows[id]).length + (board.ledFlipped ? 1 : 0);
}

/** Screen 2 always shows this one fault. */
export const GUIDED_FAULT: Fault = { type: "row", lead: "minus", row: 7 };
/** Screen 3's lanterns. The first starts whole: the learner tests the insulation contact on it. */
export const PRACTICE_FAULTS: readonly (readonly Fault[])[] = [[], [{ type: "row", lead: "plus", row: 3 }], [{ type: "led" }]];
export const PRACTICE_BOARDS = PRACTICE_FAULTS.length;

/** Screen 4: two faults of different kinds on one beacon. */
export const VARIANTS = {
  A: [{ type: "grip", lead: "minus" }, { type: "led" }],
  B: [{ type: "grip", lead: "minus" }, { type: "row", lead: "plus", row: 1 }],
  C: [{ type: "row", lead: "plus", row: 1 }, { type: "led" }],
  D: [{ type: "grip", lead: "plus" }, { type: "row", lead: "minus", row: 7 }],
  E: [{ type: "row", lead: "minus", row: 7 }, { type: "led" }],
} as const satisfies Record<string, readonly [Fault, Fault]>;
export type VariantId = keyof typeof VARIANTS;
export const VARIANT_IDS = Object.keys(VARIANTS) as VariantId[];

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));

export const CLIP_NAMES: Record<LeadId, string> = { plus: ON5["on5.ctl.clipPlus"], minus: ON5["on5.ctl.clipMinus"] };
export const LEAD_NAMES: Record<LeadId, string> = { plus: ON5["on5.ctl.leadPlus"], minus: ON5["on5.ctl.leadMinus"] };
export const CHECK_NAMES: Record<CheckId, string> = { contact: ON5["on5.check.contact"], rows: ON5["on5.check.rows"], led: ON5["on5.check.led"] };
export const MODE_NAMES: Record<ScreenId, string> = {
  s1: ON5["on5.mode.s1"],
  s2: ON5["on5.mode.s2"],
  s3: ON5["on5.mode.s3"],
  s4: ON5["on5.mode.s4"],
  s5: ON5["on5.mode.s5"],
};
export const gripLabel = (lead: LeadId, grip: Grip): string => fill(grip === "copper" ? ON5["on5.ctl.gripCopper"] : ON5["on5.ctl.gripInsulation"], { name: CLIP_NAMES[lead] });
export const rowLabel = (row: number): string => fill(ON5["on5.ctl.row"], { row });
export const ledLabel = (flipped: boolean): string => (flipped ? ON5["on5.ctl.ledReversed"] : ON5["on5.ctl.ledForward"]);

// ── State ─────────────────────────────────────────────────────────────────────

export interface S2 {
  /** Professor's worked check: 0 not started, 1 clips, 2 rows (the fault is found here). */
  checkStep: 0 | 1 | 2;
  /** Started with static steps (reduced motion): one press per step and nothing animates. */
  instant: boolean;
  /** Step 2 has finished showing. The repair opens only now, however fast the learner presses. */
  demoDone: boolean;
  /** The learner changed a joint that was already right. */
  detour: boolean;
  done: boolean;
}

export type S3Phase = "predict" | "test";

export interface S3 {
  /** Which lantern is on the bench (0..2). */
  index: number;
  /** Lantern 1 only: Predict comes before the test. Later lanterns are always "test". */
  phase: S3Phase;
  predict: number | null;
  /** Lantern 1: the lit lantern went dark because the plus clip, and only it, moved onto the plastic cover. */
  cycle: boolean;
  /** Lantern 1: that clean dark was seen and the clip is back on copper with the lantern lit. Never cleared. */
  observed: boolean;
  /** The learner changed something on the current lantern. */
  touched: boolean;
}

/** first: the session's first independent beacon. fresh: a later beacon with a mix not seen yet. practice: unaided
 * mastery is already earned, or every mix already appeared this session, so this beacon can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
export type Outcome = "unaided" | "assisted" | "practice" | "skipped";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt from the finale (Try a fresh beacon / Practice another beacon). */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  touched: boolean;
  solved: boolean;
  /** Bench changes made on this beacon, and how many of them moved a joint that was right. Measures only. */
  moves: number;
  detours: number;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  /** Screen 1: the cover has been opened at least once; and whether it is open now. */
  inspected: boolean;
  coverOpen: boolean;
  /** The board on the bench (Screens 2-4). */
  board: Board;
  s2: S2;
  s3: S3;
  attempt: Attempt | null;
  /** Result of the solved attempt, or the skipped recap. */
  result: RunResult | null;
  /** Screen 5: first and only Explain pick. Never graded. */
  explain: number | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Mixes dealt as a first or fresh beacon this session (a solve in a skipped run gives its mix back). Kept across
   * Replay from start. */
  seen: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | null;
  /** Hints shown this session (a measure; the latch that matters is Attempt.assisted). */
  hintsShown: number;
  /** Polite live-region text for the latest change. */
  live: string;
}

export type Action =
  /** Screen 1: open or close the beacon's cover. */
  | { type: "inspect" }
  | { type: "toggleGrip"; lead: LeadId }
  | { type: "moveLead"; lead: LeadId; row: number }
  | { type: "flipLed" }
  /** Watch Professor check. `instant` (reduced motion): static steps, one press each. Otherwise the press only starts
   * the check; step 2 and its end arrive by themselves. */
  | { type: "profCheck"; instant?: boolean }
  /** The animated check reaching its second step by itself (never starts the check). */
  | { type: "profCheckAuto" }
  /** Step 2 has been shown: the repair opens. */
  | { type: "profCheckDone" }
  | { type: "pickPredict"; index: number }
  /** The rail's step button on Screen 3: Test it (Predict), Next lantern. */
  | { type: "advance" }
  | { type: "explain"; index: number }
  | { type: "hint" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const FRESH_S2: S2 = { checkStep: 0, instant: false, demoDone: false, detour: false, done: false };
const FRESH_S3: S3 = { index: 0, phase: "predict", predict: null, cycle: false, observed: false, touched: false };

export function startLesson(): Lesson {
  return {
    screen: "s1",
    inspected: false,
    coverOpen: false,
    board: applyFaults([GUIDED_FAULT]),
    s2: FRESH_S2,
    s3: FRESH_S3,
    attempt: null,
    result: null,
    explain: null,
    skipped: false,
    seen: [],
    lastDealt: null,
    deals: 0,
    best: null,
    hintsShown: 0,
    live: "",
  };
}

// ── Gates ─────────────────────────────────────────────────────────────────────

/** Is the beacon (or lantern) on this screen lit? Screen 1 is always dark; the finale is lit once the check is solved. */
export function isLit(state: Lesson): boolean {
  if (state.screen === "s1") return false;
  if (state.screen === "s5") return !!state.attempt?.solved;
  return boardLit(state.board);
}

/** Screen 3: the lantern on the bench is finished. */
export function s3BoardDone(state: Lesson): boolean {
  if (state.s3.index === 0) return state.s3.observed && boardLit(state.board);
  return boardLit(state.board);
}

/** Bench controls (clips, wire ends, LED) take input. */
export function controlsLive(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return true;
    case "s2":
      return state.s2.checkStep === 2 && state.s2.demoDone && !state.s2.done;
    case "s3":
      return state.s3.phase === "test" && !s3BoardDone(state);
    case "s4":
      return !!state.attempt && !state.attempt.solved && !state.result;
    case "s5":
      return false;
  }
}

/** The screen's own work is finished (Continue opens; the finale has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return state.inspected;
    case "s2":
      return state.s2.done;
    case "s3":
      return state.s3.index === PRACTICE_BOARDS - 1 && s3BoardDone(state);
    case "s4":
      return !!state.attempt?.solved;
    case "s5":
      return false;
  }
}

/** The rail's step button is ready (Screen 3). */
export function canAdvance(state: Lesson): boolean {
  if (state.screen !== "s3") return false;
  if (state.s3.phase === "predict") return state.s3.predict !== null;
  return state.s3.index < PRACTICE_BOARDS - 1 && s3BoardDone(state);
}

export const unseenVariants = (seen: readonly VariantId[]): VariantId[] => VARIANT_IDS.filter((id) => !seen.includes(id));

/** Unaided mastery: a first or fresh two-fault beacon, lit with no hint, in a run with no skipped screen. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

// ── Words ─────────────────────────────────────────────────────────────────────

export function statusPill(state: Lesson): string {
  if (state.screen === "s1") return ON5["on5.status.fortDark"];
  if (state.screen === "s5") return isLit(state) ? ON5["on5.status.fortLit"] : ON5["on5.status.fortDark"];
  return boardLit(state.board) ? ON5["on5.status.beaconLit"] : ON5["on5.status.beaconDark"];
}

export const PREDICT_KEY = ON5_QUESTIONS.S3_Predict.correctIndex;
export const EXPLAIN_KEY = ON5_QUESTIONS.S5_Explain.correctIndex;
export const UNSURE = 3;
export const PREDICT_OPTIONS: readonly string[] = [ON5["on5.s3.predict.opt0"], ON5["on5.s3.predict.opt1"], ON5["on5.s3.predict.opt2"], ON5["on5.s3.predict.opt3"]];
export const EXPLAIN_OPTIONS: readonly string[] = [ON5["on5.s5.explain.opt0"], ON5["on5.s5.explain.opt1"]];

/** Screen 3, lantern 1: the line for the prediction once the test has been seen. Never a penalty. */
export function s3FeedbackKey(predict: number | null): On5Key {
  if (predict === PREDICT_KEY) return "on5.s3.fb.held";
  return predict === null || predict === UNSURE ? "on5.s3.fb.unsure" : "on5.s3.fb.notHeld";
}

/** Screen 2 repair line: guidance for the board as it stands while dark, the success line once lit. */
export function s2LineKey(state: Lesson): On5Key | null {
  const { s2, board } = state;
  if (s2.done) return s2.detour ? "on5.s2.successRestored" : "on5.s2.success";
  if (!s2.demoDone) return null;
  const guidedFixed = board.rows.minus === GOOD_BOARD.rows.minus;
  if (wrongJoints(board) - (guidedFixed ? 0 : 1) === 0) return null;
  return guidedFixed ? "on5.s2.wrongOtherAfterFix" : "on5.s2.wrongOther";
}
export const s2Line = (state: Lesson): string | null => {
  const key = s2LineKey(state);
  return key ? ON5[key] : null;
};
/** Screen 2 action chip. */
export const s2Prompt = (state: Lesson): string => (state.board.rows.minus === GOOD_BOARD.rows.minus && !state.s2.done ? ON5["on5.s2.promptRestore"] : ON5["on5.s2.prompt"]);

const S3_TEXT: readonly On5Key[] = ["on5.s3.b1.text", "on5.s3.b2.text", "on5.s3.b3.text"];
const S3_SUCCESS: readonly On5Key[] = ["on5.s3.b1.success", "on5.s3.b2.success", "on5.s3.b3.success"];

export interface S3View {
  boardLabel: string;
  text: string;
  prompt: string | null;
  /** A nudge or the success line for the lantern as it stands. */
  line: { tone: "ok" | "hint"; text: string } | null;
  done: boolean;
}

/** Screen 3, lantern 1 test: what is still missing. */
export function s3NudgeKey(state: Lesson): On5Key | null {
  const { s3, board } = state;
  if (state.screen !== "s3" || s3.phase !== "test") return null;
  if (s3.index === 0) {
    if (s3BoardDone(state)) return null;
    const others = wrongJoints(board) - (board.grips.plus === "insulation" ? 1 : 0);
    if (others > 0) return "on5.s3.b1.nudgeOther";
    if (board.grips.plus === "insulation") return "on5.s3.b1.nudgeBack";
    return null;
  }
  return s3.touched && !boardLit(board) ? "on5.s3.stillDark" : null;
}

export function s3View(state: Lesson): S3View {
  const { s3 } = state;
  const done = s3BoardDone(state);
  const boardLabel = fill(ON5["on5.s3.boardLabel"], { current: s3.index + 1, total: PRACTICE_BOARDS });
  if (s3.index === 0 && s3.phase === "predict") return { boardLabel, text: ON5["on5.s3.b1.text"], prompt: null, line: null, done: false };
  const nudge = s3NudgeKey(state);
  const success = s3.index === 0 ? `${ON5[s3FeedbackKey(s3.predict)]}` : ON5[S3_SUCCESS[s3.index]];
  return {
    boardLabel,
    text: s3.index === 0 ? ON5["on5.s3.b1.test.text"] : ON5[S3_TEXT[s3.index]],
    prompt: s3.index === 0 ? ON5["on5.s3.b1.test.prompt"] : ON5["on5.s3.prompt"],
    line: done ? { tone: "ok", text: success } : nudge ? { tone: "hint", text: ON5[nudge] } : null,
    done,
  };
}

/** The line under a disabled Screen 3 step button or Continue. */
export function s3LockLine(state: Lesson): string {
  const { s3 } = state;
  if (s3.phase === "predict") return ON5["on5.s3.b1.lockPredict"];
  if (s3.index === 0) return ON5["on5.s3.b1.lockTest"];
  return s3.index === PRACTICE_BOARDS - 1 ? ON5["on5.s3.lockContinue"] : ON5["on5.s3.lockBoard"];
}

const HINT2: Record<CheckId, On5Key> = { contact: "on5.s4.hint2Contact", rows: "on5.s4.hint2Rows", led: "on5.s4.hint2Led" };

/** Screen 4 hint for the beacon as it stands (only after the learner asked). Level 2 names the first check that still
 * fails, never a clip, a wire end or a row. */
export function s4Hint(state: Lesson): { level: 1 | 2; text: string; check: CheckId | null } | null {
  const a = state.attempt;
  if (state.screen !== "s4" || !a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return { level: 1, text: ON5["on5.s4.hint1"], check: null };
  const check = failingChecks(state.board)[0] ?? null;
  return check ? { level: 2, text: ON5[HINT2[check]], check } : { level: 2, text: ON5["on5.s4.hint1"], check: null };
}

/** Screen 4 entry line for a dealt attempt. */
export function s4EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? ON5["on5.s4.replayTextPracticeMastered"] : ON5["on5.s4.replayTextPractice"];
  return a.viaDeal ? ON5["on5.s4.replayTextFresh"] : ON5["on5.s4.text"];
}

/** Screen 4: only what a person at the bench sees. One fault or two read the same; nothing is named. */
export function s4Observation(state: Lesson): string {
  const a = state.attempt;
  if (a?.solved) return ON5["on5.s4.solvedLive"];
  return a?.touched ? ON5["on5.s4.neutralStillDark"] : ON5["on5.s4.neutralInitial"];
}

export interface S5View {
  /** The finale's line: the result of this run, or the skipped recap. */
  line: string;
  tone: "ok" | "hint";
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-beacon button. */
  dealLabel: string | null;
}

const bestLine = (best: Lesson["best"]): string | null => (best === "unaided" ? ON5["on5.s5.bestUnaided"] : best === "assisted" ? ON5["on5.s5.bestAssisted"] : null);

export function s5View(state: Lesson): S5View | null {
  if (state.screen !== "s5") return null;
  const a = state.attempt;
  const outcome = state.result?.outcome ?? null;
  if (!a?.solved || !outcome) {
    return { line: ON5["on5.s5.skippedRecap"], tone: "hint", solved: false, thisRun: ON5["on5.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start.
  if (outcome === "skipped") return { line: ON5["on5.s5.skippedPriorSolved"], tone: "hint", solved: true, thisRun: ON5["on5.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  const unseenLeft = unseenVariants(state.seen).length > 0;
  if (outcome === "practice") {
    const mastered = state.best === "unaided";
    const line = mastered
      ? a.assisted
        ? ON5["on5.s5.solvedPracticeMasteredAssisted"]
        : ON5["on5.s5.solvedPracticeMasteredNoHint"]
      : a.assisted
        ? ON5["on5.s5.solvedPracticeAssisted"]
        : ON5["on5.s5.solvedPracticeNoHint"];
    return { line, tone: a.assisted ? "hint" : "ok", solved: true, thisRun: mastered ? ON5["on5.s5.xpPracticeMastered"] : ON5["on5.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: ON5["on5.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { line: ON5["on5.s5.solvedUnaided"], tone: "ok", solved: true, thisRun: ON5["on5.s5.xpUnaided"], best: null, dealLabel: ON5["on5.s5.practiceAnotherBtn"] };
  // Assisted: a fresh beacon is promised only while an unseen mix is left.
  return {
    line: unseenLeft ? ON5["on5.s5.solvedAssisted"] : ON5["on5.s5.solvedAssistedExhausted"],
    tone: "hint",
    solved: true,
    thisRun: ON5["on5.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? ON5["on5.s5.tryFreshBtn"] : ON5["on5.s5.practiceAnotherBtn"],
  };
}

/** The five learning measures the playbook asks for, as plain values (nothing is sent anywhere from the QA route). */
export function learningMeasures(state: Lesson) {
  const a = state.attempt;
  return {
    predictFirstAttemptHeld: state.s3.predict === null ? null : state.s3.predict === PREDICT_KEY,
    explainFirstAttemptFits: state.explain === null ? null : state.explain === EXPLAIN_KEY,
    transferOutcome: state.result?.outcome ?? null,
    hintLevel: a?.hintLevel ?? 0,
    hintsShown: state.hintsShown,
    replayUpgrade: !!a && a.viaDeal && state.result?.outcome === "unaided",
    completed: !!a?.solved && !state.skipped,
    moves: a?.moves ?? 0,
    detours: a?.detours ?? 0,
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
const pillOf = (board: Board): string => (boardLit(board) ? ON5["on5.status.beaconLit"] : ON5["on5.status.beaconDark"]);

/** Deal Screen 4's two-fault beacon. Once unaided mastery is earned, or once every mix has appeared, the beacon is
 * practice: it can never pay XP again. Otherwise it is an unseen mix. No deal repeats the mix dealt last while another
 * choice exists. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: false, hintLevel: 0, touched: false, solved: false, moves: 0, detours: 0 };
  return {
    ...state,
    attempt,
    result: null,
    explain: null,
    board: applyFaults(VARIANTS[variant]),
    seen: practice || state.seen.includes(variant) ? state.seen : [...state.seen, variant],
    lastDealt: variant,
    deals: state.deals + 1,
  };
}

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      return { ...state, screen, s2: FRESH_S2, board: applyFaults([GUIDED_FAULT]), live: ON5["on5.s2.entryLive"] };
    case "s3":
      return { ...state, screen, s3: FRESH_S3, board: applyFaults(PRACTICE_FAULTS[0]), live: ON5["on5.s3.entryLive"] };
    case "s4": {
      // An unsolved attempt (left by a skip) comes back as dealt, still assisted if it was.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      const next = pending
        ? { ...state, attempt: { ...pending, touched: false, viaDeal: false }, result: null, explain: null, board: applyFaults(VARIANTS[pending.variant]) }
        : dealAttempt(state, false, random);
      const entered = { ...next, screen };
      return { ...entered, live: entered.attempt?.kind === "practice" ? `${s4EntryText(entered)} ${ON5["on5.s4.neutralInitial"]}` : ON5["on5.s4.entryLive"] };
    }
    case "s5": {
      const entered = { ...state, screen, explain: null };
      const view = s5View(entered);
      return { ...entered, live: entered.attempt?.solved ? [ON5["on5.s5.entryLive"], view?.line, view?.thisRun].filter(Boolean).join(" ") : ON5["on5.s5.skippedRecap"] };
    }
    default:
      return { ...state, screen };
  }
}

/** A bench change on Screens 2-4. `described` is what was done, in words. */
function stepBoardChange(state: Lesson, board: Board, described: string): Lesson {
  const before = state.board;
  const lit = boardLit(board);
  const said = `${described} ${pillOf(board)}.`;
  const madeWorse = wrongJoints(board) > wrongJoints(before);

  if (state.screen === "s2") {
    const next = { ...state, board, s2: { ...state.s2, detour: state.s2.detour || madeWorse, done: lit } };
    const line = s2Line(next);
    return { ...next, live: line ? `${said} ${line}` : said };
  }

  if (state.screen === "s3") {
    let { cycle, observed } = state.s3;
    if (state.s3.index === 0) {
      // A clean test starts from the whole, lit lantern: the plus clip moving onto the plastic cover is the only
      // change and it is what turned the lantern dark. Anything else voids a test that is waiting for its return.
      const wasWhole = wrongJoints(before) === 0;
      const onlyPlusClipOff = wrongJoints(board) === 1 && board.grips.plus === "insulation";
      if (wasWhole && onlyPlusClipOff) cycle = true;
      else if (cycle && wrongJoints(board) === 0 && lit) {
        observed = true;
        cycle = false;
      } else cycle = false;
    }
    const next = { ...state, board, s3: { ...state.s3, cycle, observed, touched: true } };
    const view = s3View(next);
    return { ...next, live: view.line ? `${said} ${view.line.text}` : said };
  }

  // Screen 4.
  const a = state.attempt;
  if (!a) return state;
  const attempt: Attempt = { ...a, touched: true, solved: lit, moves: a.moves + 1, detours: a.detours + (madeWorse ? 1 : 0) };
  if (!lit) return { ...state, board, attempt, live: `${described} ${ON5["on5.s4.neutralStillDark"]}` };
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : outcome === "assisted" && state.best === null ? "assisted" : state.best;
  // A solve in a skipped run certifies nothing, so its mix is not used up: it can still be a fresh beacon later.
  const seen = outcome === "skipped" ? state.seen.filter((id) => id !== a.variant) : state.seen;
  return { ...state, board, attempt, result, best, seen, live: `${described} ${ON5["on5.s4.solvedLive"]}` };
}

const onBench = (state: Lesson): boolean => state.screen === "s2" || state.screen === "s3" || state.screen === "s4";

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  switch (action.type) {
    case "inspect": {
      if (state.screen !== "s1") return state;
      const coverOpen = !state.coverOpen;
      return { ...state, coverOpen, inspected: state.inspected || coverOpen, live: coverOpen ? ON5["on5.s1.liveOpened"] : ON5["on5.s1.liveClosed"] };
    }
    case "toggleGrip": {
      if (!onBench(state) || !controlsLive(state)) return state;
      const grip: Grip = state.board.grips[action.lead] === "copper" ? "insulation" : "copper";
      const board = { ...state.board, grips: { ...state.board.grips, [action.lead]: grip } };
      return stepBoardChange(state, board, `${gripLabel(action.lead, grip)}.`);
    }
    case "moveLead": {
      if (!onBench(state) || !controlsLive(state)) return state;
      // A wire end only reaches its own rows, and a press on the row it is already in changes nothing.
      if (!LEAD_ROWS[action.lead].includes(action.row) || state.board.rows[action.lead] === action.row) return state;
      const board = { ...state.board, rows: { ...state.board.rows, [action.lead]: action.row } };
      return stepBoardChange(state, board, fill(ON5["on5.ctl.leadMoved"], { name: LEAD_NAMES[action.lead], row: action.row }));
    }
    case "flipLed": {
      if (!onBench(state) || !controlsLive(state)) return state;
      const board = { ...state.board, ledFlipped: !state.board.ledFlipped };
      return stepBoardChange(state, board, `${ledLabel(board.ledFlipped)}.`);
    }
    case "profCheck":
    case "profCheckAuto": {
      if (state.screen !== "s2" || state.s2.checkStep === 2) return state;
      if (action.type === "profCheckAuto" && state.s2.checkStep !== 1) return state;
      const starting = state.s2.checkStep === 0;
      const instant = starting ? action.type === "profCheck" && !!action.instant : state.s2.instant;
      // An animated check runs by itself once started: a second press never jumps the first step.
      if (action.type === "profCheck" && !starting && !instant) return state;
      if (starting) return { ...state, s2: { ...state.s2, checkStep: 1, instant }, live: `${ON5["on5.s2.step1Label"]}.` };
      // Step 2. Static steps finish at once; the animated step finishes with profCheckDone.
      return {
        ...state,
        s2: { ...state.s2, checkStep: 2, demoDone: instant },
        live: instant ? `${ON5["on5.s2.step2Label"]}. ${ON5["on5.s2.liveModelDone"]} ${ON5["on5.s2.textRepair"]}` : `${ON5["on5.s2.step2Label"]}.`,
      };
    }
    case "profCheckDone": {
      if (state.screen !== "s2" || state.s2.checkStep !== 2 || state.s2.demoDone) return state;
      return { ...state, s2: { ...state.s2, demoDone: true }, live: `${ON5["on5.s2.liveModelDone"]} ${ON5["on5.s2.textRepair"]}` };
    }
    case "pickPredict":
      return state.screen === "s3" && state.s3.index === 0 && state.s3.phase === "predict" && Number.isInteger(action.index) && action.index >= 0 && action.index < PREDICT_OPTIONS.length
        ? { ...state, s3: { ...state.s3, predict: action.index } }
        : state;
    case "advance": {
      if (!canAdvance(state)) return state;
      const { s3 } = state;
      if (s3.phase === "predict") return { ...state, s3: { ...s3, phase: "test" }, live: ON5["on5.s3.b1.test.text"] };
      const index = s3.index + 1;
      const next = { ...state, s3: { ...s3, index, cycle: false, touched: false }, board: applyFaults(PRACTICE_FAULTS[index]) };
      return { ...next, live: `${s3View(next).boardLabel}. ${s3View(next).text}` };
    }
    case "explain": {
      if (state.screen !== "s5" || state.explain !== null || !state.attempt?.solved) return state;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= EXPLAIN_OPTIONS.length) return state;
      const badge = action.index === EXPLAIN_KEY ? ON5["on5.s5.badgeFits"] : ON5["on5.s5.badgeCheck"];
      return { ...state, explain: action.index, live: `${EXPLAIN_OPTIONS[action.index]}: ${badge}. ${ON5["on5.s5.explain.prof"]}` };
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s4" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 }, hintsShown: state.hintsShown + 1 };
      return { ...next, live: s4Hint(next)?.text ?? "" };
    }
    case "deal": {
      // From the finale only, after a solve, never in a skipped run.
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = { ...dealAttempt(state, true, random), screen: "s4" as const };
      return { ...next, live: `${s4EntryText(next)} ${ON5["on5.s4.neutralInitial"]}` };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") return state;
      if (state.screen === "s4") {
        if (state.attempt?.solved) return state;
        return enterScreen({ ...state, skipped: true, result: { outcome: "skipped", xp: 0, kind: state.attempt?.kind ?? "first" } }, "s5", random);
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen and earned, and an unsolved attempt stays
      // exactly as assisted as it was.
      if (state.screen !== "s5") return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, lastDealt: state.lastDealt, deals: state.deals, best: state.best, hintsShown: state.hintsShown, attempt: state.attempt && !state.attempt.solved ? state.attempt : null };
    }
    default:
      return state;
  }
}
