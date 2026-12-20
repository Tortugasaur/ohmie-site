import { describe, expect, it } from "vitest";
import {
  FAULT_VARIANTS,
  UNAIDED_FAULT,
  applyBenchAction,
  benchForFault,
  dealReplayFault,
  makeBenchState,
  type BenchAction,
  type BenchState,
  type FaultSetup,
} from "./circuit";
import {
  HINT_GENERAL,
  attemptBench,
  hasUnaidedMastery,
  hintFor,
  neutralLine,
  noteBenchChange,
  requestHelp,
  resetAttempt,
  solvedLine,
  startAttempt,
  type FaultAttempt,
} from "./attempt";
import { UNAIDED_CHECK_COPY, wordCount } from "./script";

function play(attempt: FaultAttempt, bench: BenchState, actions: BenchAction[]) {
  let a = attempt;
  let b = bench;
  for (const action of actions) {
    b = applyBenchAction(b, action);
    a = noteBenchChange(a, b);
  }
  return { attempt: a, bench: b };
}

const FIX_CARD7: BenchAction[] = [
  { type: "setPush", push: 0.6 },
  { type: "setClip", id: "lampIn", on: true },
];

describe("neutral unaided lines", () => {
  it("say the same thing for every fault, so they never point at the cause", () => {
    const lines = new Set<string>();
    for (const variant of FAULT_VARIANTS) {
      for (const layout of ["a", "b"] as const) {
        const setup: FaultSetup = {
          variant,
          layout,
          openClip: variant === "zeroPush" ? null : variant === "compound" ? "switchIn" : "lampOut",
        };
        lines.add(neutralLine(startAttempt(setup, 1)));
      }
    }
    expect([...lines]).toEqual([UNAIDED_CHECK_COPY.neutralInitial]);
  });

  it("switch to the after-change line once the learner acts, whatever they changed", () => {
    const start = startAttempt(UNAIDED_FAULT, 1);
    const bench = attemptBench(start);
    for (const action of [
      { type: "toggleSwitch" },
      { type: "setPush", push: 0.4 },
      { type: "setClip", id: "lampIn", on: true },
      { type: "setClip", id: "batteryMinus", on: false },
    ] as BenchAction[]) {
      const { attempt } = play(start, bench, [action]);
      expect(neutralLine(attempt)).toBe(UNAIDED_CHECK_COPY.neutralAfterChange);
    }
  });

  it("never name a part, a gap or the battery", () => {
    for (const line of [UNAIDED_CHECK_COPY.neutralInitial, UNAIDED_CHECK_COPY.neutralAfterChange]) {
      expect(line).not.toMatch(/clip|gap|battery|push|switch|return|supply|loop/i);
    }
  });
});

describe("Help", () => {
  it("shows nothing until pressed, and pressing it marks the attempt assisted", () => {
    const start = startAttempt(UNAIDED_FAULT, 1);
    expect(start.assisted).toBe(false);
    expect(start.helpOpen).toBe(false);
    const helped = requestHelp(start);
    expect(helped.assisted).toBe(true);
    expect(helped.helpOpen).toBe(true);
  });

  it("gives the general cue while both Card 7 faults are open", () => {
    const bench = benchForFault(UNAIDED_FAULT);
    expect(bench.push).toBe(0);
    expect(bench.clips.lampIn).toBe(false);
    expect(hintFor(bench)).toBe(HINT_GENERAL);
    expect(HINT_GENERAL).not.toMatch(/fixed|still|already/i);
    expect(wordCount(HINT_GENERAL)).toBeLessThanOrEqual(30);
  });

  it("switches to the hint whose condition holds after each half of the fix", () => {
    const bench = benchForFault(UNAIDED_FAULT);
    const gapClosed = applyBenchAction(bench, { type: "setClip", id: "lampIn", on: true });
    expect(hintFor(gapClosed)).toBe(UNAIDED_CHECK_COPY.hintLoopClosedNoPush);
    const pushOn = applyBenchAction(bench, { type: "setPush", push: 0.5 });
    expect(hintFor(pushOn)).toBe(UNAIDED_CHECK_COPY.hintPushOnGapOpen);
  });

  it("covers the single-fault replay variants with their own hint", () => {
    expect(hintFor(benchForFault({ variant: "zeroPush", layout: "a", openClip: null }))).toBe(
      UNAIDED_CHECK_COPY.hintLoopClosedNoPush,
    );
    expect(hintFor(benchForFault({ variant: "openReturn", layout: "b", openClip: "batteryMinus" }))).toBe(
      UNAIDED_CHECK_COPY.hintPushOnGapOpen,
    );
  });

  it("falls back to the general cue when only the switch is open", () => {
    const bench = makeBenchState({ switchClosed: false, push: 1 });
    expect(hintFor(bench)).toBe(HINT_GENERAL);
  });

  it("has nothing to say once the lamp is restored", () => {
    expect(hintFor(makeBenchState({ switchClosed: true, push: 1 }))).toBeNull();
  });
});

describe("assisted is sticky for the attempt", () => {
  it("survives a reset and later changes", () => {
    let attempt = requestHelp(startAttempt(UNAIDED_FAULT, 3));
    attempt = resetAttempt(attempt);
    expect(attempt.assisted).toBe(true);
    expect(attempt.touched).toBe(false);
    const { attempt: solved } = play(attempt, attemptBench(attempt), FIX_CARD7);
    expect(solved.solved).toBe(true);
    expect(solved.solvedAssisted).toBe(true);
    expect(hasUnaidedMastery(solved)).toBe(false);
    expect(solvedLine(solved)).toBe(UNAIDED_CHECK_COPY.solvedAssisted);
  });

  it("only a fresh attempt clears it", () => {
    const fresh = startAttempt(dealReplayFault("compound", () => 0.1), 4);
    expect(fresh.assisted).toBe(false);
  });
});

describe("solving", () => {
  it("an unhelped fix is unaided mastery", () => {
    const start = startAttempt(UNAIDED_FAULT, 1);
    const half = play(start, attemptBench(start), [FIX_CARD7[0]]);
    expect(half.attempt.solved).toBe(false);
    const done = play(half.attempt, half.bench, [FIX_CARD7[1]]);
    expect(done.attempt.solved).toBe(true);
    expect(hasUnaidedMastery(done.attempt)).toBe(true);
    expect(solvedLine(done.attempt)).toBe(UNAIDED_CHECK_COPY.solvedUnaided);
  });

  it("stays solved, and Help after solving changes nothing", () => {
    const start = startAttempt(UNAIDED_FAULT, 1);
    const done = play(start, attemptBench(start), FIX_CARD7);
    const after = play(done.attempt, done.bench, [{ type: "toggleSwitch" }]);
    expect(after.attempt.solved).toBe(true);
    expect(requestHelp(after.attempt).assisted).toBe(false);
  });

  it("every replay deal is solvable from its starting bench", () => {
    let previous: FaultSetup["variant"] | null = null;
    const seq = [0.05, 0.7, 0.4, 0.9, 0.2, 0.55, 0.8, 0.3, 0.65, 0.1];
    let i = 0;
    const rand = () => seq[i++ % seq.length];
    for (let n = 0; n < 12; n += 1) {
      const setup = dealReplayFault(previous, rand);
      expect(setup.variant).not.toBe(previous);
      previous = setup.variant;
      const start = startAttempt(setup, n);
      const actions: BenchAction[] = [{ type: "setPush", push: 1 }];
      if (setup.openClip) actions.push({ type: "setClip", id: setup.openClip, on: true });
      const { attempt } = play(start, attemptBench(start), actions);
      expect(attempt.solved).toBe(true);
    }
  });
});
