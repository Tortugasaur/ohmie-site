// Desktop-only Section 1 roadmap (Collin, 2026-12-20, per Luigi Q6 and Q11). Preview only, not wired into any route
// yet (see docs/HANDOFF-inside-the-wire.md). Existing iOS lesson ids are source references, never repurposed, and the
// desktop lessons keep their own isolated preview state: no legacy XP, completion inheritance or migration.

export type DesktopSection1Key = "instant-loop" | "inside-copper-insulation" | "wire-first-circuit" | "ship-and-debug";

export interface DesktopSection1Entry {
  key: DesktopSection1Key;
  title: string;
  /** The Electronics lesson whose content this desktop lesson is built from; null for desktop-only lessons. */
  sourceLessonId: number | null;
  /** Provenance only: the lesson this one replaces on the desktop roadmap. Never read for progress. */
  replacesLessonId: number | null;
}

export const DESKTOP_SECTION_1: readonly DesktopSection1Entry[] = [
  { key: "instant-loop", title: "Instant Loop", sourceLessonId: 0, replacesLessonId: null },
  { key: "inside-copper-insulation", title: "Inside Copper & Insulation", sourceLessonId: 2, replacesLessonId: null },
  { key: "wire-first-circuit", title: "Wire Your First Circuit", sourceLessonId: 11, replacesLessonId: null },
  { key: "ship-and-debug", title: "Ship & Debug", sourceLessonId: null, replacesLessonId: 28 },
];

/** Folded into the lessons above (3, 10, 26) or replaced (28): hidden from the desktop roadmap, stale URLs guarded. */
export const DESKTOP_HIDDEN_LESSON_IDS: ReadonlySet<number> = new Set([3, 10, 26, 28]);

/** Genuine upcoming lessons kept on the roadmap, gray and disabled: 15 Section 4 debugging, 17 Build the flashlight. */
export const DESKTOP_UPCOMING_LESSON_IDS: ReadonlySet<number> = new Set([15, 17]);

export function isHiddenOnDesktopRoadmap(subjectId: string, lessonId: number): boolean {
  return subjectId === "electronics" && DESKTOP_HIDDEN_LESSON_IDS.has(lessonId);
}

export function desktopEntryForKey(key: string): DesktopSection1Entry | null {
  return DESKTOP_SECTION_1.find((entry) => entry.key === key) ?? null;
}

/** Preview completion lives under its own storage namespace so nothing is shared with iOS lesson progress. */
export function desktopPreviewStorageKey(key: DesktopSection1Key): string {
  return `ohmie.desktopPreview.section1.${key}`;
}
