// Build a Beacon lesson model: every screen's gate, every "must never earn credit" case in Leo's teaching contract,
// the sixteen Screen 2 feedback pairs, the placement actions, and the Screen 5 mastery rules (unaided, assisted,
// practice, skipped; hint latch; seen setups across Replay from start; the optional fort-bump preview).
import { farMoveTrips, tappedJunction, unpoweredLoop as unpoweredLoopNow, s4Gap as s4GapNow, s4PromptKey as chipKey, s4LineKey as lineKey, s5Hint as hintNow, seriesPair as seriesNow } from "./lesson";
import { describe, expect, it } from "vitest";
import { L4, L4_QUESTIONS } from "./contract";
import { evaluate, nets, stripOf, wiring, type HoleId, type PartId, type Placement } from "./board";
import {
  ASSISTED_XP,
  DEMO_STEPS,
  RECOVERED_XP,
  extensionNote,
  guidedWiring,
  holeShort,
  needsExtension,
  powerLabel,
  probeReading,
  s4Cues,
  s4Steps,
  s4BuildText,
  shortJumpers,
  unseenVariants,
  S4_STEP_LABELS,
  s5Diagnosis,
  ledBypassJumper,
  fill,
  seatedChip,
  seatedLine,
  setupAria,
  spanPitches,
  GUIDED_RESISTOR,
  PREDICT_OPTIONS,
  RECONCILE_OPTIONS,
  UNAIDED_XP,
  VARIANTS,
  VARIANT_IDS,
  WHY_OPTIONS,
  canAdvance,
  controlsLive,
  depthUnlocked,
  earnsUnaidedMastery,
  holeAria,
  holeLabel,
  holeName,
  isLit,
  legLabel,
  reading,
  s2FeedbackKey,
  s2Missing,
  s4Line,
  s4LineKey,
  s4Prompt,
  s4PromptKey,
  s4Gap,
  seriesChain,
  s5Hint,
  bridgedRails,
  otherRailsAria,
  otherRailsLabel,
  railFeeds,
  unpoweredLoop,
  bareAcrossOtherRails,
  seriesPair,
  noProtection,
  otherPower,
  otherRails,
  otherRailsLive,
  railShort,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  trayParts,
  type Action,
  type Lesson,
  type VariantId,
} from "./lesson";

/** A random source that returns the given values in turn, then zeros. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++] ?? 0;
};
const run = (state: Lesson, actions: Action[], random: () => number = () => 0): Lesson => actions.reduce((s, a) => step(s, a, random), state);
const tap = (hole: HoleId): Action => ({ type: "tapHole", hole });
const seat = (part: PartId, a: HoleId, b: HoleId): Action[] => [{ type: "pickPart", part }, tap(a), tap(b)];
const CONT: Action = { type: "continue" };
const SWITCH: Action = { type: "toggleSwitch" };

const S1_WORK: Action[] = [tap("a1"), tap("b1"), tap("a2")];
const S2_TEST: Action[] = [tap("c4"), tap("e4"), tap("f4"), tap("e6"), tap("e4")];
const S2_WORK = (predict = 2, why = 1, reconcile = 0): Action[] => [
  { type: "pickPredict", index: predict },
  { type: "advance" },
  { type: "pickWhy", index: why },
  { type: "advance" },
  ...S2_TEST,
  { type: "advance" },
  { type: "reconcile", index: reconcile },
];
const S3_WORK: Action[] = [{ type: "toggleCutaway" }, { type: "inspect", zone: "row" }, { type: "inspect", zone: "trench" }, { type: "inspect", zone: "rail" }];
const DEMO: Action[] = Array.from({ length: 5 }, () => ({ type: "profBuild", instant: true }) as Action);
const S4_BUILD: Action[] = [...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5"), SWITCH];
const S4_WORK: Action[] = [...DEMO, ...S4_BUILD];

const atS2 = () => run(startLesson(), [...S1_WORK, CONT]);
const atS3 = () => run(atS2(), [...S2_WORK(), CONT]);
const atS4 = () => run(atS3(), [...S3_WORK, CONT]);
const atS4Build = () => run(atS4(), DEMO);
const atS5 = (random: () => number = () => 0) => run(atS4(), [...S4_WORK, CONT], random);

/** A valid protected layout for a Screen 5 setup, in rows 6-8 (clear of the fort clip). */
const layout = (variant: VariantId): Action[] =>
  variant === "rightPower" ? [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8"), ...seat("jumper1", "h8", "z8")] : [...seat("resistor", "w6", "a6"), ...seat("led", "b6", "b8"), ...seat("jumper1", "c8", "x8")];
const solve = (state: Lesson, random: () => number = () => 0): Lesson => run(state, [...layout(state.attempt!.variant), SWITCH], random);

describe("Screen 1: probe the board", () => {
  it("starts bare: no battery, nothing seated, no probe in", () => {
    const s = startLesson();
    expect(s.screen).toBe("s1");
    expect(s.bench).toMatchObject({ power: null, switchOn: false, placed: {}, hand: null, probes: { a: null, b: null } });
    expect(statusPill(s)).toBe(L4["l4.canvas.breadboard"]);
    expect(screenDone(s)).toBe(false);
  });

  it("never opens Continue on a connected pair alone", () => {
    const s = run(startLesson(), [tap("a1"), tap("b1"), tap("c1"), tap("d1"), tap("e1")]);
    expect(s.s1).toEqual({ connected: true, open: false });
    expect(step(s, CONT)).toBe(s);
    expect(statusPill(s)).toBe(L4["l4.status.probeConnected"]);
  });

  it("never opens Continue on an unconnected pair alone", () => {
    const s = run(startLesson(), [tap("e4"), tap("f4"), tap("a5"), tap("w4")]);
    expect(s.s1).toEqual({ connected: false, open: true });
    expect(step(s, CONT)).toBe(s);
    expect(statusPill(s)).toBe(L4["l4.status.probeOpen"]);
  });

  it("never counts one probe on its own, or a probe lifted out", () => {
    const one = run(startLesson(), [tap("a1")]);
    expect(one.s1).toEqual({ connected: false, open: false });
    const lifted = run(one, [tap("a1")]);
    expect(lifted.bench.probes).toMatchObject({ a: null, b: null });
    expect(lifted.s1).toEqual({ connected: false, open: false });
  });

  it("opens Continue after one connected and one unconnected pair, in either order", () => {
    const a = run(startLesson(), S1_WORK);
    expect(screenDone(a)).toBe(true);
    expect(a.live).toContain(L4["l4.s1.afterBoth"]);
    const b = run(startLesson(), [tap("e4"), tap("f4"), tap("g4")]);
    expect(b.s1).toEqual({ connected: true, open: true });
    expect(step(b, CONT).screen).toBe("s2");
  });

  it("says where a hole is and what sits in it, never what it connects to", () => {
    const s = run(startLesson(), [tap("e4")]);
    expect(holeName("e4")).toBe("Row 4, column e");
    expect(holeName("w3")).toBe("Left plus rail, row 3");
    expect(holeName("x3")).toBe("Left minus rail, row 3");
    expect(holeName("y10")).toBe("Right plus rail, row 10");
    expect(holeName("z1")).toBe("Right minus rail, row 1");
    expect(holeLabel("e4")).toBe("e4");
    expect(holeAria(s.bench, "e4")).toBe("Row 4, column e, occupied by Continuity probe A");
    expect(holeAria(s.bench, "d4")).toBe("Row 4, column d");
    for (const id of ["a1", "e4", "f4", "w3", "z9"] as HoleId[]) expect(holeAria(s.bench, id)).not.toMatch(/connect|link|strip|share|metal|bar/i);
  });

  it("ignores part and switch actions", () => {
    const s = startLesson();
    for (const action of [{ type: "pickPart", part: "led" }, SWITCH, { type: "hint" }, { type: "advance" }, { type: "toggleCutaway" }, { type: "deal" }, { type: "restart" }, { type: "toggleBump" }] as Action[]) expect(step(s, action)).toBe(s);
  });
});

describe("Screen 2: across the trench", () => {
  it("locks the probes until Predict and Why are both committed", () => {
    const s = atS2();
    expect(s.s2.step).toBe("predict");
    expect(controlsLive(s)).toBe(false);
    expect(step(s, tap("e4"))).toBe(s);
    const why = run(s, [{ type: "pickPredict", index: 0 }, { type: "advance" }]);
    expect(why.s2.step).toBe("why");
    expect(step(why, tap("e4"))).toBe(why);
  });

  it("never skips Predict or Why", () => {
    const s = atS2();
    expect(canAdvance(s)).toBe(false);
    expect(step(s, { type: "advance" })).toBe(s);
    expect(step(s, { type: "pickWhy", index: 1 })).toBe(s);
    expect(step(s, { type: "reconcile", index: 0 })).toBe(s);
    const why = run(s, [{ type: "pickPredict", index: 3 }, { type: "advance" }]);
    expect(step(why, { type: "advance" })).toBe(why);
    expect(step(why, { type: "pickPredict", index: 0 })).toBe(why);
  });

  it("never commits on a pick alone: moving through the options changes the pick and nothing else", () => {
    let s = atS2();
    for (const index of [0, 1, 2, 3, 1]) {
      s = step(s, { type: "pickPredict", index });
      expect(s.s2).toMatchObject({ step: "predict", predict: index });
    }
    s = step(s, { type: "advance" });
    for (const index of [3, 2, 1, 0]) {
      s = step(s, { type: "pickWhy", index });
      expect(s.s2).toMatchObject({ step: "why", why: index });
    }
    expect(step(s, { type: "pickPredict", index: 9 })).toBe(s);
    expect(step(s, { type: "pickWhy", index: -1 })).toBe(s);
    expect(step(s, { type: "pickWhy", index: 4 })).toBe(s);
  });

  const toTest = () => run(atS2(), [{ type: "pickPredict", index: 2 }, { type: "advance" }, { type: "pickWhy", index: 1 }, { type: "advance" }]);

  it.each([
    ["the half-row reading", [tap("e4"), tap("f4"), tap("e6"), tap("e4")], "strip"],
    ["the trench reading", [tap("c4"), tap("e4"), tap("c6"), tap("c4")], "trench"],
    ["the two-rows reading", [tap("c4"), tap("e4"), tap("f4")], "rows"],
  ] as Array<[string, Action[], string]>)("never moves on without %s", (_name, taps, missing) => {
    const s = run(toTest(), taps);
    expect(s2Missing(s.s2)).toEqual([missing]);
    expect(canAdvance(s)).toBe(false);
    expect(step(s, { type: "advance" })).toBe(s);
  });

  it("takes any pair across the trench on one row, in either order, and no pair with a rail hole", () => {
    expect(run(toTest(), [tap("j9"), tap("a9")]).s2.observed).toEqual(["trench"]);
    expect(run(toTest(), [tap("b1"), tap("g1")]).s2.observed).toEqual(["trench"]);
    expect(run(toTest(), [tap("f4"), tap("e4")]).s2.observed).toEqual(["trench"]);
    // Rails: one rail (connected), a rail and its neighbour row, rail to rail across the board, one rail column.
    for (const [a, b] of [["w1", "w9"], ["x4", "a4"], ["w4", "z4"], ["x4", "y4"], ["w2", "x2"], ["j4", "y4"]] as Array<[HoleId, HoleId]>) expect(run(toTest(), [tap(a), tap(b)]).s2.observed, `${a} ${b}`).toEqual([]);
    // Different rows on opposite sides, and a diagonal, meet nothing.
    for (const [a, b] of [["e4", "f5"], ["a5", "f4"], ["j1", "a10"]] as Array<[HoleId, HoleId]>) expect(run(toTest(), [tap(a), tap(b)]).s2.observed, `${a} ${b}`).toEqual([]);
  });

  it("takes any two rows on one side of the trench as the two-rows reading, and no pair that crosses it", () => {
    for (const [a, b] of [["a4", "b5"], ["f2", "h5"], ["c4", "c6"], ["e1", "a10"], ["j9", "f8"]] as Array<[HoleId, HoleId]>) {
      const s = run(toTest(), [tap(a), tap(b)]);
      expect(s.s2.observed, `${a} ${b}`).toEqual(["rows"]);
      expect(probeReading(s.bench.probes)).toEqual({ kind: "rows", connected: false });
    }
    expect(run(toTest(), [tap("a5"), tap("f4")]).s2.observed).toEqual([]);
  });

  it("keeps a reading once taken and takes them in any order", () => {
    const s = run(toTest(), [tap("c6"), tap("c4"), tap("e4"), tap("f4"), tap("e4")]);
    expect([...s.s2.observed].sort()).toEqual(["rows", "strip", "trench"]);
    expect(canAdvance(s)).toBe(true);
  });

  it("never opens the wrap-up or Engineering depth before the reconcile pick", () => {
    const explain = run(toTest(), [...S2_TEST, { type: "advance" }]);
    expect(explain.s2.step).toBe("explain");
    expect(screenDone(explain)).toBe(false);
    expect(depthUnlocked(explain)).toBe(false);
    expect(step(explain, CONT)).toBe(explain);
    expect(explain.live).toContain(L4["l4.s2.studentDidNotHold"]);
  });

  it.each([0, 1])("finishes on reconcile option %i, once", (index) => {
    const s = run(atS2(), S2_WORK(2, 1, index));
    expect(s.s2.reconcile).toBe(index);
    expect(screenDone(s)).toBe(true);
    expect(depthUnlocked(s)).toBe(true);
    expect(s.live).toContain(index === L4_QUESTIONS.L4_S2_Reconcile.correctIndex ? L4["l4.s2.badgeFits"] : L4["l4.s2.badgeCheck"]);
    expect(s.live).toContain(L4["l4.s2.reconcile.explain"]);
    expect(step(s, { type: "reconcile", index: 1 - index })).toBe(s);
    expect(step(s, CONT).screen).toBe("s3");
  });

  it("gives each of the sixteen prediction and reason pairs its targeted line", () => {
    const want: Record<string, string> = {
      "2,1": "l4.s2.fb.bothMatched",
      "2,0": "l4.s2.fb.outcomeOnly",
      "2,2": "l4.s2.fb.outcomeOnly",
      "2,3": "l4.s2.fb.outcomeUncertainWhy",
      "3,1": "l4.s2.fb.uncertainWithReason",
      "3,0": "l4.s2.fb.uncertainExplored",
      "3,2": "l4.s2.fb.uncertainExplored",
      "3,3": "l4.s2.fb.uncertainExplored",
      "0,1": "l4.s2.fb.reasonOnly",
      "1,1": "l4.s2.fb.reasonOnly",
      "0,0": "l4.s2.fb.neitherMatched",
      "0,2": "l4.s2.fb.neitherMatched",
      "0,3": "l4.s2.fb.neitherMatched",
      "1,0": "l4.s2.fb.neitherMatched",
      "1,2": "l4.s2.fb.neitherMatched",
      "1,3": "l4.s2.fb.neitherMatched",
    };
    expect(Object.keys(want)).toHaveLength(16);
    expect(PREDICT_OPTIONS).toHaveLength(4);
    expect(WHY_OPTIONS).toHaveLength(4);
    expect(RECONCILE_OPTIONS).toHaveLength(2);
    for (let p = 0; p < 4; p += 1) for (let w = 0; w < 4; w += 1) {
      expect(s2FeedbackKey(p, w), `${p},${w}`).toBe(want[`${p},${w}`]);
      const s = run(atS2(), S2_WORK(p, w).slice(0, -1));
      expect(s.live, `${p},${w}`).toContain(L4[s2FeedbackKey(p, w)]);
      // No pair is penalised: every one reaches the same finish.
      expect(screenDone(step(s, { type: "reconcile", index: 1 }))).toBe(true);
    }
  });
});

describe("Screen 3: the aligned cutaway", () => {
  it("has no board input", () => {
    const s = atS3();
    expect(controlsLive(s)).toBe(false);
    expect(step(s, tap("a1"))).toBe(s);
  });

  it("never finishes on the cutaway alone", () => {
    const s = run(atS3(), [{ type: "toggleCutaway" }, { type: "toggleCutaway" }, { type: "toggleCutaway" }]);
    expect(s.s3).toMatchObject({ cutaway: true, sawCutaway: true, zones: [] });
    expect(screenDone(s)).toBe(false);
    expect(step(s, CONT)).toBe(s);
    expect(depthUnlocked(s)).toBe(false);
  });

  it.each([
    [["row", "trench", "rail"]],
    [["row", "trench"]],
    [["rail"]],
  ] as Array<[Array<"row" | "trench" | "rail">]>)("never finishes on zones %j without the cutaway", (zones) => {
    const s = run(atS3(), zones.map((zone) => ({ type: "inspect", zone }) as Action));
    expect(screenDone(s)).toBe(false);
    expect(step(s, CONT)).toBe(s);
  });

  it("never finishes with the cutaway and only two zones, however often they are pressed", () => {
    const s = run(atS3(), [{ type: "toggleCutaway" }, { type: "inspect", zone: "row" }, { type: "inspect", zone: "row" }, { type: "inspect", zone: "rail" }, { type: "inspect", zone: "rail" }]);
    expect(s.s3.zones).toEqual(["row", "rail"]);
    expect(screenDone(s)).toBe(false);
    expect(s.live).toContain(L4["l4.s3.nudgeZones"]);
  });

  it("finishes in either order and keeps the finish when the cover goes back on", () => {
    const zonesFirst = run(atS3(), [{ type: "inspect", zone: "rail" }, { type: "inspect", zone: "trench" }, { type: "inspect", zone: "row" }]);
    expect(zonesFirst.live).toContain(L4["l4.s3.nudgeCutaway"]);
    const done = step(zonesFirst, { type: "toggleCutaway" });
    expect(screenDone(done)).toBe(true);
    expect(done.live).toContain(L4["l4.s3.explain"]);
    const closed = step(done, { type: "toggleCutaway" });
    expect(closed.s3.cutaway).toBe(false);
    expect(screenDone(closed)).toBe(true);
    expect(step(run(atS3(), S3_WORK), CONT).screen).toBe("s4");
  });
});

describe("Screen 4: the worked build", () => {
  it("starts with the battery on the left rails, the switch off and an empty, locked board", () => {
    const s = atS4();
    expect(s.bench).toMatchObject({ power: { plus: "LP", minus: "LM" }, switchOn: false, placed: {}, hand: null });
    expect(controlsLive(s)).toBe(false);
    expect(trayParts(s)).toEqual([]);
    for (const action of [tap("c3"), { type: "pickPart", part: "led" }, SWITCH, CONT, { type: "profBuildTick" }] as Action[]) expect(step(s, action)).toBe(s);
  });

  it("builds in Professor Ohmie's order and switches on last", () => {
    let s = atS4();
    s = step(s, { type: "profBuild" });
    expect(s.bench.placed).toEqual({ resistor: DEMO_STEPS[0].seat });
    // An animated build cannot be hurried by pressing again.
    expect(step(s, { type: "profBuild" })).toBe(s);
    expect(step(s, { type: "profBuild", instant: true })).toBe(s);
    s = step(s, { type: "profBuildTick" });
    expect(s.bench.placed.led).toEqual({ a: "c3", b: "c5" });
    s = step(s, { type: "profBuildTick" });
    expect(s.bench.placed.jumper1).toEqual({ a: "e5", b: "x5" });
    expect(s.bench.switchOn).toBe(false);
    expect(isLit(s)).toBe(false);
    expect(statusPill(s)).toBe(L4["l4.status.beaconOff"]);
    s = step(s, { type: "profBuildTick" });
    expect(s.s4.demoStep).toBe(4);
    expect(s.bench.switchOn).toBe(true);
    expect(isLit(s)).toBe(true);
    // Professor Ohmie's lit beacon is not the learner's: nothing is credited and nothing can be touched.
    expect(s.s4.done).toBe(false);
    expect(screenDone(s)).toBe(false);
    expect(controlsLive(s)).toBe(false);
    expect(step(s, CONT)).toBe(s);
    expect(step(s, SWITCH)).toBe(s);
    s = step(s, { type: "profBuildTick" });
    expect(s.s4.demoDone).toBe(true);
    expect(s.bench).toMatchObject({ switchOn: false, placed: { resistor: GUIDED_RESISTOR }, hand: null });
    expect(trayParts(s)).toEqual(["led", "jumper1"]);
    expect(s.live).toContain(L4["l4.s4.liveModelDone"]);
    expect(screenDone(s)).toBe(false);
    expect(step(s, CONT)).toBe(s);
    expect(step(s, { type: "profBuild" })).toBe(s);
    expect(step(s, { type: "profBuildTick" })).toBe(s);
  });

  it("takes one press per static step under reduced motion, and ignores ticks", () => {
    let s = step(atS4(), { type: "profBuild", instant: true });
    expect(step(s, { type: "profBuildTick" })).toBe(s);
    for (const demoStep of [2, 3, 4]) {
      s = step(s, { type: "profBuild" });
      expect(s.s4.demoStep).toBe(demoStep);
    }
    expect(s.s4.demoDone).toBe(false);
    s = step(s, { type: "profBuild" });
    expect(s.s4.demoDone).toBe(true);
  });
});

describe("Screen 4: the guided build", () => {
  it("lights only with the LED, the jumper and the switch on", () => {
    const built = run(atS4Build(), S4_BUILD.slice(0, -1));
    expect(built.bench.switchOn).toBe(false);
    expect(built.s4.done).toBe(false);
    expect(s4LineKey(built)).toBe("l4.s4.wrongSwitchOff");
    expect(s4Prompt(built)).toBe(L4["l4.s4.promptSwitchOn"]);
    expect(step(built, CONT)).toBe(built);
    const lit = step(built, SWITCH);
    expect(lit.s4.done).toBe(true);
    expect(s4Line(lit)).toBe(L4["l4.s4.success"]);
    expect(s4Prompt(lit)).toBe(L4["l4.s4.promptSolved"]);
    expect(statusPill(lit)).toBe(L4["l4.status.beaconLit"]);
    // The finished bench is locked.
    expect(controlsLive(lit)).toBe(false);
    expect(step(lit, SWITCH)).toBe(lit);
    expect(step(lit, { type: "removePart", part: "led" })).toBe(lit);
    expect(step(lit, CONT).screen).toBe("s5");
  });

  it("lights in either build order, switch first or last", () => {
    expect(run(atS4Build(), [SWITCH, ...seat("jumper1", "x9", "a5"), ...seat("led", "e3", "d5")]).s4.done).toBe(true);
  });

  const dark: Array<[string, Action[], string | null, string]> = [
    ["a reversed LED", [...seat("led", "c5", "c3"), ...seat("jumper1", "e5", "x5"), SWITCH], "l4.s4.wrongReversedLed", "l4.status.beaconDark"],
    ["both LED legs in one row", [...seat("led", "c3", "d3"), ...seat("jumper1", "e5", "x5"), SWITCH], "l4.s4.wrongSameRowLed", "l4.status.beaconDark"],
    ["an LED that misses row 3", [...seat("led", "c4", "c5"), ...seat("jumper1", "e5", "x5"), SWITCH], "l4.s4.wrongRowMismatch", "l4.status.beaconDark"],
    ["a jumper that misses the LED's strip", [...seat("led", "c3", "c5"), ...seat("jumper1", "e6", "x5"), SWITCH], "l4.s4.wrongRowMismatch", "l4.status.beaconDark"],
    ["an LED across the trench from the resistor", [...seat("led", "f3", "f5"), ...seat("jumper1", "j5", "x5"), SWITCH], "l4.s4.wrongRowMismatch", "l4.status.beaconDark"],
    ["a jumper across the LED", [...seat("led", "c3", "c5"), ...seat("jumper1", "e3", "e5"), SWITCH], "l4.s4.wrongLedJumperBypass", "l4.status.beaconDark"],
    ["an LED straight across the rails", [...seat("led", "w6", "x6"), SWITCH], "l4.s4.wrongUnprotected", "l4.status.cutoffTripped"],
    ["a jumper across the resistor", [...seat("led", "c3", "x5"), ...seat("jumper1", "w1", "e3"), SWITCH], "l4.s4.wrongUnprotected", "l4.status.cutoffTripped"],
    ["a jumper from rail to rail", [...seat("led", "c3", "c5"), ...seat("jumper1", "w5", "x5"), SWITCH], "l4.s4.wrongShort", "l4.status.cutoffTripped"],
    ["the switch on with the LED alone", [...seat("led", "c3", "c5"), SWITCH], null, "l4.status.beaconDark"],
    ["the switch on with nothing placed", [SWITCH], null, "l4.status.beaconDark"],
  ];
  it.each(dark)("never credits %s", (_name, actions, line, pill) => {
    const s = run(atS4Build(), actions);
    expect(s.s4.done).toBe(false);
    expect(screenDone(s)).toBe(false);
    expect(step(s, CONT)).toBe(s);
    expect(s4LineKey(s)).toBe(line);
    expect(statusPill(s)).toBe(L4[pill as keyof typeof L4]);
    if (line) expect(s.live).toContain(L4[line as keyof typeof L4]);
  });

  it("names the cutoff's fix in the prompt, and clears the cutoff when the fault is taken out", () => {
    const short = run(atS4Build(), [...seat("led", "c3", "c5"), ...seat("jumper1", "w5", "x5"), SWITCH]);
    expect(s4Prompt(short)).toBe(L4["l4.s4.promptRemoveShort"]);
    const cleared = step(short, { type: "removePart", part: "jumper1" });
    expect(reading(cleared.bench)?.state).toBe("dark");
    expect(run(cleared, seat("jumper1", "e5", "x5")).s4.done).toBe(true);
    const bare = run(atS4Build(), [...seat("led", "w6", "x6"), SWITCH]);
    expect(s4Prompt(bare)).toBe(L4["l4.s4.promptKeepResistor"]);
  });

  it("trips the cutoff the moment a fault is seated with the switch already on", () => {
    const s = run(atS4Build(), [SWITCH, ...seat("jumper1", "w5", "x5")]);
    expect(reading(s.bench)?.state).toBe("cutoff");
    expect(s.s4.done).toBe(false);
    // With the switch off the same fault shows nothing, and credits nothing.
    const off = step(s, SWITCH);
    expect(reading(off.bench)?.state).toBe("off");
    expect(s4LineKey(off)).toBeNull();
    expect(off.s4.done).toBe(false);
  });

  it("catches both resistor legs in one strip", () => {
    const s = run(atS4Build(), [...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5"), { type: "moveEnd", part: "resistor", end: "a" }, tap("b3"), SWITCH]);
    expect(s.bench.placed.resistor).toEqual({ a: "b3", b: "a3" });
    expect(s4LineKey(s)).toBe("l4.s4.wrongSameRowResistor");
    expect(s.s4.done).toBe(false);
    // Put back across the plus rail and row 3 it lights.
    expect(run(s, [{ type: "moveEnd", part: "resistor", end: "a" }, tap("w9")]).s4.done).toBe(true);
  });

  it("fixes a reversed LED with Flip", () => {
    const s = run(atS4Build(), [...seat("led", "c5", "c3"), ...seat("jumper1", "e5", "x5"), SWITCH]);
    const flipped = step(s, { type: "flipLed" });
    expect(flipped.bench.placed.led).toEqual({ a: "c3", b: "c5" });
    expect(flipped.s4.done).toBe(true);
  });

  it("prompts for what is still on the tray", () => {
    const s = atS4Build();
    expect(s4Prompt(s)).toBe(L4["l4.s4.prompt"]);
    expect(s4Prompt(run(s, seat("jumper1", "e5", "x5")))).toBe(L4["l4.s4.promptLed"]);
    expect(s4Prompt(run(s, seat("led", "c3", "c5")))).toBe(L4["l4.s4.promptJumper"]);
  });
});

describe("Screen 4: steps and cues follow the board's connectivity", () => {
  it("follows Professor Ohmie's demonstration during the worked build", () => {
    const states = [atS4(), ...[1, 2, 3, 4].map((n) => run(atS4(), DEMO.slice(0, n)))];
    expect(states.map((s) => s4Steps(s))).toEqual([
      { phase: "demo", steps: ["todo", "todo", "todo"] },
      { phase: "demo", steps: ["current", "todo", "todo"] },
      { phase: "demo", steps: ["done", "current", "todo"] },
      { phase: "demo", steps: ["done", "done", "current"] },
      { phase: "demo", steps: ["done", "done", "done"] },
    ]);
  });

  it("starts the learner's build with only the seated resistor ticked", () => {
    const s = atS4Build();
    expect(s4Steps(s)).toEqual({ phase: "build", steps: ["done", "current", "todo"] });
    expect(guidedWiring(s.bench)).toMatchObject({ resistor: true, feed: "L3", led: false, returned: false });
  });

  it("ticks a step only while its connection holds", () => {
    const led = run(atS4Build(), seat("led", "c3", "c5"));
    expect(s4Steps(led).steps).toEqual(["done", "done", "current"]);
    expect(s4Steps(run(led, seat("jumper1", "e5", "x5"))).steps).toEqual(["done", "done", "done"]);
    // Each part across two strips is ticked for what it is; the loop is ticked only when it is really closed: not
    // with a jumper that misses the LED's strip, an LED that misses the resistor's strip, or a reversed LED.
    expect(s4Steps(run(led, seat("jumper1", "e6", "x5"))).steps).toEqual(["done", "done", "current"]);
    expect(s4Steps(run(atS4Build(), seat("led", "c4", "c5"))).steps).toEqual(["done", "done", "current"]);
    expect(s4Steps(run(atS4Build(), [...seat("led", "c5", "c3"), ...seat("jumper1", "e5", "x5")])).steps).toEqual(["done", "done", "current"]);
    // A part with both legs in one strip, or in one rail, is not across two strips.
    expect(s4Steps(run(atS4Build(), seat("led", "c4", "d4"))).steps).toEqual(["done", "current", "todo"]);
    expect(s4Steps(run(atS4Build(), seat("led", "x3", "x7"))).steps).toEqual(["done", "current", "todo"]);
    // Taking the resistor out unticks its step and the loop; the LED stays across its two strips.
    const noResistor = run(led, [...seat("jumper1", "e5", "x5"), { type: "removePart", part: "resistor" }]);
    expect(s4Steps(noResistor).steps).toEqual(["current", "done", "todo"]);
    expect(s4Steps(run(led, [{ type: "moveEnd", part: "resistor", end: "b" }])).steps).toEqual(["current", "done", "todo"]);
    // The finished build is all ticked.
    expect(s4Steps(run(atS4Build(), S4_BUILD))).toEqual({ phase: "build", steps: ["done", "done", "done"] });
  });

  it("marks the strip the resistor really feeds, wherever its ends were put", () => {
    const base = atS4Build();
    expect(s4Cues(base)).toEqual([]);
    expect(s4Cues(step(base, { type: "pickPart", part: "led" }))).toEqual(["L3"]);
    // Reseated the other way round on the same strips: still row 3.
    const swapped = run(base, [{ type: "removePart", part: "resistor" }, ...seat("resistor", "a3", "w3"), { type: "pickPart", part: "led" }]);
    expect(s4Cues(swapped)).toEqual(["L3"]);
    // Moved to row 7: row 7, never row 3.
    const moved = run(base, [{ type: "moveEnd", part: "resistor", end: "b" }, tap("b7"), { type: "pickPart", part: "led" }]);
    expect(s4Cues(moved)).toEqual(["L7"]);
    // Jumpered on: the whole net is marked.
    const across = run(base, [{ type: "moveEnd", part: "resistor", end: "b" }, tap("f8"), { type: "pickPart", part: "led" }]);
    expect(s4Cues(across)).toEqual(["R8"]);
    // No resistor feeding anything: nothing is marked.
    expect(s4Cues(run(base, [{ type: "removePart", part: "resistor" }, { type: "pickPart", part: "led" }]))).toEqual([]);
    expect(s4Cues(run(base, [{ type: "removePart", part: "resistor" }, ...seat("resistor", "a3", "b3"), { type: "pickPart", part: "led" }]))).toEqual([]);
    // Only the longer leg is cued; the second leg is the learner's choice.
    expect(s4Cues(run(base, [{ type: "pickPart", part: "led" }, tap("c3")]))).toEqual([]);
  });

  it("marks the return jumper's two ends from the LED's own strips, either end first", () => {
    const led = run(atS4Build(), seat("led", "c3", "c7"));
    const inHand = step(led, { type: "pickPart", part: "jumper1" });
    expect(s4Cues(inHand)).toEqual(["L7"]);
    expect(s4Cues(step(inHand, tap("e7")))).toEqual(["LM"]);
    expect(s4Cues(step(inHand, tap("x2")))).toEqual(["L7"]);
    // Before the LED is in place the jumper has nowhere certain to go.
    expect(s4Cues(step(atS4Build(), { type: "pickPart", part: "jumper1" }))).toEqual([]);
    // Screen 5 never marks anything.
    expect(s4Cues(run(atS5(), [...seat("resistor", "w3", "a3"), { type: "pickPart", part: "led" }]))).toEqual([]);
  });

  it("lights with the LED's flat-edge leg straight in the minus rail and no jumper", () => {
    const built = run(atS4Build(), seat("led", "b3", "x4"));
    expect(s4Steps(built).steps).toEqual(["done", "done", "done"]);
    expect(s4Prompt(built)).toBe(L4["l4.s4.promptSwitchOn"]);
    expect(trayParts(built)).toEqual(["jumper1"]);
    const lit = step(built, SWITCH);
    expect(lit.s4.done).toBe(true);
    expect(statusPill(lit)).toBe(L4["l4.status.beaconLit"]);
  });

  it("lights on a resistor the learner moved, and names a missing resistor", () => {
    const moved = run(atS4Build(), [{ type: "moveEnd", part: "resistor", end: "b" }, tap("b7"), ...seat("led", "c7", "c9"), ...seat("jumper1", "e9", "x1"), SWITCH]);
    expect(moved.s4.done).toBe(true);
    const out = run(atS4Build(), [{ type: "removePart", part: "resistor" }, ...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5"), SWITCH]);
    expect(s4LineKey(out)).toBe("l4.s4.wrongResistorUnseated");
    expect(out.s4.done).toBe(false);
    // A lifted end says nothing yet.
    expect(s4LineKey(run(atS4Build(), [SWITCH, { type: "moveEnd", part: "resistor", end: "b" }]))).toBeNull();
  });

  it("prompts for the next connection the board still lacks", () => {
    const base = atS4Build();
    expect(s4Prompt(base)).toBe(L4["l4.s4.prompt"]);
    expect(s4Prompt(run(base, seat("led", "c4", "c5")))).toBe(L4["l4.s4.promptConnectResistorStrip"]);
    expect(s4Prompt(run(base, seat("led", "c5", "c3")))).toBe(L4["l4.s4.promptFlipLed"]);
    expect(s4Prompt(run(base, seat("led", "c3", "d3")))).toBe(L4["l4.s4.promptLed"]);
    expect(s4Prompt(run(base, seat("led", "c3", "c5")))).toBe(L4["l4.s4.promptJumper"]);
    expect(s4Prompt(run(base, [...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5")]))).toBe(L4["l4.s4.promptSwitchOn"]);
  });
});

describe("placing parts", () => {
  const bench = () => atS4Build();

  it("seats a part leg by leg and announces legs by name", () => {
    let s = step(bench(), { type: "pickPart", part: "led" });
    expect(s.bench.hand).toEqual({ part: "led", a: null, b: null, next: "a", origin: null });
    expect(s.live).toContain("Select first hole for LED longer leg (+).");
    s = step(s, tap("c3"));
    expect(s.bench.hand).toMatchObject({ a: "c3", b: null, next: "b" });
    expect(s.live).toContain("Select second hole for LED shorter leg, flat edge (−).");
    expect(holeAria(s.bench, "c3")).toBe("Row 3, column c, occupied by LED longer leg (+)");
    s = step(s, tap("c5"));
    expect(s.bench.hand).toBeNull();
    expect(s.bench.placed.led).toEqual({ a: "c3", b: "c5" });
    expect(s.live).toContain("Red LED: LED longer leg (+) in c3, LED shorter leg, flat edge (−) in c5.");
    expect(holeAria(s.bench, "c5")).toBe("Row 5, column c, occupied by LED shorter leg, flat edge (−)");
    expect(legLabel("jumper2", "b")).toBe("Jumper wire end 2");
    expect(legLabel("resistor", "a")).toBe("Series resistor end 1");
  });

  it("takes one leg per hole", () => {
    const s = step(bench(), { type: "pickPart", part: "led" });
    const refused = step(s, tap("a3"));
    expect(refused.bench).toBe(s.bench);
    expect(refused.live).toBe("a3 already holds a leg. Pick an empty hole.");
    const first = step(s, tap("c3"));
    expect(step(first, tap("c3")).bench).toBe(first.bench);
  });

  it("does nothing on a hole press with nothing in hand", () => {
    const s = bench();
    expect(step(s, tap("c3"))).toBe(s);
    expect(step(s, tap("a3"))).toBe(s);
  });

  it("cancels a tray part back to the tray, with its first leg", () => {
    const s = run(bench(), [{ type: "pickPart", part: "led" }, tap("c3")]);
    const dropped = step(s, { type: "dropHand" });
    expect(dropped.bench.hand).toBeNull();
    expect(dropped.bench.placed.led).toBeUndefined();
    expect(trayParts(dropped)).toContain("led");
    expect(step(dropped, { type: "dropHand" })).toBe(dropped);
    // Pressing the part's own tray button again does the same.
    expect(step(s, { type: "pickPart", part: "led" }).bench.hand).toBeNull();
  });

  it("moves one end and puts it back on Cancel", () => {
    const seated = run(bench(), seat("led", "c3", "c5"));
    const lifted = step(seated, { type: "moveEnd", part: "led", end: "b" });
    expect(lifted.bench.placed.led).toBeUndefined();
    expect(lifted.bench.hand).toEqual({ part: "led", a: "c3", b: null, next: "b", origin: { a: "c3", b: "c5" } });
    expect(trayParts(lifted)).not.toContain("led");
    expect(step(lifted, tap("d6")).bench.placed.led).toEqual({ a: "c3", b: "d6" });
    expect(step(lifted, { type: "dropHand" }).bench.placed.led).toEqual({ a: "c3", b: "c5" });
    // Picking up another part first puts the lifted end back.
    const other = step(lifted, { type: "pickPart", part: "jumper1" });
    expect(other.bench.placed.led).toEqual({ a: "c3", b: "c5" });
    expect(other.bench.hand?.part).toBe("jumper1");
  });

  it("removes a seated part to the tray", () => {
    const s = run(bench(), [...seat("led", "c3", "c5"), { type: "removePart", part: "led" }]);
    expect(s.bench.placed.led).toBeUndefined();
    expect(trayParts(s)).toContain("led");
    expect(step(s, { type: "removePart", part: "led" })).toBe(s);
    expect(step(s, { type: "flipLed" })).toBe(s);
    expect(step(s, { type: "moveEnd", part: "led", end: "a" })).toBe(s);
  });

  it("offers only this screen's parts", () => {
    const s = bench();
    expect(step(s, { type: "pickPart", part: "jumper2" })).toBe(s);
    expect(step(s, { type: "pickPart", part: "wire" as PartId })).toBe(s);
    expect(step(s, { type: "clearBoard" })).toBe(s);
  });
});

const SETUP_TEXTS = { standard: "l4.s5.text", covered: "l4.s5.textCovered", rightPower: "l4.s5.textRightPower" } as const;
const SETUP_ARIAS = { standard: "l4.s5.setupLeftRailsAria", covered: "l4.s5.setupClipRailsAria", rightPower: "l4.s5.setupRightRailsAria" } as const;

describe("Screen 5: entry", () => {
  it("opens an empty board with the switch off and nothing in hand, on every setup", () => {
    for (const [i, variant] of VARIANT_IDS.entries()) {
      const s = atS5(seq(i / 3 + 0.01));
      expect(s.attempt).toMatchObject({ variant, kind: "first", assisted: false, hintLevel: 0, solved: false, touched: false });
      expect(s.bench).toMatchObject({ power: VARIANTS[variant].power, blocked: VARIANTS[variant].blocked, switchOn: false, placed: {}, hand: null, probes: { a: null, b: null } });
      expect(s.result).toBeNull();
      expect(s5Hint(s)).toBeNull();
      expect(s5View(s)).toMatchObject({ text: L4[SETUP_TEXTS[variant]], line: L4["l4.s5.neutralInitial"], solved: false });
      expect(s.live).toBe(`${L4["l4.s5.entryLive"]} ${L4[SETUP_ARIAS[variant]]}`);
      expect(setupAria(s.bench)).toBe(L4[SETUP_ARIAS[variant]]);
      expect(powerLabel(s.bench)).toBe(L4[variant === "rightPower" ? "l4.canvas.rightRailsPowered" : "l4.canvas.leftRailsPowered"]);
      expect(trayParts(s)).toEqual(["resistor", "led", "jumper1", "jumper2", "jumper3"]);
      expect(statusPill(s)).toBe(L4["l4.status.beaconOff"]);
    }
  });
});

describe("Screen 5: any valid layout earns unaided mastery", () => {
  const layouts: Array<[string, VariantId, Action[]]> = [
    ["resistor then LED on the left", "standard", [...seat("resistor", "w3", "a3"), ...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5")]],
    ["LED then resistor", "standard", [...seat("led", "w2", "b2"), ...seat("resistor", "d2", "x7")]],
    ["the right half, power jumpered across", "standard", [...seat("jumper1", "w9", "f9"), ...seat("resistor", "g9", "g7"), ...seat("led", "j7", "j6"), ...seat("jumper2", "f6", "x6")]],
    ["a part across the trench", "standard", [...seat("resistor", "w5", "e5"), ...seat("led", "d5", "f5"), ...seat("jumper1", "j5", "x1")]],
    ["three jumpers", "standard", [...seat("jumper1", "w1", "a1"), ...seat("resistor", "b1", "b4"), ...seat("jumper2", "e4", "f8"), ...seat("led", "g8", "g9"), ...seat("jumper3", "j9", "x2")]],
    ["rows 5-10 under the fort clip", "covered", [...seat("resistor", "w10", "a10"), ...seat("led", "e10", "e6"), ...seat("jumper1", "a6", "x5")]],
    ["LED first under the fort clip", "covered", [...seat("led", "w5", "j9"), ...seat("resistor", "f9", "x10")]],
    ["the right rails", "rightPower", [...seat("resistor", "y1", "j1"), ...seat("led", "f1", "f2"), ...seat("jumper1", "j2", "z10")]],
    ["the right rails, LED first, on the left half", "rightPower", [...seat("jumper1", "y4", "a4"), ...seat("led", "b4", "b6"), ...seat("resistor", "e6", "z6")]],
  ];
  it.each(layouts)("%s", (_name, variant, actions) => {
    const start = atS5(seq(VARIANT_IDS.indexOf(variant) / 3 + 0.01));
    expect(start.attempt?.variant).toBe(variant);
    const built = run(start, actions);
    expect(built.attempt?.solved).toBe(false);
    const s = step(built, SWITCH);
    expect(s.attempt?.solved).toBe(true);
    expect(s.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(true);
    expect(s.best).toBe("unaided");
    expect(s5View(s)).toMatchObject({ solved: true, line: L4["l4.s5.solvedUnaided"], thisRun: L4["l4.s5.xpUnaided"], dealLabel: L4["l4.s5.practiceAnotherBtn"] });
    expect(s.live).toContain(L4["l4.s5.beaconRestoredLive"]);
    // Solved: the bench is locked.
    expect(controlsLive(s)).toBe(false);
    for (const action of [SWITCH, { type: "clearBoard" }, { type: "removePart", part: "led" }, { type: "hint" }, { type: "skip" }] as Action[]) expect(step(s, action)).toBe(s);
  });

  it("also lights when the switch goes on first", () => {
    const s = run(atS5(), [SWITCH, ...layout("standard")]);
    expect(s.result?.outcome).toBe("unaided");
  });
});

describe("Screen 5: what never earns credit", () => {
  const start = () => atS5();
  const cases: Array<[string, Action[], string, string]> = [
    ["an LED straight across the rails", [...seat("led", "w4", "x4"), SWITCH], "cutoff", "l4.s5.rejectUnprotected"],
    ["an LED across the rails with the resistor parked", [...seat("resistor", "a1", "a2"), ...seat("led", "w4", "x4"), SWITCH], "cutoff", "l4.s5.rejectUnprotected"],
    ["both resistor legs in one five-hole strip", [...seat("jumper1", "w3", "a3"), ...seat("resistor", "b3", "c3"), ...seat("led", "e3", "e5"), ...seat("jumper2", "a5", "x5"), SWITCH], "cutoff", "l4.s5.rejectUnprotected"],
    ["both resistor legs in the plus rail", [...seat("resistor", "w3", "w4"), ...seat("led", "w6", "x6"), SWITCH], "cutoff", "l4.s5.rejectUnprotected"],
    ["a jumper across the resistor", [...layout("standard"), ...seat("jumper2", "w1", "e6"), SWITCH], "cutoff", "l4.s5.rejectUnprotected"],
    ["a jumper from the plus rail to the minus rail", [...layout("standard"), ...seat("jumper2", "w1", "x1"), SWITCH], "cutoff", "l4.s5.rejectShort"],
    ["a rail short alone", [...seat("jumper1", "w1", "x1"), SWITCH], "cutoff", "l4.s5.rejectShort"],
    ["both LED legs in one strip", [...seat("resistor", "w6", "a6"), ...seat("led", "b6", "c6"), ...seat("jumper1", "d6", "x8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["a reversed LED", [...seat("resistor", "w6", "a6"), ...seat("led", "b8", "b6"), ...seat("jumper1", "c8", "x8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["a missed row", [...seat("resistor", "w6", "a6"), ...seat("led", "b7", "b8"), ...seat("jumper1", "c8", "x8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["a gap at the trench", [...seat("resistor", "w6", "a6"), ...seat("led", "f6", "f8"), ...seat("jumper1", "j8", "x8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["the rail pair with no battery", [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8"), ...seat("jumper1", "h8", "z8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["no return jumper", [...seat("resistor", "w6", "a6"), ...seat("led", "b6", "b8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["no resistor", [...seat("led", "w6", "b8"), SWITCH], "dark", "l4.s5.neutralDark"],
    ["the switch left off", layout("standard"), "off", "l4.s5.neutralDark"],
    ["a first leg seated and the part still in hand", [...seat("resistor", "w6", "a6"), ...seat("led", "b6", "b8"), { type: "pickPart", part: "jumper1" }, tap("c8"), SWITCH], "dark", "l4.s5.neutralDark"],
  ];
  it.each(cases)("%s", (_name, actions, state, line) => {
    const s = run(start(), actions);
    expect(reading(s.bench)?.state).toBe(state);
    expect(isLit(s)).toBe(false);
    expect(s.attempt?.solved).toBe(false);
    expect(s.result).toBeNull();
    expect(s.best).toBeNull();
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s5View(s)).toMatchObject({ solved: false, line: L4[line as keyof typeof L4], thisRun: null });
    expect(step(s, { type: "deal" })).toBe(s);
    expect(step(s, { type: "restart" })).toBe(s);
    expect(step(s, CONT)).toBe(s);
    expect(step(s, { type: "toggleBump" })).toBe(s);
  });

  it("clears a tripped cutoff only by taking the fault out, and then pays the recovered score, never the unaided one", () => {
    const tripped = run(start(), [...layout("standard"), ...seat("jumper2", "w1", "x1"), SWITCH]);
    expect(statusPill(tripped)).toBe(L4["l4.status.cutoffTripped"]);
    expect(tripped.attempt?.cutoff).toBe(true);
    // Flipping the switch off and on again trips it again.
    const again = run(tripped, [SWITCH, SWITCH]);
    expect(reading(again.bench)?.state).toBe("cutoff");
    expect(again.attempt?.solved).toBe(false);
    const fixed = step(again, { type: "removePart", part: "jumper2" });
    expect(fixed.result).toEqual({ outcome: "recovered", xp: RECOVERED_XP, kind: "first" });
    expect(earnsUnaidedMastery(fixed)).toBe(false);
  });

  it("refuses the rows under the fort clip", () => {
    const s = atS5(seq(0.34));
    expect(s.attempt?.variant).toBe("covered");
    const picked = step(s, { type: "pickPart", part: "resistor" });
    for (const hole of ["w1", "a2", "e3", "j4", "z4"] as HoleId[]) {
      const refused = step(picked, tap(hole));
      expect(refused.bench).toBe(picked.bench);
      expect(refused.live).toContain("is covered by the fort clip. Pick an open row.");
      expect(holeAria(s.bench, hole)).toContain(", blocked by clip");
    }
    expect(step(picked, tap("w5")).bench.hand?.a).toBe("w5");
  });

  it("empties the board on Reset board and keeps the switch as it was", () => {
    const s = run(start(), [...seat("resistor", "w6", "a6"), { type: "pickPart", part: "led" }, tap("b6"), SWITCH, { type: "clearBoard" }]);
    expect(s.bench).toMatchObject({ placed: {}, hand: null, switchOn: true });
    expect(step(s, { type: "clearBoard" })).toBe(s);
  });
});

describe("Screen 5: hints never confer unaided mastery", () => {
  it("gives two levels, in order, fitted to the board, and names holes only for a one-jumper bypass", () => {
    let s = atS5();
    s = step(s, { type: "hint" });
    expect(s.attempt).toMatchObject({ assisted: true, hintLevel: 1 });
    expect(s5Hint(s)).toEqual({ level: 1, text: L4["l4.s5.hint1"], about: null, part: null, parts: [] });
    s = step(s, { type: "hint" });
    // Tenth repair (Leo low 5): an empty switched-off board is asked to build the loop, never to switch on.
    expect(s5Hint(s)).toEqual({ level: 2, text: L4["l4.s5.hint2Open"], about: "open", part: null, parts: [] });
    expect(s.live).toBe(L4["l4.s5.hint2Open"]);
    expect(step(s, { type: "hint" })).toBe(s);
    // Jumpers alone are still no loop to test; the resistor or the LED seated brings the switch line back.
    expect(s5Hint(run(s, seat("jumper1", "c3", "c5")))?.text).toBe(L4["l4.s5.hint2Open"]);
    expect(s5Hint(run(s, seat("resistor", "w6", "a6")))).toEqual({ level: 2, text: L4["l4.s5.hint2Switch"], about: "switch", part: null, parts: [] });
    expect(s5Hint(run(s, seat("led", "b6", "b8")))?.text).toBe(L4["l4.s5.hint2Switch"]);
    // A rail short on an otherwise empty board is still named first, switch off and on.
    expect(s5Hint(run(s, seat("jumper1", "w6", "x6")))?.text).toBe(L4["l4.s5.hint2Short"]);
    expect(s5Hint(step(s, SWITCH))?.text).toBe(L4["l4.s5.hint2Open"]);
    for (const key of ["l4.s5.hint1", "l4.s5.hint2Switch", "l4.s5.hint2Short", "l4.s5.hint2Unprotected", "l4.s5.hint2LedBypassed", "l4.s5.hint2LedJumperBypass", "l4.s5.hint2Polarity", "l4.s5.hint2Open"] as const)
      expect(L4[key]).not.toMatch(/\b[a-j](10|[1-9])\b|\brow \d/i);
  });

  // More help speaks to the most urgent thing on the board: switch, rail short, missing protection, bypassed LED,
  // reversed LED in a protected loop, open path. Protection always comes before polarity.
  const RES = seat("resistor", "w6", "a6");
  const hint2: Array<[string, Action[], string, string]> = [
    ["an empty board", [], "open", "l4.s5.hint2Open"],
    ["a gap in the loop", [...RES, ...seat("led", "b6", "b8"), ...seat("jumper1", "c9", "x8")], "open", "l4.s5.hint2Open"],
    ["a jumper from rail to rail", seat("jumper1", "w1", "x1"), "short", "l4.s5.hint2Short"],
    ["a rail short through two jumpers and a row", [...seat("jumper1", "w1", "a1"), ...seat("jumper2", "e1", "x9")], "short", "l4.s5.hint2Short"],
    ["a rail short beside an unprotected LED", [...seat("jumper1", "w1", "x1"), ...seat("led", "w2", "x2")], "short", "l4.s5.hint2Short"],
    ["a rail short beside a reversed, bypassed LED", [...seat("jumper1", "w1", "x1"), ...RES, ...seat("led", "c6", "b6")], "short", "l4.s5.hint2Short"],
    ["a forward LED straight across the rails", seat("led", "w1", "x1"), "unprotected", "l4.s5.hint2Unprotected"],
    ["a reversed LED straight across the rails", seat("led", "x1", "w1"), "unprotected", "l4.s5.hint2Unprotected"],
    ["a reversed LED across the rails through jumpers", [...seat("jumper1", "w1", "a1"), ...seat("led", "b2", "b1"), ...seat("jumper2", "e2", "x2")], "unprotected", "l4.s5.hint2Unprotected"],
    ["both resistor ends in one strip", [...seat("resistor", "a6", "b6"), ...seat("led", "w6", "c6"), ...seat("jumper1", "x9", "d6")], "unprotected", "l4.s5.hint2Unprotected"],
    ["a jumper across the resistor", [...RES, ...seat("jumper1", "w1", "e6"), ...seat("led", "b6", "b8"), ...seat("jumper2", "c8", "x8")], "unprotected", "l4.s5.hint2Unprotected"],
    ["a bypassed resistor beside a bypassed LED", [...seat("resistor", "a6", "b6"), ...seat("led", "c7", "d7")], "unprotected", "l4.s5.hint2Unprotected"],
    ["both LED legs in one strip", [...RES, ...seat("led", "b6", "c6")], "ledBypassed", "l4.s5.hint2LedBypassed"],
    ["two jumpers in a chain across the LED", [...RES, ...seat("led", "b6", "b8"), ...seat("jumper1", "c6", "c10"), ...seat("jumper2", "d10", "d8"), ...seat("jumper3", "e8", "x8")], "ledJumperBypass", "l4.s5.hint2LedJumperBypass"],
    ["two jumpers side by side across the LED", [...RES, ...seat("led", "b6", "b8"), ...seat("jumper1", "c6", "c8"), ...seat("jumper2", "d6", "d8")], "ledJumperBypass", "l4.s5.hint2LedJumperBypass"],
    ["a reversed LED in a bypassed position", [...RES, ...seat("led", "c6", "b6"), ...seat("jumper1", "e6", "x6")], "ledBypassed", "l4.s5.hint2LedBypassed"],
    ["a protected loop with the LED reversed", [...RES, ...seat("led", "b8", "b6"), ...seat("jumper1", "c8", "x8")], "polarity", "l4.s5.hint2Polarity"],
    ["a reversed LED before the resistor", [...seat("led", "b2", "w2"), ...seat("resistor", "d2", "x7")], "polarity", "l4.s5.hint2Polarity"],
  ];
  it.each(hint2)("More help for %s", (_name, actions, about, key) => {
    const hinted = run(atS5(), [{ type: "hint" }, { type: "hint" }]);
    // With the switch off, the switch comes first unless switching on would trip the cutoff: a rail short or a
    // missing protection path is named first (protection before power).
    const off = run(hinted, actions);
    if (about === "short" || about === "unprotected") expect(s5Hint(off)).toMatchObject({ level: 2, text: L4[key as keyof typeof L4], about, part: about === "unprotected" ? "resistor" : null });
    // Tenth repair (Leo low 5): with neither the resistor nor the LED seated there is nothing to switch on yet.
    else if (actions.length === 0) expect(s5Hint(off)).toEqual({ level: 2, text: L4["l4.s5.hint2Open"], about: "open", part: null, parts: [] });
    else expect(s5Hint(off)).toEqual({ level: 2, text: L4["l4.s5.hint2Switch"], about: "switch", part: null, parts: [] });
    const on = step(off, SWITCH);
    expect(s5Diagnosis(on.bench)).toBe(about);
    expect(s5Hint(on)).toMatchObject({ level: 2, text: L4[key as keyof typeof L4], about, part: about === "unprotected" ? "resistor" : about === "short" || about === "open" ? null : "led" });
    expect(on.attempt?.solved).toBe(false);
    // Built with the switch already on, the hint follows the board the same way.
    expect(s5Hint(run(step(hinted, SWITCH), actions))?.text).toBe(L4[key as keyof typeof L4]);
  });

  // Astra's hold: a bypassed LED is told apart by what joins its legs. One physical strip, one jumper (named by its
  // two holes and marked), or a longer jumper path.
  it("names the one jumper that bridges the LED, by both holes, and marks it", () => {
    const hinted = run(atS5(), [{ type: "hint" }, { type: "hint" }]);
    // Resistor +3 to a3, LED b3 to b5, jumpers c3 to c5 and d5 to −5.
    const s = run(hinted, [...seat("resistor", "w3", "a3"), ...seat("led", "b3", "b5"), ...seat("jumper1", "c3", "c5"), ...seat("jumper2", "d5", "x5"), SWITCH]);
    expect(s5Diagnosis(s.bench)).toBe("ledJumperBypassUnique");
    expect(ledBypassJumper(s.bench.placed)).toBe("jumper1");
    expect(s5Hint(s)).toEqual({ level: 2, text: fill(L4["l4.s5.hint2LedJumperBypassUnique"], { hole1: "c3", hole2: "c5" }), about: "ledJumperBypassUnique", part: "jumper1", parts: ["jumper1"] });
    expect(s5Hint(s)?.text).not.toMatch(/\{/);
    // Lifting that jumper alone lights the beacon (still assisted).
    const fixed = step(s, { type: "removePart", part: "jumper1" });
    expect(isLit(fixed)).toBe(true);
    expect(fixed.result?.outcome).toBe("assisted");
    // A rail end is named as the board names it.
    const railBypass = run(hinted, [...seat("resistor", "w3", "a3"), ...seat("led", "x4", "b3"), ...seat("jumper1", "x9", "e3"), SWITCH]);
    expect(s5Hint(railBypass)).toMatchObject({ about: "ledJumperBypassUnique", part: "jumper1", text: fill(L4["l4.s5.hint2LedJumperBypassUnique"], { hole1: holeLabel("x9"), hole2: "e3" }) });
    // Both legs in one physical strip is the strip line, even with a jumper beside it.
    const strip = run(hinted, [...seat("resistor", "w3", "a3"), ...seat("led", "b3", "c3"), ...seat("jumper1", "d3", "d5"), SWITCH]);
    expect(s5Hint(strip)).toMatchObject({ about: "ledBypassed", part: "led", text: L4["l4.s5.hint2LedBypassed"] });
    expect(ledBypassJumper(strip.bench.placed)).toBeNull();
  });

  it.each([1, 2])("pays the assisted score after %i hint(s)", (hints) => {
    const hinted = run(atS5(), Array.from({ length: hints }, () => ({ type: "hint" }) as Action));
    const s = solve(hinted);
    expect(s.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s.best).toBe("assisted");
    expect(s5View(s)).toMatchObject({ line: L4["l4.s5.solvedAssisted"], thisRun: L4["l4.s5.xpAssisted"], dealLabel: L4["l4.s5.tryFreshBtn"] });
  });

  it("keeps the latch through Reset board, the switch, moves and removals", () => {
    const s = run(atS5(), [{ type: "hint" }, ...seat("resistor", "w6", "a6"), { type: "clearBoard" }, SWITCH, SWITCH, ...seat("led", "b6", "b8"), { type: "removePart", part: "led" }]);
    expect(s.attempt?.assisted).toBe(true);
    expect(solve(run(s, [{ type: "clearBoard" }])).result?.outcome).toBe("assisted");
  });

  it("keeps the latch through a QA skip and Replay from start", () => {
    const skipped = run(atS5(), [{ type: "hint" }, { type: "skip" }]);
    expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    const again = run(skipped, [{ type: "restart" }]);
    expect(again.screen).toBe("s1");
    expect(again.attempt).toMatchObject({ assisted: true, solved: false });
    const back = run(again, [...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT]);
    expect(back.screen).toBe("s5");
    expect(back.attempt).toMatchObject({ assisted: true, hintLevel: 1, touched: false });
    expect(back.bench).toMatchObject({ placed: {}, switchOn: false });
    const s = solve(back);
    expect(s.result?.outcome).toBe("assisted");
    expect(earnsUnaidedMastery(s)).toBe(false);
  });

  it("lets a fresh setup after an assisted solve earn unaided mastery, and never lowers the best", () => {
    const assisted = solve(run(atS5(), [{ type: "hint" }]));
    const fresh = step(assisted, { type: "deal" });
    expect(fresh.attempt).toMatchObject({ kind: "fresh", assisted: false, hintLevel: 0, viaDeal: true });
    expect(fresh.attempt?.variant).not.toBe(assisted.attempt?.variant);
    expect(fresh.bench).toMatchObject({ placed: {}, switchOn: false, hand: null });
    expect(s5View(fresh)?.text).toBe(L4["l4.s5.replayTextFresh"]);
    const unaided = solve(fresh);
    expect(unaided.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    expect(unaided.best).toBe("unaided");
    // A later assisted practice solve leaves the best alone.
    const later = solve(run(unaided, [{ type: "deal" }, { type: "hint" }]));
    expect(later.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(later.best).toBe("unaided");
    expect(s5View(later)).toMatchObject({ line: L4["l4.s5.solvedPracticeMasteredAssisted"], thisRun: L4["l4.s5.xpPracticeMastered"], best: L4["l4.s5.bestUnaided"] });
  });
});

describe("Screen 5: the safety cutoff", () => {
  const SHORT = seat("jumper3", "w1", "x1");
  const faults: Array<[string, Action[]]> = [
    ["a rail short", SHORT],
    ["an unprotected LED", seat("led", "w1", "x1")],
    ["a jumper across the resistor", [...seat("resistor", "w6", "a6"), ...seat("jumper1", "w1", "e6"), ...seat("led", "b6", "x6")]],
  ];

  it.each(faults)("costs nothing for %s built and taken out with the switch off", (_name, fault) => {
    const explored = run(atS5(), fault);
    expect(reading(explored.bench)).toMatchObject({ state: "off" });
    expect(reading(explored.bench)?.wiring.kind).not.toBe("dark");
    expect(explored.attempt).toMatchObject({ cutoff: false, touched: true });
    expect(statusPill(explored)).toBe(L4["l4.status.beaconOff"]);
    expect(s5View(explored)?.line).toBe(L4["l4.s5.neutralDark"]);
    const s = solve(step(explored, { type: "clearBoard" }));
    expect(s.attempt?.cutoff).toBe(false);
    expect(s.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(true);
  });

  it.each(faults)("latches %s under power, whether the switch or the fault comes last", (_name, fault) => {
    for (const actions of [[...fault, SWITCH], [SWITCH, ...fault]]) {
      const s = run(atS5(), actions);
      expect(reading(s.bench)?.state).toBe("cutoff");
      expect(s.attempt).toMatchObject({ cutoff: true, solved: false, assisted: false });
      expect(s.result).toBeNull();
    }
  });

  it("keeps the latch through Reset board, the switch, moves, flips and removals, and pays +25", () => {
    const tripped = run(atS5(), [...SHORT, SWITCH]);
    const s = run(tripped, [
      SWITCH,
      { type: "clearBoard" },
      ...seat("resistor", "w6", "a6"),
      ...seat("led", "b8", "b6"),
      { type: "flipLed" },
      { type: "moveEnd", part: "led", end: "b" },
      tap("b9"),
      { type: "removePart", part: "led" },
      SWITCH,
      SWITCH,
      { type: "clearBoard" },
    ]);
    expect(s.attempt).toMatchObject({ cutoff: true, assisted: false, solved: false });
    expect(reading(s.bench)?.state).toBe("off");
    const solved = solve(s);
    expect(solved.result).toEqual({ outcome: "recovered", xp: RECOVERED_XP, kind: "first" });
    expect(RECOVERED_XP).toBe(25);
    expect(solved.best).toBe("recovered");
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ solved: true, line: L4["l4.s5.solvedRecovered"], thisRun: L4["l4.s5.xpRecovered"], dealLabel: L4["l4.s5.tryFreshBtn"] });
    expect(solved.live).toContain(L4["l4.s5.solvedRecovered"]);
    expect(solved.live).toContain(L4["l4.s5.xpRecovered"]);
  });

  it("pays the assisted score, not the recovered one, when a hint was also taken", () => {
    const s = solve(run(atS5(), [...SHORT, SWITCH, { type: "clearBoard" }, SWITCH, { type: "hint" }]));
    expect(s.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(s5View(s)).toMatchObject({ line: L4["l4.s5.solvedAssisted"], thisRun: L4["l4.s5.xpAssisted"] });
  });

  it("keeps the latch through a QA skip and Replay from start", () => {
    const skipped = run(atS5(), [...SHORT, SWITCH, { type: "skip" }]);
    expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    const again = step(skipped, { type: "restart" });
    expect(again.attempt).toMatchObject({ cutoff: true, solved: false, assisted: false });
    const back = run(again, [...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT]);
    expect(back.attempt).toMatchObject({ cutoff: true, touched: false, variant: skipped.attempt!.variant });
    expect(back.bench).toMatchObject({ placed: {}, switchOn: false });
    const s = solve(back);
    expect(s.result).toEqual({ outcome: "recovered", xp: RECOVERED_XP, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(false);
  });

  it("lets a later fresh setup solved clean still earn +30, and keeps the first +25 until then", () => {
    const recovered = solve(run(atS5(), [...SHORT, SWITCH, { type: "clearBoard" }]));
    expect(recovered.best).toBe("recovered");
    const fresh = step(recovered, { type: "deal" });
    expect(fresh.attempt).toMatchObject({ kind: "fresh", cutoff: false, assisted: false, viaDeal: true });
    expect(fresh.attempt?.variant).not.toBe(recovered.attempt?.variant);
    const clean = solve(fresh);
    expect(clean.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    expect(earnsUnaidedMastery(clean)).toBe(true);
    expect(clean.best).toBe("unaided");
    // A fresh setup that trips again is recovered again, and an assisted one after it does not replace the +25 kept.
    const second = solve(run(fresh, [...seat("led", fresh.attempt!.variant === "rightPower" ? "y1" : "w5", fresh.attempt!.variant === "rightPower" ? "z1" : "x5"), SWITCH, { type: "clearBoard" }]));
    expect(second.result).toEqual({ outcome: "recovered", xp: RECOVERED_XP, kind: "fresh" });
    expect(second.best).toBe("recovered");
    const third = solve(run(second, [{ type: "deal" }, { type: "hint" }]));
    expect(third.result?.outcome).toBe("assisted");
    expect(third.best).toBe("recovered");
  });

  it("runs out of fresh setups after three recovered solves, and then only practises", () => {
    let s = atS5();
    for (let round = 0; round < 3; round += 1) {
      const power = VARIANTS[s.attempt!.variant].power.plus === "RP";
      s = solve(run(s, [...seat("jumper3", power ? "y10" : "w10", power ? "z10" : "x10"), SWITCH, { type: "clearBoard" }]));
      expect(s.result).toEqual({ outcome: "recovered", xp: RECOVERED_XP, kind: round === 0 ? "first" : "fresh" });
      expect(s5View(s)?.line).toBe(round < 2 ? L4["l4.s5.solvedRecovered"] : L4["l4.s5.solvedRecoveredExhausted"]);
      expect(s5View(s)?.dealLabel).toBe(round < 2 ? L4["l4.s5.tryFreshBtn"] : L4["l4.s5.practiceAnotherBtn"]);
      if (round < 2) s = step(s, { type: "deal" });
    }
    const practice = solve(step(s, { type: "deal" }));
    expect(practice.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(practice.best).toBe("recovered");
    expect(s5View(practice)?.best).toBe(L4["l4.s5.bestRecovered"]);
  });

  it("pays nothing extra for a cutoff on a practice board", () => {
    const mastered = solve(atS5());
    const s = solve(run(mastered, [{ type: "deal" }, ...seat("jumper3", "w10", "x10"), ...seat("jumper2", "y10", "z10"), SWITCH, { type: "clearBoard" }]));
    expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(s.best).toBe("unaided");
  });
});

describe("long spans keep every electrically valid layout", () => {
  it("lights an LED from the plus rail to the far corner with the resistor on the same far strip", () => {
    const built = run(atS5(), [...seat("led", "w1", "j10"), ...seat("resistor", "f10", "x10")]);
    expect(spanPitches({ a: "w1", b: "j10" })).toBeGreaterThan(4);
    expect(needsExtension("led", built.bench.placed.led!)).toBe(true);
    expect(needsExtension("resistor", built.bench.placed.resistor!)).toBe(true);
    expect(extensionNote(built.bench)).toBe(L4["l4.canvas.extensionLeadsNote"]);
    const s = step(built, SWITCH);
    expect(s.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
  });

  it("says so when a long part is seated, and only then", () => {
    const long = run(atS5(), seat("resistor", "w1", "e6"));
    expect(long.live).toContain(L4["l4.canvas.extensionLeadsNote"]);
    const short = run(atS5(), seat("resistor", "w6", "a6"));
    expect(short.live).not.toContain(L4["l4.canvas.extensionLeadsNote"]);
    expect(extensionNote(short.bench)).toBeNull();
    // Four pitches is still a normal part; a jumper is a wire at any length.
    expect(needsExtension("led", { a: "a1", b: "a5" })).toBe(false);
    expect(needsExtension("led", { a: "a1", b: "a6" })).toBe(true);
    expect(needsExtension("resistor", { a: "w3", b: "c3" })).toBe(false);
    expect(needsExtension("resistor", { a: "e3", b: "f3" })).toBe(false);
    expect(needsExtension("jumper1", { a: "w1", b: "z10" })).toBe(false);
    expect(extensionNote(run(atS5(), seat("jumper1", "w1", "z10")).bench)).toBeNull();
  });

  it("prints a seated part's holes as the board marks them", () => {
    expect(holeShort("e4")).toBe("e4");
    // Tenth repair (Darren P1, Leo low 4, Fable F5, Neon F4.2): a rail hole says its side, so w2 to y2 is not "+2 to +2".
    expect(["w3", "x5", "y2", "z10"].map((h) => holeShort(h as HoleId))).toEqual(["L+3", "L−5", "R+2", "R−10"]);
    expect(seatedChip("resistor", { a: "w3", b: "a3" })).toBe(`${L4["l4.canvas.seriesResistor"]}: L+3 to a3`);
    expect(seatedChip("jumper1", { a: "w2", b: "y2" })).toBe(`${L4["l4.canvas.jumperWire"]} 1: L+2 to R+2`);
    expect(seatedChip("resistor", { a: "x5", b: "z5" })).toBe(`${L4["l4.canvas.seriesResistor"]}: L−5 to R−5`);
    // Every rail hole on the board has its own short name.
    const rails = ["w", "x", "y", "z"].flatMap((c) => Array.from({ length: 10 }, (_, i) => holeShort(`${c}${i + 1}` as HoleId)));
    expect(new Set(rails).size).toBe(40);
  });
});

describe("Screen 5: practice and seen setups", () => {
  it("makes every board after unaided mastery practice", () => {
    const mastered = solve(atS5());
    const next = step(mastered, { type: "deal" });
    expect(next.attempt?.kind).toBe("practice");
    expect(s5View(next)?.text).toBe(L4["l4.s5.replayTextPracticeMastered"]);
    const s = solve(next);
    expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s5View(s)).toMatchObject({ line: L4["l4.s5.solvedPracticeMasteredNoHint"], thisRun: L4["l4.s5.xpPracticeMastered"] });
  });

  it("runs out of fresh setups after three assisted solves, and then only practises", () => {
    let s = atS5();
    const seen: string[] = [];
    for (let round = 0; round < 3; round += 1) {
      s = solve(step(s, { type: "hint" }));
      seen.push(s.attempt!.variant);
      expect(s.result?.outcome).toBe("assisted");
      expect(s5View(s)?.line).toBe(round < 2 ? L4["l4.s5.solvedAssisted"] : L4["l4.s5.solvedAssistedExhausted"]);
      expect(s5View(s)?.dealLabel).toBe(round < 2 ? L4["l4.s5.tryFreshBtn"] : L4["l4.s5.practiceAnotherBtn"]);
      if (round < 2) s = step(s, { type: "deal" });
    }
    expect([...seen].sort()).toEqual([...VARIANT_IDS].sort());
    const practice = step(s, { type: "deal" });
    expect(practice.attempt?.kind).toBe("practice");
    expect(s5View(practice)?.text).toBe(L4["l4.s5.replayTextPractice"]);
    const solved = solve(practice);
    expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(solved.best).toBe("assisted");
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ line: L4["l4.s5.solvedPracticeNoHint"], thisRun: L4["l4.s5.xpPracticeOnly"], best: L4["l4.s5.bestAssisted"] });
    expect(s5View(solve(run(solved, [{ type: "deal" }, { type: "hint" }])))?.line).toBe(L4["l4.s5.solvedPracticeAssisted"]);
  });

  it("keeps seen setups across Replay from start", () => {
    let s = atS5();
    for (let round = 0; round < 3; round += 1) {
      s = solve(step(s, { type: "hint" }));
      if (round < 2) s = step(s, { type: "deal" });
    }
    const replay = run(s, [{ type: "restart" }]);
    expect(replay).toMatchObject({ screen: "s1", seen: s.seen, best: "assisted", skipped: false, attempt: null });
    expect(replay.s1).toEqual({ connected: false, open: false });
    const back = run(replay, [...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT]);
    expect(back.attempt?.kind).toBe("practice");
    expect(solve(back).result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
  });

  it("never deals the same setup twice in a row", () => {
    let s = solve(atS5());
    for (let i = 0; i < 12; i += 1) {
      const next = step(s, { type: "deal" }, seq(i / 12));
      expect(next.attempt?.variant).not.toBe(s.attempt?.variant);
      s = solve(next);
    }
  });
});

describe("QA skip", () => {
  it("pays nothing for a run that skipped any screen, and keeps its setup seen", () => {
    const skippedEarly = run(startLesson(), [{ type: "skip" }, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT]);
    expect(skippedEarly).toMatchObject({ screen: "s5", skipped: true });
    const s = solve(skippedEarly);
    expect(s.attempt?.solved).toBe(true);
    expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s.best).toBeNull();
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s.seen).toEqual([s.attempt!.variant]);
    expect(s5View(s)).toMatchObject({ solved: true, line: L4["l4.s5.skippedPriorSolved"], thisRun: L4["l4.s5.xpSkipped"], dealLabel: null });
    expect(step(s, { type: "deal" })).toBe(s);
  });

  it("skips every screen to a recap with no XP", () => {
    const s = run(startLesson(), Array.from({ length: 5 }, () => ({ type: "skip" }) as Action));
    expect(s.screen).toBe("s5");
    expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5View(s)).toMatchObject({ text: L4["l4.s5.skippedRecap"], thisRun: L4["l4.s5.xpSkipped"], solved: false });
    expect(controlsLive(s)).toBe(false);
    expect(step(s, { type: "skip" })).toBe(s);
    // A clean replay after the skip earns the full score on the same setup.
    const clean = solve(run(s, [{ type: "restart" }, ...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT]));
    expect(clean.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
  });
});

// Leo's hold at 339dbe1: a solve in a skipped run used to hand its setup back, so a setup already seen (and its hint
// and cutoff record) could be dealt again as a fresh board and pay +30.
describe("mastery never comes back through a skipped run", () => {
  const FULL: Action[] = [...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT];
  const SKIP4: Action[] = Array.from({ length: 4 }, () => ({ type: "skip" }) as Action);
  const RESTART: Action = { type: "restart" };

  it("Test A: three hinted setups, a practice solve in a skipped run, then a clean replay stays practice", () => {
    let s = atS5();
    for (let round = 0; round < 3; round += 1) {
      s = solve(step(s, { type: "hint" }));
      expect(s.result).toMatchObject({ outcome: "assisted", xp: ASSISTED_XP });
      if (round < 2) s = step(s, { type: "deal" });
    }
    expect([...s.seen].sort()).toEqual([...VARIANT_IDS].sort());
    expect(s5View(s)).toMatchObject({ line: L4["l4.s5.solvedAssistedExhausted"], dealLabel: L4["l4.s5.practiceAnotherBtn"] });
    const skippedRun = run(s, [RESTART, ...SKIP4]);
    expect(skippedRun.attempt).toMatchObject({ kind: "practice" });
    const skippedSolve = solve(skippedRun);
    expect(skippedSolve.result).toEqual({ outcome: "skipped", xp: 0, kind: "practice" });
    expect([...skippedSolve.seen].sort()).toEqual([...VARIANT_IDS].sort());
    expect(s5View(skippedSolve)).toMatchObject({ line: L4["l4.s5.skippedPriorSolvedExhausted"], thisRun: L4["l4.s5.xpSkipped"], best: L4["l4.s5.bestAssisted"], dealLabel: null });
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      const clean = run(skippedSolve, [RESTART, ...FULL], random);
      expect(clean.attempt?.kind).toBe("practice");
      const solved = solve(clean);
      expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(solved.best).toBe("assisted");
      expect(earnsUnaidedMastery(solved)).toBe(false);
      expect(s5View(solved)).toMatchObject({ line: L4["l4.s5.solvedPracticeNoHint"], thisRun: L4["l4.s5.xpPracticeOnly"], best: L4["l4.s5.bestAssisted"] });
    }
  });

  it("Test B: a hinted, cut-off setup solved in a skipped run is never dealt fresh again", () => {
    const first = atS5(seq(0.99));
    expect(first.attempt?.variant).toBe("rightPower");
    const marked = run(first, [{ type: "hint" }, SWITCH, ...seat("jumper1", "y6", "z6")]);
    expect(marked.attempt).toMatchObject({ assisted: true, cutoff: true, solved: false });
    const skipped = step(marked, { type: "skip" });
    expect(s5View(skipped)).toMatchObject({ text: L4["l4.s5.skippedRecap"], solved: false });
    const pending = run(skipped, [RESTART, ...SKIP4]);
    expect(pending.attempt).toMatchObject({ variant: "rightPower", assisted: true, cutoff: true, kind: "first" });
    const skippedSolve = solve(pending);
    expect(skippedSolve.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(skippedSolve.seen).toEqual(["rightPower"]);
    expect(skippedSolve.best).toBeNull();
    expect(s5View(skippedSolve)).toMatchObject({ line: L4["l4.s5.skippedPriorSolved"], best: null });
    let s = run(skippedSolve, [RESTART, ...FULL]);
    expect(s.attempt?.variant).not.toBe("rightPower");
    s = solve(step(s, { type: "hint" }));
    s = step(s, { type: "deal" });
    expect(s.attempt).toMatchObject({ kind: "fresh" });
    expect(s.attempt?.variant).not.toBe("rightPower");
    s = solve(step(s, { type: "hint" }));
    expect(s5View(s)).toMatchObject({ line: L4["l4.s5.solvedAssistedExhausted"], dealLabel: L4["l4.s5.practiceAnotherBtn"] });
    for (const r of [0, 0.5, 0.99]) {
      const next = step(s, { type: "deal" }, () => r);
      expect(next.attempt?.kind).toBe("practice");
      const solved = solve(next);
      expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(earnsUnaidedMastery(solved)).toBe(false);
    }
  });

  it("zero best: every setup used up in skipped runs leaves practice with no best line and no saved-score wording", () => {
    let s = run(startLesson(), [{ type: "skip" }, ...FULL.slice(S1_WORK.length + 1)]);
    for (let round = 0; round < 3; round += 1) {
      s = solve(s);
      expect(s.result?.outcome).toBe("skipped");
      expect(s.best).toBeNull();
      expect(s5View(s)).toMatchObject({ line: round < 2 ? L4["l4.s5.skippedPriorSolved"] : L4["l4.s5.skippedPriorSolvedExhausted"], best: null, dealLabel: null });
      if (round < 2) s = run(s, [RESTART, { type: "skip" }, ...FULL.slice(S1_WORK.length + 1)]);
    }
    const practice = run(s, [RESTART, ...FULL]);
    expect(practice.attempt?.kind).toBe("practice");
    expect(s5View(practice)?.text).toBe(L4["l4.s5.replayTextPractice"]);
    // A cutoff on a practice board changes nothing: the wording follows this round's hints alone.
    const tripped = run(practice, [SWITCH, ...seat("jumper2", practice.bench.power!.plus === "LP" ? "w10" : "y10", practice.bench.power!.plus === "LP" ? "x10" : "z10"), { type: "removePart", part: "jumper2" }]);
    expect(tripped.attempt?.cutoff).toBe(true);
    const solved = run(tripped, layout(tripped.attempt!.variant));
    expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(s5View(solved)).toEqual(expect.objectContaining({ line: L4["l4.s5.solvedPracticeNoHint"], thisRun: L4["l4.s5.xpPracticeOnly"], best: null }));
    // Skipping a practice board says nothing more can be earned; skipping a first board still promises XP.
    const skippedPractice = step(practice, { type: "skip" });
    expect(s5View(skippedPractice)).toMatchObject({ text: L4["l4.s5.skippedRecapExhausted"], best: null });
    expect(skippedPractice.live).toBe(L4["l4.s5.skippedRecapExhausted"]);
    for (const text of [s5View(practice)?.text, s5View(solved)?.line, s5View(solved)?.thisRun]) expect(text).not.toMatch(/mastery|saved|Prior score/);
  });

  it("the mastered lines appear only once +30 is on record", () => {
    const mastered = solve(atS5());
    expect(mastered.best).toBe("unaided");
    const again = solve(step(mastered, { type: "deal" }));
    expect(s5View(again)).toMatchObject({ line: L4["l4.s5.solvedPracticeMasteredNoHint"], thisRun: L4["l4.s5.xpPracticeMastered"], best: L4["l4.s5.bestUnaided"] });
    const hinted = solve(run(again, [{ type: "deal" }, { type: "hint" }]));
    expect(s5View(hinted)).toMatchObject({ line: L4["l4.s5.solvedPracticeMasteredAssisted"], thisRun: L4["l4.s5.xpPracticeMastered"] });
  });
});

describe("third repair: rails, either series order, bypass wording, mastered skips", () => {
  const ledFirst: Action[] = [{ type: "removePart", part: "resistor" }, ...seat("resistor", "x6", "a6"), ...seat("led", "w4", "b6")];

  it("Screen 4 names a power rail as a rail and a half-row as a five-hole strip", () => {
    for (const [a, b] of [["x3", "x7"], ["w5", "w8"]] as const) {
      const s = run(atS4Build(), [...seat("led", a, b), SWITCH]);
      expect(s4LineKey(s)).toBe("l4.s4.wrongSameRailLed");
      expect(s4Prompt(s)).toBe(L4["l4.s4.promptLed"]);
      expect(isLit(s)).toBe(false);
    }
    expect(s4LineKey(run(atS4Build(), [...seat("led", "c4", "d4"), SWITCH]))).toBe("l4.s4.wrongSameRowLed");
    const railResistor = run(atS4Build(), [{ type: "removePart", part: "resistor" }, ...seat("resistor", "w2", "w3"), SWITCH]);
    expect(s4LineKey(railResistor)).toBe("l4.s4.wrongSameRailResistor");
    const rowResistor = run(atS4Build(), [{ type: "removePart", part: "resistor" }, ...seat("resistor", "a3", "b3"), SWITCH]);
    expect(s4LineKey(rowResistor)).toBe("l4.s4.wrongSameRowResistor");
    expect(L4["l4.s4.wrongSameRailLed"]).not.toMatch(/five-hole/);
    expect(L4["l4.s4.wrongSameRailResistor"]).not.toMatch(/five-hole/);
  });

  it("Screen 4 LED-first build: the checklist, the line and the Professor's text agree with the board, switch off and on", () => {
    const base = atS4Build();
    expect(s4BuildText(base)).toBe(L4["l4.s4.textBuild"]);
    const off = run(base, ledFirst);
    expect(s4Steps(off).steps).toEqual(["done", "done", "done"]);
    expect(s4LineKey(off)).toBe("l4.s4.wrongSwitchOff");
    expect(s4Prompt(off)).toBe(L4["l4.s4.promptSwitchOn"]);
    expect(s4BuildText(off)).toBe(L4["l4.s4.textBuildCustom"]);
    expect(off.s4.done).toBe(false);
    const on = step(off, SWITCH);
    expect(on.s4.done).toBe(true);
    expect(isLit(on)).toBe(true);
    expect(s4Steps(on).steps).toEqual(["done", "done", "done"]);
    expect(s4BuildText(on)).toBe(L4["l4.s4.textBuildCustom"]);
    expect(s4BuildText(on)).not.toMatch(/row 3/);
    for (const label of S4_STEP_LABELS) expect(label).not.toMatch(/from \+|to −/);
    // Partway: the resistor alone on the minus side is across two strips; the loop is not closed.
    const partway = run(base, ledFirst.slice(0, 4));
    expect(s4Steps(partway).steps).toEqual(["done", "current", "todo"]);
    expect(s4BuildText(partway)).toBe(L4["l4.s4.textBuildCustom"]);
    // Resistor-first, the supplied order, reads the same way.
    const resistorFirst = run(base, [...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5")]);
    expect(s4Steps(resistorFirst).steps).toEqual(["done", "done", "done"]);
    expect(s4LineKey(resistorFirst)).toBe("l4.s4.wrongSwitchOff");
    expect(s4BuildText(resistorFirst)).toBe(L4["l4.s4.textBuild"]);
    // A reversed LED in the LED-first order gets the reversed line, never the resistor line.
    const reversed = run(base, [{ type: "removePart", part: "resistor" }, ...seat("resistor", "x6", "a6"), ...seat("led", "b6", "w4"), ...seat("jumper1", "e9", "f9"), SWITCH]);
    expect(s4LineKey(reversed)).toBe("l4.s4.wrongReversedLed");
    // A resistor that touches neither LED leg, with every part down, gets the order-neutral resistor line.
    const apart = run(base, [{ type: "removePart", part: "resistor" }, ...seat("resistor", "g8", "g9"), ...seat("led", "w4", "b6"), ...seat("jumper1", "c6", "h2"), SWITCH]);
    expect(s4LineKey(apart)).toBe("l4.s4.wrongResistorUnseated");
  });

  it("Screen 5 tells one rail from one strip, on powered and unpowered rails", () => {
    const hinted = run(atS5(), [{ type: "hint" }, { type: "hint" }, SWITCH]);
    for (const [a, b] of [["w1", "w10"], ["y1", "y10"], ["x5", "x7"]] as const) {
      const s = run(hinted, seat("led", a, b));
      expect(s5Hint(s)).toMatchObject({ about: "ledSameRail", part: "led", text: L4["l4.s5.hint2LedSameRail"] });
      expect(isLit(s)).toBe(false);
    }
    expect(s5Hint(run(hinted, seat("led", "b3", "c3")))).toMatchObject({ about: "ledBypassed", text: L4["l4.s5.hint2LedBypassed"] });
    expect(L4["l4.s5.hint2LedSameRail"]).not.toMatch(/five-hole/);
  });

  it("Screen 5 bypass across the trench speaks of the LED's legs, not its rows", () => {
    const hinted = run(atS5(), [{ type: "hint" }, { type: "hint" }, SWITCH]);
    const s = run(hinted, [...seat("led", "b3", "f3"), ...seat("jumper1", "c3", "e8"), ...seat("jumper2", "d8", "g3")]);
    expect(s5Hint(s)).toMatchObject({ about: "ledJumperBypass", part: "led", text: L4["l4.s5.hint2LedJumperBypass"] });
    expect(L4["l4.s5.hint2LedJumperBypass"]).toMatch(/between its legs/);
    expect(L4["l4.s5.hint2LedJumperBypass"]).not.toMatch(/rows/);
  });

  it("a rail short marks the wire that makes it", () => {
    const hinted = run(atS5(), [{ type: "hint" }, { type: "hint" }, SWITCH]);
    const one = run(hinted, seat("jumper1", "w9", "x9"));
    expect(s5Hint(one)).toMatchObject({ about: "short", part: null, parts: ["jumper1"] });
    expect(shortJumpers(one.bench)).toEqual(["jumper1"]);
    // A chain of two: lifting either clears it, so both are marked. Two separate shorts: no single wire, rails only.
    const chain = run(hinted, [...seat("jumper1", "w9", "a9"), ...seat("jumper2", "b9", "x9")]);
    expect(s5Hint(chain)?.parts).toEqual(["jumper1", "jumper2"]);
    const twice = run(hinted, [...seat("jumper1", "w9", "x9"), ...seat("jumper2", "w8", "x8")]);
    expect(s5Hint(twice)).toMatchObject({ about: "short", parts: [] });
  });

  it("a skip after +30 speaks of mastery, never of exhaustion, while setups are still unseen", () => {
    const FULL: Action[] = [...S1_WORK, CONT, ...S2_WORK(), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT];
    const SKIP4: Action[] = Array.from({ length: 4 }, () => ({ type: "skip" }) as Action);
    const mastered = solve(atS5());
    expect(mastered.best).toBe("unaided");
    expect(mastered.seen).toHaveLength(1);
    // A: Practice another layout, then skip Screen 5 unsolved.
    const recap = run(mastered, [{ type: "deal" }, { type: "skip" }]);
    expect(recap.seen.length).toBeLessThan(3);
    expect(s5View(recap)).toMatchObject({ text: L4["l4.s5.skippedRecapMastered"], thisRun: L4["l4.s5.xpSkipped"], best: L4["l4.s5.bestUnaided"] });
    expect(recap.live).toBe(L4["l4.s5.skippedRecapMastered"]);
    // B: Replay from start, skip Screens 1 to 4, solve the next board.
    const skippedSolve = solve(run(mastered, [{ type: "restart" }, ...SKIP4]));
    expect(skippedSolve.seen.length).toBeLessThan(3);
    expect(skippedSolve.result).toMatchObject({ outcome: "skipped", xp: 0 });
    expect(s5View(skippedSolve)).toMatchObject({ line: L4["l4.s5.skippedPriorSolvedMastered"], thisRun: L4["l4.s5.xpSkipped"], best: L4["l4.s5.bestUnaided"], dealLabel: null });
    expect(skippedSolve.best).toBe("unaided");
    for (const key of ["l4.s5.skippedRecapMastered", "l4.s5.skippedPriorSolvedMastered"] as const) expect(L4[key]).not.toMatch(/Every board setup/);
    // Mastery still wins once every setup has appeared.
    let all = mastered;
    // Deals are random: keep dealing until every setup has appeared (bounded, so a stuck deal fails the test).
    for (let i = 0; i < 60 && unseenVariants(all.seen).length > 0; i += 1) all = solve(step(all, { type: "deal" }));
    expect(unseenVariants(all.seen)).toHaveLength(0);
    expect(s5View(solve(run(all, [{ type: "restart" }, ...SKIP4])))?.line).toBe(L4["l4.s5.skippedPriorSolvedMastered"]);
    // Exhaustion without mastery keeps the exhausted lines (covered by Test A and zero best above).
    const clean = solve(run(skippedSolve, [{ type: "restart" }, ...FULL]));
    expect(clean.result).toMatchObject({ outcome: "practice", xp: 0 });
    expect(clean.best).toBe("unaided");
  });

  it("Reset board with nothing seated does nothing, part in hand or not", () => {
    const fresh = atS5();
    expect(step(fresh, { type: "clearBoard" })).toBe(fresh);
    const holding = step(fresh, { type: "pickPart", part: "led" });
    expect(step(holding, { type: "clearBoard" })).toBe(holding);
    expect(holding.attempt?.touched).toBe(false);
    expect(s5View(holding)?.line).toBe(L4["l4.s5.neutralInitial"]);
    const oneLeg = step(holding, tap("b3"));
    expect(step(oneLeg, { type: "clearBoard" })).toBe(oneLeg);
  });
});

describe("fourth repair: truthful Screen 4 chip, protection before polarity, rails from jumper nets, unpowered loops, cutaway lines", () => {
  const noStarter: Action = { type: "removePart", part: "resistor" };

  it("Screen 4 promises the switch only to a board that will light", () => {
    const base = atS4Build();
    // The reviewer's three boards, switch off: unprotected, rail short, open.
    const unprotected = run(base, [noStarter, ...seat("resistor", "a5", "x5"), ...seat("led", "w6", "x6"), ...seat("jumper1", "c8", "d9")]);
    const short = run(base, [noStarter, ...seat("resistor", "a5", "a7"), ...seat("led", "w6", "b5"), ...seat("jumper1", "w9", "x9")]);
    const open = run(base, [noStarter, ...seat("resistor", "a5", "x5"), ...seat("led", "w6", "b7"), ...seat("jumper1", "c8", "d9")]);
    expect(s4Prompt(unprotected)).toBe(L4["l4.s4.promptKeepResistor"]);
    // A rail short with the switch off is told to go before power; the cutoff's own chip is kept for a real cutoff.
    expect(s4Prompt(short)).toBe(L4["l4.s4.promptRemoveShortBeforePower"]);
    expect(s4Prompt(step(short, SWITCH))).toBe(L4["l4.s4.promptRemoveShort"]);
    // An LED leg on a battery rail with the resistor somewhere else: the resistor, never the switch.
    expect(s4Prompt(open)).toBe(L4["l4.s4.promptKeepResistor"]);
    for (const s of [unprotected, short, open]) {
      expect(s.bench.switchOn).toBe(false);
      expect(s4Steps(s).steps[2]).not.toBe("done");
      expect(s4LineKey(s)).toBeNull();
    }
    expect(s4Prompt(step(open, SWITCH))).toBe(L4["l4.s4.promptKeepResistor"]);
    // Every board that shows the switch chip lights when the switch goes on: all placements of the three parts over
    // a sample of strips, either rail pair.
    const holes: HoleId[] = ["w2", "w7", "x2", "x7", "a5", "b5", "a7", "b7", "f5", "g5", "y4", "z4"];
    let shown = 0;
    for (const ra of holes) for (const rb of holes) for (const la of holes) for (const lb of holes) {
      if (new Set([ra, rb, la, lb]).size < 4) continue;
      for (const [ja, jb] of [["c9", "d9"], ["c5", "x9"], ["c7", "x9"], ["g5", "x9"], ["w9", "x9"]] as const) {
        const s = run(base, [noStarter, ...seat("resistor", ra, rb), ...seat("led", la, lb), ...seat("jumper1", ja, jb)]);
        if (s4Prompt(s) !== L4["l4.s4.promptSwitchOn"]) continue;
        shown += 1;
        if (!isLit(step(s, SWITCH))) throw new Error(`switch chip on a board that stays dark: resistor ${ra}-${rb}, LED ${la}-${lb}, jumper ${ja}-${jb}`);
      }
    }
    expect(shown).toBeGreaterThan(0);
  });

  it("Screen 4 sends an LED straight across the battery rails through the resistor before it speaks of polarity", () => {
    const base = atS4Build();
    const reversed = run(base, [...seat("led", "x5", "w5"), SWITCH]);
    expect(isLit(reversed)).toBe(false);
    expect(statusPill(reversed)).toBe(L4["l4.status.beaconDark"]);
    expect(s4LineKey(reversed)).toBe("l4.s4.wrongResistorUnseated");
    expect(s4Prompt(reversed)).toBe(L4["l4.s4.promptKeepResistor"]);
    expect(s4Prompt(step(reversed, SWITCH))).toBe(L4["l4.s4.promptKeepResistor"]);
    const forward = run(base, [...seat("led", "w5", "x5"), SWITCH]);
    expect(s4LineKey(forward)).toBe("l4.s4.wrongUnprotected");
    expect(s4Prompt(forward)).toBe(L4["l4.s4.promptKeepResistor"]);
    // A protected loop with the LED reversed gets the order-neutral polarity line in both series orders.
    const resistorFirst = run(base, [...seat("led", "c5", "c3"), ...seat("jumper1", "e5", "x5"), SWITCH]);
    const ledFirst = run(base, [noStarter, ...seat("resistor", "x6", "a6"), ...seat("led", "b6", "w4"), ...seat("jumper1", "e9", "f9"), SWITCH]);
    for (const s of [resistorFirst, ledFirst]) expect(s4LineKey(s)).toBe("l4.s4.wrongReversedLed");
    expect(L4["l4.s4.wrongReversedLed"]).toMatch(/toward battery plus/);
    expect(L4["l4.s4.wrongReversedLed"]).not.toMatch(/resistor's strip/);
    // Flipping the LED-first one lights it.
    expect(isLit(run(base, [noStarter, ...seat("resistor", "x6", "a6"), ...seat("led", "w4", "b6"), SWITCH]))).toBe(true);
  });

  it("each rail's feed comes from the jumper nets, apart from where the battery is attached", () => {
    const s = atS5(seq(0.2));
    expect(s.attempt?.variant).toBe("standard");
    const feedsOf = (actions: Action[]) => railFeeds(run(s, actions).bench);
    expect(feedsOf([])).toEqual({ LP: { feed: "battery", carries: "plus" }, LM: { feed: "battery", carries: "minus" }, RP: { feed: "none", carries: null }, RM: { feed: "none", carries: null } });
    const one = run(s, seat("jumper1", "w2", "y2"));
    expect(railFeeds(one.bench).RP).toEqual({ feed: "jumper", carries: "plus" });
    expect(railFeeds(one.bench).RM).toEqual({ feed: "none", carries: null });
    expect([bridgedRails(one.bench), otherRailsLabel(one.bench), otherRailsAria(one.bench)]).toEqual([1, L4["l4.canvas.railOneBridged"], L4["l4.canvas.railOneBridgedAria"]]);
    const two = run(one, seat("jumper2", "x3", "z3"));
    expect(railFeeds(two.bench).RM).toEqual({ feed: "jumper", carries: "minus" });
    expect([bridgedRails(two.bench), otherRailsLabel(two.bench), otherRailsAria(two.bench)]).toEqual([2, L4["l4.canvas.railBothBridged"], L4["l4.canvas.railBothBridgedAria"]]);
    // Crossed: each right rail carries the opposite side to its printed mark.
    const crossed = feedsOf([...seat("jumper1", "w2", "z2"), ...seat("jumper2", "x3", "y3")]);
    expect([crossed.RP, crossed.RM]).toEqual([{ feed: "jumper", carries: "minus" }, { feed: "jumper", carries: "plus" }]);
    // Through a half-row, not rail to rail.
    expect(feedsOf([...seat("jumper1", "w5", "a5"), ...seat("jumper2", "e5", "f5"), ...seat("jumper3", "j5", "y9")]).RP).toEqual({ feed: "jumper", carries: "plus" });
    // A jumper between the two unfed rails feeds neither.
    expect(bridgedRails(run(s, seat("jumper1", "y2", "z2")).bench)).toBe(0);
    expect([otherRailsLabel(s.bench), otherRailsAria(s.bench)]).toEqual([L4["l4.canvas.railUnpowered"], null]);
    // The reviewer's board: both right rails bridged, the loop on the right pair. Lit, and the right rails say so.
    const lit = run(two, [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "z8"), SWITCH]);
    expect(isLit(lit)).toBe(true);
    expect(lit.result?.outcome).toBe("unaided");
    expect(bridgedRails(lit.bench)).toBe(2);
    // Mirrored: battery on the right, the left rails bridged; and under the fort clip.
    const right = atS5(seq(0.7));
    expect(right.attempt?.variant).toBe("rightPower");
    expect(railFeeds(run(right, seat("jumper1", "y2", "w2")).bench)).toMatchObject({ RP: { feed: "battery" }, RM: { feed: "battery" }, LP: { feed: "jumper", carries: "plus" }, LM: { feed: "none" } });
    const covered = atS5(seq(0.5));
    expect(covered.attempt?.variant).toBe("covered");
    expect(bridgedRails(run(covered, [...seat("jumper1", "w5", "y5"), ...seat("jumper2", "x6", "z6")]).bench)).toBe(2);
  });

  it("a complete loop on the rails without a battery is named before the generic open line, on Screens 4 and 5", () => {
    const hinted = run(atS5(seq(0.2)), [{ type: "hint" }, { type: "hint" }, SWITCH]);
    const loop = [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8"), ...seat("jumper1", "h8", "z8")];
    const s5 = run(hinted, loop);
    expect(isLit(s5)).toBe(false);
    expect(s5Hint(s5)).toMatchObject({ about: "unpoweredRails", text: L4["l4.s5.hint2UnpoweredRails"], parts: [] });
    expect(unpoweredLoop(s5.bench)).toBe(true);
    // Reversed on the unfed pair: still the rails first. A gap there: the open line. One rail bridged: the open line.
    expect(s5Hint(run(hinted, [...seat("resistor", "y6", "j6"), ...seat("led", "i8", "i6"), ...seat("jumper1", "h8", "z8")]))?.about).toBe("unpoweredRails");
    expect(s5Hint(run(hinted, [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8")]))?.about).toBe("open");
    expect(s5Hint(run(s5, seat("jumper2", "w2", "y2")))?.about).toBe("open");
    expect(L4["l4.s5.hint2Open"]).toMatch(/both battery rails/);
    // Screen 4: the same loop on the right rails.
    const s4 = run(atS4Build(), [noStarter, ...loop]);
    expect(s4Prompt(s4)).toBe(L4["l4.s4.promptPoweredRails"]);
    expect(s4LineKey(s4)).toBeNull();
    const on = step(s4, SWITCH);
    expect(isLit(on)).toBe(false);
    expect(s4LineKey(on)).toBe("l4.s4.wrongUnpoweredRails");
    expect(s4Prompt(on)).toBe(L4["l4.s4.promptPoweredRails"]);
  });

  it("the cutaway says opened and closed", () => {
    const s3 = atS3();
    const opened = step(s3, { type: "toggleCutaway" });
    expect(opened.live.startsWith(L4["l4.s3.cutawayOpenedLive"])).toBe(true);
    const closed = step(opened, { type: "toggleCutaway" });
    expect(closed.live.startsWith(L4["l4.s3.cutawayClosedLive"])).toBe(true);
    expect(closed.live).not.toBe(opened.live);
    expect(closed.s3.sawCutaway).toBe(true);
    expect(step(closed, { type: "toggleCutaway" }).live.startsWith(L4["l4.s3.cutawayOpenedLive"])).toBe(true);
  });
});

describe("the fort-bump preview", () => {
  it("is offered only on a solved board and never changes it", () => {
    const solved = solve(atS5());
    expect(solved.bump).toBe(false);
    const bumped = step(solved, { type: "toggleBump" });
    expect(bumped.bump).toBe(true);
    expect(bumped.live).toBe(L4["l4.s5.bumpLive"]);
    expect(bumped.bench).toBe(solved.bench);
    expect(bumped.attempt).toBe(solved.attempt);
    expect(bumped.result).toBe(solved.result);
    expect(bumped.best).toBe(solved.best);
    expect(isLit(bumped)).toBe(true);
    const back = step(bumped, { type: "toggleBump" });
    expect(back.bump).toBe(false);
    expect(back.live).toBe(L4["l4.s5.beaconRestoredLive"]);
    expect(step(bumped, { type: "deal" }).bump).toBe(false);
    expect(step(bumped, { type: "restart" }).bump).toBe(false);
  });
});

describe("step is pure", () => {
  it("gives the same state for the same actions and random source, and applies two actions in one tick in order", () => {
    const actions: Action[] = [...S1_WORK, CONT, ...S2_WORK(0, 3, 1), CONT, ...S3_WORK, CONT, ...S4_WORK, CONT, { type: "hint" }, ...layout("standard"), SWITCH];
    expect(run(startLesson(), actions, seq(0.2, 0.7))).toEqual(run(startLesson(), actions, seq(0.2, 0.7)));
    const s = atS5();
    const both = run(s, [{ type: "hint" }, ...layout("standard"), SWITCH]);
    expect(both.result?.outcome).toBe("assisted");
  });

  it("ignores malformed actions", () => {
    const s = atS5();
    for (const action of [tap("k9" as HoleId), tap("a11" as HoleId), { type: "pickPart", part: "bulb" }, { type: "moveEnd", part: "led", end: "c" }, { type: "inspect", zone: "row" }, { type: "nope" }] as unknown as Action[]) expect(step(s, action)).toBe(s);
  });
});

describe("fourth repair, review notes: a cleared board reads as the starting board", () => {
  it("Reset board with the switch off gives the starting line; with the switch on, the still-dark line", () => {
    const one = run(atS5(), seat("jumper1", "c6", "d7"));
    expect(one.live).toContain(L4["l4.s5.neutralDark"]);
    const cleared = step(one, { type: "clearBoard" });
    expect(cleared.live).toContain(L4["l4.s5.neutralInitial"]);
    expect(cleared.live).not.toContain(L4["l4.s5.neutralDark"]);
    // The record is untouched: the same attempt, no hint, no cutoff, still scoring as a first try.
    expect([cleared.attempt?.id, cleared.attempt?.assisted, cleared.attempt?.cutoff]).toEqual([one.attempt?.id, false, false]);
    const on = run(atS5(), [SWITCH, ...seat("jumper1", "c6", "d7"), { type: "clearBoard" }]);
    expect(on.live).toContain(L4["l4.s5.neutralDark"]);
    // A part in hand is not an empty board.
    const holding = run(atS5(), [...seat("jumper1", "c6", "d7"), { type: "pickPart", part: "led" }, { type: "tapHole", hole: "a6" }]);
    expect(holding.live).not.toContain(L4["l4.s5.neutralInitial"]);
  });
});

describe("fifth repair: protection before power, short chips, what the other rails really carry, bridge announcements", () => {
  const noStarter: Action = { type: "removePart", part: "resistor" };
  const HINTS: Action[] = [{ type: "hint" }, { type: "hint" }];
  const atVariant = (variant: VariantId): Lesson => {
    const s = atS5(seq(VARIANT_IDS.indexOf(variant) / 3 + 0.01));
    expect(s.attempt?.variant).toBe(variant);
    return s;
  };
  /** The same hole on the board mirrored left to right: left plus rail to right plus rail, a to j. */
  const MIRROR: Record<string, string> = { w: "y", x: "z", y: "w", z: "x", a: "j", b: "i", c: "h", d: "g", e: "f", f: "e", g: "d", h: "c", i: "b", j: "a" };
  const mirror = (id: HoleId): HoleId => `${MIRROR[id[0]]}${id.slice(1)}` as HoleId;
  const count = (text: string, piece: string): number => text.split(piece).length - 1;
  const RAIL_LINES = ["l4.canvas.railOneBridgedAria", "l4.canvas.railBothBridgedAria", "l4.canvas.railOneCrossedAria", "l4.canvas.railBothCrossedAria", "l4.canvas.railBothSamePlusAria", "l4.canvas.railBothSameMinusAria", "l4.canvas.railUnpoweredLive"] as const;
  const railLines = (live: string) => RAIL_LINES.filter((key) => live.includes(L4[key]));

  // The resistor missing, where the handover left it, somewhere unrelated, or hanging off one far rail.
  const STRAY: Array<[string, Action[]]> = [
    ["the starter resistor", []],
    ["no resistor", [noStarter]],
    ["a stray resistor", [noStarter, ...seat("resistor", "a8", "a9")]],
    ["a resistor beside the LED, in parallel across the far pair", [noStarter, ...seat("resistor", "y3", "z3")]],
    ["a resistor with both ends in one strip", [noStarter, ...seat("resistor", "a8", "b8")]],
  ];
  const BARE: Array<[HoleId, HoleId]> = [["z6", "y6"], ["y6", "z6"], ["z5", "y5"], ["y5", "z5"]];

  it.each(STRAY)("Screen 4: a bare LED across the rails without the battery is sent through the resistor, never to power (%s)", (_name, setup) => {
    for (const [long, flat] of BARE) {
      const off = run(atS4Build(), [...setup, ...seat("led", long, flat)]);
      expect(off.bench.switchOn).toBe(false);
      expect(unpoweredLoop(off.bench)).toBe(false);
      expect(noProtection(off.bench)).toBe(true);
      expect(s4Prompt(off)).toBe(L4["l4.s4.promptKeepResistor"]);
      expect(s4LineKey(off)).toBeNull();
      const on = step(off, SWITCH);
      expect(reading(on.bench)?.state).toBe("dark");
      expect(s4Prompt(on)).toBe(L4["l4.s4.promptKeepResistor"]);
      expect(s4LineKey(on)).toBe(setup.length === 0 || _name !== "a resistor with both ends in one strip" ? "l4.s4.wrongResistorUnseated" : "l4.s4.wrongSameRowResistor");
      expect(on.live).not.toContain(L4["l4.s4.wrongUnpoweredRails"]);
      // With the return jumper down too, every part seated: still the resistor, never the battery rails.
      const all = run(on, seat("jumper1", "c8", "d9"));
      expect(s4Prompt(all)).toBe(L4["l4.s4.promptKeepResistor"]);
      expect(s4LineKey(all)).not.toBe("l4.s4.wrongUnpoweredRails");
    }
  });

  it.each(VARIANT_IDS)("Screen 5 (%s): a bare LED across the rails without the battery gets the resistor hint with the switch off and on", (variant) => {
    const start = atVariant(variant);
    const m = (id: HoleId) => (variant === "rightPower" ? mirror(id) : id);
    const strays: Action[][] = [[], seat("resistor", m("a8"), m("a9")), seat("resistor", m("y8"), m("z8")), seat("resistor", m("a8"), m("b8"))];
    for (const stray of strays) for (const [long, flat] of BARE) {
      const off = run(start, [...HINTS, ...stray, ...seat("led", m(long), m(flat))]);
      expect(unpoweredLoop(off.bench)).toBe(false);
      expect(bareAcrossOtherRails(off.bench) || stray.length === 6).toBe(true);
      expect(s5Hint(off)).toMatchObject({ level: 2, about: "unprotected", text: L4["l4.s5.hint2Unprotected"], part: "resistor", parts: ["resistor"] });
      const on = step(off, SWITCH);
      expect(s5Hint(on)).toMatchObject({ level: 2, about: "unprotected", text: L4["l4.s5.hint2Unprotected"], part: "resistor" });
      expect(reading(on.bench)?.state).toBe("dark");
      expect(on.attempt).toMatchObject({ cutoff: false, solved: false });
    }
  });

  it("a protected loop on the rails without the battery is still named, in both series orders and both LED directions", () => {
    const loops: Array<[string, Action[]]> = [
      ["resistor first, forward", [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8"), ...seat("jumper1", "h8", "z8")]],
      ["resistor first, reversed", [...seat("resistor", "y6", "j6"), ...seat("led", "i8", "i6"), ...seat("jumper1", "h8", "z8")]],
      ["LED first, forward", [...seat("led", "y6", "j6"), ...seat("resistor", "i6", "i8"), ...seat("jumper1", "h8", "z8")]],
      ["LED first, reversed", [...seat("led", "j6", "y6"), ...seat("resistor", "i6", "i8"), ...seat("jumper1", "h8", "z8")]],
      ["LED last onto the far minus rail, reversed", [...seat("resistor", "y6", "j6"), ...seat("led", "z7", "i6")]],
    ];
    for (const [name, loop] of loops) {
      const s4 = run(atS4Build(), [noStarter, ...loop]);
      expect([name, unpoweredLoop(s4.bench), noProtection(s4.bench)]).toEqual([name, true, false]);
      expect(s4Prompt(s4)).toBe(L4["l4.s4.promptPoweredRails"]);
      const on = step(s4, SWITCH);
      expect(s4LineKey(on)).toBe("l4.s4.wrongUnpoweredRails");
      expect(s4Prompt(on)).toBe(L4["l4.s4.promptPoweredRails"]);
      for (const variant of VARIANT_IDS) {
        const mirrored = variant === "rightPower" ? loop.map((a) => (a.type === "tapHole" ? tap(mirror(a.hole)) : a)) : loop;
        const s5 = run(atVariant(variant), [...HINTS, SWITCH, ...mirrored]);
        expect([name, variant, s5Hint(s5)?.about]).toEqual([name, variant, "unpoweredRails"]);
      }
    }
    // A half-built loop that reaches the far pair through the resistor is not bare: the gap is what is missing.
    const half = run(atS4Build(), [noStarter, ...seat("resistor", "w6", "y6"), ...seat("led", "y7", "z7")]);
    expect([bareAcrossOtherRails(half.bench), noProtection(half.bench), unpoweredLoop(half.bench)]).toEqual([false, false, false]);
    expect(isLit(run(half, [...seat("jumper1", "z9", "x9"), SWITCH]))).toBe(true);
  });

  it("partial series on the far pair is protected; a parallel resistor and a battery shunt are not (e6252, e6256, e6260)", () => {
    // Fable: LED y5-z5 with the resistor j7-y7 share one junction away from the battery. Nothing asks for the
    // resistor to move, and two jumpers finish it where it stands.
    for (const start of [atS4Build(), atVariant("standard")]) {
      const pre = start.screen === "s4" ? [noStarter] : HINTS;
      const series = run(start, [...pre, ...seat("resistor", "j7", "y7"), ...seat("led", "y5", "z5")]);
      expect([seriesPair(series.bench), bareAcrossOtherRails(series.bench), noProtection(series.bench)]).toEqual([true, false, false]);
      if (start.screen === "s5") expect(s5Hint(series)?.about).not.toBe("unprotected");
      else expect(s4Prompt(series)).not.toBe(L4["l4.s4.promptKeepResistor"]);
      const done = run(series, [...seat("jumper1", "w7", "f7"), ...seat(start.screen === "s4" ? "jumper1" : "jumper2", "z9", "x9")].slice(start.screen === "s4" ? 3 : 0));
      if (start.screen === "s5") expect(isLit(run(done, [SWITCH]))).toBe(true);
      // Astra: the resistor y8-z8 beside the LED y7-z7 protects nothing, before and after plus reaches the pair;
      // the return wire would trip the cutoff, so it is never advised.
      const parallel = run(start, [...pre, ...seat("resistor", "y8", "z8"), ...seat("led", "y7", "z7")]);
      expect([seriesPair(parallel.bench), noProtection(parallel.bench)]).toEqual([false, true]);
      const fed = run(parallel, seat("jumper1", "w9", "y9"));
      expect([seriesPair(fed.bench), noProtection(fed.bench)]).toEqual([false, true]);
      if (start.screen === "s5") {
        expect(s5Hint(fed)?.about).toBe("unprotected");
        expect(reading(run(fed, [...seat("jumper2", "x10", "z10"), SWITCH]).bench)?.state).toBe("cutoff");
      } else expect(s4Prompt(fed)).toBe(L4["l4.s4.promptKeepResistor"]);
      // A resistor from battery plus to the far plus rail, then plus jumpered straight onto that rail: a shunt.
      const shunt = run(start, [...pre, ...seat("resistor", "w6", "y6"), ...seat("led", "y7", "z7"), ...seat("jumper1", "w9", "y9")]);
      expect([seriesPair(shunt.bench), noProtection(shunt.bench)]).toEqual([false, true]);
    }
  });

  it("no advice leads into the cutoff: every sampled board, both battery sides, switch off and on", () => {
    const holes: HoleId[] = ["w2", "x2", "a5", "b5", "a7", "f5", "y4", "z4", "y8", "z8"];
    const jumperSets: Array<Array<[HoleId, HoleId]>> = [[], [["w9", "x9"]], [["c7", "x9"]], [["w10", "y10"]], [["x10", "z10"]], [["w10", "y10"], ["x10", "z10"]], [["w10", "z10"], ["x10", "y10"]], [["y10", "z10"]], [["w10", "y10"], ["w9", "x9"]]];
    const s4Base = atS4Build();
    const s5Left = run(atVariant("standard"), HINTS);
    const s5Right = run(atVariant("rightPower"), HINTS);
    const seen = { poweredRails: 0, bare: 0, shortOff: 0, shortOn: 0, s5SwitchHint: 0, s5ShortOff: 0, s5UnprotectedOff: 0 };
    const ledSets: Array<Placement> = [{}];
    for (const la of holes) for (const lb of holes) if (la !== lb) ledSets.push({ led: { a: la, b: lb } });
    const resSets: Array<Placement> = [{}];
    for (const ra of holes) for (const rb of holes) if (ra < rb) resSets.push({ resistor: { a: ra, b: rb } });
    for (const led of ledSets) for (const res of resSets) {
      const used = new Set([led.led?.a, led.led?.b, res.resistor?.a, res.resistor?.b].filter(Boolean));
      if (used.size < (led.led ? 2 : 0) + (res.resistor ? 2 : 0)) continue;
      for (const jumpers of jumperSets) {
        const placed: Placement = { ...led, ...res, ...(jumpers[0] ? { jumper1: { a: jumpers[0][0], b: jumpers[0][1] } } : {}), ...(jumpers[1] ? { jumper2: { a: jumpers[1][0], b: jumpers[1][1] } } : {}) };
        const tag = JSON.stringify(placed);
        for (const base of [s4Base, s5Left, s5Right]) {
          const power = base.bench.power!;
          const far = otherPower(power);
          const flipped: Placement = placed.led ? { ...placed, led: { a: placed.led.b, b: placed.led.a } } : placed;
          const farKinds = [wiring(placed, far).kind, wiring(flipped, far).kind];
          const wouldTrip = evaluate(placed, power, true).state === "cutoff";
          for (const switchOn of [false, true]) {
            const bench = { ...base.bench, placed, switchOn };
            if (base.screen === "s4") {
              if (placed.jumper2) continue;
              const s: Lesson = { ...base, bench };
              if (isLit(s)) continue;
              const chip = s4Prompt(s);
              const short = wiring(placed, power).kind === "short";
              // The cutoff's chip only for a real cutoff; the before-power chip only with the switch off.
              if ((chip === L4["l4.s4.promptRemoveShort"]) !== (short && switchOn)) throw new Error(`cutoff short chip: ${tag} on=${switchOn}`);
              if ((chip === L4["l4.s4.promptRemoveShortBeforePower"]) !== (short && !switchOn)) throw new Error(`before-power short chip: ${tag} on=${switchOn}`);
              if (short) seen[switchOn ? "shortOn" : "shortOff"] += 1;
              // A chip that speaks of the switch never sits on a board the switch would trip.
              if (!switchOn && wouldTrip && (chip === L4["l4.s4.prompt"] || chip === L4["l4.s4.promptSwitchOn"])) throw new Error(`switch offered to a board that trips: ${tag}`);
              if (chip === L4["l4.s4.promptPoweredRails"] || s4LineKey(s) === "l4.s4.wrongUnpoweredRails") {
                seen.poweredRails += 1;
                // A finished loop on the far pair, or the resistor and LED in series with an end on a far rail.
                if (!seriesPair(bench) && (!farKinds.includes("lit") || farKinds.includes("unprotected"))) throw new Error(`battery rails advised for a loop that is not protected: ${tag}`);
              }
            } else {
              const s: Lesson = { ...base, bench };
              if (isLit(s)) continue;
              const about = s5Diagnosis(bench);
              if (about === "switch") {
                seen.s5SwitchHint += 1;
                if (switchOn || wouldTrip) throw new Error(`switch hint on a board that trips or is on: ${tag}`);
              }
              if (!switchOn && about === "short") seen.s5ShortOff += 1;
              if (!switchOn && about === "unprotected") seen.s5UnprotectedOff += 1;
              if (about === "unpoweredRails") {
                seen.poweredRails += 1;
                if (!farKinds.includes("lit") || farKinds.includes("unprotected")) throw new Error(`battery rails hinted for a loop that is not protected: ${tag}`);
              }
            }
            // A bare LED across the far pair with the resistor missing or touching neither LED strip: the resistor.
            const net = nets(placed);
            const strayResistor = !placed.resistor || ![placed.resistor.a, placed.resistor.b].some((h) => placed.led && [net(stripOf(placed.led.a)), net(stripOf(placed.led.b))].includes(net(stripOf(h))));
            if (placed.led && strayResistor && farKinds.includes("unprotected") && !railShort(bench) && otherRails(bench) === "none") {
              seen.bare += 1;
              const s: Lesson = { ...base, bench };
              if (base.screen === "s4" ? s4Prompt(s) !== L4["l4.s4.promptKeepResistor"] : s5Diagnosis(bench) !== "unprotected") throw new Error(`bare far LED not sent to the resistor: ${tag} on=${switchOn} ${base.screen}`);
            }
          }
        }
      }
    }
    for (const [name, n] of Object.entries(seen)) expect([name, n > 0]).toEqual([name, true]);
  });

  it("Screen 5 More help with the switch off names a short or a missing resistor before the switch", () => {
    const hinted = run(atVariant("standard"), HINTS);
    expect(s5Hint(run(hinted, seat("jumper1", "w9", "x9")))).toMatchObject({ about: "short", text: L4["l4.s5.hint2Short"], parts: ["jumper1"] });
    expect(s5Hint(run(hinted, seat("led", "w6", "x6")))).toMatchObject({ about: "unprotected", part: "resistor" });
    expect(s5Hint(run(hinted, seat("led", "x6", "w6")))).toMatchObject({ about: "unprotected", part: "resistor" });
    expect(s5Hint(run(hinted, [...seat("resistor", "w6", "a6"), ...seat("led", "b8", "b6"), ...seat("jumper1", "c8", "x8")]))).toMatchObject({ about: "switch" });
    // Tenth repair (Leo low 5): the empty board is asked for a loop, not for the switch.
    expect(s5Hint(hinted)).toMatchObject({ about: "open", text: L4["l4.s5.hint2Open"] });
    expect(s5Hint(run(hinted, seat("resistor", "w6", "a6")))).toMatchObject({ about: "switch" });
  });

  it("the other rail pair is named by what it really carries: straight, crossed, both on one side", () => {
    const cases: Array<[string, Array<[HoleId, HoleId]>, string, string | null, string | null]> = [
      ["nothing", [], "none", "l4.canvas.railUnpowered", null],
      ["plus to +", [["w2", "y2"]], "one", "l4.canvas.railOneBridged", "l4.canvas.railOneBridgedAria"],
      ["minus to −", [["x2", "z2"]], "one", "l4.canvas.railOneBridged", "l4.canvas.railOneBridgedAria"],
      ["plus to −", [["w2", "z2"]], "oneCrossed", "l4.canvas.railOneCrossed", "l4.canvas.railOneCrossedAria"],
      ["minus to +", [["x2", "y2"]], "oneCrossed", "l4.canvas.railOneCrossed", "l4.canvas.railOneCrossedAria"],
      ["both straight", [["w2", "y2"], ["x3", "z3"]], "both", "l4.canvas.railBothBridged", "l4.canvas.railBothBridgedAria"],
      ["both crossed", [["w2", "z2"], ["x3", "y3"]], "bothCrossed", "l4.canvas.railBothCrossed", "l4.canvas.railBothCrossedAria"],
      ["both plus", [["w2", "y2"], ["w3", "z3"]], "bothPlus", "l4.canvas.railBothSamePlus", "l4.canvas.railBothSamePlusAria"],
      ["both plus through the far pair", [["w2", "y2"], ["y3", "z3"]], "bothPlus", "l4.canvas.railBothSamePlus", "l4.canvas.railBothSamePlusAria"],
      ["both minus", [["x2", "y2"], ["x3", "z3"]], "bothMinus", "l4.canvas.railBothSameMinus", "l4.canvas.railBothSameMinusAria"],
      ["the far pair joined to nothing", [["y2", "z2"]], "none", "l4.canvas.railUnpowered", null],
      ["both bridged in a rail short", [["w2", "y2"], ["x3", "z3"], ["w9", "x9"]], "both", "l4.canvas.railBothBridged", "l4.canvas.railBothBridgedAria"],
    ];
    for (const variant of VARIANT_IDS) {
      const start = atVariant(variant);
      const m = (id: HoleId): HoleId => (variant === "rightPower" ? mirror(id) : variant === "covered" ? (`${id[0]}${Number(id.slice(1)) + 4}` as HoleId) : id);
      for (const [name, jumpers, kind, label, aria] of cases) {
        const s = run(start, jumpers.flatMap(([a, b], i) => seat(`jumper${i + 1}` as PartId, m(a), m(b))));
        expect([variant, name, otherRails(s.bench), otherRailsLabel(s.bench), otherRailsAria(s.bench)]).toEqual([variant, name, kind, L4[label as keyof typeof L4], aria ? L4[aria as keyof typeof L4] : null]);
      }
    }
    // The six spoken lines and the seven printed names are all different.
    expect(new Set(RAIL_LINES.map((key) => L4[key])).size).toBe(RAIL_LINES.length);
    expect(new Set(cases.map((c) => c[3])).size).toBe(7);
  });

  it("a change in what the other rails carry is announced once, with the action that made it", () => {
    const s = atVariant("standard");
    const one = run(s, seat("jumper1", "w2", "y2"));
    expect(railLines(one.live)).toEqual(["l4.canvas.railOneBridgedAria"]);
    expect(count(one.live, L4["l4.canvas.railOneBridgedAria"])).toBe(1);
    expect(one.live.startsWith(seatedLine("jumper1", { a: "w2", b: "y2" }))).toBe(true);
    const two = run(one, seat("jumper2", "x3", "z3"));
    expect(railLines(two.live)).toEqual(["l4.canvas.railBothBridgedAria"]);
    // Nothing about the rails when they are as they were: the switch, a resistor, a hint.
    expect(railLines(step(two, SWITCH).live)).toEqual([]);
    expect(railLines(run(two, seat("resistor", "a6", "a8")).live)).toEqual([]);
    expect(railLines(step(two, { type: "hint" }).live)).toEqual([]);
    const back = step(two, { type: "removePart", part: "jumper2" });
    expect(railLines(back.live)).toEqual(["l4.canvas.railOneBridgedAria"]);
    const none = step(back, { type: "removePart", part: "jumper1" });
    expect(railLines(none.live)).toEqual(["l4.canvas.railUnpoweredLive"]);
    expect(count(none.live, L4["l4.canvas.railUnpoweredLive"])).toBe(1);
    // Lifting one end of the bridging jumper, then putting it back; Reset board.
    const lifted = step(one, { type: "moveEnd", part: "jumper1", end: "b" });
    expect(railLines(lifted.live)).toEqual(["l4.canvas.railUnpoweredLive"]);
    expect(railLines(step(lifted, { type: "dropHand" }).live)).toEqual(["l4.canvas.railOneBridgedAria"]);
    expect(railLines(step(two, { type: "clearBoard" }).live)).toEqual(["l4.canvas.railUnpoweredLive"]);
    // Crossed, both on one side, and a move from straight to crossed.
    const crossedOne = run(s, seat("jumper1", "w2", "z2"));
    expect(railLines(crossedOne.live)).toEqual(["l4.canvas.railOneCrossedAria"]);
    expect(railLines(run(crossedOne, seat("jumper2", "x3", "y3")).live)).toEqual(["l4.canvas.railBothCrossedAria"]);
    expect(railLines(run(one, seat("jumper2", "w3", "z3")).live)).toEqual(["l4.canvas.railBothSamePlusAria"]);
    expect(railLines(run(run(s, seat("jumper1", "x2", "y2")), seat("jumper2", "x3", "z3")).live)).toEqual(["l4.canvas.railBothSameMinusAria"]);
    expect(railLines(run(lifted, [tap("z2")]).live)).toEqual(["l4.canvas.railOneCrossedAria"]);
    // Suppressed during a rail short, switch off or on; said once when the short is gone.
    const shorted = run(s, seat("jumper3", "w9", "x9"));
    const bridgedInShort = run(shorted, seat("jumper1", "w2", "y2"));
    expect(railLines(bridgedInShort.live)).toEqual([]);
    expect(railLines(step(bridgedInShort, SWITCH).live)).toEqual([]);
    expect(railLines(run(two, seat("jumper3", "w9", "x9")).live)).toEqual([]);
    expect(railLines(step(bridgedInShort, { type: "removePart", part: "jumper3" }).live)).toEqual(["l4.canvas.railOneBridgedAria"]);
    expect(railLines(step(shorted, { type: "removePart", part: "jumper3" }).live)).toEqual([]);
    expect(otherRailsLive(shorted.bench, s.bench)).toBeNull();
    // A jumper that makes the short by crossing the pairs says nothing about the rails either.
    expect(railLines(run(one, seat("jumper2", "x3", "y3")).live)).toEqual([]);
    // Mirrored, and on Screen 4.
    const right = run(atVariant("rightPower"), seat("jumper1", "y2", "x2"));
    expect(railLines(right.live)).toEqual(["l4.canvas.railOneCrossedAria"]);
    const s4 = run(atS4Build(), seat("jumper1", "w9", "y9"));
    expect(railLines(s4.live)).toEqual(["l4.canvas.railOneBridgedAria"]);
    expect(railLines(step(s4, { type: "removePart", part: "jumper1" }).live)).toEqual(["l4.canvas.railUnpoweredLive"]);
  });
});

describe("sixth repair: series before any return, truthful Screen 4 chips and lines, advised moves never trip the cutoff", () => {
  const noStarter: Action = { type: "removePart", part: "resistor" };
  const HINTS: Action[] = [{ type: "hint" }, { type: "hint" }];
  const atVariant = (variant: VariantId): Lesson => {
    const s = atS5(seq(VARIANT_IDS.indexOf(variant) / 3 + 0.01));
    expect(s.attempt?.variant).toBe(variant);
    return s;
  };
  const s4Board = (resistor: [HoleId, HoleId] | null, led: [HoleId, HoleId], jumper: [HoleId, HoleId] | null): Lesson =>
    run(atS4Build(), [...(resistor ? [noStarter, ...seat("resistor", ...resistor)] : []), ...seat("led", ...led), ...(jumper ? seat("jumper1", ...jumper) : [])]);

  it("Leo's all-seated boards with the switch on each get a true chip and a true line (e6261)", () => {
    const cases: Array<[string, Lesson, string, string, string | null]> = [
      ["LED first, jumper off the resistor's strip", s4Board(["c3", "c5"], ["w3", "a3"], ["e6", "x6"]), "open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"],
      ["LED first, a finished loop with the LED reversed", s4Board(["c3", "c5"], ["a3", "w3"], ["e5", "x5"]), "reversed", "l4.s4.promptFlipLed", "l4.s4.wrongReversedLed"],
      ["moved resistor, jumper off the LED's strip", s4Board(["w6", "a6"], ["c6", "c8"], ["e9", "x9"]), "return", "l4.s4.promptJumper", "l4.s4.wrongOpenLoop"],
      ["moved resistor, jumper across the LED", s4Board(["w6", "a6"], ["c6", "c8"], ["e8", "b6"]), "bypassSeries", "l4.s4.promptJumper", "l4.s4.wrongLedJumperBypass"],
      ["resistor on the minus side, jumper off the LED's strip", s4Board(["a5", "x5"], ["c3", "c5"], ["w2", "a2"]), "open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"],
      ["resistor and LED not in series", s4Board(["a5", "x5"], ["w6", "b7"], ["c8", "d9"]), "noSeries", "l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated"],
      ["starter, jumper on the LED's strip but short of the rail", s4Board(null, ["c3", "c5"], ["e5", "e8"]), "return", "l4.s4.promptJumper", "l4.s4.wrongOpenLoop"],
      ["starter, jumper off the LED's strip", s4Board(null, ["c3", "c5"], ["e6", "x5"]), "return", "l4.s4.promptJumper", "l4.s4.wrongRowMismatch"],
      ["starter, LED off row 3", s4Board(null, ["c4", "c5"], ["e5", "x5"]), "connect", "l4.s4.promptConnectResistorStrip", "l4.s4.wrongRowMismatch"],
    ];
    for (const [name, off, gap, chip, line] of cases) {
      expect([name, s4Gap(off.bench), s4PromptKey(off), s4LineKey(off)]).toEqual([name, gap, chip, null]);
      const on = step(off, SWITCH);
      expect([name, statusPill(on), s4PromptKey(on), s4LineKey(on)]).toEqual([name, L4["l4.status.beaconDark"], chip, line]);
      if (line) expect(on.live).toContain(L4[line as keyof typeof L4]);
      // No chip speaks of switching on while the switch is on.
      expect([L4["l4.s4.prompt"], L4["l4.s4.promptSwitchOn"]]).not.toContain(s4Prompt(on));
    }
    // The advised moves, done for real with the switch on, light the beacon and never trip the cutoff.
    const flipped = run(step(s4Board(["c3", "c5"], ["a3", "w3"], ["e5", "x5"]), SWITCH), [{ type: "flipLed" }]);
    expect(flipped.s4.done).toBe(true);
    const returned = run(step(s4Board(["w6", "a6"], ["c6", "c8"], ["e9", "x9"]), SWITCH), [{ type: "moveEnd", part: "jumper1", end: "a" }, tap("e8")]);
    expect(returned.s4.done).toBe(true);
    const unbridged = run(step(s4Board(["w6", "a6"], ["c6", "c8"], ["e8", "b6"]), SWITCH), [{ type: "moveEnd", part: "jumper1", end: "b" }, tap("x6")]);
    expect(unbridged.s4.done).toBe(true);
  });

  it("the minus return is never offered to an LED that is not behind its resistor (Astra e6252)", () => {
    // Starter resistor w3-a3, LED longer leg straight on the plus rail, a jumper from the plus rail onto its other strip.
    const off = s4Board(null, ["w6", "b7"], ["w8", "a7"]);
    expect([s4Gap(off.bench), s4PromptKey(off), seriesPair(off.bench)]).toEqual(["bypassBare", "l4.s4.promptKeepResistor", false]);
    const on = step(off, SWITCH);
    expect([statusPill(on), s4PromptKey(on), s4LineKey(on)]).toEqual([L4["l4.status.beaconDark"], "l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated"]);
    // Why: the return the old chip asked for puts the LED straight across the battery.
    const trip = run(on, [{ type: "moveEnd", part: "jumper1", end: "a" }, tap("x8")]);
    expect(reading(trip.bench)?.state).toBe("cutoff");
    // Without the jumper the chip still sends the LED to the resistor's strip, and that move is safe.
    const bare = s4Board(null, ["w6", "b7"], null);
    expect(s4PromptKey(bare)).toBe("l4.s4.promptKeepResistor");
    const fixed = run(step(bare, SWITCH), [{ type: "moveEnd", part: "led", end: "a" }, tap("c3")]);
    expect([reading(fixed.bench)?.state, s4PromptKey(fixed)]).toEqual(["dark", "l4.s4.promptJumper"]);
  });

  it("a return sent to a rail without the battery is named as that, not as a row error (Fable e6256)", () => {
    const off = s4Board(null, ["c3", "c5"], ["e5", "z5"]);
    expect([s4Gap(off.bench), s4PromptKey(off), s4LineKey(off)]).toEqual(["unpoweredReturn", "l4.s4.promptCloseLoop", null]);
    const on = step(off, SWITCH);
    expect([s4PromptKey(on), s4LineKey(on)]).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn"]);
    expect(on.live).toContain(L4["l4.s4.wrongUnpoweredReturn"]);
    // The move the line names, with the switch on: the rail end goes to the left minus rail and the beacon lights.
    expect(run(on, [{ type: "moveEnd", part: "jumper1", end: "b" }, tap("x5")]).s4.done).toBe(true);
    // The far plus rail gets the same line. A part leg sitting in a far rail with no jumper is one missing end: the
    // return end is named, and the chip closes the loop (ninth repair, Leo e6468).
    const farPlus = step(s4Board(null, ["c3", "c5"], ["e5", "y5"]), SWITCH);
    expect([s4PromptKey(farPlus), s4LineKey(farPlus)]).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn"]);
    const legInRail = step(s4Board(null, ["c3", "z5"], ["e6", "e8"]), SWITCH);
    expect([s4Gap(legInRail.bench), s4PromptKey(legInRail), s4LineKey(legInRail)]).toEqual(["unpoweredReturnEnd", "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd"]);
    expect(run(legInRail, [{ type: "moveEnd", part: "led", end: "b" }, tap("x5")]).s4.done).toBe(true);
    // A real row error still gets the row line.
    expect(s4LineKey(step(s4Board(null, ["c4", "c5"], ["e5", "x5"]), SWITCH))).toBe("l4.s4.wrongRowMismatch");
  });

  it("the opening chip promises the switch only while the switch is off", () => {
    const base = atS4Build();
    expect(s4PromptKey(base)).toBe("l4.s4.prompt");
    expect(s4PromptKey(step(base, SWITCH))).toBe("l4.s4.promptLed");
    expect(s4PromptKey(run(base, [noStarter, ...seat("led", "c3", "c5")]))).toBe("l4.s4.promptKeepResistor");
  });

  it("every move a Screen 4 chip names is safe: sampled boards, switch off and on, each move carried out", () => {
    const base = atS4Build();
    const power = base.bench.power!;
    const holes: HoleId[] = ["w2", "w8", "x2", "x8", "a3", "c3", "c5", "b6", "y4", "z4"];
    const freeIn = (placed: Placement, strip: string): HoleId | null => {
      const used = new Set(Object.values(placed).flatMap((seat) => (seat ? [seat.a, seat.b] : [])));
      for (const col of ["w", "x", "y", "z", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]) for (let row = 1; row <= 10; row += 1) if (stripOf(`${col}${row}` as HoleId) === strip && !used.has(`${col}${row}` as HoleId)) return `${col}${row}` as HoleId;
      return null;
    };
    const stateOn = (placed: Placement) => evaluate(placed, power, true).state;
    const seen: Record<string, number> = {};
    const count = (name: string) => (seen[name] = (seen[name] ?? 0) + 1);
    const resSeats: Array<[HoleId, HoleId] | null> = [null, ["w3", "a3"]];
    for (const ra of holes) for (const rb of holes) if (ra < rb) resSeats.push([ra, rb]);
    const jumperSeats: Array<[HoleId, HoleId] | null> = [null, ["e3", "e5"], ["e5", "z5"], ["e5", "e8"]];
    for (const ja of holes) for (const jb of holes) if (ja < jb) jumperSeats.push([ja, jb]);
    for (const la of holes) for (const lb of holes) {
      if (la === lb) continue;
      for (const res of resSeats) {
        if (res && (res.includes(la) || res.includes(lb))) continue;
        for (const jumper of jumperSeats) {
          if (jumper && (jumper.includes(la) || jumper.includes(lb) || (res && (res.includes(jumper[0]) || res.includes(jumper[1]))))) continue;
          const placed: Placement = { led: { a: la, b: lb }, ...(res ? { resistor: { a: res[0], b: res[1] } } : {}), ...(jumper ? { jumper1: { a: jumper[0], b: jumper[1] } } : {}) };
          const tag = JSON.stringify(placed);
          for (const switchOn of [false, true]) {
            const s: Lesson = { ...base, bench: { ...base.bench, placed, switchOn } };
            const r = reading(s.bench)!;
            if (r.state === "lit") continue;
            const chip = s4PromptKey(s);
            const line = s4LineKey(s);
            count(chip);
            if (line) count(line);
            if (switchOn && (chip === "l4.s4.prompt" || chip === "l4.s4.promptSwitchOn")) throw new Error(`switch advice with the switch on: ${tag}`);
            // Every part down, switch on, beacon dark: the learner always gets a line.
            if (switchOn && r.state === "dark" && res && jumper && line === null) throw new Error(`no line for an all-seated dark board: ${tag}`);
            if (chip === "l4.s4.promptSwitchOn" && stateOn(placed) !== "lit") throw new Error(`switch offered to a board that will not light: ${tag}`);
            if (chip === "l4.s4.promptFlipLed") {
              const after = stateOn({ ...placed, led: { a: lb, b: la } });
              if (after === "cutoff") throw new Error(`flip trips the cutoff: ${tag}`);
              // A finished loop lights on the flip.
              if (r.wiring.kind === "dark" && r.wiring.reason === "reversed" && after !== "lit") throw new Error(`flip does not light a finished loop: ${tag}`);
            }
            if (chip === "l4.s4.promptJumper") {
              if (!res || !seriesPair({ ...s.bench, placed: { led: placed.led, resistor: placed.resistor } })) throw new Error(`minus return offered without series protection: ${tag}`);
              const minusStrip = stripOf(lb);
              // Every way to end with the jumper from the LED's shorter-leg strip to the minus rail: lifted and
              // seated afresh, or one end moved while the other already sits on its target.
              const ends: Array<[HoleId | null, HoleId | null]> = [[freeIn(placed, minusStrip), freeIn(placed, power.minus)]];
              if (jumper) {
                for (const [stay, move] of [[jumper[0], jumper[1]], [jumper[1], jumper[0]]] as Array<[HoleId, HoleId]>) {
                  const { jumper1: _lifted, ...rest } = placed;
                  if (stripOf(stay) === minusStrip) ends.push([stay, freeIn({ ...rest, jumper1: { a: stay, b: stay } }, power.minus)]);
                  if (stripOf(stay) === power.minus) ends.push([freeIn({ ...rest, jumper1: { a: stay, b: stay } }, minusStrip), stay]);
                  void move;
                }
              }
              for (const [a, b] of ends) {
                if (!a || !b) continue;
                const after = stateOn({ ...placed, jumper1: { a, b } });
                if (after === "cutoff") throw new Error(`minus return trips the cutoff: ${tag} -> ${a}-${b}`);
                // The guided order with nothing else in the way lights at once.
                if (s4Gap(s.bench) === "return" && !jumper && after !== "lit") throw new Error(`minus return does not light: ${tag}`);
              }
            }
            if (chip === "l4.s4.promptConnectResistorStrip") {
              const g = guidedWiring(s.bench)!;
              for (const strip of ["LP", "LM", "RP", "RM", "L3", "L5", "L6", "L2", "L8", "L4"]) {
                if (g.net(strip as never) !== g.feed) continue;
                const hole = freeIn(placed, strip);
                if (hole && stateOn({ ...placed, led: { a: hole, b: lb } }) === "cutoff") throw new Error(`longer leg to the resistor strip trips the cutoff: ${tag}`);
              }
            }
            if (s4Gap(s.bench) === "unpoweredReturn" && chip === "l4.s4.promptCloseLoop" && jumper) {
              const farEnd = ["RP", "RM"].includes(stripOf(jumper[0])) ? 0 : 1;
              const { jumper1: _lifted, ...rest } = placed;
              const hole = freeIn(rest, power.minus)!;
              const after = stateOn({ ...placed, jumper1: farEnd === 0 ? { a: hole, b: jumper[1] } : { a: jumper[0], b: hole } });
              if (after !== "lit") throw new Error(`rail end to battery minus does not light: ${tag}`);
            }
            // The row line only for a real row error on the starter's row 3, and its two moves (the longer leg into
            // row 3, the jumper from the shorter leg's strip to the minus rail) are safe alone and together.
            if (line === "l4.s4.wrongRowMismatch") {
              const g = guidedWiring(s.bench)!;
              const ledOnRow3 = g.net(stripOf(la)) === g.net("L3");
              const jumperOnMinus = !!jumper && g.net(stripOf(jumper[0])) === g.net(stripOf(lb));
              if (g.feed !== g.net("L3") || (ledOnRow3 && jumperOnMinus)) throw new Error(`row line without a row error: ${tag}`);
              const { jumper1: _lifted, ...rest } = placed;
              const legMoved: Placement = { ...placed, led: { a: freeIn(placed, "L3")!, b: lb } };
              const jumperMoved: Placement = { ...rest, jumper1: { a: freeIn(rest, stripOf(lb))!, b: freeIn(rest, power.minus)! } };
              const both: Placement = { ...jumperMoved, led: { a: freeIn(jumperMoved, "L3")!, b: lb } };
              for (const [name, after] of [["leg", legMoved], ["jumper", jumperMoved], ["both", both]] as Array<[string, Placement]>) if (stateOn(after) === "cutoff") throw new Error(`row line move trips the cutoff (${name}): ${tag}`);
            }
            if ((chip === "l4.s4.promptFlipLed" || line === "l4.s4.wrongReversedLed") && !seriesChain(s.bench)) throw new Error(`flip advised without series protection: ${tag}`);
          }
        }
      }
    }
    for (const key of ["l4.s4.promptJumper", "l4.s4.promptFlipLed", "l4.s4.promptCloseLoop", "l4.s4.promptConnectResistorStrip", "l4.s4.promptPoweredRails", "l4.s4.promptKeepResistor", "l4.s4.wrongOpenLoop", "l4.s4.wrongLedJumperBypass", "l4.s4.wrongUnpoweredReturn", "l4.s4.wrongRowMismatch", "l4.s4.wrongReversedLed"])
      expect([key, (seen[key] ?? 0) > 0]).toEqual([key, true]);
  });

  it("Screen 5: Fable's partial series board finishes where it stands, +30 with no hint and +25 after hints", () => {
    const build: Action[] = [...seat("resistor", "j7", "y7"), ...seat("led", "y5", "z5"), ...seat("jumper1", "w7", "f7"), ...seat("jumper2", "z9", "x9")];
    const clean = run(atVariant("standard"), [...build, SWITCH]);
    expect([clean.attempt?.solved, clean.attempt?.cutoff, clean.result?.outcome, clean.result?.xp, earnsUnaidedMastery(clean)]).toEqual([true, false, "unaided", UNAIDED_XP, true]);
    // Hints open from the start: at no stage is the resistor cued or the board called unprotected.
    let s = run(atVariant("standard"), HINTS);
    for (let i = 0; i < build.length; i += 3) {
      s = run(s, build.slice(i, i + 3));
      const hint = s5Hint(s);
      if (i >= 3) expect([i, hint?.about === "unprotected", hint?.part === "resistor", hint?.parts.includes("resistor")]).toEqual([i, false, false, false]);
      expect(reading({ ...s.bench, switchOn: true })?.state).not.toBe("cutoff");
    }
    expect(s5Hint(s)?.about).toBe("switch");
    const hinted = step(s, SWITCH);
    expect([hinted.attempt?.solved, hinted.attempt?.cutoff, hinted.result?.outcome, hinted.result?.xp, earnsUnaidedMastery(hinted)]).toEqual([true, false, "assisted", ASSISTED_XP, false]);
    // With the switch on first, the half-built series board is an open path, never a protection fault.
    const onFirst = run(atVariant("standard"), [...HINTS, SWITCH, ...build.slice(0, 6)]);
    expect(s5Hint(onFirst)).toMatchObject({ about: "open", part: null });
  });

  it("Screen 5: the hint's own move never trips the cutoff (switch, flip)", () => {
    const holes: HoleId[] = ["w2", "x2", "a5", "b5", "a7", "y4", "z4", "y8"];
    const jumperSets: Array<Array<[HoleId, HoleId]>> = [[], [["c7", "x9"]], [["w10", "y10"]], [["x10", "z10"]], [["w10", "y10"], ["x10", "z10"]], [["w10", "z10"], ["x10", "y10"]], [["w9", "c5"], ["c7", "x9"]]];
    let switches = 0;
    let flips = 0;
    for (const variant of ["standard", "rightPower"] as VariantId[]) {
      const base = run(atVariant(variant), HINTS);
      const power = base.bench.power!;
      for (const la of holes) for (const lb of holes) for (const ra of holes) for (const rb of holes) {
        if (new Set([la, lb, ra, rb]).size < 4 || ra > rb) continue;
        for (const jumpers of jumperSets) {
          const placed: Placement = { led: { a: la, b: lb }, resistor: { a: ra, b: rb }, ...(jumpers[0] ? { jumper1: { a: jumpers[0][0], b: jumpers[0][1] } } : {}), ...(jumpers[1] ? { jumper2: { a: jumpers[1][0], b: jumpers[1][1] } } : {}) };
          for (const switchOn of [false, true]) {
            const about = s5Diagnosis({ ...base.bench, placed, switchOn });
            if (about === "switch") {
              switches += 1;
              if (evaluate(placed, power, true).state === "cutoff") throw new Error(`switch hint trips: ${JSON.stringify(placed)}`);
            }
            if (about === "polarity") {
              flips += 1;
              if (evaluate({ ...placed, led: { a: lb, b: la } }, power, true).state !== "lit") throw new Error(`flip hint does not light: ${JSON.stringify(placed)}`);
            }
          }
        }
      }
    }
    expect(switches).toBeGreaterThan(0);
    expect(flips).toBeGreaterThan(0);
  });
});

describe("seventh repair: a junction on a battery rail is never a loop to move; the row line never invites a short (e6333, e6339, e6345)", () => {
  const noStarter: Action = { type: "removePart", part: "resistor" };
  const HINTS: Action[] = [{ type: "hint" }, { type: "hint" }];
  type Seat = [HoleId, HoleId];
  const MIRROR: Record<string, string> = { w: "y", x: "z", y: "w", z: "x", a: "j", b: "i", c: "h", d: "g", e: "f", f: "e", g: "d", h: "c", i: "b", j: "a" };
  const mirror = (id: HoleId): HoleId => `${MIRROR[id[0]]}${id.slice(1)}` as HoleId;
  const s4Board = (resistor: Seat | null, led: Seat, jumper: Seat | null, order: "rlj" | "jlr" = "rlj"): Lesson => {
    const r = resistor ? seat("resistor", ...resistor) : [];
    const l = seat("led", ...led);
    const j = jumper ? seat("jumper1", ...jumper) : [];
    return run(atS4Build(), [...(resistor ? [noStarter] : []), ...(order === "rlj" ? [...r, ...l, ...j] : [...j, ...l, ...r])]);
  };
  const atVariant = (variant: (typeof VARIANT_IDS)[number]): Lesson => {
    const s = atS5(seq(VARIANT_IDS.indexOf(variant) / 3 + 0.01));
    expect(s.attempt?.variant).toBe(variant);
    return s;
  };
  // [name, resistor, LED (longer leg first), jumper, the tempting move that would trip the cutoff]
  const TAPPED: Array<[string, Seat, Seat, Seat | null, [PartId, "a" | "b", HoleId]]> = [
    ["Astra: plus jumper onto the junction", ["y5", "j5"], ["i5", "z7"], ["w7", "h5"], ["led", "b", "x7"]],
    ["Astra mirrored: minus jumper onto the junction", ["j7", "z7"], ["y5", "i7"], ["x8", "h7"], ["led", "a", "w5"]],
    ["Fable: junction straight on battery plus", ["w3", "y3"], ["w5", "z5"], null, ["led", "b", "x5"]],
    ["junction straight on battery minus", ["x3", "z3"], ["y5", "x5"], null, ["led", "a", "w5"]],
  ];

  it("Screen 4: resistor chip with the switch off and on, the resistor line only when on, in either LED direction and either seating order", () => {
    for (const [name, res, led, jumper, [part, end, to]] of TAPPED) for (const flip of [false, true]) for (const order of ["rlj", "jlr"] as const) {
      const off = s4Board(res, flip ? [led[1], led[0]] : led, jumper, order);
      const tag = `${name} flip=${flip} ${order}`;
      expect([tag, tappedJunction(off.bench), unpoweredLoopNow(off.bench), chipKey(off), lineKey(off)]).toEqual([tag, true, false, "l4.s4.promptKeepResistor", null]);
      expect(s4Cues(off)).toEqual([]);
      const on = step(off, SWITCH);
      expect([tag, reading(on.bench)?.state, chipKey(on), lineKey(on)]).toEqual([tag, "dark", "l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated"]);
      expect(on.live).toContain(L4["l4.s4.wrongResistorUnseated"]);
      expect(on.live).not.toContain(L4["l4.s4.wrongUnpoweredRails"]);
      // Why the rails were never to be offered: this one move puts the LED straight across the battery.
      if (!flip) expect(reading(run(on, [{ type: "moveEnd", part, end }, tap(to)]).bench)?.state).toBe("cutoff");
    }
    // Following the advice instead (the resistor between battery plus and the LED), with the switch on throughout.
    const fixed = run(step(s4Board(["w3", "y3"], ["w5", "z5"], null), SWITCH), [{ type: "moveEnd", part: "led", end: "a" }, tap("y5"), { type: "moveEnd", part: "led", end: "b" }, tap("x5")]);
    expect([reading(fixed.bench)?.state, fixed.s4.done]).toEqual(["lit", true]);
  });

  it("Screen 4: an LED leg in a far rail with its other leg on the battery never gets the rails chip (Fable variant)", () => {
    const off = s4Board(["y3", "z3"], ["w5", "z5"], ["c8", "d9"]);
    expect([s4GapNow(off.bench), chipKey(off), farMoveTrips(off.bench)]).toEqual(["open", "l4.s4.promptCloseLoop", true]);
    const on = step(off, SWITCH);
    expect([chipKey(on), lineKey(on)]).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
    // A loop standing alone on the far rails is still sent to the battery rails, and moving it there is safe.
    const loop = step(s4Board(["y5", "j5"], ["i5", "i7"], ["h7", "z7"]), SWITCH);
    expect([chipKey(loop), lineKey(loop), farMoveTrips(loop.bench)]).toEqual(["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails", false]);
    const moved = run(loop, [{ type: "moveEnd", part: "resistor", end: "a" }, tap("w5")]);
    expect(reading(moved.bench)?.state).toBe("dark");
    expect(run(moved, [{ type: "moveEnd", part: "jumper1", end: "b" }, tap("x7")]).s4.done).toBe(true);
  });

  it("Screen 4: the row line stays off a shorter leg in a rail and off a resistor fed through the jumper; the chip is kept (Fable F2, F3)", () => {
    const f2 = step(s4Board(null, ["y5", "x5"], ["w7", "e7"]), SWITCH);
    expect([chipKey(f2), lineKey(f2)]).toEqual(["l4.s4.promptConnectResistorStrip", "l4.s4.wrongOpenLoop"]);
    // The move the old line invited shorts the rails; the chip's move lights.
    expect(reading(run(f2, [{ type: "moveEnd", part: "jumper1", end: "b" }, tap("x7")]).bench)?.state).toBe("cutoff");
    expect(run(f2, [{ type: "moveEnd", part: "led", end: "a" }, tap("c3")]).s4.done).toBe(true);
    const f3 = step(s4Board(["w4", "y4"], ["c4", "c5"], ["y6", "a3"]), SWITCH);
    expect(lineKey(f3)).not.toBe("l4.s4.wrongRowMismatch");
    // The real row errors keep the row line.
    expect(lineKey(step(s4Board(null, ["c4", "c5"], ["e5", "x5"]), SWITCH))).toBe("l4.s4.wrongRowMismatch");
    expect(lineKey(step(s4Board(null, ["c3", "c5"], ["e6", "x5"]), SWITCH))).toBe("l4.s4.wrongRowMismatch");
  });

  it.each(VARIANT_IDS)("Screen 5 (%s): Hint 2 is the resistor line with the resistor alone marked, switch off and on, and no cutoff", (variant) => {
    const start = atVariant(variant);
    const m = (id: HoleId) => (variant === "rightPower" ? mirror(id) : id);
    // On the covered board rows 1 to 4 are closed: every case here sits on rows 5 to 8 except the row 3 ones.
    for (const [name, res0, led0, jumper0] of TAPPED) {
      const down = (h: HoleId): HoleId => (h.slice(1) === "3" ? (`${h[0]}9` as HoleId) : h);
      const [res, led, jumper] = [res0.map(down).map(m) as Seat, led0.map(down).map(m) as Seat, jumper0 ? (jumper0.map(down).map(m) as Seat) : null];
      for (const flip of [false, true]) {
        const off = run(start, [...HINTS, ...seat("resistor", ...res), ...seat("led", ...(flip ? ([led[1], led[0]] as Seat) : led)), ...(jumper ? seat("jumper1", ...jumper) : [])]);
        const tag = `${variant} ${name} flip=${flip}`;
        expect([tag, tappedJunction(off.bench), s5Diagnosis(off.bench)]).toEqual([tag, true, "unprotected"]);
        expect(hintNow(off)).toMatchObject({ level: 2, about: "unprotected", text: L4["l4.s5.hint2Unprotected"], part: "resistor", parts: ["resistor"] });
        const on = step(off, SWITCH);
        expect(hintNow(on)).toMatchObject({ level: 2, about: "unprotected", text: L4["l4.s5.hint2Unprotected"], parts: ["resistor"] });
        expect([reading(on.bench)?.state, on.attempt?.cutoff, on.attempt?.solved]).toEqual(["dark", false, false]);
      }
    }
  });

  it("every board, both battery sides: rails advice only where each far-to-battery leg move is safe; a tapped junction always gets the resistor; the row line's moves never trip", () => {
    const base = atS4Build();
    const holes: HoleId[] = ["w2", "w8", "x2", "x8", "y4", "z4", "a3", "c3", "c5", "h5", "i7"];
    const seats: Seat[] = [];
    for (const a of holes) for (const b of holes) if (a < b) seats.push([a, b]);
    const jumpers: Array<Seat | null> = [null, ...seats];
    const seen: Record<string, number> = {};
    const count = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);
    for (const power of [VARIANTS.standard.power, VARIANTS.rightPower.power]) {
      const railHoles: HoleId[] = power.plus === "LP" ? ["w1", "x1"] : ["y1", "z1"];
      const farCols = power.plus === "LP" ? "yz" : "wx";
      const trips = (placed: Placement) => evaluate(placed, power, true).state === "cutoff";
      for (const la of holes) for (const lb of holes) {
        if (la === lb) continue;
        for (const res of seats) {
          if (res.includes(la) || res.includes(lb)) continue;
          for (const jumper of jumpers) {
            if (jumper && (jumper.includes(la) || jumper.includes(lb) || res.includes(jumper[0]) || res.includes(jumper[1]))) continue;
            const placed: Placement = { led: { a: la, b: lb }, resistor: { a: res[0], b: res[1] }, ...(jumper ? { jumper1: { a: jumper[0], b: jumper[1] } } : {}) };
            const tag = `${power.plus} ${JSON.stringify(placed)}`;
            const legMoves: Placement[] = [];
            for (const part of ["led", "resistor"] as const) for (const end of ["a", "b"] as const) if (farCols.includes(placed[part]![end][0])) for (const to of railHoles) legMoves.push({ ...placed, [part]: { ...placed[part]!, [end]: to } });
            for (const switchOn of [false, true]) {
              const bench = { ...base.bench, power, placed, switchOn };
              const diag = s5Diagnosis(bench);
              const tapped = tappedJunction(bench);
              if (tapped) {
                count("tapped");
                if (diag !== "unprotected") throw new Error(`Screen 5 tapped junction is ${diag}: ${tag}`);
              }
              if (diag === "unpoweredRails") {
                count("s5 rails");
                if (!seriesNow(bench)) throw new Error(`Screen 5 rails hint without series under the real battery: ${tag}`);
                if (legMoves.some(trips)) throw new Error(`Screen 5 rails hint, a leg move trips: ${tag}`);
              }
              if (power.plus !== "LP") continue;
              const s: Lesson = { ...base, bench };
              const chip = chipKey(s);
              const line = lineKey(s);
              // An LED already straight across the battery keeps its own cutoff line and chip.
              const tripsNow = ["unprotected", "short"].includes(wiring(placed, power).kind);
              if (tapped && !tripsNow && chip !== "l4.s4.promptKeepResistor") throw new Error(`Screen 4 tapped junction chip ${chip}: ${tag}`);
              if (tapped && !tripsNow && switchOn && line !== "l4.s4.wrongResistorUnseated") throw new Error(`Screen 4 tapped junction line ${line}: ${tag}`);
              if (chip === "l4.s4.promptPoweredRails" || line === "l4.s4.wrongUnpoweredRails" || line === "l4.s4.wrongUnpoweredReturn") {
                count("s4 rails");
                if (legMoves.some(trips)) throw new Error(`Screen 4 rails advice, a leg move trips: ${tag}`);
              }
              if (line === "l4.s4.wrongRowMismatch") {
                count("s4 row");
                // The line's two moves: the longer leg into row 3, either jumper end into the shorter leg's strip.
                const strip = stripOf(lb);
                const free = (["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "w", "x", "y", "z"].flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => `${c}${r}` as HoleId)).find((h) => stripOf(h) === strip && h !== lb && !res.includes(h) && !((jumper ?? []) as HoleId[]).includes(h)))!;
                const moves: Placement[] = [{ ...placed, led: { a: "d3", b: lb } }];
                if (jumper) moves.push({ ...placed, jumper1: { a: free, b: jumper[1] } }, { ...placed, jumper1: { a: jumper[0], b: free } });
                if (moves.some(trips)) throw new Error(`row line, one of its moves trips: ${tag}`);
              }
            }
          }
        }
      }
    }
    for (const k of ["tapped", "s5 rails", "s4 rails", "s4 row"]) expect([k, (seen[k] ?? 0) > 0]).toEqual([k, true]);
  }, 180000);
});
