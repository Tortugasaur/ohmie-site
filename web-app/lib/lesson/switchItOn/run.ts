// Run rules for the Instant Loop runner (item 564), kept pure so the view only renders them. Pinned by run.test.ts.
// - Every card line (Card 2 off nudge, Card 3 threshold nudges, Card 5 gap nudges, Card 6 guided lines) shows only
//   while its premise holds on the bench as it is now (Astra P1, Darren 3A).
// - Student Ohmie's bet chip is driven by the bench only, and never appears on an unaided check (Darren 1C).
// - The recap separates this run's result from the stored best (Neon supplement group 7, Astra card 8).
// - A solved check or a fixed guided fault freezes the bench (lessonGates.benchFrozen).

import { benchFrozen } from "../lessonGates";
import { isLoopClosed, isRestored, type BenchState, type FaultSetup } from "./circuit";
import {
  batteryLineHolds,
  pushThresholdNudge,
  switchLineHolds,
  twoGapsNudge,
  type GoalProgress,
} from "./goals";
import { OPENER_COPY, RECAP_RESULT_COPY, type LessonCard } from "./script";

/** The one guidance line under the prompt, or null. Re-evaluated against the current bench on every render. */
export function cardNudge(card: LessonCard, goal: GoalProgress | null, bench: BenchState): string | null {
  if (!goal || goal.done) return null;
  if (card.kind === "action") {
    if (card.goal === "offThenOn") {
      return card.nudgeOffObserved && goal.sawOff && !bench.switchClosed ? card.nudgeOffObserved : null;
    }
    if (card.goal === "pushHighAndZero" && card.pushNudge) {
      const which = pushThresholdNudge(goal, bench);
      return which ? card.pushNudge[which] : null;
    }
    if (card.goal === "twoGaps" && card.nudge) {
      const which = twoGapsNudge(goal, bench);
      return which ? card.nudge[which] : null;
    }
    return null;
  }
  if (card.kind === "fault" && card.guided) {
    if (goal.lastWrong === "battery" && batteryLineHolds(bench)) return card.wrongBattery;
    if (goal.lastWrong === "switchOnly" && switchLineHolds(bench)) return card.wrongSwitchOnly;
  }
  return null;
}

/**
 * The single polite announcement when an action card completes (Leo P2 Finding 2), or null to keep the usual change
 * description plus feedback. Card 3 completes at a threshold, so the push says which line: 0% dark, else high bright.
 */
export function cardLiveDone(card: LessonCard, bench: BenchState): string | null {
  if (card.kind !== "action" || !card.liveDone) return null;
  if (typeof card.liveDone === "string") return card.liveDone;
  return bench.push === 0 ? card.liveDone.zero : card.liveDone.high;
}

/** Card 3's idealized-lamp caveat, from the moment a low push has lit the lamp on this card (Core included). */
export function cardCaveat(card: LessonCard, goal: GoalProgress | null): string | null {
  if (card.kind !== "action" || !card.simCaveat || !goal) return null;
  return goal.sawLowGlow ? card.simCaveat : null;
}

export type BetChip = "untested" | "didNotHold";

export interface StudentBet {
  chip: BetChip;
  /** Card 1 and 2: Student Ohmie's empty-cord sketch, redrawn with charges once the off cutaway disproves it. */
  sketch: "empty" | "filled" | null;
}

/**
 * Student Ohmie's bet note on the battery lamp candidate. Card 1 shows it only after the first switch press lit the fort
 * (nothing before the learner acts), and it stays Untested (glow alone cannot show what fills the cord); Card 2 flips to
 * Didn't hold once the learner has switched off and back on with the cutaway open (Darren item 622: Untested until
 * off then on); Card 6 flips once the lamp is fixed with the battery it blamed. No bet on any other card, and never on
 * an unaided check.
 */
export function studentBet(card: LessonCard, goal: GoalProgress | null): StudentBet | null {
  if (card.id === "switch-on") return goal?.done ? { chip: "untested", sketch: "empty" } : null;
  if (card.id === "inside-the-cord") {
    return goal?.done ? { chip: "didNotHold", sketch: "filled" } : { chip: "untested", sketch: "empty" };
  }
  if (card.kind === "fault" && card.guided) return { chip: goal?.done ? "didNotHold" : "untested", sketch: null };
  return null;
}

export function betChipLabel(chip: BetChip): string {
  return chip === "didNotHold" ? OPENER_COPY.betDidNotHold : OPENER_COPY.betUntested;
}

export interface RunResult {
  xp: number;
  unaided: boolean;
}

/** This run's line, plus the stored best only when it beats this run. */
export function recapResultLines(
  thisRun: RunResult | null,
  best: RunResult | null,
): { thisRun: string | null; best: string | null } {
  if (!thisRun) return { thisRun: null, best: null };
  const line = thisRun.unaided ? RECAP_RESULT_COPY.thisRunUnaided : RECAP_RESULT_COPY.thisRunAssisted;
  const bestLine =
    best && best.xp > thisRun.xp ? (best.unaided ? RECAP_RESULT_COPY.bestUnaided : RECAP_RESULT_COPY.bestAssisted) : null;
  return { thisRun: line, best: bestLine };
}

/** The higher of two results (XP first, then unaided). Used for the QA route's in-memory best. */
export function bestOf(a: RunResult | null, b: RunResult | null): RunResult | null {
  if (!a) return b;
  if (!b) return a;
  return { xp: Math.max(a.xp, b.xp), unaided: a.unaided || b.unaided };
}

/** Bench controls ignore input: before the Card 4 answer, after an unaided solve, after the guided fix. */
export function benchLocked(input: {
  predictLocked: boolean;
  unaidedActive: boolean;
  attempt: { solved: boolean } | null;
  guidedDone: boolean;
}): boolean {
  if (input.predictLocked) return true;
  if (input.unaidedActive && benchFrozen(input.attempt)) return true;
  return input.guidedDone;
}

/** A fresh replay record: nothing dealt yet in this run. */
export interface ReplayState {
  active: boolean;
  /** The setup dealt last (Card 7's included), so the next mastery deal is never the same one. */
  previous: FaultSetup | null;
  count: number;
}

export const FRESH_REPLAY: ReplayState = { active: false, previous: null, count: 0 };

/** The live line for a return to the recap: its position and the restored, lit bench. */
export function recapReturnLine(position: number, total: number, bench: BenchState): string {
  const lit = isRestored(bench) && isLoopClosed(bench);
  return `Card ${position} of ${total}. ${lit ? "Loop closed · Lamp lit." : ""}`.trim();
}

/** Join the parts of one live announcement, skipping empty ones. */
export function liveLine(...parts: Array<string | null | undefined | false>): string {
  return parts.filter((part): part is string => Boolean(part)).join(" ");
}
