import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clearCurriculumCache,
  fetchAssetsManifest,
  fetchCourse,
  fetchCurriculumManifest,
  findLessonById,
  getCourseCacheSize,
  getCurriculumBaseUrl,
  getFirstPlayableLesson,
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
import { afterAll, beforeAll } from "vitest";
import { setWebReadinessForTests } from "@/lib/readiness/webReadiness";

// These suites test ordering and rendering logic; readiness gating has its own tests (webReadiness.test.ts).
beforeAll(() => setWebReadinessForTests("all-open"));
afterAll(() => setWebReadinessForTests(null));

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

  it("normalizes base URL trailing slashes and builds asset URLs including .jpg photos", () => {
    expect(getCurriculumBaseUrl()).toBe("/curriculum");
    expect(getLottieUrl("atom_charge")).toBe("/curriculum/lottie/atom_charge.json");
    expect(getSoundUrl("answer_right")).toBe("/curriculum/sounds/answer_right.wav");
    expect(getImageUrl("photo_arduino_uno")).toBe("/curriculum/images/photo_arduino_uno.png");
    expect(getImageUrl("photo_dimmer_knob")).toBe("/curriculum/images/photo_dimmer_knob.jpg");
    expect(getImageUrl("photo_led_breadboard")).toBe("/curriculum/images/photo_led_breadboard.jpg");
    expect(getImageUrl("photo_multimeter")).toBe("/curriculum/images/photo_multimeter.jpg");
    expect(getImageUrl("photo_dimmer_knob", "webp")).toBe(
      "/curriculum/images/photo_dimmer_knob.webp",
    );
    expect(getImageUrl("custom_photo.jpeg")).toBe("/curriculum/images/custom_photo.jpeg");

    process.env.NEXT_PUBLIC_CURRICULUM_CDN_URL = "https://cdn.ohmie.io/curriculum///";
    expect(getCurriculumBaseUrl()).toBe("https://cdn.ohmie.io/curriculum");
    expect(getLottieUrl("atom_charge.json")).toBe(
      "https://cdn.ohmie.io/curriculum/lottie/atom_charge.json",
    );
    expect(getSoundUrl("continue_tap.wav")).toBe(
      "https://cdn.ohmie.io/curriculum/sounds/continue_tap.wav",
    );
  });

  it("returns the first playable lesson via getFirstPlayableLesson", async () => {
    const counter = { calls: [] as string[] };
    const fetchImpl = createDiskFetch(counter);

    const firstProg = await getFirstPlayableLesson("programming", fetchImpl);
    expect(firstProg).not.toBeNull();
    expect(firstProg!.wave1Ready).toBe(true);

    const firstDrones = await getFirstPlayableLesson("drones", fetchImpl);
    expect(firstDrones).toBeNull();
  });

  it("deduplicates concurrent in-flight fetches when fetchImpl is omitted and cleans up on error", async () => {
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    let shouldFail = false;

    const diskFetch = createDiskFetch({ calls: [] });
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      calls.push(url);
      await Promise.resolve();
      if (shouldFail) {
        return new Response("Server Error", { status: 500 });
      }
      return diskFetch(url);
    }) as typeof globalThis.fetch;

    try {
      const [m1, m2] = await Promise.all([
        fetchCurriculumManifest(),
        fetchCurriculumManifest(),
      ]);
      expect(m1).toBe(m2);
      expect(calls.filter((u) => u.endsWith("/manifest.json"))).toHaveLength(1);

      const [a1, a2] = await Promise.all([
        fetchAssetsManifest(),
        fetchAssetsManifest(),
      ]);
      expect(a1).toBe(a2);
      expect(calls.filter((u) => u.endsWith("/assets-manifest.json"))).toHaveLength(1);

      const [c1, c2] = await Promise.all([
        fetchCourse("programming"),
        fetchCourse("programming"),
      ]);
      expect(c1).toBe(c2);
      expect(calls.filter((u) => u.endsWith("/courses/programming.json"))).toHaveLength(1);

      // Verify in-flight promise is cleared on rejection so retries work
      clearCurriculumCache();
      shouldFail = true;
      await expect(fetchCourse("programming")).rejects.toThrow("500");

      shouldFail = false;
      const recovered = await fetchCourse("programming");
      expect(recovered.subjectID).toBe("programming");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
