// Registry of Wave 2 reusable interactive engines supported on web.
// Empty in Stages 1–5; populated in Stage 6B as Wave 2 engines ship.

import {
  getPlayableStatus,
  type Lesson,
  type LessonPlayableStatus,
  type LessonStep,
} from "./types";

export const SUPPORTED_WAVE2_ENGINES: ReadonlySet<string> = new Set<string>();

export function isStepPlayableOnWeb(
  step: LessonStep,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): boolean {
  if (step.wave1Supported === true) {
    return true;
  }
  if (typeof step.engineFamily === "string" && supportedWave2.has(step.engineFamily)) {
    return true;
  }
  if (step.stepType === "cppLab" && supportedWave2.has("cppLab")) {
    return true;
  }
  return false;
}

export function isLessonPlayableOnWeb(
  lesson: Pick<Lesson, "wave1Ready" | "steps">,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): boolean {
  if (lesson.wave1Ready === true) {
    return true;
  }
  if (Array.isArray(lesson.steps) && lesson.steps.length > 0) {
    return lesson.steps.every((step) => isStepPlayableOnWeb(step, supportedWave2));
  }
  return false;
}

export function getLessonPlayableStatus(
  lesson: Pick<Lesson, "wave1Ready" | "steps">,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): LessonPlayableStatus {
  return getPlayableStatus({
    wave1Ready: lesson.wave1Ready,
    playable: isLessonPlayableOnWeb(lesson, supportedWave2),
  });
}
