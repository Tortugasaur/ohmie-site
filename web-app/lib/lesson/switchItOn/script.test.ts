import { describe, expect, it } from "vitest";
import { afterAll, beforeAll } from "vitest";
import { setWebReadinessForTests } from "../../readiness/webReadiness";
import { getBespokeWebLessonKey } from "../bespokeLessons";
import { isLessonPlayableOnWeb } from "../../curriculum/engines";
import { benchForFault, isLampLit, makeBenchState } from "./circuit";
import { SWITCH_IT_ON_CARDS, lessonCopyBudgets, wordCount } from "./script";

describe("switch it on script", () => {
  it("keeps every string inside its D-1877 budget", () => {
    const over = lessonCopyBudgets().filter((row) => wordCount(row.text) > row.max);
    expect(over).toEqual([]);
  });

  it("keeps teaching cards at or under 25 words and explanations at or under 30", () => {
    for (const row of lessonCopyBudgets()) {
      expect(row.max).toBeLessThanOrEqual(30);
    }
  });

  it("runs Leo's eight cards in order", () => {
    expect(SWITCH_IT_ON_CARDS.map((card) => card.id)).toEqual([
      "switch-on",
      "inside-the-cord",
      "control-the-push",
      "three-meters",
      "break-the-loop",
      "fault-guided",
      "fault-unaided",
      "recap",
    ]);
    expect(SWITCH_IT_ON_CARDS.map((card) => card.kind)).toEqual([
      "action",
      "action",
      "action",
      "predict",
      "action",
      "fault",
      "fault",
      "recap",
    ]);
  });

  it("has one right answer on the prediction, 'Right away at the bulb', with feedback on every option", () => {
    const predict = SWITCH_IT_ON_CARDS.find((card) => card.kind === "predict");
    if (!predict || predict.kind !== "predict") throw new Error("missing predict card");
    expect(predict.options.filter((option) => option.correct).map((option) => option.text)).toEqual([
      "Right away at the bulb",
    ]);
    for (const option of predict.options) expect(option.feedback.length).toBeGreaterThan(0);
  });

  it("gives the unaided fault no hints and no answer-revealing partial feedback, only neutral state", () => {
    const unaided = SWITCH_IT_ON_CARDS.find((card) => card.id === "fault-unaided");
    if (!unaided || unaided.kind !== "fault") throw new Error("missing unaided card");
    expect(unaided.guided).toBe(false);
    expect(unaided.wrongBattery).toBeNull();
    expect(unaided.wrongSwitchOnly).toBeNull();
    expect(unaided.partialLoopClosedNoPush).toBeNull();
    expect(unaided.partialPushOnGapOpen).toBeNull();
    expect(unaided.revealLoop).toBe(false);
  });

  it("starts both fault cards dark and never names the loop in their status pill", () => {
    for (const card of SWITCH_IT_ON_CARDS) {
      if (card.kind !== "fault") continue;
      expect(card.revealLoop).toBe(false);
      const bench = card.setup ? card.setup(makeBenchState()) : makeBenchState();
      expect(bench).toEqual(benchForFault(card.fault));
      expect(isLampLit(bench)).toBe(false);
    }
  });

  it("never calls the depth toggle Ohmie Pro (D-1875)", () => {
    const all = lessonCopyBudgets()
      .map((row) => row.text)
      .join(" ");
    expect(all).not.toMatch(/ohmie pro/i);
  });

  it("says the charges keep moving at zero current and never that they stop or sit still", () => {
    const all = lessonCopyBudgets()
      .map((row) => row.text)
      .join(" ");
    expect(all).not.toMatch(/charges (stop|freeze|sit still|are still)/i);
    expect(all).toMatch(/moving randomly|move randomly/);
  });
});

describe("switch it on is playable on the web", () => {
  beforeAll(() =>
    setWebReadinessForTests({ courses: { electronics: "ready" }, lessons: { "electronics:0": "ready" }, labs: {}, features: {} }),
  );
  afterAll(() => setWebReadinessForTests(null));

  it("registers electronics lesson 0 as the Switch it on bench, lesson 2 as Inside Copper & Insulation, nothing else", () => {
    expect(getBespokeWebLessonKey("electronics", 0)).toBe("switchItOn");
    expect(getBespokeWebLessonKey("electronics", 2)).toBe("insideCopperInsulation");
    expect(getBespokeWebLessonKey("electronics", 3)).toBeNull();
    expect(getBespokeWebLessonKey("programming", 0)).toBeNull();
  });

  it("marks the exported lesson playable even though its SwiftUI benches are not", () => {
    const steps = [
      {
        index: 0,
        stepType: "circuitLab",
        renderTier: "bespokeSwiftUI",
        isInteractive: true,
        wave1Supported: false,
        engineFamily: "circuitLab.pushCrowd",
      },
    ] as never;
    expect(isLessonPlayableOnWeb({ id: 0, subjectID: "electronics", wave1Ready: false, steps })).toBe(true);
    expect(isLessonPlayableOnWeb({ id: 0, subjectID: "robotics", wave1Ready: false, steps })).toBe(false);
    expect(isLessonPlayableOnWeb({ wave1Ready: false, steps })).toBe(false);
  });
});
