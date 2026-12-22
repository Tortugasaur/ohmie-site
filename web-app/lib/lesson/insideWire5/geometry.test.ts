import { calloutBox } from "@/lib/lesson/instantLoop5/geometry";
// Inside the Wire five screens: every stage control is a 44 px target (48 px for the switch), inside the stage, and at
// least 8 px clear of every other control on its screen, at each stage scale the supported windows produce.
import { describe, expect, it } from "vitest";
import {
  BENCH,
  CALLOUTS,
  CHECK_SCALES,
  holderCallout,
  CUTAWAY,
  GAP,
  HIT_CLEAR_PX,
  HIT_MIN_PX,
  INSPECT,
  LENS,
  MAT_S4,
  NOOK_S1,
  NOOK_S5,
  PANEL,
  PROBE,
  RACK,
  SAMPLE_GAP,
  STAGE_H,
  STAGE_W,
  SWITCH_MIN_PX,
  TEASER,
  TRAY,
  boxesOverlap,
  cellBox,
  clipBox,
  clipX,
  probeBox,
  switchBox,
  type Box,
} from "./geometry";
import type { ClipPos, ScreenId } from "./lesson";

type Named = [string, Box];
const POS: Record<ScreenId, ClipPos[]> = { s1: ["tip", "jacket"], s2: [], s3: [], s4: ["tip", "jacket"], s5: ["tip", "jacket", "open"] };

/** Every set of controls that can be on the stage together on a screen. */
function controlSets(screen: ScreenId, scale: number): Named[][] {
  const sw: Named = ["switch", switchBox(scale)];
  if (screen === "s1") return [[sw, ["clip tip", clipBox("s1", "right", "tip", scale)], ["clip jacket", clipBox("s1", "right", "jacket", scale)]]];
  if (screen === "s2") return [[sw, ...TRAY.map((cell, i): Named => [`sample ${i}`, cellBox(cell, scale)])]];
  if (screen === "s3") return [[sw, ...INSPECT.map((cell, i): Named => [`inspect ${i}`, cellBox(cell, scale)])]];
  const fixed: Named[] = [sw, ["probe", probeBox(scale)], ...(screen === "s5" ? RACK.map((cell, i): Named => [`rack ${i}`, cellBox(cell, scale)]) : [])];
  return POS[screen].flatMap((left) => POS[screen].map((right): Named[] => [...fixed, [`left ${left}`, clipBox(screen, "left", left, scale)], [`right ${right}`, clipBox(screen, "right", right, scale)]]));
}

describe("stage controls", () => {
  for (const scale of CHECK_SCALES) {
    for (const screen of ["s1", "s2", "s3", "s4", "s5"] as const) {
      it(`${screen} at scale ${scale}: 44 px targets, inside the stage, 8 px clear of each other`, () => {
        for (const set of controlSets(screen, scale)) {
          for (const [name, box] of set) {
            const min = name === "switch" ? SWITCH_MIN_PX : HIT_MIN_PX;
            expect((box.right - box.left) * scale, name).toBeGreaterThanOrEqual(min - 0.01);
            expect((box.bottom - box.top) * scale, name).toBeGreaterThanOrEqual(min - 0.01);
            expect(box.left >= 0 && box.top >= 0 && box.right <= STAGE_W && box.bottom <= STAGE_H, `${name} inside the stage`).toBe(true);
          }
          for (let i = 0; i < set.length; i++) {
            for (let j = i + 1; j < set.length; j++) {
              expect(boxesOverlap(set[i][1], set[j][1], HIT_CLEAR_PX / scale - 0.01), `${set[i][0]} vs ${set[j][0]}`).toBe(false);
            }
          }
        }
      });
    }
  }
});

describe("holder name tag", () => {
  it("stays clear of every panel cell at every checked scale, and in its own place from 1024 wide up", () => {
    for (const scale of CHECK_SCALES) {
      const box = calloutBox(holderCallout(scale), scale);
      for (const cell of [...TRAY, ...RACK, ...INSPECT]) expect(boxesOverlap(box, cellBox(cell, scale)), `scale ${scale}`).toBe(false);
      expect(box.top >= 0 && box.left >= 0, `scale ${scale}`).toBe(true);
      if (scale >= 0.7) expect(holderCallout(scale), `scale ${scale}`).toEqual(CALLOUTS.holder);
      else expect(box.right, `scale ${scale}`).toBeLessThanOrEqual(PANEL.left - 4);
    }
  });
});

describe("stage layout", () => {
  it("keeps the interior panel at Darren's footprint, clear of the loop wires", () => {
    expect(PANEL).toEqual({ left: 168, top: 196, right: 712, bottom: 364 });
    const wires = [...BENCH.plus, ...BENCH.returnA, ...BENCH.returnB, ...BENCH.returnC];
    for (const p of wires) expect(p.x > PANEL.left && p.x < PANEL.right && p.y > PANEL.top && p.y < PANEL.bottom).toBe(false);
    expect(GAP.y).toBeGreaterThan(PANEL.bottom + 60);
  });

  it("fits every panel view inside the footprint", () => {
    for (const box of [...TRAY, ...RACK, ...INSPECT, CUTAWAY, LENS, MAT_S4, NOOK_S1, NOOK_S5, TEASER]) {
      expect(box.left >= PANEL.left && box.right <= PANEL.right && box.top >= PANEL.top && box.bottom <= PANEL.bottom).toBe(true);
    }
    expect(boxesOverlap(LENS, NOOK_S1)).toBe(false);
    expect(boxesOverlap(NOOK_S5, TEASER)).toBe(false);
    expect([NOOK_S1.right - NOOK_S1.left, NOOK_S1.bottom - NOOK_S1.top]).toEqual([184, 108]);
    expect([NOOK_S5.right - NOOK_S5.left, NOOK_S5.bottom - NOOK_S5.top]).toEqual([240, 140]);
    expect([TEASER.right - TEASER.left, TEASER.bottom - TEASER.top]).toEqual([220, 116]);
  });

  it("wraps the whole tester housing in its 120 x 46 control, lamp and cell end included", () => {
    const { housing: h, hit, lamp } = PROBE;
    expect([hit.w, hit.h]).toEqual([120, 46]);
    expect([h.w, h.h]).toEqual([116, 44]);
    for (const scale of CHECK_SCALES) {
      const box = probeBox(scale);
      expect(box.left <= h.x - 2 && box.right >= h.x + h.w + 2 && box.top <= h.y - 1 && box.bottom >= h.y + h.h + 1, `scale ${scale}`).toBe(true);
      // The lamp and its rays sit inside the control, never across its edge.
      expect(lamp.cx + lamp.r + 6.5 < box.right && lamp.cx - lamp.r - 6.5 > box.left, `lamp at ${scale}`).toBe(true);
    }
    expect(lamp.cy).toBe(h.y + h.h / 2);
    expect(hit.y).toBe(h.y + h.h / 2);
  });

  it("keeps the tester control clear of the panel above it and the clips below it at 1024 x 768", () => {
    const scale = 0.7;
    const probe = probeBox(scale);
    // Screen 4's close-up and Screen 5's rack: at least 11.6 px above the control.
    expect((probe.top - MAT_S4.bottom) * scale).toBeGreaterThanOrEqual(11.6 - 0.01);
    for (const cell of RACK) expect((probe.top - cellBox(cell, scale).bottom) * scale).toBeGreaterThanOrEqual(11.6 - 0.01);
    expect(PROBE.housing.y - MAT_S4.bottom).toBeGreaterThanOrEqual(22);
    // Both clips, wherever they sit: at least 12 px below it.
    for (const screen of ["s4", "s5"] as const) {
      for (const clip of ["left", "right"] as const) {
        for (const pos of POS[screen]) expect((clipBox(screen, clip, pos, scale).top - probe.bottom) * scale, `${screen} ${clip} ${pos}`).toBeGreaterThanOrEqual(12 - 0.01);
      }
    }
  });

  it("puts the gap on the slate return side with clips on the tips and the jacket", () => {
    expect(SAMPLE_GAP.x1 - SAMPLE_GAP.x0).toBe(136);
    expect(clipX("s4", "left", "tip")).toBeLessThan(GAP.x0 + GAP.tip);
    expect(clipX("s4", "right", "tip")).toBeGreaterThan(GAP.x1 - GAP.tip);
    for (const screen of ["s1", "s4", "s5"] as const) {
      expect(clipX(screen, "left", "jacket")).toBeGreaterThan(GAP.x0 + GAP.tip + 8);
      expect(clipX(screen, "right", "jacket")).toBeLessThan(GAP.x1 - GAP.tip - 8);
    }
    // An open clip is off the wire altogether.
    expect(clipX("s5", "left", "open")).toBeLessThan(GAP.x0 - 20);
    expect(clipX("s5", "right", "open")).toBeGreaterThan(GAP.x1 + 20);
    // Both probe tips land on the middle, between the two jacket clip spots.
    expect(PROBE.tips[1] - PROBE.tips[0]).toBe(36);
    expect(PROBE.tips[0]).toBeGreaterThan(clipX("s5", "left", "jacket") + 20);
    expect(PROBE.tips[1]).toBeLessThan(clipX("s5", "right", "jacket") - 20);
    expect(GAP.jacket).toBe(12);
    expect(GAP.core).toBe(6);
  });
});
