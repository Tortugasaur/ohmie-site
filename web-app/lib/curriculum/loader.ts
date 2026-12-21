// Headless curriculum loader for Ohmie Web App.
// Reads base URL from `NEXT_PUBLIC_CURRICULUM_CDN_URL` (default `/curriculum`),
// maintains an in-memory LRU cache for courses + manifest + lessonId->subjectId index,
// and exposes asset URL helpers.

import { withDesktopChapter1Titles } from "../readiness/desktopChapter1";
import { isPreviewBuild } from "../readiness/webReadiness";
import { isLessonPlayableOnWeb } from "./engines";
import type {
  AssetsManifest,
  CourseFile,
  CurriculumManifest,
  Lesson,
} from "./types";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_COURSE_CACHE_LIMIT = 8;

class LruCache<K, V> {
  private readonly store = new Map<K, V>();

  constructor(private readonly maxEntries: number) {}

  get(key: K): V | undefined {
    const value = this.store.get(key);
    if (value === undefined) return undefined;
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

let cachedManifest: CurriculumManifest | null = null;
let cachedAssetsManifest: AssetsManifest | null = null;
let lessonToSubjectIndex: Map<number, string> | null = null;
let courseCache = new LruCache<string, CourseFile>(DEFAULT_COURSE_CACHE_LIMIT);
let inFlightManifest: Promise<CurriculumManifest> | null = null;
let inFlightAssetsManifest: Promise<AssetsManifest> | null = null;
const inFlightCourses = new Map<string, Promise<CourseFile>>();

export function getCurriculumBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL?.trim();
  const base = raw && raw.length > 0 ? raw : "/curriculum";
  return base.replace(/\/+$/, "");
}

function resolveFetch(fetchImpl?: FetchLike): FetchLike {
  if (fetchImpl) return fetchImpl;
  if (typeof globalThis.fetch === "function") {
    return globalThis.fetch.bind(globalThis);
  }
  throw new Error("No fetch implementation available.");
}

/** A stalled curriculum request turns into an error (with Try Again) instead of an endless loading state. */
export const CURRICULUM_FETCH_TIMEOUT_MS = 20_000;

async function fetchJson<T>(url: string, fetchImpl?: FetchLike): Promise<T> {
  const doFetch = resolveFetch(fetchImpl);
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), CURRICULUM_FETCH_TIMEOUT_MS) : null;
  let res: Response;
  try {
    res = await doFetch(url, controller ? { signal: controller.signal } : undefined);
  } catch (err) {
    if (controller?.signal.aborted) {
      throw new Error("The course content took too long to load. Check your connection and try again.");
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch curriculum resource (${res.status}): ${url}`);
  }
  return (await res.json()) as T;
}

function buildLessonIndex(manifest: CurriculumManifest): Map<number, string> {
  const index = new Map<number, string>();
  for (const subject of manifest.subjects) {
    for (const section of subject.sections) {
      for (const lessonId of section.lessonIDs) {
        index.set(lessonId, subject.id);
      }
    }
  }
  return index;
}

export async function fetchCurriculumManifest(
  fetchImpl?: FetchLike,
): Promise<CurriculumManifest> {
  if (cachedManifest) return cachedManifest;
  if (!fetchImpl && inFlightManifest) return inFlightManifest;

  const url = `${getCurriculumBaseUrl()}/manifest.json`;
  const request = fetchJson<CurriculumManifest>(url, fetchImpl).then((manifest) => {
    cachedManifest = manifest;
    lessonToSubjectIndex = buildLessonIndex(manifest);
    return manifest;
  });

  if (!fetchImpl) {
    const tracked = request.finally(() => {
      if (inFlightManifest === tracked) {
        inFlightManifest = null;
      }
    });
    inFlightManifest = tracked;
    return tracked;
  }

  return request;
}

export async function fetchAssetsManifest(
  fetchImpl?: FetchLike,
): Promise<AssetsManifest> {
  if (cachedAssetsManifest) return cachedAssetsManifest;
  if (!fetchImpl && inFlightAssetsManifest) return inFlightAssetsManifest;

  const url = `${getCurriculumBaseUrl()}/assets-manifest.json`;
  const request = fetchJson<AssetsManifest>(url, fetchImpl).then((assets) => {
    cachedAssetsManifest = assets;
    return assets;
  });

  if (!fetchImpl) {
    const tracked = request.finally(() => {
      if (inFlightAssetsManifest === tracked) {
        inFlightAssetsManifest = null;
      }
    });
    inFlightAssetsManifest = tracked;
    return tracked;
  }

  return request;
}

export async function fetchCourse(
  subjectId: string,
  fetchImpl?: FetchLike,
): Promise<CourseFile> {
  const cleanId = subjectId.trim();
  if (!cleanId) {
    throw new Error("subjectId is required to fetch a course.");
  }
  const hit = courseCache.get(cleanId);
  if (hit) return hit;

  if (!fetchImpl) {
    const existing = inFlightCourses.get(cleanId);
    if (existing) return existing;
  }

  const url = `${getCurriculumBaseUrl()}/courses/${encodeURIComponent(cleanId)}.json`;
  const request = fetchJson<CourseFile>(url, fetchImpl).then((raw) => {
    // Preview builds show the desktop Chapter 1 names (lesson 0 is "Instant Loop"); display only, ids unchanged.
    const course = isPreviewBuild() ? withDesktopChapter1Titles(raw) : raw;
    courseCache.set(cleanId, course);
    return course;
  });

  if (!fetchImpl) {
    const tracked = request.finally(() => {
      if (inFlightCourses.get(cleanId) === tracked) {
        inFlightCourses.delete(cleanId);
      }
    });
    inFlightCourses.set(cleanId, tracked);
    return tracked;
  }

  return request;
}

export interface FoundLesson {
  subjectId: string;
  course: CourseFile;
  lesson: Lesson;
}

export async function findLessonById(
  lessonId: number,
  fetchImpl?: FetchLike,
): Promise<FoundLesson | null> {
  if (!lessonToSubjectIndex) {
    await fetchCurriculumManifest(fetchImpl);
  }
  const subjectId = lessonToSubjectIndex?.get(lessonId);
  if (!subjectId) return null;

  const course = await fetchCourse(subjectId, fetchImpl);
  const lesson = course.lessons.find((item) => item.id === lessonId);
  if (!lesson) return null;
  return { subjectId, course, lesson };
}

export async function getFirstWave1Lesson(
  subjectId: string,
  fetchImpl?: FetchLike,
): Promise<Lesson | null> {
  const course = await fetchCourse(subjectId, fetchImpl);
  return course.lessons.find((lesson) => lesson.wave1Ready === true) ?? null;
}

export async function getFirstPlayableLesson(
  subjectId: string,
  fetchImpl?: FetchLike,
): Promise<Lesson | null> {
  const course = await fetchCourse(subjectId, fetchImpl);
  return course.lessons.find((lesson) => isLessonPlayableOnWeb(lesson)) ?? null;
}

export function getLottieUrl(clipName: string): string {
  const name = clipName.endsWith(".json") ? clipName : `${clipName}.json`;
  return `${getCurriculumBaseUrl()}/lottie/${encodeURIComponent(name)}`;
}

export function getSoundUrl(fileName: string): string {
  const name = /\.[a-z0-9]+$/i.test(fileName) ? fileName : `${fileName}.wav`;
  return `${getCurriculumBaseUrl()}/sounds/${encodeURIComponent(name)}`;
}

const JPG_CURRICULUM_IMAGES = new Set<string>([
  "photo_dimmer_knob",
  "photo_led_breadboard",
  "photo_multimeter",
]);

export function getImageUrl(imageName: string, ext?: string): string {
  if (/\.[a-z0-9]+$/i.test(imageName)) {
    return `${getCurriculumBaseUrl()}/images/${encodeURIComponent(imageName)}`;
  }
  const resolvedExt = ext ?? (JPG_CURRICULUM_IMAGES.has(imageName) ? "jpg" : "png");
  return `${getCurriculumBaseUrl()}/images/${encodeURIComponent(`${imageName}.${resolvedExt}`)}`;
}

/** Test and session helper: clears manifest, assets manifest, lesson index, and course LRU cache. */
export function clearCurriculumCache(maxCourseEntries = DEFAULT_COURSE_CACHE_LIMIT): void {
  cachedManifest = null;
  cachedAssetsManifest = null;
  lessonToSubjectIndex = null;
  inFlightManifest = null;
  inFlightAssetsManifest = null;
  inFlightCourses.clear();
  courseCache = new LruCache<string, CourseFile>(maxCourseEntries);
}

/** Introspection helper for tests. */
export function getCourseCacheSize(): number {
  return courseCache.size;
}
