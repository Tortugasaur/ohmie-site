import { describe, expect, it } from "vitest";
import { L5 } from "./contract";
import {
  ALL_HOLES,
  hazard,
  cutoff,
  flipHazard,
  wiringFault,
  faultBanner,
  instructionKeys,
  s2TextKey,
  s3TextKey,
  ASSISTED_XP,
  BENCH_BOARD,
  type Action,
  type Board,
  type Lesson,
  type VariantId,
  UNAIDED_XP,
  VARIANTS,
  VARIANT_IDS,
  boardLit,
  canAdvance,
  changeLine,
  powerFeedAt,
  s2Prompt,
  clipStateLabel,
  holeLabel,
  holeTileLabel,
  ledOrientationLabel,
  legLabel,
  legPlaceLabel,
  fillLine,
  SWITCH_NAME,
  END_IDS,
  LEAD_IDS,
  controls,
  depthOpen,
  earliestFailing,
  earnsUnaidedMastery,
  evaluate,
  goodBoard,
  isLit,
  learningMeasures,
  netOf,
  occupied,
  roundBoard,
  s2FeedbackKey,
  s2LineKey,
  s4Diagnosis,
  s4LineKey,
  s4View,
  diagnose,
  parseHole,
  s5Hint,
  s5EntryText,
  s5Prompt,
  s5ObservationKey,
  s5Result,
  screenDone,
  sessionXp,
  startLesson,
  statusPill,
  step,
  variantBoard,
  withFaults,
} from "./lesson";

const at = (r: number) => () => r;
const run = (state: Lesson, actions: Action[], random: () => number = at(0)) => actions.reduce((s, a) => step(s, a, random), state);

const S1: Action[] = [{ type: "toggleSwitch" }, { type: "inspect" }, { type: "continue" }];
const S2: Action[] = [
  { type: "pickPredict", index: 2 },
  { type: "advance" },
  { type: "pickWhy", index: 1 },
  { type: "advance" },
  { type: "flipLed" },
  { type: "moveEnd", end: "jmpA", hole: "c6" },
  { type: "advance" },
  { type: "reconcile", index: 0 },
  { type: "continue" },
];
const S3: Action[] = [{ type: "checkNext" }, { type: "checkNext" }, { type: "checkNext" }, { type: "checkNext" }, { type: "continue" }];
const S4: Action[] = [
  { type: "profCheck", instant: true },
  { type: "profCheck", instant: true },
  { type: "toggleClip", lead: "plus" },
  { type: "advance" },
  { type: "moveEnd", end: "jmpA", hole: "c6" },
  { type: "advance" },
  { type: "flipLed" },
  { type: "continue" },
];
/** The two repairs of each layout, as the canonical fix. */
const FIX: Record<VariantId, [Action, Action]> = {
  A: [{ type: "toggleClip", lead: "plus" }, { type: "flipLed" }],
  B: [{ type: "moveEnd", end: "jmpA", hole: "h5" }, { type: "flipLed" }],
  C: [{ type: "toggleClip", lead: "minus" }, { type: "moveEnd", end: "ledB", hole: "e4" }],
  D: [{ type: "moveEnd", end: "resB", hole: "h7" }, { type: "flipLed" }],
};
const R: Record<VariantId, number> = { A: 0, B: 0.25, C: 0.5, D: 0.75 };

const toS2 = () => run(startLesson(), S1);
const toS3 = () => run(toS2(), S2);
const toS4 = () => run(toS3(), S3);
/** Screen 5 with the given layout as the first beacon. */
const toS5 = (variant: VariantId = "A", from: Lesson = startLesson()) => run(run(from, [...S1, ...S2, ...S3]), S4, at(R[variant]));
const variantOf = (s: Lesson) => s.attempt!.variant;
const solve = (s: Lesson) => run(s, FIX[variantOf(s)]);

describe("the board is graded from its nets", () => {
  it("rails stay separate from strips, and the trench splits each row", () => {
    expect(netOf("a3")).toBe(netOf("e3"));
    expect(netOf("e3")).not.toBe(netOf("f3"));
    expect(netOf("a3")).not.toBe(netOf("a4"));
    expect(netOf("L+1")).toBe(netOf("L+9"));
    expect(new Set(["L+3", "L-3", "R+3", "R-3", "a3", "f3"].map(netOf)).size).toBe(6);
    expect(ALL_HOLES).toHaveLength(140);
  });

  it("the built beacon lights on either side and at any row", () => {
    for (const side of ["L", "R"] as const) for (const top of [1, 2, 4, 7, 8]) expect(evaluate(goodBoard(side, top))).toBe("lit");
  });

  it("lights in either series order (LED before the resistor)", () => {
    const b: Board = { ...BENCH_BOARD, ends: { resA: "c8", resB: "L-8", ledA: "a4", ledB: "a8", jmpA: "L+4", jmpB: "b4" } };
    expect(evaluate(b)).toBe("lit");
  });

  it("every single fault is dark", () => {
    expect(evaluate({ ...BENCH_BOARD, switchOn: false })).toBe("off");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "clip", lead: "plus" }]))).toBe("open");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "clip", lead: "minus" }]))).toBe("open");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "led" }]))).toBe("reversed");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "jmpA", hole: "c7" }]))).toBe("open");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "ledB", hole: "f6" }]))).toBe("open");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "resB", hole: "c3" }]))).toBe("open");
  });

  it("a bypassed resistor or a forward LED across the rails trips the cutoff and never lights", () => {
    // Resistor leg moved onto the plus rail: both legs on one net, LED straight across the cells.
    const noResistor = withFaults(BENCH_BOARD, [{ type: "move", end: "ledA", hole: "L+2" }]);
    expect(evaluate(noResistor)).toBe("unprotected");
    const bothLegsOneNet = withFaults(BENCH_BOARD, [{ type: "move", end: "resB", hole: "L+2" }, { type: "move", end: "ledA", hole: "L+3" }]);
    expect(evaluate(bothLegsOneNet)).toBe("unprotected");
    expect(statusPill({ ...startLesson(), screen: "s4", board: noResistor })).toBe(L5["l5.status.cutoffTripped"]);
  });

  it("a rail short trips the cutoff; both LED legs in one strip is dark with no cutoff", () => {
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "jmpA", hole: "L+1" }]))).toBe("shorted");
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "ledB", hole: "d4" }]))).toBe("bypassed");
    // Jumper straight from the resistor's strip to the minus rail: a closed loop with the LED left out.
    expect(evaluate(withFaults(BENCH_BOARD, [{ type: "move", end: "jmpA", hole: "a4" }]))).toBe("bypassed");
  });

  it("the switch off judges nothing: a shorted board is off, not cut off", () => {
    expect(evaluate({ ...withFaults(BENCH_BOARD, [{ type: "move", end: "jmpA", hole: "L+1" }]), switchOn: false })).toBe("off");
  });

  it("the earliest failing checkpoint follows the order switch, insulation, row, LED", () => {
    const all = withFaults(goodBoard("L", 4), [{ type: "clip", lead: "minus" }, { type: "move", end: "jmpA", hole: "c7" }, { type: "led" }]);
    expect(earliestFailing({ ...all, switchOn: false })).toBe("switch");
    expect(earliestFailing(all)).toBe("insulation");
    const copper = { ...all, clips: { plus: "copper", minus: "copper" } as const };
    expect(earliestFailing(copper)).toBe("row");
    expect(earliestFailing({ ...copper, ends: { ...copper.ends, jmpA: "c6" } })).toBe("led");
    expect(earliestFailing(BENCH_BOARD)).toBeNull();
  });
});

describe("the four Screen 5 layouts", () => {
  it("are the contract's pairs: rail side, rows and both faults", () => {
    expect(VARIANTS.A).toMatchObject({ side: "L", top: 6 });
    expect(VARIANTS.B).toMatchObject({ side: "R", top: 3 });
    expect(VARIANTS.C).toMatchObject({ side: "L", top: 2 });
    expect(VARIANTS.D).toMatchObject({ side: "R", top: 7 });
    expect(variantBoard("A").clips.plus).toBe("plastic");
    expect(variantBoard("A").ledFlipped).toBe(true);
    expect(variantBoard("B").ends.jmpA).toBe("h6");
    expect(variantBoard("C").clips.minus).toBe("plastic");
    expect(variantBoard("C").ends.ledB).toBe("f4");
    expect(variantBoard("D").ends.resB).toBe("h6");
    // Left rails keep the parts on a–e, right rails on f–j (the trench fault of layout C aside).
    for (const id of VARIANT_IDS) {
      const good = goodBoard(VARIANTS[id].side, VARIANTS[id].top);
      for (const h of [good.ends.resB, good.ends.ledA, good.ends.ledB, good.ends.jmpA]) expect(netOf(h).endsWith(VARIANTS[id].side)).toBe(true);
    }
  });

  it.each(VARIANT_IDS)("layout %s: dark at the start, dark with either one fault fixed, lit with both, in both orders", (id) => {
    const start = toS5(id);
    expect(variantOf(start)).toBe(id);
    expect(isLit(start)).toBe(false);
    const [f1, f2] = FIX[id];
    for (const [first, second] of [
      [f1, f2],
      [f2, f1],
    ]) {
      const half = step(start, first);
      expect(boardLit(half.board)).toBe(false);
      expect(half.attempt!.solved).toBe(false);
      expect(half.result).toBeNull();
      expect(sessionXp(half)).toBe(0);
      // Neutral: the same line whichever fault was fixed, no praise, no count.
      expect(s5ObservationKey(half)).toBe("l5.s5.neutralStillDark");
      // The live line says what moved and that the beacon is dark, then the same neutral line: never that it was a fix.
      const moved = changeLine(start.board, half.board)!;
      expect(moved).toMatch(/The beacon (remains|is) dark\.$/);
      expect(moved).not.toMatch(LEAK);
      // Spoken: the hardware action alone. The neutral line is on screen only.
      expect(half.live).toBe(moved);
      // Every control name on the half-fixed board is geometry only.
      for (const name of benchNames(half.board)) expect(name).not.toMatch(LEAK);
      for (const name of benchNames(start.board)) expect(name).not.toMatch(LEAK);
      const done = step(half, second);
      expect(done.attempt!.solved).toBe(true);
      expect(done.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
      expect(earnsUnaidedMastery(done)).toBe(true);
    }
  });

  it("an alternate electrically valid repair lights the beacon", () => {
    // Layout B: bring the LED leg to the jumper's row instead of moving the jumper.
    const b = run(toS5("B"), [{ type: "flipLed" }, { type: "moveEnd", end: "ledB", hole: "g6" }]);
    expect(b.result?.outcome).toBe("unaided");
    // Layout D: bring the LED's partner leg up to the resistor's row instead.
    const d = run(toS5("D"), [{ type: "flipLed" }, { type: "moveEnd", end: "ledA", hole: "g6" }]);
    expect(d.result?.outcome).toBe("unaided");
  });
});

describe("Screen 1", () => {
  it("Continue never opens on the switch alone or the inspection alone", () => {
    const sw = step(startLesson(), { type: "toggleSwitch" });
    expect(screenDone(sw)).toBe(false);
    expect(step(sw, { type: "continue" }).screen).toBe("s1");
    const insp = step(startLesson(), { type: "inspect" });
    expect(screenDone(insp)).toBe(false);
    expect(step(insp, { type: "continue" }).screen).toBe("s1");
  });

  it("needs the switch on now, in either order, and the beacon stays dark", () => {
    const a = run(startLesson(), [{ type: "inspect" }, { type: "toggleSwitch" }]);
    expect(screenDone(a)).toBe(true);
    expect(isLit(a)).toBe(false);
    expect(statusPill(a)).toBe(L5["l5.status.beaconDark"]);
    expect(a.live).toBe(L5["l5.s1.afterBoth"]);
    const off = step(a, { type: "toggleSwitch" });
    expect(screenDone(off)).toBe(false);
    expect(step(startLesson(), { type: "toggleSwitch" }).live).toBe(L5["l5.s1.liveSwitchOnDark"]);
  });

  it("no bench repair is possible on the entrance", () => {
    const s = startLesson();
    expect(step(s, { type: "flipLed" })).toBe(s);
    expect(step(s, { type: "moveEnd", end: "jmpA", hole: "c6" })).toBe(s);
  });
});

describe("Screen 2", () => {
  it("Predict and Why cannot be skipped, and a pick alone commits nothing", () => {
    const s = toS2();
    expect(s.s2.step).toBe("predict");
    expect(canAdvance(s)).toBe(false);
    expect(step(s, { type: "advance" })).toBe(s);
    const picked = step(s, { type: "pickPredict", index: 0 });
    expect(picked.s2.step).toBe("predict");
    // Moving the pick (as arrow keys do) stays on Predict.
    expect(step(picked, { type: "pickPredict", index: 1 }).s2.step).toBe("predict");
    const why = step(picked, { type: "advance" });
    expect(why.s2.step).toBe("why");
    expect(step(why, { type: "pickPredict", index: 3 }).s2.predict).toBe(0);
    expect(step(why, { type: "advance" })).toBe(why);
    expect(step(step(why, { type: "pickWhy", index: 2 }), { type: "pickWhy", index: 3 }).s2.step).toBe("why");
  });

  it("the bench is locked until the Why commit", () => {
    const s = run(toS2(), [{ type: "pickPredict", index: 2 }]);
    expect(controls(s)).toBe("none");
    expect(step(s, { type: "flipLed" })).toBe(s);
    expect(step(s, { type: "toggleSwitch" })).toBe(s);
  });

  const test = () => run(toS2(), [{ type: "pickPredict", index: 0 }, { type: "advance" }, { type: "pickWhy", index: 0 }, { type: "advance" }]);

  it("the LED is flipped first: the jumper cannot move before the dark first fix was seen", () => {
    const s = test();
    expect(controls(s)).toBe("led");
    expect(step(s, { type: "moveEnd", end: "jmpA", hole: "c6" })).toBe(s);
    expect(step(s, { type: "toggleClip", lead: "plus" })).toBe(s);
    const flipped = step(s, { type: "flipLed" });
    expect(flipped.s2.seenDark).toBe(true);
    expect(isLit(flipped)).toBe(false);
    expect(flipped.s2.tested).toBe(false);
    expect(flipped.live).toBe(`${changeLine(test().board, flipped.board)} ${L5["l5.s2.test.nudgeSecondFault"]}`);
    expect(s2LineKey(flipped)).toBe("l5.s2.test.nudgeSecondFault");
    expect(controls(flipped)).toBe("all");
    expect(canAdvance(flipped)).toBe(false);
  });

  it("a flip with the switch off is not an observation", () => {
    const off = step(test(), { type: "toggleSwitch" });
    const flipped = step(off, { type: "flipLed" });
    expect(flipped.s2.seenDark).toBe(false);
    expect(s2LineKey(flipped)).toBe("l5.s2.test.nudgeSwitchOn");
    expect(controls(flipped)).toBe("led");
    expect(step(flipped, { type: "moveEnd", end: "jmpA", hole: "c6" })).toBe(flipped);
    // Power back on with the LED forward: now the dark first fix is seen.
    expect(step(flipped, { type: "toggleSwitch" }).s2.seenDark).toBe(true);
  });

  it("the test is done only lit under power, and both repairs with the switch off earn nothing", () => {
    const fixedOff = run(test(), [{ type: "flipLed" }, { type: "toggleSwitch" }, { type: "moveEnd", end: "jmpA", hole: "c6" }]);
    expect(fixedOff.s2.tested).toBe(false);
    expect(canAdvance(fixedOff)).toBe(false);
    const on = step(fixedOff, { type: "toggleSwitch" });
    expect(on.s2.tested).toBe(true);
    expect(on.live).toContain(L5["l5.s2.liveBothFixedLit"]);
    expect(controls(on)).toBe("none");
  });

  it("undoing the flip while moving the jumper stays dark", () => {
    const s = run(test(), [{ type: "flipLed" }, { type: "flipLed" }, { type: "moveEnd", end: "jmpA", hole: "c6" }]);
    expect(evaluate(s.board)).toBe("reversed");
    expect(s.s2.tested).toBe(false);
    // The jumper is home and the LED is backwards again: the line no longer blames the jumper.
    expect(s2LineKey(s)).toBe("l5.s2.test.nudgeStillOpen");
  });

  it("wrap-up and Engineering depth stay shut until the reconcile pick; either pick finishes", () => {
    const explain = run(test(), [{ type: "flipLed" }, { type: "moveEnd", end: "jmpA", hole: "c6" }, { type: "advance" }]);
    expect(explain.s2.step).toBe("explain");
    expect(screenDone(explain)).toBe(false);
    expect(depthOpen(explain)).toBe(false);
    expect(step(explain, { type: "continue" }).screen).toBe("s2");
    for (const index of [0, 1]) {
      const picked = step(explain, { type: "reconcile", index });
      expect(screenDone(picked)).toBe(true);
      expect(depthOpen(picked)).toBe(true);
      // First pick only.
      expect(step(picked, { type: "reconcile", index: 1 - index }).s2.reconcile).toBe(index);
    }
    expect(step(test(), { type: "reconcile", index: 0 }).s2.reconcile).toBeNull();
  });

  it("all 16 Predict and Why pairs have a feedback line", () => {
    const seen = new Set<string>();
    for (let p = 0; p < 4; p++)
      for (let w = 0; w < 4; w++) {
        const key = s2FeedbackKey(p, w);
        expect(L5[key]).toBeTruthy();
        seen.add(key);
      }
    expect(seen.size).toBe(7);
    expect(s2FeedbackKey(2, 1)).toBe("l5.s2.fb.bothMatched");
    expect(s2FeedbackKey(2, 3)).toBe("l5.s2.fb.outcomeUncertainWhy");
    expect(s2FeedbackKey(2, 0)).toBe("l5.s2.fb.outcomeOnly");
    expect(s2FeedbackKey(3, 1)).toBe("l5.s2.fb.uncertainWithReason");
    expect(s2FeedbackKey(3, 3)).toBe("l5.s2.fb.uncertainExplored");
    expect(s2FeedbackKey(0, 1)).toBe("l5.s2.fb.reasonOnly");
    expect(s2FeedbackKey(0, 2)).toBe("l5.s2.fb.neitherMatched");
  });
});

describe("Screen 3", () => {
  it("completes only after all four checkpoints, in order", () => {
    let s = toS3();
    expect(statusPill(s)).toBe(L5["l5.status.beaconLit"]);
    expect(step(s, { type: "check", index: 2 })).toBe(s);
    for (let i = 0; i < 4; i++) {
      expect(screenDone(s)).toBe(false);
      expect(depthOpen(s)).toBe(false);
      expect(step(s, { type: "continue" }).screen).toBe("s3");
      expect(step(s, { type: "check", index: i + 1 })).toBe(s);
      s = step(s, i % 2 ? { type: "checkNext" } : { type: "check", index: i });
      expect(s.s3.visited).toBe(i + 1);
    }
    expect(screenDone(s)).toBe(true);
    expect(step(s, { type: "checkNext" })).toBe(s);
    expect(controls(s)).toBe("none");
  });
});

describe("Screen 4", () => {
  it("the rounds stay shut until Professor's check has finished, and it cannot be rushed", () => {
    const s = toS4();
    expect(controls(s)).toBe("none");
    expect(step(s, { type: "toggleClip", lead: "plus" })).toBe(s);
    expect(step(s, { type: "profCheckAuto" })).toBe(s);
    expect(step(s, { type: "profCheckDone" })).toBe(s);
    const started = step(s, { type: "profCheck" });
    expect(started.s4.modelStep).toBe(1);
    // A second press while the animated check runs does nothing.
    expect(step(started, { type: "profCheck" })).toBe(started);
    expect(step(started, { type: "profCheckDone" })).toBe(started);
    const two = step(started, { type: "profCheckAuto" });
    expect(two.s4.modelDone).toBe(false);
    expect(controls(two)).toBe("none");
    expect(step(two, { type: "toggleClip", lead: "plus" })).toBe(two);
    expect(controls(step(two, { type: "profCheckDone" }))).toBe("all");
  });

  it("static steps (reduced motion) take one press each", () => {
    const one = step(toS4(), { type: "profCheck", instant: true });
    expect(one.s4.modelDone).toBe(false);
    const two = step(one, { type: "profCheck", instant: true });
    expect(two.s4.modelDone).toBe(true);
    expect(two.live).toContain(L5["l5.s4.liveModelDone"]);
  });

  const rounds = () => run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }]);

  it("no round can be skipped: Continue needs all three lit", () => {
    let s = rounds();
    const fixes: Action[] = [{ type: "toggleClip", lead: "plus" }, { type: "moveEnd", end: "jmpA", hole: "c6" }, { type: "flipLed" }];
    for (let round = 0; round < 3; round++) {
      expect(s.s4.round).toBe(round);
      expect(evaluate(s.board)).not.toBe("lit");
      expect(screenDone(s)).toBe(false);
      expect(canAdvance(s)).toBe(false);
      expect(step(s, { type: "advance" })).toBe(s);
      expect(step(s, { type: "continue" }).screen).toBe("s4");
      s = step(s, fixes[round]);
      expect(s.s4.roundDone).toBe(true);
      expect(s4LineKey(s)).toBe(`l5.s4.round${round + 1}Success`);
      expect(controls(s)).toBe("none");
      if (round < 2) s = step(s, { type: "advance" });
    }
    expect(screenDone(s)).toBe(true);
    expect(roundBoard(1).ends.jmpA).toBe("c7");
  });

  it("a round is never credited with the switch off or an unprotected LED", () => {
    const off = run(rounds(), [{ type: "toggleSwitch" }, { type: "toggleClip", lead: "plus" }]);
    expect(off.s4.roundDone).toBe(false);
    expect(s4LineKey(off)).toBe("l5.s4.wrongSwitchOff");
    const bare = run(rounds(), [{ type: "toggleClip", lead: "plus" }]);
    expect(bare.s4.roundDone).toBe(true);
    const unprotected = run(rounds(), [{ type: "moveEnd", end: "ledA", hole: "L+2" }, { type: "toggleClip", lead: "plus" }]);
    expect(unprotected.s4.roundDone).toBe(false);
    expect(s4LineKey(unprotected)).toBe("l5.s4.wrongUnprotected");
    expect(statusPill(unprotected)).toBe(L5["l5.status.cutoffTripped"]);
    const shorted = run(rounds(), [{ type: "moveEnd", end: "jmpA", hole: "L+1" }, { type: "toggleClip", lead: "plus" }]);
    expect(shorted.s4.roundDone).toBe(false);
    expect(s4LineKey(shorted)).toBe("l5.s5.rejectShort");
  });

  it("disturbing a sound part is named, and restoring it clears the line", () => {
    const moved = step(rounds(), { type: "flipLed" });
    expect(s4LineKey(moved)).toBe("l5.s4.wrongOtherPart");
    expect(s4LineKey(step(moved, { type: "flipLed" }))).toBeNull();
  });
});

describe("Screen 5 credit", () => {
  it("unaided mastery pays +30 on a first unseen layout", () => {
    const s = solve(toS5("C"));
    expect(s.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    expect(s.best).toBe("unaided");
    expect(s5Result(s)?.line).toBe(L5["l5.s5.solvedUnaided"]);
    expect(s5Result(s)?.thisRun).toBe(L5["l5.s5.xpUnaided"]);
    expect(s.live).toContain(L5["l5.s5.fortRelitLive"]);
    expect(learningMeasures(s).transferOutcome).toBe("unaided");
  });

  it("undoing fault 1 while fixing fault 2 stays dark and unpaid", () => {
    const [f1, f2] = FIX.A;
    const s = run(toS5("A"), [f1, f1, f2]);
    expect(s.attempt!.solved).toBe(false);
    expect(s.result).toBeNull();
    expect(sessionXp(s)).toBe(0);
  });

  it("bypassing the resistor trips the cutoff and blocks credit", () => {
    // Layout A with the LED's long leg pushed straight onto the plus rail, then both real faults repaired: the LED
    // faces forward across the cells with the resistor left out.
    const bypass = run(toS5("A"), [{ type: "moveEnd", end: "ledA", hole: "L+2" }, { type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(evaluate(bypass.board)).toBe("unprotected");
    expect(bypass.attempt!.solved).toBe(false);
    expect(bypass.result).toBeNull();
    expect(sessionXp(bypass)).toBe(0);
    expect(s5ObservationKey(bypass)).toBe("l5.s5.rejectUnprotected");
    expect(statusPill(bypass)).toBe(L5["l5.status.cutoffTripped"]);
    // Both resistor legs on the plus rail does the same.
    const noResistor = run(toS5("A"), [{ type: "moveEnd", end: "resB", hole: "L+3" }, { type: "moveEnd", end: "ledA", hole: "L+4" }, { type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(evaluate(noResistor.board)).toBe("unprotected");
    expect(noResistor.result).toBeNull();
  });

  it("a rail short trips the cutoff and blocks credit; both LED legs in one strip stays dark", () => {
    const short = run(toS5("A"), [{ type: "moveEnd", end: "jmpA", hole: "L+1" }, { type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(evaluate(short.board)).toBe("shorted");
    expect(short.attempt!.solved).toBe(false);
    expect(short.result).toBeNull();
    expect(s5ObservationKey(short)).toBe("l5.s5.rejectShort");
    const oneStrip = run(toS5("A"), [{ type: "moveEnd", end: "ledB", hole: "d6" }, { type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(evaluate(oneStrip.board)).toBe("bypassed");
    expect(oneStrip.result).toBeNull();
    expect(s5ObservationKey(oneStrip)).toBe("l5.s5.neutralStillDark");
    expect(statusPill(oneStrip)).toBe(L5["l5.status.beaconDark"]);
  });

  it("the switch off never solves", () => {
    const s = run(toS5("B"), [{ type: "toggleSwitch" }, ...FIX.B]);
    expect(s.attempt!.solved).toBe(false);
    expect(statusPill(s)).toBe(L5["l5.status.beaconOff"]);
    expect(step(s, { type: "toggleSwitch" }).result?.outcome).toBe("unaided");
  });

  it("Show hint latches assisted (+25) and More help names only the earliest failing check", () => {
    const start = toS5("B");
    expect(s5Hint(start)).toBeNull();
    const h1 = step(start, { type: "hint" });
    expect(h1.attempt!.assisted).toBe(true);
    expect(s5Hint(h1)).toEqual({ level: 1, text: L5["l5.s5.hint1"], check: null });
    const h2 = step(h1, { type: "hint" });
    expect(s5Hint(h2)?.check).toBe("row");
    expect(step(h2, { type: "hint" })).toBe(h2);
    // Recomputed live: a new earlier fault moves the hint.
    expect(s5Hint(step(h2, { type: "toggleClip", lead: "minus" }))?.check).toBe("insulation");
    expect(s5Hint(step(h2, { type: "toggleSwitch" }))?.check).toBe("switch");
    expect(s5Hint(step(h2, FIX.B[0]))?.check).toBe("led");
    const done = solve(h2);
    expect(done.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(earnsUnaidedMastery(done)).toBe(false);
    expect(s5Result(done)?.line).toBe(L5["l5.s5.solvedAssisted"]);
    expect(s5Result(done)?.dealLabel).toBe(L5["l5.s5.tryFreshBtn"]);
  });

  it("a fresh unseen layout after an assisted solve can earn unaided, and the hinted layout cannot", () => {
    const assisted = solve(step(toS5("A"), { type: "hint" }));
    const fresh = step(assisted, { type: "deal" }, at(0));
    expect(fresh.attempt).toMatchObject({ kind: "fresh", assisted: false, viaDeal: true });
    expect(variantOf(fresh)).not.toBe("A");
    const done = solve(fresh);
    expect(done.result?.outcome).toBe("unaided");
    expect(done.best).toBe("unaided");
    expect(sessionXp(done)).toBe(UNAIDED_XP);
    expect(learningMeasures(done).replayUpgrade).toBe(true);
  });

  it("retries never stack XP: the session holds its best single result", () => {
    let s = solve(step(toS5("A"), { type: "hint" }));
    expect(sessionXp(s)).toBe(ASSISTED_XP);
    s = solve(step(step(s, { type: "deal" }, at(0)), { type: "hint" }));
    expect(s.result?.outcome).toBe("assisted");
    expect(sessionXp(s)).toBe(ASSISTED_XP);
    s = solve(step(s, { type: "deal" }, at(0)));
    expect(sessionXp(s)).toBe(UNAIDED_XP);
    // After unaided mastery every deal is practice and pays nothing more.
    for (let i = 0; i < 6; i++) {
      s = solve(step(s, { type: "deal" }, at(i / 6)));
      expect(s.result).toMatchObject({ outcome: "practice", xp: 0 });
      expect(sessionXp(s)).toBe(UNAIDED_XP);
      expect(earnsUnaidedMastery(s)).toBe(false);
    }
    expect(s5Result(s)?.thisRun).toBe(L5["l5.s5.xpPracticeMastered"]);
  });

  it("once all four layouts appeared, repeats are practice, across Replay from start too", () => {
    let s = toS5("A");
    const seen = new Set<VariantId>();
    for (let i = 0; i < 4; i++) {
      seen.add(variantOf(s));
      s = solve(step(s, { type: "hint" }));
      expect(s.result?.outcome).toBe("assisted");
      if (i === 3) {
        expect(s5Result(s)?.line).toBe(L5["l5.s5.solvedAssistedExhausted"]);
        expect(s5Result(s)?.dealLabel).toBe(L5["l5.s5.practiceAnotherBtn"]);
      }
      if (i < 3) s = step(s, { type: "deal" }, at(0));
    }
    expect(seen.size).toBe(4);
    const practice = solve(step(s, { type: "deal" }, at(0.3)));
    expect(practice.result).toMatchObject({ outcome: "practice", xp: 0 });
    // Practice speaks for this attempt only: the layout was hinted earlier, but no hint was opened now.
    expect(practice.attempt!.hintLevel).toBe(0);
    expect(s5Result(practice)?.line).toBe(L5["l5.s5.solvedPracticeNoHint"]);
    expect(s5Result(practice)?.thisRun).toBe(L5["l5.s5.xpPracticeOnly"]);
    expect(s5Result(practice)?.best).toBe(L5["l5.s5.bestAssisted"]);
    const hintedPractice = solve(step(step(practice, { type: "deal" }, at(0.6)), { type: "hint" }));
    expect(hintedPractice.result).toMatchObject({ outcome: "practice", xp: 0 });
    expect(s5Result(hintedPractice)?.line).toBe(L5["l5.s5.solvedPracticeAssisted"]);
    const replay = toS5("B", step(practice, { type: "restart" }));
    expect(replay.attempt!.kind).toBe("practice");
    const again = solve(replay);
    expect(again.result?.outcome).toBe("practice");
    expect(earnsUnaidedMastery(again)).toBe(false);
    expect(sessionXp(again)).toBe(ASSISTED_XP);
  });

  it("a hinted layout stays assisted across skip, Replay from start and navigation", () => {
    const hinted = step(toS5("D"), { type: "hint" });
    const skipped = step(hinted, { type: "skip" });
    expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5Result(skipped)?.line).toBe(L5["l5.s5.skippedRecap"]);
    expect(controls(skipped)).toBe("none");
    const back = toS5("A", step(skipped, { type: "restart" }));
    expect(variantOf(back)).toBe("D");
    expect(back.attempt!.assisted).toBe(true);
    expect(back.skipped).toBe(false);
    expect(solve(back).result?.outcome).toBe("assisted");
  });

  it("QA skip pays 0 and gives the layout back", () => {
    const skipped = step(toS5("C"), { type: "skip" });
    expect(skipped.seen).not.toContain("C");
    expect(sessionXp(skipped)).toBe(0);
    expect(step(skipped, { type: "deal" })).toBe(skipped);
    const back = toS5("A", step(skipped, { type: "restart" }));
    expect(variantOf(back)).toBe("C");
    expect(back.attempt!.kind).toBe("first");
    expect(solve(back).result?.outcome).toBe("unaided");
  });

  it("a run that skipped an earlier screen earns nothing even when solved", () => {
    const s = run(startLesson(), [{ type: "skip" }, { type: "skip" }, { type: "skip" }, { type: "skip" }], at(0));
    expect(s.screen).toBe("s5");
    const done = solve(s);
    expect(done.attempt!.solved).toBe(true);
    expect(done.result).toMatchObject({ outcome: "skipped", xp: 0 });
    expect(done.best).toBeNull();
    // The solved layout is used up: it stays seen, and the result shows no session best at zero.
    expect(done.seen).toContain(variantOf(done));
    expect(s5Result(done)?.best).toBeNull();
    expect(s5Result(done)?.line).toBe(L5["l5.s5.skippedPriorSolved"]);
    expect(s5Result(done)?.dealLabel).toBeNull();
    expect(step(done, { type: "deal" })).toBe(done);
  });

  it("no deal repeats the layout dealt last, and a solved beacon takes no more input", () => {
    let s = solve(toS5("A"));
    expect(step(s, { type: "flipLed" })).toBe(s);
    expect(step(s, { type: "hint" })).toBe(s);
    for (let i = 0; i < 8; i++) {
      const last = variantOf(s);
      s = step(s, { type: "deal" }, at(i / 8));
      expect(variantOf(s)).not.toBe(last);
      s = solve(s);
    }
  });

  it("an end only goes into a real, empty hole", () => {
    const s = toS5("A");
    expect(step(s, { type: "moveEnd", end: "jmpA", hole: "z9" })).toBe(s);
    expect(step(s, { type: "moveEnd", end: "jmpA", hole: "a11" })).toBe(s);
    for (const taken of occupied(s.board)) expect(step(s, { type: "moveEnd", end: "jmpA", hole: taken })).toBe(s);
  });
});

/** Sentences said more than once in one announcement. */
const repeats = (live: string): string[] => {
  const parts = live.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  return parts.filter((x, i) => parts.indexOf(x) !== i);
};
/** Words that would tell a learner which part is at fault or how many faults there are. */
const LEAK = /\b(wrong|reversed|backwards?|faults?|faulty|incorrect|bad|broken|fixed|fix|correct|misplaced|off-row)\b|\b(one|two|\d) (left|to go)\b/i;
/** Every name the Screen 5 bench gives assistive technology for a board. (Screen 2 names its switch "Two-fault": that screen says so up front.) */
function benchNames(board: Board): string[] {
  return [...ALL_HOLES.map((h) => holeTileLabel(board, h)), ...LEAD_IDS.map((lead) => clipStateLabel(board, lead)), ...END_IDS.map((end) => legPlaceLabel(board, end)), ledOrientationLabel(board), L5["l5.led.flipAria"], SWITCH_NAME.s5];
}

describe("names and live announcements from the copy", () => {
  it("names every hole by where it is", () => {
    expect(holeLabel("c4")).toBe("Row 4, column c");
    expect(holeLabel("L+3")).toBe("Left plus rail, row 3");
    expect(holeLabel("L-10")).toBe("Left minus rail, row 10");
    expect(holeLabel("R+1")).toBe("Right plus rail, row 1");
    expect(holeLabel("R-7")).toBe("Right minus rail, row 7");
    expect(new Set(ALL_HOLES.map(holeLabel)).size).toBe(ALL_HOLES.length);
    expect(holeTileLabel(BENCH_BOARD, "c4")).toBe("Row 4, column c, occupied by series resistor leg 2");
    expect(holeTileLabel(BENCH_BOARD, "e4")).toBe("Row 4, column e, occupied by LED longer leg (+)");
    expect(holeTileLabel(BENCH_BOARD, "d4")).toBe("Row 4, column d");
    for (const h of ALL_HOLES) expect(holeTileLabel(BENCH_BOARD, h)).not.toMatch(/[{}]/);
  });

  it("the LED's leg names follow the LED, not the hole", () => {
    const turned = { ...BENCH_BOARD, ledFlipped: true };
    expect(legLabel(BENCH_BOARD, "ledA")).toBe(L5["l5.part.ledLongLeg"]);
    expect(legLabel(turned, "ledA")).toBe(L5["l5.part.ledShortLeg"]);
    expect(ledOrientationLabel(BENCH_BOARD)).toBe("Red LED: longer leg in row 4, column e, flat edge in row 6, column e.");
    expect(ledOrientationLabel(turned)).toBe("Red LED: longer leg in row 6, column e, flat edge in row 4, column e.");
    expect(legPlaceLabel(BENCH_BOARD, "jmpB")).toBe("Jumper wire end 2 in left minus rail, row 6");
    expect(clipStateLabel(BENCH_BOARD, "plus")).toBe("Plus-side power clip on bare copper");
    expect(clipStateLabel(roundBoard(0), "plus")).toBe("Plus-side power clip on plastic jacket");
    expect(fillLine("{a} then {a}", { a: "Row 1" })).toBe("Row 1 then row 1");
  });

  it("each screen names its own switch", () => {
    expect(new Set(Object.values(SWITCH_NAME)).size).toBe(5);
  });

  it("a change is announced from the board before and the board after", () => {
    const good = BENCH_BOARD;
    const off = { ...good, switchOn: false };
    expect(changeLine(good, off)).toBe(L5["l5.live.switchOff"]);
    expect(changeLine(off, good)).toBe(L5["l5.live.switchOnLit"]);
    const noClip = roundBoard(0);
    expect(changeLine({ ...noClip, switchOn: false }, noClip)).toBe(L5["l5.live.switchOnDark"]);
    // Clip: on to copper lights it; off the copper darkens it; with a second fault it is dark both ways.
    expect(changeLine(noClip, good)).toBe("Plus-side power clip moved to bare copper. The beacon lit up.");
    expect(changeLine(good, noClip)).toBe("Plus-side power clip moved to plastic jacket. The beacon went dark.");
    const two = variantBoard("A");
    const oneFixed = { ...two, clips: { ...two.clips, plus: "copper" as const } };
    expect(changeLine(two, oneFixed)).toBe("Plus-side power clip moved to bare copper. The beacon remains dark.");
    expect(changeLine(oneFixed, two)).toBe("Plus-side power clip moved to plastic jacket. The beacon remains dark.");
    const minusOff = { ...two, clips: { ...two.clips, minus: "plastic" as const } };
    expect(changeLine(two, minusOff)).toBe("Minus-side power clip moved to plastic jacket. The beacon remains dark.");
    // A leg: lit, went dark, remains dark.
    const offRow = roundBoard(1);
    expect(changeLine(offRow, good)).toBe("Jumper wire end 1 moved to row 6, column c. The beacon lit up.");
    expect(changeLine(good, offRow)).toBe("Jumper wire end 1 moved to row 7, column c. The beacon went dark.");
    expect(changeLine(offRow, { ...offRow, ends: { ...offRow.ends, jmpA: "c8" } })).toBe("Jumper wire end 1 moved to row 8, column c. The beacon remains dark.");
    expect(changeLine(good, { ...good, ends: { ...good.ends, resA: "L+5" } })).toBe("Series resistor leg 1 moved to left plus rail, row 5. The beacon lit up.");
    // The LED: the holes named are the ones the legs are in after the turn.
    const turned = roundBoard(2);
    expect(changeLine(turned, good)).toBe("LED flipped. Longer leg in row 4, column e, flat edge in row 6, column e. The beacon lit up.");
    expect(changeLine(good, turned)).toBe("LED flipped. Longer leg in row 6, column e, flat edge in row 4, column e. The beacon went dark.");
    expect(changeLine(offRow, { ...offRow, ledFlipped: true })).toBe("LED flipped. Longer leg in row 6, column e, flat edge in row 4, column e. The beacon remains dark.");
    expect(changeLine(good, good)).toBeNull();
  });

  it("the lesson's live line opens with what the change did, matching the lit state it left", () => {
    // Screen 2: the first fix (the LED) leaves it dark; the jumper lights it; the switch says what it found.
    const follow = (from: Lesson, walk: Action[]) => {
      let s = from;
      for (const action of walk) {
        const next = step(s, action);
        expect(next).not.toBe(s);
        const line = changeLine(s.board, next.board)!;
        const solvedS5 = next.screen === "s5" && !!next.attempt?.solved;
        const roundWon = next.screen === "s4" && next.s4.roundDone;
        const testedS2 = next.screen === "s2" && next.s2.tested;
        // A Screen 5 solve, a finished guided round and the tested Screen 2 beacon speak their own line alone; every other change opens with what it did.
        expect(solvedS5 ? next.live.startsWith(L5["l5.s5.fortRelitLive"]) : roundWon || testedS2 ? !next.live.includes(line) : next.live.startsWith(line)).toBe(true);
        expect(repeats(next.live)).toEqual([]);
        const lit = boardLit(next.board);
        expect(/lit up\.$/.test(line)).toBe(lit);
        if (!lit && boardLit(s.board)) expect(line).toMatch(/went dark\.$|turned off\. The entrance beacon is dark\.$/);
        if (!lit && !boardLit(s.board)) expect(line).toMatch(/(remains|is) dark\.$/);
        s = next;
      }
      return s;
    };
    // Screen 2: the first fix (the LED) leaves it dark, the switch says what it found, the jumper lights it.
    const s2 = run(toS2(), [{ type: "pickPredict", index: 0 }, { type: "advance" }, { type: "pickWhy", index: 0 }, { type: "advance" }]);
    expect(isLit(follow(s2, [{ type: "flipLed" }, { type: "toggleSwitch" }, { type: "toggleSwitch" }, { type: "moveEnd", end: "jmpA", hole: "c6" }]))).toBe(true);
    // Screen 5, layout B: moves that are not repairs are described the same way, then the two repairs.
    const s5 = follow(toS5("B"), [
      { type: "toggleSwitch" },
      { type: "toggleSwitch" },
      { type: "toggleClip", lead: "minus" },
      { type: "toggleClip", lead: "minus" },
      { type: "moveEnd", end: "resB", hole: "g1" },
      { type: "moveEnd", end: "resB", hole: "h3" },
      { type: "flipLed" },
      { type: "flipLed" },
      { type: "flipLed" },
      { type: "moveEnd", end: "jmpA", hole: "h5" },
    ]);
    expect(s5.attempt!.solved).toBe(true);
    // Screen 1 off.
    const on = step(startLesson(), { type: "toggleSwitch" });
    expect(step(on, { type: "toggleSwitch" }).live).toBe(L5["l5.live.switchOff"]);
  });

  it("the safety cutoff is still announced", () => {
    const bypass = run(toS5("A"), [{ type: "moveEnd", end: "ledA", hole: "L+2" }, { type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(statusPill(bypass)).toBe(L5["l5.status.cutoffTripped"]);
    expect(bypass.live).toBe(`Plus-side power clip moved to bare copper. The beacon remains dark. ${L5["l5.s5.rejectUnprotected"]}`);
    expect(repeats(bypass.live)).toEqual([]);
  });
});

describe("review 9b17332 repairs", () => {
  const s2Test = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }]);

  it("Screen 2 diagnoses the board as it stands, not the order taken", () => {
    // Astra's case: flip the LED, pull the plus clip onto plastic, then move the jumper home.
    const flipped = step(s2Test(), { type: "flipLed" });
    expect(s2LineKey(flipped)).toBe("l5.s2.test.nudgeSecondFault");
    expect(s2Prompt(flipped)).toBe(L5["l5.s2.test.promptJumper"]);
    // Two things are now wrong (the jumper and a clip): no single part is named.
    const clipOff = step(flipped, { type: "toggleClip", lead: "plus" });
    expect(s2LineKey(clipOff)).toBe("l5.s2.test.nudgeStillOpen");
    expect(s2Prompt(clipOff)).toBe(L5["l5.s2.test.promptStillOpen"]);
    const jumperHome = step(clipOff, { type: "moveEnd", end: "jmpA", hole: "c6" });
    expect(isLit(jumperHome)).toBe(false);
    expect(s2LineKey(jumperHome)).toBe("l5.s2.test.nudgeClipPlastic");
    expect(s2Prompt(jumperHome)).toBe(L5["l5.s2.test.promptClipCopper"]);
    expect(jumperHome.live).toBe(`Jumper wire end 1 moved to row 6, column c. The beacon remains dark. ${L5["l5.s2.test.nudgeClipPlastic"]}`);
    const lit = step(jumperHome, { type: "toggleClip", lead: "plus" });
    expect(lit.s2.tested).toBe(true);
    // Lit is said once, and the prompt is gone.
    expect(lit.live).toBe(L5["l5.s2.liveBothFixedLit"]);
    expect(s2Prompt(lit)).toBeNull();
    // The jumper home by its other end, or on another hole of the same strip, still counts as home.
    const other = run(flipped, [{ type: "moveEnd", end: "jmpA", hole: "d6" }]);
    expect(isLit(other)).toBe(true);
    // A cutoff says so and asks for it to be cleared.
    const short = run(flipped, [{ type: "moveEnd", end: "jmpA", hole: "L+1" }]);
    expect(statusPill(short)).toBe(L5["l5.status.cutoffTripped"]);
    expect(s2LineKey(short)).toBe("l5.s2.test.nudgeCutoff");
    expect(s2Prompt(short)).toBe(L5["l5.s2.test.promptCutoff"]);
    expect(repeats(short.live)).toEqual([]);
    // Something else opened the loop with the jumper still off-row and the LED turned back: no blame on one part.
    const back = run(flipped, [{ type: "flipLed" }]);
    expect(s2LineKey(back)).toBe("l5.s2.test.nudgeStillOpen");
    expect(s2Prompt(back)).toBe(L5["l5.s2.test.promptStillOpen"]);
  });

  it("Screen 2 names a part only when the circuit says it is the one thing left (review 4e26a6f)", () => {
    const flipped = step(s2Test(), { type: "flipLed" });
    // Astra 1: clip to plastic, then the LED short leg to the jumper's row. The jumper is now a sound return, so
    // copper alone lights the beacon: the clip is named, never the jumper.
    const viaLeg = run(flipped, [{ type: "toggleClip", lead: "plus" }, { type: "moveEnd", end: "ledB", hole: "e7" }]);
    expect(isLit(viaLeg)).toBe(false);
    expect(s2LineKey(viaLeg)).toBe("l5.s2.test.nudgeClipPlastic");
    expect(s2Prompt(viaLeg)).toBe(L5["l5.s2.test.promptClipCopper"]);
    expect(viaLeg.live).toBe(`LED flat edge leg (−) moved to row 7, column e. The beacon remains dark. ${L5["l5.s2.test.nudgeClipPlastic"]}`.replace("LED flat edge leg (−)", L5["l5.part.ledShortLeg"]));
    expect(viaLeg.live).not.toMatch(/jumper/i);
    const copper = step(viaLeg, { type: "toggleClip", lead: "plus" });
    expect(isLit(copper)).toBe(true);
    expect(copper.s2.tested).toBe(true);
    // Astra 2: the resistor pulled a row down, then the jumper seated right. Both good repairs stand: the line and
    // the prompt stay neutral, and neither asks for the LED or the jumper again.
    const resistorOff = step(flipped, { type: "moveEnd", end: "resB", hole: "c5" });
    expect(s2LineKey(resistorOff)).toBe("l5.s2.test.nudgeStillOpen");
    expect(s2Prompt(resistorOff)).toBe(L5["l5.s2.test.promptStillOpen"]);
    const jumperSeated = step(resistorOff, { type: "moveEnd", end: "jmpA", hole: "c6" });
    expect(isLit(jumperSeated)).toBe(false);
    expect(s2LineKey(jumperSeated)).toBe("l5.s2.test.nudgeStillOpen");
    expect(s2Prompt(jumperSeated)).toBe(L5["l5.s2.test.promptStillOpen"]);
    expect(jumperSeated.live).toBe(`Jumper wire end 1 moved to row 6, column c. The beacon remains dark. ${L5["l5.s2.test.nudgeStillOpen"]}`);
    expect(jumperSeated.live).not.toMatch(/wrong row|Fix the jumper|Flip the LED/);
    expect(jumperSeated.board.ledFlipped).toBe(false);
    expect(jumperSeated.board.ends.jmpA).toBe("c6");
    const whole = step(jumperSeated, { type: "moveEnd", end: "resB", hole: "c4" });
    expect(isLit(whole)).toBe(true);
    // An equivalent repair lights it with the jumper never touched: the LED short leg joins the jumper's row.
    const equivalent = step(flipped, { type: "moveEnd", end: "ledB", hole: "e7" });
    expect(isLit(equivalent)).toBe(true);
    expect(equivalent.s2.tested).toBe(true);
    // Switch off comes first, whatever else is wrong.
    const off = step(viaLeg, { type: "toggleSwitch" });
    expect(s2LineKey(off)).toBe("l5.s2.test.nudgeSwitchOn");
    expect(s2Prompt(off)).toBe(L5["l5.s2.test.promptSwitchOn"]);
    // A cutoff comes before the clip.
    const short = run(flipped, [{ type: "moveEnd", end: "jmpA", hole: "L+7" }]);
    expect(s2LineKey(short)).toBe("l5.s2.test.nudgeCutoff");
  });

  it("a layout solved in a skipped run is used up: it never comes back for +30 (review 4e26a6f, Leo)", () => {
    const skip4: Action[] = [{ type: "skip" }, { type: "skip" }, { type: "skip" }, { type: "skip" }];
    // Skip Screens 1 to 4, solve A for nothing.
    const first = solve(run(startLesson(), skip4, at(0)));
    expect(variantOf(first)).toBe("A");
    expect(first.result).toMatchObject({ outcome: "skipped", xp: 0 });
    expect(first.seen).toEqual(["A"]);
    // Replay normally: B is dealt. Hint and solve for +25, then ask for a fresh beacon.
    const second = run(step(first, { type: "restart" }), [...S1, ...S2, ...S3, ...S4], at(0));
    expect(variantOf(second)).toBe("B");
    const assisted = solve(step(second, { type: "hint" }));
    expect(assisted.result).toMatchObject({ outcome: "assisted", xp: ASSISTED_XP });
    let s = step(assisted, { type: "deal" }, at(0));
    const later: VariantId[] = [];
    // Every fresh beacon from here on: A is never one of them, at any draw.
    for (const r of [0, 0.99]) {
      let t = step(assisted, { type: "deal" }, at(r));
      while (t.attempt!.kind !== "practice") {
        later.push(variantOf(t));
        expect(variantOf(t)).not.toBe("A");
        t = step(solve(t), { type: "deal" }, at(r));
      }
    }
    expect(new Set(later)).toEqual(new Set(["C", "D"]));
    expect(variantOf(s)).toBe("C");
    expect(solve(s).result).toMatchObject({ outcome: "unaided", xp: UNAIDED_XP });
  });

  it("four skipped solves exhaust the layouts into practice", () => {
    const skip4: Action[] = [{ type: "skip" }, { type: "skip" }, { type: "skip" }, { type: "skip" }];
    let s = startLesson();
    const dealt: VariantId[] = [];
    for (let i = 0; i < 4; i++) {
      s = solve(run(s, skip4, at(0)));
      dealt.push(variantOf(s));
      expect(s.result).toMatchObject({ outcome: "skipped", xp: 0 });
      expect(s5Result(s)?.line).toBe(L5[i < 3 ? "l5.s5.skippedPriorSolved" : "l5.s5.skippedPriorSolvedExhausted"]);
      expect(s5Result(s)?.best).toBeNull();
      expect(s5Result(s)?.dealLabel).toBeNull();
      s = step(s, { type: "restart" });
    }
    expect(new Set(dealt).size).toBe(4);
    // The next run, unskipped, is practice: nothing is left to earn on, with or without hints.
    const practice = run(s, [...S1, ...S2, ...S3, ...S4], at(0));
    expect(practice.attempt!.kind).toBe("practice");
    const noHint = solve(practice);
    expect(noHint.result).toMatchObject({ outcome: "practice", xp: 0 });
    expect(s5Result(noHint)?.line).toBe(L5["l5.s5.solvedPracticeNoHint"]);
    expect(s5Result(noHint)?.thisRun).toBe(L5["l5.s5.xpPracticeOnly"]);
    expect(s5Result(noHint)?.best).toBeNull();
    expect(sessionXp(noHint)).toBe(0);
    const withHint = solve(step(practice, { type: "hint" }));
    expect(s5Result(withHint)?.line).toBe(L5["l5.s5.solvedPracticeAssisted"]);
    expect(sessionXp(withHint)).toBe(0);
    // A practice beacon skipped directly, and one solved in a skipped run, both say nothing is left.
    expect(s5Result(step(practice, { type: "skip" }))?.line).toBe(L5["l5.s5.skippedRecapExhausted"]);
    const skippedPractice = solve(run(s, skip4, at(0)));
    expect(s5Result(skippedPractice)?.line).toBe(L5["l5.s5.skippedPriorSolvedExhausted"]);
  });

  it("each layout skipped directly comes back the same, and its recap promises XP only while that is true", () => {
    for (const id of VARIANT_IDS) {
      const skipped = step(toS5(id), { type: "skip" });
      expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
      expect(s5Result(skipped)?.line).toBe(L5["l5.s5.skippedRecap"]);
      expect(skipped.live).toBe(L5["l5.s5.skippedRecap"]);
      expect(s5Result(skipped)?.best).toBeNull();
      expect(skipped.seen).not.toContain(id);
      const back = toS5("A", step(skipped, { type: "restart" }));
      expect(variantOf(back)).toBe(id);
      expect(solve(back).result).toMatchObject({ outcome: "unaided", xp: UNAIDED_XP });
    }
  });

  it("practice lines follow this attempt's hints, and the mastered lines are for +30 only", () => {
    const mastered = solve(toS5("A"));
    expect(mastered.best).toBe("unaided");
    const p = step(mastered, { type: "deal" }, at(0));
    expect(p.attempt!.kind).toBe("practice");
    expect(s5Result(solve(p))?.line).toBe(L5["l5.s5.solvedPracticeMasteredNoHint"]);
    expect(s5Result(solve(p))?.thisRun).toBe(L5["l5.s5.xpPracticeMastered"]);
    expect(s5Result(solve(step(p, { type: "hint" })))?.line).toBe(L5["l5.s5.solvedPracticeMasteredAssisted"]);
    for (const key of ["l5.s5.solvedPracticeAssisted", "l5.s5.solvedPracticeNoHint", "l5.s5.xpPracticeOnly", "l5.s5.skippedRecapExhausted", "l5.s5.skippedPriorSolvedExhausted"] as const) expect(L5[key]).not.toMatch(/\+30|mastery/);
  });

  it("a finished guided round speaks its success line alone", () => {
    const s = run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, { type: "toggleClip", lead: "plus" }]);
    expect(s.s4.roundDone).toBe(true);
    expect(s.live).toBe(L5[s4LineKey(s)!]);
  });

  it("the two power feed wires are named in their rail holes on every layout", () => {
    expect(holeTileLabel(BENCH_BOARD, "L+10")).toBe("Left plus rail, row 10, occupied by plus power feed wire");
    expect(holeTileLabel(BENCH_BOARD, "L-10")).toBe("Left minus rail, row 10, occupied by minus power feed wire");
    for (const id of VARIANT_IDS) {
      const b = variantBoard(id);
      expect(powerFeedAt(b, `${b.side}+10`)).toBe("plus");
      expect(powerFeedAt(b, `${b.side}-10`)).toBe("minus");
      expect(powerFeedAt(b, `${b.side === "L" ? "R" : "L"}+10`)).toBeNull();
      expect(ALL_HOLES.filter((h) => powerFeedAt(b, h)).length).toBe(2);
    }
  });

  it("a Screen 5 solve does not say the beacon lit twice", () => {
    for (const id of VARIANT_IDS) {
      const done = run(toS5(id), FIX[id]);
      expect(done.attempt!.solved).toBe(true);
      expect(done.live.startsWith(L5["l5.s5.fortRelitLive"])).toBe(true);
      expect(done.live).not.toContain("The beacon lit up.");
      expect(repeats(done.live)).toEqual([]);
    }
  });
});

describe("review 21fdc2b repairs (copy f2f216c0)", () => {
  const s2Flipped = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }, { type: "flipLed" }]);
  const round = (n: number) => {
    const fixes: Action[] = [{ type: "toggleClip", lead: "plus" }, { type: "advance" }, { type: "moveEnd", end: "jmpA", hole: "c6" }, { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const move = (end: Action extends infer A ? (A extends { type: "moveEnd"; end: infer E } ? E : never) : never, hole: string): Action => ({ type: "moveEnd", end, hole });

  it("Screen 2 lit the intended way names both fixes, says lit once and drops the prompt", () => {
    const lit = step(s2Flipped(), move("jmpA", "c6"));
    expect(lit.s2.tested).toBe(true);
    expect(s2LineKey(lit)).toBe("l5.s2.liveBothFixedLit");
    expect(lit.live).toBe(L5["l5.s2.liveBothFixedLit"]);
    expect(s2Prompt(lit)).toBeNull();
    // The jumper's other strip hole is still the intended fix only when nothing differs from the built board.
    expect(s2LineKey(step(s2Flipped(), move("jmpA", "d6")))).toBe("l5.s2.liveEquivalentLit");
  });

  it("Screen 2 lit another way gets the line that names no fix (Leo, Astra)", () => {
    // The short leg joins the jumper's row: the jumper never moved.
    const leg = step(s2Flipped(), move("ledB", "e7"));
    expect(leg.s2.tested).toBe(true);
    expect(leg.board.ends.jmpA).toBe("c7");
    expect(leg.live).toBe(L5["l5.s2.liveEquivalentLit"]);
    expect(s2Prompt(leg)).toBeNull();
    // The flip undone after the dark test, then the loop rerouted around the LED as it was dealt.
    const reroute = run(s2Flipped(), [{ type: "flipLed" }, move("resB", "c6"), move("jmpA", "c4")]);
    expect(reroute.board.ledFlipped).toBe(true);
    expect(reroute.s2.tested).toBe(true);
    expect(reroute.live).toBe(L5["l5.s2.liveEquivalentLit"]);
    // The short leg straight into the minus rail.
    const rail = step(s2Flipped(), move("ledB", "L-7"));
    expect(rail.s2.tested).toBe(true);
    expect(s2LineKey(rail)).toBe("l5.s2.liveEquivalentLit");
    for (const key of ["l5.s2.liveEquivalentLit", "l5.s2.studentDidNotHold"] as const) expect(L5[key]).not.toMatch(/jumper|off-row/);
  });

  it("Screen 4 round 1: an extra fault is neutral, and copper alone is the round's own prompt", () => {
    // Astra: flip the LED, then the plus clip onto copper. Nothing is to be restored.
    const extra = run(round(0), [{ type: "flipLed" }, { type: "toggleClip", lead: "plus" }]);
    expect(isLit(extra)).toBe(false);
    expect(s4LineKey(extra)).toBe("l5.s4.wrongOtherPart");
    expect(L5["l5.s4.wrongOtherPart"]).not.toMatch(/already correct|[Rr]estore/);
    // Round 1 as dealt (the plus clip alone on plastic) is the round's own prompt and no line.
    expect(s4LineKey(round(0))).toBeNull();
    // The minus clip pulled off as well, or instead: copper alone would light it, and the clip line says so
    // (review 7580d5c, Fable N2).
    const bothOff = step(round(0), { type: "toggleClip", lead: "minus" });
    expect(s4LineKey(bothOff)).toBe("l5.s4.wrongClipPlastic");
    const plusOn = step(bothOff, { type: "toggleClip", lead: "plus" });
    expect(s4LineKey(plusOn)).toBe("l5.s4.wrongClipPlastic");
    expect(step(plusOn, { type: "toggleClip", lead: "minus" }).s4.roundDone).toBe(true);
  });

  it("Screen 4 round 2: copper alone wins, either jumper end is the round's part, an equivalent row lights it", () => {
    // Astra: plus clip onto plastic, then the short leg into the jumper's row. Only the clip is left.
    const clip = run(round(1), [{ type: "toggleClip", lead: "plus" }, move("ledB", "e7")]);
    expect(isLit(clip)).toBe(false);
    expect(s4LineKey(clip)).toBe("l5.s4.wrongClipPlastic");
    expect(step(clip, { type: "toggleClip", lead: "plus" }).s4.roundDone).toBe(true);
    // Fable: jumper end 2 is the jumper too.
    const end2 = step(round(1), move("jmpB", "L-3"));
    expect(isLit(end2)).toBe(false);
    expect(s4LineKey(end2)).toBeNull();
    // Another sound part moved, beacon dark: neutral.
    expect(s4LineKey(step(round(1), move("resB", "d5")))).toBe("l5.s4.wrongOtherPart");
    // The short leg alone into row 7 lights it.
    const eq = step(round(1), move("ledB", "e7"));
    expect(eq.s4.roundDone).toBe(true);
    // Review e6200: another row is not "wrong row fixed"; it is the equivalent line.
    expect(eq.live).toBe(L5["l5.s4.round2SuccessEquivalent"]);
  });

  it("Screen 4 round 3: the LED's legs are the LED, and a reroute around it gets the equivalent line", () => {
    // Leo: short leg out, long leg across, short leg back. On the way the board is no longer the round's clean fault
    // (turning the LED alone would not light it), so the guidance is the neutral one (review 7580d5c, e6113).
    const a = step(round(2), move("ledA", "d7"));
    expect(s4LineKey(a)).toBe("l5.s4.wrongOtherPart");
    const b = step(a, move("ledB", "e4"));
    expect(s4LineKey(b)).toBe("l5.s4.wrongOtherPart");
    const c = step(b, move("ledA", "e6"));
    expect(c.s4.roundDone).toBe(true);
    expect(c.live).toBe(`${L5["l5.status.beaconLit"]} ${L5["l5.s4.round3Success"]}`);
    // Fable: e4 to d6, then e6 to e4.
    const f1 = step(round(2), move("ledA", "d6"));
    expect(s4LineKey(f1)).toBe("l5.s4.wrongOtherPart");
    const f2 = step(f1, move("ledB", "e4"));
    expect(f2.s4.roundDone).toBe(true);
    expect(s4LineKey(f2)).toBe("l5.s4.round3Success");
    // The flip itself.
    expect(step(round(2), { type: "flipLed" }).live).toBe(`${L5["l5.status.beaconLit"]} ${L5["l5.s4.round3Success"]}`);
    // Leo: the loop rerouted with the LED untouched.
    const r1 = step(round(2), move("resB", "d6"));
    expect(s4LineKey(r1)).toBe("l5.s4.wrongOtherPart");
    const r2 = step(r1, move("jmpA", "d4"));
    expect(r2.board.ledFlipped).toBe(true);
    expect(r2.s4.roundDone).toBe(true);
    expect(r2.live).toBe(L5["l5.s4.round3SuccessEquivalent"]);
    expect(screenDone(r2)).toBe(true);
    expect(L5["l5.s4.round3SuccessEquivalent"]).not.toMatch(/orientation fixed/);
    // The switch, the resistor cutoff and a rail short keep their own lines in every round.
    for (const n of [0, 1, 2]) {
      expect(s4LineKey(step(round(n), { type: "toggleSwitch" }))).toBe("l5.s4.wrongSwitchOff");
      // Round 1's plus clip is on plastic, so its rails cannot short until the clip is on copper.
      if (n > 0) expect(s4LineKey(step(round(n), move("jmpA", "L+1")))).toBe("l5.s5.rejectShort");
    }
  });

  it("after +30 a skip says the mastery is saved, with layouts unseen or used up, on screen and in the live line", () => {
    const skip4: Action[] = [{ type: "skip" }, { type: "skip" }, { type: "skip" }, { type: "skip" }];
    const mastered = solve(toS5("A"));
    expect(mastered.best).toBe("unaided");
    expect(mastered.seen).toEqual(["A"]);
    // Direct skip of a practice beacon, three layouts still unseen.
    const practice = step(mastered, { type: "deal" }, at(0));
    const direct = step(practice, { type: "skip" });
    expect(s5Result(direct)?.line).toBe(L5["l5.s5.skippedRecapMastered"]);
    expect(direct.live).toBe(L5["l5.s5.skippedRecapMastered"]);
    expect(s5Result(direct)?.best).toBe(L5["l5.s5.bestUnaided"]);
    expect(sessionXp(direct)).toBe(UNAIDED_XP);
    // Solved after an earlier screen was skipped, layouts still unseen.
    const prior = solve(run(step(mastered, { type: "restart" }), skip4, at(0)));
    expect(prior.result).toMatchObject({ outcome: "skipped", xp: 0 });
    expect(s5Result(prior)?.line).toBe(L5["l5.s5.skippedPriorSolvedMastered"]);
    expect(prior.live).toContain(L5["l5.s5.skippedPriorSolvedMastered"]);
    expect(prior.live).not.toMatch(/Replay from start without skipping to earn XP/);
    expect(sessionXp(prior)).toBe(UNAIDED_XP);
    // The same two routes with no mastery and every layout used up say exhausted, never mastered.
    let s = startLesson();
    for (let i = 0; i < 4; i++) s = step(solve(run(s, skip4, at(0))), { type: "restart" });
    const used = run(s, [...S1, ...S2, ...S3, ...S4], at(0));
    expect(used.best).toBeNull();
    const usedDirect = step(used, { type: "skip" });
    expect(s5Result(usedDirect)?.line).toBe(L5["l5.s5.skippedRecapExhausted"]);
    expect(usedDirect.live).toBe(L5["l5.s5.skippedRecapExhausted"]);
    const usedPrior = solve(run(s, skip4, at(0)));
    expect(s5Result(usedPrior)?.line).toBe(L5["l5.s5.skippedPriorSolvedExhausted"]);
    expect(usedPrior.live).toContain(L5["l5.s5.skippedPriorSolvedExhausted"]);
    // Mastery earned on the last unseen layout, then both routes after exhaustion: mastered, not exhausted.
    let m = startLesson();
    for (let i = 0; i < 3; i++) m = step(solve(run(m, skip4, at(0))), { type: "restart" });
    const last = solve(run(m, [...S1, ...S2, ...S3, ...S4], at(0)));
    expect(last.result).toMatchObject({ outcome: "unaided", xp: UNAIDED_XP });
    expect(last.seen.length).toBe(4);
    const lastDirect = step(step(last, { type: "deal" }, at(0)), { type: "skip" });
    expect(s5Result(lastDirect)?.line).toBe(L5["l5.s5.skippedRecapMastered"]);
    expect(lastDirect.live).toBe(L5["l5.s5.skippedRecapMastered"]);
    const lastPrior = solve(run(step(last, { type: "restart" }), skip4, at(0)));
    expect(s5Result(lastPrior)?.line).toBe(L5["l5.s5.skippedPriorSolvedMastered"]);
    expect(lastPrior.live).toContain(L5["l5.s5.skippedPriorSolvedMastered"]);
    // Negatives: no mastery, no mastered line. A first beacon skipped directly still promises XP.
    const fresh = step(toS5("B"), { type: "skip" });
    expect(s5Result(fresh)?.line).toBe(L5["l5.s5.skippedRecap"]);
    const assisted = solve(step(toS5("A"), { type: "hint" }));
    expect(assisted.best).toBe("assisted");
    const assistedPrior = solve(run(step(assisted, { type: "restart" }), skip4, at(0)));
    expect(s5Result(assistedPrior)?.line).toBe(L5["l5.s5.skippedPriorSolved"]);
    for (const view of [fresh, assistedPrior, usedDirect, usedPrior]) expect(view.live).not.toMatch(/mastery/);
  });

  it("a rail short's Hint 2 is the row check", () => {
    const short = run(toS5("B"), [{ type: "hint" }, { type: "hint" }, move("jmpA", "R+1")]);
    expect(evaluate(short.board)).toBe("shorted");
    expect(s5Hint(short)).toMatchObject({ level: 2, check: "row" });
  });
});

describe("review 7580d5c repairs (copy 0bac8f28)", () => {
  type End = (typeof END_IDS)[number];
  const move = (end: End, hole: string): Action => ({ type: "moveEnd", end, hole });
  const s2Flipped = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }, { type: "flipLed" }]);
  const round = (n: number) => {
    const fixes: Action[] = [{ type: "toggleClip", lead: "plus" }, { type: "advance" }, { type: "moveEnd", end: "jmpA", hole: "c6" }, { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const ROUND_TEXT = ["l5.s4.round1Text", "l5.s4.round2Text", "l5.s4.round3Text"] as const;
  const ROUND_PROMPT = ["l5.s4.round1Prompt", "l5.s4.round2Prompt", "l5.s4.round3Prompt"] as const;
  const ROUND_ZONE = ["insulation", "row", "led"] as const;
  const OFF = {
    switch: { prompt: "l5.s4.promptSwitchOn", line: "l5.s4.wrongSwitchOff", zone: "switch" },
    unprotected: { prompt: "l5.s2.test.promptCutoff", line: "l5.s4.wrongUnprotected", zone: "led" },
    shorted: { prompt: "l5.s2.test.promptCutoff", line: "l5.s5.rejectShort", zone: "board" },
    shortedOff: { prompt: "l5.s2.test.promptBeforePower", line: "l5.s5.warnShortOff", zone: "board" },
    unprotectedOff: { prompt: "l5.s2.test.promptBeforePower", line: "l5.s5.warnUnprotectedOff", zone: "led" },
    flipUnprotected: { prompt: "l5.s2.test.promptBeforeFlip", line: "l5.s5.warnFlipUnprotected", zone: "led" },
    clip: { prompt: "l5.s2.test.promptClipCopper", line: "l5.s4.wrongClipPlastic", zone: "insulation" },
    other: { prompt: "l5.s2.test.promptStillOpen", line: "l5.s4.wrongOtherPart", zone: null },
  } as const;
  /** Everything Screen 4 says and frames agrees with its one diagnosis. */
  const expectS4 = (s: Lesson, diagnosis: keyof typeof OFF | "clean") => {
    const view = s4View(s);
    expect(s4Diagnosis(s)).toBe(diagnosis);
    expect(view.diagnosis).toBe(diagnosis);
    if (diagnosis === "clean") {
      expect(view).toMatchObject({ text: L5[ROUND_TEXT[s.s4.round]], prompt: L5[ROUND_PROMPT[s.s4.round]], line: null, lineKey: null, zone: ROUND_ZONE[s.s4.round] });
      return;
    }
    const off = OFF[diagnosis];
    expect(view).toMatchObject({ text: L5[wiringFault(s.board) ? "l5.s2.test.textHazard" : "l5.s4.textChanged"], prompt: L5[off.prompt], lineKey: off.line, line: { tone: "hint", text: L5[off.line] }, zone: off.zone });
  };
  /** Every action one press can make on a live bench. */
  const pressActions = (s: Lesson): Action[] => [
    { type: "toggleSwitch" },
    { type: "flipLed" },
    ...LEAD_IDS.map((lead): Action => ({ type: "toggleClip", lead })),
    ...END_IDS.flatMap((end) => ALL_HOLES.filter((h) => !occupied(s.board).includes(h)).map((h) => move(end, h))),
  ];

  it("the three keys of 0bac8f28 and its changed lines are still in the copy", () => {
    expect(L5["l5.s4.textChanged"]).toMatch(/^The board changed from the starting fault\./);
    expect(L5["l5.s4.promptSwitchOn"]).toBe("Flip the power switch back on.");
    expect(L5["l5.part.powerFeedFixedLive"]).toMatch(/^\{part\} stays seated in this power rail/);
    for (const key of ["l5.s2.test.promptStillOpen", "l5.s2.test.nudgeStillOpen", "l5.s4.wrongOtherPart"] as const) expect(L5[key]).toMatch(/powered rails/);
    expect(L5["l5.s2.test.text"]).not.toMatch(/jumper/);
  });

  it("Screen 2 blames the row only when one strip end, moved alone into row 6, restores the light (Astra e6106, Leo e6113)", () => {
    const need = (s: Lesson) => [s2LineKey(s), s2Prompt(s)];
    const jumper = ["l5.s2.test.nudgeSecondFault", L5["l5.s2.test.promptJumper"]];
    const open = ["l5.s2.test.nudgeStillOpen", L5["l5.s2.test.promptStillOpen"]];
    // The screen's own second fault, and the same fault with sound parts moved inside their own strip or rail.
    expect(need(s2Flipped())).toEqual(jumper);
    for (const m of [move("jmpA", "c8"), move("jmpA", "a7"), move("jmpB", "L-3"), move("resB", "b4"), move("resA", "L+9"), move("ledA", "d4"), move("ledB", "a6")]) expect(need(step(s2Flipped(), m))).toEqual(jumper);
    // The jumper's ends exchanged: end 2 in a left strip, end 1 in the powered minus rail.
    expect(need(run(s2Flipped(), [move("jmpB", "b7"), move("jmpA", "L-2")]))).toEqual(jumper);
    // Astra: flip, L-6 to R-6, then c7 to c6. The row is right now and the rail is wrong: nothing is blamed.
    const wrongRail = step(s2Flipped(), move("jmpB", "R-6"));
    expect(need(wrongRail)).toEqual(open);
    const rowRight = step(wrongRail, move("jmpA", "c6"));
    expect(isLit(rowRight)).toBe(false);
    expect(need(rowRight)).toEqual(open);
    expect(rowRight.live).toContain(L5["l5.s2.test.nudgeStillOpen"]);
    expect(rowRight.live).not.toMatch(/wrong row/);
    // The rail put right alone lights it, the built way.
    const railBack = step(rowRight, move("jmpB", "L-6"));
    expect(railBack.s2.tested).toBe(true);
    expect(railBack.live).toBe(L5["l5.s2.liveBothFixedLit"]);
    // Row 6 across the trench, the unpowered plus-side rails and a second fault beside the jumper stay neutral.
    expect(need(step(s2Flipped(), move("jmpA", "f6")))).toEqual(open);
    expect(need(run(s2Flipped(), [move("jmpB", "R-6"), move("jmpA", "f6")]))).toEqual(open);
    expect(need(step(s2Flipped(), move("jmpB", "L+6")))).toEqual(open);
    expect(need(step(s2Flipped(), move("jmpA", "L+1")))).toEqual(["l5.s2.test.nudgeCutoff", L5["l5.s2.test.promptCutoff"]]);
    expect(need(step(s2Flipped(), move("ledB", "e8")))).toEqual(open);
    expect(need(step(s2Flipped(), move("resB", "c5")))).toEqual(open);
    // The LED turned back after the dark test with the jumper home: neutral, never "wrong row".
    expect(need(run(s2Flipped(), [move("jmpA", "c8"), { type: "flipLed" }, move("jmpA", "c6")]))).toEqual(open);
  });

  it("Screen 2, every board one and two presses from the dark first fix: a blamed row is one strip-end move from lit", () => {
    let blamed = 0;
    let neutral = 0;
    const check = (s: Lesson) => {
      if (s.s2.tested || !s.board.switchOn) return;
      const key = s2LineKey(s);
      const ends = (["jmpA", "jmpB"] as const).filter((end) => parseHole(s.board.ends[end])!.col.length === 1 && parseHole(s.board.ends[end])!.col <= "e");
      const oneMoveFixes = ends.some((end) => boardLit({ ...s.board, ends: { ...s.board.ends, [end]: "c6" } }));
      if (key === "l5.s2.test.nudgeSecondFault") {
        blamed++;
        expect(oneMoveFixes).toBe(true);
        expect(s.board.clips).toEqual({ plus: "copper", minus: "copper" });
        expect((["jmpA", "jmpB"] as const).some((end) => netOf(s.board.ends[end]) === "rail:L-")).toBe(true);
      } else if (key === "l5.s2.test.nudgeStillOpen") neutral++;
      // The prompt and the line never disagree.
      expect(s2Prompt(s)).toBe(L5[key === "l5.s2.test.nudgeSecondFault" ? "l5.s2.test.promptJumper" : key === "l5.s2.test.nudgeClipPlastic" ? "l5.s2.test.promptClipCopper" : key === "l5.s2.test.nudgeCutoff" ? "l5.s2.test.promptCutoff" : key?.startsWith("l5.s5.warn") ? "l5.s2.test.promptBeforePower" : "l5.s2.test.promptStillOpen"]);
    };
    const start = s2Flipped();
    for (const a of pressActions(start)) {
      const one = step(start, a);
      check(one);
      if (a.type !== "moveEnd" || a.end === "jmpA" || a.end === "jmpB") for (const b of pressActions(one)) if (b.type !== "moveEnd" || b.end === "jmpA" || b.end === "jmpB") check(step(one, b));
    }
    expect(blamed).toBeGreaterThan(100);
    expect(neutral).toBeGreaterThan(1000);
  });

  it("Screen 4: Professor's text, the prompt, the frame, the line and the live line come from one diagnosis (Astra e6106, Leo e6113)", () => {
    for (const n of [0, 1, 2]) expectS4(round(n), "clean");
    // Astra: round 2, plus clip onto plastic, then the short leg into the jumper's row. The clip is the one thing left,
    // so Professor no longer says copper is fine and the prompt no longer points at the connected jumper.
    const clip = run(round(1), [{ type: "toggleClip", lead: "plus" }, move("ledB", "e7")]);
    expectS4(clip, "clip");
    expect(s4View(clip).text).not.toBe(L5["l5.s4.round2Text"]);
    expect(s4View(clip).prompt).not.toBe(L5["l5.s4.round2Prompt"]);
    expect(clip.live).toContain(L5["l5.s4.wrongClipPlastic"]);
    // Lit by the short leg in row 7, not by the jumper: the equivalent line (review e6200).
    expect(step(clip, { type: "toggleClip", lead: "plus" }).live).toBe(L5["l5.s4.round2SuccessEquivalent"]);
    // Round 2: the jumper's strip end into the plus rail is a rail short; its rail end into the far minus rail is
    // neutral (the row is not the one thing left).
    const short = step(round(1), move("jmpA", "L+1"));
    expectS4(short, "shorted");
    expect(short.live).toContain(L5["l5.s5.rejectShort"]);
    const farRail = step(round(1), move("jmpB", "R-6"));
    expectS4(farRail, "other");
    expect(farRail.live).toContain(L5["l5.s4.wrongOtherPart"]);
    expectS4(step(farRail, move("jmpA", "c6")), "other");
    expectS4(step(farRail, move("jmpB", "L-6")), "clean");
    // Round 3: plus clip onto plastic, then the flip. Copper alone is left.
    const r3 = step(round(2), { type: "toggleClip", lead: "plus" });
    expectS4(r3, "other");
    const r3Flip = step(r3, { type: "flipLed" });
    expectS4(r3Flip, "clip");
    expect(r3Flip.live).toContain(L5["l5.s4.wrongClipPlastic"]);
    expect(step(r3Flip, { type: "toggleClip", lead: "plus" }).live).toBe(`${L5["l5.status.beaconLit"]} ${L5["l5.s4.round3Success"]}`);
    // Round 1 (Fable N2): the minus clip on plastic gets clip advice, with or without the plus clip.
    const minusOnly = run(round(0), [{ type: "toggleClip", lead: "minus" }, { type: "toggleClip", lead: "plus" }]);
    expect(minusOnly.board.clips).toEqual({ plus: "copper", minus: "plastic" });
    expectS4(minusOnly, "clip");
    expect(minusOnly.live).toContain(L5["l5.s4.wrongClipPlastic"]);
    expectS4(step(round(0), { type: "toggleClip", lead: "minus" }), "clip");
    // An extra fault beside a clip is neutral.
    expectS4(step(round(0), { type: "flipLed" }), "other");
    // Switch off, in every round, whatever else is wrong.
    for (const n of [0, 1, 2]) {
      const off = step(round(n), { type: "toggleSwitch" });
      expectS4(off, "switch");
      expect(off.live).toContain(L5["l5.s4.wrongSwitchOff"]);
      expectS4(step(off, { type: "toggleClip", lead: "minus" }), "switch");
      expectS4(step(off, { type: "toggleSwitch" }), "clean");
    }
    // The safety cutoff: an unprotected LED frames the LED and resistor, a rail short frames every hole.
    const bare = run(round(1), [move("ledA", "L+2"), move("jmpA", "c6")]);
    expect(evaluate(bare.board)).toBe("unprotected");
    expectS4(bare, "unprotected");
    expect(bare.live).toContain(L5["l5.s4.wrongUnprotected"]);
    expectS4(step(round(2), move("jmpA", "L+1")), "shorted");
  });

  it("Screen 4: a sound part moved inside its own strip or rail changes nothing that is said (Fable N1)", () => {
    for (const n of [0, 1, 2]) {
      const start = round(n);
      let sameNet = 0;
      for (const end of END_IDS)
        for (const h of ALL_HOLES) {
          if (occupied(start.board).includes(h) || netOf(h) !== netOf(start.board.ends[end])) continue;
          const moved = step(start, move(end, h));
          sameNet++;
          expectS4(moved, "clean");
          expect(moved.live).not.toContain(L5["l5.s4.wrongOtherPart"]);
        }
      expect(sameNet).toBeGreaterThan(20);
    }
    // Fable's repro: round 2, resistor leg 2 from c4 to b4.
    expect(s4LineKey(step(round(1), move("resB", "b4")))).toBeNull();
    // Round 2: any left strip but row 6 is still the wrong row, from either jumper end.
    expectS4(step(round(1), move("jmpA", "c8")), "clean");
    expectS4(run(round(1), [move("jmpB", "b7"), move("jmpA", "L-2")]), "clean");
  });

  it("Screen 4, every board one and two presses into each round: what is said is true of the circuit", () => {
    const seen = new Set<string>();
    const bad: string[] = [];
    const check = (s: Lesson) => {
      const d = s4Diagnosis(s)!;
      seen.add(`${s.s4.round}:${d}`);
      const view = s4View(s);
      const fail = (why: string) => bad.length < 20 && bad.push(`round ${s.s4.round + 1} ${d}: ${why} ${JSON.stringify(s.board)}`);
      const lit = boardLit(s.board);
      if (d === "done") {
        if (!lit || view.prompt !== null || view.zone !== null || view.line?.tone !== "ok") fail("done view");
        // Review e6196, e6200: a lit round orders nothing more, and names its own fix only when the board shows it.
        if (view.text !== L5["l5.s4.textDone"]) fail("done text");
        const nets = (b: Board, ends: readonly End[]) => ends.map((e) => netOf(b.ends[e])).sort().join();
        const long = (b: Board) => netOf(b.ends[b.ledFlipped ? "ledB" : "ledA"]);
        const short = (b: Board) => netOf(b.ends[b.ledFlipped ? "ledA" : "ledB"]);
        if (s.s4.round === 1) {
          const built = nets(s.board, ["resA", "resB"]) === nets(BENCH_BOARD, ["resA", "resB"]) && nets(s.board, ["jmpA", "jmpB"]) === nets(BENCH_BOARD, ["jmpA", "jmpB"]) && long(s.board) === long(BENCH_BOARD) && short(s.board) === short(BENCH_BOARD);
          if (view.lineKey !== (built ? "l5.s4.round2Success" : "l5.s4.round2SuccessEquivalent")) fail("round 2 success line");
        }
        // "LED orientation fixed" is said only of an LED whose legs changed strips since the round began.
        if (s.s4.round === 2 && view.lineKey === "l5.s4.round3Success" && long(s.board) === long(s.start) && short(s.board) === short(s.start)) fail("round 3 success with the LED as dealt");
        if (s.s4.round === 2 && view.lineKey !== "l5.s4.round3Success" && view.lineKey !== "l5.s4.round3SuccessEquivalent") fail("round 3 line");
        return;
      }
      if (lit) fail("lit but not done");
      // One diagnosis, five outputs.
      if (d === "clean") {
        if (view.text !== L5[ROUND_TEXT[s.s4.round]] || view.prompt !== L5[ROUND_PROMPT[s.s4.round]] || view.lineKey !== null || view.line !== null || view.zone !== ROUND_ZONE[s.s4.round]) fail("clean view");
      } else {
        const off = OFF[d];
        if (view.text !== L5[/^(shorted|unprotected|shortedOff|unprotectedOff|flipUnprotected)$/.test(d) ? "l5.s2.test.textHazard" : "l5.s4.textChanged"] || view.prompt !== L5[off.prompt] || view.lineKey !== off.line || view.line?.text !== L5[off.line] || view.zone !== off.zone) fail("off view");
      }
      // And each is true of the circuit.
      const copper = { ...s.board, clips: { plus: "copper", minus: "copper" } as const };
      const plastic = LEAD_IDS.some((lead) => s.board.clips[lead] === "plastic");
      const circuit = evaluate(s.board);
      // A hazard waiting with the power cut comes before the switch and the clips (review c935d0c).
      if (d === "shortedOff" || d === "unprotectedOff") {
        if (cutoff(s.board) || `${hazard(s.board)}Off` !== d) fail("waiting hazard");
        return;
      }
      if (hazard(s.board) && !cutoff(s.board)) fail("a waiting hazard was not named");
      // A reversed LED across the rails with no resistor comes next (review 9837b40).
      if ((d === "flipUnprotected") !== flipHazard(s.board)) fail("flip hazard");
      if (d === "flipUnprotected") return;
      if ((d === "switch") === s.board.switchOn) fail("switch");
      if ((d === "unprotected" || d === "shorted") !== (circuit === "unprotected" || circuit === "shorted") || ((d === "unprotected" || d === "shorted") && circuit !== d)) fail("cutoff");
      if (d === "clip" && !(plastic && boardLit(copper))) fail("clip");
      if (d === "clean") {
        // The round's own repair, alone, lights it.
        const fixes = s.s4.round === 0 ? boardLit({ ...s.board, clips: { ...s.board.clips, plus: "copper" } }) : s.s4.round === 1 ? (["jmpA", "jmpB"] as const).some((end) => boardLit({ ...s.board, ends: { ...s.board.ends, [end]: "c6" } })) : boardLit({ ...s.board, ledFlipped: !s.board.ledFlipped });
        if (!fixes) fail("clean is not one repair from lit");
      }
      if (d === "other" && plastic && boardLit(copper)) fail("other hides a clip");
    };
    for (const n of [0, 1, 2]) {
      const start = round(n);
      for (const a of pressActions(start)) {
        const one = step(start, a);
        check(one);
        // The live line carries the same line the rail shows.
        const key = s4LineKey(one);
        if (key && !one.live.includes(L5[key])) bad.push(`live lacks ${key}`);
        if (one.s4.roundDone) continue;
        for (const b of pressActions(one)) if (b.type !== "moveEnd" || a.type !== "moveEnd" || b.end !== a.end) check(step(one, b));
      }
    }
    expect(bad).toEqual([]);
    for (const d of ["0:clean", "0:clip", "0:other", "0:switch", "1:clean", "1:clip", "1:other", "1:switch", "1:shorted", "1:unprotected", "1:done", "2:clean", "2:clip", "2:other", "2:shorted", "2:done"]) expect(seen).toContain(d);
  }, 180_000);

  it("Screen 4 round 3: the success line follows the strips the LED's legs sit in (Neon e6109)", () => {
    // Neon: the short leg shifted inside its own strip, then the loop rerouted around the reversed LED.
    const shifted = step(round(2), move("ledA", "d4"));
    expectS4(shifted, "clean");
    const lit = run(shifted, [move("jmpA", "a4"), move("resB", "c6")]);
    expect(lit.board.ledFlipped).toBe(true);
    expect(lit.s4.roundDone).toBe(true);
    expect(lit.live).toBe(L5["l5.s4.round3SuccessEquivalent"]);
    expect(s4View(lit).line).toEqual({ tone: "ok", text: L5["l5.s4.round3SuccessEquivalent"] });
    // Both legs shifted inside their strips, same reroute.
    expect(run(round(2), [move("ledA", "a4"), move("ledB", "b6"), move("jmpA", "b4"), move("resB", "c6")]).live).toBe(L5["l5.s4.round3SuccessEquivalent"]);
    // The flip after a same-strip shift is still the LED turned around.
    expect(run(shifted, [{ type: "flipLed" }]).live).toBe(`${L5["l5.status.beaconLit"]} ${L5["l5.s4.round3Success"]}`);
    // Legs exchanged by hand.
    expect(run(round(2), [move("ledA", "d6"), move("ledB", "e4")]).live).toBe(`${L5["l5.status.beaconLit"]} ${L5["l5.s4.round3Success"]}`);
  });

  it("the shared diagnosis names a part only when that one repair lights the board", () => {
    expect(diagnose(roundBoard(0), BENCH_BOARD)).toBe("clip");
    expect(diagnose(roundBoard(1), BENCH_BOARD)).toBe("row");
    expect(diagnose(roundBoard(2), BENCH_BOARD)).toBe("led");
    expect(diagnose(BENCH_BOARD, BENCH_BOARD)).toBe("lit");
    expect(diagnose({ ...BENCH_BOARD, switchOn: false }, BENCH_BOARD)).toBe("switch");
    expect(diagnose(withFaults(BENCH_BOARD, [{ type: "clip", lead: "minus" }, { type: "led" }]), BENCH_BOARD)).toBe("open");
    expect(diagnose(withFaults(BENCH_BOARD, [{ type: "move", end: "jmpA", hole: "f6" }]), BENCH_BOARD)).toBe("open");
    expect(diagnose(withFaults(BENCH_BOARD, [{ type: "move", end: "jmpB", hole: "R-6" }]), BENCH_BOARD)).toBe("open");
  });
});

describe("review 2819465 repairs (copy 52e10d47)", () => {
  type End = (typeof END_IDS)[number];
  const move = (end: End, hole: string): Action => ({ type: "moveEnd", end, hole });
  const flip: Action = { type: "flipLed" };
  const clip = (lead: (typeof LEAD_IDS)[number]): Action => ({ type: "toggleClip", lead });
  const s2Flipped = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }, flip]);
  const round = (n: number) => {
    const fixes: Action[] = [clip("plus"), { type: "advance" }, move("jmpA", "c6"), { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const hint2 = (s: Lesson) => run(s, [{ type: "hint" }, { type: "hint" }]);
  const H = { switch: L5["l5.s5.hint2Switch"], insulation: L5["l5.s5.hint2Insulation"], row: L5["l5.s5.hint2Row"], led: L5["l5.s5.hint2Led"], short: L5["l5.s5.hint2Short"], bare: L5["l5.s5.hint2Unprotected"] };

  it("the copy is 52e10d47: two new keys and the changed lines", () => {
    expect(L5["l5.s4.textDone"]).toMatch(/^This practice check is complete\./);
    expect(L5["l5.s4.round2SuccessEquivalent"]).toMatch(/^Protected loop restored and beacon lit\./);
    for (const key of ["l5.s4.chipRound1Done", "l5.s4.chipRound2Done", "l5.s4.chipRound3Done"] as const) expect(L5[key]).toMatch(/: done$/);
    for (const key of ["l5.s5.hint2Row", "l5.s3.check3Caption", "l5.s3.check3Btn"] as const) expect(L5[key]).toMatch(/[Pp]owered/);
    for (const key of ["l5.s2.test.nudgeClipPlastic", "l5.s4.wrongClipPlastic", "l5.s5.hint2Insulation"] as const) expect(L5[key]).toMatch(/every (power|wire) clip/);
    // Fable F2: the neutral lines no longer say "dark" after the action line already has.
    for (const key of ["l5.s2.test.nudgeStillOpen", "l5.s4.wrongOtherPart"] as const) expect(L5[key]).toMatch(/^A fault is still on the board\./);
  });

  it("a dark move says dark once (Fable F2)", () => {
    const dark = (text: string) => (text.match(/\bdark\b/g) ?? []).length;
    const s2 = step(s2Flipped(), move("jmpB", "R-6"));
    expect(s2.live).toContain(L5["l5.s2.test.nudgeStillOpen"]);
    expect(dark(s2.live)).toBe(1);
    const s4 = step(round(1), move("resB", "d5"));
    expect(s4.live).toContain(L5["l5.s4.wrongOtherPart"]);
    expect(dark(s4.live)).toBe(1);
    const s5 = step(toS5("B"), flip);
    expect(dark(s5.live)).toBe(1);
  });

  it("Screen 4: a lit round shows the done text and no order, in every round and by every route (Astra e6189, Leo e6196)", () => {
    const done = (s: Lesson, line: keyof typeof L5) => {
      expect(s.s4.roundDone).toBe(true);
      expect(s4View(s)).toMatchObject({ diagnosis: "done", text: L5["l5.s4.textDone"], prompt: null, zone: null, lineKey: line, line: { tone: "ok", text: L5[line] } });
      expect(s.live).toBe(line === "l5.s4.round3Success" ? `${L5["l5.status.beaconLit"]} ${L5[line]}` : L5[line]);
    };
    done(step(round(0), clip("plus")), "l5.s4.round1Success");
    // Round 2: the built wiring, and the same wiring with ends slid along their own strip or rail.
    done(step(round(1), move("jmpA", "c6")), "l5.s4.round2Success");
    done(step(round(1), move("jmpA", "a6")), "l5.s4.round2Success");
    done(run(round(1), [move("jmpB", "L-2"), move("resA", "L+9"), move("ledA", "d4"), move("jmpA", "b6")]), "l5.s4.round2Success");
    done(run(round(1), [move("jmpB", "b6"), move("jmpA", "L-1")]), "l5.s4.round2Success");
    // Round 2 by another row: the short leg to row 7 (Leo), the short leg straight into the minus rail.
    done(step(round(1), move("ledB", "e7")), "l5.s4.round2SuccessEquivalent");
    done(step(round(1), move("ledB", "L-7")), "l5.s4.round2SuccessEquivalent");
    // Round 3: the flip, the legs exchanged by hand, the flip with a leg slid along its strip.
    done(step(round(2), flip), "l5.s4.round3Success");
    done(run(round(2), [move("ledA", "d6"), move("ledB", "e4")]), "l5.s4.round3Success");
    done(run(round(2), [move("ledB", "d6"), flip]), "l5.s4.round3Success");
    // Round 3 rerouted around the reversed LED: Astra (e4 to d4, c4 to b6, c6 to b4) and Leo (c4 to c7, e6 to e7, c6 to c4).
    done(run(round(2), [move("ledA", "d4"), move("resB", "b6"), move("jmpA", "b4")]), "l5.s4.round3SuccessEquivalent");
    done(run(round(2), [move("resB", "c7"), move("ledB", "e7"), move("jmpA", "c4")]), "l5.s4.round3SuccessEquivalent");
    // Flipped, then the legs put back in the strips they were dealt in and the loop rerouted: no fix is named.
    done(run(round(2), [move("resB", "b6"), flip, move("ledA", "d6"), move("ledB", "d4"), move("jmpA", "b4")]), "l5.s4.round3SuccessEquivalent");
    expect(L5["l5.s4.textDone"]).not.toMatch(/[Ff]lip|[Mm]ove/);
  });

  it("Screen 4 clip advice off the round's path asks for every clip; one or two clips on plastic (Leo e6196, e6200)", () => {
    const view = (s: Lesson) => s4View(s);
    const every = { diagnosis: "clip", text: L5["l5.s4.textChanged"], prompt: L5["l5.s2.test.promptClipCopper"], lineKey: "l5.s4.wrongClipPlastic", zone: "insulation" };
    // Round 1: its own plus clip alone is the round's words; the minus clip, or both, is the off-path advice.
    expect(view(round(0))).toMatchObject({ diagnosis: "clean", prompt: L5["l5.s4.round1Prompt"], lineKey: null });
    const both = step(round(0), clip("minus"));
    expect(view(both)).toMatchObject(every);
    expect(both.live).toContain(L5["l5.s4.wrongClipPlastic"]);
    const minusOnly = step(both, clip("plus"));
    expect(view(minusOnly)).toMatchObject(every);
    expect(step(minusOnly, clip("minus")).s4.roundDone).toBe(true);
    // Rounds 2 and 3, the round's fix made with one clip and with two on plastic.
    for (const [n, fix] of [[1, move("jmpA", "c6")], [2, flip]] as const) {
      const one = run(round(n), [clip("plus"), fix]);
      expect(view(one)).toMatchObject(every);
      const two = step(one, clip("minus"));
      expect(view(two)).toMatchObject(every);
      expect(run(two, [clip("plus"), clip("minus")]).s4.roundDone).toBe(true);
    }
    expect(L5["l5.s2.test.promptClipCopper"]).toMatch(/every power clip/);
  });

  it("Screen 5 Hint 2 follows the board and is said once when it changes (Astra e6189, Neon e6197)", () => {
    // Astra: layout B, flip, R-5 to R+5, h6 to h5, then both hints. The rail lead is in the wrong rail: check 3, whose
    // words now take in the powered rails.
    const astra = hint2(run(toS5("B"), [flip, move("jmpB", "R+5"), move("jmpA", "h5")]));
    expect(s5Hint(astra)).toMatchObject({ level: 2, check: "row", text: H.row });
    expect(H.row).toMatch(/powered plus and minus rails/);
    expect(H.row).not.toMatch(/wrong row/);
    expect(astra.live).toBe(H.row);
    // Neon's sequence on that board: each change of the open hint is said once, after the hardware line.
    const said = (s: Lesson, a: Action, hint: string | null) => {
      const next = step(s, a);
      const others = Object.values(H).filter((h) => h !== hint);
      if (hint) {
        expect(next.live.endsWith(hint)).toBe(true);
        expect(next.live.split(hint).length).toBe(2);
        expect(s5Hint(next)?.text).toBe(hint);
      }
      for (const h of others) expect(next.live).not.toContain(h);
      expect(next.live).not.toBe("");
      return next;
    };
    let s = said(astra, clip("plus"), H.insulation);
    s = said(s, clip("minus"), null); // both on plastic: still check 2, not said again
    s = said(s, clip("minus"), null);
    s = said(s, clip("plus"), H.row);
    s = said(s, { type: "toggleSwitch" }, H.switch);
    s = said(s, { type: "toggleSwitch" }, H.row);
    s = said(s, flip, null); // reversed again, rail still wrong: check 3 holds, not said again
    s = said(s, move("jmpB", "R-5"), H.led);
    // A rail short: the move, the cutoff line, then the changed hint, each once.
    const short = said(s, move("jmpA", "R+1"), H.short);
    expect(short.live).toContain(L5["l5.s5.rejectShort"]);
    expect(short.live.indexOf(L5["l5.s5.rejectShort"])).toBeLessThan(short.live.indexOf(H.short));
    expect(statusPill(short)).toBe(L5["l5.status.cutoffTripped"]);
    // Leo: layout B with the jumper's rail end in the unpowered left minus rail is check 3 too.
    const unpowered = hint2(step(toS5("B"), move("jmpB", "L-5")));
    expect(s5Hint(unpowered)).toMatchObject({ level: 2, check: "row", text: H.row });
    // One repair of two, hint open: A clip to copper (2 to 4), B h6 to h5 (3 to 4).
    const a = hint2(toS5("A"));
    expect(s5Hint(a)?.check).toBe("insulation");
    said(a, clip("plus"), H.led);
    const b = hint2(toS5("B"));
    expect(s5Hint(b)?.check).toBe("row");
    said(b, move("jmpA", "h5"), H.led);
    // Hint 1 open, or no hint: a move never speaks a hint. The solve never does either.
    for (const start of [toS5("B"), step(toS5("B"), { type: "hint" })]) for (const h of Object.values(H)) expect(step(start, move("jmpA", "h5")).live).not.toContain(h);
    const solved = run(b, [move("jmpA", "h5"), flip]);
    expect(solved.attempt!.solved).toBe(true);
    for (const h of Object.values(H)) expect(solved.live).not.toContain(h);
    // A hinted layout stays assisted through all of it.
    expect(solved.result).toMatchObject({ outcome: "assisted", xp: ASSISTED_XP });
  });
});

describe("review c935d0c fault recovery (copy 3b0c791d)", () => {
  type End = (typeof END_IDS)[number];
  const move = (end: End, hole: string): Action => ({ type: "moveEnd", end, hole });
  const from = (s: Lesson, hole: string, to: string): Action => move(END_IDS.find((id) => s.board.ends[id] === hole)!, to);
  const flip: Action = { type: "flipLed" };
  const sw: Action = { type: "toggleSwitch" };
  const clip = (lead: (typeof LEAD_IDS)[number]): Action => ({ type: "toggleClip", lead });
  const s2Flipped = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }, flip]);
  const round = (n: number) => {
    const fixes: Action[] = [clip("plus"), { type: "advance" }, move("jmpA", "c6"), { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const hint2 = (s: Lesson) => run(s, [{ type: "hint" }, { type: "hint" }]);
  const count = (text: string, part: string) => text.split(part).length - 1;
  const BEFORE = L5["l5.s2.test.promptBeforePower"];
  const SHORT_OFF = L5["l5.s5.warnShortOff"];
  const BARE_OFF = L5["l5.s5.warnUnprotectedOff"];
  const POWER = [L5["l5.s2.test.promptSwitchOn"], L5["l5.s2.test.nudgeSwitchOn"], L5["l5.s4.promptSwitchOn"], L5["l5.s4.wrongSwitchOff"], L5["l5.s5.hint2Switch"], L5["l5.s5.hint2Insulation"], L5["l5.s2.test.promptClipCopper"]];
  /** Nothing on screen or said asks for power or copper. */
  const asksPower = (s: Lesson): string | null => {
    const shown = [s.live, s2Prompt(s), s2LineKey(s) && L5[s2LineKey(s)!], s4View(s).prompt, s4View(s).line?.text, s5Hint(s)?.text].filter(Boolean).join(" | ");
    return POWER.find((p) => shown.includes(p)) ?? null;
  };

  it("the recovery keys of copy 3b0c791d, as reworded by 3fef6a64, and the Screen 5 entry line", () => {
    expect(BEFORE).toBe("Fix the wiring fault before restoring power.");
    expect(SHORT_OFF).toMatch(/so remove it first\.$/);
    expect(BARE_OFF).toMatch(/so put the resistor in line first\.$/);
    expect(L5["l5.s5.neutralInitial"]).toMatch(/powered rails, shared strips/);
  });

  it("no dealt board carries a hazard, and none shows a warning or a changed prompt", () => {
    for (const id of VARIANT_IDS) {
      expect(hazard(variantBoard(id))).toBeNull();
      const s = toS5(id);
      expect(s5ObservationKey(s)).toBe("l5.s5.neutralInitial");
      expect(hint2(s).live).not.toContain("before restoring power");
    }
    for (const r of [0, 1, 2]) {
      expect(hazard(roundBoard(r))).toBeNull();
      expect(s4Diagnosis(round(r))).toBe("clean");
    }
    const s2 = run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }]);
    expect(hazard(s2.board)).toBeNull();
    expect(s2Prompt(s2)).toBe(L5["l5.s2.test.prompt"]);
    expect(s2LineKey(s2)).toBeNull();
  });

  it("Screen 4 round 2 (Astra): a rail short, power cut by the switch or a clip, never asks for power back", () => {
    for (const cut of [sw, clip("plus"), clip("minus")]) {
      const shorted = step(round(1), move("jmpA", "L+1"));
      expect(s4Diagnosis(shorted)).toBe("shorted");
      expect(s4View(shorted).prompt).toBe(L5["l5.s2.test.promptCutoff"]);
      expect(statusPill(shorted)).toBe(L5["l5.status.cutoffTripped"]);
      const off = step(shorted, cut);
      // The status stays what the bench shows: off or dark, never a cutoff with no power.
      expect(statusPill(off)).toBe(cut === sw ? L5["l5.status.beaconOff"] : L5["l5.status.beaconDark"]);
      expect(s4View(off)).toMatchObject({ diagnosis: "shortedOff", text: L5["l5.s2.test.textHazard"], prompt: BEFORE, lineKey: "l5.s5.warnShortOff", zone: "board" });
      expect(count(off.live, SHORT_OFF)).toBe(1);
      expect(asksPower(off)).toBeNull();
      // Following the old prompt would trip it again; the lesson no longer gives it.
      expect(evaluate(step(off, cut).board)).toBe("shorted");
      // Cleared while the power is cut: the ask for power (or copper) returns, once.
      const cleared = step(off, move("jmpA", "c7"));
      expect(s4Diagnosis(cleared)).toBe(cut === sw ? "switch" : "other");
      expect(cleared.live).not.toContain("before restoring power");
      const back = step(cleared, cut);
      expect(s4Diagnosis(back)).toBe("clean");
      expect(evaluate(back.board)).toBe("open");
    }
  });

  it("Screen 4: a hazard wired while the power is already cut is caught before any ask for power", () => {
    // Astra: switch off, the LED's longer leg into the plus rail and the jumper home: no resistor in the LED's path.
    let s = step(round(1), sw);
    expect(s4Diagnosis(s)).toBe("switch");
    s = step(s, from(s, "e4", "L+2"));
    s = step(s, move("jmpA", "c6"));
    expect(s4View(s)).toMatchObject({ diagnosis: "unprotectedOff", prompt: BEFORE, lineKey: "l5.s5.warnUnprotectedOff", zone: "led", text: L5["l5.s2.test.textHazard"] });
    expect(count(s.live, BARE_OFF)).toBe(1);
    expect(asksPower(s)).toBeNull();
    expect(evaluate(step(s, sw).board)).toBe("unprotected");
    // Round 3 with a clip pulled first, then a short.
    let r3 = step(round(2), clip("minus"));
    r3 = step(r3, move("jmpA", "L+3"));
    expect(s4View(r3)).toMatchObject({ diagnosis: "shortedOff", prompt: BEFORE, zone: "board" });
    expect(asksPower(r3)).toBeNull();
    // Active unprotected keeps its own line and the LED frame.
    const live = step(s, sw);
    expect(s4View(live)).toMatchObject({ diagnosis: "unprotected", prompt: L5["l5.s2.test.promptCutoff"], lineKey: "l5.s4.wrongUnprotected", zone: "led" });
  });

  it("Screen 2 Test: the cutoff, then the waiting hazard, come before the switch and every other ask", () => {
    for (const cut of [sw, clip("plus")]) {
      const shorted = step(s2Flipped(), move("jmpA", "L+1"));
      expect(s2Prompt(shorted)).toBe(L5["l5.s2.test.promptCutoff"]);
      expect(s2LineKey(shorted)).toBe("l5.s2.test.nudgeCutoff");
      const off = step(shorted, cut);
      expect(s2Prompt(off)).toBe(BEFORE);
      expect(s2LineKey(off)).toBe("l5.s5.warnShortOff");
      expect(count(off.live, SHORT_OFF)).toBe(1);
      expect(asksPower(off)).toBeNull();
      const cleared = step(off, move("jmpA", "c7"));
      expect(s2Prompt(cleared)).toBe(cut === sw ? L5["l5.s2.test.promptSwitchOn"] : L5["l5.s2.test.promptStillOpen"]);
      expect(evaluate(step(cleared, cut).board)).toBe("open");
    }
    // Wired while off, with no resistor in the LED's path.
    let s = step(s2Flipped(), sw);
    s = step(s, from(s, "e4", "L+2"));
    s = step(s, move("jmpA", "c6"));
    expect(s2Prompt(s)).toBe(BEFORE);
    expect(s2LineKey(s)).toBe("l5.s5.warnUnprotectedOff");
    expect(asksPower(s)).toBeNull();
  });

  it("Screen 5 D (Astra): a rail short with a clip pulled keeps Hint 2 on Check 3 over both rail pairs", () => {
    let s = hint2(toS5("D"));
    s = step(s, from(s, "h9", "R+3"));
    expect(evaluate(s.board)).toBe("shorted");
    expect(s5ObservationKey(s)).toBe("l5.s5.rejectShort");
    expect(s5Hint(s)).toMatchObject({ level: 2, check: "row", text: L5["l5.s5.hint2Short"] });
    for (const cut of [clip("plus"), sw]) {
      const off = step(s, cut);
      expect(evaluate(off.board)).not.toBe("shorted");
      expect(s5ObservationKey(off)).toBe("l5.s5.warnShortOff");
      expect(s5Hint(off)).toMatchObject({ level: 2, check: "row" });
      expect(count(off.live, SHORT_OFF)).toBe(1);
      // Hint 2 did not change, so it is not said again.
      expect(off.live).not.toContain(L5["l5.s5.hint2Row"]);
      expect(asksPower(off)).toBeNull();
      // Cleared while the power is cut: Check 1 or Check 2 returns and is said once.
      const cleared = step(off, from(off, "R+3", "h9"));
      const want = cut === sw ? L5["l5.s5.hint2Switch"] : L5["l5.s5.hint2Insulation"];
      expect(s5Hint(cleared)?.text).toBe(want);
      expect(count(cleared.live, want)).toBe(1);
      expect(cleared.live).not.toContain("before restoring power");
      expect(s5ObservationKey(cleared)).toBe("l5.s5.neutralStillDark");
      const again = step(cleared, clip("minus"));
      expect(count(again.live, want)).toBe(cut === sw ? 0 : 0);
      expect(cutoff(step(cleared, cut).board)).toBe(false);
    }
  });

  it("Screen 5 B (Astra): an LED with no resistor keeps Hint 2 on Check 4, tripped or waiting", () => {
    let s = hint2(toS5("B"));
    s = step(s, from(s, "h6", "h5"));
    s = step(s, from(s, "f3", "R-2"));
    s = step(s, from(s, "f5", "R+2"));
    const c = evaluate(s.board);
    const live = c === "unprotected" ? s : step(s, flip);
    expect(evaluate(live.board)).toBe("unprotected");
    expect(s5ObservationKey(live)).toBe("l5.s5.rejectUnprotected");
    expect(s5Hint(live)).toMatchObject({ check: "led" });
    const off = step(live, sw);
    expect(s5ObservationKey(off)).toBe("l5.s5.warnUnprotectedOff");
    expect(s5Hint(off)).toMatchObject({ check: "led", text: L5["l5.s5.hint2Unprotected"] });
    expect(count(off.live, BARE_OFF)).toBe(1);
    expect(asksPower(off)).toBeNull();
    expect(evaluate(step(off, sw).board)).toBe("unprotected");
    // Without a hint open the warning still shows and is said.
    let bare = toS5("B");
    for (const [a, b] of [["h6", "h5"], ["f3", "R-2"], ["f5", "R+2"]]) bare = step(bare, from(bare, a, b));
    if (evaluate(bare.board) !== "unprotected") bare = step(bare, flip);
    bare = step(bare, clip("minus"));
    expect(s5ObservationKey(bare)).toBe("l5.s5.warnUnprotectedOff");
    expect(bare.live).toContain(BARE_OFF);
    expect(bare.attempt?.solved).toBe(false);
  });

  it("no guidance on Screens 2, 4 or 5 ever sends the learner into the cutoff (random walks, every suggested move made)", () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
    const copper = (b: Board): Board => ({ ...b, clips: { plus: "copper", minus: "copper" } });
    const randomAction = (s: Lesson): Action => {
      const r = rnd();
      if (r < 0.2) return sw;
      if (r < 0.4) return clip(pick(LEAD_IDS));
      if (r < 0.5) return flip;
      const full = occupied(s.board);
      // Bias toward the rails, where the hazards are.
      const holes = ALL_HOLES.filter((h) => !full.includes(h) && (rnd() < 0.5 || /^[LR]/.test(h)));
      return move(pick(END_IDS), pick(holes.length ? holes : ALL_HOLES.filter((h) => !full.includes(h))));
    };
    const starts: (() => Lesson)[] = [s2Flipped, () => round(0), () => round(1), () => round(2), ...VARIANT_IDS.map((id) => () => hint2(toS5(id))), ...VARIANT_IDS.map((id) => () => toS5(id))];
    let hazards = 0;
    let suggested = 0;
    for (const start of starts)
      for (let walk = 0; walk < 200; walk++) {
        let s = start();
        for (let i = 0; i < 40; i++) {
          const next = step(s, randomAction(s));
          if (next === s) continue;
          s = next;
          if (isLit(s) || s.attempt?.solved || s.s4.roundDone || s.s2.tested) break;
          const b = s.board;
          const waiting = hazard(b) && !cutoff(b);
          if (hazard(b)) hazards++;
          // What the screen suggests, made for real.
          const texts = [s2Prompt(s), s.screen === "s2" && s2LineKey(s) ? L5[s2LineKey(s)!] : null, s.screen === "s4" ? s4View(s).prompt : null, s.screen === "s4" ? s4View(s).line?.text : null, s5Hint(s)?.text].filter(Boolean) as string[];
          const says = (key: keyof typeof L5) => texts.includes(L5[key]);
          if (says("l5.s2.test.promptSwitchOn") || says("l5.s4.promptSwitchOn") || says("l5.s5.hint2Switch")) {
            suggested++;
            expect(b.switchOn).toBe(false);
            expect(cutoff({ ...b, switchOn: true })).toBe(false);
            expect(cutoff(copper({ ...b, switchOn: true }))).toBe(false);
          }
          if (says("l5.s2.test.promptClipCopper") || says("l5.s4.round1Prompt") || says("l5.s5.hint2Insulation") || says("l5.s4.wrongClipPlastic") || says("l5.s2.test.nudgeClipPlastic")) {
            suggested++;
            expect(cutoff(copper(b))).toBe(false);
            expect(cutoff(copper({ ...b, switchOn: true }))).toBe(false);
          }
          if (says("l5.s4.round3Prompt")) expect(cutoff({ ...b, ledFlipped: !b.ledFlipped })).toBe(false);
          if (waiting) {
            expect(asksPower(s)).toBeNull();
            if (s.screen === "s2") expect(s2Prompt(s)).toBe(BEFORE);
            if (s.screen === "s4") expect(s4View(s).prompt).toBe(BEFORE);
            if (s.screen === "s5") {
              expect(["l5.s5.warnShortOff", "l5.s5.warnUnprotectedOff"]).toContain(s5ObservationKey(s));
              if (s5Hint(s)?.level === 2) expect(s5Hint(s)!.check).toBe(hazard(b) === "shorted" ? "row" : "led");
            }
            // The status is what the bench shows, never a cutoff with the power cut.
            expect(statusPill(s)).not.toBe(L5["l5.status.cutoffTripped"]);
          }
          if (cutoff(b)) expect(statusPill(s)).toBe(L5["l5.status.cutoffTripped"]);
        }
      }
    expect(hazards).toBeGreaterThan(200);
    expect(suggested).toBeGreaterThan(500);
  });
});

describe("review 9837b40 repairs (copy 3fef6a64)", () => {
  type Key = keyof typeof L5;
  const move = (end: (typeof END_IDS)[number], hole: string): Action => ({ type: "moveEnd", end, hole });
  const from = (s: Lesson, hole: string, to: string): Action => move(END_IDS.find((id) => s.board.ends[id] === hole)!, to);
  const go = (s: Lesson, pairs: [string, string][]) => pairs.reduce((acc, [a, b]) => step(acc, from(acc, a, b)), s);
  const flip: Action = { type: "flipLed" };
  const sw: Action = { type: "toggleSwitch" };
  const clip = (lead: (typeof LEAD_IDS)[number]): Action => ({ type: "toggleClip", lead });
  const s2Test = () => run(toS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }]);
  const s2Flipped = () => step(s2Test(), flip);
  const round = (n: number) => {
    const fixes: Action[] = [clip("plus"), { type: "advance" }, move("jmpA", "c6"), { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const hint2 = (s: Lesson) => run(s, [{ type: "hint" }, { type: "hint" }]);
  const copper = (b: Board): Board => ({ ...b, clips: { plus: "copper", minus: "copper" } });

  /** What each instruction asks the learner to do. Everything else in the copy names no single move. */
  const ASKS: Record<"power" | "copper" | "flip" | "jumper", Key[]> = {
    power: ["l5.s2.test.promptSwitchOn", "l5.s2.test.nudgeSwitchOn", "l5.s4.promptSwitchOn", "l5.s4.wrongSwitchOff", "l5.s5.hint2Switch"],
    copper: ["l5.s2.test.promptClipCopper", "l5.s2.test.nudgeClipPlastic", "l5.s4.round1Text", "l5.s4.round1Prompt", "l5.s4.wrongClipPlastic", "l5.s5.hint2Insulation"],
    flip: ["l5.s2.test.text", "l5.s2.test.prompt", "l5.s4.round3Text", "l5.s4.round3Prompt"],
    jumper: ["l5.s2.test.textAfterFlip", "l5.s2.test.promptJumper", "l5.s2.test.nudgeSecondFault", "l5.s4.round2Text", "l5.s4.round2Prompt"],
  };
  const UNSAFE: Key[] = [...ASKS.power, ...ASKS.copper, ...ASKS.flip];
  const WARNINGS: Key[] = ["l5.s2.test.nudgeCutoff", "l5.s4.wrongUnprotected", "l5.s5.rejectUnprotected", "l5.s5.rejectShort", "l5.s5.warnUnprotectedOff", "l5.s5.warnShortOff", "l5.s5.warnFlipUnprotected"];
  /** The four-point check in order, the usual openings, hints and prompts: never beside a wiring fault (Leo e6501). */
  const CHECKLIST: Key[] = ["l5.s4.textChanged", "l5.s4.round1Text", "l5.s4.round2Text", "l5.s4.round3Text", "l5.s5.text", "l5.s5.replayTextFresh", "l5.s5.replayTextPractice", "l5.s5.replayTextPracticeMastered", "l5.s5.prompt", "l5.s5.hint1", "l5.s5.hint2Switch", "l5.s5.hint2Insulation", "l5.s5.hint2Row", "l5.s5.hint2Led"];
  /** Fault guidance: only while a wiring fault stands. */
  const FAULT_ONLY: Key[] = ["l5.s2.test.textHazard", "l5.s2.test.promptCutoff", "l5.s2.test.promptBeforePower", "l5.s2.test.promptBeforeFlip", "l5.s5.hint1Hazard", "l5.s5.hint2Short", "l5.s5.hint2Unprotected"];
  /** The whole rail and the live line: nothing in either asks for power, copper or a flip. */
  const unsafeAsk = (s: Lesson): Key | null => UNSAFE.find((k) => instructionKeys(s).includes(k) || s.live.includes(L5[k])) ?? null;

  it("the copy is 3fef6a64: the simulated cutoff, real cells and the eight new keys", () => {
    expect(Object.keys(L5)).toHaveLength(264);
    expect(L5["l5.status.cutoffTripped"]).toBe("Simulated cutoff · Check wiring");
    expect(L5["l5.status.wiringFaultOff"]).toBe("Wiring fault · Fix wiring first");
    expect(L5["l5.s2.test.text"]).toMatch(/On real hardware, switch off before rewiring\.$/);
    expect(L5["l5.s3.eng"]).toMatch(/On real prototypes, switch off power before moving wires\.$/);
    // Every cutoff, waiting and flip warning says a real cell has no cutoff.
    for (const k of WARNINGS) expect(L5[k], k).toMatch(/Real AA cells (lack|have no) (a|this) ?cutoff|Real AA cells have no cutoff/);
    for (const k of ["l5.s2.test.textAfterFlip", "l5.s2.test.textChanged", "l5.s2.test.textHazard", "l5.s2.test.textDone", "l5.s2.test.promptBeforeFlip", "l5.s3.textFromEquivalent", "l5.s5.warnFlipUnprotected"] as Key[]) expect(L5[k].length, k).toBeGreaterThan(10);
  });

  it("a flip hazard is a reversed LED straight across the rails: no dealt board has one", () => {
    for (const b of [s2Test().board, roundBoard(0), roundBoard(1), roundBoard(2), ...VARIANT_IDS.map(variantBoard), BENCH_BOARD]) {
      expect(flipHazard(b)).toBe(false);
      expect(wiringFault(b)).toBeNull();
    }
    const across = withFaults(BENCH_BOARD, [{ type: "move", end: "ledA", hole: "L-1" }, { type: "move", end: "ledB", hole: "L+1" }]);
    expect(evaluate(across)).not.toBe("unprotected");
    expect(cutoff(across)).toBe(false);
    expect(flipHazard(across)).toBe(true);
    expect(wiringFault(across)).toEqual({ kind: "flip", hazard: "unprotected" });
    expect(evaluate({ ...across, ledFlipped: true })).toBe("unprotected");
    // The same wiring with the power cut is still one flip from the cutoff.
    expect(flipHazard({ ...across, switchOn: false })).toBe(true);
    expect(flipHazard({ ...across, clips: { plus: "plastic", minus: "copper" } })).toBe(true);
    // A hazard that already stands is that hazard, not a flip hazard.
    expect(flipHazard({ ...across, ledFlipped: true })).toBe(false);
    expect(wiringFault({ ...across, ledFlipped: true, switchOn: false })).toEqual({ kind: "latent", hazard: "unprotected" });
  });

  it("Screen 2 Test: the paragraph follows the board (tested, fault, first fix, jumper, changed)", () => {
    const start = s2Test();
    expect(s2TextKey(start)).toBe("l5.s2.test.text");
    expect(start.live).toContain(L5["l5.s2.test.text"]);
    expect(s2TextKey(step(start, sw))).toBe("l5.s2.test.text");
    const dark = s2Flipped();
    expect(dark.s2.seenDark).toBe(true);
    expect(s2TextKey(dark)).toBe("l5.s2.test.textAfterFlip");
    // Switch off, a clip on plastic, the flip undone: the board changed, and the starting instruction is gone.
    expect(s2TextKey(step(dark, sw))).toBe("l5.s2.test.textChanged");
    expect(s2TextKey(step(dark, clip("plus")))).toBe("l5.s2.test.textChanged");
    expect(s2TextKey(step(dark, flip))).toBe("l5.s2.test.textChanged");
    const lit = step(dark, move("jmpA", "c6"));
    expect(lit.s2.tested).toBe(true);
    expect(s2TextKey(lit)).toBe("l5.s2.test.textDone");
    expect(instructionKeys(lit)).toEqual(["l5.s2.test.textDone", "l5.s2.liveBothFixedLit"]);
  });

  it("Screen 2 Test, Astra's first repro: a short behind the open switch, and nothing on the rail asks for a flip or power", () => {
    const tripped = step(s2Flipped(), move("jmpA", "L+1"));
    expect(statusPill(tripped)).toBe(L5["l5.status.cutoffTripped"]);
    expect(instructionKeys(tripped)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptCutoff", "l5.s2.test.nudgeCutoff"]);
    expect(faultBanner(tripped)).toEqual({ kind: "active", header: L5["l5.status.cutoffTripped"], lineKey: "l5.s2.test.nudgeCutoff" });
    const off = step(tripped, sw);
    expect(statusPill(off)).toBe(L5["l5.status.beaconOff"]);
    expect(instructionKeys(off)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnShortOff"]);
    expect(faultBanner(off)).toEqual({ kind: "latent", header: L5["l5.status.wiringFaultOff"], lineKey: "l5.s5.warnShortOff" });
    expect(unsafeAsk(off)).toBeNull();
    // Power restored into it trips again; a flip leaves the short where it is.
    expect(cutoff(step(off, sw).board)).toBe(true);
    expect(unsafeAsk(step(off, flip))).toBeNull();
    // Cleared, the fault words go and the switch is asked for.
    const cleared = step(off, move("jmpA", "c7"));
    expect(faultBanner(cleared)).toBeNull();
    expect(instructionKeys(cleared)).toEqual(["l5.s2.test.textChanged", "l5.s2.test.promptSwitchOn", "l5.s2.test.nudgeSwitchOn"]);
    expect(cutoff(step(cleared, sw).board)).toBe(false);
  });

  it("Screen 2 Test, Astra's second repro: two flips, e4 to L+1, e6 to L-1: the flip is warned off before it trips", () => {
    const s = go(step(s2Flipped(), flip), [["e4", "L+1"], ["e6", "L-1"]]);
    expect(evaluate(s.board)).not.toBe("unprotected");
    expect(flipHazard(s.board)).toBe(true);
    // The status is what the bench shows.
    expect(statusPill(s)).toBe(L5["l5.status.beaconDark"]);
    expect(instructionKeys(s)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforeFlip", "l5.s5.warnFlipUnprotected"]);
    expect(s.live).toContain(L5["l5.s5.warnFlipUnprotected"]);
    expect(unsafeAsk(s)).toBeNull();
    expect(faultBanner(s)).toEqual({ kind: "flip", header: L5["l5.status.wiringFaultOff"], lineKey: "l5.s5.warnFlipUnprotected" });
    // The flip it warns about does trip.
    expect(evaluate(step(s, flip).board)).toBe("unprotected");
    // Switch off or a clip on plastic: the flip warning stays ahead of the switch and the clips.
    for (const cut of [sw, clip("plus"), clip("minus")]) {
      const off = step(s, cut);
      expect(instructionKeys(off)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforeFlip", "l5.s5.warnFlipUnprotected"]);
      expect(unsafeAsk(off)).toBeNull();
    }
    // The LED leg back in its strip clears it.
    const back = go(s, [["L-1", "e6"]]);
    expect(flipHazard(back.board)).toBe(false);
    expect(faultBanner(back)).toBeNull();
    expect(s2TextKey(back)).toBe("l5.s2.test.textChanged");
  });

  it("Screen 4: a reversed LED across the rails is its own diagnosis, in every round, before the switch and the clips", () => {
    for (const n of [0, 1, 2]) {
      let s = go(round(n), [["e4", "L+1"], ["e6", "L-1"]]);
      if (!flipHazard(s.board)) s = step(s, flip);
      if (cutoff(s.board)) s = step(s, flip);
      expect(flipHazard(s.board), `round ${n + 1}`).toBe(true);
      expect(s4Diagnosis(s)).toBe("flipUnprotected");
      const view = s4View(s);
      expect(view.text).toBe(L5["l5.s2.test.textHazard"]);
      expect(view.prompt).toBe(L5["l5.s2.test.promptBeforeFlip"]);
      expect(view.lineKey).toBe("l5.s5.warnFlipUnprotected");
      expect(view.zone).toBe("led");
      expect(unsafeAsk(s)).toBeNull();
      expect(s4Diagnosis(step(s, sw))).toBe("flipUnprotected");
      // The flip it warns about is the hazard (round 1's clip on plastic holds the cutoff off until copper).
      expect(hazard(step(s, flip).board)).toBe("unprotected");
      expect(s.s4.roundDone).toBe(false);
    }
  });

  it("Screen 4 round 3, Fable's P3-2: the unprotected warning cannot be flipped away into a switch ask", () => {
    let s = go(round(2), [["e4", "L+3"]]);
    // Reversed across the cells: dark, and one flip from the cutoff.
    expect(s4Diagnosis(s)).toBe("flipUnprotected");
    s = step(s, flip);
    expect(s4Diagnosis(s)).toBe("unprotected");
    s = step(s, sw);
    expect(s4Diagnosis(s)).toBe("unprotectedOff");
    s = step(s, flip);
    expect(s4Diagnosis(s)).toBe("flipUnprotected");
    expect(s4View(s).prompt).not.toBe(L5["l5.s4.promptSwitchOn"]);
    expect(unsafeAsk(s)).toBeNull();
  });

  it.each(VARIANT_IDS)("Screen 5 layout %s: active, waiting and flip faults each show and say their warning, and Hint 2 names Check 3 or 4", (id) => {
    const side = VARIANTS[id].side;
    const dealt = hint2(toS5(id));
    const led = [dealt.board.ends.ledA, dealt.board.ends.ledB];
    // The LED across the rails, facing whichever way does not trip: a flip hazard.
    let s = go(dealt, [[led[0], `${side}+1`], [led[1], `${side}-1`]]);
    s = run(s, [...(s.board.switchOn ? [] : [sw]), ...LEAD_IDS.filter((l) => s.board.clips[l] === "plastic").map(clip)]);
    if (cutoff(s.board)) s = step(s, flip);
    expect(flipHazard(s.board)).toBe(true);
    expect(s5ObservationKey(s)).toBe("l5.s5.warnFlipUnprotected");
    expect(s5Hint(s)?.check).toBe("led");
    expect(earliestFailing(s.board)).toBe("led");
    expect(faultBanner(s)?.kind).toBe("flip");
    expect(unsafeAsk(s)).toBeNull();
    // Said again on each dark move while it stands.
    const moved = step(s, from(s, s.board.ends.resB, `${side === "L" ? "a" : "j"}9`));
    expect(flipHazard(moved.board)).toBe(true);
    expect(moved.live).toContain(L5["l5.s5.warnFlipUnprotected"]);
    // The flip trips (active), the switch cuts it (waiting): Check 4 throughout, never Check 1.
    const tripped = step(s, flip);
    expect(s5ObservationKey(tripped)).toBe("l5.s5.rejectUnprotected");
    expect(faultBanner(tripped)).toEqual({ kind: "active", header: L5["l5.status.cutoffTripped"], lineKey: "l5.s5.rejectUnprotected" });
    const off = step(tripped, sw);
    expect(s5ObservationKey(off)).toBe("l5.s5.warnUnprotectedOff");
    expect(faultBanner(off)?.header).toBe(L5["l5.status.wiringFaultOff"]);
    expect(s5Hint(off)?.check).toBe("led");
    expect(unsafeAsk(off)).toBeNull();
    for (const x of [s, tripped, off]) expect(x.attempt?.solved).toBe(false);
  });

  it("Screen 5 layout B, Fable's P2-1: the jumper from h6 to the right plus rail trips the cutoff and the banner carries the line", () => {
    const s = go(toS5("B"), [["h6", "R+6"]]);
    expect(evaluate(s.board)).toBe("shorted");
    expect(faultBanner(s)).toEqual({ kind: "active", header: L5["l5.status.cutoffTripped"], lineKey: "l5.s5.rejectShort" });
    expect(s.live).toContain(L5["l5.s5.rejectShort"]);
    // One line, said once.
    expect(s.live.split(L5["l5.s5.rejectShort"]).length - 1).toBe(1);
  });

  it("the banner shows only while the bench takes input and a fault stands", () => {
    for (const s of [startLesson(), toS2(), s2Test(), s2Flipped(), toS3(), toS4(), round(0), round(1), round(2), ...VARIANT_IDS.map((id) => toS5(id))]) expect(faultBanner(s)).toBeNull();
    // A solved beacon and a skipped recap carry none.
    const solved = run(toS5("A"), [clip("plus"), flip]);
    expect(solved.attempt?.solved).toBe(true);
    expect(faultBanner(solved)).toBeNull();
  });

  it("an alternate Screen 2 repair keeps its credit, and Screen 3 says its check runs on the standard beacon", () => {
    // Astra's finding 4: the jumper stays off its row and the LED's short leg goes straight to the minus rail.
    const alt = go(s2Flipped(), [["e6", "L-2"]]);
    expect(alt.s2.tested).toBe(true);
    expect(alt.s2.equivalent).toBe(true);
    expect(s2LineKey(alt)).toBe("l5.s2.liveEquivalentLit");
    expect(L5["l5.s2.liveEquivalentLit"]).not.toMatch(/Both original faults/);
    expect(canAdvance(alt)).toBe(true);
    const s3 = run(alt, [{ type: "advance" }, { type: "reconcile", index: 0 }, { type: "continue" }]);
    expect(s3.screen).toBe("s3");
    expect(s3TextKey(s3)).toBe("l5.s3.textFromEquivalent");
    expect(s3.live).toBe(L5["l5.s3.textFromEquivalent"]);
    // The check itself is unchanged: the standard beacon, all four points clear.
    expect(s3.board).toEqual(BENCH_BOARD);
    // The built repair, and a skipped Screen 2, keep the same-beacon text.
    const std = run(step(s2Flipped(), move("jmpA", "c6")), [{ type: "advance" }, { type: "reconcile", index: 0 }, { type: "continue" }]);
    expect(std.s2.equivalent).toBe(false);
    expect(s3TextKey(std)).toBe("l5.s3.text");
    expect(std.live).toBe(L5["l5.s3.entryLive"]);
    expect(s3TextKey(step(toS2(), { type: "skip" }))).toBe("l5.s3.text");
    // A part slid along its own strip is still off the reference wiring by hole, and still lit and credited.
    const slid = go(s2Flipped(), [["c7", "b6"]]);
    expect(slid.s2.tested).toBe(true);
    expect(slid.s2.equivalent).toBe(true);
    // Replay from start forgets it.
    const again = run(run(s3, [...S3, ...S4]), [{ type: "skip" }, { type: "restart" }]);
    expect(again.screen).toBe("s1");
    expect(again.s2.equivalent).toBe(false);
  });

  it("the whole rail and the live line are safe to follow on Screens 2, 4 and 5 (random walks, every suggested move made)", () => {
    let seed = 987654321;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
    const randomAction = (s: Lesson): Action => {
      const r = rnd();
      if (r < 0.15) return sw;
      if (r < 0.3) return clip(pick(LEAD_IDS));
      if (r < 0.45) return flip;
      if (r < 0.5 && s.screen === "s5") return { type: "hint" };
      const full = occupied(s.board);
      const holes = ALL_HOLES.filter((h) => !full.includes(h) && (rnd() < 0.35 || /^[LR]/.test(h)));
      // The LED and the resistor go to the rails more often: that is where a flip hazard is made.
      const end = rnd() < 0.6 ? pick(["ledA", "ledB", "resA", "resB"] as const) : pick(END_IDS);
      return move(end, pick(holes.length ? holes : ALL_HOLES.filter((h) => !full.includes(h))));
    };
    const starts: (() => Lesson)[] = [s2Test, s2Flipped, () => round(0), () => round(1), () => round(2), ...VARIANT_IDS.map((id) => () => hint2(toS5(id))), ...VARIANT_IDS.map((id) => () => step(toS5(id), { type: "hint" })), ...VARIANT_IDS.map((id) => () => toS5(id))];
    const seen = { active: 0, latent: 0, flip: 0, power: 0, copper: 0, flipAsk: 0, jumper: 0 };
    for (const start of starts)
      for (let walk = 0; walk < 250; walk++) {
        let s = start();
        for (let i = 0; i < 40; i++) {
          const next = step(s, randomAction(s));
          if (next === s) continue;
          s = next;
          if (isLit(s) || s.attempt?.solved || s.s4.roundDone || s.s2.tested) break;
          const b = s.board;
          const keys = instructionKeys(s);
          const fault = wiringFault(b);
          const asks = (kind: keyof typeof ASKS) => ASKS[kind].some((k) => keys.includes(k) || s.live.includes(L5[k]));
          // Each move the rail or the live line asks for, made for real: it never trips the cutoff, now or once the
          // power is whole.
          if (asks("power")) {
            seen.power++;
            expect(b.switchOn).toBe(false);
            expect(hazard(b)).toBeNull();
          }
          if (asks("copper")) {
            seen.copper++;
            expect(hazard(b)).toBeNull();
          }
          if (asks("flip")) {
            seen.flipAsk++;
            expect(hazard({ ...b, ledFlipped: !b.ledFlipped })).toBeNull();
          }
          if (asks("jumper")) {
            seen.jumper++;
            expect(diagnose(b, BENCH_BOARD)).toBe("row");
          }
          const banner = faultBanner(s);
          if (!fault) {
            expect(banner).toBeNull();
            expect(keys.some((k) => WARNINGS.includes(k))).toBe(false);
            expect(FAULT_ONLY.find((k) => keys.includes(k) || s.live.includes(L5[k])), "fault guidance on a clear board").toBeUndefined();
            continue;
          }
          seen[fault.kind]++;
          // A fault stands: no ask for power, copper or a flip anywhere, the paragraph is the fault's own, and the
          // banner carries the same warning the rail shows.
          expect(unsafeAsk(s)).toBeNull();
          expect(asks("jumper")).toBe(false);
          expect(banner?.kind).toBe(fault.kind);
          expect(banner?.header).toBe(L5[fault.kind === "active" ? "l5.status.cutoffTripped" : "l5.status.wiringFaultOff"]);
          expect(keys).toContain(banner!.lineKey);
          expect(WARNINGS).toContain(banner!.lineKey);
          // The status is what the bench shows: the cutoff only when it has tripped.
          expect(statusPill(s) === L5["l5.status.cutoffTripped"]).toBe(fault.kind === "active");
          if (s.screen === "s2") expect(keys[0]).toBe("l5.s2.test.textHazard");
          if (s.screen === "s4" || s.screen === "s5") expect(keys[0]).toBe("l5.s2.test.textHazard");
          expect(CHECKLIST.find((k) => keys.includes(k) || s.live.includes(L5[k])), "a checklist line beside a fault").toBeUndefined();
          expect(keys[1]).toBe(fault.kind === "active" ? "l5.s2.test.promptCutoff" : fault.kind === "latent" ? "l5.s2.test.promptBeforePower" : "l5.s2.test.promptBeforeFlip");
          if (s.screen === "s5") {
            expect(s.live).toContain(L5[banner!.lineKey]);
            const h = s5Hint(s);
            if (h?.level === 1) expect(h.text).toBe(L5["l5.s5.hint1Hazard"]);
            if (h?.level === 2) {
              expect(h.check).toBe(fault.hazard === "shorted" ? "row" : "led");
              expect(h.text).toBe(L5[fault.hazard === "shorted" ? "l5.s5.hint2Short" : "l5.s5.hint2Unprotected"]);
            }
            expect(s.attempt!.assisted || s.attempt!.hintLevel === 0).toBe(true);
          }
        }
      }
    // A lone ask for copper is rare in a random walk (a clip on plastic with the rest of the loop whole).
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(what === "copper" ? 5 : 100);
  });
});

describe("review e7bb0c6 repairs (copy 99c77f4f): fault guidance first on Screens 4 and 5", () => {
  type Key = keyof typeof L5;
  const T = (k: Key) => L5[k];
  const from = (s: Lesson, hole: string, to: string): Action => ({ type: "moveEnd", end: END_IDS.find((id) => s.board.ends[id] === hole)!, hole: to });
  const go = (s: Lesson, pairs: [string, string][]) => pairs.reduce((acc, [a, b]) => step(acc, from(acc, a, b)), s);
  const sw: Action = { type: "toggleSwitch" };
  const flip: Action = { type: "flipLed" };
  const hint: Action = { type: "hint" };
  const clip = (lead: (typeof LEAD_IDS)[number]): Action => ({ type: "toggleClip", lead });
  const round = (n: number) => {
    const fixes: Action[] = [clip("plus"), { type: "advance" }, { type: "moveEnd", end: "jmpA", hole: "c6" }, { type: "advance" }];
    return run(toS4(), [{ type: "profCheck", instant: true }, { type: "profCheck", instant: true }, ...fixes.slice(0, n * 2)]);
  };
  const count = (text: string, part: string) => text.split(part).length - 1;
  /** The rail hole that puts the jumper's strip end on the rail opposite its own rail end: a rail short. */
  const shortRail = (s: Lesson) => `${/^[a-e]/.test(s.board.ends.jmpA!) ? "L" : "R"}${s.board.ends.jmpB!.includes("+") ? "-" : "+"}1`;

  it("the copy is 99c77f4f: 264 keys, three fault hints, resistor first in Check 4", () => {
    expect(Object.keys(L5)).toHaveLength(264);
    expect(T("l5.s5.hint1Hazard")).toMatch(/^Hint 1: Clear the wiring fault first/);
    expect(T("l5.s5.hint2Short")).toMatch(/^Hint 2: Check 3 fails\. Remove the direct metal path/);
    expect(T("l5.s5.hint2Unprotected")).toMatch(/^Hint 2: Check 4 fails\. Put the series resistor in line/);
    expect(T("l5.s5.hint2Led")).toMatch(/resistor is in line first, then/);
    expect(T("l5.s4.textChanged")).toMatch(/four-point check in order/);
  });

  it("Screen 4 round 2, Astra: switch off, c7 to L+1 is a short behind the switch and nothing sends the learner to Check 1", () => {
    let s = step(round(1), sw);
    s = go(s, [["c7", "L+1"]]);
    expect(s4Diagnosis(s)).toBe("shortedOff");
    expect(instructionKeys(s)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnShortOff"]);
    expect(s4View(s).zone).toBe("board");
    expect(count(s.live, T("l5.s5.warnShortOff"))).toBe(1);
    expect(s.live).not.toContain("four-point check");
    // Restoring power anyway trips the cutoff: still the fault's own stack.
    const on = step(s, sw);
    expect(instructionKeys(on)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptCutoff", "l5.s5.rejectShort"]);
    // The short removed with the switch still off: ordinary guidance at once (the switch, not the round's own words).
    const cleared = go(s, [["L+1", "c7"]]);
    expect(wiringFault(cleared.board)).toBeNull();
    expect(instructionKeys(cleared)).toEqual(["l5.s4.textChanged", "l5.s4.promptSwitchOn", "l5.s4.wrongSwitchOff"]);
    expect(instructionKeys(step(cleared, sw))).toEqual(["l5.s4.round2Text", "l5.s4.round2Prompt"]);
  });

  it("Screen 4 round 1, Astra: c6 to L+1 before the clip is closed is a short behind the clip", () => {
    const s = go(round(0), [["c6", "L+1"]]);
    expect(s4Diagnosis(s)).toBe("shortedOff");
    expect(instructionKeys(s)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnShortOff"]);
    expect(instructionKeys(step(s, clip("plus")))).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptCutoff", "l5.s5.rejectShort"]);
    expect(instructionKeys(go(s, [["L+1", "c6"]]))).toEqual(["l5.s4.round1Text", "l5.s4.round1Prompt"]);
  });

  it("Screen 4: every hazard diagnosis in every round has the fault paragraph, its prompt and its frame", () => {
    const want: Record<string, [Key, "board" | "led"]> = {
      shorted: ["l5.s2.test.promptCutoff", "board"],
      unprotected: ["l5.s2.test.promptCutoff", "led"],
      shortedOff: ["l5.s2.test.promptBeforePower", "board"],
      unprotectedOff: ["l5.s2.test.promptBeforePower", "led"],
      flipUnprotected: ["l5.s2.test.promptBeforeFlip", "led"],
    };
    for (const r of [0, 1, 2]) {
      const seen = new Set<string>();
      const boards: Lesson[] = [];
      for (const closeClip of [false, true])
        for (const off of [false, true])
          for (const flipped of [false, true]) {
            let s = round(r);
            if (r === 0 && closeClip) s = step(s, clip("plus"));
            if (s.s4.roundDone) continue;
            if (off) s = step(s, sw);
            boards.push(go(s, [[s.board.ends.jmpA!, "L+1"]]));
            let led = go(s, [[s.board.ends.ledA!, "L+2"], [s.board.ends.ledB!, "L-2"]]);
            if (flipped) led = step(led, flip);
            boards.push(led);
          }
      for (const s of boards) {
        const d = s4Diagnosis(s)!;
        if (!(d in want)) continue;
        seen.add(d);
        const v = s4View(s);
        expect(v.text, `round ${r + 1} ${d}`).toBe(T("l5.s2.test.textHazard"));
        expect(v.prompt, `round ${r + 1} ${d}`).toBe(T(want[d][0]));
        expect(v.zone, `round ${r + 1} ${d}`).toBe(want[d][1]);
        expect(wiringFault(s.board)).not.toBeNull();
      }
      // Round 1 is dealt with the plus clip on plastic and closing it lights the round: nothing can trip there.
      expect([...seen].sort(), `round ${r + 1}`).toEqual(Object.keys(want).filter((d) => r > 0 || (d !== "shorted" && d !== "unprotected")).sort());
    }
  });

  it("Screen 5 layout B, Astra: switch off, h6 to R+1, Show hint says the fault hint and latches assisted", () => {
    let s = step(toS5("B"), sw);
    s = go(s, [["h6", "R+1"]]);
    expect(wiringFault(s.board)).toEqual({ kind: "latent", hazard: "shorted" });
    expect(instructionKeys(s)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnShortOff"]);
    const h1 = step(s, hint);
    expect(h1.live).toBe(T("l5.s5.hint1Hazard"));
    expect(h1.attempt!.assisted).toBe(true);
    expect(h1.hinted).toContain("B");
    expect(instructionKeys(h1)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnShortOff", "l5.s5.hint1Hazard"]);
    const h2 = step(h1, hint);
    expect(h2.live).toBe(T("l5.s5.hint2Short"));
    expect(s5Hint(h2)).toEqual({ level: 2, text: T("l5.s5.hint2Short"), check: "row" });
    // Clearing the short with the switch still off: the usual stack, Hint 2 back in order (Check 1), said once.
    const cleared = go(h2, [["R+1", "h6"]]);
    expect(wiringFault(cleared.board)).toBeNull();
    expect(instructionKeys(cleared)).toEqual(["l5.s5.text", "l5.s5.prompt", "l5.s5.neutralStillDark", "l5.s5.hint2Switch"]);
    expect(count(cleared.live, T("l5.s5.hint2Switch"))).toBe(1);
    expect(cleared.live.startsWith(changeLine(h2.board, cleared.board)!)).toBe(true);
    expect(cleared.attempt!.assisted).toBe(true);
    expect(cleared.hinted).toContain("B");
    // Solved from here it is still an assisted result.
    const done = run(cleared, [sw, ...FIX.B]);
    expect(done.result?.outcome).toBe("assisted");
  });

  it("Screen 5 layout B, Astra: the reversed LED across the right rails, then More help names the resistor first", () => {
    let s = toS5("B");
    s = go(s, [["f3", "R+1"], ["f5", "R-1"]]);
    expect(wiringFault(s.board)).toEqual({ kind: "flip", hazard: "unprotected" });
    expect(instructionKeys(s)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforeFlip", "l5.s5.warnFlipUnprotected"]);
    const h1 = step(s, hint);
    expect(h1.live).toBe(T("l5.s5.hint1Hazard"));
    const h2 = step(h1, hint);
    expect(h2.live).toBe(T("l5.s5.hint2Unprotected"));
    expect(s5Hint(h2)).toEqual({ level: 2, text: T("l5.s5.hint2Unprotected"), check: "led" });
    expect(instructionKeys(h2)).not.toContain("l5.s5.hint2Led");
    // The flip made anyway trips the cutoff; the switch then cuts it: the same hint through all three, not said again.
    const tripped = step(h2, flip);
    expect(instructionKeys(tripped)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptCutoff", "l5.s5.rejectUnprotected", "l5.s5.hint2Unprotected"]);
    expect(tripped.live).not.toContain(T("l5.s5.hint2Unprotected"));
    const off = step(tripped, sw);
    expect(instructionKeys(off)).toEqual(["l5.s2.test.textHazard", "l5.s2.test.promptBeforePower", "l5.s5.warnUnprotectedOff", "l5.s5.hint2Unprotected"]);
    expect(off.live).not.toContain(T("l5.s5.hint2Unprotected"));
  });

  it("an open Hint 1 changes with the fault, is said once each time it changes, and never when it does not", () => {
    for (const id of VARIANT_IDS) {
      const s = step(toS5(id), hint);
      expect(s.live).toBe(T("l5.s5.hint1"));
      const jmp = s.board.ends.jmpA!;
      const rail = shortRail(s);
      const short = go(s, [[jmp, rail]]);
      expect(wiringFault(short.board)?.hazard, id).toBe("shorted");
      expect(s5Hint(short)!.text).toBe(T("l5.s5.hint1Hazard"));
      expect(count(short.live, T("l5.s5.hint1Hazard"))).toBe(1);
      expect(short.live).not.toContain(T("l5.s5.hint1"));
      // Another change while the fault stands: the warning again, the unchanged hint not.
      const again = step(short, sw);
      expect(wiringFault(again.board)).not.toBeNull();
      expect(again.live).not.toContain(T("l5.s5.hint1Hazard"));
      const cleared = go(again, [[rail, jmp]]);
      expect(wiringFault(cleared.board)).toBeNull();
      expect(s5Hint(cleared)!.text).toBe(T("l5.s5.hint1"));
      expect(count(cleared.live, T("l5.s5.hint1"))).toBe(1);
      expect(cleared.live.startsWith(changeLine(again.board, cleared.board)!)).toBe(true);
      expect(cleared.attempt!.assisted).toBe(true);
      expect(cleared.attempt!.hintLevel).toBe(1);
    }
  });

  it("Screen 5 entry text and prompt: the fault's own while it stands, for a first, fresh and practice attempt", () => {
    const first = toS5("A");
    const fresh = run(solve(toS5("A")), [{ type: "deal" }], at(R.B));
    const practice = run(solve(fresh), [{ type: "deal" }], at(R.C));
    expect(new Set([first, fresh, practice].map(s5EntryText)).size).toBeGreaterThan(1);
    for (const s of [first, fresh, practice]) {
      const usual = s5EntryText(s);
      expect(usual).not.toBe(T("l5.s2.test.textHazard"));
      expect(s5Prompt(s)).toBe(T("l5.s5.prompt"));
      const jmp = s.board.ends.jmpA!;
      const rail = shortRail(s);
      const short = go(s, [[jmp, rail]]);
      const f = wiringFault(short.board)!;
      expect(s5EntryText(short)).toBe(T("l5.s2.test.textHazard"));
      expect(s5Prompt(short)).toBe(T(f.kind === "active" ? "l5.s2.test.promptCutoff" : "l5.s2.test.promptBeforePower"));
      const back = go(short, [[rail, jmp]]);
      expect(s5EntryText(back)).toBe(usual);
      expect(s5Prompt(back)).toBe(T("l5.s5.prompt"));
      expect(s5ObservationKey(back)).toBe("l5.s5.neutralStillDark");
      expect(faultBanner(back)).toBeNull();
    }
  });

  it("Screen 4 round 3 lit by its own fix says the beacon lit (Fable P3-4)", () => {
    const s = step(round(2), flip);
    expect(s.s4.roundDone).toBe(true);
    expect(s4LineKey(s)).toBe("l5.s4.round3Success");
    expect(s.live).toBe(`${T("l5.status.beaconLit")} ${T("l5.s4.round3Success")}`);
  });
});
