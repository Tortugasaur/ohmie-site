import { describe, expect, it } from "vitest";
import {
  CLIP_IDS,
  GUIDED_FAULT,
  LAMP_OHMS,
  MAX_CURRENT_AMPS,
  RETURN_SIDE_CLIPS,
  SUPPLY_SIDE_CLIPS,
  UNAIDED_FAULT,
  applyBenchAction,
  benchForFault,
  currentAmps,
  dealReplayFault,
  describeChange,
  driftLevel,
  firstBreakFromPlus,
  formatAmps,
  formatOhms,
  formatVolts,
  isLampLit,
  isLoopClosed,
  isRestored,
  lampGlow,
  lampVolts,
  loopOhms,
  makeBenchState,
  openings,
  partialFixState,
  readouts,
  snapPush,
  statusPill,
  supplyVolts,
} from "./circuit";

describe("switch it on circuit: open and closed", () => {
  it("lights the lamp only with the switch closed, every clip on and some push", () => {
    const off = makeBenchState({ switchClosed: false, push: 1 });
    expect(isLoopClosed(off)).toBe(false);
    expect(isLampLit(off)).toBe(false);

    const on = applyBenchAction(off, { type: "toggleSwitch" });
    expect(on.switchClosed).toBe(true);
    expect(isLoopClosed(on)).toBe(true);
    expect(isLampLit(on)).toBe(true);
  });

  it("puts every opening in loop order from the + terminal", () => {
    const state = makeBenchState({
      switchClosed: false,
      clips: { batteryMinus: false, switchOut: false },
    });
    expect(openings(state)).toEqual([
      { kind: "switch" },
      { kind: "clip", id: "switchOut" },
      { kind: "clip", id: "batteryMinus" },
    ]);
    expect(firstBreakFromPlus(state)).toEqual({ kind: "switch" });
    expect(firstBreakFromPlus(makeBenchState({ switchClosed: true }))).toBeNull();
  });

  it("goes dark from a single gap anywhere, before or past the lamp", () => {
    for (const id of CLIP_IDS) {
      const state = makeBenchState({ switchClosed: true, push: 1, clips: { [id]: false } });
      expect(isLoopClosed(state), id).toBe(false);
      expect(currentAmps(state), id).toBe(0);
      expect(isLampLit(state), id).toBe(false);
      expect(driftLevel(state), id).toBe(0);
    }
  });

  it("splits the six clips into four supply-side and two return-side", () => {
    expect([...SUPPLY_SIDE_CLIPS, ...RETURN_SIDE_CLIPS].sort()).toEqual([...CLIP_IDS].sort());
    expect(RETURN_SIDE_CLIPS).toEqual(["lampOut", "batteryMinus"]);
  });
});

describe("switch it on circuit: readouts follow the push", () => {
  it("gives 3.0 V, 0.25 A and 12 ohms at full push with the loop closed", () => {
    const state = makeBenchState({ switchClosed: true, push: 1 });
    const r = readouts(state);
    expect(r.supplyVolts).toBeCloseTo(3.0, 10);
    expect(r.lampVolts).toBeCloseTo(3.0, 10);
    expect(r.currentAmps).toBeCloseTo(0.25, 10);
    expect(r.loopOhms).toBe(LAMP_OHMS);
    expect(r.lampWatts).toBeCloseTo(0.75, 10);
    expect(MAX_CURRENT_AMPS).toBeCloseTo(0.25, 10);
  });

  it("scales supply, lamp volts, current and glow with the push (Ohm's law, I = V / R)", () => {
    for (const push of [0, 0.25, 0.5, 0.75, 1]) {
      const state = makeBenchState({ switchClosed: true, push });
      expect(supplyVolts(state)).toBeCloseTo(3 * push, 10);
      expect(lampVolts(state)).toBeCloseTo(3 * push, 10);
      expect(currentAmps(state)).toBeCloseTo((3 * push) / 12, 10);
      expect(lampGlow(state)).toBeCloseTo(push, 10);
    }
  });

  it("keeps the supply voltage when the loop opens but drops the lamp to 0 V and the current to 0 A", () => {
    const state = makeBenchState({ switchClosed: true, push: 0.6, clips: { lampOut: false } });
    expect(supplyVolts(state)).toBeCloseTo(1.8, 10);
    expect(lampVolts(state)).toBe(0);
    expect(currentAmps(state)).toBe(0);
    expect(loopOhms(state)).toBe(Number.POSITIVE_INFINITY);
  });

  it("has no current and a dark lamp at zero push even with the loop closed", () => {
    const state = makeBenchState({ switchClosed: true, push: 0 });
    expect(isLoopClosed(state)).toBe(true);
    expect(currentAmps(state)).toBe(0);
    expect(isLampLit(state)).toBe(false);
    expect(loopOhms(state)).toBe(LAMP_OHMS);
  });

  it("snaps the push to 5% steps and clamps it to 0..1", () => {
    expect(snapPush(0.37)).toBeCloseTo(0.35, 10);
    expect(snapPush(1.4)).toBe(1);
    expect(snapPush(-2)).toBe(0);
    expect(snapPush(Number.NaN)).toBe(0);
    const state = applyBenchAction(makeBenchState(), { type: "setPush", push: 0.42 });
    expect(state.push).toBeCloseTo(0.4, 10);
  });

  it("formats readouts with fixed decimals and an infinity sign for an open loop", () => {
    expect(formatVolts(3)).toBe("3.00 V");
    expect(formatAmps(0.25)).toBe("250.0 mA");
    expect(formatAmps(0)).toBe("0.0 mA");
    // Fable IL-E3: at 5% push the panel must satisfy V = I x R (0.15 V / 12 ohm = 12.5 mA).
    expect(formatVolts(0.15)).toBe("0.15 V");
    expect(formatAmps(0.0125)).toBe("12.5 mA");
    expect(formatOhms(12)).toBe("12 Ω");
    expect(formatOhms(Number.POSITIVE_INFINITY)).toBe("∞ Ω");
  });
});

describe("switch it on circuit: faults", () => {
  it("sets up Card 6 with the switch on, full push and the return wire off past the bulb", () => {
    const state = benchForFault(GUIDED_FAULT);
    expect(state.switchClosed).toBe(true);
    expect(state.push).toBe(1);
    expect(state.clips.lampOut).toBe(false);
    expect(RETURN_SIDE_CLIPS).toContain(GUIDED_FAULT.openClip);
    expect(isLampLit(state)).toBe(false);
    expect(isRestored(applyBenchAction(state, { type: "setClip", id: "lampOut", on: true }))).toBe(true);
  });

  it("sets up Card 7 as a compound fault: zero push and a supply-side clip off, on the mirrored bench", () => {
    const state = benchForFault(UNAIDED_FAULT);
    expect(state.layout).toBe("b");
    expect(state.switchClosed).toBe(true);
    expect(state.push).toBe(0);
    expect(SUPPLY_SIDE_CLIPS).toContain(UNAIDED_FAULT.openClip);

    const clipOnly = applyBenchAction(state, { type: "setClip", id: "lampIn", on: true });
    expect(isRestored(clipOnly)).toBe(false);
    expect(partialFixState(clipOnly)).toBe("loopClosedNoPush");

    const pushOnly = applyBenchAction(state, { type: "setPush", push: 0.8 });
    expect(isRestored(pushOnly)).toBe(false);
    expect(partialFixState(pushOnly)).toBe("pushOnGapOpen");

    const both = applyBenchAction(clipOnly, { type: "setPush", push: 0.8 });
    expect(isRestored(both)).toBe(true);
    expect(isLampLit(both)).toBe(true);
    expect(partialFixState(both)).toBeNull();
  });

  it("deals replay faults from Leo's three-variant pool, never the same variant twice running", () => {
    let previous: ReturnType<typeof dealReplayFault>["variant"] | null = null;
    let seed = 0.1;
    const random = () => {
      seed = (seed * 9301 + 0.49297) % 1;
      return seed;
    };
    const seen = new Set<string>();
    for (let i = 0; i < 60; i += 1) {
      const setup = dealReplayFault(previous, random);
      expect(setup.variant).not.toBe(previous);
      seen.add(setup.variant);
      const bench = benchForFault(setup);
      expect(bench.switchClosed).toBe(true);
      expect(isLampLit(bench)).toBe(false);
      if (setup.variant === "compound") {
        expect(bench.push).toBe(0);
        expect(SUPPLY_SIDE_CLIPS).toContain(setup.openClip);
      } else if (setup.variant === "openReturn") {
        expect(bench.push).toBe(1);
        expect(RETURN_SIDE_CLIPS).toContain(setup.openClip);
      } else {
        expect(bench.push).toBe(0);
        expect(setup.openClip).toBeNull();
        expect(isLoopClosed(bench)).toBe(true);
      }
      previous = setup.variant;
    }
    expect([...seen].sort()).toEqual(["compound", "openReturn", "zeroPush"]);
  });

  it("needs the switch on to count as restored", () => {
    const state = makeBenchState({ switchClosed: false, push: 1 });
    expect(isRestored(state)).toBe(false);
    expect(isRestored({ ...state, switchClosed: true })).toBe(true);
  });
});

describe("switch it on circuit: words", () => {
  it("names the loop while teaching and only what is seen while finding faults", () => {
    const open = makeBenchState({ switchClosed: true, push: 1, clips: { lampOut: false } });
    expect(statusPill(open, true)).toBe("Loop open · Lamp off");
    expect(statusPill(open, false)).toBe("Switch on · Lamp off");
    expect(statusPill(open, false)).not.toMatch(/loop|gap|break|open circuit/i);

    const lit = makeBenchState({ switchClosed: true, push: 1 });
    expect(statusPill(lit, true)).toBe("Loop closed · Lamp lit");
    expect(statusPill(lit, false)).toBe("Switch on · Lamp lit");

    const noPush = makeBenchState({ switchClosed: true, push: 0 });
    expect(statusPill(noPush, true)).toBe("Loop closed · No push · Lamp off");
    expect(statusPill(noPush, false)).not.toMatch(/push/i);
  });

  it("announces observations without reasons", () => {
    const before = makeBenchState({ switchClosed: false, push: 1, clips: { batteryMinus: false } });
    const after = applyBenchAction(before, { type: "toggleSwitch" });
    const line = describeChange(before, after, { type: "toggleSwitch" });
    expect(line).toBe("Switch on. Lamp stays off.");
    expect(line).not.toMatch(/because|loop|gap|open/i);

    const fixed = applyBenchAction(after, { type: "setClip", id: "batteryMinus", on: true });
    expect(describeChange(after, fixed, { type: "setClip", id: "batteryMinus", on: true })).toBe(
      "Return wire clip at battery − clipped on. Lamp lit.",
    );
  });
});
