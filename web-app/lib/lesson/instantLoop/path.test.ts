// Instant Loop v4 wire geometry (Sheet B v4.3/v4.4: every electron strictly inside copper at every bend, no air-gap
// particles) and topology (+ to bulb to switch to −, electrons drifting − to +, the six clips in loop order).
import { describe, expect, it } from "vitest";
import { CLIP_IDS, MINUS_SIDE, PLUS_SIDE } from "./bench";
import { BENCH, BENCH_TRACKS, CLIP_POINTS, LAMP, LAMP_TRACKS } from "./geometry";
import { DOT_R, PERP_MAX, WIRE_W, arcOf, distanceToPolyline, electronPoint, inGap, locate, makeCircuit, nearestCarrier, DOT_EXTENT, type Pt } from "./path";

const near = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

describe("electron containment", () => {
  for (const [name, tracks] of [["Card 2 cutaway", LAMP_TRACKS], ["bench", BENCH_TRACKS]] as const) {
    it(`keeps every electron inside the copper on the ${name}`, () => {
      const circuit = makeCircuit(tracks);
      const limit = WIRE_W / 2 - DOT_R;
      for (let s = 0; s < circuit.total; s += 0.5) {
        const { track } = locate(circuit, s);
        for (const along of [-3.2, 0, 3.2]) {
          for (const perp of [-WIRE_W, -PERP_MAX, 0, PERP_MAX, WIRE_W]) {
            const point = electronPoint(circuit, s, along, perp);
            expect(point.track).toBe(track);
            expect(distanceToPolyline(tracks[track], point)).toBeLessThanOrEqual(limit + 1e-9);
          }
        }
      }
    });
  }

  it("leaves a margin so the dot outline never touches the copper edge", () => {
    expect(PERP_MAX + DOT_R).toBeLessThan(WIRE_W / 2);
  });
});

describe("Card 2 cutaway topology", () => {
  it("runs battery − to the switch, the switch to the bulb, and the bulb to battery +", () => {
    expect(LAMP.toSwitch.at(-1)).toEqual(LAMP.contact);
    expect(LAMP.toBulb[0]).toEqual(LAMP.pivot);
    // The switch blade spans pivot to contact; open, it is the only gap in the loop.
    expect(near(LAMP.pivot, LAMP.contact)).toBeGreaterThan(0);
    // The bulb right contact (switch side) is right of its left contact (battery + side).
    expect(LAMP.toBulb.at(-1)!.x).toBeGreaterThan(LAMP.toPlus[0].x);
    expect(LAMP.toBulb.at(-1)!.y).toBe(LAMP.toPlus[0].y);
  });
});

describe("bench topology", () => {
  it("runs supply − to the switch, the switch to the bulb, and the bulb to supply +", () => {
    expect(BENCH.toSwitch[0]).toEqual(BENCH.supplyMinus);
    expect(BENCH.toSwitch.at(-1)).toEqual(BENCH.pivot);
    expect(BENCH.toBulb[0]).toEqual(BENCH.switchContact);
    expect(BENCH.toBulb.at(-1)).toEqual(BENCH.bulbRight);
    expect(BENCH.toPlus[0]).toEqual(BENCH.bulbLeft);
    expect(BENCH.toPlus.at(-1)).toEqual(BENCH.supplyPlus);
    expect(near(BENCH.pivot, BENCH.switchContact)).toBe(BENCH.bladeLength);
  });

  it("puts every clip on the wire, plus-side clips between the bulb and supply +", () => {
    for (const id of CLIP_IDS) {
      const point = CLIP_POINTS[id];
      const onPlus = distanceToPolyline(BENCH.toPlus, point);
      const onMinus = Math.min(distanceToPolyline(BENCH.toSwitch, point), distanceToPolyline(BENCH.toBulb, point));
      if (PLUS_SIDE.includes(id)) expect(onPlus, id).toBe(0);
      if (MINUS_SIDE.includes(id)) expect(onMinus, id).toBe(0);
    }
  });

  it("meets the clips in electron order from supply − to supply +", () => {
    const circuit = makeCircuit(BENCH_TRACKS);
    const order = [...CLIP_IDS].sort((a, b) => arcOf(circuit, CLIP_POINTS[a]) - arcOf(circuit, CLIP_POINTS[b]));
    expect(order).toEqual(["supplyMinus", "switchSupply", "switchBulb", "lampOut", "lampIn", "supplyPlus"]);
  });
});

describe("Card 4 marker carrier (E1)", () => {
  const circuit = makeCircuit(BENCH_TRACKS);
  const count = Math.floor(circuit.total / 17);
  const step = circuit.total / count;
  const markerS = arcOf(circuit, { x: 540, y: 168 });
  it("rings the carrier nearest A whatever drift came before (long Card 3 dwell, repeated toggles)", () => {
    for (const offset of [0, 7.3, 180, 20 * 30 * 0.97, 12345.6, -42]) {
      const k = nearestCarrier(circuit.total, count, offset, markerS);
      const s = k * step + offset;
      const gap = Math.abs(((((s - markerS) % circuit.total) + circuit.total + circuit.total / 2) % circuit.total) - circuit.total / 2);
      expect(gap).toBeLessThanOrEqual(step / 2 + 1e-9);
      const p = electronPoint(circuit, s, 0, 0);
      expect(Math.hypot(p.x - 540, p.y - 168)).toBeLessThan(step / 2 + DOT_R + 1);
    }
  });
});

describe("open-clip gap mask (F7)", () => {
  it("hides a dot whose drawn position, random motion included, would touch the gap", () => {
    const gaps: Array<[number, number]> = [[100, 122]];
    // Base position outside the gap, but random motion carries the drawn dot's edge into it.
    expect(inGap(gaps, 100 - DOT_EXTENT - 2 + 3.2, 1000)).toBe(true);
    expect(inGap(gaps, 122 + DOT_EXTENT + 0.5, 1000)).toBe(false);
    expect(inGap(gaps, 100 - DOT_EXTENT - 0.5, 1000)).toBe(false);
    // Wraps around the loop.
    expect(inGap(gaps, 1110, 1000)).toBe(true);
  });
});
