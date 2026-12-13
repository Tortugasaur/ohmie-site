// Headless curriculum loader for Ohmie Web App.
// Reads base URL from `NEXT_PUBLIC_CURRICULUM_CDN_URL` (default `/curriculum`),
// maintains an in-memory LRU cache for courses + manifest + lessonId->subjectId index,
// and exposes asset URL helpers.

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

async function fetchJson<T>(url: string, fetchImpl?: FetchLike): Promise<T> {
  const doFetch = resolveFetch(fetchImpl);
  const res = await doFetch(url);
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
  const url = `${getCurriculumBaseUrl()}/manifest.json`;
  const manifest = await fetchJson<CurriculumManifest>(url, fetchImpl);
  cachedManifest = manifest;
  lessonToSubjectIndex = buildLessonIndex(manifest);
  return manifest;
}

export async function fetchAssetsManifest(
  fetchImpl?: FetchLike,
): Promise<AssetsManifest> {
  if (cachedAssetsManifest) return cachedAssetsManifest;
  const url = `${getCurriculumBaseUrl()}/assets-manifest.json`;
  const assets = await fetchJson<AssetsManifest>(url, fetchImpl);
  cachedAssetsManifest = assets;
  return assets;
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

  const url = `${getCurriculumBaseUrl()}/courses/${encodeURIComponent(cleanId)}.json`;
  const course = await fetchJson<CourseFile>(url, fetchImpl);
  courseCache.set(cleanId, course);
  return course;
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

export function getLottieUrl(clipName: string): string {
  const name = clipName.endsWith(".json") ? clipName : `${clipName}.json`;
  return `${getCurriculumBaseUrl()}/lottie/${encodeURIComponent(name)}`;
}

export function getSoundUrl(fileName: string): string {
  const name = /\.[a-z0-9]+$/i.test(fileName) ? fileName : `${fileName}.wav`;
  return `${getCurriculumBaseUrl()}/sounds/${encodeURIComponent(name)}`;
}

export function getImageUrl(imageName: string, ext = "png"): string {
  const name = /\.[a-z0-9]+$/i.test(imageName) ? imageName : `${imageName}.${ext}`;
  return `${getCurriculumBaseUrl()}/images/${encodeURIComponent(name)}`;
}

/** Test and session helper: clears manifest, assets manifest, lesson index, and course LRU cache. */
export function clearCurriculumCache(maxCourseEntries = DEFAULT_COURSE_CACHE_LIMIT): void {
  cachedManifest = null;
  cachedAssetsManifest = null;
  lessonToSubjectIndex = null;
  courseCache = new LruCache<string, CourseFile>(maxCourseEntries);
}

/** Introspection helper for tests. */
export function getCourseCacheSize(): number {
  return courseCache.size;
}
