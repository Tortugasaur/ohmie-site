import { describe, expect, it } from "vitest";
import type { CourseFile, SubjectSummary } from "../curriculum/types";
import {
  DESKTOP_CHAPTER_1,
  DESKTOP_CHAPTER_1_ENTRIES,
  DESKTOP_HIDDEN_LESSON_IDS,
  DESKTOP_SECTION_1,
  desktopEntryForKey,
  desktopEntryForSource,
  desktopPreviewStorageKey,
  isHiddenOnDesktopRoadmap,
  isolatedCompletedLessons,
  nextDesktopEntry,
  withDesktopChapter1Order,
  withDesktopChapter1Titles,
} from "./desktopChapter1";
import { setPreviewBuildForTests, setWebReadinessForTests, isLessonOpenOnWeb, WEB_READINESS } from "./webReadiness";
import { getBespokeWebLessonKey } from "../lesson/bespokeLessons";

describe("desktop Chapter 1 sequence (Leo's order, Collin msg b2f0c81d1046)", () => {
  it("has 15 unique lessons in four sections of 4 / 3 / 4 / 4, numbered 1-15", () => {
    expect(DESKTOP_CHAPTER_1.map((s) => s.title)).toEqual([
      "Build Your First Circuit",
      "Voltage & Current",
      "Resistance & Ohm's Law",
      "Schematics, Ground & Real Builds",
    ]);
    expect(DESKTOP_CHAPTER_1.map((s) => s.entries.length)).toEqual([4, 3, 4, 4]);
    expect(DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.title)).toEqual([
      "Instant Loop",
      "Inside Copper & Insulation",
      "Wire Your First Circuit",
      "Ship & Debug",
      "Voltage",
      "Current",
      "Conventional vs. electron flow",
      "What is a resistor?",
      "What is an ohm?",
      "Ohm's law",
      "Reading color bands",
      "Reading schematics",
      "What is ground?",
      "Debugging with a meter",
      "Build the flashlight",
    ]);
    expect(DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(new Set(DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.key)).size).toBe(15);
    expect(new Set(DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.title)).size).toBe(15);
    expect(DESKTOP_SECTION_1.map((e) => e.key)).toEqual([
      "instant-loop",
      "inside-copper-insulation",
      "wire-first-circuit",
      "ship-and-debug",
    ]);
  });

  it("uses source ids only as references, and provenance ids never as sources", () => {
    expect(DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.sourceLessonId)).toEqual([
      0, 2, 11, null, 4, 5, 22, 205, 23, 24, 210, null, 43, 15, 17,
    ]);
    expect(desktopEntryForKey("ship-and-debug")?.replacesLessonId).toBe(28);
    expect(desktopEntryForKey("reading-schematics")?.replacesLessonId).toBe(10);
    const sources = DESKTOP_CHAPTER_1_ENTRIES.map((e) => e.sourceLessonId).filter((id) => id !== null);
    expect(new Set(sources).size).toBe(sources.length);
    for (const id of sources) expect(DESKTOP_HIDDEN_LESSON_IDS.has(id as number), String(id)).toBe(false);
    expect(desktopEntryForSource("electronics", 10)).toBeNull();
    expect(desktopEntryForSource("electronics", 28)).toBeNull();
    expect(desktopEntryForSource("electronics", 15)?.title).toBe("Debugging with a meter");
    expect(desktopEntryForSource("robotics", 0)).toBeNull();
  });

  it("hides folded, replaced, deferred and excluded lessons in Electronics only", () => {
    for (const id of [1, 3, 10, 18, 25, 26, 27, 28, 29]) expect(isHiddenOnDesktopRoadmap("electronics", id)).toBe(true);
    for (const id of [0, 2, 11, 4, 5, 22, 205, 23, 24, 210, 43, 15, 17, 45]) {
      expect(isHiddenOnDesktopRoadmap("electronics", id), String(id)).toBe(false);
    }
    expect(isHiddenOnDesktopRoadmap("robotics", 3)).toBe(false);
  });

  it("walks next across section boundaries and stops before Chapter 2", () => {
    expect(nextDesktopEntry("instant-loop")?.key).toBe("inside-copper-insulation");
    expect(nextDesktopEntry("ship-and-debug")?.key).toBe("voltage");
    expect(nextDesktopEntry("conventional-vs-electron-flow")?.key).toBe("what-is-a-resistor");
    expect(nextDesktopEntry("reading-color-bands")?.key).toBe("reading-schematics");
    expect(nextDesktopEntry("build-the-flashlight")).toBeNull();
  });

  it("keeps preview state in its own namespace", () => {
    expect(desktopPreviewStorageKey("instant-loop")).toBe("ohmie.desktopPreview.ch1.instant-loop");
    expect(desktopEntryForKey("nope")).toBeNull();
  });
});

describe("only reviewed Instant Loop is eligible, with isolated progress", () => {
  it("opens no Chapter 1 entry except Instant Loop, and only in preview builds", () => {
    setPreviewBuildForTests(true);
    const open = DESKTOP_CHAPTER_1_ENTRIES.filter(
      (e) => e.sourceLessonId !== null && isLessonOpenOnWeb("electronics", e.sourceLessonId),
    ).map((e) => e.key);
    expect(open).toEqual(["instant-loop"]);
    for (const id of DESKTOP_HIDDEN_LESSON_IDS) expect(isLessonOpenOnWeb("electronics", id), String(id)).toBe(false);
    setPreviewBuildForTests(false);
    expect(isLessonOpenOnWeb("electronics", 0)).toBe(false);
    setPreviewBuildForTests(null);
  });

  it("never opens a Chapter 1 source lesson that lacks an isolated bespoke runner", () => {
    for (const key of Object.keys(WEB_READINESS.lessons)) {
      const [subjectId, raw] = key.split(":");
      if (!desktopEntryForSource(subjectId, Number(raw))) continue;
      expect(getBespokeWebLessonKey(subjectId, Number(raw)), key).not.toBeNull();
    }
    setWebReadinessForTests(null);
  });

  it("drops synced iOS completions for every Chapter 1 id and reads the desktop store instead", () => {
    const synced = [0, 2, 3, 4, 10, 15, 17, 25, 28, 314, 2200];
    expect(isolatedCompletedLessons(synced, () => false)).toEqual([314, 2200]);
    expect(isolatedCompletedLessons(synced, (key) => key === "instant-loop" || key === "ship-and-debug")).toEqual([
      314, 2200, 0,
    ]);
  });
});

describe("display titles and desktop order", () => {
  it("renames only the Electronics source lessons, for display", () => {
    const course = {
      subjectID: "electronics",
      lessons: [0, 1, 2, 11, 15].map((id) => ({ id, title: `Old ${id}`, subjectID: "electronics" })),
    } as unknown as CourseFile;
    const out = withDesktopChapter1Titles(course);
    expect(out.lessons.map((l) => l.title)).toEqual([
      "Instant Loop",
      "Old 1",
      "Inside Copper & Insulation",
      "Wire Your First Circuit",
      "Debugging with a meter",
    ]);
    expect(out.lessons.map((l) => l.id)).toEqual([0, 1, 2, 11, 15]);
    expect(course.lessons[0].title).toBe("Old 0");
    const other = { ...course, subjectID: "robotics" };
    expect(withDesktopChapter1Titles(other)).toBe(other);
  });

  it("replaces the basics sections with the four desktop sections ahead of Chapter 2", () => {
    const section = (id: string, position: number, lessonIDs: number[], chapterID?: string) =>
      ({ id, name: id, blurb: "", position, lessonIDs, lessonTitles: [], subjectID: "electronics", chapterID }) as never;
    const subject = {
      id: "electronics",
      coverage: { lessons: 0 },
      chapters: [
        { id: "basics", name: "Basics", topicIDs: ["circuits", "circuits-move"] },
        { id: "analysis", name: "Analysis", topicIDs: ["circuits2"] },
      ],
      sections: [section("circuits2", 2, [314, 310]), section("circuits", 0, [0, 2, 3, 25, 28]), section("circuits-move", 1, [4, 43])],
    } as unknown as SubjectSummary;
    const out = withDesktopChapter1Order(subject);
    expect(out.chapters[0].topicIDs).toEqual([
      "desktop-ch1-build",
      "desktop-ch1-push-flow",
      "desktop-ch1-control",
      "desktop-ch1-real-builds",
    ]);
    const ordered = [...out.sections].sort((a, b) => a.position - b.position);
    expect(ordered.map((s) => s.id)).toEqual([
      "desktop-ch1-build",
      "desktop-ch1-push-flow",
      "desktop-ch1-control",
      "desktop-ch1-real-builds",
      "circuits2",
    ]);
    expect(ordered.flatMap((s) => s.lessonIDs)).toEqual([0, 2, 11, 4, 5, 22, 205, 23, 24, 210, 43, 15, 17, 314, 310]);
  });
});
