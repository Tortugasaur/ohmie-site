// Per-card success tracking for "Switch it on", fed by the bench's actions. Pure, so Leo's unaided success
// criteria (spec section 4) are pinned by goals.test.ts rather than by the view.

import {
  isLampLit,
  isLoopClosed,
  isRestored,
  isReturnSideClip,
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
}

export const HIGH_PUSH = 0.9;

export function startGoal(goal: BenchGoal, bench: BenchState): GoalProgress {
  return {
    goal,
    done: false,
    sawOff: !bench.switchClosed,
    sawHighPush: false,
    sawZeroPush: false,
    opened: [],
    reclosed: [],
    lastWrong: null,
    wrongCount: 0,
    touched: false,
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
      if (!after.switchClosed) next.sawOff = true;
      if (next.sawOff && after.switchClosed && isLampLit(after)) next.done = true;
      return next;
    }
    case "pushHighAndZero": {
      if (action.type === "setPush" && isLoopClosed(after)) {
        if (after.push >= HIGH_PUSH) next.sawHighPush = true;
        if (after.push === 0) next.sawZeroPush = true;
      }
      next.done = next.sawHighPush && next.sawZeroPush;
      return next;
    }
    case "twoGaps": {
      if (action.type === "toggleClip" || action.type === "setClip") {
        const id = action.id;
        if (!after.clips[id] && before.clips[id]) next.opened = uniquePush(next.opened, id);
        if (after.clips[id] && !before.clips[id] && next.opened.includes(id)) {
          next.reclosed = uniquePush(next.reclosed, id);
        }
      }
      next.done = twoGapsMet(next) && isLoopClosed(after);
      return next;
    }
    case "restore": {
      if (isRestored(after)) {
        next.done = true;
        return next;
      }
      // Leo's guided lines describe the bench ("full push", "the switch is closed"), so each is only offered while
      // it is still true; a move that makes it false clears the line instead of leaving a wrong statement up.
      if (action.type === "inspectBattery" || action.type === "setPush") {
        next.lastWrong = after.push === 1 ? "battery" : null;
        next.wrongCount += 1;
      } else if (action.type === "toggleSwitch" || action.type === "setSwitch") {
        next.lastWrong = after.switchClosed ? "switchOnly" : null;
        next.wrongCount += 1;
      } else if (next.lastWrong === "switchOnly" && !after.switchClosed) {
        next.lastWrong = null;
      } else if (next.lastWrong === "battery" && after.push !== 1) {
        next.lastWrong = null;
      }
      return next;
    }
    default:
      return next;
  }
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
export function twoGapsNudge(progress: GoalProgress, bench: BenchState): "tryReturn" | "closeToRestore" | null {
  if (progress.goal !== "twoGaps" || progress.done) return null;
  const open = openings(bench);
  if (open.length === 1 && open[0].kind === "clip") {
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
