// Registry of Wave 2 reusable interactive engines supported on web.
// Empty in Stages 1–5; populated in Stage 6B as Wave 2 engines ship.

import { getBespokeWebLessonKey } from "../lesson/bespokeLessons";
import { isLessonOpenOnWeb } from "../readiness/webReadiness";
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

/**
 * Whether the web app has a renderer for every step of this lesson (Wave 1 steps, supported Wave 2 engines, or a
 * bespoke desktop bench). Says nothing about whether the lesson may be opened: see isLessonPlayableOnWeb.
 */
export function isLessonRenderableOnWeb(
  lesson: Pick<Lesson, "wave1Ready" | "steps"> & Partial<Pick<Lesson, "id" | "subjectID">>,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): boolean {
  if (lesson.wave1Ready === true) {
    return true;
  }
  // A bespoke desktop bench replaces this lesson's SwiftUI benches wholesale.
  if (getBespokeWebLessonKey(lesson.subjectID, lesson.id) !== null) {
    return true;
  }
  if (Array.isArray(lesson.steps) && lesson.steps.length > 0) {
    return lesson.steps.every((step) => isStepPlayableOnWeb(step, supportedWave2));
  }
  return false;
}

/**
 * Whether a learner may open this lesson on the web: it must render AND be listed open in the readiness source
 * (lib/readiness/webReadiness.ts). Lessons without a subject and id are never open. Every route, roadmap, resume and
 * next-lesson path goes through this, so an unlisted lesson cannot reach a runner.
 */
export function isLessonPlayableOnWeb(
  lesson: Pick<Lesson, "wave1Ready" | "steps"> & Partial<Pick<Lesson, "id" | "subjectID">>,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): boolean {
  return (
    isLessonOpenOnWeb(lesson.subjectID, lesson.id) && isLessonRenderableOnWeb(lesson, supportedWave2)
  );
}

export function getLessonPlayableStatus(
  lesson: Pick<Lesson, "wave1Ready" | "steps"> & Partial<Pick<Lesson, "id" | "subjectID">>,
  supportedWave2: ReadonlySet<string> = SUPPORTED_WAVE2_ENGINES,
): LessonPlayableStatus {
  return getPlayableStatus({
    wave1Ready: lesson.wave1Ready,
    playable: isLessonPlayableOnWeb(lesson, supportedWave2),
  });
}
