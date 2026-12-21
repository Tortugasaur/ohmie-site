import { describe, expect, it } from "vitest";
import {
  GUIDED_WIRE_FAULT,
  TRAY_SAMPLE,
  applyWireAction,
  atomGoalDone,
  bitesJacket,
  inOutCount,
  isWireLampLit,
  isWireLoopClosed,
  makeWireBench,
  pullResult,
  recordPull,
  stripTraySample,
  wireBenchForFault,
  wireStatusPill,
  type WireAction,
  type WireBenchState,
} from "./wireBench";
import { wireCopyBudgets, wordCount } from "./script";
import { RETURN_SIDE_CLIPS } from "../switchItOn/circuit";

function run(state: WireBenchState, actions: WireAction[]): WireBenchState {
  return actions.reduce((s, a) => applyWireAction(s, a).state, state);
}

describe("contact needs bare copper", () => {
  it("a clip biting the plastic jacket looks on but conducts nothing", () => {
    const state = makeWireBench({ stripped: { lampIn: false } });
    expect(state.clips.lampIn).toBe(true);
    expect(bitesJacket(state, "lampIn")).toBe(true);
    expect(isWireLoopClosed(state)).toBe(false);
    expect(isWireLampLit(state)).toBe(false);
  });

  it("all clips on bare copper, switch on and push above zero lights the lamp", () => {
    expect(isWireLampLit(makeWireBench())).toBe(true);
    expect(isWireLampLit(makeWireBench({ push: 0 }))).toBe(false);
    expect(isWireLampLit(makeWireBench({ switchClosed: false }))).toBe(false);
  });
});

describe("no live stripping (coordinator rule)", () => {
  it("refuses to strip a jumper end that is still clipped on", () => {
    const state = makeWireBench({ stripped: { lampIn: false } });
    const result = applyWireAction(state, { type: "stripEnd", id: "lampIn" });
    expect(result.refused).toBe("stripWhileConnected");
    expect(result.state.stripped.lampIn).toBe(false);
  });

  it("strips only after the end is unclipped, then it can be clipped back on bare copper", () => {
    const state = makeWireBench({ stripped: { lampIn: false } });
    const fixed = run(state, [
      { type: "toggleClip", id: "lampIn" },
      { type: "stripEnd", id: "lampIn" },
      { type: "toggleClip", id: "lampIn" },
    ]);
    expect(fixed.stripped.lampIn).toBe(true);
    expect(isWireLampLit(fixed)).toBe(true);
  });

  it("the Card 1 sample is never connected", () => {
    expect(TRAY_SAMPLE.connected).toBe(false);
    expect(stripTraySample(TRAY_SAMPLE)).toEqual({ connected: false, stripped: true });
  });
});

describe("Card 2 atom pulls", () => {
  it("inner snaps back, outer wanders, and the order is inner then outer", () => {
    expect(pullResult("inner")).toBe("snapsBack");
    expect(pullResult("outer")).toBe("wanders");
    let pulls = { inner: false, outer: false };
    pulls = recordPull(pulls, "outer");
    expect(atomGoalDone(pulls)).toBe(false);
    pulls = recordPull(recordPull(pulls, "inner"), "outer");
    expect(atomGoalDone(pulls)).toBe(true);
  });
});

describe("Card 4 IN/OUT counter", () => {
  it("counts the same number in and out at any push, and zero when dark", () => {
    for (const push of [0.25, 0.5, 1]) {
      const c = inOutCount(makeWireBench({ push }), 60);
      expect(c.in).toBe(c.out);
      expect(c.in).toBeGreaterThan(0);
    }
    expect(inOutCount(makeWireBench({ push: 0 }), 60)).toEqual({ in: 0, out: 0 });
  });
});

describe("faults", () => {
  it("guided: full push, switch on, return on copper, supply clip at the lamp on plastic", () => {
    const s = wireBenchForFault(GUIDED_WIRE_FAULT);
    expect(s.push).toBe(1);
    expect(s.switchClosed).toBe(true);
    expect(RETURN_SIDE_CLIPS.every((id) => s.clips[id] && s.stripped[id])).toBe(true);
    expect(bitesJacket(s, "lampIn")).toBe(true);
  });

  it("the pill never names a gap or a jacket", () => {
    const s = wireBenchForFault(GUIDED_WIRE_FAULT);
    expect(wireStatusPill(s)).toBe("Switch on · Lamp off");
  });
});

describe("copy budgets (D-1877)", () => {
  it("every string fits its cap", () => {
    const over = wireCopyBudgets().filter((row) => wordCount(row.text) > row.max);
    expect(over).toEqual([]);
  });
});
