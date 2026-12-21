import { describe, expect, it } from "vitest";
import { calloutGeometry } from "./parts";
import { BRIDGE_CALLOUT, HOLDER_CALLOUT } from "./LampCutaway";

// Design.md P2 #8: the "Two AA cells in series" leader never runs behind the "Series connection (+ to −)" box, and
// the two boxes never touch, across the Card 2 stage scales from 1440x900 (1.12) down to 1280x640 (0.73), with margin.
describe("Card 2 holder and series callouts", () => {
  for (const scale of [1.2, 1.12, 1, 0.92, 0.85, 0.77, 0.73, 0.7]) {
    it(`stay clear at scale ${scale}`, () => {
      const holder = calloutGeometry({ ...HOLDER_CALLOUT, sub: true }, scale);
      const bridge = calloutGeometry(BRIDGE_CALLOUT, scale);
      const bx0 = bridge.left - 2, bx1 = bridge.left + bridge.bw + 2, by0 = BRIDGE_CALLOUT.y - 2, by1 = BRIDGE_CALLOUT.y + bridge.h + 2;
      const from = holder.lead!;
      const to = HOLDER_CALLOUT.to;
      for (let t = 0; t <= 1; t += 0.005) {
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        expect(x > bx0 && x < bx1 && y > by0 && y < by1, `leader at (${x.toFixed(1)}, ${y.toFixed(1)})`).toBe(false);
      }
      expect(HOLDER_CALLOUT.y + holder.h).toBeLessThan(BRIDGE_CALLOUT.y);
    });
  }
  it("takes a side leader only when the target sits beside the box", () => {
    expect(calloutGeometry({ x: 0, y: 0, w: 100, to: { x: 150, y: 100 }, exit: "side" }, 1).lead).toEqual({ x: 100, y: 12 });
    expect(calloutGeometry({ x: 0, y: 0, w: 100, to: { x: 50, y: 100 }, exit: "side" }, 1).lead).toEqual({ x: 50, y: 24 });
    expect(calloutGeometry({ x: 0, y: 0, w: 100, to: { x: 150, y: 100 } }, 1).lead).toEqual({ x: 100, y: 24 });
  });
});

// Round 3 (Astra Card 2, Darren P2-1): the left-stem e⁻ badge and drift chevron stay above the holder callout as it
// grows at short heights (1280x640 is scale 0.72).
import { LEFT_STEM_BADGE, LEFT_STEM_CHEVRON } from "./LampCutaway";

describe("Card 2 left-stem drift marks clear the holder callout", () => {
  for (const scale of [1.2, 1, 0.85, 0.77, 0.72, 0.66]) {
    it(`at scale ${scale}`, () => {
      const holder = calloutGeometry({ ...HOLDER_CALLOUT, sub: true }, scale);
      const kBadge = Math.max(1, 10.25 / (scale * 10.5));
      const badgeBottom = LEFT_STEM_BADGE.y + 8 * kBadge;
      const chevronBottom = LEFT_STEM_CHEVRON.y + 20;
      expect(badgeBottom).toBeLessThan(LEFT_STEM_CHEVRON.y - 20);
      expect(chevronBottom).toBeLessThan(HOLDER_CALLOUT.y - 2);
      expect(holder.left + holder.bw).toBeGreaterThan(0);
    });
  }
});
