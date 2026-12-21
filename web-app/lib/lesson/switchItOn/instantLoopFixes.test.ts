// Regression tests for the Astra and Fable Instant Loop findings (item 564, Collin msg_cb01c43e9238, msg_39aa12df0c50,
// Darren synthesis msg_228d83d61209).
import { describe, expect, it } from "vitest";
import {
  attemptBench,
  earnsUnaidedMastery,
  noteBenchChange,
  requestHelp,
  solvedLine,
  startAttempt,
  type FaultAttempt,
} from "./attempt";
import {
  UNAIDED_FAULT,
  allClipsOn,
  applyBenchAction,
  dealReplayFault,
  describeChange,
  makeBenchState,
  type BenchAction,
  type BenchState,
  type FaultSetup,
} from "./circuit";
import { benchGeometry, drawnLeadPoints, traceFromPlus, type Point } from "./geometry";
import { LAMP_UNAIDED_CHECK_COPY, PRACTICE_SOLVED_COPY, UNAIDED_CHECK_COPY } from "./script";

function play(attempt: FaultAttempt, bench: BenchState, actions: BenchAction[]) {
  let a = attempt;
  let b = bench;
  for (const action of actions) {
    b = applyBenchAction(b, action);
    a = noteBenchChange(a, b);
  }
  return { attempt: a, bench: b };
}

function fixAll(setup: FaultSetup): BenchAction[] {
  const actions: BenchAction[] = [{ type: "setPush", push: 1 }];
  if (setup.openClip) actions.push({ type: "setClip", id: setup.openClip, on: true });
  return actions;
}

describe("IL-E1: genuine unaided replay", () => {
  it("assisted Card 7 then a one-move replay cannot award unaided mastery", () => {
    const card7 = requestHelp(startAttempt(UNAIDED_FAULT, 1));
    const solved7 = play(card7, attemptBench(card7), fixAll(UNAIDED_FAULT));
    expect(solved7.attempt.solved).toBe(true);
    expect(earnsUnaidedMastery(solved7.attempt)).toBe(false);
    // A practice deal (single fault) solved in one move without Help never certifies.
    for (const variant of ["openReturn", "zeroPush"] as const) {
      const setup: FaultSetup = { variant, layout: "a", openClip: variant === "openReturn" ? "batteryMinus" : null };
      const start = startAttempt(setup, 2);
      const move = variant === "openReturn" ? [{ type: "setClip", id: "batteryMinus", on: true } as BenchAction] : [{ type: "setPush", push: 1 } as BenchAction];
      const done = play(start, attemptBench(start), move);
      expect(done.attempt.solved).toBe(true);
      expect(earnsUnaidedMastery(done.attempt)).toBe(false);
    }
  });

  it("while mastery is still open every replay is compound, never the setup dealt last, and needs two moves", () => {
    let previous: FaultSetup = UNAIDED_FAULT;
    let seed = 0.37;
    const random = () => {
      seed = (seed * 9301 + 0.49297) % 1;
      return seed;
    };
    for (let i = 0; i < 40; i += 1) {
      const setup = dealReplayFault(previous, random, { mastery: true });
      expect(setup.variant).toBe("compound");
      expect(setup.layout === previous.layout && setup.openClip === previous.openClip).toBe(false);
      const start = startAttempt(setup, i);
      const one = play(start, attemptBench(start), [fixAll(setup)[0]]);
      expect(one.attempt.solved).toBe(false);
      const two = play(start, attemptBench(start), fixAll(setup));
      expect(earnsUnaidedMastery(two.attempt)).toBe(true);
      previous = setup;
    }
  });

  it("the solved line names what was fixed", () => {
    const gap = startAttempt<FaultSetup>({ variant: "openReturn", layout: "b", openClip: "lampOut" }, 3);
    const gapDone = play(gap, attemptBench(gap), [{ type: "setClip", id: "lampOut", on: true }]);
    expect(solvedLine(gapDone.attempt)).toBe(PRACTICE_SOLVED_COPY.gapUnaided);
    const push = requestHelp(startAttempt<FaultSetup>({ variant: "zeroPush", layout: "a", openClip: null }, 4));
    const pushDone = play(push, attemptBench(push), [{ type: "setPush", push: 0.5 }]);
    expect(solvedLine(pushDone.attempt)).toBe(PRACTICE_SOLVED_COPY.pushAssisted);
    const compound = startAttempt(UNAIDED_FAULT, 5);
    const compoundDone = play(compound, attemptBench(compound), fixAll(UNAIDED_FAULT));
    expect(solvedLine(compoundDone.attempt)).toBe(UNAIDED_CHECK_COPY.solvedUnaided);
    expect(solvedLine(compoundDone.attempt, LAMP_UNAIDED_CHECK_COPY)).toBe(LAMP_UNAIDED_CHECK_COPY.solvedUnaided);
  });
});

describe("Core never speaks volts (Leo msg_73ce2c56acc4)", () => {
  it("inspectBattery: percent in Core, percent and volts in Engineering depth", () => {
    const bench = makeBenchState({ switchClosed: true, push: 0.5 });
    expect(describeChange(bench, bench, { type: "inspectBattery" })).toBe("Battery push 50%.");
    expect(describeChange(bench, bench, { type: "inspectBattery" }, { engineering: true })).toBe("Battery push 50%, 1.50 V.");
  });
});

describe("IL-E2: continuity and trace never cross an open clip", () => {
  const near = (a: Point, b: Point) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
  for (const layout of ["a", "b"] as const) {
    const geometry = benchGeometry(layout);
    it(`layout ${layout}: each open clip ends the + run at the drawn wire tip`, () => {
      for (const lead of geometry.leads) {
        for (const end of ["from", "to"] as const) {
          const clip = end === "from" ? lead.fromClip : lead.toClip;
          const clips = { ...allClipsOn(), [clip]: false };
          const plus = traceFromPlus(geometry, { switchClosed: true, clips });
          const all = traceFromPlus(geometry, { switchClosed: true, clips }, { fromMinus: true });
          const drawn = drawnLeadPoints(lead, clips);
          const tip = end === "from" ? drawn[0] : drawn[drawn.length - 1];
          const post = geometry.clips[clip];
          // The lead's own run ends at the pulled-back tip and never spans the gap to the open post. (The post itself
          // may still be reached through the device it belongs to, e.g. the switch hinge from the − side.)
          for (const run of all) {
            if (run.some((pt) => near(pt, tip))) expect(run.some((pt) => near(pt, post))).toBe(false);
          }
          if (clip !== "batteryPlus" && clip !== "batteryMinus") {
            expect(all.some((run) => near(run[0], tip) || near(run[run.length - 1], tip))).toBe(true);
          }
          // The + side never reaches the open post along this lead.
          for (const run of plus) {
            if (run.some((pt) => near(pt, tip))) expect(run.some((pt) => near(pt, post))).toBe(false);
          }
        }
      }
    });

    it(`layout ${layout}: the lamp run follows the filament, not a chord between the lugs`, () => {
      const runs = traceFromPlus(geometry, { switchClosed: true, clips: allClipsOn() });
      const lampRun = runs.find((run) => near(run[0], geometry.lamp.inTerminal));
      expect(lampRun).toBeDefined();
      expect(lampRun!.length).toBeGreaterThan(2);
      expect(Math.min(...lampRun!.map((pt) => pt.y))).toBeLessThan(geometry.lamp.socketTop);
    });

    it(`layout ${layout}: with battery − open the band shows the + side only up to the tip, and nothing on the − side`, () => {
      const clips = { ...allClipsOn(), batteryMinus: false };
      const plus = traceFromPlus(geometry, { switchClosed: true, clips });
      const all = traceFromPlus(geometry, { switchClosed: true, clips }, { fromMinus: true });
      expect(all.length).toBe(plus.length);
      const last = plus[plus.length - 1];
      expect(near(last[last.length - 1], geometry.battery.minus)).toBe(false);
    });
  }
});
