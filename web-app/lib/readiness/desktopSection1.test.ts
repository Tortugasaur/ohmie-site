import { describe, expect, it } from "vitest";
import {
  DESKTOP_HIDDEN_LESSON_IDS,
  DESKTOP_SECTION_1,
  DESKTOP_UPCOMING_LESSON_IDS,
  desktopEntryForKey,
  desktopPreviewStorageKey,
  isHiddenOnDesktopRoadmap,
} from "./desktopSection1";

describe("desktop Section 1 mapping (Collin 2026-12-20)", () => {
  it("orders Instant Loop, Inside Copper & Insulation, Wire Your First Circuit, Ship & Debug", () => {
    expect(DESKTOP_SECTION_1.map((e) => e.key)).toEqual([
      "instant-loop",
      "inside-copper-insulation",
      "wire-first-circuit",
      "ship-and-debug",
    ]);
    expect(DESKTOP_SECTION_1.map((e) => e.sourceLessonId)).toEqual([0, 2, 11, null]);
  });

  it("Ship & Debug is desktop-only with 28 as provenance, and 15 and 17 are never repurposed", () => {
    const ship = desktopEntryForKey("ship-and-debug");
    expect(ship?.sourceLessonId).toBeNull();
    expect(ship?.replacesLessonId).toBe(28);
    for (const entry of DESKTOP_SECTION_1) {
      expect([15, 17]).not.toContain(entry.sourceLessonId);
      expect(DESKTOP_HIDDEN_LESSON_IDS.has(entry.sourceLessonId ?? -1)).toBe(false);
    }
    expect([...DESKTOP_UPCOMING_LESSON_IDS].sort()).toEqual([15, 17]);
  });

  it("hides folded 3, 10, 26 and old 28 in Electronics only", () => {
    for (const id of [3, 10, 26, 28]) expect(isHiddenOnDesktopRoadmap("electronics", id)).toBe(true);
    for (const id of [0, 2, 11, 15, 17]) expect(isHiddenOnDesktopRoadmap("electronics", id)).toBe(false);
    expect(isHiddenOnDesktopRoadmap("robotics", 3)).toBe(false);
  });

  it("keeps preview state in its own namespace", () => {
    expect(desktopPreviewStorageKey("instant-loop")).toBe("ohmie.desktopPreview.section1.instant-loop");
    expect(desktopEntryForKey("nope")).toBeNull();
  });
});
