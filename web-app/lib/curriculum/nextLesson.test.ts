import { afterEach, describe, expect, it } from "vitest";
import { setPreviewBuildForTests, setWebReadinessForTests } from "../readiness/webReadiness";
import { findNextPlayableInCourse, lessonOrderForNext } from "./nextLesson";
import type { CourseFile } from "./types";

// Old course-file order, with folded and hidden lessons mixed in.
const IDS = [0, 2, 3, 25, 28, 4, 43, 5, 22, 205, 23, 210, 24, 10, 26, 11, 15, 17, 314, 310];
const course = {
  subjectID: "electronics",
  lessons: IDS.map((id) => ({ id, title: `L${id}`, subjectID: "electronics", steps: [], wave1Ready: true })),
} as unknown as CourseFile;

afterEach(() => {
  setPreviewBuildForTests(null);
  setWebReadinessForTests(null);
});

describe("next lesson follows the desktop Chapter 1 order in preview builds", () => {
  it("orders the 13 sourced desktop lessons first, drops hidden ones, then Chapter 2", () => {
    setPreviewBuildForTests(true);
    expect(lessonOrderForNext(course).map((l) => l.id)).toEqual([0, 2, 11, 4, 5, 22, 205, 23, 24, 210, 43, 15, 17, 314, 310]);
    setPreviewBuildForTests(false);
    expect(lessonOrderForNext(course).map((l) => l.id)).toEqual(IDS);
  });

  it("crosses section boundaries and never lands on a closed lesson", () => {
    setPreviewBuildForTests(true);
    // Only Instant Loop is open today: nothing comes next.
    expect(findNextPlayableInCourse(course, 0)).toBeNull();
    // With everything open, next walks the desktop order across sections and into Chapter 2.
    setWebReadinessForTests("all-open");
    expect(findNextPlayableInCourse(course, 0)).toBe(2);
    expect(findNextPlayableInCourse(course, 11)).toBe(4);
    expect(findNextPlayableInCourse(course, 22)).toBe(205);
    expect(findNextPlayableInCourse(course, 210)).toBe(43);
    expect(findNextPlayableInCourse(course, 17)).toBe(314);
  });
});
