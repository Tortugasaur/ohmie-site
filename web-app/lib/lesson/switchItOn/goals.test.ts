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
  partialFixToShow,
  pushThresholdNudge,
  startGoal,
  trackGoal,
  sideCycles,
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

  it("needs one powered cycle on each side of the bulb, in either order (msg_aa64cf4ba68d)", () => {
    expect(run("twoGaps", start, [...openClose("batteryPlus"), ...openClose("lampOut")]).progress.done).toBe(true);
    expect(run("twoGaps", start, [...openClose("batteryMinus"), ...openClose("switchIn")]).progress.done).toBe(true);
  });

  it("never finishes with two clips on the same side, or the same clip twice", () => {
    const minusOnly = run("twoGaps", start, [...openClose("lampOut"), ...openClose("batteryMinus")]);
    expect(minusOnly.progress.done).toBe(false);
    expect(sideCycles(minusOnly.progress)).toEqual({ plus: false, minus: true });
    expect(run("twoGaps", start, [...openClose("batteryPlus"), ...openClose("lampIn")]).progress.done).toBe(false);
    expect(run("twoGaps", start, [...openClose("lampOut"), ...openClose("lampOut")]).progress.done).toBe(false);
    expect(
      run("twoGaps", start, [...openClose("lampOut"), ...openClose("batteryMinus"), ...openClose("switchIn")]).progress.done,
    ).toBe(true);
  });

  it("overlapping gaps count for neither side and ask for one clip at a time", () => {
    const both = run("twoGaps", start, [
      { type: "toggleClip", id: "lampIn" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(twoGapsNudge(both.progress, both.bench)).toBe("recloseMany");
    const reclosed = run("twoGaps", both.bench, [
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "lampIn" },
    ]);
    const all = run("twoGaps", start, [
      { type: "toggleClip", id: "lampIn" },
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "lampOut" },
      { type: "toggleClip", id: "lampIn" },
    ]);
    expect(reclosed.bench.clips.lampIn && reclosed.bench.clips.lampOut).toBe(true);
    expect(all.progress.reclosed).toEqual([]);
    expect(all.progress.done).toBe(false);
  });

  it("names the counted side and the side still needed, then closes the clip, never a stale line", () => {
    const plusFirst = run("twoGaps", start, openClose("batteryPlus"));
    expect(twoGapsNudge(plusFirst.progress, plusFirst.bench)).toBe("countedPlus");
    const minusFirst = run("twoGaps", start, openClose("batteryMinus"));
    expect(twoGapsNudge(minusFirst.progress, minusFirst.bench)).toBe("countedMinus");
    // Another clip on the counted side cannot finish the card: close it, and the plus side stays counted.
    const sameSide = run("twoGaps", start, [...openClose("batteryPlus"), { type: "toggleClip", id: "lampIn" }]);
    expect(twoGapsNudge(sameSide.progress, sameSide.bench)).toBe("recloseOneKeepPlus");
    const b = run("twoGaps", start, [...openClose("batteryPlus"), { type: "toggleClip", id: "lampOut" }]);
    expect(b.progress.done).toBe(false);
    expect(twoGapsNudge(b.progress, b.bench)).toBe("closeToRestore");
    const c = run("twoGaps", start, [...openClose("batteryPlus"), ...openClose("lampOut")]);
    expect(c.progress.done).toBe(true);
    expect(twoGapsNudge(c.progress, c.bench)).toBeNull();
  });

  it("asks to close the clip whenever re-closing the only gap would finish the card", () => {
    const one = run("twoGaps", start, [...openClose("lampOut"), { type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(one.progress, one.bench)).toBe("closeToRestore");
    const first = run("twoGaps", start, [{ type: "toggleClip", id: "lampOut" }]);
    expect(twoGapsNudge(first.progress, first.bench)).toBe("closeToRestore");
    const two = run("twoGaps", start, [{ type: "toggleClip", id: "lampOut" }, { type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(two.progress, two.bench)).toBe("recloseMany");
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

  it("counts a threshold set with the switch off once the switch closes on it (Fable E3)", () => {
    const off = makeBenchState({ switchClosed: false, push: 0.5 });
    const high = run("pushHighAndZero", off, [{ type: "setPush", push: 1 }, { type: "toggleSwitch" }]);
    expect(high.progress.sawHighPush).toBe(true);
    expect(high.progress.sawZeroPush).toBe(false);
    expect(pushThresholdNudge(high.progress, high.bench)).toBe("needZero");
    const zero = run("pushHighAndZero", off, [{ type: "setPush", push: 0 }, { type: "toggleSwitch" }]);
    expect(zero.progress.sawZeroPush).toBe(true);
    expect(zero.progress.sawHighPush).toBe(false);
    expect(pushThresholdNudge(zero.progress, zero.bench)).toBe("needHigh");
    // Both orders finish: one threshold seen live, the other set while off and seen on closing.
    const both = run("pushHighAndZero", off, [
      { type: "setPush", push: 0 },
      { type: "toggleSwitch" },
      { type: "toggleSwitch" },
      { type: "setPush", push: 1 },
      { type: "toggleSwitch" },
    ]);
    expect(both.progress.done).toBe(true);
    expect(pushThresholdNudge(both.progress, both.bench)).toBeNull();
    const liveThenOff = run("pushHighAndZero", start, [
      { type: "setPush", push: 1 },
      { type: "toggleSwitch" },
      { type: "setPush", push: 0 },
      { type: "toggleSwitch" },
    ]);
    expect(liveThenOff.progress.done).toBe(true);
  });

  it("closing the switch counts neither threshold before the learner has moved the push on this card", () => {
    const offHigh = makeBenchState({ switchClosed: false, push: 1 });
    const r = run("pushHighAndZero", offHigh, [{ type: "toggleSwitch" }]);
    expect(r.progress.sawHighPush).toBe(false);
    expect(pushThresholdNudge(r.progress, r.bench)).toBeNull();
    const mid = run("pushHighAndZero", makeBenchState({ switchClosed: false, push: 0.5 }), [
      { type: "setPush", push: 0.5 + 0.2 },
      { type: "toggleSwitch" },
    ]);
    expect(mid.progress.sawHighPush || mid.progress.sawZeroPush).toBe(false);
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
    // The clip opened on a dark lamp is a loose clip, not a test: close it first.
    expect(twoGapsNudge(r.progress, r.bench)).toBe("recloseOne");
    const pushed = applyBenchAction(r.bench, { type: "setPush", push: 1 });
    const fixed = trackGoal(r.progress, r.bench, pushed, { type: "setPush", push: 1 });
    expect(twoGapsNudge(fixed, pushed)).toBe("recloseOne");
    const closed = run("twoGaps", makeBenchState({ switchClosed: true, push: 0 }), []);
    expect(twoGapsNudge(closed.progress, closed.bench)).toBe("litFirst");
  });

  it("switch off: a clip opened on the dark lamp stays a loose clip until it is closed", () => {
    const off = makeBenchState({ switchClosed: false, push: 1 });
    const r = run("twoGaps", off, [{ type: "toggleClip", id: "switchIn" }]);
    expect(twoGapsNudge(r.progress, r.bench)).toBe("recloseOne");
    const on = applyBenchAction(r.bench, { type: "toggleSwitch" });
    const onProgress = trackGoal(r.progress, r.bench, on, { type: "toggleSwitch" });
    expect(twoGapsNudge(onProgress, on)).toBe("recloseOne");
    const closed = applyBenchAction(on, { type: "toggleClip", id: "switchIn" });
    expect(twoGapsNudge(trackGoal(onProgress, on, closed, { type: "toggleClip", id: "switchIn" }), closed)).toBeNull();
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
    // Not closeToRestore: reclosing cannot relight at zero push. The plus side stays counted.
    expect(twoGapsNudge(r.progress, noPush)).toBe("recloseOneKeepPlus");
  });
});

describe("Card 5 recovery nudges (Leo P2 Finding 1)", () => {
  const lit = makeBenchState({ switchClosed: true, push: 1 });
  const nudgeAfter = (start: BenchState, actions: BenchAction[]) => {
    const r = run("twoGaps", start, actions);
    return twoGapsNudge(r.progress, r.bench);
  };
  const cycle = (id: "batteryPlus" | "lampIn" | "lampOut" | "batteryMinus"): BenchAction[] => [
    { type: "toggleClip", id },
    { type: "toggleClip", id },
  ];
  const open = (id: "batteryPlus" | "switchIn" | "lampIn" | "lampOut" | "batteryMinus"): BenchAction => ({ type: "toggleClip", id });

  it("two or more clips open: close all, keeping a counted side", () => {
    expect(nudgeAfter(lit, [open("lampIn"), open("lampOut")])).toBe("recloseMany");
    expect(nudgeAfter(lit, [...cycle("batteryPlus"), open("lampIn"), open("lampOut")])).toBe("recloseManyKeepPlus");
    expect(nudgeAfter(lit, [...cycle("batteryMinus"), open("lampIn"), open("lampOut")])).toBe("recloseManyKeepMinus");
  });

  it("one clip open: close to restore only for a valid powered test of an uncounted side", () => {
    expect(nudgeAfter(lit, [open("lampIn")])).toBe("closeToRestore");
    expect(nudgeAfter(lit, [...cycle("batteryPlus"), open("lampOut")])).toBe("closeToRestore");
    // Same-side retry: the counted side stays counted.
    expect(nudgeAfter(lit, [...cycle("batteryPlus"), open("lampIn")])).toBe("recloseOneKeepPlus");
    expect(nudgeAfter(lit, [...cycle("batteryMinus"), open("lampOut")])).toBe("recloseOneKeepMinus");
    // Unpowered after opening: the switch turned off or the push dropped to 0%.
    expect(nudgeAfter(lit, [open("lampIn"), { type: "toggleSwitch" }])).toBe("recloseOne");
    expect(nudgeAfter(lit, [...cycle("batteryPlus"), open("lampOut"), { type: "setPush", push: 0 }])).toBe(
      "recloseOneKeepPlus",
    );
    // Opened on a dark lamp.
    expect(nudgeAfter(makeBenchState({ switchClosed: true, push: 0 }), [open("lampIn")])).toBe("recloseOne");
  });

  it("cleared overlap: the clip still open is loose, then the card starts clean", () => {
    const overlap = [open("lampIn"), open("lampOut"), open("lampOut")];
    expect(nudgeAfter(lit, overlap)).toBe("recloseOne");
    expect(nudgeAfter(lit, [...cycle("batteryMinus"), ...overlap])).toBe("recloseOneKeepMinus");
    const cleared = run("twoGaps", lit, [...overlap, open("lampIn")]);
    expect(twoGapsNudge(cleared.progress, cleared.bench)).toBeNull();
    expect(sideCycles(cleared.progress)).toEqual({ plus: false, minus: false });
    const recovered = run("twoGaps", cleared.bench, [...cycle("lampIn"), ...cycle("lampOut")]);
    expect(recovered.progress.done).toBe(true);
  });

  it("every clip on and the lamp dark: light it first, naming the side still needed", () => {
    expect(nudgeAfter(lit, [{ type: "toggleSwitch" }])).toBe("litFirst");
    expect(nudgeAfter(lit, [{ type: "setPush", push: 0 }])).toBe("litFirst");
    expect(nudgeAfter(lit, [...cycle("batteryPlus"), { type: "toggleSwitch" }])).toBe("litBeforeMinus");
    expect(nudgeAfter(lit, [...cycle("batteryMinus"), { type: "setPush", push: 0 }])).toBe("litBeforePlus");
  });

  it("every clip on and the lamp lit: the counted line, or nothing before any count", () => {
    expect(nudgeAfter(lit, [])).toBeNull();
    expect(nudgeAfter(lit, cycle("lampIn"))).toBe("countedPlus");
    expect(nudgeAfter(lit, cycle("lampOut"))).toBe("countedMinus");
    // Low push still lights the lamp and still counts.
    const low = makeBenchState({ switchClosed: true, push: 0.05 });
    const done = run("twoGaps", low, [...cycle("lampOut"), ...cycle("batteryPlus")]);
    expect(done.progress.done).toBe(true);
    expect(twoGapsNudge(done.progress, done.bench)).toBeNull();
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
