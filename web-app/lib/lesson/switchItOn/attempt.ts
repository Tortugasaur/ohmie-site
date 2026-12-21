// One unaided fault attempt (Card 7 and every replay) under Leo's 2026-12-20 revision: neutral observable lines
// while unsolved, hints only after the learner presses Help, Help marks the whole attempt assisted (resets and card
// navigation included), and only a fresh unassisted solve counts as unaided mastery. Pure, pinned by attempt.test.ts.

import {
  benchForFault,
  isLoopClosed,
  isRestored,
  openClips,
  type BenchState,
  type FaultSetup,
} from "./circuit";
import { PRACTICE_SOLVED_COPY, UNAIDED_CHECK_COPY, type UnaidedCheckCopy } from "./script";

/**
 * Help text for any unsolved state the two condition-bound hints do not cover: both faults still open (zero push and
 * a gap), or the learner switched the lamp off. It names both rules without saying which one is broken.
 */
export const HINT_GENERAL: string = UNAIDED_CHECK_COPY.hintBothOpen;

/** Generic over the fault setup so other benches (Inside the wire) share the same attempt rules. */
export interface FaultAttempt<S = FaultSetup> {
  /** Changes with every freshly dealt fault; a reset keeps it. */
  id: number;
  setup: S;
  /** Help was pressed at least once during this attempt. Never cleared by a reset. */
  assisted: boolean;
  /** The Help panel is showing. */
  helpOpen: boolean;
  /** The learner has changed the bench since the fault was set (or reset). */
  touched: boolean;
  solved: boolean;
  /** Help had been used when the lamp came back on. */
  solvedAssisted: boolean;
}

export function startAttempt<S = FaultSetup>(setup: S, id: number): FaultAttempt<S> {
  return { id, setup, assisted: false, helpOpen: false, touched: false, solved: false, solvedAssisted: false };
}

/** The bench a (re)started attempt shows. */
export function attemptBench(attempt: FaultAttempt): BenchState {
  return benchForFault(attempt.setup);
}

export function requestHelp<S>(attempt: FaultAttempt<S>): FaultAttempt<S> {
  if (attempt.solved) return attempt;
  return { ...attempt, assisted: true, helpOpen: true };
}

/** Put the fault back as it was dealt. Assisted stays assisted. */
export function resetAttempt<S>(attempt: FaultAttempt<S>): FaultAttempt<S> {
  if (attempt.solved) return attempt;
  return { ...attempt, touched: false };
}

/** Record one learner change to the bench. Once solved, the attempt stays solved. */
export function noteBenchChange(attempt: FaultAttempt, after: BenchState): FaultAttempt {
  return noteChange(attempt, isRestored(after));
}

/** Bench-agnostic core of noteBenchChange: `solved` is whether the bench now works. */
export function noteChange<S>(attempt: FaultAttempt<S>, solved: boolean): FaultAttempt<S> {
  if (attempt.solved) return attempt;
  return {
    ...attempt,
    touched: true,
    solved,
    solvedAssisted: solved ? attempt.assisted : false,
    helpOpen: solved ? false : attempt.helpOpen,
  };
}

export function hasUnaidedMastery<S>(attempt: FaultAttempt<S>): boolean {
  return attempt.solved && !attempt.assisted;
}

/** A compound fault (zero push and a gap) is the only check that tests both rules, so the only one that certifies. */
export function isMasteryCheck(setup: FaultSetup): boolean {
  return setup.variant === "compound";
}

/**
 * Unaided mastery for Instant Loop (Fable IL-E1): solved without Help on a compound fault. A single-fault practice
 * replay never certifies, whatever came before it.
 */
export function earnsUnaidedMastery(attempt: FaultAttempt): boolean {
  return hasUnaidedMastery(attempt) && isMasteryCheck(attempt.setup);
}

/**
 * The hint whose condition holds for the bench right now (each condition-bound hint only while it is true), or null
 * when the lamp is already restored.
 */
export function hintFor(bench: BenchState, copy: UnaidedCheckCopy = UNAIDED_CHECK_COPY): string | null {
  if (isRestored(bench)) return null;
  if (isLoopClosed(bench) && bench.push === 0) return copy.hintLoopClosedNoPush;
  if (bench.push > 0 && openClips(bench).length > 0) return copy.hintPushOnGapOpen;
  return copy.hintBothOpen;
}

/** The observation line while unsolved. Depends only on whether the learner has acted, never on what is wrong. */
export function neutralLine(attempt: FaultAttempt, copy: UnaidedCheckCopy = UNAIDED_CHECK_COPY): string {
  return attempt.touched ? copy.neutralAfterChange : copy.neutralInitial;
}

/**
 * The solved line names what the learner actually fixed: both rules only for a compound fault; a single-fault
 * practice replay says which one (Neon supplement group 2).
 */
export function solvedLine(attempt: FaultAttempt, copy: UnaidedCheckCopy = UNAIDED_CHECK_COPY): string | null {
  if (!attempt.solved) return null;
  const { variant } = attempt.setup;
  if (variant === "openReturn") {
    return attempt.solvedAssisted ? PRACTICE_SOLVED_COPY.gapAssisted : PRACTICE_SOLVED_COPY.gapUnaided;
  }
  if (variant === "zeroPush") {
    return attempt.solvedAssisted ? PRACTICE_SOLVED_COPY.pushAssisted : PRACTICE_SOLVED_COPY.pushUnaided;
  }
  return attempt.solvedAssisted ? copy.solvedAssisted : copy.solvedUnaided;
}
