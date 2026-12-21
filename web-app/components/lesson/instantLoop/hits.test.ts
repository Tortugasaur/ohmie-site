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

// Round 3 (Astra blocker 3): an open clip's button also takes the raised jaw. The jaw area covers both drawn prongs
// and the grip, never reaches into the switch box or another clip's box, and the gap stays on the button itself.
import { CLIP_IDS, type ClipId } from "@/lib/lesson/instantLoop/bench";
import { JAW_SHAPE, jawHitBox, jawPoint, READOUT_HIT, SUPPLY_TITLE_Y } from "./SupplyBench";

type Box = { left: number; top: number; right: number; bottom: number };
const clipBox = (id: ClipId, scale: number): Box => {
  const half = Math.max(22, 22 / scale);
  const p = CLIP_POINTS[id];
  return { left: p.x - half, right: p.x + half, top: p.y - half, bottom: p.y + half };
};
const inBox = (b: Box, p: { x: number; y: number }) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
const overlap = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe("open jaws are part of their clip's control", () => {
  for (const scale of [1.2, 1, 0.85, 0.77, 0.71, 0.66]) {
    it(`covers prongs and grip without touching other controls at scale ${scale}`, () => {
      const sw = switchHitBox(scale, true);
      const swHalf = Math.max(76, 48 / scale) / 2;
      const swBox: Box = { left: 540 - swHalf, right: 540 + swHalf, top: sw.cy - sw.h / 2, bottom: sw.cy + sw.h / 2 };
      for (const id of CLIP_IDS) {
        const jaw = jawHitBox(id, scale);
        for (const part of [JAW_SHAPE.grip, JAW_SHAPE.prongTop, JAW_SHAPE.prongBottom]) {
          const pt = jawPoint(id, part);
          const mine = inBox(jaw, pt) || inBox(clipBox(id, scale), pt);
          expect(mine, `${id} ${JSON.stringify(part)} at ${scale}`).toBe(true);
        }
        expect(overlap(jaw, swBox), `${id} jaw vs switch at ${scale}`).toBe(false);
        for (const other of CLIP_IDS) if (other !== id) expect(overlap(jaw, clipBox(other, scale)), `${id} jaw vs ${other}`).toBe(false);
      }
    });
  }
  it("keeps the readout button below the supply plate title", () => {
    // 44 CSS px minimum at the smallest bench scale (0.66) is 66.7 art units; the title's descenders end ~4 units under
    // its baseline after growth.
    const half = 44 / 0.66 / 2;
    expect(READOUT_HIT.y - half).toBeGreaterThan(SUPPLY_TITLE_Y + 2);
    expect(READOUT_HIT.y - half).toBeLessThanOrEqual(246);
    expect(READOUT_HIT.y + half).toBeGreaterThanOrEqual(282);
  });
});
