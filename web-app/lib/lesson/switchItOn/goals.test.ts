import { describe, expect, it } from "vitest";
import {
  GUIDED_FAULT,
  UNAIDED_FAULT,
  applyBenchAction,
  benchForFault,
  makeBenchState,
  type BenchAction,
  type BenchState,
} from "./circuit";
import {
  needsReturnSideGap,
  partialFixToShow,
  pushThresholdNudge,
  startGoal,
  trackGoal,
  twoGapsNudge,
  type GoalProgress,
} from "./goals";
import type { BenchGoal } from "./script";

function run(goal: BenchGoal, start: BenchState, actions: BenchAction[]) {
  let bench = start;
  let progress: GoalProgress = startGoal(goal, bench);
  for (const action of actions) {
    const after = applyBenchAction(bench, action);
    progress = trackGoal(progress, bench, after, action);
    bench = after;
  }
  return { bench, progress };
}

describe("Card 1: switch on", () => {
  it("is done once the switch lights the lamp", () => {
    const start = makeBenchState({ switchClosed: false, push: 1 });
    expect(run("lampOn", start, []).progress.done).toBe(false);
    expect(run("lampOn", start, [{ type: "toggleSwitch" }]).progress.done).toBe(true);
  });
});

describe("Card 2: off, then on", () => {
  it("needs the switch off and then on again", () => {
    const start = makeBenchState({ switchClosed: true, push: 1 });
    expect(run("offThenOn", start, [{ type: "toggleSwitch" }]).progress.done).toBe(false);
    expect(run("offThenOn", start, [{ type: "toggleSwitch" }, { type: "toggleSwitch" }]).progress.done).toBe(true);
  });

  it("never counts an inherited off: the off has to be observed on this card (Astra P1)", () => {
    const start = makeBenchState({ switchClosed: false, push: 1 });
    expect(run("offThenOn", start, [{ type: "toggleSwitch" }]).progress.done).toBe(false);
    expect(
      run("offThenOn", start, [{ type: "toggleSwitch" }, { type: "toggleSwitch" }, { type: "toggleSwitch" }]).progress.done,
    ).toBe(true);
  });
});

describe("Card 3: push up and down", () => {
  const start = makeBenchState({ switchClosed: true, push: 0.5 });

  it("needs the push raised high and dropped to zero, in either order", () => {
    expect(run("pushHighAndZero", start, [{ type: "setPush", push: 1 }]).progress.done).toBe(false);
    expect(
      run("pushHighAndZero", start, [
        { type: "setPush", push: 1 },
        { type: "setPush", push: 0 },
      ]).progress.done,
    ).toBe(true);
    expect(
      run("pushHighAndZero", start, [
        { type: "setPush", push: 0 },
        { type: "setPush", push: 0.95 },
      ]).progress.done,
    ).toBe(true);
  });

  it("does not count push moves made with the loop open, where nothing can be seen", () => {
    const openStart = makeBenchState({ switchClosed: false, push: 0.5 });
    const { progress } = run("pushHighAndZero", openStart, [
      { type: "setPush", push: 1 },
      { type: "setPush", push: 0 },
    ]);
    expect(progress.done).toBe(false);
  });
});

describe("Card 5: two gaps", () => {
  const start = makeBenchState({ switchClosed: true, push: 1 });
  const openClose = (id: "batteryPlus" | "switchIn" | "lampIn" | "lampOut" | "batteryMinus"): BenchAction[] => [
    { type: "toggleClip", id },
    { type: "toggleClip", id },
  ];

  it("needs two different gaps opened and re-closed, one past the bulb", () => {
    expect(run("twoGaps", start, [...openClose("batteryPlus"), ...openClose("lampOut")]).progress.done).toBe(true);
    expect(run("twoGaps", start, [...openClose("batteryMinus"), ...openClose("switchIn")]).progress.done).toBe(true);
  });

  it("does not count the same gap twice", () => {
    expect(run("twoGaps", start, [...openClose("lampOut"), ...openClose("lampOut")]).progress.done).toBe(false);
  });

  it("nudges toward the return side after two supply-side gaps", () => {
    const { progress } = run("twoGaps", start, [...openClose("batteryPlus"), ...openClose("lampIn")]);
    expect(progress.done).toBe(false);
    expect(needsReturnSideGap(progress)).toBe(true);
    const after = run("twoGaps", start, [
      ...openClose("batteryPlus"),
      ...openClose("lampIn"),
      ...openClose("batteryMinus"),
    ]);
    expect(after.progress.done).toBe(true);
  });

  it("Leo's state-dependent nudge: try the return side, then close the clip, never a false line", () => {
    const supplyDone = [...openClose("batteryPlus"), ...openClose("lampIn")];
    const a = run("twoGaps", start, supplyDone);
    expect(twoGapsNudge(a.progress, a.bench)).toBe("tryReturn");
    // The reviewer's case: the return clip is open now, so "try a gap past the bulb" would be stale.
    const b = run("twoGaps", start, [...supplyDone, { type: "toggleClip", id: "lampOut" }]);
    expect(b.progress.done).toBe(false);
    expect(twoGapsNudge(b.progress, b.bench)).toBe("closeToRestore");
    const c = run("twoGaps", start, [...supplyDone, ...openClose("lampOut")]);
    expect(c.progress.done).toBe(true);
    expect(twoGapsNudge(c.progress, c.bench)).toBeNull();
  });

  it("asks to close the clip whenever re-closing the only gap would finish the card", () => {
    const one = run("twoGaps", start, [...openClose("lampOut"), { type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(one.progress, one.bench)).toBe("closeToRestore");
    const first = run("twoGaps", start, [{ type: "toggleClip", id: "lampOut" }]);
    expect(twoGapsNudge(first.progress, first.bench)).toBeNull();
    const two = run("twoGaps", start, [{ type: "toggleClip", id: "lampOut" }, { type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(two.progress, two.bench)).toBeNull();
  });

  it("waits until every gap is closed again", () => {
    const { progress } = run("twoGaps", start, [
      ...openClose("batteryPlus"),
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(progress.done).toBe(false);
  });
});

describe("Card 6: guided fault", () => {
  const start = benchForFault(GUIDED_FAULT);

  it("offers the battery line when the battery is checked at full push", () => {
    const { progress } = run("restore", start, [{ type: "inspectBattery" }]);
    expect(progress.done).toBe(false);
    expect(progress.lastWrong).toBe("battery");
    expect(progress.wrongCount).toBe(1);
  });

  it("offers the switch line only while the switch is closed", () => {
    const off = run("restore", start, [{ type: "toggleSwitch" }]);
    expect(off.progress.lastWrong).toBeNull();
    const onAgain = run("restore", start, [{ type: "toggleSwitch" }, { type: "toggleSwitch" }]);
    expect(onAgain.progress.lastWrong).toBe("switchOnly");
  });

  it("drops the battery line once the push is no longer full", () => {
    const { progress } = run("restore", start, [{ type: "inspectBattery" }, { type: "setPush", push: 0.5 }]);
    expect(progress.lastWrong).toBeNull();
  });

  it("is done when the return wire is clipped back with the switch on and push active", () => {
    const fixed = run("restore", start, [{ type: "inspectBattery" }, { type: "setClip", id: "lampOut", on: true }]);
    expect(fixed.progress.done).toBe(true);

    const switchedOff = run("restore", start, [
      { type: "toggleSwitch" },
      { type: "setClip", id: "lampOut", on: true },
    ]);
    expect(switchedOff.progress.done).toBe(false);
  });
});

describe("Card 7: unaided compound fault", () => {
  const start = benchForFault(UNAIDED_FAULT);

  it("shows nothing before the learner acts", () => {
    const progress = startGoal("restore", start);
    expect(partialFixToShow(progress, start)).toBeNull();
  });

  it("names the half still open after a partial fix", () => {
    const clipOnly = run("restore", start, [{ type: "setClip", id: "lampIn", on: true }]);
    expect(partialFixToShow(clipOnly.progress, clipOnly.bench)).toBe("loopClosedNoPush");
    const pushOnly = run("restore", start, [{ type: "setPush", push: 0.7 }]);
    expect(partialFixToShow(pushOnly.progress, pushOnly.bench)).toBe("pushOnGapOpen");
  });

  it("is done only when both halves are fixed", () => {
    const both = run("restore", start, [
      { type: "setPush", push: 0.7 },
      { type: "setClip", id: "lampIn", on: true },
    ]);
    expect(both.progress.done).toBe(true);
    expect(partialFixToShow(both.progress, both.bench)).toBeNull();
  });
});

describe("Card 3 threshold nudges (Neon supplement group 6)", () => {
  const start = makeBenchState({ switchClosed: true, push: 0.5 });
  it("shows nothing before the learner acts, then only the cue whose condition holds", () => {
    expect(pushThresholdNudge(startGoal("pushHighAndZero", start), start)).toBeNull();
    const zero = run("pushHighAndZero", start, [{ type: "setPush", push: 0 }]);
    expect(pushThresholdNudge(zero.progress, zero.bench)).toBe("needHigh");
    const high = run("pushHighAndZero", start, [{ type: "setPush", push: 0.95 }]);
    expect(pushThresholdNudge(high.progress, high.bench)).toBe("needZero");
    const off = run("pushHighAndZero", start, [{ type: "toggleSwitch" }]);
    expect(pushThresholdNudge(off.progress, off.bench)).toBe("closedFirst");
    const wander = run("pushHighAndZero", start, [
      { type: "setPush", push: 0.6 },
      { type: "setPush", push: 0.4 },
    ]);
    expect(pushThresholdNudge(wander.progress, wander.bench)).toBeNull();
    const more = run("pushHighAndZero", wander.bench, [
      { type: "setPush", push: 0.6 },
      { type: "setPush", push: 0.4 },
      { type: "setPush", push: 0.7 },
    ]);
    expect(pushThresholdNudge(more.progress, more.bench)).toBe("bothThresholds");
    const done = run("pushHighAndZero", start, [{ type: "setPush", push: 1 }, { type: "setPush", push: 0 }]);
    expect(done.progress.done).toBe(true);
    expect(pushThresholdNudge(done.progress, done.bench)).toBeNull();
  });

  it("an open switch never counts a threshold", () => {
    const off = makeBenchState({ switchClosed: false, push: 0.5 });
    const r = run("pushHighAndZero", off, [{ type: "setPush", push: 1 }, { type: "setPush", push: 0 }]);
    expect(r.progress.done).toBe(false);
  });

  it("marks the low-push caveat relevant once a dim glow shows", () => {
    expect(run("pushHighAndZero", start, [{ type: "setPush", push: 1 }]).progress.sawLowGlow).toBe(false);
    expect(run("pushHighAndZero", start, [{ type: "setPush", push: 0.05 }]).progress.sawLowGlow).toBe(true);
  });
});

describe("Card 5 powered cycles (Astra P1, Darren 3A)", () => {
  const lit = makeBenchState({ switchClosed: true, push: 1 });
  it("counts two separate lit, off, lit cycles with one on the other side of the lamp", () => {
    const r = run("twoGaps", lit, [
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(r.progress.done).toBe(true);
  });

  it("zero push: opening and closing two gaps proves nothing and asks to light the lamp first", () => {
    const dark = makeBenchState({ switchClosed: true, push: 0 });
    const r = run("twoGaps", dark, [
      { type: "toggleClip", id: "batteryPlus" },
      { type: "toggleClip", id: "batteryPlus" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(r.progress.done).toBe(false);
    expect(twoGapsNudge(r.progress, r.bench)).toBe("litFirst");
    const fixed = run("twoGaps", r.bench, [{ type: "setPush", push: 1 }]);
    expect(twoGapsNudge({ ...r.progress, ...fixed.progress, unlitOpen: r.progress.unlitOpen }, fixed.bench)).not.toBe(
      "litFirst",
    );
  });

  it("switch off: the same, and the nudge clears once the switch is back on", () => {
    const off = makeBenchState({ switchClosed: false, push: 1 });
    const r = run("twoGaps", off, [{ type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(r.progress, r.bench)).toBe("litFirst");
    const on = applyBenchAction(r.bench, { type: "toggleSwitch" });
    expect(twoGapsNudge(trackGoal(r.progress, r.bench, on, { type: "toggleSwitch" }), on)).toBeNull();
  });

  it("two gaps open at once do not count as two separate interruptions", () => {
    const r = run("twoGaps", lit, [
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(r.progress.done).toBe(false);
    expect(r.progress.reclosed).toEqual([]);
  });

  it("closeToRestore shows only when closing that clip would relight the lamp", () => {
    const r = run("twoGaps", lit, [
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "switchIn" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(twoGapsNudge(r.progress, r.bench)).toBe("closeToRestore");
    const noPush = applyBenchAction(r.bench, { type: "setPush", push: 0 });
    expect(twoGapsNudge(r.progress, noPush)).toBeNull();
  });
});

describe("Card 6 guided lines follow the bench as it is now", () => {
  const guided = benchForFault(GUIDED_FAULT);
  it("wrongBattery only at full push with zero current", () => {
    const r = run("restore", guided, [{ type: "inspectBattery" }]);
    expect(r.progress.lastWrong).toBe("battery");
    const lower = run("restore", r.bench, [{ type: "setPush", push: 0.9 }]);
    expect(trackGoal(r.progress, r.bench, lower.bench, { type: "setPush", push: 0.9 }).lastWrong).toBeNull();
  });

  it("Astra repro: zero push, return restored, switch off and on: no break line, since no break exists", () => {
    const r = run("restore", guided, [
      { type: "setPush", push: 0 },
      { type: "setClip", id: "lampOut", on: true },
      { type: "toggleSwitch" },
      { type: "toggleSwitch" },
    ]);
    expect(r.progress.done).toBe(false);
    expect(r.progress.lastWrong).toBeNull();
  });

  it("switch off with the clip restored: inspecting the full battery says nothing about a break", () => {
    const r = run("restore", guided, [{ type: "toggleSwitch" }, { type: "setClip", id: "lampOut", on: true }, { type: "inspectBattery" }]);
    expect(r.progress.lastWrong).toBeNull();
  });
});
