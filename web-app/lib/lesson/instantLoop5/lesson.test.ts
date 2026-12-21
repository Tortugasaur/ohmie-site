// Instant Loop five screens: Leo's mastery rules and every "must never earn credit" case, on the pure model.
import { describe, expect, it } from "vitest";
import { IL5, type Il5Key } from "./contract";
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
  lampLit,
  openClips,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Observed,
  s2RetryText,
  s2StudentKey,
  s2TestPrompt,
  s3Done,
  s3Nudge,
  s4Bucket,
  s4Line,
  s4LineKey,
  s4LockLine,
  s4Prompt,
  s4PromptKey,
  s4Spoken,
  s5Hint,
  unseenMasteryClips,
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
  /** Started under reduced motion: static steps on the same clock. */
  prof: { type: "profTrace", instant: true } as Action,
  /** Animated trace: the press only starts it. */
  profAnim: { type: "profTrace" } as Action,
  profDone: { type: "profTraceDone" } as Action,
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
const S4_DONE: Action[] = [A.prof, A.profAuto, A.profDone, A.clip(GUIDED_CLIP), A.cont];
/** Screen 4 with the worked trace finished. */
const READY: Action[] = [A.prof, A.profAuto, A.profDone];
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

  it("one clean powered open and reconnect on the minus wire completes Test, with the darkening said once", () => {
    let s = step(atS2Test(), A.wire("minus"));
    expect(isLit(s)).toBe(false);
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeReconnect"]);
    expect(s.live).toBe(`${IL5["il5.s2.clipMinusAria"]} disconnected. ${IL5["il5.s2.test.nudgeReconnect"]}`);
    expect(s.live.match(/went dark/g)).toHaveLength(1);
    expect(s2Observed(s.s2)).toBe(false);
    expect(s2LockLine(s)).toBe(IL5["il5.s2.test.lockContinue"]);
    s = step(s, A.wire("minus"));
    expect(isLit(s)).toBe(true);
    expect(s.live).toContain("reconnected. The lamp lit up again");
    expect(s.s2.observed).toEqual(["minus"]);
    expect(s2Nudge(s)).toBeNull();
    expect(canAdvance(s)).toBe(true);
  });

  it("a plus-only test never opens Explain: the minus wire is what the prediction is about", () => {
    let s = run(atS2Test(), [A.wire("plus"), A.wire("plus")]);
    expect(s.s2.observed).toEqual(["plus"]);
    expect(s2Observed(s.s2)).toBe(false);
    expect(canAdvance(s)).toBe(false);
    expect(step(s, A.adv).s2.step).toBe("test");
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeTestMinus"]);
    expect(s.live).toContain(IL5["il5.s2.test.nudgeTestMinus"]);
    expect(s2LockLine(s)).toBe(IL5["il5.s2.test.lockContinue"]);
    // The plus observation is kept when the minus wire is then tested.
    s = run(s, [A.wire("minus"), A.wire("minus")]);
    expect(s.s2.observed).toEqual(["plus", "minus"]);
    expect(canAdvance(s)).toBe(true);
    expect(s2StudentKey(s.s2.observed)).toBe("il5.s2.studentDidNotHoldBoth");
    expect(step(s, A.adv).live).toContain(IL5["il5.s2.studentDidNotHoldBoth"]);
  });

  it("names what was tested in Student Ohmie's result line", () => {
    expect(s2StudentKey(["minus"])).toBe("il5.s2.studentDidNotHold");
    expect(s2StudentKey(["minus", "plus"])).toBe("il5.s2.studentDidNotHoldBoth");
    expect(s2StudentKey(["plus"])).toBe("il5.s2.studentDidNotHoldPlusOnly");
    const s = run(atS2Test(), [A.wire("minus"), A.wire("minus"), A.adv]);
    expect(s.live).toContain(IL5["il5.s2.studentDidNotHold"]);
    expect(s.live).not.toContain(IL5["il5.s2.studentDidNotHoldBoth"]);
  });

  it("gives the nudge that fits the lamp: both wires open, one left open, a clean open, switch off", () => {
    const both = run(atS2Test(), [A.wire("plus"), A.wire("minus")]);
    expect(s2Nudge(both)).toBe(IL5["il5.s2.test.nudgeReconnectBoth"]);
    expect(both.live).toContain(IL5["il5.s2.test.nudgeReconnectBoth"]);
    // One closed again, the other still open: no clean cycle is waiting, so the line asks for the remaining wire.
    for (const wire of ["plus", "minus"] as const) {
      const one = step(both, A.wire(wire));
      expect(s2Nudge(one)).toBe(IL5["il5.s2.test.nudgeReconnectRemaining"]);
      expect(one.live).toContain(IL5["il5.s2.test.nudgeReconnectRemaining"]);
    }
    // Both back on with nothing earned: the lock line and the prompt still ask for the minus wire.
    const closed = run(both, [A.wire("minus"), A.wire("plus")]);
    expect(isLit(closed)).toBe(true);
    expect(canAdvance(closed)).toBe(false);
    expect(s2LockLine(closed)).toBe(IL5["il5.s2.test.lockContinue"]);
    // A cycle voided by the switch leaves a wire open with no clean cycle waiting.
    const voided = run(atS2Test(), [A.wire("minus"), A.sw, A.sw]);
    expect(s2Nudge(voided)).toBe(IL5["il5.s2.test.nudgeReconnectRemaining"]);
    expect(s2Nudge(step(atS2Test(), A.wire("plus")))).toBe(IL5["il5.s2.test.nudgeReconnect"]);
    // Switch off before the minus test, wires on or off: switch on first.
    expect(s2Nudge(step(atS2Test(), A.sw))).toBe(IL5["il5.s2.test.nudgeSwitchOn"]);
    expect(s2Nudge(run(atS2Test(), [A.wire("plus"), A.wire("minus"), A.sw]))).toBe(IL5["il5.s2.test.nudgeSwitchOn"]);
    // Screen 1 left with the lamp switched off: Test opens with the switch-on line.
    const offEntry = run(startLesson(), [A.sw, A.sw, A.cont, ...S2_TO_TEST]);
    expect(offEntry.lamp.switchClosed).toBe(false);
    expect(s2Nudge(offEntry)).toBe(IL5["il5.s2.test.nudgeSwitchOn"]);
  });

  it("locks Next until every wire is back on, and keeps the earned test", () => {
    for (const extra of [[A.wire("minus")], [A.wire("plus")], [A.wire("plus"), A.wire("minus")], [A.wire("minus"), A.sw]]) {
      const s = run(atS2Test(), [A.wire("minus"), A.wire("minus"), ...extra]);
      expect(s.s2.observed).toEqual(["minus"]);
      expect(canAdvance(s)).toBe(false);
      expect(step(s, A.adv).s2.step).toBe("test");
      expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeReconnectBeforeNext"]);
      expect(s.live).toContain(IL5["il5.s2.test.nudgeReconnectBeforeNext"]);
      expect(s2LockLine(s)).toBe(IL5["il5.s2.test.lockReconnect"]);
    }
    // Nothing reconnects by itself: the learner closes the wire, then Next opens with the credit intact.
    let s = run(atS2Test(), [A.wire("minus"), A.wire("minus"), A.wire("plus")]);
    expect(s.lamp.wires.plus).toBe(false);
    s = step(s, A.wire("plus"));
    expect(s.s2.observed).toEqual(["minus", "plus"]);
    expect(canAdvance(s)).toBe(true);
    expect(step(s, A.adv).s2.step).toBe("explain");
  });

  it("locks Continue until every wire is back on before the lamp unfolds, and keeps the test credit", () => {
    let s = run(atS2Test(), [A.wire("minus"), A.wire("minus"), A.adv]);
    // Before the pick the lock line is still about the pick.
    s = step(s, A.wire("minus"));
    expect(s2Nudge(s)).toBeNull();
    expect(s2LockLine(s)).toBe(IL5["il5.s2.lockReconcile"]);
    s = step(s, A.rec(0));
    expect(depthUnlocked(s)).toBe(true);
    expect(screenDone(s)).toBe(false);
    expect(s2Nudge(s)).toBe(IL5["il5.s2.explain.nudgeReconnectBeforeUnfold"]);
    expect(s2LockLine(s)).toBe(IL5["il5.s2.explain.lockReconnectBeforeUnfold"]);
    const stuck = step(s, A.cont);
    expect(stuck.screen).toBe("s2");
    expect(stuck.lamp.wires.minus).toBe(false);
    // Opening the other wire too changes nothing about the lock; the credit stays.
    s = step(s, A.wire("plus"));
    expect(s.live).toContain(IL5["il5.s2.explain.nudgeReconnectBeforeUnfold"]);
    expect(step(s, A.cont).screen).toBe("s2");
    s = run(s, [A.wire("plus"), A.wire("minus")]);
    expect(s.s2.observed).toContain("minus");
    expect(s2Nudge(s)).toBeNull();
    expect(screenDone(s)).toBe(true);
    const s3 = step(s, A.cont);
    expect(s3.screen).toBe("s3");
    expect(openClips(s3.loop)).toEqual([]);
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
    s = run(s, [A.wire("minus"), A.wire("minus"), A.adv]);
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
    let s = run(atS2Test(), [A.wire("minus"), A.wire("minus"), A.wire("plus"), A.wire("minus")]);
    expect(statusPill(s)).toBe(IL5["il5.status.lampDarkSwitchOn"]);
    s = step(s, A.sw);
    expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
    expect(s.s2.observed).toEqual(["minus"]);
  });
});

describe("Copy v4 state predicates on Screens 1 to 3", () => {
  it("Screen 1 keeps its credit when the lamp is switched back off (the rail's words follow hasLit and the lamp)", () => {
    let s = startLesson();
    expect([s.hasLit, lampLit(s.lamp)]).toEqual([false, false]);
    s = step(s, A.sw);
    expect([s.hasLit, lampLit(s.lamp)]).toEqual([true, true]);
    s = step(s, A.sw);
    expect([s.hasLit, lampLit(s.lamp), screenDone(s)]).toEqual([true, false, true]);
    expect(s.live).toBe(IL5["il5.s1.liveOff"]);
    expect(step(s, A.cont).screen).toBe("s2");
  });

  it("Screen 2 Test asks for the switch first only while the lamp is off and the test is not done", () => {
    const off = run(startLesson(), [A.sw, A.sw, A.cont, ...S2_TO_TEST]);
    expect(off.lamp.switchClosed).toBe(false);
    expect(s2TestPrompt(off)).toBe(IL5["il5.s2.test.promptSwitchOn"]);
    const on = step(off, A.sw);
    expect(s2TestPrompt(on)).toBe(IL5["il5.s2.test.prompt"]);
    // Switched off again before the test: the switch comes first again.
    expect(s2TestPrompt(step(on, A.sw))).toBe(IL5["il5.s2.test.promptSwitchOn"]);
    // Once the minus-side wire is tested, the chip is the done test, switch on or off.
    const tested = run(on, [A.wire("minus"), A.wire("minus")]);
    expect(s2Observed(tested.s2)).toBe(true);
    expect(s2TestPrompt(tested)).toBe(IL5["il5.s2.test.prompt"]);
    expect(s2TestPrompt(step(tested, A.sw))).toBe(IL5["il5.s2.test.prompt"]);
    // The normal entry (switch on) never shows the switch chip.
    expect(s2TestPrompt(atS2Test())).toBe(IL5["il5.s2.test.prompt"]);
  });

  it("Screen 2 Test: an attempt that cannot count is answered with the test instruction as a nudge", () => {
    const test = atS2Test();
    expect(s2RetryText(test)).toBeNull();
    // (a) Minus opened, plus opened, minus closed, plus closed: the lamp relights with no credit.
    let s = run(test, [A.wire("minus"), A.wire("plus"), A.wire("minus")]);
    expect(s2RetryText(s)).toBeNull();
    s = step(s, A.wire("plus"));
    expect([lampLit(s.lamp), s2Observed(s.s2), canAdvance(s)]).toEqual([true, false, false]);
    expect(s2Nudge(s)).toBeNull();
    expect(s2RetryText(s)).toBe(IL5["il5.s2.test.text"]);
    expect(s.live.endsWith(` ${IL5["il5.s2.test.text"]}`)).toBe(true);
    // (b) Minus opened, switch off, switch on, minus closed: relit, no credit.
    s = run(test, [A.wire("minus"), A.sw, A.sw]);
    expect(s2RetryText(s)).toBeNull();
    s = step(s, A.wire("minus"));
    expect([lampLit(s.lamp), s2Observed(s.s2)]).toEqual([true, false]);
    expect(s2RetryText(s)).toBe(IL5["il5.s2.test.text"]);
    // Wires moved in the dark, relit by the switch.
    s = run(test, [A.sw, A.wire("minus"), A.wire("minus")]);
    expect(s2RetryText(s)).toBeNull();
    s = step(s, A.sw);
    expect([lampLit(s.lamp), s2Observed(s.s2)]).toEqual([true, false]);
    expect(s2RetryText(s)).toBe(IL5["il5.s2.test.text"]);
    expect(s.live).toBe(`${IL5["il5.status.lampLit"]}. ${IL5["il5.s2.test.text"]}`);
    // The next clean cycle clears the nudge and earns the credit, with no penalty.
    s = step(s, A.wire("minus"));
    expect(s2RetryText(s)).toBeNull();
    s = step(s, A.wire("minus"));
    expect([s2Observed(s.s2), s2RetryText(s), canAdvance(s)]).toEqual([true, null, true]);
  });

  it("Screen 2 Test: no retry nudge for a plain switch-on, a clean cycle, or once the minus wire has its credit", () => {
    const off = run(startLesson(), [A.sw, A.sw, A.cont, ...S2_TO_TEST]);
    expect(s2RetryText(step(off, A.sw))).toBeNull();
    expect(s2RetryText(run(off, [A.sw, A.sw, A.sw]))).toBeNull();
    const test = atS2Test();
    // A clean plus-only cycle has its own line (test the minus wire next), not the retry nudge.
    let s = run(test, [A.wire("plus"), A.wire("plus")]);
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeTestMinus"]);
    expect(s2RetryText(s)).toBeNull();
    // After the plus credit, a voided minus attempt keeps that one line (never two nudges).
    s = run(s, [A.wire("minus"), A.sw, A.sw, A.wire("minus")]);
    expect(s.s2.retry).toBe(true);
    expect(s2Nudge(s)).toBe(IL5["il5.s2.test.nudgeTestMinus"]);
    expect(s2RetryText(s)).toBeNull();
    // With the minus credit, voided attempts say nothing more.
    s = run(test, [A.wire("minus"), A.wire("minus"), A.wire("minus"), A.wire("plus"), A.wire("minus"), A.wire("plus")]);
    expect([s2Observed(s.s2), s.s2.retry, s2RetryText(s), s2Nudge(s)]).toEqual([true, false, null, null]);
    // Never while the lamp is dark, and never on Explain.
    for (const actions of [[A.wire("minus")], [A.sw], [A.wire("minus"), A.wire("plus")], [A.sw, A.wire("plus")]]) expect(s2RetryText(run(test, actions))).toBeNull();
    const explain = run(test, [A.wire("minus"), A.wire("minus"), A.adv, A.wire("minus"), A.wire("plus"), A.wire("minus"), A.wire("plus")]);
    expect([explain.s2.step, explain.s2.retry, s2RetryText(explain)]).toEqual(["explain", false, null]);
  });

  it("Screen 3 names the switch state still missing once the path is traced, for either starting position", () => {
    const traced: Action[] = [A.traceNext, A.traceNext, A.traceNext, A.traceNext];
    // Arrived with the switch on: nothing seen yet, then off (open seen), then on (done).
    let s = run(atS3(), traced);
    expect(s.loop.switchClosed).toBe(true);
    expect(s3Nudge(s.s3)).toBe(IL5["il5.s3.nudgeSwitch"]);
    expect(s.live.endsWith(` ${IL5["il5.s3.nudgeSwitch"]}`)).toBe(true);
    s = step(s, A.sw);
    expect(s3Nudge(s.s3)).toBe(IL5["il5.s3.nudgeSwitchClose"]);
    s = step(s, A.sw);
    expect([s3Nudge(s.s3), s3Done(s.s3)]).toEqual([null, true]);
    // Arrived with the switch off: on first (closed seen), then off.
    s = run(run(startLesson(), [A.sw, A.cont, ...S2_TO_TEST, A.wire("minus"), A.wire("minus"), A.adv, A.rec(0), A.sw, A.cont]), traced);
    expect(s.loop.switchClosed).toBe(false);
    expect(s3Nudge(s.s3)).toBe(IL5["il5.s3.nudgeSwitch"]);
    s = step(s, A.sw);
    expect(s3Nudge(s.s3)).toBe(IL5["il5.s3.nudgeSwitchOpen"]);
    s = step(s, A.sw);
    expect([s3Nudge(s.s3), s3Done(s.s3)]).toEqual([null, true]);
    // One switch state seen before the trace ends: the trace's last segment speaks the matching line.
    s = run(atS3(), [A.sw, ...traced]);
    expect(s.live.endsWith(` ${IL5["il5.s3.nudgeSwitchClose"]}`)).toBe(true);
    // The switch job done first keeps the trace nudge.
    expect(s3Nudge(run(atS3(), [A.sw, A.sw]).s3)).toBe(IL5["il5.s3.nudgeTrace"]);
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
    for (const s of [atS4(), step(atS4(), A.prof), step(atS4(), A.profAnim), run(atS4(), [A.profAnim, A.profAuto]), run(atS4(), [A.prof, A.profAuto])]) {
      expect(controlsLive(s)).toBe(false);
      const after = run(s, [A.clip(GUIDED_CLIP), A.sw, A.clip("lampIn")]);
      expect(after.loop).toEqual(s.loop);
      expect(after.s4.done).toBe(false);
      expect(step(after, A.cont).screen).toBe("s4");
    }
  });

  it("the worked trace cannot be rushed: extra presses do nothing and the repair waits for step 2 to end", () => {
    // Double and triple presses in one tick, with motion or with static steps: still on step 1, bench locked.
    for (const press of [A.profAnim, A.prof]) {
      let s = run(atS4(), [press, press, A.prof, A.profAnim, A.clip(GUIDED_CLIP)]);
      expect(s.s4).toMatchObject({ traceStep: 1, instant: press === A.prof, demoDone: false, done: false });
      expect(openClips(s.loop)).toEqual([GUIDED_CLIP]);
      expect(controlsLive(s)).toBe(false);
      // The end-of-step-2 signal means nothing before step 2.
      expect(step(s, A.profDone)).toEqual(s);
      s = step(s, A.profAuto);
      expect(s.s4).toMatchObject({ traceStep: 2, demoDone: false });
      expect(s.live).toBe(`${IL5["il5.s4.step2Label"]}.`);
      // Step 2 is running: presses, clips and the switch are all ignored.
      expect(run(s, [A.profAnim, A.prof, A.profAuto, A.clip(GUIDED_CLIP), A.sw, A.cont])).toEqual(s);
      expect(s4Line(s)).toBeNull();
      s = step(s, A.profDone);
      expect(s.s4.demoDone).toBe(true);
      // The demo ends with what Professor Ohmie found and the one live action, said once.
      expect(s.live).toBe(`${IL5["il5.s4.liveModelDone"]} ${IL5["il5.s4.prompt"]}`);
      expect(s.live).not.toContain(IL5["il5.s4.textRepair"]);
      expect(controlsLive(s)).toBe(true);
      expect(step(s, A.profDone)).toEqual(s);
      s = step(s, A.clip(GUIDED_CLIP));
      expect(s.s4.done).toBe(true);
      expect(s4Line(s)).toBe(IL5["il5.s4.success"]);
    }
  });

  it("the presentation chosen at the start (static or animated) holds for the whole demo", () => {
    // A later press with the other motion setting neither restarts the trace nor changes its presentation.
    expect(run(atS4(), [A.prof, A.profAnim]).s4).toMatchObject({ traceStep: 1, instant: true });
    expect(run(atS4(), [A.profAnim, A.prof]).s4).toMatchObject({ traceStep: 1, instant: false });
    expect(run(atS4(), [A.prof, A.profAuto, A.profAnim, A.profDone]).s4).toMatchObject({ traceStep: 2, instant: true, demoDone: true });
  });

  it("the automatic second step never starts the trace by itself", () => {
    expect(step(atS4(), A.profAuto).s4.traceStep).toBe(0);
    expect(step(atS4(), A.profDone).s4).toEqual(atS4().s4);
    const s = run(atS4(), [A.prof, A.profAuto, A.profAuto, A.prof]);
    expect(s.s4).toMatchObject({ traceStep: 2, demoDone: false });
  });

  it("credits the repair only with the switch on and every clip closed", () => {
    let s = run(atS4(), [...READY, A.sw]);
    expect(s4Line(s)).toBe(IL5["il5.s4.wrongSwitch"]);
    s = step(s, A.clip(GUIDED_CLIP));
    expect(s.s4.done).toBe(false);
    expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
    s = step(s, A.sw);
    expect(s.s4.done).toBe(true);
    expect(s4Line(s)).toBe(IL5["il5.s4.successRestored"]);

    s = run(atS4(), [...READY, A.clip("batteryPlus")]);
    expect(s4Line(s)).toBe(IL5["il5.s4.wrongOtherClip"]);
    s = step(s, A.clip(GUIDED_CLIP));
    expect(s.s4.done).toBe(false);
    expect(step(s, A.cont).screen).toBe("s4");
    s = step(s, A.clip("batteryPlus"));
    expect(s.s4.done).toBe(true);
    expect(s4Line(s)).toBe(IL5["il5.s4.successRestored"]);
  });

  it("Astra's hold: battery plus opened, switch off, return repaired, switch on reads true at every step", () => {
    const ready = run(atS4(), READY);
    const expectState = (s: Lesson, bucket: string, prompt: Il5Key, line: Il5Key | null, spoken: string) => {
      expect(s4Bucket(s.loop), spoken).toBe(bucket);
      expect(s4Prompt(s), spoken).toBe(IL5[prompt]);
      expect(s4Line(s), spoken).toBe(line ? IL5[line] : null);
      expect(s.live, spoken).toBe(spoken);
      expect(s.s4.done).toBe(false);
      expect(s4LockLine(s)).toBe(IL5["il5.s4.lockCloseCircuit"]);
      expect(step(s, A.cont).screen).toBe("s4");
    };
    const said = (name: ClipId, on: boolean) => IL5[on ? "il5.clip.stateClosed" : "il5.clip.stateOpen"].replace("{name}", IL5[`il5.clip.${name}`]);
    // 1 Battery plus opened: the return clip and one more are open.
    let s = step(ready, A.clip("batteryPlus"));
    expectState(s, "returnAndOthers", "il5.s4.promptCloseAllClips", "il5.s4.wrongOtherClip", `${said("batteryPlus", false)} ${IL5["il5.s4.wrongOtherClip"]}`);
    // 2 Switch off: three breaks. Nothing says "leave the switch on", nothing promises one clip closes the loop.
    s = step(s, A.sw);
    expectState(s, "switchReturnAndOthers", "il5.s4.promptSwitchAndAllClips", "il5.s4.wrongSwitchAndMultipleClips", `${IL5["il5.status.lampOff"]}. ${IL5["il5.s4.wrongSwitchAndMultipleClips"]}`);
    // 3 Return clip repaired with the switch still off and battery plus still open.
    s = step(s, A.clip(GUIDED_CLIP));
    expectState(s, "switchAndOthers", "il5.s4.promptSwitchAndAllClips", "il5.s4.wrongSwitchAndOtherClip", `${said(GUIDED_CLIP, true)} ${IL5["il5.s4.wrongSwitchAndOtherClip"]}`);
    // 4 Switch on: the only break is battery plus. No instruction asks for the return clip again.
    s = step(s, A.sw);
    expectState(s, "othersOnly", "il5.s4.promptCloseLoop", "il5.s4.wrongOtherClipAfterFix", `${IL5["il5.status.lampDarkSwitchOn"]}. ${IL5["il5.s4.wrongOtherClipAfterFix"]}`);
    for (const text of [s4Prompt(s), s4Line(s)!, s.live]) expect(text).not.toContain("return clip.");
    // 5 The correct final repair is the only thing that lights the lamp.
    s = step(s, A.clip("batteryPlus"));
    expect(s.s4.done).toBe(true);
    expect(s4Prompt(s)).toBe(IL5["il5.s4.promptSolved"]);
    expect(s.live).toBe(`${said("batteryPlus", true)} ${IL5["il5.s4.successRestored"]}`);
    expect(step(s, A.cont).screen).toBe("s5");
    // The switch-only case: everything connected, switch off.
    s = run(ready, [A.clip(GUIDED_CLIP)]);
    expect(s.s4.done).toBe(true);
    s = run(ready, [A.sw, A.clip(GUIDED_CLIP)]);
    expectState(s, "switchOnly", "il5.s4.promptSwitchOn", "il5.s4.wrongSwitchAfterFix", `${said(GUIDED_CLIP, true)} ${IL5["il5.s4.wrongSwitchAfterFix"]}`);
    // Back at the starting fault after a detour: the chip is spoken, so the spoken and visible words agree.
    s = run(ready, [A.clip("lampIn"), A.clip("lampIn")]);
    expectState(s, "returnOnly", "il5.s4.prompt", null, `${said("lampIn", true)} ${IL5["il5.s4.prompt"]}`);
  });

  it("all 128 configurations: one bucket each, with prompt, line, lock, spoken words and Continue that agree with the loop", () => {
    const ready = run(atS4(), READY);
    const TABLE: Record<string, { prompt: Il5Key; line: Il5Key | null; count: number }> = {
      solved: { prompt: "il5.s4.promptSolved", line: "il5.s4.success", count: 1 },
      returnOnly: { prompt: "il5.s4.prompt", line: null, count: 1 },
      returnAndOthers: { prompt: "il5.s4.promptCloseAllClips", line: "il5.s4.wrongOtherClip", count: 31 },
      othersOnly: { prompt: "il5.s4.promptCloseLoop", line: "il5.s4.wrongOtherClipAfterFix", count: 31 },
      switchAndReturn: { prompt: "il5.s4.promptSwitchAndReturn", line: "il5.s4.wrongSwitch", count: 1 },
      switchReturnAndOthers: { prompt: "il5.s4.promptSwitchAndAllClips", line: "il5.s4.wrongSwitchAndMultipleClips", count: 31 },
      switchOnly: { prompt: "il5.s4.promptSwitchOn", line: "il5.s4.wrongSwitchAfterFix", count: 1 },
      switchAndOthers: { prompt: "il5.s4.promptSwitchAndAllClips", line: "il5.s4.wrongSwitchAndOtherClip", count: 31 },
    };
    const counts: Record<string, number> = {};
    for (let mask = 0; mask < 128; mask += 1) {
      const loop = { switchClosed: (mask & 64) === 0, clips: Object.fromEntries(CLIP_IDS.map((id, i) => [id, (mask & (1 << i)) === 0])) as Record<ClipId, boolean> };
      const open = openClips(loop);
      const guidedOn = loop.clips[GUIDED_CLIP];
      const others = open.filter((id) => id !== GUIDED_CLIP).length;
      // The bucket, derived here independently of the model.
      const bucket = loop.switchClosed
        ? open.length === 0
          ? "solved"
          : !guidedOn
            ? others === 0
              ? "returnOnly"
              : "returnAndOthers"
            : "othersOnly"
        : !guidedOn
          ? others === 0
            ? "switchAndReturn"
            : "switchReturnAndOthers"
          : open.length === 0
            ? "switchOnly"
            : "switchAndOthers";
      counts[bucket] = (counts[bucket] ?? 0) + 1;
      const where = `mask ${mask} ${bucket}`;
      const lit = loop.switchClosed && open.length === 0;
      const s: Lesson = { ...ready, loop, s4: { ...ready.s4, done: lit } };
      const row = TABLE[bucket];
      expect(s4Bucket(loop), where).toBe(bucket);
      expect(s4PromptKey(s), where).toBe(row.prompt);
      expect(s4LineKey(s), where).toBe(row.line);
      expect(s4LineKey({ ...s, s4: { ...s.s4, detour: true } }), where).toBe(lit ? "il5.s4.successRestored" : row.line);
      expect(s4Spoken(s), where).toBe(IL5[row.line ?? row.prompt]);
      expect(s4LockLine(s), where).toBe(IL5["il5.s4.lockCloseCircuit"]);
      expect(screenDone(s), where).toBe(lit);
      expect(isLit(s), where).toBe(lit);
      // The words against the loop: what each instruction asks for is really missing, and nothing missing is left out.
      const words = `${IL5[row.prompt]} ${row.line ? IL5[row.line] : ""}`;
      const asksSwitch = /switch (back )?on|Switch on|Flip the switch on/.test(words);
      const saysSwitchIsOn = /Leave the switch on|Keep the switch on/.test(words);
      const asksEvery = /every open clip/.test(words);
      const saysReturnConnected = /return clip is connected/.test(words);
      const asksReturn = /reconnect the (loose )?(bulb )?return clip|including the bulb return clip/i.test(words);
      if (!lit) {
        expect(asksSwitch, where).toBe(!loop.switchClosed);
        expect(saysSwitchIsOn, where).toBe(false);
        expect(asksEvery, where).toBe(others > 0);
        expect(saysReturnConnected, where).toBe(guidedOn && (others > 0 || !loop.switchClosed));
        expect(asksReturn, where).toBe(!guidedOn);
        if (others > 0 || !loop.switchClosed) expect(words, where).not.toBe(`${IL5["il5.s4.prompt"]} `);
      } else {
        expect(words, where).not.toMatch(/[Rr]econnect|Switch on|Flip/);
      }
      // Reached by real actions from the starting fault, the spoken line ends with the same guidance.
      const actions: Action[] = [];
      if (!loop.switchClosed) actions.push(A.sw);
      for (const id of CLIP_IDS) if (loop.clips[id] !== ready.loop.clips[id]) actions.push(A.clip(id));
      // The guided clip last, so no path passes through the solved (locked) state on the way.
      actions.sort((x, y) => Number(x.type === "toggleClip" && x.clip === GUIDED_CLIP) - Number(y.type === "toggleClip" && y.clip === GUIDED_CLIP));
      if (actions.length > 0) {
        const walked = run(ready, actions);
        expect(walked.loop, where).toEqual(loop);
        expect(walked.s4.done, where).toBe(lit);
        const line = s4Line(walked);
        expect(walked.live.endsWith(` ${line ?? s4Prompt(walked)}`), where).toBe(true);
        expect(controlsLive(walked), where).toBe(!lit);
        expect(step(walked, A.cont).screen, where).toBe(lit ? "s5" : "s4");
      }
    }
    expect(counts).toEqual(Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [k, v.count])));
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(128);
  });

  it("before the trace ends the lock line asks for the trace; after it, only for the circuit", () => {
    for (const s of [atS4(), step(atS4(), A.prof), run(atS4(), [A.prof, A.profAuto])]) expect(s4LockLine(s)).toBe(IL5["il5.s4.lockContinue"]);
    expect(s4LockLine(run(atS4(), READY))).toBe(IL5["il5.s4.lockCloseCircuit"]);
    // The historical worked-example paragraph never tells the learner to do anything.
    expect(IL5["il5.s4.textRepair"]).not.toMatch(/\b(reconnect|close|flip|turn|switch on)\b/i);
  });

  it("the sole guided repair gets the method line, and the bench locks once fixed", () => {
    const s = run(atS4(), [...READY, A.clip(GUIDED_CLIP)]);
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

  it("after unaided mastery every further fault is practice: no second +30, no +25, no fresh-fault promise", () => {
    let s = atS5(seq(0));
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "first" });
    expect(unseenMasteryClips(s.seen)).toHaveLength(4);
    for (let i = 0; i < 6; i += 1) {
      const last = s.attempt!.clip;
      s = step(s, A.deal, seq(i / 6 + 0.01));
      expect(s.attempt).toMatchObject({ kind: "practice", viaDeal: true, assisted: false, solved: false });
      expect(s.attempt!.clip).not.toBe(last);
      expect(s.attempt!.clip).not.toBe(GUIDED_CLIP);
      // It never claims every spot has appeared: unseen spots remain.
      expect(s5View(s)!.text).toBe(IL5["il5.s5.replayTextPracticeMastered"]);
      expect(s.live).toContain(IL5["il5.s5.replayTextPracticeMastered"]);
      const hinted = i % 2 === 1;
      if (hinted) s = step(s, A.hint);
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(earnsUnaidedMastery(s)).toBe(false);
      expect(s.best).toBe("unaided");
      expect(s5View(s)).toMatchObject({
        line: hinted ? IL5["il5.s5.solvedPracticeMasteredAssisted"] : IL5["il5.s5.solvedPracticeMasteredNoHint"],
        thisRun: IL5["il5.s5.xpPracticeMastered"],
        best: IL5["il5.s5.bestUnaided"],
        dealLabel: IL5["il5.s5.practiceAnotherBtn"],
      });
      expect(s.live).not.toContain("+30 XP · Unaided mastery");
      expect(s.live).not.toContain(IL5["il5.s5.xpAssisted"]);
    }
    // The same through Replay from start.
    s = run(step(s, A.restart), TO_S5, seq(0));
    expect(s.attempt!.kind).toBe("practice");
    expect(s.live).toContain(IL5["il5.s5.replayTextPracticeMastered"]);
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(s5View(s)!.thisRun).toBe(IL5["il5.s5.xpPracticeMastered"]);
  });

  it("an assisted upgrade to unaided needs an unseen spot, and happens once", () => {
    let s = step(atS5(seq(0)), A.hint);
    s = step(s, fix(s));
    s = step(s, A.deal, seq(0));
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "fresh" });
    s = step(s, A.deal, seq(0));
    expect(s.attempt!.kind).toBe("practice");
    s = step(s, fix(s));
    expect(s.result?.xp).toBe(0);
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
      // The fifth assisted solve promises no fresh fault: none is left.
      expect(s5View(s)!.line).toBe(i < 4 ? IL5["il5.s5.solvedAssisted"] : IL5["il5.s5.solvedAssistedExhausted"]);
      expect(s.live).toContain(i < 4 ? IL5["il5.s5.solvedAssisted"] : IL5["il5.s5.solvedAssistedExhausted"]);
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
      expect(s.result?.outcome).toBe("practice");
    }
    expect(s5View(s)!.best).toBe(IL5["il5.s5.bestUnaided"]);
    s = run(step(s, A.restart), TO_S5, seq(0));
    s = step(s, fix(s));
    expect(s.result?.outcome).toBe("practice");
    expect(s.best).toBe("unaided");
  });
});

describe("Screen 5 copy v5: one neutral goal, conditional hints, hint changes spoken only after opt-in", () => {
  type Kind = "first" | "fresh" | "practice" | "practiceMastered" | "replay" | "skippedRun";
  const DEALT: ClipId = "batteryPlus";
  /** A Screen 5 attempt of each kind, dealt on battery plus (random 0), unsolved and untouched. */
  const enter = (kind: Kind): Lesson => {
    let s = atS5(seq(0));
    if (kind === "fresh") {
      // An assisted solve, then Try a fresh fault.
      s = run(s, [A.hint, fix(s)]);
      s = step(s, A.deal, seq(0));
    } else if (kind === "practice") {
      // All five spots used up with hints, then Practice another fault.
      for (let i = 0; i < 5; i += 1) {
        s = run(s, [A.hint, fix(s)]);
        s = step(s, A.deal, seq(0));
      }
    } else if (kind === "practiceMastered") {
      s = step(s, fix(s));
      s = step(s, A.deal, seq(0));
    } else if (kind === "replay") {
      // An assisted solve, Replay from start, and the whole lesson again.
      s = run(s, [A.hint, fix(s), A.restart]);
      s = run(s, TO_S5, seq(0));
    } else if (kind === "skippedRun") {
      s = run(startLesson(), [A.skip, A.skip, A.skip, A.skip], seq(0));
    }
    // Move the fault to battery plus so every kind walks the same 128 states.
    const dealt = s.attempt!.clip;
    return dealt === DEALT ? s : { ...s, attempt: { ...s.attempt!, clip: DEALT }, loop: { ...s.loop, clips: { ...s.loop.clips, [dealt]: true, [DEALT]: false } } };
  };
  const ENTRY_TEXT: Record<Kind, Il5Key> = {
    first: "il5.s5.text",
    fresh: "il5.s5.replayTextFresh",
    practice: "il5.s5.replayTextPractice",
    practiceMastered: "il5.s5.replayTextPracticeMastered",
    replay: "il5.s5.text",
    skippedRun: "il5.s5.text",
  };
  /** The hint the predicates give for a loop, written from the circuit and not from s5Hint. */
  const expectedHint = (level: 0 | 1 | 2, sw: boolean, open: ClipId[]): { key: Il5Key; region: "plus" | "minus" | null } | null => {
    if (level === 0) return null;
    if (level === 1) return { key: "il5.s5.hint1", region: null };
    if (!sw) return { key: "il5.s5.hint2Switch", region: null };
    if (open.length >= 2) return { key: "il5.s5.hint2Both", region: null };
    return ["batteryPlus", "lampIn"].includes(open[0]) ? { key: "il5.s5.hint2Plus", region: "plus" } : { key: "il5.s5.hint2Minus", region: "minus" };
  };
  const CONTROLS = [DEALT, ...CLIP_IDS.filter((id) => id !== DEALT), "switch"] as const;
  const HINT_KEYS: Il5Key[] = ["il5.s5.hint1", "il5.s5.hint2Switch", "il5.s5.hint2Both", "il5.s5.hint2Plus", "il5.s5.hint2Minus"];
  const CLIP_WORDS = CLIP_IDS.map((id) => IL5[`il5.clip.${id}` as Il5Key]);

  it("installs the four updated Screen 5 lines", () => {
    expect(IL5["il5.s5.entryLive"]).toBe("Independent check. Another fort lamp is dark. Trace the loop and restore light to the book.");
    expect(IL5["il5.s5.prompt"]).toBe("Trace the loop and restore the light.");
    expect(IL5["il5.s5.hint1"]).toBe("Hint 1: Confirm the switch is on. If the lamp stays dark, trace both wires from the battery to the bulb and back.");
    expect(IL5["il5.s5.hint2Switch"]).toBe("Hint 2: Close the switch first. If the lamp stays dark, check every clip around the loop for a loose connection.");
    // The goal, the entry line and the observation lines never say a clip is loose, so they are true with every clip on.
    for (const key of ["il5.s5.prompt", "il5.s5.entryLive", "il5.s5.neutralInitial", "il5.s5.neutralStillDark"] as Il5Key[]) expect(IL5[key]).not.toMatch(/loose/i);
  });

  it("all 128 states, every kind of attempt and every hint level: pill, entry text, observation, hint, band and spoken line follow the loop", () => {
    let visited = 0;
    for (const kind of ["first", "fresh", "practice", "practiceMastered", "replay", "skippedRun"] as Kind[]) {
      for (const level of [0, 1, 2] as const) {
        let s = enter(kind);
        expect(s.attempt).toMatchObject({ clip: DEALT, solved: false, hintLevel: 0, assisted: false });
        expect(s5View(s)).toMatchObject({ text: IL5[ENTRY_TEXT[kind]], line: IL5["il5.s5.neutralInitial"], solved: false });
        for (let i = 0; i < level; i += 1) s = step(s, A.hint);
        const seen = new Set<number>();
        const counts: Record<string, number> = {};
        // A Gray-code walk from "only the dealt clip open, switch on" through all 127 unsolved states, ending solved.
        for (let k = 1; k <= 128; k += 1) {
          const g = (k % 128) ^ ((k % 128) >> 1);
          if (k > 1) {
            const prev = (k - 1) ^ ((k - 1) >> 1);
            const control = CONTROLS[Math.log2(g ^ prev)];
            const before = s;
            s = step(s, control === "switch" ? A.sw : A.clip(control));
            const sw = (g & 64) === 0;
            const open = CLIP_IDS.filter((id) => g & (1 << CONTROLS.indexOf(id)));
            if (g !== 0) {
              const said = control === "switch" ? `${statusPill(s)}.` : IL5[s.loop.clips[control] ? "il5.clip.stateClosed" : "il5.clip.stateOpen"].replace("{name}", IL5[`il5.clip.${control}` as Il5Key]);
              const was = expectedHint(level, before.loop.switchClosed, openClips(before.loop));
              const now = expectedHint(level, sw, open);
              const synced = now && was && now.key !== was.key ? ` ${IL5[now.key]}` : "";
              // Spoken: the learner's own change, the neutral line, and the hint only when it is showing and changed.
              expect(s.live, `${kind} h${level} ${g}`).toBe(`${said} ${IL5["il5.s5.neutralStillDark"]}${synced}`);
              if (level < 2) for (const key of HINT_KEYS) expect(s.live).not.toContain(IL5[key]);
              if (level === 0) expect(s.live.replace(said, "")).not.toMatch(/loose|clip|switch/i);
            }
          }
          const sw = (g & 64) === 0;
          const open = CLIP_IDS.filter((id) => g & (1 << CONTROLS.indexOf(id)));
          expect(s.loop.switchClosed).toBe(sw);
          expect(openClips(s.loop)).toEqual(open);
          seen.add(g);
          visited += 1;
          if (g === 0) continue;
          const view = s5View(s)!;
          const where = `${kind} h${level} ${sw ? "on" : "off"} [${open.join(",")}]`;
          expect(view, where).toMatchObject({ text: IL5[ENTRY_TEXT[kind]], line: IL5[k === 1 ? "il5.s5.neutralInitial" : "il5.s5.neutralStillDark"], solved: false, thisRun: null, dealLabel: null });
          expect(statusPill(s), where).toBe(IL5[sw ? "il5.status.lampDarkSwitchOn" : "il5.status.lampOff"]);
          expect(controlsLive(s), where).toBe(true);
          expect(s.result, where).toBeNull();
          // Nothing the unhinted learner reads names a clip, a side or the switch as the fault.
          for (const text of [view.text, view.line, IL5["il5.s5.prompt"]]) for (const word of CLIP_WORDS) expect(text, where).not.toContain(word);
          const want = expectedHint(level, sw, open);
          const hint = s5Hint(s);
          if (!want) expect(hint, where).toBeNull();
          else expect(hint, where).toEqual({ level, text: IL5[want.key], region: want.region });
          const bucket = !want ? "none" : want.key;
          counts[bucket] = (counts[bucket] ?? 0) + 1;
        }
        expect(seen.size).toBe(128);
        expect(counts).toEqual(
          level === 0 ? { none: 127 } : level === 1 ? { "il5.s5.hint1": 127 } : { "il5.s5.hint2Switch": 64, "il5.s5.hint2Both": 57, "il5.s5.hint2Plus": 2, "il5.s5.hint2Minus": 4 },
        );
        // The 128th state is the only solved one, and the result follows the hints and the kind, never the path.
        expect(s.attempt!.solved).toBe(true);
        const outcome = kind === "skippedRun" ? "skipped" : kind === "practice" || kind === "practiceMastered" ? "practice" : level === 0 ? "unaided" : "assisted";
        expect(s.result, `${kind} h${level}`).toMatchObject({ outcome, xp: outcome === "unaided" ? 30 : outcome === "assisted" ? 25 : 0 });
        expect(s.live).toContain(IL5["il5.s5.bookRestoredLive"]);
      }
    }
    expect(visited).toBe(6 * 3 * 128);
  });

  it("Astra's repro: switch off, loose clip reconnected, so the switch is the only break, at every hint level", () => {
    for (const kind of ["first", "fresh", "practice", "practiceMastered", "replay"] as Kind[]) {
      for (const level of [0, 1, 2] as const) {
        let s = enter(kind);
        for (let i = 0; i < level; i += 1) s = step(s, A.hint);
        s = run(s, [A.sw, A.clip(DEALT)]);
        expect(openClips(s.loop)).toEqual([]);
        expect(s.loop.switchClosed).toBe(false);
        expect(s.attempt!.solved).toBe(false);
        expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
        expect(s5View(s)).toMatchObject({ text: IL5[ENTRY_TEXT[kind]], line: IL5["il5.s5.neutralStillDark"], solved: false });
        const hint = s5Hint(s);
        expect(hint?.text ?? null).toBe(level === 0 ? null : level === 1 ? IL5["il5.s5.hint1"] : IL5["il5.s5.hint2Switch"]);
        expect(hint?.region ?? null).toBeNull();
        // Whatever is shown asks for a clip search only if the lamp stays dark after the switch.
        if (hint) expect(hint.text).toMatch(/If the lamp stays dark/);
        expect(s.live).toBe(`${IL5["il5.clip.stateClosed"].replace("{name}", IL5["il5.clip.batteryPlus"])} ${IL5["il5.s5.neutralStillDark"]}`);
        // The switch alone ends the attempt, scored on hints and kind only.
        s = step(s, A.sw);
        const practice = kind === "practice" || kind === "practiceMastered";
        expect(s.result).toMatchObject(practice ? { outcome: "practice", xp: 0 } : level === 0 ? { outcome: "unaided", xp: 30 } : { outcome: "assisted", xp: 25 });
      }
    }
  });

  it("switch off with zero, one and several open clips reads the same before hints and is switch-first after both", () => {
    for (const extra of [[], ["lampIn"], ["lampIn", "switchBulb", "batteryMinus"]] as ClipId[][]) {
      for (const dealtOpen of [true, false]) {
        for (const level of [0, 1, 2] as const) {
          let s = enter("first");
          for (let i = 0; i < level; i += 1) s = step(s, A.hint);
          s = run(s, [A.sw, ...extra.map((id) => A.clip(id)), ...(dealtOpen ? [] : [A.clip(DEALT)])]);
          expect(openClips(s.loop)).toHaveLength(extra.length + (dealtOpen ? 1 : 0));
          expect(statusPill(s)).toBe(IL5["il5.status.lampOff"]);
          expect(s5View(s)!.line).toBe(IL5["il5.s5.neutralStillDark"]);
          expect(s5Hint(s)?.text ?? null).toBe(level === 0 ? null : level === 1 ? IL5["il5.s5.hint1"] : IL5["il5.s5.hint2Switch"]);
          expect(s5Hint(s)?.region ?? null).toBeNull();
        }
      }
    }
  });

  it("More help is spoken again only when its text changes, and never before it was asked for", () => {
    const said = (id: ClipId, on: boolean) => IL5[on ? "il5.clip.stateClosed" : "il5.clip.stateOpen"].replace("{name}", IL5[`il5.clip.${id}` as Il5Key]);
    const still = IL5["il5.s5.neutralStillDark"];
    // No hint and Hint 1: the same edits speak only the change and the neutral line.
    for (const level of [0, 1] as const) {
      let s = enter("first");
      for (let i = 0; i < level; i += 1) s = step(s, A.hint);
      s = step(s, A.sw);
      expect(s.live).toBe(`${IL5["il5.status.lampOff"]}. ${still}`);
      s = step(s, A.clip("switchBulb"));
      expect(s.live).toBe(`${said("switchBulb", false)} ${still}`);
      s = step(s, A.sw);
      expect(s.live).toBe(`${IL5["il5.status.lampDarkSwitchOn"]}. ${still}`);
    }
    let s = run(enter("first"), [A.hint, A.hint]);
    expect(s.live).toBe(IL5["il5.s5.hint2Plus"]);
    // Switch off: the hint becomes switch-first, and is spoken.
    s = step(s, A.sw);
    expect(s.live).toBe(`${IL5["il5.status.lampOff"]}. ${still} ${IL5["il5.s5.hint2Switch"]}`);
    // More clips opened with the switch off: the hint is unchanged, so it is not repeated.
    s = step(s, A.clip("switchBulb"));
    expect(s.live).toBe(`${said("switchBulb", false)} ${still}`);
    // Switch on with two clips open: both sides.
    s = step(s, A.sw);
    expect(s.live).toBe(`${IL5["il5.status.lampDarkSwitchOn"]}. ${still} ${IL5["il5.s5.hint2Both"]}`);
    // The plus-side clip repaired: the fault is now on the minus side.
    s = step(s, A.clip(DEALT));
    expect(s.live).toBe(`${said(DEALT, true)} ${still} ${IL5["il5.s5.hint2Minus"]}`);
    expect(s5Hint(s)).toMatchObject({ region: "minus" });
    // A second minus-side clip: both again; closing it: minus again.
    s = step(s, A.clip("batteryMinus"));
    expect(s.live).toBe(`${said("batteryMinus", false)} ${still} ${IL5["il5.s5.hint2Both"]}`);
    s = step(s, A.clip("batteryMinus"));
    expect(s.live).toBe(`${said("batteryMinus", true)} ${still} ${IL5["il5.s5.hint2Minus"]}`);
    // The last repair is the solved announcement, with no hint in it.
    s = step(s, A.clip("switchBulb"));
    expect(s.result).toEqual({ outcome: "assisted", xp: 25, kind: "first" });
    for (const key of HINT_KEYS) expect(s.live).not.toContain(IL5[key]);
  });

  it("scoring stays on the final state and the hints: the path to it never matters", () => {
    // Unhinted, with every other control moved and put back first: still unaided +30.
    let s = enter("first");
    s = run(s, [A.sw, ...CLIP_IDS.map((id) => A.clip(id)), ...CLIP_IDS.filter((id) => id !== DEALT).map((id) => A.clip(id)), A.sw]);
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "first" });
    // The same path after one hint: assisted +25.
    s = step(enter("first"), A.hint);
    s = run(s, [A.sw, ...CLIP_IDS.map((id) => A.clip(id)), ...CLIP_IDS.filter((id) => id !== DEALT).map((id) => A.clip(id)), A.sw]);
    expect(s.result).toEqual({ outcome: "assisted", xp: 25, kind: "first" });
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
      // One line, not the Screen 5 skip recap stacked on a solved line.
      expect(s5View(s)).toMatchObject({ line: IL5["il5.s5.skippedPriorSolved"], solved: true, thisRun: IL5["il5.s5.xpSkipped"], dealLabel: null });
      expect(s.live).toContain(IL5["il5.s5.skippedPriorSolved"]);
      expect(s.live).not.toContain(IL5["il5.s5.skippedRecap"]);
      expect(s.live).not.toContain(IL5["il5.s5.solvedUnaided"]);
      expect(step(s, A.deal)).toEqual(s);
    }
  });

  it("solves in skipped runs never use up a fault spot: a later clean run is a real attempt", () => {
    let s = startLesson();
    for (let i = 0; i < 6; i += 1) {
      s = run(s, [A.skip, A.skip, A.skip, A.skip], seq(i / 6 + 0.01));
      expect(s.screen).toBe("s5");
      expect(s.attempt!.kind).not.toBe("practice");
      s = step(s, fix(s));
      expect(s.result?.outcome).toBe("skipped");
      expect(s.seen).toEqual([]);
      expect(s.best).toBeNull();
      s = step(s, A.restart);
    }
    // The clean run after six skipped solves: a fresh fault that can earn +30, not a practice repeat with no score.
    s = run(s, TO_S5, seq(0));
    expect(s.attempt!.kind).toBe("fresh");
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "unaided", xp: 30, kind: "fresh" });
    expect(s.best).toBe("unaided");
  });

  it("a skipped solve of a practice fault never puts an already seen clip back in the pool (exhausted pool)", () => {
    // Five assisted solves use up the five spots.
    let s = atS5(seq(0));
    for (let i = 0; i < 5; i += 1) {
      s = run(s, [A.hint, fix(s)]);
      if (i < 4) s = step(s, A.deal, seq(0));
    }
    expect([...s.seen].sort()).toEqual([...MASTERY_CLIPS].sort());
    const best = s.best;
    // Replay from start, skip every screen, solve the practice fault in the skipped run.
    for (let n = 0; n < 6; n += 1) {
      s = run(step(s, A.restart), [A.skip, A.skip, A.skip, A.skip], seq(n / 6 + 0.01));
      expect(s.attempt!.kind).toBe("practice");
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "practice" });
      expect([...s.seen].sort()).toEqual([...MASTERY_CLIPS].sort());
      expect(s.best).toBe(best);
    }
    // A clean replay is still practice: nothing came back, so nothing can pay +30.
    s = run(step(s, A.restart), TO_S5, seq(0));
    expect(s.attempt!.kind).toBe("practice");
    s = step(s, fix(s));
    expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(earnsUnaidedMastery(s)).toBe(false);
    expect(s.best).toBe("assisted");
  });

  it("a skipped solve never puts back a clip certified in an earlier run", () => {
    // One assisted solve (battery plus is seen and certified at +25), then a skipped run on a fresh clip.
    let s = atS5(seq(0));
    const certified = s.attempt!.clip;
    s = run(s, [A.hint, fix(s), A.restart, A.skip, A.skip, A.skip, A.skip], seq(0));
    const skippedClip = s.attempt!.clip;
    expect(skippedClip).not.toBe(certified);
    expect(s.attempt!.kind).toBe("fresh");
    s = step(s, fix(s));
    expect(s.result?.outcome).toBe("skipped");
    // Only the spot the skipped run's own deal took is given back.
    expect(s.seen).toEqual([certified]);
    for (let n = 0; n < 8; n += 1) {
      s = run(step(s, A.restart), [A.skip, A.skip, A.skip, A.skip], seq(n / 8 + 0.01));
      expect(s.attempt!.clip).not.toBe(certified);
      s = step(s, fix(s));
      expect(s.seen).toEqual([certified]);
    }
  });

  it("a skipped solve never erases a hint latch: the hinted clip keeps its spot and never returns as a fresh fault", () => {
    for (const level of [1, 2]) {
      // Hints on the first fault, skip Screen 5, Replay from start.
      let s = atS5(seq(0));
      const hinted = s.attempt!.clip;
      s = run(s, [...Array.from({ length: level }, () => A.hint), A.skip, A.restart]);
      expect(s.attempt).toMatchObject({ clip: hinted, assisted: true, hintLevel: level, solved: false });
      // Skip back to Screen 5: the same fault, its hint still latched. Solve it in the skipped run.
      s = run(s, [A.skip, A.skip, A.skip, A.skip], seq(0.9));
      expect(s.attempt).toMatchObject({ clip: hinted, assisted: true, hintLevel: level });
      expect(s5Hint(s)?.level).toBe(level);
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
      expect(s.best).toBeNull();
      // The hinted clip stays seen.
      expect(s.seen).toEqual([hinted]);
      // Every later deal in this session, in clean or skipped runs, avoids it as a fresh fault.
      const later: ClipId[] = [];
      for (let n = 0; n < 4; n += 1) {
        s = run(step(s, A.restart), TO_S5, seq(n / 4 + 0.01));
        expect(s.attempt!.kind).toBe("fresh");
        expect(s.attempt!.clip).not.toBe(hinted);
        later.push(s.attempt!.clip);
        s = run(s, [A.hint, fix(s)]);
        expect(s.result?.outcome).toBe("assisted");
      }
      expect(new Set(later).size).toBe(4);
      // The pool is used up: the hinted clip can only ever come back as practice.
      s = run(step(s, A.restart), TO_S5, seq(0));
      expect(s.attempt!.kind).toBe("practice");
      s = step(s, fix(s));
      expect(s.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    }
  });

  it("a skipped Screen 5 and a skipped solve both lock the bench", () => {
    let s = step(atS5(), A.skip);
    expect(controlsLive(s)).toBe(false);
    s = run(startLesson(), [A.skip, A.skip, A.skip, A.skip], seq(0));
    s = step(s, fix(s));
    expect(controlsLive(s)).toBe(false);
    // A finished Screen 4 bench is locked too.
    const s4 = run(atS4(), [...READY, A.clip(GUIDED_CLIP)]);
    expect(s4.s4.done).toBe(true);
    expect(controlsLive(s4)).toBe(false);
  });

  it("skipping Screen 5 shows the skipped recap with no XP and locks the bench", () => {
    let s = step(atS5(), A.skip);
    expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(s5View(s)).toMatchObject({ text: IL5["il5.s5.skippedRecap"], thisRun: IL5["il5.s5.xpSkipped"], solved: false, dealLabel: null });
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
    const all: Action[] = [A.wire("plus"), A.clip("lampIn"), A.predict(1), A.why(1), A.adv, A.rec(0), A.seg(0), A.traceNext, A.prof, A.profAnim, A.profAuto, A.profDone, A.hint, A.deal, A.restart];
    expect(run(startLesson(), all)).toEqual(startLesson());
    const s3 = atS3();
    expect(run(s3, [A.wire("plus"), A.clip("lampIn"), A.predict(1), A.adv, A.rec(0), A.prof, A.hint, A.deal, A.restart])).toEqual(s3);
    expect(CLIP_IDS).toHaveLength(6);
  });
});
