// Round 3 no-credit rules (item 564; Leo r2 supplement, Astra blocker 4, Neon blockers 2-3): a compound setup dealt
// again once all six clips appeared this session is practice only, never certifies unaided mastery and never upgrades
// or replaces the session score, across Replay from start. Relative supply steps chain on the latest setting.
import { describe, expect, it } from "vitest";
import { noteChange, requestHelp, startAttempt } from "@/lib/lesson/switchItOn/attempt";
import { IL } from "./contract";
import {
  CHECK_FAULT,
  CLIP_IDS,
  applyAction,
  benchForFault,
  benchPill,
  checkFaultFor,
  dealFault,
  isMasteryCheck,
  makeBench,
  markPractice,
  unseenCompound,
  type ClipId,
  type FaultSetup,
} from "./bench";
import { CARRIED, PRACTICE_RUN, bestOf, earnsMastery, faultIntro, replayLabel, resultLines, solvedText, type RunResult } from "./lesson";

const solve = (setup: FaultSetup, help: boolean) => {
  let attempt = startAttempt(setup, 1);
  if (help) attempt = requestHelp(attempt);
  return noteChange(attempt, true);
};
const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("exhausted compound pool", () => {
  it("deals the six clips fresh, then marks every repeat practice-only (also after Replay from start)", () => {
    const dealt: ClipId[] = [];
    let previous: FaultSetup | null = null;
    for (let n = 0; n < 6; n += 1) {
      const setup: FaultSetup = n === 0 ? checkFaultFor(dealt) : markPractice(dealFault(previous, seq([0.37, 0.81, 0.05]), { mastery: true, avoid: dealt }), dealt, false);
      expect(setup.practiceOnly, `deal ${n + 1}`).toBeUndefined();
      expect(dealt).not.toContain(setup.openClip);
      dealt.push(setup.openClip!);
      previous = setup;
    }
    expect(unseenCompound(dealt)).toEqual([]);
    for (let n = 7; n <= 12; n += 1) {
      const replay = markPractice(dealFault(previous, Math.random, { mastery: true, avoid: dealt }), dealt, false);
      expect(replay.variant).toBe("compound");
      expect(replay.practiceOnly, `deal ${n}`).toBe(true);
      expect(isMasteryCheck(replay)).toBe(false);
      previous = replay;
    }
    // Replay from start keeps the session list, so Card 7 itself is practice-only now.
    const card7 = checkFaultFor(dealt, Math.random);
    expect(card7.practiceOnly).toBe(true);
  });

  it("never certifies mastery on a practice repeat, with or without help, whatever the order", () => {
    const repeat: FaultSetup = { variant: "compound", openClip: "lampIn", practiceOnly: true };
    expect(earnsMastery(solve(repeat, false))).toBe(false);
    expect(earnsMastery(solve(repeat, true))).toBe(false);
    // Help pressed then solved in one tick, or solved then help: never unaided.
    const assisted = noteChange(requestHelp(startAttempt(CHECK_FAULT, 1)), true);
    expect(earnsMastery(assisted)).toBe(false);
    const solvedFirst = requestHelp(noteChange(startAttempt(CHECK_FAULT, 1), true));
    expect(solvedFirst.solved).toBe(true);
    expect(earnsMastery(solvedFirst)).toBe(true);
  });

  it("does not mark a fresh clip or a post-mastery deal as practice-only", () => {
    expect(markPractice({ variant: "compound", openClip: "lampOut" }, ["lampIn"], false).practiceOnly).toBeUndefined();
    expect(markPractice({ variant: "compound", openClip: "lampIn" }, ["lampIn"], true).practiceOnly).toBeUndefined();
    expect(markPractice({ variant: "openGap", openClip: "lampIn" }, ["lampIn"], false).practiceOnly).toBeUndefined();
    expect(earnsMastery(solve({ variant: "compound", openClip: "lampOut" }, false))).toBe(true);
  });

  it("uses Leo's practice wording for intro, solved lines and the replay button", () => {
    const repeat: FaultSetup = { variant: "compound", openClip: "lampIn", practiceOnly: true };
    expect(faultIntro(repeat, IL["l1.replay.text"])).toBe(IL["l1.replay.practiceOnlyText"]);
    expect(faultIntro(CHECK_FAULT, IL["l1.c7.text"])).toBe(IL["l1.c7.text"]);
    expect(solvedText(repeat, false)).toBe(IL["l1.replay.practiceOnlySolvedNoHint"]);
    expect(solvedText(repeat, true)).toBe(IL["l1.replay.practiceOnlySolvedAssisted"]);
    expect(solvedText(CHECK_FAULT, false)).toBe(IL["l1.c7.solvedUnaided"]);
    expect(replayLabel({ mastery: false, unseen: 0, promiseFresh: true })).toBe(IL["l1.c7.replayPracticeLabel"]);
    expect(replayLabel({ mastery: false, unseen: 0, promiseFresh: false })).toBe(IL["l1.c7.replayPracticeLabel"]);
    expect(replayLabel({ mastery: false, unseen: 2, promiseFresh: true })).toBe(CARRIED.replayUnaided);
    expect(replayLabel({ mastery: true, unseen: 0, promiseFresh: false })).toBe(CARRIED.replayLabel);
  });
});

describe("session score with practice runs", () => {
  const assisted: RunResult = { xp: 25, unaided: false };
  const unaided: RunResult = { xp: 30, unaided: true };
  it("keeps a prior +25 or +30 best and never lets a practice run replace or upgrade it", () => {
    for (const prior of [assisted, unaided]) {
      const best = bestOf(prior, PRACTICE_RUN);
      expect(best).toEqual(prior);
      const lines = resultLines(PRACTICE_RUN, best);
      expect(lines.thisRun).toBe(IL["l1.c8.thisRunPracticeOnly"]);
      expect(lines.best).toBe(prior.unaided ? IL["l1.c8.bestUnaidedSession"] : IL["l1.c8.bestAssistedSession"]);
    }
  });
  it("shows no session best after a practice run with no earlier score", () => {
    expect(bestOf(null, PRACTICE_RUN)).toBeNull();
    expect(resultLines(PRACTICE_RUN, null)).toEqual({ thisRun: IL["l1.c8.thisRunPracticeOnly"], best: null });
  });
  it("still upgrades a legitimate fresh unaided solve", () => {
    expect(bestOf(assisted, unaided)).toEqual(unaided);
    expect(resultLines(unaided, unaided)).toEqual({ thisRun: CARRIED.thisRunUnaided, best: null });
  });
});

describe("relative supply steps and the Card 5 pill", () => {
  it("chains two steps in one tick from the latest setting", () => {
    let bench = makeBench({ pct: 50 });
    bench = applyAction(bench, { type: "stepPct", delta: 5 });
    bench = applyAction(bench, { type: "stepPct", delta: 5 });
    expect(bench.pct).toBe(60);
    bench = applyAction(applyAction(bench, { type: "stepPct", delta: 10 }), { type: "stepPct", delta: 10 });
    expect(bench.pct).toBe(80);
    expect(applyAction(makeBench({ pct: 100 }), { type: "stepPct", delta: 5 }).pct).toBe(100);
    expect(applyAction(makeBench({ pct: 0 }), { type: "stepPct", delta: -10 }).pct).toBe(0);
  });
  it("keeps the clip-open pill with two or more gaps on Card 5", () => {
    const clips = Object.fromEntries(CLIP_IDS.map((id) => [id, id !== "lampIn" && id !== "lampOut"])) as Record<ClipId, boolean>;
    expect(benchPill(makeBench({ switchClosed: true, pct: 100, clips }), { card5: true })).toBe(IL["l1.c5.statusPillOpen"]);
    expect(benchPill(benchForFault({ variant: "openGap", openClip: "lampOut" }), { card5: true })).toBe(IL["l1.c5.statusPillOpen"]);
  });
});
