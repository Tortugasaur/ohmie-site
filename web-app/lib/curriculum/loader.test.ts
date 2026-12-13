import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clearCurriculumCache,
  fetchCourse,
  fetchCurriculumManifest,
  findLessonById,
  getCourseCacheSize,
  getCurriculumBaseUrl,
  getFirstWave1Lesson,
  getImageUrl,
  getLottieUrl,
  getSoundUrl,
  type FetchLike,
} from "./loader";
import {
  getPlayableStatus,
  IOS_ONLY_BADGE_LABEL,
  isWave1ReadyLesson,
  WAVE1_STEP_TYPES,
} from "./types";

const EXPORT_DIR =
  process.env.OHMIE_CURRICULUM_EXPORT_DIR ||
  "/home/luigi/.gemini/antigravity-cli/brain/d92b72d9-5d87-4fd7-a7df-25ee23b33991/scratch/curriculum-export";

function createDiskFetch(counter: { calls: string[] }): FetchLike {
  return async (input: string): Promise<Response> => {
    counter.calls.push(input);
    const base = getCurriculumBaseUrl();
    const rel = input.startsWith(base) ? input.slice(base.length).replace(/^\/+/, "") : input;
    const filePath = path.join(EXPORT_DIR, rel);
    if (!fs.existsSync(filePath)) {
      return new Response("Not Found", { status: 404 });
    }
    const body = fs.readFileSync(filePath, "utf8");
    return new Response(body, {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
}

describe("Curriculum loader against real Phase 0 export", () => {
  const originalCdnUrl = process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL;
    clearCurriculumCache();
  });

  afterEach(() => {
    if (originalCdnUrl === undefined) {
      delete process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL;
    } else {
      process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL = originalCdnUrl;
    }
    clearCurriculumCache();
  });

  it("loads manifest.json and validates all 21 subjects", async () => {
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    const manifest = await fetchCurriculumManifest(fetchImpl);
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.subjects).toHaveLength(21);
    expect(manifest.totals.lessons).toBeGreaterThan(1500);
    expect(manifest.totals.wave1ReadyLessons).toBe(214);

    // Cached second call should not re-fetch
    const second = await fetchCurriculumManifest(fetchImpl);
    expect(second).toBe(manifest);
    expect(counter.calls).toHaveLength(1);
  });

  it("verifies Wave 1 filtering on Programming (67/67) and Arduino C++ (36/88) per D-1874", async () => {
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    const programming = await fetchCourse("programming", fetchImpl);
    expect(programming.lessons).toHaveLength(67);
    const progWave1 = programming.lessons.filter(isWave1ReadyLesson);
    expect(progWave1).toHaveLength(67);
    expect(getPlayableStatus(programming.lessons[0])).toEqual({
      playable: true,
      status: "playable",
      label: null,
    });

    const cpp = await fetchCourse("arduino-coding", fetchImpl);
    expect(cpp.lessons).toHaveLength(88);
    const cppWave1 = cpp.lessons.filter(isWave1ReadyLesson);
    expect(cppWave1).toHaveLength(36);

    const iosOnlyLesson = cpp.lessons.find((l) => !l.wave1Ready);
    expect(iosOnlyLesson).toBeDefined();
    expect(getPlayableStatus(iosOnlyLesson!)).toEqual({
      playable: false,
      status: "ios_only",
      label: IOS_ONLY_BADGE_LABEL,
    });

    // Verify all Wave 1 step types constant is populated
    expect(WAVE1_STEP_TYPES).toContain("quiz");
    expect(WAVE1_STEP_TYPES).toContain("code");
    expect(WAVE1_STEP_TYPES).toContain("slider");
  });

  it("resolves lessons across courses with findLessonById using the manifest index", async () => {
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    const found = await findLessonById(4000, fetchImpl);
    expect(found).not.toBeNull();
    expect(found!.subjectId).toBe("programming");
    expect(found!.lesson.id).toBe(4000);
    expect(found!.lesson.wave1Ready).toBe(true);

    const missing = await findLessonById(999_999_999, fetchImpl);
    expect(missing).toBeNull();
  });

  it("returns the first Wave 1 lesson with getFirstWave1Lesson", async () => {
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    const firstProg = await getFirstWave1Lesson("programming", fetchImpl);
    expect(firstProg).not.toBeNull();
    expect(firstProg!.wave1Ready).toBe(true);

    const firstCpp = await getFirstWave1Lesson("arduino-coding", fetchImpl);
    expect(firstCpp).not.toBeNull();
    expect(firstCpp!.wave1Ready).toBe(true);

    const firstDrones = await getFirstWave1Lesson("drones", fetchImpl);
    expect(firstDrones).toBeNull();
  });

  it("enforces LRU eviction in the course cache", async () => {
    clearCurriculumCache(2);
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    await fetchCourse("programming", fetchImpl);
    await fetchCourse("arduino-coding", fetchImpl);
    expect(getCourseCacheSize()).toBe(2);
    expect(counter.calls).toHaveLength(2);

    // Touch programming so arduino-coding becomes LRU
    await fetchCourse("programming", fetchImpl);
    expect(counter.calls).toHaveLength(2);

    // Loading a 3rd course evicts arduino-coding
    await fetchCourse("drones", fetchImpl);
    expect(getCourseCacheSize()).toBe(2);
    expect(counter.calls).toHaveLength(3);

    // programming is still cached
    await fetchCourse("programming", fetchImpl);
    expect(counter.calls).toHaveLength(3);

    // arduino-coding was evicted and must re-fetch
    await fetchCourse("arduino-coding", fetchImpl);
    expect(counter.calls).toHaveLength(4);
  });

  it("normalizes base URL trailing slashes and builds asset URLs", () => {
    expect(getCurriculumBaseUrl()).toBe("/curriculum");
    expect(getLottieUrl("atom_charge")).toBe("/curriculum/lottie/atom_charge.json");
    expect(getSoundUrl("answer_right")).toBe("/curriculum/sounds/answer_right.wav");
    expect(getImageUrl("photo_arduino_uno")).toBe("/curriculum/images/photo_arduino_uno.png");

    process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL = "https://cdn.ohmie.io/curriculum///";
    expect(getCurriculumBaseUrl()).toBe("https://cdn.ohmie.io/curriculum");
    expect(getLottieUrl("atom_charge.json")).toBe(
      "https://cdn.ohmie.io/curriculum/lottie/atom_charge.json",
    );
    expect(getSoundUrl("continue_tap.wav")).toBe(
      "https://cdn.ohmie.io/curriculum/sounds/continue_tap.wav",
    );
  });
});
