// Desktop Electronics Chapter 1: the one sequence model for Home's Chapter 1 map, the Courses roadmap, counts, resume,
// next and the in-lesson Up Next card (Collin, 2026-12-20, msgs f735b4d380af, 357e0fa71d4e, 8a002ff815a9,
// b2f0c81d1046, 8ca01667fb58; Leo's order, Darren's structural review; ohmie-brain D-1900). Preview builds only.
//
// 15 lessons in four sections (4 / 3 / 4 / 4), numbered 1-15 across the chapter, then Chapter 2. Every entry has its
// own desktop key and isolated preview progress (lib/readiness/desktopPreviewStore.ts): no legacy XP, completion
// inheritance, migration or shared completion writes. Existing Electronics lesson ids are source references only and
// are never repurposed; desktop-only lessons carry a provenance id that is never read for progress. Whether an entry
// opens is still decided by lib/readiness/webReadiness.ts through its source lesson.

import type { CourseFile, SubjectSummary } from "../curriculum/types";

export type DesktopLessonKey =
  | "instant-loop"
  | "inside-copper-insulation"
  | "wire-first-circuit"
  | "ship-and-debug"
  | "voltage"
  | "current"
  | "conventional-vs-electron-flow"
  | "what-is-a-resistor"
  | "what-is-an-ohm"
  | "ohms-law"
  | "reading-color-bands"
  | "reading-schematics"
  | "what-is-ground"
  | "debugging-with-a-meter"
  | "build-the-flashlight";

export interface DesktopChapter1Entry {
  key: DesktopLessonKey;
  title: string;
  /** 1-15 across the chapter (continuous, so numbers never repeat between sections). */
  number: number;
  sectionId: string;
  /** The Electronics lesson this desktop lesson is built from and gated by; null for desktop-only lessons. */
  sourceLessonId: number | null;
  /** Provenance only: the lesson this one replaces. Never read for progress, never opened. */
  replacesLessonId: number | null;
  /** Leo's Up Next teaser for this lesson, shown on the previous lesson's recap. */
  teaser?: string;
}

export interface DesktopChapter1Section {
  id: string;
  number: number;
  title: string;
  /** Provisional desktop subtitle (web copy, not Leo's), same on Home and Courses. */
  subtitle: string;
  entries: readonly DesktopChapter1Entry[];
}

/** The basics chapter in the Electronics manifest, which this model replaces on the desktop maps. */
export const DESKTOP_CHAPTER_1_ID = "basics";
export const DESKTOP_CHAPTER_1_SUBJECT = "electronics";

type EntrySeed = Omit<DesktopChapter1Entry, "number" | "sectionId">;
type SectionSeed = Omit<DesktopChapter1Section, "number" | "entries"> & { entries: EntrySeed[] };

const SEEDS: SectionSeed[] = [
  {
    id: "desktop-ch1-build",
    title: "Build Your First Circuit",
    subtitle: "Close a loop, look inside copper, wire an LED on a breadboard, then find and fix faults.",
    entries: [
      { key: "instant-loop", title: "Instant Loop", sourceLessonId: 0, replacesLessonId: null },
      {
        key: "inside-copper-insulation",
        title: "Inside Copper & Insulation",
        sourceLessonId: 2,
        replacesLessonId: null,
        teaser:
          "Strip a disconnected virtual wire sample, test plus-minus pull, and sort conductors from insulators on the bench.",
      },
      {
        key: "wire-first-circuit",
        title: "Wire Your First Circuit",
        sourceLessonId: 11,
        replacesLessonId: null,
        teaser:
          "Meet the breadboard's hidden strips and one-way LED, then wire your first glowing workbench circuit from scratch.",
      },
      { key: "ship-and-debug", title: "Ship & Debug", sourceLessonId: null, replacesLessonId: 28 },
    ],
  },
  {
    id: "desktop-ch1-push-flow",
    title: "Voltage & Current",
    subtitle: "Measure the push and the flow behind the circuit you built.",
    entries: [
      {
        key: "voltage",
        title: "Voltage",
        sourceLessonId: 4,
        replacesLessonId: null,
        teaser:
          "Measure what voltage actually pushes so you can predict current changes, stay inside part limits, and size circuits with confidence.",
      },
      { key: "current", title: "Current", sourceLessonId: 5, replacesLessonId: null },
      { key: "conventional-vs-electron-flow", title: "Conventional vs. electron flow", sourceLessonId: 22, replacesLessonId: null },
    ],
  },
  {
    id: "desktop-ch1-control",
    title: "Resistance & Ohm's Law",
    subtitle: "Control current with resistors, predict it with Ohm's law, then read real parts.",
    entries: [
      { key: "what-is-a-resistor", title: "What is a resistor?", sourceLessonId: 205, replacesLessonId: null },
      { key: "what-is-an-ohm", title: "What is an ohm?", sourceLessonId: 23, replacesLessonId: null },
      { key: "ohms-law", title: "Ohm's law", sourceLessonId: 24, replacesLessonId: null },
      { key: "reading-color-bands", title: "Reading color bands", sourceLessonId: 210, replacesLessonId: null },
    ],
  },
  {
    id: "desktop-ch1-real-builds",
    title: "Schematics, Ground & Real Builds",
    subtitle: "Read schematics, pick a ground reference, debug with a meter and build a flashlight.",
    entries: [
      { key: "reading-schematics", title: "Reading schematics", sourceLessonId: null, replacesLessonId: 10 },
      { key: "what-is-ground", title: "What is ground?", sourceLessonId: 43, replacesLessonId: null },
      { key: "debugging-with-a-meter", title: "Debugging with a meter", sourceLessonId: 15, replacesLessonId: null },
      { key: "build-the-flashlight", title: "Build the flashlight", sourceLessonId: 17, replacesLessonId: null },
    ],
  },
];

export const DESKTOP_CHAPTER_1: readonly DesktopChapter1Section[] = (() => {
  let number = 0;
  return SEEDS.map((section, index) => ({
    ...section,
    number: index + 1,
    entries: section.entries.map((entry) => ({ ...entry, number: ++number, sectionId: section.id })),
  }));
})();

/** All 15 entries in chapter order. */
export const DESKTOP_CHAPTER_1_ENTRIES: readonly DesktopChapter1Entry[] = DESKTOP_CHAPTER_1.flatMap((s) => s.entries);

/** Section 1 alone (the bespoke benches): Instant Loop, Inside Copper & Insulation, Wire Your First Circuit, Ship & Debug. */
export const DESKTOP_SECTION_1: readonly DesktopChapter1Entry[] = DESKTOP_CHAPTER_1[0].entries;

/**
 * Off the desktop path: folded into the lessons above (3, 26), replaced (10, 28: provenance only), deferred static
 * charge (25), and the excluded 1, 18, 27, 29. Hidden from both maps; their stale URLs show Coming soon, never a runner.
 */
export const DESKTOP_HIDDEN_LESSON_IDS: ReadonlySet<number> = new Set([1, 3, 10, 18, 25, 26, 27, 28, 29]);

/** Every Electronics lesson id the desktop chapter takes over: sources, provenance and hidden ones. */
const CHAPTER_1_LESSON_IDS: ReadonlySet<number> = new Set([
  ...DESKTOP_HIDDEN_LESSON_IDS,
  ...DESKTOP_CHAPTER_1_ENTRIES.flatMap((e) => [e.sourceLessonId, e.replacesLessonId]).filter(
    (id): id is number => id !== null,
  ),
]);

/** True for every Electronics id the desktop chapter takes over (sources, provenance, hidden). */
export function isDesktopChapter1LessonId(subjectId: string | null | undefined, lessonId: number): boolean {
  return subjectId === DESKTOP_CHAPTER_1_SUBJECT && CHAPTER_1_LESSON_IDS.has(lessonId);
}

export function isHiddenOnDesktopRoadmap(subjectId: string | null | undefined, lessonId: number): boolean {
  return subjectId === DESKTOP_CHAPTER_1_SUBJECT && DESKTOP_HIDDEN_LESSON_IDS.has(lessonId);
}

export function desktopEntryForKey(key: string): DesktopChapter1Entry | null {
  return DESKTOP_CHAPTER_1_ENTRIES.find((entry) => entry.key === key) ?? null;
}

/** The desktop lesson built from this Electronics lesson id, if any. Provenance ids (10, 28) never match. */
export function desktopEntryForSource(
  subjectId: string | null | undefined,
  lessonId: number | null | undefined,
): DesktopChapter1Entry | null {
  if (subjectId !== DESKTOP_CHAPTER_1_SUBJECT || typeof lessonId !== "number") return null;
  return DESKTOP_CHAPTER_1_ENTRIES.find((entry) => entry.sourceLessonId === lessonId) ?? null;
}

/** The entry after this one, crossing section boundaries; null after Build the flashlight (Chapter 2 follows). */
export function nextDesktopEntry(key: DesktopLessonKey): DesktopChapter1Entry | null {
  const index = DESKTOP_CHAPTER_1_ENTRIES.findIndex((entry) => entry.key === key);
  return index >= 0 ? (DESKTOP_CHAPTER_1_ENTRIES[index + 1] ?? null) : null;
}

export function desktopSectionOf(entry: DesktopChapter1Entry): DesktopChapter1Section {
  return DESKTOP_CHAPTER_1.find((section) => section.id === entry.sectionId) ?? DESKTOP_CHAPTER_1[0];
}

/** Preview completion lives under its own storage namespace so nothing is shared with iOS lesson progress. */
export function desktopPreviewStorageKey(key: DesktopLessonKey): string {
  return `ohmie.desktopPreview.ch1.${key}`;
}

/**
 * Display names only: the Electronics lessons that carry a desktop lesson show its title (lesson 0 reads
 * "Instant Loop", 15 reads "Debugging with a meter"). Ids, steps and the canonical course file are untouched. The
 * loader applies this in preview builds.
 */
export function withDesktopChapter1Titles(course: CourseFile): CourseFile {
  if (course.subjectID !== DESKTOP_CHAPTER_1_SUBJECT) return course;
  let changed = false;
  const lessons = course.lessons.map((lesson) => {
    const entry = desktopEntryForSource(course.subjectID, lesson.id);
    if (!entry || lesson.title === entry.title) return lesson;
    changed = true;
    return { ...lesson, title: entry.title };
  });
  return changed ? { ...course, lessons } : course;
}

/**
 * The Electronics summary with the basics chapter's sections replaced by the four desktop sections (source lessons
 * only, in desktop order), so resume and next walk the desktop sequence and then Chapter 2. Hidden lessons drop out.
 */
export function withDesktopChapter1Order(subject: SubjectSummary): SubjectSummary {
  if (subject.id !== DESKTOP_CHAPTER_1_SUBJECT) return subject;
  const chapter = subject.chapters.find((c) => c.id === DESKTOP_CHAPTER_1_ID);
  if (!chapter) return subject;
  const oldTopics = new Set(chapter.topicIDs);
  const kept = subject.sections.filter((s) => !oldTopics.has(s.id) && s.chapterID !== DESKTOP_CHAPTER_1_ID);
  const firstPosition = Math.min(
    ...subject.sections.filter((s) => oldTopics.has(s.id)).map((s) => s.position),
    ...kept.map((s) => s.position),
  );
  const desktopSections = DESKTOP_CHAPTER_1.map((section, index) => {
    const sourced = section.entries.filter((e) => e.sourceLessonId !== null);
    return {
      id: section.id,
      name: section.title,
      blurb: section.subtitle,
      chapterID: DESKTOP_CHAPTER_1_ID,
      chapterName: chapter.name,
      subjectID: subject.id,
      // Before every other chapter's sections, in desktop order.
      position: firstPosition - DESKTOP_CHAPTER_1.length + index,
      lessonIDs: sourced.map((e) => e.sourceLessonId as number),
      lessonTitles: sourced.map((e) => e.title),
      coverage: { ...subject.coverage, lessons: section.entries.length },
    };
  });
  return {
    ...subject,
    chapters: subject.chapters.map((c) =>
      c.id === DESKTOP_CHAPTER_1_ID ? { ...c, topicIDs: desktopSections.map((s) => s.id) } : c,
    ),
    sections: [...desktopSections, ...kept],
  };
}

/**
 * Completed lesson ids for the desktop maps: Chapter 1 ids come only from the isolated preview store (keyed by
 * desktop key), never from synced iOS progress; other chapters keep the synced list.
 */
export function isolatedCompletedLessons(
  syncedCompleted: readonly number[],
  isDesktopComplete: (key: DesktopLessonKey) => boolean,
): number[] {
  const out = syncedCompleted.filter((id) => !CHAPTER_1_LESSON_IDS.has(id));
  for (const entry of DESKTOP_CHAPTER_1_ENTRIES) {
    if (entry.sourceLessonId !== null && isDesktopComplete(entry.key)) out.push(entry.sourceLessonId);
  }
  return out;
}
