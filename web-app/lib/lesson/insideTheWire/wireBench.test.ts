import { describe, expect, it } from "vitest";
import {
  GUIDED_WIRE_FAULT,
  MIDDLE_TERMINAL_CLIPS,
  TRAY_SAMPLE,
  UNAIDED_WIRE_FAULT,
  WIRE_FAULT_VARIANTS,
  applyWireAction,
  atomGoalDone,
  bitesJacket,
  dealWireReplayFault,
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
  type WireFaultVariant,
} from "./wireBench";
import { WIRE_UNAIDED_COPY, wireCopyBudgets, wireHintFor, wireNeutralLine, wordCount } from "./script";
import { RETURN_SIDE_CLIPS, SUPPLY_SIDE_CLIPS } from "../switchItOn/circuit";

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

  it("unaided: supply clip open and the return clip on plastic, both needed", () => {
    const s = wireBenchForFault(UNAIDED_WIRE_FAULT);
    expect(SUPPLY_SIDE_CLIPS).toContain(UNAIDED_WIRE_FAULT.openClip);
    expect(RETURN_SIDE_CLIPS).toContain(UNAIDED_WIRE_FAULT.jacketClip);
    const onlyGap = run(s, [{ type: "toggleClip", id: "batteryPlus" }]);
    expect(isWireLampLit(onlyGap)).toBe(false);
    const both = run(onlyGap, [
      { type: "toggleClip", id: "lampOut" },
      { type: "stripEnd", id: "lampOut" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(isWireLampLit(both)).toBe(true);
  });

  it("replay never repeats the previous variant and every deal is solvable", () => {
    const seq = [0.1, 0.8, 0.45, 0.3, 0.95, 0.6, 0.2, 0.7];
    let i = 0;
    const rand = () => seq[i++ % seq.length];
    let previous: WireFaultVariant | null = "openPlusJacket";
    const seen = new Set<WireFaultVariant>();
    for (let n = 0; n < 12; n += 1) {
      const setup = dealWireReplayFault(previous, rand);
      expect(setup.variant).not.toBe(previous);
      seen.add(setup.variant);
      previous = setup.variant;
      if (setup.variant === "hiddenJacket") expect(MIDDLE_TERMINAL_CLIPS).toContain(setup.jacketClip);
      let s = wireBenchForFault(setup);
      expect(isWireLampLit(s)).toBe(false);
      const fix: WireAction[] = [{ type: "setPush", push: 1 }];
      if (setup.openClip) fix.push({ type: "toggleClip", id: setup.openClip });
      if (setup.jacketClip) {
        fix.push({ type: "toggleClip", id: setup.jacketClip }, { type: "stripEnd", id: setup.jacketClip }, { type: "toggleClip", id: setup.jacketClip });
      }
      s = run(s, fix);
      expect(isWireLampLit(s)).toBe(true);
    }
    expect(seen.size).toBe(WIRE_FAULT_VARIANTS.length);
  });

  it("the pill never names a gap or a jacket", () => {
    const s = wireBenchForFault(UNAIDED_WIRE_FAULT);
    expect(wireStatusPill(s)).toBe("Switch on · Lamp off");
  });
});

describe("unaided lines and Help", () => {
  it("neutral lines depend only on whether the learner acted", () => {
    expect(wireNeutralLine(false)).toBe(WIRE_UNAIDED_COPY.neutralInitial);
    expect(wireNeutralLine(true)).toBe(WIRE_UNAIDED_COPY.neutralAfterChange);
    for (const line of [WIRE_UNAIDED_COPY.neutralInitial, WIRE_UNAIDED_COPY.neutralAfterChange]) {
      expect(line).not.toMatch(/clip|gap|jacket|plastic|battery|push|switch|return|supply/i);
    }
  });

  it("both Card 6 faults open: general cue", () => {
    expect(wireHintFor(wireBenchForFault(UNAIDED_WIRE_FAULT))).toBe(WIRE_UNAIDED_COPY.hintGeneral);
  });

  it("each condition-bound hint appears only while its claims hold", () => {
    const start = wireBenchForFault(UNAIDED_WIRE_FAULT);
    // Return clip fixed onto bare copper, supply still open: "bare copper meets the return clip now ... open gap".
    const returnFixed = run(start, [
      { type: "toggleClip", id: "lampOut" },
      { type: "stripEnd", id: "lampOut" },
      { type: "toggleClip", id: "lampOut" },
    ]);
    expect(wireHintFor(returnFixed)).toBe(WIRE_UNAIDED_COPY.hintGapOpen);
    // Supply clip closed, return still on plastic: "the supply clip is closed ... bites onto plastic".
    const supplyClosed = run(start, [{ type: "toggleClip", id: "batteryPlus" }]);
    expect(wireHintFor(supplyClosed)).toBe(WIRE_UNAIDED_COPY.hintJacketClamped);
    // Clean loop at zero push.
    expect(wireHintFor(wireBenchForFault({ variant: "zeroPush", layout: "a", openClip: null, jacketClip: null }))).toBe(
      WIRE_UNAIDED_COPY.hintZeroPush,
    );
    // Switch off on an otherwise clean loop: no hint's claims hold, so the general cue.
    expect(wireHintFor(makeWireBench({ switchClosed: false }))).toBe(WIRE_UNAIDED_COPY.hintGeneral);
    expect(wireHintFor(makeWireBench())).toBeNull();
  });
});

describe("copy budgets (D-1877)", () => {
  it("every string fits its cap", () => {
    const over = wireCopyBudgets().filter((row) => wordCount(row.text) > row.max);
    expect(over).toEqual([]);
  });
});
