// "Next lesson" after finishing one, shared by /learn and /try. Preview builds walk Electronics in the desktop
// Chapter 1 order (15 lessons, crossing section boundaries, hidden lessons skipped), then the rest of the course.

import {
  DESKTOP_CHAPTER_1_ENTRIES,
  DESKTOP_CHAPTER_1_SUBJECT,
  isDesktopChapter1LessonId,
} from "../readiness/desktopChapter1";
import { isPreviewBuild } from "../readiness/webReadiness";
import { isLessonPlayableOnWeb } from "./engines";
import type { CourseFile, Lesson } from "./types";

export function lessonOrderForNext(course: CourseFile): Lesson[] {
  if (course.subjectID !== DESKTOP_CHAPTER_1_SUBJECT || !isPreviewBuild()) return course.lessons;
  const byId = new Map(course.lessons.map((lesson) => [lesson.id, lesson]));
  const chapterOne = DESKTOP_CHAPTER_1_ENTRIES.map((e) => (e.sourceLessonId === null ? null : byId.get(e.sourceLessonId)))
    .filter((lesson): lesson is Lesson => Boolean(lesson));
  const rest = course.lessons.filter((lesson) => !isDesktopChapter1LessonId(course.subjectID, lesson.id));
  return [...chapterOne, ...rest];
}

export function findNextPlayableInCourse(course: CourseFile, currentLessonId: number): number | null {
  const order = lessonOrderForNext(course);
  const currentIdx = order.findIndex((item) => item.id === currentLessonId);
  const start = currentIdx >= 0 ? currentIdx + 1 : 0;
  for (let i = start; i < order.length; i++) {
    const candidate = order[i];
    if (candidate.id !== currentLessonId && isLessonPlayableOnWeb(candidate)) return candidate.id;
  }
  return null;
}
