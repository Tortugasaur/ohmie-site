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
  isLit,
  s1PromptKey,
  s1TextKey,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Reconciled,
  s3Done,
  s3NudgeKey,
  s4LineKey,
  s4PromptKey,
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
  /** Static steps (reduced motion): one press each, the repair opens at once. */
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
const S4_DONE: Action[] = [A.prof, A.prof, A.clip("right", "tip"), A.cont];
const TO_S5: Action[] = [...S1_DONE, ...S2_DONE, ...S3_DONE, ...S4_DONE];
const atS2 = () => run(startLesson(), S1_DONE);
const atS2Test = () => run(atS2(), S2_TO_TEST);
const atS3 = () => run(startLesson(), [...S1_DONE, ...S2_DONE]);
const atS4 = () => run(startLesson(), [...S1_DONE, ...S2_DONE, ...S3_DONE]);
const atS4Repair = () => run(atS4(), [A.prof, A.prof]);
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
    expect(step(atS2Test(), A.sample("foil")).live).toBe("Aluminum foil clipped across the gap. The lamp lit up, so current passed through Aluminum foil.");
    expect(step(atS2Test(), A.sample("wood")).live).toBe("Dry wood stick clipped across the gap. The lamp stayed dark, so Dry wood stick blocked current.");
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
    expect(s3NudgeKey(s.s3)).toBe("l2.s3.nudgeSwitchBoth");
  });

  it("never completes on switch toggles alone", () => {
    const s = run(atS3(), [A.sw, A.sw, A.sw, A.sw]);
    expect(s3Done(s.s3)).toBe(false);
    expect(step(s, A.cont)).toBe(s);
    expect(s3NudgeKey(s.s3)).toBe("l2.s3.nudgeLayers");
  });

  it("never completes on one layer plus both switch states, or both layers plus one switch state", () => {
    const oneLayer = run(atS3(), [A.inspect("jacket"), A.sw, A.sw]);
    expect(s3Done(oneLayer.s3)).toBe(false);
    const oneSwitch = run(atS3(), [A.inspect("jacket"), A.inspect("copper"), A.sw]);
    expect(s3Done(oneSwitch.s3)).toBe(false);
    expect(s3NudgeKey(oneSwitch.s3)).toBe("l2.s3.nudgeSwitchOn");
    expect(step(oneSwitch, A.cont)).toBe(oneSwitch);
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

  it("steps through static steps one press at a time under reduced motion", () => {
    const one = step(atS4(), A.prof);
    expect(one.s4).toMatchObject({ demoStep: 1, instant: true, demoDone: false });
    expect(step(one, A.cont)).toBe(one);
    const two = step(one, A.prof);
    expect(two.s4).toMatchObject({ demoStep: 2, demoDone: true });
    expect(isLit(two)).toBe(false);
    expect(step(two, A.cont)).toBe(two);
  });

  it("is fixed by the right clip on bare copper, and locks", () => {
    const s = step(atS4Repair(), A.clip("right", "tip"));
    expect(s.s4.done).toBe(true);
    expect(isLit(s)).toBe(true);
    expect(s4LineKey(s)).toBe("l2.s4.success");
    expect(s4PromptKey(s)).toBe("l2.s4.promptSolved");
    expect(controlsLive(s)).toBe(false);
    expect(step(s, A.sw)).toBe(s);
    expect(step(s, A.cont).screen).toBe("s5");
  });

  it("never credits while a clip touches plastic or the switch is off, and guides every state", () => {
    const lines: Record<string, [string | null, string]> = {
      "on/tip/jacket": [null, "l2.s4.prompt"],
      "on/jacket/tip": ["l2.s4.wrongLeftOnJacket", "l2.s4.promptLeftClip"],
      "on/jacket/jacket": ["l2.s4.wrongBothOnJacket", "l2.s4.promptBothClips"],
      "off/tip/tip": ["l2.s4.wrongSwitchOff", "l2.s4.promptSwitchOn"],
      "off/tip/jacket": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
      "off/jacket/tip": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
      "off/jacket/jacket": ["l2.s4.wrongSwitchAndJacket", "l2.s4.promptSwitchAndClips"],
    };
    for (const [name, [line, prompt]] of Object.entries(lines)) {
      const [sw, left, right] = name.split("/") as ["on" | "off", ClipPos, ClipPos];
      // Switch off first, so no path passes through the lit state.
      const s = run(atS4Repair(), [A.sw, A.clip("left", left), A.clip("right", right), ...(sw === "on" ? [A.sw] : [])]);
      expect(s.s4.done, name).toBe(false);
      expect(isLit(s), name).toBe(false);
      expect(s4LineKey(s), name).toBe(line);
      expect(s4PromptKey(s), name).toBe(prompt);
      expect(step(s, A.cont), name).toBe(s);
    }
  });

  it("says restored when the learner took a detour first", () => {
    const s = run(atS4Repair(), [A.sw, A.clip("right", "tip"), A.sw]);
    expect(s.s4.done).toBe(true);
    expect(s4LineKey(s)).toBe("l2.s4.successRestored");
    const viaLeft = run(atS4Repair(), [A.clip("left", "jacket"), A.clip("right", "tip"), A.clip("left", "tip")]);
    expect(viaLeft.s4.done).toBe(true);
    expect(s4LineKey(viaLeft)).toBe("l2.s4.successRestored");
  });

  it("offers the cover probe, which fixes nothing by itself", () => {
    const s = step(atS4Repair(), A.probe);
    expect(s.s4.probed).toBe(true);
    expect(s.s4.done).toBe(false);
    expect(s.live).toBe(L2["l2.s4.coverProbeResult"]);
    expect(step(s, A.cont)).toBe(s);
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
    const passed = run(valid, [A.probe, A.check]);
    expect(passed.attempt!.solved).toBe(true);
    expect(passed.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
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
    // Fixing it afterwards passes: a rejected Check is never a penalty.
    const fixed = run(off, [A.sw, A.check]);
    expect(fixed.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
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

  it("clears the last Check line when the wire changes", () => {
    const s = atS5();
    const rejected = run(s, [A.wire(slotOf(s, "nonmetal")), A.check]);
    expect(rejected.attempt!.feedback).toBe("dark");
    expect(step(rejected, A.wire(slotOf(s, "valid"))).attempt!.feedback).toBe("none");
  });

  it("still pays unaided mastery after rejected Checks without hints", () => {
    const s = atS5();
    const tried = run(s, [A.wire(slotOf(s, "bare")), A.probe, A.check, A.wire(slotOf(s, "nonmetal")), A.check, A.check]);
    expect(tried.attempt!.rejects).toBe(3);
    expect(solve(tried).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "first" });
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
    expect(s5HintKey(step(s, A.wire(slotOf(s, "bare"))))).toBe("l2.s5.hint2Bare");
    expect(s5HintKey(run(s, [A.wire(slotOf(s, "bare")), A.sw]))).toBe("l2.s5.hint2Switch");
    expect(s5HintKey(step(s, A.wire(slotOf(s, "valid"))))).toBe("l2.s5.hint2Dark");
    // Lamp lit, cover untested: the same line for either wire. After the probe they differ.
    for (const kind of ["valid", "bare"] as const) {
      const lit = run(s, [A.wire(slotOf(s, kind)), A.clip("left", "tip"), A.clip("right", "tip")]);
      expect(s5HintKey(lit)).toBe("l2.s5.hint2UntestedCover");
      expect(s5HintKey(step(lit, A.probe))).toBe(kind === "bare" ? "l2.s5.hint2Bare" : "l2.s5.hint2Dark");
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

  it("pays nothing after QA Next page on an earlier screen, and gives the cable set back", () => {
    const s = run(startLesson(), [A.skip, ...S2_DONE, ...S3_DONE, ...S4_DONE]);
    expect(s.screen).toBe("s5");
    expect(s.skipped).toBe(true);
    const solved = solve(s);
    expect(solved.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(solved.best).toBeNull();
    expect(solved.seen).toEqual([]);
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ line: L2["l2.s5.skippedPriorSolved"], thisRun: L2["l2.s5.xpSkipped"], dealLabel: null });
    expect(step(solved, A.deal)).toBe(solved);
    // A clean replay can still earn mastery.
    expect(solve(replayToS5(solved)).result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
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
