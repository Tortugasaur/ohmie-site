import { afterEach, describe, expect, it } from "vitest";
import { getLessonNodeState, findNextPlayableLesson } from "@/components/home/catalogHelpers";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import type { CourseFile, Lesson, SubjectSummary } from "@/lib/curriculum/types";
import {
  FEATURE_GUEST_BREADBOARD,
  WEB_READINESS,
  isCourseOpenOnWeb,
  isFeatureOpenOnWeb,
  isLabOpenOnWeb,
  isLessonOpenOnWeb,
  openLessonKeys,
  setPreviewBuildForTests,
  setWebReadinessForTests,
} from "./webReadiness";

function lesson(overrides: Partial<Lesson>): Lesson {
  return {
    id: 1,
    title: "A lesson",
    icon: "bolt.fill",
    chrome: "lesson",
    position: 0,
    sectionID: "circuits",
    subjectID: "electronics",
    lottieClips: [],
    wave1Ready: true,
    wave2Ready: true,
    steps: [],
    ...overrides,
  } as Lesson;
}

const SWITCH_ON_PREVIEW = {
  courses: { electronics: "ready" as const },
  lessons: { "electronics:0": "preview" as const },
  labs: {},
  features: {},
};

afterEach(() => {
  setPreviewBuildForTests(null);
  setWebReadinessForTests(null);
});

describe("web readiness defaults to unavailable", () => {
  it("opens only Electronics as a course and only the reviewed Switch it on bench (Instant Loop), as preview", () => {
    expect(Object.keys(WEB_READINESS.courses)).toEqual(["electronics"]);
    expect(WEB_READINESS.lessons).toEqual({ "electronics:0": "preview" });
    setPreviewBuildForTests(true);
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(true);
    setPreviewBuildForTests(false);
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(false);
    setPreviewBuildForTests(null);
    expect(isCourseOpenOnWeb("electronics")).toBe(true);
    for (const id of ["programming", "robotics", "arduino-coding", "embedded", "calculus1", ""]) {
      expect(isCourseOpenOnWeb(id), id).toBe(false);
    }
  });

  it("keeps every other Electronics Chapter 1 lesson closed, including 23 What is an ohm?", () => {
    for (const id of [2, 3, 25, 28, 4, 43, 5, 22, 205, 23, 45, 210, 24, 10, 26, 11, 15, 17]) {
      expect(isLessonOpenOnWeb("electronics", id), String(id)).toBe(false);
    }
  });

  it("refuses lessons with a missing subject or id, and the same id in another course", () => {
    expect(isLessonOpenOnWeb(undefined, 0)).toBe(false);
    expect(isLessonOpenOnWeb("electronics", undefined)).toBe(false);
    expect(isLessonOpenOnWeb("electronics", Number.NaN)).toBe(false);
    expect(isLessonOpenOnWeb("programming", 0)).toBe(false);
  });

  it("shows no lab and no breadboard simulator as open", () => {
    for (const id of ["pcb-explorer", "robot-arm", "logic-lab", "PCBExplorer"]) {
      expect(isLabOpenOnWeb(id), id).toBe(false);
    }
    expect(isFeatureOpenOnWeb(FEATURE_GUEST_BREADBOARD)).toBe(false);
  });
});

describe("preview status", () => {
  it("opens a preview lesson in development and preview builds", () => {
    setWebReadinessForTests(SWITCH_ON_PREVIEW);
    setPreviewBuildForTests(true);
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(true);
    expect(openLessonKeys()).toEqual([{ subjectId: "electronics", lessonId: 0 }]);
  });

  it("keeps a preview lesson closed in a production build until it is promoted to ready", () => {
    setWebReadinessForTests(SWITCH_ON_PREVIEW);
    setPreviewBuildForTests(false);
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(false);
    expect(isCourseOpenOnWeb("electronics")).toBe(true);
    expect(openLessonKeys()).toEqual([]);
  });

  it("needs the course open as well as the lesson", () => {
    setWebReadinessForTests({ courses: {}, lessons: { "electronics:0": "ready" }, labs: {}, features: {} });
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(false);
  });
});

describe("gates reach every path to a runner", () => {
  it("blocks a Wave 1 ready lesson that is not listed (the old runner path)", () => {
    const programming = lesson({ id: 7, subjectID: "programming", wave1Ready: true });
    expect(isLessonPlayableOnWeb(programming)).toBe(false);
    const electronicsOther = lesson({ id: 2, subjectID: "electronics", wave1Ready: true });
    expect(isLessonPlayableOnWeb(electronicsOther)).toBe(false);
  });

  it("opens Switch it on through the bespoke bench once listed, although its exported steps are SwiftUI-only", () => {
    setWebReadinessForTests(SWITCH_ON_PREVIEW);
    const switchItOn = lesson({ id: 0, subjectID: "electronics", wave1Ready: false });
    expect(isLessonPlayableOnWeb(switchItOn)).toBe(true);
  });

  it("never offers a closed lesson as next or resume, even when progress says it was completed", () => {
    const lessons = [
      lesson({ id: 0, subjectID: "electronics", wave1Ready: false }),
      lesson({ id: 2, subjectID: "electronics", wave1Ready: true }),
      lesson({ id: 3, subjectID: "electronics", wave1Ready: true }),
    ];
    const course = { subjectID: "electronics", subjectName: "Electronics", lessons } as unknown as CourseFile;
    const subject = {
      id: "electronics",
      name: "Electronics",
      sections: [{ id: "circuits", name: "Charge & Electrons", lessonIDs: [0, 2, 3] }],
      chapters: [],
      coverage: { lessons: 3 },
    } as unknown as SubjectSummary;

    // Completed Switch it on (synced from iOS): nothing else is open, so there is no next lesson to jump to.
    const next = findNextPlayableLesson(subject, course, [0]);
    expect(next.nextLesson?.id ?? null).not.toBe(2);
    expect(next.nextLesson?.id ?? null).not.toBe(3);

    // A lesson completed on iOS but closed on the web stays closed on the roadmap.
    expect(getLessonNodeState(lessons[1], new Set([2]), null)).toBe("ios_only");
  });
});
