import { describe, expect, it } from "vitest";
import {
  getLessonPlayableStatus,
  isLessonPlayableOnWeb,
  isLessonRenderableOnWeb,
  isStepPlayableOnWeb,
  SUPPORTED_WAVE2_ENGINES,
} from "./engines";
import {
  getPlayableStatus,
  IOS_ONLY_BADGE_LABEL,
  type LessonStep,
} from "./types";
import { afterAll, beforeAll } from "vitest";
import { setWebReadinessForTests } from "@/lib/readiness/webReadiness";

// These suites test ordering and rendering logic; readiness gating has its own tests (webReadiness.test.ts).
beforeAll(() => setWebReadinessForTests("all-open"));
afterAll(() => setWebReadinessForTests(null));

function makeStep(overrides: Partial<LessonStep> & { stepType: string }): LessonStep {
  return {
    index: 0,
    isInteractive: true,
    renderTier: "declarative",
    wave1Supported: false,
    ...overrides,
  } as LessonStep;
}

describe("Wave 2 engines registry & playability helpers", () => {
  it("exports an empty SUPPORTED_WAVE2_ENGINES set by default", () => {
    expect(SUPPORTED_WAVE2_ENGINES.size).toBe(0);
  });

  it("evaluates step playability for Wave 1, engineFamily, and cppLab", () => {
    const wave1Step = makeStep({ stepType: "quiz", wave1Supported: true });
    const engineStep = makeStep({
      stepType: "circuitSim",
      wave1Supported: false,
      renderTier: "reusableEngine",
      engineFamily: "circuitBuilder",
    });
    const cppLabStep = makeStep({
      stepType: "cppLab",
      wave1Supported: false,
      renderTier: "reusableEngine",
    });
    const bespokeStep = makeStep({
      stepType: "bespokeWidget",
      wave1Supported: false,
      renderTier: "bespokeSwiftUI",
    });

    expect(isStepPlayableOnWeb(wave1Step)).toBe(true);
    expect(isStepPlayableOnWeb(engineStep)).toBe(false);
    expect(isStepPlayableOnWeb(cppLabStep)).toBe(false);
    expect(isStepPlayableOnWeb(bespokeStep)).toBe(false);

    const withCircuit = new Set(["circuitBuilder"]);
    expect(isStepPlayableOnWeb(engineStep, withCircuit)).toBe(true);
    expect(isStepPlayableOnWeb(cppLabStep, withCircuit)).toBe(false);
    expect(isStepPlayableOnWeb(bespokeStep, withCircuit)).toBe(false);

    const withCppLab = new Set(["cppLab"]);
    expect(isStepPlayableOnWeb(cppLabStep, withCppLab)).toBe(true);
    expect(isStepPlayableOnWeb(engineStep, withCppLab)).toBe(false);
  });

  it("evaluates lesson playability across wave1Ready, empty steps, and Wave 2 step coverage", () => {
    // wave1Ready always playable even with empty steps
    expect(isLessonRenderableOnWeb({ wave1Ready: true, steps: [] })).toBe(true);

    // non-wave1 with no steps is not playable
    expect(isLessonRenderableOnWeb({ wave1Ready: false, steps: [] })).toBe(false);

    const mixedLesson = {
      wave1Ready: false,
      steps: [
        makeStep({ stepType: "hero", wave1Supported: true }),
        makeStep({ stepType: "circuitSim", wave1Supported: false, engineFamily: "circuitBuilder" }),
        makeStep({ stepType: "cppLab", wave1Supported: false }),
      ],
    };

    // Not playable with default empty registry
    expect(isLessonRenderableOnWeb(mixedLesson)).toBe(false);
    // Not playable if only one of the two Wave 2 engines is supported
    expect(isLessonRenderableOnWeb(mixedLesson, new Set(["circuitBuilder"]))).toBe(false);
    expect(isLessonRenderableOnWeb(mixedLesson, new Set(["cppLab"]))).toBe(false);
    // Playable once all required Wave 2 engines are supported
    expect(isLessonRenderableOnWeb(mixedLesson, new Set(["circuitBuilder", "cppLab"]))).toBe(true);
  });

  it("returns matching LessonPlayableStatus from getLessonPlayableStatus and getPlayableStatus", () => {
    const wave2Lesson = {
      id: 1,
      subjectID: "electronics",
      wave1Ready: false,
      steps: [
        makeStep({ stepType: "info", wave1Supported: true }),
        makeStep({ stepType: "sim", wave1Supported: false, engineFamily: "oscilloscope" }),
      ],
    };

    expect(getLessonPlayableStatus(wave2Lesson)).toEqual({
      playable: false,
      status: "ios_only",
      label: IOS_ONLY_BADGE_LABEL,
    });

    expect(getLessonPlayableStatus(wave2Lesson, new Set(["oscilloscope"]))).toEqual({
      playable: true,
      status: "playable",
      label: null,
    });

    // Backwards-compatible getPlayableStatus override
    expect(getPlayableStatus({ wave1Ready: false, playable: true })).toEqual({
      playable: true,
      status: "playable",
      label: null,
    });
    expect(getPlayableStatus({ wave1Ready: true, playable: false })).toEqual({
      playable: false,
      status: "ios_only",
      label: IOS_ONLY_BADGE_LABEL,
    });
  });
});
