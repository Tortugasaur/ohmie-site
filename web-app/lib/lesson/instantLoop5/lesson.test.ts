// Instant Loop five screens: Leo's mastery rules and every "must never earn credit" case, on the pure model.
import { describe, expect, it } from "vitest";
import { IL5 } from "./contract";
import {
  CLIP_IDS,
  GUIDED_CLIP,
  MASTERY_CLIPS,
  canAdvance,
  controlsLive,
  depthUnlocked,
  earnsUnaidedMastery,
  isLit,
  isPlusSide,
  openClips,
  s2FeedbackKey,
  s2Nudge,
  s2Observed,
  s3Done,
  s4Line,
  s5Hint,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step,
  type Action,
  type ClipId,
  type Lesson,
} from "./lesson";

/** Deterministic random source: cycles through the given values. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const run = (state: Lesson, actions: Action[], random: () => number = seq(0)): Lesson => actions.reduce((s, a) => step(s, a, random), state);
const A = {
  sw: { type: "toggleSwitch" } as Action,
  wire: (wire: "plus" | "minus"): Action => ({ type: "toggleWire", wire }),
  clip: (clip: ClipId): Action => ({ type: "toggleClip", clip }),
  predict: (index: number): Action => ({ type: "pickPredict", index }),
  why: (index: number): Action => ({ type: "pickWhy", index }),
  adv: { type: "advance" } as Action,
  rec: (index: number): Action => ({ type: "reconcile", index }),
  seg: (index: number): Action => ({ type: "traceSegment", index }),
  traceNext: { type: "traceNext" } as Action,
  prof: { type: "profTrace" } as Action,
  profAuto: { type: "profTraceAuto" } as Action,
  hint: { type: "hint" } as Action,
  deal: { type: "deal" } as Action,
  cont: { type: "continue" } as Action,
  skip: { type: "skip" } as Action,
  restart: { type: "restart" } as Action,
};

const S1_DONE: Action[] = [A.sw, A.cont];
const S2_TO_TEST: Action[] = [A.predict(2), A.adv, A.why(1), A.adv];
const S2_DONE: Action[] = [...S2_TO_TEST, A.wire("minus"), A.wire("minus"), A.adv, A.rec(0), A.cont];
const S3_DONE: Action[] = [A.traceNext, A.traceNext, A.traceNext, A.traceNext, A.sw, A.sw, A.cont];
const S4_DONE: Action[] = [A.prof, A.prof, A.clip(GUIDED_CLIP), A.cont];
const TO_S5: Action[] = [...S1_DONE, ...S2_DONE, ...S3_DONE, ...S4_DONE];
const atS2 = () => run(startLesson(), S1_DONE);
const atS2Test = () => run(atS2(), S2_TO_TEST);
const atS3 = () => run(startLesson(), [...S1_DONE, ...S2_DONE]);
const atS4 = () => run(atS3(), S3_DONE);
const atS5 = (random = seq(0)) => run(startLesson(), TO_S5, random);
const fix = (s: Lesson): Action => A.clip(s.attempt!.clip);

describe("Screen 1: light the fort book", () => {
  it("Continue does nothing before the lamp has lit once", () => {
    const s = step(startLesson(), A.cont);
    expect(s.screen).toBe("s1");
    expect(screenDone(s)).toBe(false);
  });

  it("the first light latches Continue, and the rocker state carries into Screen 2", () => {
    const lit = step(startLesson(), A.sw);
    expect(lit.live).toBe(IL5["il5.s1.liveLit"]);
    expect(statusPill(lit)).toBe(IL5["il5.status.lampLit"]);
    const off = step(lit, A.sw);
    expect(off.live).toBe(IL5["il5.s1.liveOff"]);
    expect(screenDone(off)).toBe(true);
    expect(step(off, A.cont).lamp.switchClosed).toBe(false);
    expect(step(lit, A.cont).lamp.switchClosed).toBe(true);
    expect(step(lit, A.cont).live).toBe(IL5["il5.s2.entryLive"]);
  });
});

describe("Screen 2: predict, why, test, explain", () => {
  it("locks the wires and the switch until Test inside the lamp", () => {
    for (const s of [atS2(), run(atS2(), [A.predict(0), A.adv])]) {
      expect(controlsLive(s)).toBe(false);
      expect(run(s, [A.wire("plus"), A.wire("minus"), A.sw]).lamp).toEqual(s.lamp);
    }
  });

  it("never commits from a pick alone (radio arrow keys), and never skips Predict or Why", () => {
    let s = atS2();
    expect(canAdvance(s)).toBe(false);
    expect(step(s, A.adv).s2.step).toBe("predict");
    s = run(s, [A.predict(0), A.predict(1), A.predict(3)]);
    expect(s.s2).toMatchObject({ step: "predict", predict: 3 });
    expect(step(s, A.why(1)).s2.why).toBeNull();
    s = step(s, A.adv);
    expect(s.s2.step).toBe("why");
    expect(step(s, A.predict(0)).s2.predict).toBe(3);
    expect(step(s, A.adv).s2.step).toBe("why");
    s = run(s, [A.why(0), A.why(3)]);
    expect(s.s2).toMatchObject({ step: "why", why: 3 });
    s = step(s, A.adv);
    expect(s.s2.step).toBe("test");
    expect(controlsLive(s)).toBe(true);
    expect(step(s, A.adv).s2.step).toBe("test");
  });

  it.each(["plus", "minus"] as const)("one clean powered open and reconnect on the %s wire completes Observe", (wire) => {
    let s = step(atS2Test(), A.wire(wire));
    expect(isLit(s)).toBe(false);
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    expect(s.live).toContain("The lamp went dark.");
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeReconnect"]);
    expect(s2Observed(s.s2)).toBe(false);
    s = step(s, A.wire(wire));
    expect(isLit(s)).toBe(true);
    expect(s.live).toContain("reconnected. The lamp lit up again");
    expect(s.s2.observed).toEqual([wire]);
    expect(canAdvance(s)).toBe(true);
  });

  it("allows both wires, in any number of cycles", () => {
    const s = run(atS2Test(), [A.wire("plus"), A.wire("plus"), A.wire("minus"), A.wire("minus"), A.wire("plus"), A.wire("plus")]);
    expect(s.s2.observed).toEqual(["plus", "minus"]);
  });

  it("an open made while the switch is off never counts", () => {
    let s = run(atS2Test(), [A.sw, A.wire("minus")]);
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeSwitchOn"]);
    expect(s.live).toContain(IL5["il5.s2.test.nudgeSwitchOn"]);
    s = step(s, A.wire("minus"));
    expect(s2Observed(s.s2)).toBe(false);
    // Off, open, switch on, reconnect: the open was unpowered.
    s = run(atS2Test(), [A.sw, A.wire("plus"), A.sw, A.wire("plus")]);
    expect(isLit(s)).toBe(true);
    expect(s2Observed(s.s2)).toBe(false);
    expect(canAdvance(s)).toBe(false);
  });

  it("switching off mid-open and back on before reconnecting never counts", () => {
    const s = run(atS2Test(), [A.wire("minus"), A.sw, A.sw, A.wire("minus")]);
    expect(isLit(s)).toBe(true);
    expect(s2Observed(s.s2)).toBe(false);
    // Reconnecting while off, then switching on, is no powered reconnect either.
    expect(s2Observed(run(atS2Test(), [A.wire("minus"), A.sw, A.wire("minus"), A.sw]).s2)).toBe(false);
  });

  it("a reconnect that does not relight the lamp, or interleaved wires, never counts", () => {
    expect(s2Observed(run(atS2Test(), [A.wire("plus"), A.wire("minus"), A.wire("plus"), A.wire("minus")]).s2)).toBe(false);
    expect(s2Observed(run(atS2Test(), [A.wire("plus"), A.wire("minus"), A.wire("minus"), A.wire("plus")]).s2)).toBe(false);
  });

  it("a later clean cycle still counts after a voided one, with no penalty", () => {
    const s = run(atS2Test(), [A.wire("minus"), A.sw, A.sw, A.wire("minus"), A.wire("minus"), A.wire("minus")]);
    expect(s.s2.observed).toEqual(["minus"]);
  });

  it("keeps Compare, Professor Ohmie, Engineering depth and Continue behind the steps", () => {
    let s = atS2Test();
    expect(step(s, A.rec(0)).s2.reconcile).toBeNull();
    expect(depthUnlocked(s)).toBe(false);
    s = run(s, [A.wire("plus"), A.wire("plus"), A.adv]);
    expect(s.s2.step).toBe("explain");
    expect(s.live).toContain(IL5["il5.s2.studentDidNotHold"]);
    expect(depthUnlocked(s)).toBe(false);
    expect(step(s, A.cont).screen).toBe("s2");
    s = step(s, A.rec(1));
    expect(s.live).toContain(IL5["il5.s2.badgeCheck"]);
    expect(s.live).toContain(IL5["il5.s2.reconcile.explain"]);
    expect(depthUnlocked(s)).toBe(true);
    // One reconciliation: the first pick stays.
    expect(step(s, A.rec(0)).s2.reconcile).toBe(1);
    expect(step(s, A.cont).screen).toBe("s3");
  });

  it("gives one targeted line for each of the sixteen prediction and reason pairs", () => {
    const expected = (p: number, w: number) => {
      if (p === 2) return w === 1 ? "bothMatched" : w === 3 ? "outcomeUncertainWhy" : "outcomeOnly";
      if (p === 3) return w === 1 ? "uncertainWithReason" : "uncertainExplored";
      return w === 1 ? "reasonOnly" : "neitherMatched";
    };
    for (let p = 0; p < 4; p += 1) for (let w = 0; w < 4; w += 1) expect(s2FeedbackKey(p, w)).toBe(`il5.s2.fb.${expected(p, w)}`);
  });

  it("free experimentation after Observe keeps the result and reports the lamp truthfully", () => {
    let s = run(atS2Test(), [A.wire("plus"), A.wire("plus"), A.wire("plus"), A.wire("minus")]);
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    s = step(s, A.sw);
    expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
    expect(s.s2.observed).toEqual(["plus"]);
  });
});

describe("Screen 3: trace the loop and toggle the switch", () => {
  it("carries the rocker state from the lamp", () => {
    expect(atS3().loop.switchClosed).toBe(true);
    const off = run(startLesson(), [...S1_DONE, ...S2_DONE.slice(0, -1), A.sw, A.cont]);
    expect(off.screen).toBe("s3");
    expect(off.loop.switchClosed).toBe(false);
    expect(statusPill(off)).toBe(IL5["il5.status.openCircuit"]);
  });

  it("the trace alone never completes the screen", () => {
    const s = run(atS3(), [A.seg(0), A.seg(1), A.seg(2), A.seg(3)]);
    expect(s.s3.traced).toBe(4);
    expect(s.live).toContain(IL5["il5.s3.liveTraced"]);
    expect(s.live).toContain(IL5["il5.s3.nudgeSwitch"]);
    expect(s3Done(s.s3)).toBe(false);
    expect(step(s, A.cont).screen).toBe("s3");
    expect(depthUnlocked(s)).toBe(false);
  });

  it("the switch alone never completes the screen, and one toggle is not both states", () => {
    let s = step(atS3(), A.sw);
    expect(s.live).toBe(IL5["il5.s3.liveOpen"]);
    expect(s.s3).toMatchObject({ sawOpen: true, sawClosed: false });
    s = step(s, A.sw);
    expect(s.live).toContain(IL5["il5.s3.liveClosed"]);
    expect(s.live).toContain(IL5["il5.s3.nudgeTrace"]);
    expect(s3Done(s.s3)).toBe(false);
    expect(step(s, A.cont).screen).toBe("s3");
  });

  it("segments trace in loop order only, by segment or by the step button", () => {
    let s = run(atS3(), [A.seg(2), A.seg(1), A.seg(3)]);
    expect(s.s3.traced).toBe(0);
    s = run(s, [A.seg(0), A.seg(0), A.traceNext, A.seg(3), A.seg(2), A.traceNext, A.traceNext, A.seg(0)]);
    expect(s.s3.traced).toBe(4);
  });

  it("both jobs in either order open Continue and Engineering depth", () => {
    for (const actions of [S3_DONE.slice(0, -1), [A.sw, A.sw, A.traceNext, A.traceNext, A.traceNext, A.traceNext]]) {
      const s = run(atS3(), actions);
      expect(s3Done(s.s3)).toBe(true);
      expect(s.live).toContain(IL5["il5.s3.explain"]);
      expect(depthUnlocked(s)).toBe(true);
      expect(step(s, A.cont).screen).toBe("s4");
    }
  });
});

describe("Screen 4: worked trace, then one guided repair", () => {
  it("opens only the guided clip, with the switch on", () => {
    const s = atS4();
    expect(openClips(s.loop)).toEqual([GUIDED_CLIP]);
    expect(s.loop.switchClosed).toBe(true);
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
  });

  it("no repair is possible before Professor Ohmie's trace is finished", () => {
    for (const s of [atS4(), step(atS4(), A.prof)]) {
      expect(controlsLive(s)).toBe(false);
      const after = run(s, [A.clip(GUIDED_CLIP), A.sw, A.clip("lampIn")]);
      expect(after.loop).toEqual(s.loop);
      expect(after.s4.done).toBe(false);
      expect(step(after, A.cont).screen).toBe("s4");
    }
  });

  it("the automatic second step never starts the trace by itself", () => {
    expect(step(atS4(), A.profAuto).s4.traceStep).toBe(0);
    const s = run(atS4(), [A.prof, A.profAuto, A.profAuto, A.prof]);
    expect(s.s4.traceStep).toBe(2);
    expect(s.live).toContain(IL5["il5.s4.liveModelDone"]);
  });

  it("credits the repair only with the switch on and every clip closed", () => {
    let s = run(atS4(), [A.prof, A.prof, A.sw]);
    expect(s4Line(s)).toBe(IL5["il5.s4.wrongSwitch"]);
    s = step(s, A.clip(GUIDED_CLIP));
    expect(s.s4.done).toBe(false);
    expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
    s = step(s, A.sw);
    expect(s.s4.done).toBe(true);
    expect(s4Line(s)).toBe(IL5["il5.s4.successRestored"]);

    s = run(atS4(), [A.prof, A.prof, A.clip("batteryPlus")]);
    expect(s4Line(s)).toBe(IL5["il5.s4.wrongOtherClip"]);
    s = step(s, A.clip(GUIDED_CLIP));
    expect(s.s4.done).toBe(false);
    expect(step(s, A.cont).screen).toBe("s4");
    s = step(s, A.clip("batteryPlus"));
    expect(s.s4.done).toBe(true);
    expect(s4Line(s)).toBe(IL5["il5.s4.successRestored"]);
  });

  it("the sole guided repair gets the method line, and the bench locks once fixed", () => {
    const s = run(atS4(), [A.prof, A.prof, A.clip(GUIDED_CLIP)]);
    expect(s4Line(s)).toBe(IL5["il5.s4.success"]);
    expect(statusPill(s)).toBe(IL5["il5.status.closedCircuit"]);
    expect(run(s, [A.clip(GUIDED_CLIP), A.sw]).loop).toEqual(s.loop);
  });
});

describe("Screen 5: independent repair", () => {
  it("deals one loose clip that is never the guided one, with the switch on", () => {
    for (let i = 0; i < 5; i += 1) {
      const s = atS5(seq(i / 5 + 0.01));
      expect(openClips(s.loop)).toEqual([s.attempt!.clip]);
      expect(s.attempt!.clip).not.toBe(GUIDED_CLIP);
      expect(s.attempt!.clip).toBe(MASTERY_CLIPS[i]);
      expect(s.loop.switchClosed).toBe(true);
      expect(s.attempt).toMatchObject({ kind: "first", assisted: false, hintLevel: 0 });
    }
  });

  it("gives no cue before a hint is asked for: neutral lines, one pill for any gap, no hint", () => {
    let s = atS5();
    expect(s5Hint(s)).toBeNull();
    expect(s5View(s)).toMatchObject({ text: IL5["il5.s5.text"], line: IL5["il5.s5.neutralInitial"], solved: false });
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    const other = MASTERY_CLIPS.find((id) => id !== s.attempt!.clip)!;
    s = step(s, A.clip(other));
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    expect(s5View(s)!.line).toBe(IL5["il5.s5.neutralStillDark"]);
    // The live line echoes only the clip the learner just moved, never the dealt one.
    expect(s.live).not.toContain(IL5[`il5.clip.${s.attempt!.clip}`]);
    for (const text of [s5View(s)!.line, s5View(s)!.text, statusPill(s)]) expect(text).not.toMatch(/plus-side|minus-side|clip at/i);
  });

  it("an unaided repair of the first fault earns +30 and unaided mastery", () => {
    let s = atS5();
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(true);
    expect(s.best).toBe("unaided");
    expect(s5View(s)).toMatchObject({ line: IL5["il5.s5.solvedUnaided"], thisRun: IL5["il5.s5.xpUnaided"], best: null, dealLabel: IL5["il5.s5.practiceAnotherBtn"] });
    expect(s.live).toContain(IL5["il5.s5.bookRestoredLive"]);
    expect(statusPill(s)).toBe(IL5["il5.status.closedCircuit"]);
  });

  it("a repair needs the switch on and every clip closed", () => {
    let s = atS5();
    s = run(s, [A.sw, fix(s)]);
    expect(s.attempt!.solved).toBe(false);
    expect(s.result).toBeNull();
    s = step(s, A.clip("lampOut"));
    s = step(s, A.sw);
    expect(s.attempt!.solved).toBe(false);
    s = step(s, A.clip("lampOut"));
    expect(s.result?.outcome).toBe("unaided");
  });

  it("Show hint makes the attempt assisted for good: +25, never unaided", () => {
    let s = step(atS5(), A.hint);
    expect(s.attempt).toMatchObject({ assisted: true, hintLevel: 1 });
    expect(s5Hint(s)).toMatchObject({ level: 1, text: IL5["il5.s5.hint1"], region: null });
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "assisted", xp: 25, kind: "first" });
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s.best).toBe("assisted");
    expect(s5View(s)).toMatchObject({ line: IL5["il5.s5.solvedAssisted"], thisRun: IL5["il5.s5.xpAssisted"], dealLabel: IL5["il5.s5.tryFreshBtn"] });
  });

  it("help and the fix in one tick: whichever came first decides", () => {
    const s = atS5();
    expect(run(s, [A.hint, fix(s)]).result?.outcome).toBe("assisted");
    const solvedFirst = run(s, [fix(s), A.hint, A.hint]);
    expect(solvedFirst.result?.outcome).toBe("unaided");
    expect(solvedFirst.attempt).toMatchObject({ assisted: false, hintLevel: 0 });
  });

  it("More help follows the loop as it stands and never names one clip", () => {
    for (let i = 0; i < 5; i += 1) {
      let s = run(atS5(seq(i / 5 + 0.01)), [A.hint, A.hint, A.hint]);
      const clip = s.attempt!.clip;
      expect(s.attempt!.hintLevel).toBe(2);
      expect(s5Hint(s)).toMatchObject(isPlusSide(clip) ? { text: IL5["il5.s5.hint2Plus"], region: "plus" } : { text: IL5["il5.s5.hint2Minus"], region: "minus" });
      expect(s5Hint(s)!.text).not.toContain(IL5[`il5.clip.${clip}`]);
      s = step(s, A.clip(MASTERY_CLIPS.find((id) => id !== clip)!));
      expect(s5Hint(s)).toMatchObject({ text: IL5["il5.s5.hint2Both"], region: null });
      s = step(s, A.sw);
      expect(s5Hint(s)).toMatchObject({ text: IL5["il5.s5.hint2Switch"], region: null });
    }
  });

  it("locks the solved bench: later edits and hints change nothing", () => {
    let s = atS5();
    s = step(s, fix(s));
    const after = run(s, [fix(s), A.sw, A.hint, A.clip("lampOut"), A.skip]);
    expect(after).toEqual(s);
  });

  it("an assisted learner earns unaided mastery only on a fresh, unseen fault", () => {
    let s = step(atS5(), A.hint);
    const first = s.attempt!.clip;
    s = step(s, fix(s));
    s = step(s, A.deal);
    expect(s.attempt).toMatchObject({ kind: "fresh", viaDeal: true, assisted: false, hintLevel: 0, solved: false });
    expect(s.attempt!.clip).not.toBe(first);
    expect(s.result).toBeNull();
    expect(s.best).toBe("assisted");
    expect(s5View(s)!.text).toBe(IL5["il5.s5.replayTextFresh"]);
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "fresh" });
    expect(s.best).toBe("unaided");
  });

  it("an assisted fresh retry never lowers an unaided best, and says so", () => {
    let s = atS5();
    s = run(s, [fix(s), A.deal, A.hint]);
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "assisted", xp: 25, kind: "fresh" });
    expect(s.best).toBe("unaided");
    expect(s5View(s)!.best).toBe(IL5["il5.s5.bestUnaided"]);
  });

  it("Try a fresh fault is not offered, and does nothing, while the fault is unsolved", () => {
    const s = step(atS5(), A.hint);
    expect(step(s, A.deal)).toEqual(s);
    expect(step(s, A.restart)).toEqual(s);
  });

  it("every repeat after all five spots appeared is practice only, hinted or not, and keeps the earlier best", () => {
    // Five assisted solves exhaust the pool with a +25 best.
    let s = atS5(seq(0));
    for (let i = 0; i < 5; i += 1) {
      s = step(s, A.hint);
      s = step(s, fix(s));
      expect(s.result?.outcome).toBe("assisted");
      expect(s5View(s)!.dealLabel).toBe(i < 4 ? IL5["il5.s5.tryFreshBtn"] : IL5["il5.s5.practiceAnotherBtn"]);
      if (i < 4) s = step(s, A.deal, seq(0));
    }
    expect([...s.seen].sort()).toEqual([...MASTERY_CLIPS].sort());
    for (let i = 0; i < 4; i += 1) {
      const last = s.attempt!.clip;
      s = step(s, A.deal, seq(i / 4 + 0.01));
      expect(s.attempt!.kind).toBe("practice");
      expect(s.attempt!.clip).not.toBe(last);
      expect(s5View(s)!.text).toBe(IL5["il5.s5.replayTextPractice"]);
      if (i % 2) s = step(s, A.hint);
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(earnsUnaidedMastery(s)).toBe(false);
      expect(s.best).toBe("assisted");
      expect(s5View(s)).toMatchObject({
        line: i % 2 ? IL5["il5.s5.solvedPracticeAssisted"] : IL5["il5.s5.solvedPracticeNoHint"],
        thisRun: IL5["il5.s5.xpPracticeOnly"],
        best: IL5["il5.s5.bestAssisted"],
        dealLabel: IL5["il5.s5.practiceAnotherBtn"],
      });
    }
  });

  it("seen spots survive Replay from start: a remembered fault is never fresh again", () => {
    let s = atS5(seq(0));
    const seen: ClipId[] = [];
    for (let runNo = 0; runNo < 5; runNo += 1) {
      expect(s.attempt!.kind).toBe(runNo === 0 ? "first" : "fresh");
      expect(seen).not.toContain(s.attempt!.clip);
      seen.push(s.attempt!.clip);
      s = step(s, A.hint);
      s = step(s, fix(s));
      s = step(s, A.restart);
      expect(s).toMatchObject({ screen: "s1", hasLit: false, skipped: false, result: null, attempt: null, best: "assisted" });
      s = run(s, TO_S5, seq(0));
    }
    // Sixth and seventh runs: the pool is exhausted, so even an unhinted solve is practice and +25 stays.
    for (let runNo = 0; runNo < 2; runNo += 1) {
      expect(s.attempt!.kind).toBe("practice");
      expect(s.live).toContain(IL5["il5.s5.replayTextPractice"]);
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(s.best).toBe("assisted");
      expect(s5View(s)!.best).toBe(IL5["il5.s5.bestAssisted"]);
      s = run(step(s, A.restart), TO_S5, seq(0.5));
    }
  });

  it("a prior unaided +30 is kept through practice repeats and restarts", () => {
    let s = atS5(seq(0));
    s = step(s, fix(s));
    for (let i = 0; i < 6; i += 1) {
      s = step(s, A.deal, seq(0));
      s = step(s, A.hint);
      s = step(s, fix(s));
      expect(s.best).toBe("unaided");
    }
    expect(s.result?.outcome).toBe("practice");
    expect(s5View(s)!.best).toBe(IL5["il5.s5.bestUnaided"]);
    s = run(step(s, A.restart), TO_S5, seq(0));
    s = step(s, fix(s));
    expect(s.result?.outcome).toBe("practice");
    expect(s.best).toBe("unaided");
  });
});

describe("Skips, restarts and interruptions", () => {
  it("a run with any QA skip earns no XP, even with an unhinted repair", () => {
    for (const skipAt of [0, 1, 2, 3]) {
      const parts = [S1_DONE, S2_DONE, S3_DONE, S4_DONE];
      let s = startLesson();
      parts.forEach((actions, i) => {
        // After a skipped Screen 1 the lamp is still off, so the Screen 2 test switches it on first.
        s = i === skipAt ? step(s, A.skip, seq(0)) : run(s, i === 1 && skipAt === 0 ? [...S2_TO_TEST, A.sw, ...S2_DONE.slice(S2_TO_TEST.length)] : actions);
      });
      expect(s.screen).toBe("s5");
      expect(s.skipped).toBe(true);
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
      expect(earnsUnaidedMastery(s)).toBe(false);
      expect(s.best).toBeNull();
      expect(s5View(s)).toMatchObject({ text: IL5["il5.s5.skippedRecap"], thisRun: null, dealLabel: null });
      expect(step(s, A.deal)).toEqual(s);
    }
  });

  it("skipping Screen 5 shows the skipped recap with no XP and locks the bench", () => {
    let s = step(atS5(), A.skip);
    expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5View(s)).toMatchObject({ text: IL5["il5.s5.skippedRecap"], thisRun: null, solved: false, dealLabel: null });
    expect(controlsLive(s)).toBe(false);
    expect(run(s, [fix(s), A.hint, A.deal])).toEqual(s);
    expect(s.best).toBeNull();
    // Replay from start: the same unsolved fault comes back, reset, and the new run can earn credit.
    const clip = s.attempt!.clip;
    s = run(step(s, A.restart), TO_S5, seq(0.9));
    expect(s.attempt).toMatchObject({ clip, kind: "first", assisted: false, solved: false, touched: false });
    expect(openClips(s.loop)).toEqual([clip]);
    s = step(s, fix(s));
    expect(s.result?.outcome).toBe("unaided");
  });

  it("an assisted attempt stays assisted through a skip and a restart", () => {
    let s = run(atS5(), [A.hint, A.clip("lampOut"), A.skip, A.restart]);
    expect(s.attempt).toMatchObject({ assisted: true, solved: false });
    s = run(s, TO_S5, seq(0.9));
    expect(s.attempt).toMatchObject({ assisted: true, hintLevel: 1, touched: false });
    expect(openClips(s.loop)).toEqual([s.attempt!.clip]);
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "assisted", xp: 25, kind: "first" });
  });

  it("Replay from start exists only on a finished Screen 5 and resets the run, not the session", () => {
    for (const s of [startLesson(), atS2Test(), atS3(), atS4(), atS5()]) expect(step(s, A.restart)).toEqual(s);
    let s = atS5();
    s = step(s, fix(s));
    const again = step(s, A.restart);
    expect(again).toMatchObject({ screen: "s1", hasLit: false, lamp: { switchClosed: false }, seen: s.seen, deals: 1, best: "unaided" });
    expect(step(again, A.cont).screen).toBe("s1");
  });

  it("actions for another screen are ignored everywhere", () => {
    const all: Action[] = [A.wire("plus"), A.clip("lampIn"), A.predict(1), A.why(1), A.adv, A.rec(0), A.seg(0), A.traceNext, A.prof, A.profAuto, A.hint, A.deal, A.restart];
    expect(run(startLesson(), all)).toEqual(startLesson());
    const s3 = atS3();
    expect(run(s3, [A.wire("plus"), A.clip("lampIn"), A.predict(1), A.adv, A.rec(0), A.prof, A.hint, A.deal, A.restart])).toEqual(s3);
    expect(CLIP_IDS).toHaveLength(6);
  });
});
