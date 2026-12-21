// Instant Loop v4 card flow (item 564, Luigi approval Dec 21; Sheets A v4.2, B v4.4, C v4.3; Leo's v4.1 contract).
// Card 1 Explore, Cards 2-5 discovery as PEOE (2, 4, 5) or POE (3), Cards 6-7 Diagnose / Check, Card 8 recap with
// replay. Answers stay veiled until the learner commits; evidence shows only after the bench check; a reconcile pick
// (either one) reveals Professor Ohmie, the evidence badges and collapsed depth, and enables Continue. No penalty.
// Pure, pinned by lesson.test.ts.

import { hasUnaidedMastery, type FaultAttempt } from "@/lib/lesson/switchItOn/attempt";
import { IL } from "./contract";
import {
  CLIP_IDS,
  HIGH_PCT,
  isLit,
  isLoopClosed,
  isMasteryCheck,
  isPlusSide,
  isRestored,
  openClips,
  GUIDED_FAULT,
  type Bench,
  type BenchAction,
  type ClipId,
  type FaultSetup,
} from "./bench";

/**
 * Strings kept from Leo's and Neon High's earlier approved passes (v4.1 did not reissue them; Leo confirmed every one
 * unchanged in the 1e5820d copy resolution, Teaching.md 4). Since round 3 they live in the canonical copy JSON with
 * that provenance, so these are plain aliases of their contract keys.
 */
export const CARRIED = {
  /** l1.c6.prompt (Leo's Card 6 spec, item 558). */
  c6Prompt: IL["l1.c6.prompt"],
  /** l1.peoe.betUntested / l1.peoe.betDidNotHold (supplement group 1), as drawn on Sheets A and C. */
  betUntested: IL["l1.peoe.betUntested"],
  betDidNotHold: IL["l1.peoe.betDidNotHold"],
  /** l1.c7.showHintLabel / l1.c7.replayUnaidedLabel (Leo's Card 7 revision). */
  showHint: IL["l1.c7.showHintLabel"],
  replayUnaided: IL["l1.c7.replayUnaidedLabel"],
  /** l1.c8.replayLabel (Leo). */
  replayLabel: IL["l1.c8.replayLabel"],
  /** l1.replay.* practice lines (supplement group 2). */
  gapUnaided: IL["l1.replay.gapUnaided"],
  practiceAssisted: IL["l1.replay.practiceAssisted"],
  /** l1.c8.thisRunUnaided / l1.c8.thisRunAssisted (supplement group 7). Best lines use l1.c8.best*Session (QA stores nothing). */
  thisRunUnaided: IL["l1.c8.thisRunUnaided"],
  thisRunAssisted: IL["l1.c8.thisRunAssisted"],
  /** l1.c5.liveDone (switchItOn script, confirmed in the 1e5820d copy resolution). */
  c5LiveDone: IL["l1.c5.liveDone"],
  /** l1.c6.wrongSwitchOnly (switchItOn script, confirmed in the 1e5820d copy resolution). */
  c6WrongSwitchOnly: IL["l1.c6.wrongSwitchOnly"],
} as const;

export const CHARACTER = { student: "Student Ohmie", professor: "Professor Ohmie" } as const;

// ── Cards ─────────────────────────────────────────────────────────────────────

export interface Question {
  stem: string;
  options: readonly string[];
  correct: number;
}

export type DiscoveryId = "c2" | "c3" | "c4" | "c5";

export interface DiscoveryCard {
  kind: "discovery";
  id: DiscoveryId;
  flow: "PEOE" | "POE";
  predict: Question;
  why: Question | null;
  reconcile: Question;
  explain: string;
  eng: string;
}

export type LessonCard =
  | { kind: "explore"; id: "c1" }
  | DiscoveryCard
  | { kind: "diagnose"; id: "c6" }
  | { kind: "check"; id: "c7" }
  | { kind: "recap"; id: "c8" };

const reconcileQ = (opt0: string, opt1: string, correct: number): Question => ({
  stem: IL["l1.peoe.reconcilePrompt"],
  options: [opt0, opt1],
  correct,
});

export const CARDS: readonly LessonCard[] = [
  { kind: "explore", id: "c1" },
  {
    kind: "discovery",
    id: "c2",
    flow: "PEOE",
    predict: {
      stem: IL["l1.c2.predict.stem"],
      options: [IL["l1.c2.predict.opt0"], IL["l1.c2.predict.opt1"], IL["l1.c2.predict.opt2"], IL["l1.c2.predict.opt3"]],
      correct: 1,
    },
    why: {
      stem: IL["l1.peoe.whyPrompt"],
      options: [IL["l1.c2.why.opt0"], IL["l1.c2.why.opt1"], IL["l1.c2.why.opt2"], IL["l1.c2.why.opt3"]],
      correct: 2,
    },
    reconcile: reconcileQ(IL["l1.c2.reconcile.opt0"], IL["l1.c2.reconcile.opt1"], 0),
    explain: IL["l1.c2.reconcile.explain"],
    eng: IL["l1.c2.eng"],
  },
  {
    kind: "discovery",
    id: "c3",
    flow: "POE",
    predict: {
      stem: IL["l1.c3.predict.stem"],
      options: [IL["l1.c3.predict.opt0"], IL["l1.c3.predict.opt1"], IL["l1.c3.predict.opt2"], IL["l1.c3.predict.opt3"]],
      correct: 1,
    },
    why: null,
    reconcile: reconcileQ(IL["l1.c3.reconcile.opt0"], IL["l1.c3.reconcile.opt1"], 1),
    explain: IL["l1.c3.reconcile.explain"],
    eng: IL["l1.c3.eng"],
  },
  {
    kind: "discovery",
    id: "c4",
    flow: "PEOE",
    predict: {
      stem: IL["l1.c4.predict.stem"],
      options: [IL["l1.c4.predict.opt0"], IL["l1.c4.predict.opt1"], IL["l1.c4.predict.opt2"], IL["l1.c4.predict.opt3"]],
      correct: 1,
    },
    why: {
      stem: IL["l1.peoe.whyPrompt"],
      options: [IL["l1.c4.why.opt0"], IL["l1.c4.why.opt1"], IL["l1.c4.why.opt2"], IL["l1.c4.why.opt3"]],
      correct: 3,
    },
    reconcile: reconcileQ(IL["l1.c4.reconcile.opt0"], IL["l1.c4.reconcile.opt1"], 0),
    explain: IL["l1.c4.reconcile.explain"],
    eng: IL["l1.c4.eng"],
  },
  {
    kind: "discovery",
    id: "c5",
    flow: "PEOE",
    predict: {
      stem: IL["l1.c5.predict.stem"],
      options: [IL["l1.c5.predict.opt0"], IL["l1.c5.predict.opt1"], IL["l1.c5.predict.opt2"], IL["l1.c5.predict.opt3"]],
      correct: 3,
    },
    why: {
      stem: IL["l1.peoe.whyPrompt"],
      options: [IL["l1.c5.why.opt0"], IL["l1.c5.why.opt1"], IL["l1.c5.why.opt2"], IL["l1.c5.why.opt3"]],
      correct: 1,
    },
    reconcile: reconcileQ(IL["l1.c5.reconcile.opt0"], IL["l1.c5.reconcile.opt1"], 1),
    explain: IL["l1.c5.reconcile.explain"],
    eng: IL["l1.c5.eng"],
  },
  { kind: "diagnose", id: "c6" },
  { kind: "check", id: "c7" },
  { kind: "recap", id: "c8" },
];

// ── PEOE state ────────────────────────────────────────────────────────────────

export type Phase = "predict" | "observe" | "reconcile" | "done";

export interface Discovery {
  predict: number | null;
  why: number | null;
  committed: boolean;
  observed: boolean;
  reconcile: number | null;
}

export const FRESH_DISCOVERY: Discovery = { predict: null, why: null, committed: false, observed: false, reconcile: null };

export function phaseOf(state: Discovery): Phase {
  if (!state.committed) return "predict";
  if (!state.observed) return "observe";
  if (state.reconcile === null) return "reconcile";
  return "done";
}

/** "Lock guess and test" is available once the prediction (and the reason, on PEOE) is picked. */
export function canCommit(card: DiscoveryCard, state: Discovery): boolean {
  if (state.committed) return false;
  return state.predict !== null && (card.why === null || state.why !== null);
}

export function pickPredict(state: Discovery, index: number): Discovery {
  return state.committed ? state : { ...state, predict: index };
}

export function pickWhy(state: Discovery, index: number): Discovery {
  return state.committed ? state : { ...state, why: index };
}

export function commit(card: DiscoveryCard, state: Discovery): Discovery {
  return canCommit(card, state) ? { ...state, committed: true } : state;
}

export function markObserved(state: Discovery): Discovery {
  return state.committed && !state.observed ? { ...state, observed: true } : state;
}

/** Either reconcile answer is accepted: it reveals the explanation; a wrong pick is marked Check evidence. */
export function pickReconcile(state: Discovery, index: number): Discovery {
  if (!state.committed || !state.observed || state.reconcile !== null) return state;
  return { ...state, reconcile: index };
}

export type Verdict = "bothHeld" | "outcomeOnly" | "reasonOnly" | "neitherHeld" | "held" | "notHeld";

/** Shown only after observing (evidence before verdict). */
export function verdict(card: DiscoveryCard, state: Discovery): Verdict | null {
  if (!state.observed || state.predict === null) return null;
  const outcome = state.predict === card.predict.correct;
  if (!card.why) return outcome ? "held" : "notHeld";
  const reason = state.why === card.why.correct;
  if (outcome && reason) return "bothHeld";
  if (outcome) return "outcomeOnly";
  if (reason) return "reasonOnly";
  return "neitherHeld";
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  bothHeld: IL["l1.peoe.quad.bothHeld"],
  outcomeOnly: IL["l1.peoe.quad.outcomeOnly"],
  reasonOnly: IL["l1.peoe.quad.reasonOnly"],
  neitherHeld: IL["l1.peoe.quad.neitherHeld"],
  held: IL["l1.poe.outcome.held"],
  notHeld: IL["l1.poe.outcome.notHeld"],
};

/** The reconcile options shown after the pick: the one that fits, and the learner's pick if it did not. */
export function reconcileRows(card: DiscoveryCard, state: Discovery): Array<{ index: number; fits: boolean }> {
  if (state.reconcile === null) return card.reconcile.options.map((_, index) => ({ index, fits: false }));
  return card.reconcile.options
    .map((_, index) => ({ index, fits: index === card.reconcile.correct }))
    .filter((row) => row.fits || row.index === state.reconcile);
}

/** The line under a locked primary button, by phase (l1.peoe.lock*). */
export function lockLine(card: DiscoveryCard, phase: Phase): string | null {
  if (phase === "predict") return card.why ? IL["l1.peoe.lockBeforeObserve"] : IL["l1.peoe.lockPredictOnly"];
  if (phase === "observe") return IL["l1.peoe.lockDuringObserve"];
  if (phase === "reconcile") return IL["l1.peoe.lockBeforeReconcile"];
  return null;
}

// ── Observe goals ─────────────────────────────────────────────────────────────

export interface Observe {
  /** c2: the off cutaway was seen after the veil lifted. */
  sawOff: boolean;
  /** c3: thresholds reached with the switch on, and supply moves made on this card. */
  sawHigh: boolean;
  sawZero: boolean;
  pctMoves: number;
  /** c5: clips opened on a lit lamp (one at a time), and those reclosed to relight it. */
  opened: ClipId[];
  reclosed: ClipId[];
  done: boolean;
}

export function startObserve(id: DiscoveryId, bench: Bench): Observe {
  return {
    // Card 2 entered (or committed) switched off: the open cutaway already shows the off copper.
    sawOff: id === "c2" && !bench.switchClosed,
    sawHigh: false,
    sawZero: false,
    pctMoves: 0,
    opened: [],
    reclosed: [],
    done: false,
  };
}

const uniq = <T,>(items: T[], item: T): T[] => (items.includes(item) ? items : [...items, item]);

export function sideCycles(progress: Pick<Observe, "reclosed">): { plus: boolean; minus: boolean } {
  return { plus: progress.reclosed.some(isPlusSide), minus: progress.reclosed.some((id) => !isPlusSide(id)) };
}

/**
 * Track one bench change during Observe. Card 4 completes from its timeline (glow reached), not here.
 * - c2: off seen, then switched back on with the lamp lit.
 * - c3: with the switch on, a supply setting of 90% or more and one of 0% (a setting made on this card counts the
 *   moment the switch closes on it).
 * - c5: one powered cycle per side of the bulb, one clip at a time: lit, open (lamp dark), reclose (lit again).
 */
export function trackObserve(id: DiscoveryId, progress: Observe, before: Bench, after: Bench, action: BenchAction): Observe {
  if (progress.done) return progress;
  const next: Observe = { ...progress };
  if (id === "c2") {
    if (!after.switchClosed) next.sawOff = true;
    next.done = next.sawOff && isLit(after);
    return next;
  }
  if (id === "c3") {
    if (action.type === "setPct" && after.pct !== before.pct) next.pctMoves += 1;
    const justClosed = isLoopClosed(after) && !isLoopClosed(before) && next.pctMoves > 0;
    if ((action.type === "setPct" && isLoopClosed(after)) || justClosed) {
      if (after.pct >= HIGH_PCT) next.sawHigh = true;
      if (after.pct === 0) next.sawZero = true;
    }
    next.done = next.sawHigh && next.sawZero;
    return next;
  }
  if (id === "c5") {
    // A power interruption (switch off or supply at 0%) voids any cycle still waiting for its reclose, even if power
    // comes back before the reclose. Sides already counted stay counted.
    const powerLost =
      (action.type === "toggleSwitch" && before.switchClosed && !after.switchClosed) ||
      (action.type === "setPct" && before.pct > 0 && after.pct === 0);
    if (powerLost) next.opened = next.opened.filter((item) => next.reclosed.includes(item));
  }
  if (id === "c5" && action.type === "toggleClip") {
    const clip = action.id;
    if (!after.clips[clip] && before.clips[clip]) {
      // A second opening voids the cycle of any clip still open; only an opening on a lit lamp starts a cycle.
      if (openClips(before).length > 0) next.opened = next.opened.filter((item) => before.clips[item]);
      if (isLit(before)) next.opened = uniq(next.opened, clip);
    }
    if (after.clips[clip] && !before.clips[clip] && next.opened.includes(clip)) {
      if (isLit(after)) next.reclosed = uniq(next.reclosed, clip);
      else next.opened = next.opened.filter((item) => item !== clip);
    }
  }
  if (id === "c5") {
    const { plus, minus } = sideCycles(next);
    next.done = plus && minus && isLit(after);
  }
  return next;
}

/** Card 2 Observe text and prompt follow the lamp as it is now (l1.c2.observe.textFromOff when off). */
export function c2ObserveCopy(bench: Bench): { text: string; prompt: string } {
  return bench.switchClosed
    ? { text: IL["l1.c2.observe.text"], prompt: IL["l1.c2.observe.prompt"] }
    : { text: IL["l1.c2.observe.textFromOff"], prompt: IL["l1.c2.observe.promptFromOff"] };
}

export type C3Nudge = "closedFirst" | "needHigh" | "needZero" | "bothThresholds";

/** Card 3 threshold nudge, only while its condition holds. */
export function c3Nudge(progress: Observe, bench: Bench): C3Nudge | null {
  if (progress.done) return null;
  if (!isLoopClosed(bench)) return "closedFirst";
  if (progress.sawZero && !progress.sawHigh) return "needHigh";
  if (progress.sawHigh && !progress.sawZero) return "needZero";
  if (progress.pctMoves >= 3) return "bothThresholds";
  return null;
}

export const C3_NUDGE_TEXT: Record<C3Nudge, string> = {
  closedFirst: IL["l1.c3.pushNudge.closedFirst"],
  needHigh: IL["l1.c3.pushNudge.needHigh"],
  needZero: IL["l1.c3.pushNudge.needZero"],
  bothThresholds: IL["l1.c3.pushNudge.bothThresholds"],
};

/** The one live line for the action that completes Card 3. */
export function c3DoneLive(before: Bench, after: Bench, action: BenchAction): string {
  if (after.pct === 0) return action.type === "toggleSwitch" ? IL["l1.c3.liveDoneZeroClosed"] : IL["l1.c3.liveDoneZero"];
  return IL["l1.c3.liveDoneHigh"];
}

export type C5Nudge =
  | "recloseMany"
  | "recloseManyKeepPlus"
  | "recloseManyKeepMinus"
  | "closeToRestore"
  | "recloseOne"
  | "recloseOneKeepPlus"
  | "recloseOneKeepMinus"
  | "litFirst"
  | "litBeforeMinus"
  | "litBeforePlus"
  | "countedPlus"
  | "countedMinus";

/**
 * Card 5 recovery nudge (Leo P2), from the bench as it is now. A counted side is always kept, and the next side is
 * never suggested while a clip is open or the lamp is dark.
 */
export function c5Nudge(progress: Observe, bench: Bench): C5Nudge | null {
  if (progress.done) return null;
  const { plus, minus } = sideCycles(progress);
  const keep = plus && !minus ? "KeepPlus" : minus && !plus ? "KeepMinus" : "";
  const open = openClips(bench);
  if (open.length >= 2) return `recloseMany${keep}` as C5Nudge;
  if (open.length === 1) {
    const clip = open[0];
    const sideCounted = isPlusSide(clip) ? plus : minus;
    const powered = bench.switchClosed && bench.pct > 0;
    if (progress.opened.includes(clip) && powered && !sideCounted) return "closeToRestore";
    return `recloseOne${keep}` as C5Nudge;
  }
  if (!isLit(bench)) return plus && !minus ? "litBeforeMinus" : minus && !plus ? "litBeforePlus" : "litFirst";
  if (plus && !minus) return "countedPlus";
  if (minus && !plus) return "countedMinus";
  return null;
}

export const C5_NUDGE_TEXT: Record<C5Nudge, string> = {
  recloseMany: IL["l1.c5.nudge.recloseMany"],
  recloseManyKeepPlus: IL["l1.c5.nudge.recloseManyKeepPlus"],
  recloseManyKeepMinus: IL["l1.c5.nudge.recloseManyKeepMinus"],
  closeToRestore: IL["l1.c5.nudge.closeToRestore"],
  recloseOne: IL["l1.c5.nudge.recloseOne"],
  recloseOneKeepPlus: IL["l1.c5.nudge.recloseOneKeepPlus"],
  recloseOneKeepMinus: IL["l1.c5.nudge.recloseOneKeepMinus"],
  litFirst: IL["l1.c5.nudge.litFirst"],
  litBeforeMinus: IL["l1.c5.nudge.litBeforeMinus"],
  litBeforePlus: IL["l1.c5.nudge.litBeforePlus"],
  countedPlus: IL["l1.c5.nudge.countedPlus"],
  countedMinus: IL["l1.c5.nudge.countedMinus"],
};

// ── Card 6 guided fault ───────────────────────────────────────────────────────

export interface Guided {
  /** The learner's last diagnostic move: checking or moving the supply, or flipping the switch. */
  last: "supply" | "switch" | null;
  /** Any supply, switch or other-clip edit: the repair is no longer the lone original lampOut fix. */
  edited: boolean;
  done: boolean;
}

export const FRESH_GUIDED: Guided = { last: null, edited: false, done: false };

export function trackGuided(progress: Guided, after: Bench, action: BenchAction): Guided {
  if (progress.done) return progress;
  const edited =
    progress.edited ||
    action.type === "setPct" ||
    action.type === "toggleSwitch" ||
    (action.type === "toggleClip" && action.id !== GUIDED_FAULT.openClip);
  const last = action.type === "checkSupply" || action.type === "setPct" ? "supply" : action.type === "toggleSwitch" ? "switch" : progress.last;
  return { last, edited, done: isRestored(after) };
}

/** Card 6 supply-check line (Correction.md 1): one exhaustive, state-true line for the bench as it is now. */
export function c6SupplyLine(bench: Bench): string {
  const open = openClips(bench);
  if (bench.pct === 0) return IL["l1.c6.checkSupplyZero"];
  if (!bench.switchClosed) return IL["l1.c6.checkSupplySwitchOpen"];
  if (bench.pct === 100 && open.length === 1 && open[0] === GUIDED_FAULT.openClip) return IL["l1.c6.wrongBattery"];
  return IL["l1.c6.checkSupplyActiveLoopOpen"];
}

export function guidedLine(progress: Guided, bench: Bench): string | null {
  if (progress.done) return progress.edited ? IL["l1.c6.successRestored"] : IL["l1.c6.success"];
  if (progress.last === "supply") return c6SupplyLine(bench);
  if (progress.last === "switch" && bench.switchClosed && bench.pct > 0 && openClips(bench).length > 0) return CARRIED.c6WrongSwitchOnly;
  return null;
}

// ── Cards 7-8 unaided checks ──────────────────────────────────────────────────

/** The hint whose condition holds right now, or null once restored. */
export function hintFor(bench: Bench): string | null {
  if (isRestored(bench)) return null;
  const open = openClips(bench).length;
  if (isLoopClosed(bench) && bench.pct === 0) return IL["l1.c7.hintLoopClosedNoPush"];
  if (bench.pct > 0 && bench.switchClosed && open > 0) return IL["l1.c7.hintPushOnGapOpen"];
  if (bench.pct > 0 && !bench.switchClosed && open > 0) return IL["l1.c7.hintSwitchAndGap"];
  if (bench.pct > 0 && !bench.switchClosed && open === 0) return IL["l1.c7.hintSwitchOnly"];
  return IL["l1.c7.hintBothOpen"];
}

/** The solved line names what was fixed: both rules only on a compound fault; a practice-only repeat says practice. */
export function solvedText(setup: FaultSetup, assisted: boolean): string {
  if (setup.practiceOnly) return assisted ? IL["l1.replay.practiceOnlySolvedAssisted"] : IL["l1.replay.practiceOnlySolvedNoHint"];
  if (setup.variant === "compound") return assisted ? IL["l1.c7.solvedAssisted"] : IL["l1.c7.solvedUnaided"];
  if (assisted) return CARRIED.practiceAssisted;
  return setup.variant === "zeroSupply" ? IL["l1.replay.pushUnaided"] : CARRIED.gapUnaided;
}

/** Only an unassisted solve of a fresh compound fault (both rules) certifies unaided mastery; never a practice repeat. */
export function earnsMastery(attempt: FaultAttempt<FaultSetup>): boolean {
  return hasUnaidedMastery(attempt) && isMasteryCheck(attempt.setup) && !attempt.setup.practiceOnly;
}

/** The fault intro for a dealt setup: practice-only repeats say so (visible and live). */
export function faultIntro(setup: FaultSetup, text: string): string {
  return setup.practiceOnly ? IL["l1.replay.practiceOnlyText"] : text;
}

/**
 * The replay button (Card 7 after an assisted solve, the replay rail after a solve, Card 8): never promises a fresh
 * unaided fault once all six compound setups appeared while mastery is still open (l1.c7.replayPracticeLabel).
 */
export function replayLabel(options: { mastery: boolean; unseen: number; promiseFresh: boolean }): string {
  if (!options.mastery && options.unseen === 0) return IL["l1.c7.replayPracticeLabel"];
  return options.promiseFresh ? CARRIED.replayUnaided : CARRIED.replayLabel;
}

export interface RunResult {
  xp: number;
  unaided: boolean;
  /** This run's Card 7 was a practice-only repeat: no XP, the session best stays as it was. */
  practice?: boolean;
}

export const PRACTICE_RUN: RunResult = { xp: 0, unaided: false, practice: true };

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

export function resultLines(thisRun: RunResult | null, best: RunResult | null): { thisRun: string | null; best: string | null } {
  if (!thisRun) return { thisRun: null, best: null };
  const bestLine = best && !best.practice ? (best.unaided ? IL["l1.c8.bestUnaidedSession"] : IL["l1.c8.bestAssistedSession"]) : null;
  // A practice repeat earns nothing and keeps the earlier score, so the session best is always shown beside it.
  if (thisRun.practice) return { thisRun: IL["l1.c8.thisRunPracticeOnly"], best: bestLine };
  return {
    thisRun: thisRun.unaided ? CARRIED.thisRunUnaided : CARRIED.thisRunAssisted,
    best: best && best.xp > thisRun.xp ? (best.unaided ? IL["l1.c8.bestUnaidedSession"] : IL["l1.c8.bestAssistedSession"]) : null,
  };
}

export function bestOf(a: RunResult | null, b: RunResult | null): RunResult | null {
  if (a?.practice) a = null;
  if (b?.practice) b = null;
  if (!a) return b;
  if (!b) return a;
  return { xp: Math.max(a.xp, b.xp), unaided: a.unaided || b.unaided };
}

export const ALL_CLIPS = CLIP_IDS;
