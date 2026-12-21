import { describe, expect, it } from "vitest";
import { isLampLit, lampGlow } from "../switchItOn/circuit";
import { requestHelp, resetAttempt } from "../switchItOn/attempt";
import { CLASSIFIER_COPY, WIRE_GUIDED_FAULT_COPY, classifierSolvedUnaided, wordCount } from "./script";
import { FIRST_CLASSIFIER, applyClassifierAction, classifierSetup, type ClassifierAction, type ClassifierState } from "./materials";
import {
  GUIDED_WIRE_FAULT,
  applyWireAction,
  makeWireBench,
  wireBenchForFault,
  type WireAction,
  type WireBenchState,
} from "./wireBench";
import {
  STRIP_ALREADY_BARE,
  WIRE_CARD_ORDER,
  benchForCard,
  clipEndObservation,
  describeWireChange,
  electricalBench,
  guidedWireWrong,
  hasUnaidedMastery,
  jacketedEnds,
  classifierAttemptState,
  classifierBench,
  classifierSolvedLine,
  classifierStatusPill,
  describeClassifierChange,
  noteClassifierChange,
  startClassifierAttempt,
} from "./wireLesson";

function run(state: WireBenchState, actions: WireAction[]): WireBenchState {
  return actions.reduce((s, a) => applyWireAction(s, a).state, state);
}

const FIX_GUIDED: WireAction[] = [
  { type: "toggleClip", id: "lampIn" },
  { type: "stripEnd", id: "lampIn" },
  { type: "toggleClip", id: "lampIn" },
];

describe("card setups", () => {
  it("cards 1 to 3 open with zero push so the learner switches the push on", () => {
    for (const id of ["strip-sample", "copper-atoms", "push-pull"] as const) {
      const bench = benchForCard(id, makeWireBench({ push: 0.6 }));
      expect(bench.push).toBe(0);
      expect(bench.switchClosed).toBe(true);
    }
  });

  it("card 4 keeps the learner's push, or full push when it is off, so the lamp glows", () => {
    expect(benchForCard("predict-count", makeWireBench({ push: 0.4 })).push).toBe(0.4);
    expect(benchForCard("predict-count", makeWireBench({ push: 0 })).push).toBe(1);
  });

  it("card 6 deals the guided fault, the bay and the recap run at full push, and the order has eight cards", () => {
    expect(benchForCard("fault-guided", makeWireBench())).toEqual(wireBenchForFault(GUIDED_WIRE_FAULT));
    expect(benchForCard("material-bay", makeWireBench({ push: 0 })).push).toBe(1);
    expect(benchForCard("recap", makeWireBench({ push: 0, switchClosed: false }))).toEqual(makeWireBench({ push: 1 }));
    expect(WIRE_CARD_ORDER).toEqual([
      "strip-sample",
      "copper-atoms",
      "push-pull",
      "predict-count",
      "material-bay",
      "fault-guided",
      "classifier",
      "recap",
    ]);
  });
});

describe("the electrical view treats a clip on plastic as open", () => {
  it("the switch-it-on drawing sees a dark lamp while a clip bites the jacket", () => {
    const guided = wireBenchForFault(GUIDED_WIRE_FAULT);
    const elec = electricalBench(guided);
    expect(elec.clips.lampIn).toBe(false);
    expect(isLampLit(elec)).toBe(false);
    expect(lampGlow(elec)).toBe(0);
    expect(jacketedEnds(guided).lampIn).toBe(true);
    expect(isLampLit(electricalBench(run(guided, FIX_GUIDED)))).toBe(true);
  });
});

describe("guided wrong lines only while their claim is true", () => {
  const guided = wireBenchForFault(GUIDED_WIRE_FAULT);

  it("battery line only at full push", () => {
    expect(guidedWireWrong(guided, { type: "inspectBattery" })).toBe("battery");
    expect(guidedWireWrong(guided, { type: "setPush", push: 0.5 })).toBe("battery");
    const lowered = run(guided, [{ type: "setPush", push: 0.5 }]);
    expect(guidedWireWrong(lowered, { type: "inspectBattery" })).toBeNull();
  });

  it("return clip line only while that clip grips bare copper", () => {
    expect(guidedWireWrong(guided, { type: "inspectClip", id: "lampOut" })).toBe("returnClip");
    expect(guidedWireWrong(guided, { type: "toggleClip", id: "batteryMinus" })).toBe("returnClip");
    const off = run(guided, [{ type: "toggleClip", id: "lampOut" }]);
    expect(guidedWireWrong(off, { type: "inspectClip", id: "lampOut" })).toBeNull();
    expect(guidedWireWrong(guided, { type: "inspectClip", id: "lampIn" })).toBeNull();
  });

  it("nothing is wrong once the lamp is back", () => {
    expect(guidedWireWrong(run(guided, FIX_GUIDED), { type: "inspectBattery" })).toBeNull();
  });
});

describe("clip close-up and live lines", () => {
  const guided = wireBenchForFault(GUIDED_WIRE_FAULT);

  it("the close-up reports what the jaws grip, on or off the post", () => {
    expect(clipEndObservation(guided, "lampIn")).toMatch(/jaws grip the plastic jacket/);
    expect(clipEndObservation(guided, "lampOut")).toMatch(/jaws grip bare copper/);
    const off = run(guided, [{ type: "toggleClip", id: "lampIn" }]);
    expect(clipEndObservation(off, "lampIn")).toMatch(/Off its post, on the tray/);
  });

  it("stripping a clipped end is refused with the unclip-first line", () => {
    const action: WireAction = { type: "stripEnd", id: "lampIn" };
    const result = applyWireAction(guided, action);
    expect(result.refused).toBe("stripWhileConnected");
    expect(describeWireChange(guided, result, action)).toBe(WIRE_GUIDED_FAULT_COPY.stripRefused);
  });

  it("stripping a bare end says so, and a real strip reports the lamp", () => {
    const off = run(guided, [{ type: "toggleClip", id: "lampOut" }]);
    const action: WireAction = { type: "stripEnd", id: "lampOut" };
    expect(describeWireChange(off, applyWireAction(off, action), action)).toBe(STRIP_ALREADY_BARE);
    const lampOff = run(guided, [{ type: "toggleClip", id: "lampIn" }]);
    const strip: WireAction = { type: "stripEnd", id: "lampIn" };
    expect(describeWireChange(lampOff, applyWireAction(lampOff, strip), strip)).toMatch(/stripped to bare copper. Lamp stays off/);
    const clipBack: WireAction = { type: "toggleClip", id: "lampIn" };
    const stripped = run(lampOff, [strip]);
    expect(describeWireChange(stripped, applyWireAction(stripped, clipBack), clipBack)).toMatch(/clipped on. Lamp lit/);
  });

  it("no live line names a jacket or gap the learner has not looked at", () => {
    const unaided = wireBenchForFault(GUIDED_WIRE_FAULT);
    const action: WireAction = { type: "toggleSwitch" };
    const line = describeWireChange(unaided, applyWireAction(unaided, action), action);
    expect(line).not.toMatch(/jacket|plastic|gap|open clip/i);
  });

  it("web-copy lines fit the 30-word explanation cap", () => {
    expect(wordCount(STRIP_ALREADY_BARE)).toBeLessThanOrEqual(30);
    expect(wordCount(clipEndObservation(guided, "lampIn"))).toBeLessThanOrEqual(30);
  });
});

describe("Card 7 classifier attempt", () => {
  const runC = (state: ClassifierState, actions: ClassifierAction[]) =>
    actions.reduce((s, a) => applyClassifierAction(s, a), state);

  it("Help marks the attempt assisted through a reset; only a fresh unhelped solve is mastery", () => {
    let attempt = startClassifierAttempt(FIRST_CLASSIFIER, 1);
    attempt = requestHelp(attempt);
    attempt = resetAttempt(attempt);
    expect(attempt.assisted).toBe(true);
    const fixed = runC(classifierAttemptState(attempt), [
      { type: "setCore", id: "copperStrip" },
      { type: "setJacket", id: "rubber" },
    ]);
    attempt = noteClassifierChange(attempt, fixed);
    expect(attempt.solved).toBe(true);
    expect(hasUnaidedMastery(attempt)).toBe(false);
    expect(classifierSolvedLine(attempt, fixed)).toBe(CLASSIFIER_COPY.solvedAssisted);

    let fresh = startClassifierAttempt(FIRST_CLASSIFIER, 2);
    fresh = noteClassifierChange(fresh, fixed);
    expect(hasUnaidedMastery(fresh)).toBe(true);
    expect(classifierSolvedLine(fresh, fixed)).toBe(classifierSolvedUnaided(fixed));
  });

  it("fixing one layer of variant A alone does not solve it", () => {
    const attempt = startClassifierAttempt(FIRST_CLASSIFIER, 3);
    const coreOnly = runC(classifierAttemptState(attempt), [{ type: "setCore", id: "aluminumFoil" }]);
    expect(noteClassifierChange(attempt, coreOnly).solved).toBe(false);
    const jacketOnly = runC(classifierAttemptState(attempt), [{ type: "setJacket", id: "dryWood" }]);
    expect(noteClassifierChange(attempt, jacketOnly).solved).toBe(false);
  });

  it("the hardware follows the classifier's switch and push, every clip on bare copper", () => {
    const setup = classifierSetup("C", "a");
    const bench = classifierBench(setup, classifierAttemptState(startClassifierAttempt(setup, 4)));
    expect(bench).toEqual(makeWireBench({ push: 0, layout: "a" }));
  });

  it("pill and live lines report only the two instrument readings", () => {
    const a = classifierAttemptState(startClassifierAttempt(FIRST_CLASSIFIER, 5));
    expect(classifierStatusPill(a)).toBe("Fort lamp dark · Outer probe conducting");
    const action: ClassifierAction = { type: "setCore", id: "glass" };
    expect(describeClassifierChange(a, applyClassifierAction(a, action), action)).toBe(
      "Inner core: Glass. Fort lamp dark. Outer test probe conducting.",
    );
    const same: ClassifierAction = { type: "setJacket", id: "aluminumFoil" };
    expect(describeClassifierChange(a, applyClassifierAction(a, same), same)).toBe("Outer jacket is already Aluminum foil.");
  });
});
