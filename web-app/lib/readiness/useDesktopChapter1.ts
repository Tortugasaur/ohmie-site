"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CourseFile, Lesson, SubjectSummary } from "../curriculum/types";
import {
  DESKTOP_CHAPTER_1_ENTRIES,
  DESKTOP_CHAPTER_1_SUBJECT,
  isolatedCompletedLessons,
  withDesktopChapter1Order,
  type DesktopChapter1Entry,
  type DesktopLessonKey,
} from "./desktopChapter1";
import { DESKTOP_PREVIEW_CHANGE_EVENT, desktopPreviewStore } from "./desktopPreviewStore";
import { isPreviewBuild } from "./webReadiness";

/** The desktop Chapter 1 maps replace the manifest's basics chapter in preview builds, for Electronics only. */
export function usesDesktopChapter1(subjectId: string | null | undefined): boolean {
  return subjectId === DESKTOP_CHAPTER_1_SUBJECT && isPreviewBuild();
}

/**
 * Which desktop Chapter 1 lessons are complete in this browser's isolated preview store. Re-reads after every store
 * write (same tab) and on storage events (other tabs). Empty until mounted, so server and first client render match.
 */
export function useDesktopChapter1Completion(): {
  isComplete: (key: DesktopLessonKey) => boolean;
  completedKeys: ReadonlySet<DesktopLessonKey>;
} {
  const [completedKeys, setCompletedKeys] = useState<ReadonlySet<DesktopLessonKey>>(() => new Set());

  useEffect(() => {
    const read = () =>
      setCompletedKeys(
        new Set(DESKTOP_CHAPTER_1_ENTRIES.filter((e) => desktopPreviewStore.isComplete(e.key)).map((e) => e.key)),
      );
    read();
    window.addEventListener(DESKTOP_PREVIEW_CHANGE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(DESKTOP_PREVIEW_CHANGE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  const isComplete = useCallback((key: DesktopLessonKey) => completedKeys.has(key), [completedKeys]);
  return { isComplete, completedKeys };
}

/**
 * Resume and next inputs for a subject: in preview builds Electronics walks the desktop Chapter 1 order with isolated
 * completions; everything else is unchanged.
 */
export function useDesktopOrderedProgress(
  subject: SubjectSummary | null,
  syncedCompleted: readonly number[],
): { subject: SubjectSummary | null; completedLessons: readonly number[]; isComplete: (key: DesktopLessonKey) => boolean } {
  const { isComplete } = useDesktopChapter1Completion();
  const desktop = usesDesktopChapter1(subject?.id);
  const ordered = useMemo(() => (subject && desktop ? withDesktopChapter1Order(subject) : subject), [desktop, subject]);
  const completedLessons = useMemo(
    () => (desktop ? isolatedCompletedLessons(syncedCompleted, isComplete) : syncedCompleted),
    [desktop, isComplete, syncedCompleted],
  );
  return { subject: ordered, completedLessons, isComplete };
}

/** The source lesson behind a desktop entry, when the course file has it. */
export function sourceLessonOf(entry: DesktopChapter1Entry, lessonsById: ReadonlyMap<number, Lesson>): Lesson | null {
  return entry.sourceLessonId === null ? null : (lessonsById.get(entry.sourceLessonId) ?? null);
}

export function lessonsByIdOf(course: CourseFile | null): Map<number, Lesson> {
  return new Map((course?.lessons ?? []).map((lesson) => [lesson.id, lesson]));
}
