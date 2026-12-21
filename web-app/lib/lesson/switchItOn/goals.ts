// Per-card success tracking for "Switch it on", fed by the bench's actions. Pure, so Leo's unaided success
// criteria (spec section 4) are pinned by goals.test.ts rather than by the view.

import {
  isLampLit,
  isLoopClosed,
  isRestored,
  isReturnSideClip,
  openClips,
  partialFixState,
  type BenchAction,
  type BenchState,
  type ClipId,
  type PartialFix,
} from "./circuit";
import type { BenchGoal } from "./script";

export interface GoalProgress {
  goal: BenchGoal;
  done: boolean;
  /** offThenOn: the switch has been off during this card. */
  sawOff: boolean;
  /** pushHighAndZero */
  sawHighPush: boolean;
  sawZeroPush: boolean;
  /** twoGaps: clips opened during this card, and the ones opened and then clipped back on. */
  opened: ClipId[];
  reclosed: ClipId[];
  /** restore: the latest wrong move worth a guided word, and how many there have been. */
  lastWrong: "battery" | "switchOnly" | null;
  wrongCount: number;
  /** restore: a learner action has happened (partial-fix feedback waits for one). */
  touched: boolean;
  /** pushHighAndZero: push moves made during this card (the combined threshold cue waits for a few). */
  pushMoves: number;
  /** pushHighAndZero: a low push (above zero, below the bright band) has lit the lamp, so the caveat is relevant. */
  sawLowGlow: boolean;
}

/** Below this the lamp badge reads Dim glow (CircuitBench), where the idealized-lamp caveat becomes relevant. */
export const BRIGHT_GLOW = 0.6;

export const HIGH_PUSH = 0.9;

export function startGoal(goal: BenchGoal, bench: BenchState): GoalProgress {
  return {
    goal,
    done: false,
    // Never seeded from the bench: the off observation has to happen on this card, with its cutaway (Astra P1).
    sawOff: false,
    sawHighPush: false,
    sawZeroPush: false,
    opened: [],
    reclosed: [],
    lastWrong: null,
    wrongCount: 0,
    touched: false,
    pushMoves: 0,
    sawLowGlow: false,
  };
}

function uniquePush<T>(items: T[], item: T): T[] {
  return items.includes(item) ? items : [...items, item];
}

/** Advance a card's goal with one bench action. `before` and `after` are the bench either side of it. */
export function trackGoal(
  progress: GoalProgress,
  before: BenchState,
  after: BenchState,
  action: BenchAction,
): GoalProgress {
  if (progress.done) return progress;
  const next: GoalProgress = { ...progress, touched: true };

  switch (progress.goal) {
    case "lampOn": {
      if (isLampLit(after)) next.done = true;
      return next;
    }
    case "offThenOn": {
      if (!after.switchClosed && before.switchClosed) next.sawOff = true;
      if (next.sawOff && after.switchClosed && isLampLit(after)) next.done = true;
      return next;
    }
    case "pushHighAndZero": {
      if (action.type === "setPush") next.pushMoves += 1;
      // Fable E3: a push set while the loop was open is seen the moment the loop closes, so closing the switch at
      // 100% or 0% counts that threshold. Only a push the learner set on this card counts (pushMoves), never the
      // value the card opened with.
      const loopJustClosed = isLoopClosed(after) && !isLoopClosed(before) && next.pushMoves > 0;
      if ((action.type === "setPush" && isLoopClosed(after)) || loopJustClosed) {
        if (after.push >= HIGH_PUSH) next.sawHighPush = true;
        if (after.push === 0) next.sawZeroPush = true;
      }
      if (isLampLit(after) && after.push < BRIGHT_GLOW) next.sawLowGlow = true;
      next.done = next.sawHighPush && next.sawZeroPush;
      return next;
    }
    case "twoGaps": {
      // Astra P1 / Darren 3A: each gap counts only as its own powered cycle, lamp lit, then off as that clip opens,
      // then lit again as it closes. Opening a clip on a dark lamp, or closing one while another gap keeps the lamp
      // dark, proves nothing about that clip.
      if (action.type === "toggleClip" || action.type === "setClip") {
        const id = action.id;
        if (!after.clips[id] && before.clips[id]) {
          // One clip at a time (msg_aa64cf4ba68d): a second opening voids the cycle of any clip still open.
          if (openClips(before).length > 0) next.opened = next.opened.filter((item) => before.clips[item]);
          if (isLampLit(before)) next.opened = uniquePush(next.opened, id);
        }
        if (after.clips[id] && !before.clips[id] && next.opened.includes(id)) {
          if (isLampLit(after)) next.reclosed = uniquePush(next.reclosed, id);
          else next.opened = next.opened.filter((item) => item !== id);
        }
      }
      next.done = twoGapsMet(next) && isLampLit(after);
      return next;
    }
    case "restore": {
      if (isRestored(after)) {
        next.done = true;
        return next;
      }
      // Leo's guided lines describe the bench, so each is offered only while its premise holds on the bench as it is
      // now, after this action (Astra P1, Fable IC-E3 pattern), and is withdrawn the moment it stops being true.
      if (action.type === "inspectBattery" || action.type === "setPush") {
        next.lastWrong = batteryLineHolds(after) ? "battery" : null;
        next.wrongCount += 1;
      } else if (action.type === "toggleSwitch" || action.type === "setSwitch") {
        next.lastWrong = switchLineHolds(after) ? "switchOnly" : null;
        next.wrongCount += 1;
      }
      if (next.lastWrong === "battery" && !batteryLineHolds(after)) next.lastWrong = null;
      if (next.lastWrong === "switchOnly" && !switchLineHolds(after)) next.lastWrong = null;
      return next;
    }
    default:
      return next;
  }
}

/**
 * Card 6 wrongBattery premise: full push, yet zero current because a wire is unclipped ("Trace the wire on both sides
 * of the lamp"). With every clip on and only the switch open, the line would point at intact wires, so it stays off.
 */
export function batteryLineHolds(bench: BenchState): boolean {
  return bench.push === 1 && openClips(bench).length > 0;
}

/** Card 6 wrongSwitchOnly premise: the switch is closed and a clip break keeps charges from drifting. */
export function switchLineHolds(bench: BenchState): boolean {
  return bench.switchClosed && openClips(bench).length > 0;
}

/**
 * Card 3's threshold nudge, only while its condition holds: the switch is off; one threshold reached and not the
 * other; or several push moves without either.
 */
export function pushThresholdNudge(
  progress: GoalProgress,
  bench: BenchState,
): "closedFirst" | "needHigh" | "needZero" | "bothThresholds" | null {
  if (progress.goal !== "pushHighAndZero" || progress.done) return null;
  if (!isLoopClosed(bench)) return "closedFirst";
  if (progress.sawZeroPush && !progress.sawHighPush) return "needHigh";
  if (progress.sawHighPush && !progress.sawZeroPush) return "needZero";
  if (progress.pushMoves >= 3) return "bothThresholds";
  return null;
}

/** Leo msg_aa64cf4ba68d: one powered lit-open-reclose-lit cycle on each side of the bulb, one clip at a time. */
export function sideCycles(progress: Pick<GoalProgress, "reclosed">): { plus: boolean; minus: boolean } {
  return {
    plus: progress.reclosed.some((id) => !isReturnSideClip(id)),
    minus: progress.reclosed.some(isReturnSideClip),
  };
}

/** Card 5 is met once both sides have a counted cycle; two clips on the same side never finish it. */
export function twoGapsMet(progress: Pick<GoalProgress, "reclosed">): boolean {
  const { plus, minus } = sideCycles(progress);
  return plus && minus;
}

export type TwoGapsNudge =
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
 * Card 5's recovery nudge (Leo P2 Finding 1, Gemini Neon High), read from the bench as it is now. A side already
 * counted is always kept, and the next side is never suggested while a clip is open or the lamp is dark:
 * 1. two or more clips open: "recloseMany", or its KeepPlus / KeepMinus form once a side counts;
 * 2. one clip open: "closeToRestore" (l1.c5.nudge.closeClip) while it is a valid powered test of an uncounted side,
 *    that is opened on a lit lamp, not voided by an overlap, and the switch on with push up; otherwise "recloseOne"
 *    or its Keep form;
 * 3. every clip on and the lamp dark (switch off or push 0%): "litFirst", or "litBeforeMinus" / "litBeforePlus";
 * 4. every clip on and the lamp lit with one side counted: "countedPlus" / "countedMinus".
 */
export function twoGapsNudge(progress: GoalProgress, bench: BenchState): TwoGapsNudge | null {
  if (progress.goal !== "twoGaps" || progress.done) return null;
  const { plus, minus } = sideCycles(progress);
  const keep = plus && !minus ? "KeepPlus" : minus && !plus ? "KeepMinus" : "";
  const open = openClips(bench);
  if (open.length >= 2) return `recloseMany${keep}` as TwoGapsNudge;
  if (open.length === 1) {
    const id = open[0];
    const sideCounted = isReturnSideClip(id) ? minus : plus;
    const powered = bench.switchClosed && bench.push > 0;
    if (progress.opened.includes(id) && powered && !sideCounted) return "closeToRestore";
    return `recloseOne${keep}` as TwoGapsNudge;
  }
  if (!isLampLit(bench)) return plus && !minus ? "litBeforeMinus" : minus && !plus ? "litBeforePlus" : "litFirst";
  if (plus && !minus) return "countedPlus";
  if (minus && !plus) return "countedMinus";
  return null;
}

/** The partial-fix line for an unaided fault, only once the learner has acted. */
export function partialFixToShow(progress: GoalProgress, bench: BenchState): PartialFix {
  if (progress.goal !== "restore" || progress.done || !progress.touched) return null;
  return partialFixState(bench);
}
