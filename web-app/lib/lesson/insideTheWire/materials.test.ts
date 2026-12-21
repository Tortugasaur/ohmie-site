import { describe, expect, it } from "vitest";
import {
  CLASSIFIER_VARIANTS,
  EMPTY_BAY,
  FIRST_CLASSIFIER,
  MATERIALS,
  MATERIAL_ORDER,
  NO_CHARGE_TESTS,
  applyClassifierAction,
  bayConducts,
  bayElectrical,
  bayGoalDone,
  chargePairResult,
  chargeTestsDone,
  classifierForSetup,
  classifierSetup,
  conducts,
  dealClassifierReplay,
  isClassifierSolved,
  lampReading,
  placeInBay,
  probeReading,
  pushPullGoalDone,
  recordChargeTest,
  type ClassifierAction,
  type ClassifierState,
  type ClassifierVariant,
} from "./materials";
import { CLASSIFIER_COPY, classifierHintFor, classifierReadingsLine, classifierSolvedUnaided } from "./script";
import { isLampLit } from "../switchItOn/circuit";

function run(state: ClassifierState, actions: ClassifierAction[]): ClassifierState {
  return actions.reduce((s, a) => applyClassifierAction(s, a), state);
}

describe("Card 3 push/pull", () => {
  it("like charges push apart, opposite charges pull together", () => {
    expect(chargePairResult("minusMinus")).toBe("pushApart");
    expect(chargePairResult("minusPlus")).toBe("pullTogether");
  });

  it("needs both pairs tested and then a battery drift", () => {
    let p = recordChargeTest(NO_CHARGE_TESTS, "minusPlus");
    expect(chargeTestsDone(p)).toBe(false);
    p = recordChargeTest(p, "minusMinus");
    expect(chargeTestsDone(p)).toBe(true);
    expect(pushPullGoalDone(p, 0)).toBe(false);
    expect(pushPullGoalDone(p, 0.5)).toBe(true);
    expect(pushPullGoalDone(NO_CHARGE_TESTS, 1)).toBe(false);
  });
});

describe("materials", () => {
  it("five solid samples: two metals conduct, three insulators do not; no salt water, wet cloth or balloon", () => {
    expect(MATERIAL_ORDER).toHaveLength(5);
    expect(MATERIAL_ORDER.filter(conducts)).toEqual(["copperStrip", "aluminumFoil"]);
    const names = MATERIAL_ORDER.map((id) => MATERIALS[id].name.toLowerCase()).join(" ");
    expect(names).not.toMatch(/salt|water|wet|cloth|balloon/);
  });
});

describe("Card 5 bay", () => {
  it("tracks every sample tried and finishes after all five", () => {
    let bay = EMPTY_BAY;
    expect(bayConducts(bay)).toBe(false);
    for (const id of MATERIAL_ORDER.slice(0, 4)) bay = placeInBay(bay, id);
    expect(bayGoalDone(bay)).toBe(false);
    bay = placeInBay(bay, "copperStrip");
    expect(bay.tested).toHaveLength(4);
    expect(bayConducts(bay)).toBe(true);
    bay = placeInBay(bay, "dryWood");
    expect(bayGoalDone(bay)).toBe(true);
    expect(bayConducts(bay)).toBe(false);
  });

  it("the fort lamp drawing lights only with a conductor in the bay", () => {
    const base = { switchClosed: true, push: 1, layout: "a" as const };
    expect(isLampLit(bayElectrical({ ...base, conducting: true }))).toBe(true);
    expect(isLampLit(bayElectrical({ ...base, conducting: false }))).toBe(false);
  });
});

describe("Card 7 two-layer classifier", () => {
  it("is graded by the two live readings: lamp bright and outer probe insulated", () => {
    for (const core of MATERIAL_ORDER) {
      for (const jacket of MATERIAL_ORDER) {
        const s: ClassifierState = { core, jacket, push: 1, switchClosed: true };
        expect(isClassifierSolved(s), `${core}/${jacket}`).toBe(conducts(core) && !conducts(jacket));
        expect(lampReading(s)).toBe(conducts(core) ? "bright" : "dark");
        expect(probeReading(s)).toBe(conducts(jacket) ? "conducting" : "insulated");
      }
    }
  });

  it("the outer probe ignores the battery; the lamp needs push and the switch on", () => {
    const s: ClassifierState = { core: "copperStrip", jacket: "aluminumFoil", push: 0, switchClosed: true };
    expect(probeReading(s)).toBe("conducting");
    expect(lampReading(s)).toBe("dark");
    expect(lampReading({ ...s, push: 1, switchClosed: false })).toBe("dark");
  });

  it("deals Leo's three variants, none solved as dealt", () => {
    expect(classifierSetup("A")).toMatchObject({ core: "rubber", jacket: "aluminumFoil", push: 1 });
    expect(classifierSetup("B")).toMatchObject({ core: "copperStrip", jacket: "aluminumFoil", push: 1 });
    expect(classifierSetup("C")).toMatchObject({ core: "glass", jacket: "rubber", push: 0 });
    expect(FIRST_CLASSIFIER.variant).toBe("A");
    for (const v of CLASSIFIER_VARIANTS) expect(isClassifierSolved(classifierForSetup(classifierSetup(v)))).toBe(false);
  });

  it("variant C never passes at 0% push, in either edit order", () => {
    const c = classifierForSetup(classifierSetup("C"));
    // Core first: metal core, push still zero.
    const coreFirst = run(c, [{ type: "setCore", id: "copperStrip" }]);
    expect(isClassifierSolved(coreFirst)).toBe(false);
    expect(run(c, [{ type: "setCore", id: "aluminumFoil" }, { type: "setJacket", id: "dryWood" }]).push).toBe(0);
    expect(isClassifierSolved(run(c, [{ type: "setCore", id: "aluminumFoil" }, { type: "setJacket", id: "dryWood" }]))).toBe(false);
    // Push first: glass core still insulating.
    const pushFirst = run(c, [{ type: "setPush", push: 1 }]);
    expect(isClassifierSolved(pushFirst)).toBe(false);
    // Both, in either order.
    expect(isClassifierSolved(run(coreFirst, [{ type: "setPush", push: 0.5 }]))).toBe(true);
    expect(isClassifierSolved(run(pushFirst, [{ type: "setCore", id: "copperStrip" }]))).toBe(true);
  });

  it("replay never repeats the previous variant, covers all three, and every deal is solvable", () => {
    const seq = [0.1, 0.8, 0.45, 0.3, 0.95, 0.6, 0.2, 0.7];
    let i = 0;
    const rand = () => seq[i++ % seq.length];
    let previous: ClassifierVariant | null = "A";
    const seen = new Set<ClassifierVariant>();
    for (let n = 0; n < 12; n += 1) {
      const setup = dealClassifierReplay(previous, rand);
      expect(setup.variant).not.toBe(previous);
      seen.add(setup.variant);
      previous = setup.variant;
      const s = classifierForSetup(setup);
      expect(isClassifierSolved(s)).toBe(false);
      const fixed = run(s, [
        { type: "setCore", id: "copperStrip" },
        { type: "setJacket", id: "glass" },
        { type: "setPush", push: 1 },
      ]);
      expect(isClassifierSolved(fixed)).toBe(true);
    }
    expect(seen.size).toBe(3);
  });
});

describe("Card 7 lines", () => {
  it("neutral readings only describe the two instruments", () => {
    const a = classifierForSetup(classifierSetup("A"));
    expect(classifierReadingsLine(a)).toBe(CLASSIFIER_COPY.readingsDarkConducting);
    expect(classifierReadingsLine(classifierForSetup(classifierSetup("B")))).toBe(CLASSIFIER_COPY.readingsLitConducting);
    expect(classifierReadingsLine(classifierForSetup(classifierSetup("C")))).toBe(CLASSIFIER_COPY.readingsDarkInsulated);
    for (const line of [CLASSIFIER_COPY.readingsDarkConducting, CLASSIFIER_COPY.readingsLitConducting, CLASSIFIER_COPY.readingsDarkInsulated]) {
      expect(line).not.toMatch(/copper|foil|aluminum|rubber|glass|wood|push|switch|core|jacket/i);
    }
  });

  it("each condition-bound hint shows only while its claims hold", () => {
    // Variant A: rubber core (insulating) and foil jacket (conducting): no specific hint's claims hold.
    expect(classifierHintFor(classifierForSetup(classifierSetup("A")))).toBe(CLASSIFIER_COPY.hintGeneral);
    // Variant B: copper core conducts, foil jacket conducts.
    expect(classifierHintFor(classifierForSetup(classifierSetup("B")))).toBe(CLASSIFIER_COPY.hintJacketConducting);
    // Variant C: rubber jacket insulates, glass core insulates (push zero too, but the layers are not both right).
    expect(classifierHintFor(classifierForSetup(classifierSetup("C")))).toBe(CLASSIFIER_COPY.hintCoreInsulating);
    // Both layers right at zero push.
    const zero: ClassifierState = { core: "aluminumFoil", jacket: "glass", push: 0, switchClosed: true };
    expect(classifierHintFor(zero)).toBe(CLASSIFIER_COPY.hintZeroPush);
    // Both layers right, push on, switch off: general.
    expect(classifierHintFor({ ...zero, push: 1, switchClosed: false })).toBe(CLASSIFIER_COPY.hintGeneral);
    expect(classifierHintFor({ ...zero, push: 1 })).toBeNull();
  });

  it("the unaided solved line names the jacket actually used", () => {
    expect(classifierSolvedUnaided({ core: "copperStrip", jacket: "dryWood", push: 1, switchClosed: true })).toMatch(
      /and dry wood outside binds its electrons tightly/,
    );
    expect(classifierSolvedUnaided({ core: "copperStrip", jacket: "rubber", push: 1, switchClosed: true })).toMatch(
      /and rubber outside/,
    );
  });
});
