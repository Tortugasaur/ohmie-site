// Inside the Wire five screens: Leo's mastery rules and every "must never earn credit" case, on the pure model.
import { describe, expect, it } from "vitest";
import { L2 } from "./contract";
import {
  ASSISTED_XP,
  CABLE_KINDS,
  SAMPLE_IDS,
  UNAIDED_XP,
  VARIANTS,
  VARIANT_IDS,
  cableConducts,
  cableHasJacket,
  canAdvance,
  clipLive,
  controlsLive,
  coverExposed,
  depthUnlocked,
  earnsUnaidedMastery,
  extensionPasses,
  s5Hint,
  isLit,
  s1PromptKey,
  s1SceneAriaKey,
  s1TextKey,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Reconciled,
  s3Done,
  s3NudgeKey,
  s4LineKey,
  s4LockKey,
  s4PromptKey,
  s4TraceBtnKey,
  skippedRunExhausted,
  probeLive,
  probeReading,
  probeStatus,
  s5ClipState,
  s5HintKey,
  s5PromptKey,
  wireClipState,
  wireGeometry,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  type Action,
  type CableKind,
  type ClipId,
  type ClipPos,
  type Layer,
  type Lesson,
  type SampleId,
} from "./lesson";

/** Deterministic random source: cycles through the given values. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const run = (state: Lesson, actions: Action[], random: () => number = seq(0)): Lesson => actions.reduce((s, a) => step(s, a, random), state);
const A = {
  sw: { type: "toggleSwitch" } as Action,
  clip: (clip: ClipId, to?: ClipPos): Action => ({ type: "moveClip", clip, to }),
  sample: (sample: SampleId): Action => ({ type: "placeSample", sample }),
  predict: (index: number): Action => ({ type: "pickPredict", index }),
  why: (index: number): Action => ({ type: "pickWhy", index }),
  adv: { type: "advance" } as Action,
  rec: (index: number): Action => ({ type: "reconcile", index }),
  inspect: (layer: Layer): Action => ({ type: "inspect", layer }),
  /** Static steps (reduced motion): one press each; the third press hands the bench over. */
  prof: { type: "profCheck", instant: true } as Action,
  /** Animated check: the press only starts it. */
  profAnim: { type: "profCheck" } as Action,
  profAuto: { type: "profCheckAuto" } as Action,
  profDone: { type: "profCheckDone" } as Action,
  probe: { type: "probe" } as Action,
  wire: (slot: number): Action => ({ type: "selectWire", slot }),
  check: { type: "check" } as Action,
  hint: { type: "hint" } as Action,
  deal: { type: "deal" } as Action,
  cont: { type: "continue" } as Action,
  skip: { type: "skip" } as Action,
  restart: { type: "restart" } as Action,
};

const S1_DONE: Action[] = [A.clip("right", "tip"), A.cont];
const S2_TO_TEST: Action[] = [A.predict(2), A.adv, A.why(1), A.adv];
const ALL_SAMPLES: Action[] = SAMPLE_IDS.map((id) => A.sample(id));
const S2_DONE: Action[] = [...S2_TO_TEST, ...ALL_SAMPLES, A.adv, A.rec(0), A.cont];
const S3_DONE: Action[] = [A.inspect("copper"), A.inspect("jacket"), A.sw, A.sw, A.cont];
const S4_DONE: Action[] = [A.prof, A.prof, A.prof, A.probe, A.clip("right", "tip"), A.cont];
const TO_S5: Action[] = [...S1_DONE, ...S2_DONE, ...S3_DONE, ...S4_DONE];
const atS2 = () => run(startLesson(), S1_DONE);
const atS2Test = () => run(atS2(), S2_TO_TEST);
const atS3 = () => run(startLesson(), [...S1_DONE, ...S2_DONE]);
const atS4 = () => run(startLesson(), [...S1_DONE, ...S2_DONE, ...S3_DONE]);
const atS4Repair = () => run(atS4(), [A.prof, A.prof, A.prof]);
const atS5 = (random: () => number = seq(0)) => run(startLesson(), TO_S5, random);

const slotOf = (state: Lesson, kind: CableKind | "unstripped"): number =>
  VARIANTS[state.attempt!.variant].findIndex((k) => (kind === "unstripped" ? k.startsWith("unstripped") : k === kind));
/** The full unaided solve on the cable set on the bench. */
const solveActions = (state: Lesson): Action[] => [A.wire(slotOf(state, "valid")), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.check];
const solve = (state: Lesson, random: () => number = seq(0)) => run(state, solveActions(state), random);
/** Replay from start and play to Screen 5 again. */
const replayToS5 = (state: Lesson, random: () => number = seq(0)) => run(state, [A.restart, ...TO_S5], random);

describe("Screen 1: clipped to plastic", () => {
  it("starts dark with the switch on and the extension clip on the plastic jacket", () => {
    const s = startLesson();
    expect(s.bench).toEqual({ switchClosed: true, left: "tip", right: "jacket" });
    expect(isLit(s)).toBe(false);
    expect(statusPill(s)).toBe(L2["l2.status.lampDarkSwitchOn"]);
    expect(s1TextKey(s)).toBe("l2.s1.text");
    expect(s1PromptKey(s)).toBe("l2.s1.prompt");
  });

  it("never continues while the clip stays on the plastic jacket", () => {
    const s = run(startLesson(), [A.sw, A.sw, A.clip("right", "jacket"), A.cont]);
    expect(s.screen).toBe("s1");
    expect(screenDone(s)).toBe(false);
  });

  it("never continues when the clip reached copper only with the switch off", () => {
    const s = run(startLesson(), [A.sw, A.clip("right", "tip")]);
    expect(isLit(s)).toBe(false);
    expect(s.live).toBe(L2["l2.s1.liveCopperSwitchOff"]);
    expect(s1PromptKey(s)).toBe("l2.s1.promptSwitchOn");
    expect(run(s, [A.clip("right", "jacket"), A.sw, A.cont]).screen).toBe("s1");
  });

  it("latches once the lamp lights on bare copper, then lets the learner explore freely", () => {
    const lit = step(startLesson(), A.clip("right", "tip"));
    expect(isLit(lit)).toBe(true);
    expect(lit.live).toBe(L2["l2.s1.liveCopperLit"]);
    expect(s1TextKey(lit)).toBe("l2.s1.afterLit");
    const back = step(lit, A.clip("right", "jacket"));
    expect(isLit(back)).toBe(false);
    expect(back.live).toBe(L2["l2.s1.liveJacketDark"]);
    expect(s1TextKey(back)).toBe("l2.s1.afterLitDark");
    expect(screenDone(back)).toBe(true);
    const off = step(lit, A.sw);
    expect(off.live).toBe(L2["l2.s1.liveSwitchOff"]);
    expect(statusPill(off)).toBe(L2["l2.status.lampOff"]);
    expect(step(back, A.cont).screen).toBe("s2");
  });

  it("also latches when the switch goes on with the clip already on copper", () => {
    const s = run(startLesson(), [A.sw, A.clip("right", "tip"), A.sw]);
    expect(s.s1.sawLit).toBe(true);
    expect(s.live).toBe(L2["l2.s1.sceneAriaLit"]);
  });

  it("says the clip is still on plastic when the switch comes back on", () => {
    expect(run(startLesson(), [A.sw, A.sw]).live).toBe(L2["l2.s1.liveSwitchOnJacket"]);
  });

  it("moves only the extension clip", () => {
    const s = startLesson();
    expect(clipLive(s, "left")).toBe(false);
    expect(step(s, A.clip("left", "jacket"))).toBe(s);
    expect(step(s, A.clip("right", "jacket"))).toBe(s);
  });
});

describe("Screen 1: seven states, each named truthfully (copy 5170872f)", () => {
  type Row = { on: boolean; copper: boolean; earned: boolean };
  const TEXT = (r: Row) => (!r.on ? (r.earned ? (r.copper ? "l2.s1.afterLitSwitchOffCopper" : "l2.s1.afterLitSwitchOffJacket") : r.copper ? "l2.s1.textSwitchOffCopper" : "l2.s1.textSwitchOffJacket") : !r.earned ? "l2.s1.text" : r.copper ? "l2.s1.afterLit" : "l2.s1.afterLitDark");
  const PROMPT = (r: Row) => (r.on ? "l2.s1.prompt" : r.copper ? "l2.s1.promptSwitchOn" : "l2.s1.promptSwitchAndCopper");
  const ARIA = (r: Row) => (r.on ? (r.copper ? "l2.s1.sceneAriaLit" : "l2.s1.sceneAriaDark") : r.copper ? "l2.s1.sceneAriaSwitchOffCopper" : "l2.s1.sceneAriaSwitchOffJacket");
  const row = (s: ReturnType<typeof startLesson>): Row => ({ on: s.bench.switchClosed, copper: s.bench.right === "tip", earned: s.s1.sawLit });
  const key = (r: Row) => `${r.on ? "on" : "off"}/${r.copper ? "copper" : "jacket"}/${r.earned ? "after" : "before"}`;
  /** Every state reachable on Screen 1 by switch presses and clip moves, with the move that led there. */
  const explore = () => {
    const found = new Map<string, ReturnType<typeof startLesson>>();
    const moves: Array<{ from: ReturnType<typeof startLesson>; to: ReturnType<typeof startLesson>; moved: "clip" | "switch" }> = [];
    const queue = [startLesson()];
    found.set(key(row(queue[0])), queue[0]);
    while (queue.length) {
      const from = queue.shift()!;
      for (const moved of ["clip", "switch"] as const) {
        const to = step(from, moved === "switch" ? A.sw : A.clip("right", from.bench.right === "tip" ? "jacket" : "tip"));
        moves.push({ from, to, moved });
        if (!found.has(key(row(to)))) {
          found.set(key(row(to)), to);
          queue.push(to);
        }
      }
    }
    return { found, moves };
  };

  it("reaches exactly seven states: the lamp cannot be lit before it was first lit", () => {
    expect([...explore().found.keys()].sort()).toEqual(["off/copper/after", "off/copper/before", "off/jacket/after", "off/jacket/before", "on/copper/after", "on/jacket/after", "on/jacket/before"]);
  });

  it("names the real cause in the rail text, the prompt and the picture in every state", () => {
    for (const s of explore().found.values()) {
      const r = row(s);
      expect([key(r), s1TextKey(s), s1SceneAriaKey(s)]).toEqual([key(r), TEXT(r), ARIA(r)]);
      expect(isLit(s)).toBe(r.on && r.copper);
      if (!isLit(s)) expect([key(r), s1PromptKey(s)]).toEqual([key(r), PROMPT(r)]);
    }
  });

  it("announces a lamp change only when the lamp changed, on all fourteen moves", () => {
    const { moves } = explore();
    expect(moves).toHaveLength(14);
    for (const { from, to, moved } of moves) {
      const r = row(to);
      const want =
        moved === "clip"
          ? r.copper
            ? r.on ? "l2.s1.liveCopperLit" : "l2.s1.liveCopperSwitchOff"
            : r.on ? "l2.s1.liveJacketDark" : "l2.s1.liveJacketSwitchOff"
          : r.on
            ? r.copper ? "l2.s1.sceneAriaLit" : "l2.s1.liveSwitchOnJacket"
            : r.copper ? "l2.s1.liveSwitchOff" : "l2.s1.liveSwitchOffJacket";
      expect([key(row(from)), moved, to.live]).toEqual([key(row(from)), moved, L2[want as keyof typeof L2]]);
      const changed = isLit(from) !== isLit(to);
      const saysChange = ["l2.s1.liveCopperLit", "l2.s1.liveJacketDark", "l2.s1.liveSwitchOff", "l2.s1.sceneAriaLit"].includes(want);
      expect([key(row(from)), moved, saysChange]).toEqual([key(row(from)), moved, changed]);
    }
  });

  it("keeps Continue once earned, in every later state, and never before", () => {
    for (const s of explore().found.values()) {
      expect([key(row(s)), screenDone(s)]).toEqual([key(row(s)), s.s1.sawLit]);
      expect(step(s, A.cont).screen).toBe(s.s1.sawLit ? "s2" : "s1");
    }
  });
});

describe("Screen 2: everyday samples", () => {
  it("opens on Predict with the bench locked", () => {
    const s = atS2();
    expect(s.s2.step).toBe("predict");
    expect(controlsLive(s)).toBe(false);
    expect(step(s, A.sample("foil"))).toBe(s);
    expect(step(s, A.sw)).toBe(s);
    expect(s2LockLine(s)).toBe(L2["l2.s2.lockPredict"]);
  });

  it("never skips Predict or Why, and a pick alone never commits", () => {
    const s = atS2();
    expect(step(s, A.adv)).toBe(s);
    expect(step(s, A.why(1))).toBe(s);
    const picked = run(s, [A.predict(0), A.predict(1), A.predict(3)]);
    expect(picked.s2.step).toBe("predict");
    expect(picked.s2.predict).toBe(3);
    const why = step(picked, A.adv);
    expect(why.s2.step).toBe("why");
    expect(step(why, A.adv)).toBe(why);
    expect(step(why, A.predict(0))).toBe(why);
    expect(step(why, A.sample("foil"))).toBe(why);
    expect(s2LockLine(why)).toBe(L2["l2.s2.lockWhy"]);
    const whyPicked = run(why, [A.why(0), A.why(2)]);
    expect(whyPicked.s2.step).toBe("why");
    expect(step(whyPicked, A.adv).s2.step).toBe("test");
    expect(step(s, A.predict(4))).toBe(s);
    expect(step(why, A.why(-1))).toBe(why);
  });

  it("never continues or reconciles before the tests", () => {
    for (const s of [atS2(), run(atS2(), [A.predict(2), A.adv]), atS2Test()]) {
      expect(step(s, A.cont)).toBe(s);
      expect(step(s, A.rec(0))).toBe(s);
      expect(depthUnlocked(s)).toBe(false);
    }
  });

  it("lights on foil and steel, stays dark on wood and rubber", () => {
    const lit = (id: SampleId) => isLit(step(atS2Test(), A.sample(id)));
    expect(SAMPLE_IDS.map(lit)).toEqual([true, true, false, false]);
    expect(step(atS2Test(), A.sample("foil")).live).toBe("Aluminum foil clipped across the gap. The lamp lit up, so current passed through it.");
    expect(step(atS2Test(), A.sample("wood")).live).toBe("Dry wood stick clipped across the gap. The lamp stayed dark, so it blocked current.");
  });

  it("never logs a sample tested with the switch off", () => {
    const off = run(atS2Test(), [A.sw, ...ALL_SAMPLES]);
    expect(off.s2.tested).toEqual([]);
    expect(canAdvance(off)).toBe(false);
    expect(step(off, A.adv)).toBe(off);
    expect(s2Nudge(off)).toBe(L2["l2.s2.test.nudgeSwitchOn"]);
    expect(off.live).toBe("Rubber eraser is in the gap, but the switch is off. Flip the switch on to test it.");
    expect(s2LockLine(off)).toBe(L2["l2.s2.test.lockContinue"]);
    // Switching on tests only the sample lying in the gap.
    const on = step(off, A.sw);
    expect(on.s2.tested).toEqual(["rubber"]);
    expect(s2Nudge(on)).toBeNull();
  });

  it("needs all four samples under power before Explain", () => {
    const three = run(atS2Test(), ALL_SAMPLES.slice(0, 3));
    expect(canAdvance(three)).toBe(false);
    expect(step(three, A.adv).s2.step).toBe("test");
    const four = run(three, [A.sample("rubber"), A.sample("foil"), A.sample("foil")]);
    expect(four.s2.tested).toEqual([...SAMPLE_IDS]);
    const explain = step(four, A.adv);
    expect(explain.s2.step).toBe("explain");
    expect(explain.live).toContain(L2["l2.s2.studentDidNotHold"]);
    expect(explain.live).toContain(L2["l2.s2.fb.bothMatched"]);
  });

  it("keeps Professor's wrap-up and Engineering depth shut until the reconcile pick", () => {
    const explain = run(atS2Test(), [...ALL_SAMPLES, A.adv]);
    expect(s2Reconciled(explain.s2)).toBe(false);
    expect(depthUnlocked(explain)).toBe(false);
    expect(step(explain, A.cont)).toBe(explain);
    expect(s2LockLine(explain)).toBe(L2["l2.s2.lockReconcile"]);
    expect(step(explain, A.rec(2))).toBe(explain);
  });

  it("opens the explanation on either reconcile pick, once", () => {
    const explain = run(atS2Test(), [...ALL_SAMPLES, A.adv]);
    for (const [index, badge] of [
      [0, L2["l2.s2.badgeFits"]],
      [1, L2["l2.s2.badgeCheck"]],
    ] as const) {
      const picked = step(explain, A.rec(index));
      expect(s2Reconciled(picked.s2)).toBe(true);
      expect(depthUnlocked(picked)).toBe(true);
      expect(picked.live).toContain(badge);
      expect(picked.live).toContain(L2["l2.s2.reconcile.explain"]);
      expect(step(picked, A.rec(1 - index))).toBe(picked);
      expect(step(picked, A.cont).screen).toBe("s3");
    }
  });

  it("answers all sixteen prediction and reason pairs, uncertainty included", () => {
    const expected = [
      // why:  0 stiff solid            1 wood blocks (key)             2 partial current        3 test and see
      ["l2.s2.fb.neitherMatched", "l2.s2.fb.reasonOnly", "l2.s2.fb.neitherMatched", "l2.s2.fb.neitherMatched"], // lights brightly
      ["l2.s2.fb.neitherMatched", "l2.s2.fb.reasonOnly", "l2.s2.fb.neitherMatched", "l2.s2.fb.neitherMatched"], // glows dimly
      ["l2.s2.fb.outcomeOnly", "l2.s2.fb.bothMatched", "l2.s2.fb.outcomeOnly", "l2.s2.fb.outcomeUncertainWhy"], // stays dark (key)
      ["l2.s2.fb.uncertainExplored", "l2.s2.fb.uncertainWithReason", "l2.s2.fb.uncertainExplored", "l2.s2.fb.uncertainExplored"], // not sure yet
    ];
    for (let p = 0; p < 4; p++) {
      for (let w = 0; w < 4; w++) {
        expect(s2FeedbackKey(p, w), `${p}/${w}`).toBe(expected[p][w]);
        // Every pair reaches Explain and Screen 3 the same way: nothing is scored.
        const done = run(atS2(), [A.predict(p), A.adv, A.why(w), A.adv, ...ALL_SAMPLES, A.adv]);
        expect(done.live, `${p}/${w}`).toContain(L2[s2FeedbackKey(p, w)]);
        expect(run(done, [A.rec(1), A.cont]).screen).toBe("s3");
      }
    }
  });

  it("moves no clips", () => {
    const s = atS2Test();
    expect(clipLive(s, "left") || clipLive(s, "right")).toBe(false);
    expect(step(s, A.clip("right"))).toBe(s);
  });
});

describe("Screen 3: inside copper and plastic", () => {
  it("never completes on layer inspections alone", () => {
    const s = run(atS3(), [A.inspect("copper"), A.inspect("jacket"), A.inspect("copper")]);
    expect(s3Done(s.s3)).toBe(false);
    expect(step(s, A.cont)).toBe(s);
    expect(depthUnlocked(s)).toBe(false);
    expect(s3NudgeKey(s)).toBe("l2.s3.nudgeSwitchBoth");
  });

  it("never completes on switch toggles alone", () => {
    const s = run(atS3(), [A.sw, A.sw, A.sw, A.sw]);
    expect(s3Done(s.s3)).toBe(false);
    expect(step(s, A.cont)).toBe(s);
    expect(s3NudgeKey(s)).toBe("l2.s3.nudgeLayers");
  });

  it("never completes on one layer plus both switch states, or both layers plus one switch state", () => {
    const oneLayer = run(atS3(), [A.inspect("jacket"), A.sw, A.sw]);
    expect(s3Done(oneLayer.s3)).toBe(false);
    const oneSwitch = run(atS3(), [A.inspect("jacket"), A.inspect("copper"), A.sw]);
    expect(s3Done(oneSwitch.s3)).toBe(false);
    expect(s3NudgeKey(oneSwitch)).toBe("l2.s3.nudgeSwitchOn");
    expect(step(oneSwitch, A.cont)).toBe(oneSwitch);
  });

  it("picks the switch nudge by the switch as it stands, and never says which state the layers were seen in", () => {
    // Opens with the switch on. Both layers inspected with it on, then one flip off: the next flip is on.
    const layers = run(atS3(), [A.inspect("copper"), A.inspect("jacket")]);
    expect(layers.bench.switchClosed).toBe(true);
    expect(s3NudgeKey(layers)).toBe("l2.s3.nudgeSwitchBoth");
    const off = step(layers, A.sw);
    expect(off.bench.switchClosed).toBe(false);
    expect(s3NudgeKey(off)).toBe("l2.s3.nudgeSwitchOn");
    expect(off.live).toContain(L2["l2.s3.nudgeSwitchOn"]);
    expect(s3NudgeKey(step(off, A.sw))).toBeNull();
    // Opens with the switch off (left off on Screen 2): one flip on, and the next flip is off.
    const openedOff = run(startLesson(), [...S1_DONE, ...S2_TO_TEST, ...ALL_SAMPLES, A.adv, A.rec(0), A.sw, A.cont, A.inspect("copper"), A.inspect("jacket")]);
    expect(openedOff.screen).toBe("s3");
    expect(openedOff.bench.switchClosed).toBe(false);
    expect(s3NudgeKey(openedOff)).toBe("l2.s3.nudgeSwitchBoth");
    const on = step(openedOff, A.sw);
    expect(s3NudgeKey(on)).toBe("l2.s3.nudgeSwitchOff");
    for (const key of ["l2.s3.nudgeSwitchOn", "l2.s3.nudgeSwitchOff", "l2.s3.nudgeSwitchBoth"] as const) expect(L2[key]).not.toMatch(/with the switch (on|off)/);
  });

  it("does not count the switch state the screen opened in", () => {
    // The switch is on at entry; only the learner's own flips count.
    const s = run(atS3(), [A.inspect("copper"), A.inspect("jacket")]);
    expect(s.s3.sawOn).toBe(false);
    expect(s.bench.switchClosed).toBe(true);
  });

  it("completes in either order and opens the explanation and depth", () => {
    for (const actions of [
      [A.inspect("copper"), A.inspect("jacket"), A.sw, A.sw],
      [A.sw, A.sw, A.inspect("jacket"), A.inspect("copper")],
      [A.sw, A.inspect("copper"), A.sw, A.inspect("jacket")],
    ]) {
      const s = run(atS3(), actions);
      expect(s3Done(s.s3)).toBe(true);
      expect(depthUnlocked(s)).toBe(true);
      expect(s.live).toContain(L2["l2.s3.explain"]);
      expect(step(s, A.cont).screen).toBe("s4");
    }
  });

  it("captions each layer for the switch as it stands", () => {
    const on = step(atS3(), A.inspect("copper"));
    expect(on.live).toBe(L2["l2.s3.copperCaptionOn"]);
    expect(step(on, A.sw).live).toContain(L2["l2.s3.copperCaptionOff"]);
    const jacket = step(on, A.inspect("jacket"));
    expect(jacket.live).toContain(L2["l2.s3.jacketCaptionOn"]);
    expect(step(jacket, A.sw).live).toContain(L2["l2.s3.jacketCaptionOff"]);
  });
});

describe("Screen 4: inspect before you wire", () => {
  it("locks the bench until Professor's check has run", () => {
    const s = atS4();
    expect(controlsLive(s)).toBe(false);
    for (const a of [A.sw, A.clip("right", "tip"), A.clip("left", "tip"), A.probe, A.cont, A.profAuto, A.profDone]) expect(step(s, a)).toBe(s);
  });

  it("cannot rush the animated check: one press starts it, and the repair waits for step 2 to finish", () => {
    const one = step(atS4(), A.profAnim);
    expect(one.s4.demoStep).toBe(1);
    expect(isLit(one)).toBe(true);
    expect(step(one, A.profAnim)).toBe(one);
    expect(step(one, A.profDone)).toBe(one);
    expect(controlsLive(one)).toBe(false);
    expect(step(one, A.clip("right", "tip"))).toBe(one);
    const two = step(one, A.profAuto);
    expect(two.s4.demoStep).toBe(2);
    expect(two.s4.demoDone).toBe(false);
    expect(two.live).toContain(L2["l2.s4.coverProbeResult"]);
    expect(controlsLive(two)).toBe(false);
    expect(step(two, A.profAnim)).toBe(two);
    expect(step(two, A.profAuto)).toBe(two);
    expect(step(two, A.cont)).toBe(two);
    const handed = step(two, A.profDone);
    expect(handed.s4.demoDone).toBe(true);
    expect(handed.bench).toEqual({ switchClosed: true, left: "tip", right: "jacket" });
    expect(isLit(handed)).toBe(false);
    expect(handed.live).toBe(L2["l2.s4.liveModelDone"]);
    expect(step(handed, A.profDone)).toBe(handed);
  });

  it("steps through static steps one press at a time under reduced motion: press 2 holds the cover probe result until press 3", () => {
    const one = step(atS4(), A.prof);
    expect(one.s4).toMatchObject({ demoStep: 1, instant: true, demoDone: false });
    expect(step(one, A.cont)).toBe(one);
    const two = step(one, A.prof);
    expect(two.s4).toMatchObject({ demoStep: 2, instant: true, demoDone: false });
    // Step 2 is on show: Professor's wire still lit, the cover probe down and dark, its result announced.
    expect(isLit(two)).toBe(true);
    expect(probeReading(two)).toBe("dark");
    expect(two.live).toBe(`${L2["l2.s4.step2Label"]}. ${L2["l2.s4.coverProbeResult"]}`);
    expect(controlsLive(two)).toBe(false);
    // Nothing but the learner's own third press ends it.
    for (const a of [A.profAuto, A.profDone, A.cont, A.probe, A.clip("right", "tip"), A.sw]) expect(step(two, a)).toBe(two);
    const three = step(two, A.prof);
    expect(three.s4).toMatchObject({ demoStep: 2, demoDone: true, probed: false, done: false });
    expect(three.bench).toEqual({ switchClosed: true, left: "tip", right: "jacket" });
    expect(isLit(three)).toBe(false);
    expect(probeReading(three)).toBeNull();
    expect(three.live).toBe(L2["l2.s4.liveModelDone"]);
    expect(step(three, A.prof)).toBe(three);
    expect(step(three, A.cont)).toBe(three);
  });

  it("gives no credit for Professor's demo probe: the cover is untested again at hand over", () => {
    for (const handed of [atS4Repair(), run(atS4(), [A.profAnim, A.profAuto, A.profDone])]) {
      expect(handed.s4).toMatchObject({ demoDone: true, probed: false, done: false });
      expect(probeReading(handed)).toBeNull();
      expect(probeStatus(probeReading(handed))).toBe(L2["l2.canvas.coverUntested"]);
      expect(probeLive(handed)).toBe(true);
    }
  });

  it("stays locked on the lamp alone: both bare ends lit, cover unprobed", () => {
    const s = step(atS4Repair(), A.clip("right", "tip"));
    expect(isLit(s)).toBe(true);
    expect(s.s4).toMatchObject({ done: false, probed: false });
    expect(screenDone(s)).toBe(false);
    expect(step(s, A.cont)).toBe(s);
    expect(s4PromptKey(s)).toBe("l2.s4.promptProbeCover");
    expect(s4LineKey(s)).toBe("l2.s4.nudgeProbeCover");
    expect(s.live).toBe(`${L2["l2.status.lampLit"]}. ${L2["l2.s4.nudgeProbeCover"]}`);
    expect(probeStatus(probeReading(s))).toBe(L2["l2.canvas.coverUntested"]);
    expect(controlsLive(s)).toBe(true);
    // However the lamp is relit, it stays locked without the probe.
    expect(run(s, [A.sw, A.sw, A.clip("left", "jacket"), A.clip("left", "tip")]).s4.done).toBe(false);
  });

  it("stays locked on the cover probe alone, with the switch on or off", () => {
    for (const before of [[], [A.sw]]) {
      const s = run(atS4Repair(), [...before, A.probe]);
      expect(s.s4).toMatchObject({ probed: true, done: false });
      expect(isLit(s)).toBe(false);
      expect(probeReading(s)).toBe("dark");
      expect(probeStatus(probeReading(s))).toBe(L2["l2.canvas.coverSafe"]);
      expect(s.live).toContain(L2["l2.s4.coverProbeResult"]);
      expect(screenDone(s)).toBe(false);
      expect(step(s, A.cont)).toBe(s);
      // Pressing it again changes nothing that counts.
      expect(step(s, A.probe).s4.done).toBe(false);
    }
    expect(s4PromptKey(step(atS4Repair(), A.probe))).toBe("l2.s4.prompt");
  });

  it("finishes with both tests in either order, and locks", () => {
    const lampFirst = run(atS4Repair(), [A.clip("right", "tip"), A.probe]);
    const probeFirst = run(atS4Repair(), [A.probe, A.clip("right", "tip")]);
    for (const s of [lampFirst, probeFirst]) {
      expect(s.s4).toMatchObject({ done: true, probed: true });
      expect(isLit(s)).toBe(true);
      expect(probeReading(s)).toBe("dark");
      expect(s4LineKey(s)).toBe("l2.s4.success");
      expect(s4PromptKey(s)).toBe("l2.s4.promptSolved");
      expect(s.live).toContain(L2["l2.s4.success"]);
      expect(controlsLive(s)).toBe(false);
      expect(probeLive(s)).toBe(false);
      for (const a of [A.sw, A.probe, A.clip("right", "jacket")]) expect(step(s, a)).toBe(s);
      expect(step(s, A.cont).screen).toBe("s5");
    }
    expect(lampFirst.live).toBe(`${L2["l2.s4.coverProbeResult"]} ${L2["l2.s4.success"]}`);
    // Probed with the switch off, then relit: the reading stands.
    const offProbe = run(atS4Repair(), [A.sw, A.probe, A.clip("right", "tip"), A.sw]);
    expect(offProbe.s4.done).toBe(true);
    // A probe taken while the lamp is dark again after it was lit still needs the lamp.
    const darkAgain = run(atS4Repair(), [A.clip("right", "tip"), A.sw, A.probe]);
    expect(darkAgain.s4.done).toBe(false);
    expect(step(darkAgain, A.sw).s4.done).toBe(true);
  });

  it("never credits while a clip touches plastic or the switch is off, probed or not, and guides every state", () => {
    const lines: Record<string, [string | null, string]> = {
      "on/tip/jacket": [null, "l2.s4.prompt"],
      "on/jacket/tip": ["l2.s4.wrongLeftOnJacket", "l2.s4.promptLeftClip"],
      "on/jacket/jacket": ["l2.s4.wrongBothOnJacket", "l2.s4.promptBothClips"],
      "off/tip/tip": ["l2.s4.wrongSwitchOff", "l2.s4.promptSwitchOn"],
      "off/tip/jacket": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
      "off/jacket/tip": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
      "off/jacket/jacket": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
    };
    for (const probed of [false, true]) {
      for (const [name, [line, prompt]] of Object.entries(lines)) {
        const [sw, left, right] = name.split("/") as ["on" | "off", ClipPos, ClipPos];
        // Switch off first, so no path passes through the lit state.
        const s = run(atS4Repair(), [A.sw, ...(probed ? [A.probe] : []), A.clip("left", left), A.clip("right", right), ...(sw === "on" ? [A.sw] : [])]);
        expect(s.s4.done, name).toBe(false);
        expect(isLit(s), name).toBe(false);
        expect(s4LineKey(s), name).toBe(line);
        expect(s4PromptKey(s), name).toBe(prompt);
        expect(step(s, A.cont), name).toBe(s);
      }
    }
  });

  it("says restored when the learner took a detour first", () => {
    const s = run(atS4Repair(), [A.probe, A.sw, A.clip("right", "tip"), A.sw]);
    expect(s.s4.done).toBe(true);
    expect(s4LineKey(s)).toBe("l2.s4.successRestored");
    const viaLeft = run(atS4Repair(), [A.clip("left", "jacket"), A.clip("right", "tip"), A.clip("left", "tip"), A.probe]);
    expect(viaLeft.s4.done).toBe(true);
    expect(s4LineKey(viaLeft)).toBe("l2.s4.successRestored");
  });
});

describe("Screen 5 cables", () => {
  it("deals four cables per set with exactly one safe extension, one bare wire, one non-metal core and one unstripped end", () => {
    for (const id of VARIANT_IDS) {
      const set = VARIANTS[id];
      expect(set).toHaveLength(4);
      expect(set.filter((k) => k === "valid")).toHaveLength(1);
      expect(set.filter((k) => k === "bare")).toHaveLength(1);
      expect(set.filter((k) => k === "nonmetal")).toHaveLength(1);
      expect(set.filter((k) => k.startsWith("unstripped"))).toHaveLength(1);
    }
    const slots = (kind: CableKind) => VARIANT_IDS.map((id) => VARIANTS[id].indexOf(kind));
    expect(new Set(slots("valid")).size).toBe(3);
    expect(new Set(slots("bare")).size).toBe(3);
    expect(new Set(slots("nonmetal")).size).toBe(3);
    const ends = VARIANT_IDS.map((id) => VARIANTS[id].find((k) => k.startsWith("unstripped")));
    expect(new Set(ends).size).toBe(2);
  });

  it("conducts only through metal that both clips touch", () => {
    const table = (kind: CableKind) => (["tip", "jacket"] as const).flatMap((l) => (["tip", "jacket"] as const).map((r) => cableConducts(kind, l, r)));
    //                                     tip/tip tip/jacket jacket/tip jacket/jacket
    expect(table("valid")).toEqual([true, false, false, false]);
    expect(table("bare")).toEqual([true, false, false, false]);
    for (const kind of CABLE_KINDS) for (const pos of ["tip", "jacket", "open"] as const) expect(cableConducts(kind, "open", pos) || cableConducts(kind, pos, "open")).toBe(false);
    expect(CABLE_KINDS.filter((k) => !cableHasJacket(k))).toEqual(["bare"]);
    expect(table("unstrippedLeft")).toEqual([false, false, false, false]);
    expect(table("unstrippedRight")).toEqual([false, false, false, false]);
    expect(table("nonmetal")).toEqual([false, false, false, false]);
    expect(CABLE_KINDS.filter(coverExposed)).toEqual(["bare"]);
  });
});

describe("Screen 5: pick the fort extension", () => {
  it("opens with no wire in the gap, no hint, and nothing to check", () => {
    const s = atS5();
    expect(s.attempt).toMatchObject({ kind: "first", variant: "set1", assisted: false, hintLevel: 0, selected: null, probe: null, solved: false });
    expect(s.seen).toEqual(["set1"]);
    expect(s.bench).toEqual({ switchClosed: true, left: "open", right: "open" });
    expect(isLit(s)).toBe(false);
    expect(clipLive(s, "left")).toBe(false);
    expect(s5PromptKey(s)).toBe("l2.s5.prompt");
    for (const a of [A.clip("left", "tip"), A.probe, A.check, A.deal, A.restart, A.cont, A.wire(4), A.wire(-1), A.wire(0.5)]) expect(step(s, a)).toBe(s);
    expect(s5View(s)).toMatchObject({ text: L2["l2.s5.text"], line: L2["l2.s5.neutralInitial"], solved: false });
    expect(s5HintKey(s)).toBeNull();
  });

  it("passes the safe insulated wire: both bare ends, switch on, dark cover probe, explicit Check", () => {
    const s = atS5();
    const ready = run(s, solveActions(s).slice(0, -1));
    expect(isLit(ready)).toBe(true);
    expect(ready.attempt!.probe).toBe("dark");
    expect(ready.attempt!.solved).toBe(false);
    expect(ready.result).toBeNull();
    expect(extensionPasses(ready)).toBe(true);
    const solved = step(ready, A.check);
    expect(solved.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    expect(earnsUnaidedMastery(solved)).toBe(true);
    expect(solved.best).toBe("unaided");
    expect(solved.live).toContain(L2["l2.s5.nookRestoredLive"]);
    expect(s5View(solved)).toMatchObject({ line: L2["l2.s5.solvedUnaided"], thisRun: L2["l2.s5.xpUnaided"], dealLabel: L2["l2.s5.practiceAnotherBtn"], solved: true });
    // The bench locks once solved.
    for (const a of [A.sw, A.clip("left", "jacket"), A.wire(0), A.probe, A.check, A.hint]) expect(step(solved, a)).toBe(solved);
  });

  it("never credits the bare wire, though it truly lights the lamp and its cover probe lights", () => {
    const s = run(atS5(), [A.wire(slotOf(atS5(), "bare")), A.clip("left", "tip"), A.clip("right", "tip")]);
    expect(isLit(s)).toBe(true);
    const probed = step(s, A.probe);
    expect(probed.attempt!.probe).toBe("lit");
    expect(probed.live).toBe("Cover probe lit on Wire A. Bare metal is exposed along the middle with no insulating jacket.");
    expect(probeStatus(probed.attempt!.probe)).toBe(L2["l2.canvas.coverExposed"]);
    const checked = step(probed, A.check);
    expect(checked.attempt).toMatchObject({ solved: false, feedback: "bareUnsafe", rejects: 1 });
    expect(checked.result).toBeNull();
    expect(checked.best).toBeNull();
    expect(checked.live).toBe(L2["l2.s5.rejectBareUnsafe"]);
    expect(s5View(checked)!.line).toBe(L2["l2.s5.rejectBareUnsafe"]);
    expect(earnsUnaidedMastery(checked)).toBe(false);
    // However often Check is pressed.
    expect(run(checked, [A.check, A.probe, A.check]).attempt).toMatchObject({ solved: false, feedback: "bareUnsafe", rejects: 3 });
    // The Check line goes when the probe is pressed again; the reading and the count stay.
    expect(step(checked, A.probe).attempt).toMatchObject({ feedback: "none", probe: "lit", rejects: 1 });
  });

  it("answers a lit lamp with an untested cover the same way for the insulated wire and the bare wire, with no credit", () => {
    const base = atS5();
    const early = (["valid", "bare"] as const).map((kind) => run(base, [A.wire(slotOf(base, kind)), A.clip("left", "tip"), A.clip("right", "tip"), A.check]));
    for (const s of early) {
      expect(isLit(s)).toBe(true);
      expect(s.attempt).toMatchObject({ solved: false, feedback: "coverUntested", probe: null, rejects: 1 });
      expect(s.result).toBeNull();
      expect(s.best).toBeNull();
      expect(earnsUnaidedMastery(s)).toBe(false);
      expect(s.live).toBe(L2["l2.s5.rejectCoverUntested"]);
      expect(s5View(s)!.line).toBe(L2["l2.s5.rejectCoverUntested"]);
      expect(s5PromptKey(s)).toBe("l2.s5.promptProbeCover");
      expect(probeStatus(s.attempt!.probe)).toBe(L2["l2.canvas.coverUntested"]);
    }
    // Nothing but the wire in the gap tells the two states apart.
    const [valid, bare] = early;
    expect({ ...valid, attempt: { ...valid.attempt!, selected: 0 } }).toEqual({ ...bare, attempt: { ...bare.attempt!, selected: 0 } });
    // After the probe the two part ways: exposed metal is rejected, the insulated wire passes.
    expect(run(bare, [A.probe, A.check]).attempt).toMatchObject({ solved: false, feedback: "bareUnsafe" });
    // The early Check was a rejected Check: the pass is a +25 XP recovery, never unaided mastery.
    const passed = run(valid, [A.probe, A.check]);
    expect(passed.attempt!.solved).toBe(true);
    expect(passed.result).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
    expect(s5PromptKey(step(valid, A.probe))).toBe("l2.s5.prompt");
  });

  it("reads the cover probe from its own cell: only an exposed middle lights it, whatever the switch and end clips do", () => {
    for (const variant of VARIANT_IDS) {
      const base = atS5(seq(VARIANT_IDS.indexOf(variant) / 3));
      for (let slot = 0; slot < 4; slot++) {
        const kind = VARIANTS[variant][slot];
        for (const left of ["open", "tip", "jacket"] as const) {
          for (const right of ["open", "tip", "jacket"] as const) {
            for (const on of [true, false]) {
              const s = run(base, [A.wire(slot), A.clip("left", left), A.clip("right", right), ...(on ? [] : [A.sw]), A.probe]);
              expect(s.attempt!.probe, `${variant} ${kind} ${left}/${right} ${on}`).toBe(kind === "bare" ? "lit" : "dark");
              // The reading stays with the wire while the switch and clips change.
              expect(run(s, [A.sw, A.clip("left"), A.clip("right")]).attempt!.probe).toBe(s.attempt!.probe);
            }
          }
        }
      }
    }
  });

  it("moves a clip off, to the end tip, to the jacket where there is one, and says where it sits in neutral words", () => {
    const base = atS5();
    const valid = step(base, A.wire(slotOf(base, "valid")));
    expect(valid.live).toBe("Wire B placed in the test gap. Switch on · Lamp dark.");
    const tip = step(valid, A.clip("left"));
    expect(tip.bench.left).toBe("tip");
    expect(tip.live).toBe("Left clip moved to end tip on Wire B. Switch on · Lamp dark.");
    const jacket = step(tip, A.clip("left"));
    expect(jacket.bench.left).toBe("jacket");
    expect(jacket.live).toBe("Left clip moved to jacket on Wire B. Switch on · Lamp dark.");
    const open = step(jacket, A.clip("left"));
    expect(open.bench.left).toBe("open");
    expect(open.live).toBe("Left clip disconnected from Wire B. Switch on · Lamp dark.");
    expect(run(valid, [A.clip("left"), A.clip("right")]).live).toBe("Right clip moved to end tip on Wire B. Switch on · Lamp lit.");
    // The bare wire has no jacket to grip.
    const bare = step(base, A.wire(slotOf(base, "bare")));
    expect(step(bare, A.clip("right", "jacket"))).toBe(bare);
    expect(run(bare, [A.clip("right"), A.clip("right")]).bench.right).toBe("open");
    expect([s5ClipState("left", "tip"), s5ClipState("right", "jacket"), s5ClipState("right", "open")]).toEqual(["Left clip on end tip", "Right clip on plastic jacket", "Right clip disconnected"]);
    expect([wireClipState("left", "tip"), wireClipState("right", "jacket")]).toEqual(["Left clip on bare copper", "Right clip on plastic jacket"]);
  });

  it("describes each rack cable by what can be seen, never by a verdict", () => {
    expect(VARIANTS.set1.map(wireGeometry)).toEqual([
      "Wire A: exposed copper-colored strand from end to end, no outer jacket.",
      "Wire B: copper-colored tip on both ends, matte jacket along the middle.",
      "Wire C: pale dull tip on both ends, matte jacket along the middle.",
      "Wire D: covered tip on left, matte jacket along the middle, copper-colored tip on right.",
    ]);
    expect(wireGeometry("unstrippedRight", 0)).toBe("Wire A: copper-colored tip on left, matte jacket along the middle, covered tip on right.");
    for (const kind of CABLE_KINDS) expect(wireGeometry(kind, 0)).not.toMatch(/safe|unsafe|correct|wrong|bad|fault|conduct|insulat|valid|trap/i);
  });

  it("solves only on the safe wire with both bare ends, the switch on and its own dark probe: every other state is rejected", () => {
    for (const variant of VARIANT_IDS) {
      const base = atS5(seq(VARIANT_IDS.indexOf(variant) / 3));
      expect(base.attempt!.variant).toBe(variant);
      for (let slot = 0; slot < 4; slot++) {
        const kind = VARIANTS[variant][slot];
        for (const left of ["tip", "jacket", "open"] as const) {
          for (const right of ["tip", "jacket", "open"] as const) {
            for (const on of [true, false]) {
              for (const probed of [true, false]) {
                const s = run(base, [A.wire(slot), A.clip("left", left), A.clip("right", right), ...(on ? [] : [A.sw]), ...(probed ? [A.probe] : []), A.check]);
                const shouldPass = kind === "valid" && left === "tip" && right === "tip" && on && probed;
                const name = `${variant} ${kind} ${left}/${right} ${on ? "on" : "off"} ${probed ? "probed" : "unprobed"}`;
                expect(s.attempt!.solved, name).toBe(shouldPass);
                expect(s.result === null, name).toBe(!shouldPass);
                if (!shouldPass) {
                  expect(s.attempt!.rejects, name).toBe(1);
                  expect(s.best, name).toBeNull();
                }
              }
            }
          }
        }
      }
    }
  });

  it("rejects the unstripped and the non-metal cable as dark", () => {
    for (const kind of ["unstripped", "nonmetal"] as const) {
      const s = run(atS5(), [A.wire(slotOf(atS5(), kind)), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.check]);
      expect(isLit(s)).toBe(false);
      expect(s.attempt).toMatchObject({ solved: false, feedback: "dark", probe: "dark" });
      expect(s.live).toBe(L2["l2.s5.rejectDark"]);
    }
  });

  it("rejects the safe wire clipped on its jacket or with the switch off", () => {
    const s = atS5();
    const valid = slotOf(s, "valid");
    const onJacket = run(s, [A.wire(valid), A.clip("left", "tip"), A.clip("right", "jacket"), A.probe, A.check]);
    expect(run(s, [A.wire(valid), A.clip("left", "tip"), A.probe, A.check]).attempt).toMatchObject({ solved: false, feedback: "dark" });
    expect(onJacket.attempt).toMatchObject({ solved: false, feedback: "dark" });
    const off = run(s, [A.wire(valid), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.sw, A.check]);
    expect(off.attempt).toMatchObject({ solved: false, feedback: "dark" });
    // Fixing it afterwards passes, as a recovery.
    const fixed = run(off, [A.sw, A.check]);
    expect(fixed.result).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
  });

  it("never carries a probe reading over to another wire", () => {
    const s = atS5();
    const valid = slotOf(s, "valid");
    const bare = slotOf(s, "bare");
    // Dark probe on the safe wire, then the bare wire goes in and lights the lamp.
    const swapped = run(s, [A.wire(valid), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.wire(bare)]);
    expect(swapped.attempt!.probe).toBeNull();
    expect(swapped.bench).toMatchObject({ left: "open", right: "open" });
    expect(probeStatus(swapped.attempt!.probe)).toBe(L2["l2.canvas.coverUntested"]);
    const relit = run(swapped, [A.clip("left", "tip"), A.clip("right", "tip")]);
    expect(isLit(relit)).toBe(true);
    const checked = step(relit, A.check);
    expect(checked.attempt).toMatchObject({ solved: false, feedback: "coverUntested" });
    // Lit probe on the bare wire, then the safe wire: its own probe is still owed.
    const back = run(s, [A.wire(bare), A.probe, A.wire(valid), A.clip("left", "tip"), A.clip("right", "tip")]);
    expect(back.attempt!.probe).toBeNull();
    expect(step(back, A.check).attempt).toMatchObject({ solved: false, feedback: "coverUntested" });
    // Out and back in again: the earlier dark reading on this same wire is gone too.
    const again = run(s, [A.wire(valid), A.probe, A.wire(bare), A.wire(valid), A.clip("left", "tip"), A.clip("right", "tip"), A.check]);
    expect(again.attempt).toMatchObject({ solved: false, probe: null });
    expect(run(again, [A.probe, A.check]).attempt!.solved).toBe(true);
  });

  it("clears the last Check line as soon as the bench changes: wire, probe, switch or clip", () => {
    const s = atS5();
    const rejected = run(s, [A.wire(slotOf(s, "nonmetal")), A.check]);
    expect(rejected.attempt!.feedback).toBe("dark");
    expect(step(rejected, A.wire(slotOf(s, "valid"))).attempt!.feedback).toBe("none");
    // Check before Probe, then the probe: the "not tested yet" line goes at once, for the insulated and the bare wire.
    for (const kind of ["valid", "bare"] as const) {
      const untested = run(s, [A.wire(slotOf(s, kind)), A.clip("left", "tip"), A.clip("right", "tip"), A.check]);
      expect(untested.attempt!.feedback).toBe("coverUntested");
      for (const change of [A.probe, A.sw, A.clip("left"), A.clip("right", "open")]) {
        const after = step(untested, change);
        expect(after.attempt).toMatchObject({ feedback: "none", rejects: 1 });
        expect(s5View(after)!.line).toBe(L2["l2.s5.neutralInitial"]);
        expect(s5PromptKey(after)).toBe("l2.s5.prompt");
      }
    }
    // Bare wire probed, rejected as exposed: the line goes when the switch or a clip moves.
    const unsafe = run(s, [A.wire(slotOf(s, "bare")), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.check]);
    expect(unsafe.attempt!.feedback).toBe("bareUnsafe");
    expect(step(unsafe, A.sw).attempt).toMatchObject({ feedback: "none", probe: "lit" });
    // A press that changes nothing leaves the line alone.
    expect(step(unsafe, A.clip("left", "tip"))).toBe(unsafe);
  });

  it("lets the learner explore for free: wires, clips, the switch and the probe never count before the first Check", () => {
    const s = atS5();
    const explore: Action[] = [];
    for (let slot = 0; slot < 4; slot++) explore.push(A.wire(slot), A.clip("left"), A.clip("right"), A.probe, A.sw, A.sw, A.clip("left"), A.clip("right"), A.probe);
    const explored = run(s, explore);
    expect(explored.attempt).toMatchObject({ rejects: 0, assisted: false, solved: false, feedback: "none" });
    expect(explored.result).toBeNull();
    const solved = solve(explored);
    expect(solved.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    expect(earnsUnaidedMastery(solved)).toBe(true);
  });

  it("caps a pass after any rejected Check at the +25 XP recovery, however the Check was rejected", () => {
    const s = atS5();
    const valid = slotOf(s, "valid");
    const rejections: Record<string, Action[]> = {
      dark: [A.wire(slotOf(s, "nonmetal")), A.check],
      untested: [A.wire(valid), A.clip("left", "tip"), A.clip("right", "tip"), A.check],
      bare: [A.wire(slotOf(s, "bare")), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.check],
      nine: [A.wire(slotOf(s, "bare")), ...Array.from({ length: 9 }, () => A.check)],
    };
    for (const [name, actions] of Object.entries(rejections)) {
      const tried = run(s, actions);
      expect(tried.attempt!.rejects, name).toBe(name === "nine" ? 9 : 1);
      const solved = solve(tried);
      expect(solved.result, name).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
      expect(earnsUnaidedMastery(solved), name).toBe(false);
      expect(solved.best, name).toBe("recovered");
      expect(s5View(solved), name).toMatchObject({ line: L2["l2.s5.solvedRecovered"], thisRun: L2["l2.s5.xpRecovered"], dealLabel: L2["l2.s5.tryFreshBtn"], solved: true });
      // A fresh unseen set, passed on its first Check, still earns mastery.
      const fresh = step(solved, A.deal);
      expect(fresh.attempt).toMatchObject({ kind: "fresh", rejects: 0, assisted: false });
      expect(fresh.attempt!.variant).not.toBe(solved.attempt!.variant);
      expect(solve(fresh).result, name).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    }
  });

  it("words a hinted pass as assisted even after a rejected Check, and keeps the first +25 XP best", () => {
    const s = atS5();
    const both = solve(run(s, [A.wire(slotOf(s, "nonmetal")), A.check, A.hint]));
    expect(both.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(both.best).toBe("assisted");
    // Recovered on the next set: the best stays as first earned, never lowered or relabelled.
    const next = step(both, A.deal);
    const recovered = solve(run(next, [A.wire(slotOf(next, "nonmetal")), A.check]));
    expect(recovered.result!.outcome).toBe("recovered");
    expect(recovered.best).toBe("assisted");
  });

  it("keeps rejected Checks counted across a skip, Replay from start and the whole lesson again", () => {
    const s = atS5();
    const skipped = run(s, [A.wire(slotOf(s, "nonmetal")), A.check, A.skip]);
    const back = replayToS5(skipped);
    expect(back.attempt).toMatchObject({ rejects: 1, assisted: false, variant: "set1", selected: null, feedback: "none" });
    const solved = solve(back);
    expect(solved.result).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
    expect(earnsUnaidedMastery(solved)).toBe(false);
  });

  it("says exhausted after a recovery on the last unseen set, and shows the recovered best in practice", () => {
    let s = atS5();
    for (let i = 0; i < 3; i++) {
      if (i > 0) s = replayToS5(s);
      s = solve(run(s, [A.wire(slotOf(s, "nonmetal")), A.check]));
      expect(s.result!.outcome).toBe("recovered");
    }
    expect([...s.seen].sort()).toEqual([...VARIANT_IDS]);
    expect(s5View(s)).toMatchObject({ line: L2["l2.s5.solvedRecoveredExhausted"], thisRun: L2["l2.s5.xpRecovered"], dealLabel: L2["l2.s5.practiceAnotherBtn"] });
    const practice = solve(step(s, A.deal));
    expect(practice.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(s5View(practice)).toMatchObject({ thisRun: L2["l2.s5.xpPracticeOnly"], best: L2["l2.s5.bestRecovered"] });
  });

  it("latches assisted on Show hint, for +25 XP", () => {
    const hinted = step(atS5(), A.hint);
    expect(hinted.attempt).toMatchObject({ assisted: true, hintLevel: 1 });
    expect(s5HintKey(hinted)).toBe("l2.s5.hint1");
    const solved = solve(hinted);
    expect(solved.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(solved.best).toBe("assisted");
    expect(s5View(solved)).toMatchObject({ line: L2["l2.s5.solvedAssisted"], thisRun: L2["l2.s5.xpAssisted"], dealLabel: L2["l2.s5.tryFreshBtn"] });
  });

  it("gives More help for the bench as it stands, and stops at two levels", () => {
    const s = run(atS5(), [A.hint, A.hint]);
    expect(s.attempt!.hintLevel).toBe(2);
    expect(step(s, A.hint)).toBe(s);
    expect(s5HintKey(s)).toBe("l2.s5.hint2Dark");
    // Hint 2 never names what a wire is before the learner has tested it: every unprobed cable reads the same.
    for (let slot = 0; slot < 4; slot++) {
      expect(s5HintKey(step(s, A.wire(slot))), `slot ${slot}`).toBe("l2.s5.hint2Dark");
      expect(s5HintKey(run(s, [A.wire(slot), A.sw])), `slot ${slot}`).toBe("l2.s5.hint2Switch");
      expect(s5HintKey(run(s, [A.wire(slot), A.clip("left", "tip")])), `slot ${slot}`).toBe("l2.s5.hint2Dark");
    }
    // Priority: switch off, then lamp lit (untested, exposed, insulated), otherwise the dark-lamp line. A probe taken
    // while the lamp is dark changes nothing, whichever wire it is.
    for (const kind of ["bare", "valid"] as const) {
      expect(s5HintKey(run(s, [A.wire(slotOf(s, kind)), A.probe])), kind).toBe("l2.s5.hint2Dark");
      expect(s5HintKey(run(s, [A.wire(slotOf(s, kind)), A.clip("left", "tip"), A.clip("right", "tip"), A.probe, A.sw])), kind).toBe("l2.s5.hint2Switch");
    }
    // Lamp lit, cover untested: the same line for either wire, in every set, asked before or after. After the probe
    // they differ.
    for (const variant of VARIANT_IDS) {
      const base = atS5(seq(VARIANT_IDS.indexOf(variant) / 3));
      const texts = (["valid", "bare"] as const).map((kind) => {
        const lit = run(base, [A.wire(slotOf(base, kind)), A.clip("left", "tip"), A.clip("right", "tip"), A.hint, A.hint]);
        expect(isLit(lit)).toBe(true);
        return [s5HintKey(step(run(base, [A.wire(slotOf(base, kind)), A.clip("left", "tip"), A.clip("right", "tip")]), A.hint)), s5HintKey(lit), lit.live];
      });
      expect(texts[0]).toEqual(texts[1]);
      expect(texts[0]).toEqual(["l2.s5.hint1", "l2.s5.hint2UntestedCover", L2["l2.s5.hint2UntestedCover"]]);
    }
    for (const kind of ["valid", "bare"] as const) {
      const lit = run(s, [A.wire(slotOf(s, kind)), A.clip("left", "tip"), A.clip("right", "tip")]);
      expect(s5HintKey(lit)).toBe("l2.s5.hint2UntestedCover");
      expect(s5HintKey(step(lit, A.probe))).toBe(kind === "bare" ? "l2.s5.hint2Bare" : "l2.s5.hint2Ready");
    }
  });

  it("tells a lit, insulated, probed wire to confirm with Check, in every set and either order of asking", () => {
    for (const variant of VARIANT_IDS) {
      const base = atS5(seq(VARIANT_IDS.indexOf(variant) / 3));
      expect(base.attempt!.variant).toBe(variant);
      const ready: Action[] = [A.wire(slotOf(base, "valid")), A.clip("left", "tip"), A.clip("right", "tip"), A.probe];
      const before = run(base, [A.hint, A.hint, ...ready]);
      const after = run(base, [...ready, A.hint, A.hint]);
      for (const s of [before, after]) {
        expect(extensionPasses(s)).toBe(true);
        expect(s5HintKey(s), variant).toBe("l2.s5.hint2Ready");
        expect(s5Hint(s)).toEqual({ level: 2, text: L2["l2.s5.hint2Ready"] });
        expect(L2["l2.s5.hint2Ready"]).toContain(L2["l2.s5.checkExtensionBtn"]);
        // The hinted pass still pays +25 XP, never +30.
        expect(step(s, A.check).result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
      }
      expect(after.live).toBe(L2["l2.s5.hint2Ready"]);
      // Moving a clip off, or swapping the wire, drops the ready line again.
      expect(s5HintKey(step(before, A.clip("left", "jacket")))).toBe("l2.s5.hint2Dark");
      expect(s5HintKey(step(before, A.wire(slotOf(base, "bare"))))).toBe("l2.s5.hint2Dark");
    }
  });

  it("does not bring back a set explored without a Check after an unsolved skip: Replay deals another set", () => {
    // Honest run to Screen 5, every wire in the gap, lit where it lights, probed. No Check, no hint.
    const s = atS5();
    const explore: Action[] = [0, 1, 2, 3].flatMap((slot) => [A.wire(slot), A.clip("left", "tip"), A.clip("right", "tip"), A.probe]);
    const explored = run(s, explore);
    expect(explored.attempt).toMatchObject({ explored: true, rejects: 0, assisted: false, solved: false, variant: "set1" });
    // Free exploration inside the set is untouched: the first Check still pays +30 XP.
    expect(solve(explored).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    // Next page, then Replay from start and an honest run: a different set, and set1 stays seen.
    const skipped = step(explored, A.skip);
    expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5View(skipped)).toMatchObject({ text: L2["l2.s5.skippedRecap"], thisRun: L2["l2.s5.xpSkipped"], best: null });
    const back = replayToS5(skipped);
    expect(back.attempt).toMatchObject({ kind: "fresh", explored: false, selected: null, probe: null, rejects: 0, assisted: false });
    expect(back.attempt!.variant).not.toBe("set1");
    expect(back.seen).toEqual(["set1", back.attempt!.variant]);
    expect(solve(back).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    // One wire in the gap is enough to count as explored; a set nobody touched comes back as it was.
    const one = replayToS5(run(s, [A.wire(0), A.skip]));
    expect(one.attempt!.variant).not.toBe("set1");
    const untouched = replayToS5(step(s, A.skip));
    expect(untouched.attempt).toMatchObject({ variant: "set1", kind: "first", explored: false });
    expect(untouched.deals).toBe(1);
    expect(solve(untouched).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
    // Explored in a run that skipped the early screens, left unsolved: same rule.
    const qa = run(startLesson(), [A.skip, A.skip, A.skip, A.skip]);
    const qaBack = replayToS5(run(qa, [...explore, A.skip]));
    expect(qaBack.attempt!.variant).not.toBe(qa.attempt!.variant);
    // Explored on all three sets and skipped each time: only practice is left, with no best to cite.
    let all = explored;
    for (let i = 0; i < 2; i++) {
      all = replayToS5(step(all, A.skip));
      all = run(all, [A.wire(0)]);
    }
    all = replayToS5(step(all, A.skip));
    expect([...all.seen].sort()).toEqual([...VARIANT_IDS]);
    expect(all.attempt!.kind).toBe("practice");
    expect(all.best).toBeNull();
  });

  it("keeps an explored set that a hint or a rejected Check already caps, through an unsolved skip", () => {
    const s = atS5();
    const hinted = replayToS5(run(s, [A.wire(0), A.hint, A.skip]));
    expect(hinted.attempt).toMatchObject({ variant: "set1", assisted: true, explored: true, selected: null });
    expect(solve(hinted).result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    const rejected = replayToS5(run(s, [A.wire(slotOf(s, "nonmetal")), A.check, A.skip]));
    expect(rejected.attempt).toMatchObject({ variant: "set1", rejects: 1, explored: true, selected: null });
    expect(solve(rejected).result).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
  });

  it("names no earlier score in practice after three skipped solves", () => {
    let all = solve(run(startLesson(), [A.skip, A.skip, A.skip, A.skip]));
    for (let i = 0; i < 2; i++) all = solve(run(all, [A.restart, A.skip, A.skip, A.skip, A.skip]));
    expect(all.best).toBeNull();
    const practice = replayToS5(all);
    expect(practice.attempt!.kind).toBe("practice");
    expect(practice.skipped).toBe(false);
    const entry = s5View(practice)!;
    expect(entry.text).toBe(L2["l2.s5.replayTextPractice"]);
    expect(practice.live).toBe(`${L2["l2.s5.replayTextPractice"]} ${L2["l2.s5.neutralInitial"]}`);
    for (const hint of [false, true]) {
      const solved = solve(hint ? step(practice, A.hint) : practice);
      expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(solved.best).toBeNull();
      const view = s5View(solved)!;
      expect(view).toMatchObject({ line: L2[hint ? "l2.s5.solvedPracticeAssisted" : "l2.s5.solvedPracticeNoHint"], thisRun: L2["l2.s5.xpPracticeOnly"], best: null, dealLabel: L2["l2.s5.practiceAnotherBtn"] });
      // Nothing on screen or in the live region cites a score: none was earned.
      for (const text of [entry.text, view.line, view.thisRun!, solved.live]) expect(text).not.toMatch(/earlier score|prior score|score stays|session best/i);
    }
  });

  it("keeps an attempt assisted across a skip, Replay from start and the whole lesson again", () => {
    const skipped = run(atS5(), [A.hint, A.skip]);
    expect(skipped.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5View(skipped)).toMatchObject({ text: L2["l2.s5.skippedRecap"], thisRun: L2["l2.s5.xpSkipped"] });
    const back = replayToS5(skipped);
    expect(back.attempt).toMatchObject({ assisted: true, variant: "set1", selected: null, probe: null });
    expect(back.deals).toBe(1);
    const solved = solve(back);
    expect(solved.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
    expect(earnsUnaidedMastery(solved)).toBe(false);
  });

  it("pays nothing after QA Next page on an earlier screen, and keeps the cable set seen", () => {
    const s = run(startLesson(), [A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]);
    expect(s.screen).toBe("s5");
    expect(s.skipped).toBe(true);
    const solved = solve(s);
    expect(solved.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(solved.best).toBeNull();
    expect(solved.seen).toEqual(["set1"]);
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ line: L2["l2.s5.skippedPriorSolved"], thisRun: L2["l2.s5.xpSkipped"], dealLabel: null });
    expect(step(solved, A.deal)).toBe(solved);
    // A clean replay can still earn mastery, on a set that has not been on the bench.
    const replay = replayToS5(solved);
    expect(replay.attempt).toMatchObject({ kind: "fresh" });
    expect(replay.attempt!.variant).not.toBe("set1");
    expect(solve(replay).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
  });

  it("never deals a set solved in a skipped run as unseen again: hinted skip solve, hinted replay, then fresh", () => {
    // Review mode: skip to Screen 5, solve with hints (0 XP).
    let s = run(startLesson(), [A.skip, A.skip, A.skip, A.skip]);
    const original = s.attempt!.variant;
    s = solve(run(s, [A.hint, A.hint]));
    expect(s.result!.outcome).toBe("skipped");
    expect(s.seen).toEqual([original]);
    // Replay in full, hinted again.
    s = replayToS5(s);
    expect(s.attempt!.variant).not.toBe(original);
    const second = s.attempt!.variant;
    s = solve(step(s, A.hint));
    expect(s.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "fresh" });
    // Fresh set: the third one, never the original again.
    s = step(s, A.deal);
    expect(s.attempt!.kind).toBe("fresh");
    expect([original, second]).not.toContain(s.attempt!.variant);
    s = solve(s);
    expect(s.result!.outcome).toBe("unaided");
    // Skipped solves on every set leave only practice: no +30 XP is left to repeat.
    let all = run(startLesson(), [A.skip, A.skip, A.skip, A.skip]);
    all = solve(all);
    for (let i = 0; i < 2; i++) all = solve(run(all, [A.restart, A.skip, A.skip, A.skip, A.skip]));
    expect([...all.seen].sort()).toEqual([...VARIANT_IDS]);
    const clean = replayToS5(all);
    expect(clean.attempt!.kind).toBe("practice");
    expect(solve(clean).result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
  });

  it("skips every screen for 0 XP", () => {
    const s = run(startLesson(), [A.skip, A.skip, A.skip, A.skip, A.skip]);
    expect(s.screen).toBe("s5");
    expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(step(s, A.skip)).toBe(s);
    expect(step(s, A.check)).toBe(s);
    expect(step(s, A.hint)).toBe(s);
  });

  it("turns practice-only once all three cable sets have appeared, across Replay from start", () => {
    let s = solve(step(atS5(), A.hint));
    const variants = [s.attempt!.variant];
    for (let i = 0; i < 2; i++) {
      s = replayToS5(s);
      expect(s.attempt!.kind).toBe("fresh");
      variants.push(s.attempt!.variant);
      s = solve(step(s, A.hint));
      expect(s.result!.outcome).toBe("assisted");
    }
    expect(new Set(variants).size).toBe(3);
    expect([...s.seen].sort()).toEqual([...VARIANT_IDS]);
    expect(s5View(s)).toMatchObject({ line: L2["l2.s5.solvedAssistedExhausted"], dealLabel: L2["l2.s5.practiceAnotherBtn"] });
    // The fourth round can never certify, hints or not.
    const practice = replayToS5(s);
    expect(practice.attempt!.kind).toBe("practice");
    expect(s5View(practice)!.text).toBe(L2["l2.s5.replayTextPractice"]);
    const solved = solve(practice);
    expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(solved.best).toBe("assisted");
    expect(s5View(solved)).toMatchObject({ line: L2["l2.s5.solvedPracticeNoHint"], thisRun: L2["l2.s5.xpPracticeOnly"], best: L2["l2.s5.bestAssisted"] });
    const dealt = step(solved, A.deal);
    expect(dealt.attempt!.kind).toBe("practice");
    expect(s5View(solve(step(dealt, A.hint)))!.line).toBe(L2["l2.s5.solvedPracticeAssisted"]);
  });

  it("deals a fresh unseen set in place after an assisted solve, which can earn mastery", () => {
    const assisted = solve(step(atS5(), A.hint));
    const fresh = step(assisted, A.deal);
    expect(fresh.attempt).toMatchObject({ kind: "fresh", viaDeal: true, assisted: false, selected: null });
    expect(fresh.attempt!.variant).not.toBe("set1");
    expect(fresh.bench).toEqual({ switchClosed: true, left: "open", right: "open" });
    expect(s5View(fresh)!.text).toBe(L2["l2.s5.replayTextFresh"]);
    const solved = solve(fresh);
    expect(solved.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    expect(solved.best).toBe("unaided");
  });

  it("makes every round after unaided mastery practice, and never lowers the best", () => {
    const mastered = solve(atS5());
    const practice = step(mastered, A.deal);
    expect(practice.attempt!.kind).toBe("practice");
    expect(practice.attempt!.variant).not.toBe(mastered.attempt!.variant);
    expect(s5View(practice)!.text).toBe(L2["l2.s5.replayTextPracticeMastered"]);
    const hinted = solve(step(practice, A.hint));
    expect(hinted.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(hinted.best).toBe("unaided");
    expect(s5View(hinted)).toMatchObject({ line: L2["l2.s5.solvedPracticeMasteredAssisted"], thisRun: L2["l2.s5.xpPracticeMastered"], best: L2["l2.s5.bestUnaided"] });
    expect(s5View(solve(step(hinted, A.deal)))!.line).toBe(L2["l2.s5.solvedPracticeMasteredNoHint"]);
    expect(replayToS5(hinted).attempt!.kind).toBe("practice");
  });

  it("never deals the same set twice in a row while another exists", () => {
    let s = solve(atS5());
    for (const r of [0, 0.34, 0.67, 0.99, 0, 0.5]) {
      const last = s.attempt!.variant;
      s = step(s, A.deal, seq(r));
      expect(s.attempt!.variant).not.toBe(last);
      s = solve(s);
    }
  });

  it("applies two actions in one tick in order", () => {
    const s = atS5();
    const a = run(s, [A.wire(slotOf(s, "valid")), A.wire(slotOf(s, "bare"))]);
    expect(a.attempt!.selected).toBe(slotOf(s, "bare"));
    const b = run(s, [A.hint, A.hint]);
    expect(b.attempt!.hintLevel).toBe(2);
  });
});

describe("Leo's final copy wiring (5a637fb0, carried unchanged into 5170872f)", () => {
  it("labels the static worked check by what the next press does, and keeps one label for the animated check", () => {
    const entry = atS4();
    expect(s4TraceBtnKey(entry)).toBe("l2.s4.traceBtn");
    const one = step(entry, A.prof);
    expect([one.s4.demoStep, s4TraceBtnKey(one)]).toEqual([1, "l2.s4.traceNextBtn"]);
    const two = step(one, A.prof);
    expect([two.s4.demoStep, two.s4.demoDone, s4TraceBtnKey(two)]).toEqual([2, false, "l2.s4.traceHandoverBtn"]);
    const three = step(two, A.prof);
    expect([three.s4.demoDone, s4TraceBtnKey(three)]).toEqual([true, "l2.s4.traceBtn"]);
    // Animated: the label never changes while the check runs by itself.
    const anim1 = step(entry, A.profAnim);
    const anim2 = step(anim1, A.profAuto);
    expect([s4TraceBtnKey(anim1), s4TraceBtnKey(anim2), s4TraceBtnKey(step(anim2, A.profDone))]).toEqual(["l2.s4.traceBtn", "l2.s4.traceBtn", "l2.s4.traceBtn"]);
    expect([L2["l2.s4.traceBtn"], L2["l2.s4.traceNextBtn"], L2["l2.s4.traceHandoverBtn"]]).toEqual(["Watch Professor check", "Next: Probe outer jacket", "Start your wire check"]);
  });

  it("names what is still missing under Screen 4's locked Continue, in both orders", () => {
    expect(s4LockKey(atS4())).toBe("l2.s4.lockContinue");
    expect(s4LockKey(run(atS4(), [A.prof, A.prof]))).toBe("l2.s4.lockContinue");
    const repair = atS4Repair();
    expect(s4LockKey(repair)).toBe("l2.s4.lockFixClip");
    // Lamp first: lit only, then the probe finishes.
    const lit = step(repair, A.clip("right", "tip"));
    expect([isLit(lit), lit.s4.probed, lit.s4.done, s4LockKey(lit)]).toEqual([true, false, false, "l2.s4.lockProbeCover"]);
    expect(step(lit, A.probe).s4.done).toBe(true);
    // Probe first: probed only, then the lamp finishes.
    const probed = step(repair, A.probe);
    expect([isLit(probed), probed.s4.probed, probed.s4.done, s4LockKey(probed)]).toEqual([false, true, false, "l2.s4.lockLightLamp"]);
    expect(step(probed, A.clip("right", "tip")).s4.done).toBe(true);
    // Lit, then switched off before probing: neither again. Probed, lit, then switched off: lamp missing.
    expect(s4LockKey(step(lit, A.sw))).toBe("l2.s4.lockFixClip");
    expect(s4LockKey(run(repair, [A.probe, A.sw]))).toBe("l2.s4.lockLightLamp");
    expect([L2["l2.s4.lockProbeCover"], L2["l2.s4.lockLightLamp"], L2["l2.s4.lockFixClip"]]).toEqual(["Probe the outer cover to finish.", "Light the lamp on bare copper.", "Light the lamp and probe the cover."]);
  });

  it("says further rounds stay practice after a skip once mastery is earned or no cable set is left", () => {
    // Fresh session: a skip on Screen 5 and a solve after an earlier skip both still promise XP on a clean replay.
    const first = step(atS5(), A.skip);
    expect([skippedRunExhausted(first), s5View(first)!.text, first.live]).toEqual([false, L2["l2.s5.skippedRecap"], L2["l2.s5.skippedRecap"]]);
    const earlier = solve(run(startLesson(), [A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    expect([skippedRunExhausted(earlier), s5View(earlier)!.line]).toEqual([false, L2["l2.s5.skippedPriorSolved"]]);

    // Unaided mastery earned, then a skipped run: every later round is practice.
    const mastered = solve(atS5());
    expect(mastered.best).toBe("unaided");
    const skipAfter = step(replayToS5(mastered), A.skip);
    expect([skippedRunExhausted(skipAfter), s5View(skipAfter)!.text, skipAfter.live]).toEqual([true, L2["l2.s5.skippedRecapExhausted"], L2["l2.s5.skippedRecapExhausted"]]);
    const solvedAfter = solve(run(mastered, [A.restart, A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    expect(solvedAfter.result).toEqual({ outcome: "skipped", xp: 0, kind: "practice" });
    expect(s5View(solvedAfter)).toMatchObject({ line: L2["l2.s5.skippedPriorSolvedExhausted"], thisRun: L2["l2.s5.xpSkipped"], dealLabel: null });
    expect(solvedAfter.live).toContain(L2["l2.s5.skippedPriorSolvedExhausted"]);

    // No mastery, every set used up by skipped solves: the third skipped solve leaves nothing unseen.
    let s = solve(run(startLesson(), [A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    expect(s5View(s)!.line).toBe(L2["l2.s5.skippedPriorSolved"]);
    s = solve(run(s, [A.restart, A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    expect([s.seen.length, s5View(s)!.line]).toEqual([2, L2["l2.s5.skippedPriorSolved"]]);
    s = solve(run(s, [A.restart, A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    expect([s.seen.length, s.best, skippedRunExhausted(s), s5View(s)!.line]).toEqual([3, null, true, L2["l2.s5.skippedPriorSolvedExhausted"]]);
    // The next honest run is practice for 0 XP, and its words cite no score.
    const practice = replayToS5(s);
    expect([practice.attempt!.kind, s5View(practice)!.text]).toEqual(["practice", L2["l2.s5.replayTextPractice"]]);
    expect(L2["l2.s5.replayTextPractice"]).not.toMatch(/score/i);
    const skipPractice = step(practice, A.skip);
    expect(s5View(skipPractice)!.text).toBe(L2["l2.s5.skippedRecapExhausted"]);
  });

  it("keeps the plain skip line while the last unseen set, left untouched, still comes back for XP", () => {
    // Two sets used up by skipped solves, the third dealt and skipped untouched: Replay brings it back as dealt.
    let s = solve(run(startLesson(), [A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    s = solve(run(s, [A.restart, A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]));
    const third = replayToS5(s);
    expect([third.seen.length, third.attempt!.kind, third.attempt!.explored]).toEqual([3, "fresh", false]);
    const skipped = step(third, A.skip);
    expect([skippedRunExhausted(skipped), s5View(skipped)!.text]).toEqual([false, L2["l2.s5.skippedRecap"]]);
    const back = replayToS5(skipped);
    expect(back.attempt!.variant).toBe(third.attempt!.variant);
    expect(solve(back).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    // Explored and then skipped, it does not come back: nothing is left, and the line says so.
    const explored = run(third, [A.wire(0), A.skip]);
    expect([skippedRunExhausted(explored), s5View(explored)!.text]).toEqual([true, L2["l2.s5.skippedRecapExhausted"]]);
    expect(replayToS5(explored).attempt!.kind).toBe("practice");
  });

  it("keeps the first +25 XP result as the session best on a tie", () => {
    const assisted = solve(step(atS5(), A.hint));
    expect([assisted.result!.outcome, assisted.best]).toEqual(["assisted", "assisted"]);
    const fresh = step(assisted, A.deal);
    const rejected = step(run(fresh, [A.wire(slotOf(fresh, "valid")), A.check]), A.clip("left", "tip"));
    const recovered = run(rejected, [A.clip("right", "tip"), A.probe, A.check]);
    expect([recovered.result!.outcome, recovered.result!.xp, recovered.best]).toEqual(["recovered", ASSISTED_XP, "assisted"]);
  });
});
