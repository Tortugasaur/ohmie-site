import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import type {
  ChapterSummary,
  CourseFile,
  CurriculumManifest,
  Lesson,
  SectionSummary,
  SubjectSummary,
} from "@/lib/curriculum/types";

export type CatalogFilter = "all" | "playable" | "coming";

export interface CatalogGroups {
  playable: SubjectSummary[];
  comingToWeb: SubjectSummary[];
  totalVisible: number;
}

/**
 * Filters subjects according to `visibleInCatalog` (unless `includeHidden` / `?all=1`),
 * sorts playable subjects first in descending `wave1ReadyLessons` order, and splits
 * into web-playable vs iOS-only / coming-to-web buckets.
 */
export function partitionCatalogSubjects(
  subjects: SubjectSummary[],
  includeHidden = false,
): CatalogGroups {
  const visible = subjects.filter(
    (subject) => includeHidden || subject.visibleInCatalog !== false,
  );

  const playable = visible
    .filter((subject) => subject.coverage.wave1ReadyLessons > 0)
    .sort((a, b) => b.coverage.wave1ReadyLessons - a.coverage.wave1ReadyLessons);

  const comingToWeb = visible.filter(
    (subject) => subject.coverage.wave1ReadyLessons <= 0,
  );

  return {
    playable,
    comingToWeb,
    totalVisible: visible.length,
  };
}

export interface SubjectCompletionStats {
  completedCount: number;
  totalLessons: number;
  playableLessons: number;
  percent: number;
}

/**
 * Intersects `completedLessons` from ProgressSync snapshot against all `lessonIDs`
 * listed in `subject.sections`.
 */
export function getSubjectCompletionStats(
  subject: SubjectSummary,
  completedLessons: readonly number[],
): SubjectCompletionStats {
  const completedSet = new Set(completedLessons);
  const lessonIds = new Set<number>();
  for (const section of subject.sections) {
    for (const id of section.lessonIDs) {
      lessonIds.add(id);
    }
  }

  let completedCount = 0;
  for (const id of lessonIds) {
    if (completedSet.has(id)) {
      completedCount += 1;
    }
  }

  const totalLessons = lessonIds.size || subject.coverage.lessons;
  const playableLessons = subject.coverage.wave1ReadyLessons;
  const denom = totalLessons > 0 ? totalLessons : 1;
  const percent = Math.min(100, Math.round((completedCount / denom) * 100));

  return {
    completedCount,
    totalLessons,
    playableLessons,
    percent,
  };
}

/**
 * Picks the learner's active playable subject from `lastActiveTopicID` -> `selectedTopicID`
 * -> `"programming"` -> first visible playable subject.
 */
export function resolveActivePlayableSubject(
  manifest: CurriculumManifest,
  preferredIds: Array<string | undefined | null>,
): SubjectSummary | null {
  const byId = new Map(manifest.subjects.map((s) => [s.id, s]));

  for (const candidate of preferredIds) {
    if (!candidate) continue;
    const match = byId.get(candidate);
    if (match && match.coverage.wave1ReadyLessons > 0) {
      return match;
    }
  }

  const programming = byId.get("programming");
  if (programming && programming.coverage.wave1ReadyLessons > 0) {
    return programming;
  }

  return (
    manifest.subjects.find(
      (s) => s.visibleInCatalog !== false && s.coverage.wave1ReadyLessons > 0,
    ) ?? null
  );
}

/**
 * Orders a course's lessons by section position in `subject.sections` and then
 * by order within `section.lessonIDs` (falling back to lesson `position`).
 */
export function orderCourseLessons(
  subject: SubjectSummary,
  course: CourseFile,
): Lesson[] {
  const lessonMap = new Map<number, Lesson>(
    course.lessons.map((lesson) => [lesson.id, lesson]),
  );
  const ordered: Lesson[] = [];
  const seen = new Set<number>();

  const sortedSections = [...subject.sections].sort(
    (a, b) => a.position - b.position,
  );

  for (const section of sortedSections) {
    for (const lessonId of section.lessonIDs) {
      const lesson = lessonMap.get(lessonId);
      if (lesson && !seen.has(lesson.id)) {
        seen.add(lesson.id);
        ordered.push(lesson);
      }
    }
  }

  for (const lesson of course.lessons) {
    if (!seen.has(lesson.id)) {
      seen.add(lesson.id);
      ordered.push(lesson);
    }
  }

  return ordered;
}

export interface NextPlayableLessonResult {
  nextLesson: Lesson | null;
  sectionName: string | null;
  completedPlayableCount: number;
  totalPlayableCount: number;
  allPlayableCompleted: boolean;
}

export function findNextPlayableLesson(
  subject: SubjectSummary,
  course: CourseFile,
  completedLessons: readonly number[],
): NextPlayableLessonResult {
  const ordered = orderCourseLessons(subject, course);
  const playable = ordered.filter((lesson) => isLessonPlayableOnWeb(lesson));
  const completedSet = new Set(completedLessons);

  const completedPlayableCount = playable.filter((l) =>
    completedSet.has(l.id),
  ).length;
  const firstIncomplete =
    playable.find((l) => !completedSet.has(l.id)) ?? null;
  const allPlayableCompleted =
    playable.length > 0 && firstIncomplete === null;
  const targetLesson = firstIncomplete ?? playable[0] ?? null;

  const sectionName = targetLesson
    ? subject.sections.find((s) => s.id === targetLesson.sectionID)?.name ??
      null
    : null;

  return {
    nextLesson: targetLesson,
    sectionName,
    completedPlayableCount,
    totalPlayableCount: playable.length,
    allPlayableCompleted,
  };
}

export interface ChapterSectionGroup {
  chapter: ChapterSummary | null;
  sections: SectionSummary[];
}

/**
 * Groups `subject.sections` under `subject.chapters` when chapters exist,
 * preserving chapter order and section `position` order.
 */
export function groupSectionsByChapter(
  subject: SubjectSummary,
): ChapterSectionGroup[] {
  const sortedSections = [...subject.sections].sort(
    (a, b) => a.position - b.position,
  );

  if (subject.chapters.length === 0) {
    return sortedSections.length > 0
      ? [{ chapter: null, sections: sortedSections }]
      : [];
  }

  const assigned = new Set<string>();
  const groups: ChapterSectionGroup[] = [];

  for (const chapter of subject.chapters) {
    const topicSet = new Set(chapter.topicIDs);
    const matching = sortedSections.filter(
      (section) =>
        !assigned.has(section.id) &&
        (section.chapterID === chapter.id || topicSet.has(section.id)),
    );
    for (const section of matching) {
      assigned.add(section.id);
    }
    if (matching.length > 0) {
      groups.push({ chapter, sections: matching });
    }
  }

  const leftovers = sortedSections.filter((s) => !assigned.has(s.id));
  if (leftovers.length > 0) {
    groups.push({ chapter: null, sections: leftovers });
  }

  return groups;
}

export type LessonNodeState = "completed" | "next_up" | "playable" | "ios_only";

export function getLessonNodeState(
  lesson: Pick<Lesson, "id" | "wave1Ready" | "steps">,
  completedSet: ReadonlySet<number>,
  nextUpLessonId: number | null,
): LessonNodeState {
  if (!isLessonPlayableOnWeb(lesson)) {
    return "ios_only";
  }
  if (completedSet.has(lesson.id)) {
    return "completed";
  }
  if (nextUpLessonId === lesson.id) {
    return "next_up";
  }
  return "playable";
}
