// Per-card success tracking for "Switch it on", fed by the bench's actions. Pure, so Leo's unaided success
// criteria (spec section 4) are pinned by goals.test.ts rather than by the view.

import {
  isLampLit,
  isLoopClosed,
  isRestored,
  isReturnSideClip,
  openClips,
  openings,
  RETURN_SIDE_CLIPS,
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
  /** twoGaps: the latest clip was opened while the lamp was dark from zero push or the switch off. */
  unlitOpen: boolean;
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
    unlitOpen: false,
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
      if (action.type === "setPush" && isLoopClosed(after)) {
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
          if (isLampLit(before)) {
            next.opened = uniquePush(next.opened, id);
            next.unlitOpen = false;
          } else {
            next.unlitOpen = !before.switchClosed || before.push === 0;
          }
        }
        if (after.clips[id] && !before.clips[id] && next.opened.includes(id)) {
          if (isLampLit(after)) next.reclosed = uniquePush(next.reclosed, id);
          else next.opened = next.opened.filter((item) => item !== id);
        }
      }
      if (isLampLit(after)) next.unlitOpen = false;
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

/** Leo: two distinct gaps opened and re-closed, at least one on the return side past the bulb. */
export function twoGapsMet(progress: Pick<GoalProgress, "reclosed">): boolean {
  return progress.reclosed.length >= 2 && progress.reclosed.some(isReturnSideClip);
}

/**
 * Card 5's state-dependent nudge (Leo, 2026-12-20 review). The gaps must be re-closed to finish, so:
 * - "closeToRestore" while the only opening on the loop is a clip opened during this card whose re-close would finish
 *   the card (it is then true that closing that clip restores the loop);
 * - "tryReturn" once two supply-side gaps are done and no return-side clip is open yet.
 */
export function twoGapsNudge(
  progress: GoalProgress,
  bench: BenchState,
): "tryReturn" | "closeToRestore" | "litFirst" | null {
  if (progress.goal !== "twoGaps" || progress.done) return null;
  if (progress.unlitOpen && (!bench.switchClosed || bench.push === 0)) return "litFirst";
  const open = openings(bench);
  if (open.length === 1 && open[0].kind === "clip" && bench.push > 0) {
    const id = open[0].id;
    if (progress.opened.includes(id) && twoGapsMet({ reclosed: uniquePush(progress.reclosed, id) })) {
      return "closeToRestore";
    }
  }
  if (needsReturnSideGap(progress) && !RETURN_SIDE_CLIPS.some((id) => !bench.clips[id])) return "tryReturn";
  return null;
}

/** Card 5's nudge: two gaps done but none past the bulb. */
export function needsReturnSideGap(progress: GoalProgress): boolean {
  return (
    progress.goal === "twoGaps" &&
    !progress.done &&
    progress.reclosed.length >= 2 &&
    !progress.reclosed.some(isReturnSideClip)
  );
}

/** The partial-fix line for an unaided fault, only once the learner has acted. */
export function partialFixToShow(progress: GoalProgress, bench: BenchState): PartialFix {
  if (progress.goal !== "restore" || progress.done || !progress.touched) return null;
  return partialFixState(bench);
}
