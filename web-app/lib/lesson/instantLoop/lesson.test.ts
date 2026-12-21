// Instant Loop v4 card rules (item 564): PEOE / POE gating and verdicts, the Card 3 thresholds and Card 5 side cycles
// with their nudges, the Card 6 line premises, and no unaided credit for an assisted or single-rule solve.
import { describe, expect, it } from "vitest";
import { noteChange, requestHelp, startAttempt } from "@/lib/lesson/switchItOn/attempt";
import {
  CHECK_FAULT,
  CLIP_IDS,
  CLIP_NAMES,
  GUIDED_FAULT,
  MINUS_SIDE,
  PLUS_SIDE,
  applyAction,
  benchForFault,
  benchPill,
  checkFaultFor,
  dealFault,
  isLit,
  isRestored,
  lampGlow,
  makeBench,
  allClips,
  type Bench,
  type BenchAction,
  type ClipId,
  type FaultSetup,
} from "./bench";
import { IL } from "./contract";
import {
  CARDS,
  CARRIED,
  FRESH_DISCOVERY,
  FRESH_GUIDED,
  bestOf,
  c2ObserveCopy,
  c3DoneLive,
  c3Nudge,
  c5Nudge,
  canCommit,
  commit,
  earnsMastery,
  guidedLine,
  hintFor,
  lockLine,
  markObserved,
  phaseOf,
  pickPredict,
  pickReconcile,
  pickWhy,
  reconcileRows,
  resultLines,
  sideCycles,
  solvedText,
  startObserve,
  trackGuided,
  trackObserve,
  verdict,
  type Discovery,
  type DiscoveryCard,
  type DiscoveryId,
  type Observe,
} from "./lesson";

const card = (id: DiscoveryId) => CARDS.find((c) => c.id === id) as DiscoveryCard;

function observeRun(id: DiscoveryId, start: Bench, actions: BenchAction[]): { bench: Bench; progress: Observe } {
  let bench = start;
  let progress = startObserve(id, bench);
  for (const action of actions) {
    const after = applyAction(bench, action);
    progress = trackObserve(id, progress, bench, after, action);
    bench = after;
  }
  return { bench, progress };
}

const toggle = (id: ClipId): BenchAction => ({ type: "toggleClip", id });
const SWITCH: BenchAction = { type: "toggleSwitch" };
const pct = (value: number): BenchAction => ({ type: "setPct", pct: value });

describe("card order", () => {
  it("is Explore, four discovery cards, Diagnose, Check and Recap", () => {
    expect(CARDS.map((c) => `${c.id}:${c.kind}${c.kind === "discovery" ? `:${c.flow}` : ""}`)).toEqual([
      "c1:explore",
      "c2:discovery:PEOE",
      "c3:discovery:POE",
      "c4:discovery:PEOE",
      "c5:discovery:PEOE",
      "c6:diagnose",
      "c7:check",
      "c8:recap",
    ]);
  });
});

describe("PEOE gating", () => {
  it("locks the guess only once the prediction and, on PEOE, the reason are picked", () => {
    const c2 = card("c2");
    let state: Discovery = FRESH_DISCOVERY;
    expect(canCommit(c2, state)).toBe(false);
    state = pickPredict(state, 0);
    expect(canCommit(c2, state)).toBe(false);
    expect(commit(c2, state)).toBe(state);
    state = pickWhy(state, 1);
    expect(canCommit(c2, state)).toBe(true);
    state = commit(c2, state);
    expect(phaseOf(state)).toBe("observe");
    // Answers are frozen once locked.
    expect(pickPredict(state, 2)).toBe(state);
    expect(pickWhy(state, 3)).toBe(state);
  });

  it("needs only the prediction on the POE card", () => {
    const c3 = card("c3");
    expect(canCommit(c3, pickPredict(FRESH_DISCOVERY, 2))).toBe(true);
  });

  it("veils the verdict and blocks reconcile until the bench check is observed", () => {
    const c4 = card("c4");
    let state = commit(c4, pickWhy(pickPredict(FRESH_DISCOVERY, 1), 0));
    expect(verdict(c4, state)).toBeNull();
    expect(pickReconcile(state, 0)).toBe(state);
    expect(markObserved(FRESH_DISCOVERY)).toBe(FRESH_DISCOVERY);
    state = markObserved(state);
    expect(phaseOf(state)).toBe("reconcile");
    expect(verdict(c4, state)).toBe("outcomeOnly");
  });

  it("accepts either reconcile pick once, with no retry and no penalty", () => {
    for (const c of CARDS.filter((x): x is DiscoveryCard => x.kind === "discovery")) {
      const ready = markObserved(commit(c, { ...FRESH_DISCOVERY, predict: 0, why: c.why ? 0 : null }));
      for (const pick of [0, 1]) {
        const done = pickReconcile(ready, pick);
        expect(phaseOf(done)).toBe("done");
        expect(pickReconcile(done, 1 - pick)).toBe(done);
        const rows = reconcileRows(c, done);
        expect(rows.some((row) => row.fits && row.index === c.reconcile.correct)).toBe(true);
        expect(rows).toHaveLength(pick === c.reconcile.correct ? 1 : 2);
      }
    }
  });

  it("names all four outcome and reason quadrants, and the POE outcome", () => {
    const c5 = card("c5");
    const at = (p: number, w: number) => verdict(c5, markObserved(commit(c5, { ...FRESH_DISCOVERY, predict: p, why: w })));
    expect(at(3, 1)).toBe("bothHeld");
    expect(at(3, 0)).toBe("outcomeOnly");
    expect(at(0, 1)).toBe("reasonOnly");
    expect(at(0, 0)).toBe("neitherHeld");
    const c3 = card("c3");
    expect(verdict(c3, markObserved(commit(c3, { ...FRESH_DISCOVERY, predict: 1 })))).toBe("held");
    expect(verdict(c3, markObserved(commit(c3, { ...FRESH_DISCOVERY, predict: 0 })))).toBe("notHeld");
  });

  it("explains each locked button by phase", () => {
    expect(lockLine(card("c2"), "predict")).toBe(IL["l1.peoe.lockBeforeObserve"]);
    expect(lockLine(card("c3"), "predict")).toBe(IL["l1.peoe.lockPredictOnly"]);
    expect(lockLine(card("c4"), "observe")).toBe(IL["l1.peoe.lockDuringObserve"]);
    expect(lockLine(card("c5"), "reconcile")).toBe(IL["l1.peoe.lockBeforeReconcile"]);
    expect(lockLine(card("c5"), "done")).toBeNull();
  });
});

describe("Card 2 observe", () => {
  it("needs the off cutaway and then the lamp lit again", () => {
    const on = makeBench({ switchClosed: true });
    expect(observeRun("c2", on, []).progress.done).toBe(false);
    expect(observeRun("c2", on, [SWITCH]).progress.done).toBe(false);
    expect(observeRun("c2", on, [SWITCH, SWITCH]).progress.done).toBe(true);
    // Entered off: the open cutaway already shows the off copper, so switching on completes it.
    expect(observeRun("c2", makeBench({ switchClosed: false }), [SWITCH]).progress.done).toBe(true);
  });

  it("follows the lamp as it is now", () => {
    expect(c2ObserveCopy(makeBench({ switchClosed: false })).prompt).toBe(IL["l1.c2.observe.promptFromOff"]);
    expect(c2ObserveCopy(makeBench({ switchClosed: true })).prompt).toBe(IL["l1.c2.observe.prompt"]);
  });
});

describe("Card 3 thresholds", () => {
  const entry = makeBench({ switchClosed: true, pct: 50 });

  it("counts 90% or more and 0% only with the switch on", () => {
    const off = makeBench({ switchClosed: false, pct: 50 });
    let run = observeRun("c3", off, [pct(100), pct(0)]);
    expect(run.progress.sawHigh || run.progress.sawZero).toBe(false);
    expect(c3Nudge(run.progress, run.bench)).toBe("closedFirst");
    // A setting made on this card counts the moment the switch closes on it.
    run = observeRun("c3", off, [pct(100), SWITCH]);
    expect(run.progress.sawHigh).toBe(true);
    run = observeRun("c3", entry, [pct(95), pct(0)]);
    expect(run.progress.done).toBe(true);
  });

  it("does not count the entry setting without a move on this card", () => {
    const run = observeRun("c3", makeBench({ switchClosed: false, pct: 0 }), [SWITCH]);
    expect(run.progress.sawZero).toBe(false);
  });

  it("nudges toward the missing threshold only while it is missing", () => {
    let run = observeRun("c3", entry, [pct(100)]);
    expect(c3Nudge(run.progress, run.bench)).toBe("needZero");
    run = observeRun("c3", entry, [pct(0)]);
    expect(c3Nudge(run.progress, run.bench)).toBe("needHigh");
    run = observeRun("c3", entry, [pct(60), pct(70), pct(80)]);
    expect(c3Nudge(run.progress, run.bench)).toBe("bothThresholds");
    run = observeRun("c3", entry, [pct(100), pct(0)]);
    expect(c3Nudge(run.progress, run.bench)).toBeNull();
  });

  it("announces the completing action once", () => {
    const high = makeBench({ switchClosed: true, pct: 100 });
    expect(c3DoneLive(high, makeBench({ switchClosed: true, pct: 0 }), pct(0))).toBe(IL["l1.c3.liveDoneZero"]);
    expect(c3DoneLive(makeBench({ pct: 0 }), makeBench({ switchClosed: true, pct: 0 }), SWITCH)).toBe(IL["l1.c3.liveDoneZeroClosed"]);
    expect(c3DoneLive(entry, high, pct(100))).toBe(IL["l1.c3.liveDoneHigh"]);
  });
});

describe("Card 5 side cycles", () => {
  const lit = makeBench({ switchClosed: true, pct: 100 });

  it("needs one powered open-and-reclose cycle on each side of the bulb", () => {
    for (const plus of PLUS_SIDE) {
      for (const minus of MINUS_SIDE) {
        const run = observeRun("c5", lit, [toggle(plus), toggle(plus), toggle(minus), toggle(minus)]);
        expect(run.progress.done, `${plus} + ${minus}`).toBe(true);
      }
    }
    const one = observeRun("c5", lit, [toggle("lampIn"), toggle("lampIn"), toggle("supplyPlus"), toggle("supplyPlus")]);
    expect(one.progress.done).toBe(false);
    expect(sideCycles(one.progress)).toEqual({ plus: true, minus: false });
  });

  it("voids a pending cycle on a power interruption, even when power returns before the reclose (Teaching P1)", () => {
    for (const cut of [[SWITCH, SWITCH], [pct(0), pct(100)]] as BenchAction[][]) {
      const run = observeRun("c5", lit, [toggle("supplyPlus"), ...cut, toggle("supplyPlus")]);
      expect(sideCycles(run.progress)).toEqual({ plus: false, minus: false });
    }
    // A side already counted stays counted through a later interruption.
    const kept = observeRun("c5", lit, [toggle("lampIn"), toggle("lampIn"), toggle("lampOut"), SWITCH, SWITCH, toggle("lampOut")]);
    expect(sideCycles(kept.progress)).toEqual({ plus: true, minus: false });
    // A fresh powered cycle after the interruption still counts.
    const redo = observeRun("c5", lit, [toggle("lampOut"), pct(0), pct(100), toggle("lampOut"), toggle("lampOut"), toggle("lampOut")]);
    expect(sideCycles(redo.progress)).toEqual({ plus: false, minus: true });
  });

  it("does not count an opening on a dark lamp or a cycle voided by a second open clip", () => {
    const dark = observeRun("c5", lit, [pct(0), toggle("lampIn"), pct(100), toggle("lampIn")]);
    expect(sideCycles(dark.progress).plus).toBe(false);
    const two = observeRun("c5", lit, [toggle("lampIn"), toggle("lampOut"), toggle("lampIn"), toggle("lampOut")]);
    expect(sideCycles(two.progress)).toEqual({ plus: false, minus: false });
  });

  it("keeps the next side out of the nudge while a clip is open or the lamp is dark", () => {
    let run = observeRun("c5", lit, [toggle("lampIn")]);
    expect(c5Nudge(run.progress, run.bench)).toBe("closeToRestore");
    run = observeRun("c5", lit, [toggle("lampIn"), toggle("lampIn")]);
    expect(c5Nudge(run.progress, run.bench)).toBe("countedPlus");
    run = observeRun("c5", lit, [toggle("lampIn"), toggle("lampIn"), toggle("supplyPlus")]);
    expect(c5Nudge(run.progress, run.bench)).toBe("recloseOneKeepPlus");
    run = observeRun("c5", lit, [toggle("lampIn"), toggle("lampOut")]);
    expect(c5Nudge(run.progress, run.bench)).toBe("recloseMany");
    run = observeRun("c5", lit, [toggle("lampIn"), toggle("lampIn"), pct(0)]);
    expect(c5Nudge(run.progress, run.bench)).toBe("litBeforeMinus");
    run = observeRun("c5", lit, [SWITCH]);
    expect(c5Nudge(run.progress, run.bench)).toBe("litFirst");
  });

  it("uses the Card 5 pills only on Card 5", () => {
    const open = applyAction(lit, toggle("lampOut"));
    expect(benchPill(open, { card5: true })).toBe(IL["l1.c5.statusPillOpen"]);
    expect(benchPill(lit, { card5: true, card5Relit: true })).toBe(IL["l1.c5.statusPillRelit"]);
  });
});

describe("Card 6 guided fault", () => {
  it("opens the minus-side return clip at full supply with the switch on", () => {
    expect(GUIDED_FAULT).toEqual({ variant: "openGap", openClip: "lampOut" });
    const bench = benchForFault(GUIDED_FAULT);
    expect(bench).toMatchObject({ switchClosed: true, pct: 100 });
    expect(isLit(bench)).toBe(false);
  });

  const run = (actions: BenchAction[]) => {
    let bench = benchForFault(GUIDED_FAULT);
    let progress = FRESH_GUIDED;
    for (const action of actions) {
      bench = applyAction(bench, action);
      progress = trackGuided(progress, bench, action);
    }
    return { bench, progress, line: guidedLine(progress, bench) };
  };

  it("shows a state-true supply line after a supply check (Correction.md 1)", () => {
    expect(run([]).line).toBeNull();
    expect(run([{ type: "checkSupply" }]).line).toBe(IL["l1.c6.wrongBattery"]);
    expect(run([pct(50)]).line).toBe(IL["l1.c6.checkSupplyActiveLoopOpen"]);
    expect(run([toggle("lampIn"), { type: "checkSupply" }]).line).toBe(IL["l1.c6.checkSupplyActiveLoopOpen"]);
    expect(run([{ type: "toggleSwitch" }, { type: "checkSupply" }]).line).toBe(IL["l1.c6.checkSupplySwitchOpen"]);
    expect(run([pct(0)]).line).toBe(IL["l1.c6.checkSupplyZero"]);
    expect(run([{ type: "toggleSwitch" }, pct(0)]).line).toBe(IL["l1.c6.checkSupplyZero"]);
  });

  it("names the lone lampOut repair only when nothing else was edited", () => {
    expect(run([toggle("lampOut")]).line).toBe(IL["l1.c6.success"]);
    expect(run([{ type: "checkSupply" }, toggle("lampOut")]).line).toBe(IL["l1.c6.success"]);
    expect(run([pct(50), toggle("lampOut")]).line).toBe(IL["l1.c6.successRestored"]);
    expect(run([pct(0), pct(100), toggle("lampOut")]).line).toBe(IL["l1.c6.successRestored"]);
    expect(run([{ type: "toggleSwitch" }, { type: "toggleSwitch" }, toggle("lampOut")]).line).toBe(IL["l1.c6.successRestored"]);
    expect(run([toggle("lampIn"), toggle("lampIn"), toggle("lampOut")]).line).toBe(IL["l1.c6.successRestored"]);
    expect(run([toggle("lampOut"), toggle("lampOut")]).progress.done).toBe(true);
  });

  it("answers a switch flip with the switch-only line while a gap holds the lamp dark", () => {
    expect(run([{ type: "toggleSwitch" }, { type: "toggleSwitch" }]).line).toBe(CARRIED.c6WrongSwitchOnly);
    expect(run([{ type: "toggleSwitch" }]).line).toBeNull();
    expect(run([pct(0), { type: "toggleSwitch" }, { type: "toggleSwitch" }]).line).toBeNull();
  });

  it("never names the gap in the bench pill", () => {
    const names = Object.values(CLIP_NAMES);
    for (const id of CLIP_IDS) {
      for (const value of [0, 50, 100]) {
        const clips = allClips();
        clips[id] = false;
        const pill = benchPill(makeBench({ switchClosed: true, pct: value, clips }));
        expect(pill).not.toBe(IL["l1.c5.statusPillOpen"]);
        for (const name of names) expect(pill).not.toContain(name);
      }
    }
  });
});

describe("Card 7 hint branches (Conditional.md 5)", () => {
  const bench = (switchClosed: boolean, value: number, open: ClipId[] = []) => {
    const clips = allClips();
    for (const id of open) clips[id] = false;
    return makeBench({ switchClosed, pct: value, clips });
  };
  it("picks the one hint whose condition holds and never names the open clip", () => {
    expect(hintFor(bench(true, 0))).toBe(IL["l1.c7.hintLoopClosedNoPush"]);
    expect(hintFor(bench(true, 50, ["lampIn"]))).toBe(IL["l1.c7.hintPushOnGapOpen"]);
    expect(hintFor(bench(false, 50, ["lampIn"]))).toBe(IL["l1.c7.hintSwitchAndGap"]);
    expect(hintFor(bench(false, 50))).toBe(IL["l1.c7.hintSwitchOnly"]);
    expect(hintFor(bench(false, 0, ["lampIn"]))).toBe(IL["l1.c7.hintBothOpen"]);
    expect(hintFor(bench(true, 0, ["lampIn"]))).toBe(IL["l1.c7.hintBothOpen"]);
    expect(hintFor(bench(true, 50))).toBeNull();
  });
});

describe("Card 7 deals a fresh compound clip after any earlier compound deal", () => {
  it("starts with CHECK_FAULT, then avoids every clip dealt this session", () => {
    expect(checkFaultFor([])).toBe(CHECK_FAULT);
    for (let i = 0; i < 40; i += 1) {
      const setup = checkFaultFor(["lampIn", "switchBulb"], () => (i % 10) / 10);
      expect(setup.variant).toBe("compound");
      expect(["lampIn", "switchBulb"]).not.toContain(setup.openClip);
    }
    expect(checkFaultFor([...CLIP_IDS]).openClip).not.toBeNull();
  });

  it("replay deals avoid clips dealt earlier in the session while mastery is open", () => {
    for (let i = 0; i < 40; i += 1) {
      const setup = dealFault({ variant: "compound", openClip: "supplyMinus" }, () => (i % 10) / 10, { mastery: true, avoid: ["lampIn"] });
      expect(["lampIn", "supplyMinus"]).not.toContain(setup.openClip);
    }
  });
});

describe("Cards 7-8 unaided checks", () => {
  it("Card 7 is compound on the plus side", () => {
    expect(CHECK_FAULT).toEqual({ variant: "compound", openClip: "lampIn" });
    const bench = benchForFault(CHECK_FAULT);
    expect(bench).toMatchObject({ switchClosed: true, pct: 0 });
    expect(bench.clips.lampIn).toBe(false);
  });

  it("hints only at the condition that holds", () => {
    let bench = benchForFault(CHECK_FAULT);
    expect(hintFor(bench)).toBe(IL["l1.c7.hintBothOpen"]);
    expect(hintFor(applyAction(bench, toggle("lampIn")))).toBe(IL["l1.c7.hintLoopClosedNoPush"]);
    bench = applyAction(bench, pct(60));
    expect(hintFor(bench)).toBe(IL["l1.c7.hintPushOnGapOpen"]);
    bench = applyAction(bench, toggle("lampIn"));
    expect(isRestored(bench)).toBe(true);
    expect(hintFor(bench)).toBeNull();
  });

  it("gives no unaided credit to an assisted or single-rule solve", () => {
    const solve = (setup: FaultSetup, assisted: boolean) => {
      let attempt = startAttempt(setup, 1);
      if (assisted) attempt = requestHelp(attempt);
      return noteChange(attempt, true);
    };
    expect(earnsMastery(solve(CHECK_FAULT, false))).toBe(true);
    expect(earnsMastery(solve(CHECK_FAULT, true))).toBe(false);
    expect(earnsMastery(solve({ variant: "openGap", openClip: "lampOut" }, false))).toBe(false);
    expect(earnsMastery(solve({ variant: "zeroSupply", openClip: null }, false))).toBe(false);
    // Help used earlier in the attempt still counts after further changes.
    const helped = noteChange(noteChange(requestHelp(startAttempt(CHECK_FAULT, 2)), false), true);
    expect(earnsMastery(helped)).toBe(false);
  });

  it("names both rules in the solved line only for a compound fault", () => {
    expect(solvedText(CHECK_FAULT, false)).toBe(IL["l1.c7.solvedUnaided"]);
    expect(solvedText(CHECK_FAULT, true)).toBe(IL["l1.c7.solvedAssisted"]);
    expect(solvedText({ variant: "zeroSupply", openClip: null }, false)).toBe(IL["l1.replay.pushUnaided"]);
    expect(solvedText({ variant: "openGap", openClip: "lampIn" }, false)).toBe(CARRIED.gapUnaided);
    expect(solvedText({ variant: "openGap", openClip: "lampIn" }, true)).toBe(CARRIED.practiceAssisted);
  });

  it("deals only fresh compound faults while mastery is open, never the last setup", () => {
    for (let i = 0; i < 40; i += 1) {
      const r = i / 40;
      const fault = dealFault(CHECK_FAULT, () => r, { mastery: true });
      expect(fault.variant).toBe("compound");
      expect(fault.openClip).not.toBe(CHECK_FAULT.openClip);
    }
  });

  it("never repeats the previous practice variant after mastery", () => {
    for (const previous of [CHECK_FAULT, { variant: "openGap", openClip: "lampOut" }, { variant: "zeroSupply", openClip: null }] as FaultSetup[]) {
      for (let i = 0; i < 20; i += 1) {
        const r = i / 20;
        const fault = dealFault(previous, () => r);
        expect(fault.variant).not.toBe(previous.variant);
        expect(fault.openClip === null).toBe(fault.variant === "zeroSupply");
        expect(isRestored(benchForFault(fault))).toBe(false);
      }
    }
  });

  it("reports this run and the session best", () => {
    const unaided = { xp: 30, unaided: true };
    const assisted = { xp: 25, unaided: false };
    expect(resultLines(null, null)).toEqual({ thisRun: null, best: null });
    expect(resultLines(assisted, bestOf(unaided, assisted))).toEqual({ thisRun: CARRIED.thisRunAssisted, best: IL["l1.c8.bestUnaidedSession"] });
    expect(resultLines(unaided, unaided)).toEqual({ thisRun: CARRIED.thisRunUnaided, best: null });
  });
});

describe("lamp brightness (D1)", () => {
  it("rises with every supply step, with no 30% floor, and is zero only without current", () => {
    let prev = 0;
    for (let pct = 5; pct <= 100; pct += 5) {
      const g = lampGlow(makeBench({ switchClosed: true, pct }));
      expect(g).toBeGreaterThan(prev);
      prev = g;
    }
    expect(lampGlow(makeBench({ switchClosed: true, pct: 5 }))).toBeLessThan(lampGlow(makeBench({ switchClosed: true, pct: 30 })));
    expect(lampGlow(makeBench({ switchClosed: true, pct: 0 }))).toBe(0);
    expect(lampGlow(makeBench({ switchClosed: false, pct: 100 }))).toBe(0);
  });
});
