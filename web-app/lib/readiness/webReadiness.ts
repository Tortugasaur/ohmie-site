// The one source of truth for what the desktop web app may open. Keyed by stable ids, and everything not listed
// is unavailable: it shows as "Coming soon" and cannot be started by click, keyboard, resume, next, guest preview,
// a direct URL or stale progress synced from iOS. Every gate in the app reads these functions.
//
// Status:
//   "ready"   open in every build.
//   "preview" open only in development and preview builds (vite dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true);
//             a production build treats it as unavailable until it is promoted to "ready" after review.
//
// Lesson ids are `${subjectID}:${lessonId}` so an id reused in another course never matches.

export type ReadinessStatus = "ready" | "preview";

export interface WebReadiness {
  courses: Readonly<Record<string, ReadinessStatus>>;
  lessons: Readonly<Record<string, ReadinessStatus>>;
  labs: Readonly<Record<string, ReadinessStatus>>;
  features: Readonly<Record<string, ReadinessStatus>>;
}

export const WEB_READINESS: WebReadiness = {
  courses: {
    // Browsable so learners can see Chapter 1; each lesson inside is still gated on its own.
    electronics: "ready",
  },
  lessons: {
    // "Switch it on" bench, shown on desktop as Section 1 "Instant Loop". Leo and Darren passed it at a5907a1; open in
    // the private development preview only, with its result in the isolated desktop preview store (Collin, 2026-12-20,
    // msg f5ca35e06b8a). Every other lesson stays closed until its own review.
    "electronics:0": "preview",
  },
  labs: {
    // None verified on desktop yet: PCB Explorer, Robot Arm and Logic Lab show as Coming soon.
  },
  features: {
    // No breadboard simulator exists in the web app yet; Home shows a disabled preview card.
  },
};

export const COMING_SOON_LABEL = "Coming soon";

/** Stable feature ids referenced by the UI. */
export const FEATURE_GUEST_BREADBOARD = "guest-breadboard-sim";

let previewBuildOverride: boolean | null = null;

/** Tests only: pretend to be a production (false) or preview (true) build; null restores the real check. */
export function setPreviewBuildForTests(value: boolean | null): void {
  previewBuildOverride = value;
}

export function isPreviewBuild(): boolean {
  if (previewBuildOverride !== null) return previewBuildOverride;
  // Static reads on purpose: the bundler inlines both at build time, so a production bundle has no runtime switch.
  if (process.env.NEXT_PUBLIC_WEB_PREVIEW_CONTENT === "true") return true;
  return process.env.NODE_ENV !== "production";
}

let testOverride: WebReadiness | "all-open" | null = null;

/**
 * Tests only: swap the table, or pass "all-open" so suites that test ordering or rendering logic are not also
 * testing readiness. Pass null to restore the real table.
 */
export function setWebReadinessForTests(readiness: WebReadiness | "all-open" | null): void {
  testOverride = readiness;
}

const ALL_OPEN = new Proxy({} as Record<string, ReadinessStatus>, { get: () => "ready" });

function table(): WebReadiness {
  if (testOverride === "all-open") {
    return { courses: ALL_OPEN, lessons: ALL_OPEN, labs: ALL_OPEN, features: ALL_OPEN };
  }
  return testOverride ?? WEB_READINESS;
}

function isOpen(status: ReadinessStatus | undefined): boolean {
  if (status === "ready") return true;
  if (status === "preview") return isPreviewBuild();
  return false;
}

export function lessonReadinessKey(subjectId: string, lessonId: number): string {
  return `${subjectId}:${lessonId}`;
}

export function isCourseOpenOnWeb(subjectId: string | null | undefined): boolean {
  if (typeof subjectId !== "string" || subjectId.length === 0) return false;
  return isOpen(table().courses[subjectId]);
}

/** A lesson opens only when its course is open and the lesson itself is listed. */
export function isLessonOpenOnWeb(
  subjectId: string | null | undefined,
  lessonId: number | null | undefined,
): boolean {
  if (typeof subjectId !== "string" || typeof lessonId !== "number" || !Number.isFinite(lessonId)) return false;
  if (!isCourseOpenOnWeb(subjectId)) return false;
  return isOpen(table().lessons[lessonReadinessKey(subjectId, lessonId)]);
}

export function isLabOpenOnWeb(labId: string | null | undefined): boolean {
  if (typeof labId !== "string" || labId.length === 0) return false;
  return isOpen(table().labs[labId]);
}

export function isFeatureOpenOnWeb(featureId: string): boolean {
  return isOpen(table().features[featureId]);
}

/** Every lesson key that is open right now, in table order (for Home's entry points and the readiness report). */
export function openLessonKeys(): Array<{ subjectId: string; lessonId: number }> {
  if (testOverride === "all-open") return [];
  return Object.keys(table().lessons)
    .map((key) => {
      const [subjectId, raw] = key.split(":");
      return { subjectId, lessonId: Number(raw) };
    })
    .filter(({ subjectId, lessonId }) => isLessonOpenOnWeb(subjectId, lessonId));
}
