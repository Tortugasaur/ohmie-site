// Lessons that run on a bespoke desktop bench instead of the step-by-step LessonRunner.
// Keyed by `${subjectID}:${lessonId}` so a lesson id reused in another course never matches.
// Kept free of React imports: engines.ts (and its tests) read it to mark these lessons playable on web.

export type BespokeWebLessonKey = "switchItOn" | "insideCopperInsulation";

export const BESPOKE_WEB_LESSONS: Readonly<Record<string, BespokeWebLessonKey>> = {
  // Electronics lesson 0 "Switch it on" (iOS: OhmicDuolingoApp/Circuits1Section1.swift, id 0).
  "electronics:0": "switchItOn",
  // Electronics lesson 2, shown on desktop as Chapter 1 lesson 2 "Inside Copper & Insulation" (isolated preview store).
  "electronics:2": "insideCopperInsulation",
};

export function getBespokeWebLessonKey(
  subjectId: string | null | undefined,
  lessonId: number | null | undefined,
): BespokeWebLessonKey | null {
  if (typeof subjectId !== "string" || typeof lessonId !== "number") return null;
  return BESPOKE_WEB_LESSONS[`${subjectId}:${lessonId}`] ?? null;
}
