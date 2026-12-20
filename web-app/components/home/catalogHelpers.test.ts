import { describe, expect, it } from "vitest";
import type {
  CourseFile,
  CurriculumManifest,
  Lesson,
  SubjectSummary,
} from "@/lib/curriculum/types";
import {
  findNextPlayableLesson,
  getLessonNodeState,
  getSubjectCompletionStats,
  groupSectionsByChapter,
  partitionCatalogSubjects,
  resolveActivePlayableSubject,
} from "./catalogHelpers";
import { afterAll, beforeAll } from "vitest";
import { setWebReadinessForTests } from "@/lib/readiness/webReadiness";

// These suites test ordering and rendering logic; readiness gating has its own tests (webReadiness.test.ts).
beforeAll(() => setWebReadinessForTests("all-open"));
afterAll(() => setWebReadinessForTests(null));

function makeCoverage(lessons: number, wave1ReadyLessons: number) {
  return {
    bespokeSwiftUISteps: 0,
    declarativeSteps: lessons * 4,
    htmlExplorerSteps: 0,
    lessons,
    lottieSteps: 0,
    reusableEngineSteps: 0,
    sections: 1,
    steps: lessons * 4,
    wave1ReadyLessons,
    wave2ReadyLessons: wave1ReadyLessons,
  };
}

function makeSubject(
  overrides: Partial<SubjectSummary> & { id: string; name: string },
): SubjectSummary {
  const lessons = overrides.coverage?.lessons ?? 10;
  const wave1 = overrides.coverage?.wave1ReadyLessons ?? lessons;
  return {
    blurb: `${overrides.name} blurb`,
    icon: "cpu",
    tintHex: "#2EA8E6",
    tintDarkHex: "#136A97",
    visibleInCatalog: true,
    comingSoon: false,
    chapters: [],
    sections: [
      {
        id: `${overrides.id}-sec-1`,
        name: "Section 1",
        blurb: "Section 1 blurb",
        objective: "Learn section 1",
        subjectID: overrides.id,
        position: 0,
        lessonIDs: [101, 102, 103],
        lessonTitles: ["L1", "L2", "L3"],
        coverage: makeCoverage(lessons, wave1),
      },
    ],
    coverage: makeCoverage(lessons, wave1),
    ...overrides,
  };
}

function makeLesson(overrides: Partial<Lesson> & { id: number }): Lesson {
  return {
    title: `Lesson ${overrides.id}`,
    icon: "play.fill",
    chrome: "lesson",
    position: 0,
    sectionID: "sec-1",
    subjectID: "programming",
    lottieClips: [],
    steps: [],
    wave1Ready: true,
    wave2Ready: true,
    ...overrides,
  };
}

describe("catalogHelpers", () => {
  it("hides visibleInCatalog === false by default and includes them when includeHidden is true", () => {
    const subjects: SubjectSummary[] = [
      makeSubject({ id: "electronics", name: "Electronics", coverage: makeCoverage(123, 1) }),
      makeSubject({ id: "programming", name: "Programming", coverage: makeCoverage(67, 67) }),
      makeSubject({ id: "robotics", name: "Robotics", coverage: makeCoverage(321, 26) }),
      makeSubject({ id: "pcb", name: "PCB Design", coverage: makeCoverage(46, 0) }),
      makeSubject({
        id: "systemverilog",
        name: "SystemVerilog",
        visibleInCatalog: false,
        coverage: makeCoverage(55, 55),
      }),
    ];

    const defaultGroups = partitionCatalogSubjects(subjects, false);
    expect(defaultGroups.playable.map((s) => s.id)).toEqual([
      "programming",
      "robotics",
      "electronics",
    ]);
    expect(defaultGroups.comingToWeb.map((s) => s.id)).toEqual(["pcb"]);
    expect(defaultGroups.totalVisible).toBe(4);

    const allGroups = partitionCatalogSubjects(subjects, true);
    expect(allGroups.playable.map((s) => s.id)).toEqual([
      "programming",
      "systemverilog",
      "robotics",
      "electronics",
    ]);
    expect(allGroups.totalVisible).toBe(5);
  });

  it("intersects completedLessons accurately with a subject's manifest lessonIDs", () => {
    const subject = makeSubject({
      id: "programming",
      name: "Programming",
      sections: [
        {
          id: "s1",
          name: "S1",
          blurb: "",
          subjectID: "programming",
          position: 0,
          lessonIDs: [1, 2, 3],
          lessonTitles: ["A", "B", "C"],
          coverage: makeCoverage(3, 3),
        },
        {
          id: "s2",
          name: "S2",
          blurb: "",
          subjectID: "programming",
          position: 1,
          lessonIDs: [4, 5],
          lessonTitles: ["D", "E"],
          coverage: makeCoverage(2, 2),
        },
      ],
      coverage: makeCoverage(5, 5),
    });

    const stats = getSubjectCompletionStats(subject, [2, 4, 999]);
    expect(stats.completedCount).toBe(2);
    expect(stats.totalLessons).toBe(5);
    expect(stats.playableLessons).toBe(5);
    expect(stats.percent).toBe(40);
  });

  it("resolves active playable subject with fallback to programming", () => {
    const manifest: CurriculumManifest = {
      schemaVersion: 1,
      prereqs: [],
      totals: makeCoverage(200, 100),
      subjects: [
        makeSubject({ id: "pcb", name: "PCB", coverage: makeCoverage(46, 0) }),
        makeSubject({ id: "programming", name: "Programming", coverage: makeCoverage(67, 67) }),
        makeSubject({ id: "embedded", name: "Embedded", coverage: makeCoverage(115, 21) }),
      ],
    };

    // Skips iOS-only preferred subject, picks next playable preference
    expect(resolveActivePlayableSubject(manifest, ["pcb", "embedded"])?.id).toBe("embedded");
    // Falls back to programming when preferences are empty or non-playable
    expect(resolveActivePlayableSubject(manifest, ["pcb", undefined])?.id).toBe("programming");
  });

  it("finds next incomplete playable lesson in section order", () => {
    const subject = makeSubject({
      id: "embedded",
      name: "Embedded",
      sections: [
        {
          id: "sec-a",
          name: "Intro",
          blurb: "",
          subjectID: "embedded",
          position: 0,
          lessonIDs: [10, 11],
          lessonTitles: ["A", "B"],
          coverage: makeCoverage(2, 1),
        },
        {
          id: "sec-b",
          name: "GPIO",
          blurb: "",
          subjectID: "embedded",
          position: 1,
          lessonIDs: [12, 13],
          lessonTitles: ["C", "D"],
          coverage: makeCoverage(2, 2),
        },
      ],
    });
    const course: CourseFile = {
      schemaVersion: 1,
      subjectID: "embedded",
      subjectName: "Embedded",
      lessons: [
        makeLesson({ id: 10, sectionID: "sec-a", wave1Ready: true }),
        makeLesson({ id: 11, sectionID: "sec-a", wave1Ready: false }),
        makeLesson({ id: 12, sectionID: "sec-b", wave1Ready: true }),
        makeLesson({ id: 13, sectionID: "sec-b", wave1Ready: true }),
      ],
    };

    const res = findNextPlayableLesson(subject, course, [10]);
    expect(res.nextLesson?.id).toBe(12);
    expect(res.sectionName).toBe("GPIO");
    expect(res.completedPlayableCount).toBe(1);
    expect(res.totalPlayableCount).toBe(3);
    expect(res.allPlayableCompleted).toBe(false);
  });

  it("groups sections by chapter or falls back to a flat group when chapters are absent", () => {
    const withChapters = makeSubject({
      id: "programming",
      name: "Programming",
      chapters: [
        {
          id: "ch1",
          name: "Basics",
          blurb: "Start here",
          tintHex: "#3776AB",
          tintDarkHex: "#28587F",
          topicIDs: ["s1", "s2"],
        },
      ],
      sections: [
        {
          id: "s2",
          name: "Logic",
          blurb: "",
          chapterID: "ch1",
          subjectID: "programming",
          position: 1,
          lessonIDs: [2],
          lessonTitles: ["L2"],
          coverage: makeCoverage(1, 1),
        },
        {
          id: "s1",
          name: "Vars",
          blurb: "",
          chapterID: "ch1",
          subjectID: "programming",
          position: 0,
          lessonIDs: [1],
          lessonTitles: ["L1"],
          coverage: makeCoverage(1, 1),
        },
      ],
    });

    const grouped = groupSectionsByChapter(withChapters);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].chapter?.name).toBe("Basics");
    expect(grouped[0].sections.map((s) => s.id)).toEqual(["s1", "s2"]);

    const flatSubject = makeSubject({ id: "rf", name: "RF", chapters: [] });
    const flatGroups = groupSectionsByChapter(flatSubject);
    expect(flatGroups).toHaveLength(1);
    expect(flatGroups[0].chapter).toBeNull();
  });

  it("classifies all 4 roadmap lesson node states accurately", () => {
    const completed = new Set<number>([1]);
    expect(getLessonNodeState(makeLesson({ id: 1, wave1Ready: true }), completed, 2)).toBe(
      "completed",
    );
    expect(getLessonNodeState(makeLesson({ id: 2, wave1Ready: true }), completed, 2)).toBe(
      "next_up",
    );
    expect(getLessonNodeState(makeLesson({ id: 3, wave1Ready: true }), completed, 2)).toBe(
      "playable",
    );
    expect(getLessonNodeState(makeLesson({ id: 4, wave1Ready: false }), completed, 2)).toBe(
      "ios_only",
    );
  });
});
