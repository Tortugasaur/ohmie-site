import { describe, expect, it } from "vitest";
import { CLIP_POINTS } from "@/lib/lesson/instantLoop/geometry";
import { switchHitBox } from "./SupplyBench";

// I9 (Astra P1): the bench switch and the clips above and below it never share hit area. Clip boxes are 44 art units
// or 44 CSS px, whichever is larger, so the check runs across the stage scales seen from 1024x768 down to 1280x640.
describe("bench hit boxes are disjoint", () => {
  for (const scale of [1.2, 1, 0.93, 0.85, 0.77, 0.71, 0.66, 0.6]) {
    it(`switch clears clips 4 and 5 at scale ${scale}`, () => {
      const half = Math.max(22, 22 / scale);
      const { cy, h } = switchHitBox(scale, true);
      expect(cy - h / 2).toBeGreaterThan(CLIP_POINTS.switchBulb.y + half);
      expect(cy + h / 2).toBeLessThan(CLIP_POINTS.switchSupply.y - half);
      expect(h * scale).toBeGreaterThanOrEqual(48);
    });
  }
  it("keeps the original switch box on cards without clips", () => {
    expect(switchHitBox(0.7, false)).toEqual({ cy: 220, h: 112 });
  });
});
