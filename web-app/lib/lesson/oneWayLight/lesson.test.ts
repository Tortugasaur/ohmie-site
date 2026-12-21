// The One-Way Light: the pure lesson model against Leo's teaching contract (canonical copy 94b0c950). Every "must
// never earn credit" case is pinned here before any reviewer sees the build.
import { describe, expect, it } from "vitest";
import { L3 } from "./contract";
import {
  ASSISTED_XP,
  CLIP_IDS,
  CLUE_IDS,
  FIRST_PAIR,
  MARKERS,
  PAIRS as PAIR_PLUS,
  PAIR_IDS,
  SCREENS,
  UNAIDED_XP,
  canAdvance,
  controlsLive,
  depthUnlocked,
  earnsUnaidedMastery,
  failingParts,
  OPPOSITE,
  POS_WORDS,
  S5_CLIP_NAMES,
  CLIP_NAMES,
  CLUE_CAPTIONS,
  fill,
  isLit,
  lampLit,
  longLegSide,
  plusSide,
  s1Status,
  s1Text,
  s5ClipLabel,
  s5Positions,
  s2FeedbackKey,
  s2LockLine,
  s2Nudge,
  s2Observed,
  s2Prompt,
  s3Done,
  s3Nudge,
  s4Line,
  s4LineKey,
  s4Prompt,
  s4PromptKey,
  s5EntryText,
  s4TraceButton,
  s5Hint,
  s5View,
  screenDone,
  startLesson,
  statusPill,
  step as dealtStep,
  setupTester,
  MARKER_SETUPS,
  LED_WAYS,
  type MarkerSetup,
  type PlusSide,
  type Attempt,
  testerLit,
  unseenPairs,
  canNextMarker,
  s5Progress,
  type Action,
  type ClipId,
  type ClueId,
  type Lesson,
  type LedWay,
  type PairId,
  type Tester,
} from "./lesson";

const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// ── Fixed benches for the older tests ─────────────────────────────────────────
// Deals now draw each marker's open clip and LED way at random (Leo, e6179). The tests written before that name six
// fixed benches: a reversed LED with both clips closed, or a forward LED with the minus clip open. Both are benches a
// learner can stand at (the first is a dealt reversed marker after its open clip is closed with the switch off), so
// those tests keep them: `step` below is the real step, then the marker that just arrived is set to its fixed bench.
// Tests of the real deal use `dealtStep` and `rig`.
type Fault = "reversed" | "minusClip";
const VARIANT_IDS = ["rightReversed", "bottomClip", "rightClip", "topReversed", "bottomReversed", "topClip"] as const;
type VariantId = (typeof VARIANT_IDS)[number];
const VARIANTS: Record<VariantId, { plus: PlusSide; fault: Fault }> = {
  rightReversed: { plus: "right", fault: "reversed" },
  bottomClip: { plus: "bottom", fault: "minusClip" },
  rightClip: { plus: "right", fault: "minusClip" },
  topReversed: { plus: "top", fault: "reversed" },
  bottomReversed: { plus: "bottom", fault: "reversed" },
  topClip: { plus: "top", fault: "minusClip" },
};
const PAIRS: Record<PairId, readonly [VariantId, VariantId]> = { rightBottom: ["rightReversed", "bottomClip"], rightTop: ["rightClip", "topReversed"], bottomTop: ["bottomReversed", "topClip"] };
const CLOSED_CLIPS = { plus: true, minus: true };
const variantTester = (id: VariantId): Tester =>
  VARIANTS[id].fault === "reversed" ? { on: false, clips: CLOSED_CLIPS, led: "reversed" } : { on: false, clips: { plus: true, minus: false }, led: "forward" };
const attemptVariant = (a: Pick<Attempt, "pair" | "marker">): VariantId => PAIRS[a.pair][a.marker];
const fixedSetup = (id: VariantId): MarkerSetup => ({ open: "minus", led: VARIANTS[id].fault === "reversed" ? "reversed" : "forward" });
const step = (state: Lesson, action: Action, random?: () => number): Lesson => {
  const next = dealtStep(state, action, random);
  const a = next.attempt;
  if (!a || (state.attempt?.id === a.id && state.attempt.marker === a.marker) || next.screen !== "s5") return next;
  return { ...next, attempt: { ...a, setups: [fixedSetup(PAIRS[a.pair][0]), fixedSetup(PAIRS[a.pair][1])] }, tester: variantTester(attemptVariant(a)) };
};
/** A real deal with chosen setups: the marker on the bench opens as dealt. Test input only. */
const rig = (state: Lesson, setups: readonly [MarkerSetup, MarkerSetup]): Lesson => {
  const attempt = { ...state.attempt!, setups };
  return { ...state, attempt, tester: setupTester(setups[attempt.marker]) };
};
const run = (state: Lesson, actions: Action[], random: () => number = seeded(7)): Lesson => actions.reduce((s, a) => step(s, a, random), state);

const A = {
  lamp: { type: "toggleLamp" } as Action,
  bulb: { type: "flipBulb" } as Action,
  sw: { type: "toggleSwitch" } as Action,
  flip: { type: "flipLed" } as Action,
  advance: { type: "advance" } as Action,
  next: { type: "continue" } as Action,
  skip: { type: "skip" } as Action,
  hint: { type: "hint" } as Action,
  deal: { type: "deal" } as Action,
  nextMarker: { type: "nextMarker" } as Action,
  restart: { type: "restart" } as Action,
  profAuto: { type: "profTraceAuto" } as Action,
  profDone: { type: "profTraceDone" } as Action,
  prof: (instant = false): Action => ({ type: "profTrace", instant }),
  clip: (clip: ClipId): Action => ({ type: "toggleClip", clip }),
  predict: (index: number): Action => ({ type: "pickPredict", index }),
  why: (index: number): Action => ({ type: "pickWhy", index }),
  reconcile: (index: number): Action => ({ type: "reconcile", index }),
  inspect: (clue: ClueId): Action => ({ type: "inspect", clue }),
};
/** Every kind of action, for random play. */
const ALL_ACTIONS: Action[] = [
  A.lamp, A.bulb, A.sw, A.sw, A.flip, A.advance, A.next, A.skip, A.hint, A.nextMarker, A.deal, A.restart, A.prof(), A.prof(true), A.profAuto, A.profDone, A.reconcile(0), A.reconcile(1),
  ...[0, 1, 2, 3].flatMap((i) => [A.predict(i), A.why(i)]),
  ...(["long", "short", "flat"] as const).map((clue) => A.inspect(clue)),
  ...(["plus", "minus"] as const).map((clip) => A.clip(clip)),
];
const LATER: Action[] = [A.advance, A.predict(2), A.why(1), A.reconcile(0), A.inspect("long"), A.prof(), A.profAuto, A.profDone, A.clip("plus"), A.hint, A.nextMarker, A.deal, A.restart];

const S1_WORK = [A.bulb, A.sw];
const S2_TO_TEST = [A.predict(2), A.advance, A.why(1), A.advance];
const S2_WORK = [...S2_TO_TEST, A.flip, A.flip, A.advance, A.reconcile(0)];
const S3_WORK = [A.inspect("long"), A.inspect("short"), A.inspect("flat"), A.flip];
const S4_WORK = [A.prof(true), A.prof(true), A.flip];
const toS2 = () => run(startLesson(), [...S1_WORK, A.next]);
const toTest = () => run(toS2(), S2_TO_TEST);
const toS3 = () => run(toS2(), [...S2_WORK, A.next]);
const toS4 = () => run(toS3(), [...S3_WORK, A.next]);
const toRepair = () => run(toS4(), [A.prof(true), A.prof(true)]);
const toS5 = (random = seeded(7), from: Lesson = startLesson()) => run(from, [...S1_WORK, A.next, ...S2_WORK, A.next, ...S3_WORK, A.next, ...S4_WORK, A.next], random);
/** The right repair for the bench as it stands: close every open clip, turn a reversed LED, and switch on last. */
const fixActions = (tester: Tester): Action[] => [
  ...CLIP_IDS.filter((clip) => !tester.clips[clip]).map(A.clip),
  ...(tester.led === "reversed" ? [A.flip] : []),
  ...(tester.on ? [] : [A.sw]),
];
/** Light the marker on the bench the right way. */
const solveMarker = (s: Lesson): Lesson => run(s, fixActions(s.tester));
/** Light every marker left in the pair the right way. */
const solve = (s: Lesson): Lesson => {
  let next = solveMarker(s);
  if (canNextMarker(next)) next = solveMarker(step(next, A.nextMarker));
  return next;
};
const variantOf = (s: Lesson): VariantId => attemptVariant(s.attempt!);
/** Screen 5 on a chosen pair: play hinted rounds until it is dealt (every round is assisted, so nothing is earned). */
function s5On(pair: PairId): Lesson {
  for (let seed = 1; seed < 400; seed += 1) {
    const random = seeded(seed);
    let s = toS5(random);
    for (let i = 0; i < PAIR_IDS.length - 1 && s.attempt?.pair !== pair; i += 1) s = step(solve(step(s, A.hint)), A.deal, random);
    if (s.attempt?.pair === pair && s.attempt.kind !== "practice") return s;
  }
  throw new Error(`could not deal ${pair}`);
}
/** Screen 5 on a chosen marker bench, reached clean: its pair dealt, and marker 1 lit first try if it is marker 2. */
function s5Marker(variant: VariantId): Lesson {
  const pair = PAIR_IDS.find((id) => PAIRS[id].includes(variant))!;
  const start = s5On(pair);
  return PAIRS[pair][0] === variant ? start : step(solveMarker(start), A.nextMarker);
}
/** No verdict and no named fault. Position words are fine ("flat rim edge on left"). */
const VERDICT = /revers|backward|wrong|correct|properly|right way|open clip|faces|toward|went dark|instead/i;
const HINTS = [L3["l3.s5.hint1"], L3["l3.s5.hint2Switch"], L3["l3.s5.hint2Reversed"], L3["l3.s5.hint2Clip"], L3["l3.s5.hint2Clips"], L3["l3.s5.hint2Both"], L3["l3.s5.hint2BothClips"]];

describe("Screen 1: fort bulb and protected LED tester", () => {
  it("starts with the bulb lit, the tester off and Continue locked", () => {
    const s = startLesson();
    expect(lampLit(s.lamp)).toBe(true);
    expect(isLit(s)).toBe(false);
    expect(statusPill(s)).toBe(L3["l3.status.lightOff"]);
    expect(s1Text(s)).toBe(L3["l3.s1.text"]);
    expect(step(s, A.next)).toBe(s);
  });

  it("never continues after testing only the bulb or only the LED tester", () => {
    for (const actions of [[A.bulb], [A.bulb, A.bulb, A.lamp, A.lamp], [A.sw], [A.sw, A.sw, A.sw]]) {
      const s = run(startLesson(), actions);
      expect(screenDone(s), JSON.stringify(actions)).toBe(false);
      expect(step(s, A.next)).toBe(s);
    }
  });

  it("gives no bulb credit for a flip with the bulb switched off", () => {
    const s = run(startLesson(), [A.lamp, A.bulb, A.bulb, A.sw]);
    expect(s.s1).toEqual({ bulbDone: false, ledDone: true });
    expect(s.live).toBe(L3["l3.s1.liveLedLit"]);
    expect(run(startLesson(), [A.lamp, A.bulb]).live).toBe(L3["l3.s1.liveBulbFlippedOff"]);
    expect(step(s, A.next)).toBe(s);
    const on = run(s, [A.lamp, A.bulb]);
    expect(on.live).toBe(L3["l3.s1.liveBulbFlipped"]);
    expect(screenDone(on)).toBe(true);
  });

  it("opens Continue in either order and keeps it once something is switched off", () => {
    for (const actions of [S1_WORK, [A.sw, A.bulb]]) {
      const s = run(startLesson(), actions);
      expect(screenDone(s)).toBe(true);
      expect(lampLit(s.lamp)).toBe(true);
      expect(s1Text(s)).toBe(L3["l3.s1.afterBoth"]);
      const off = step(s, A.sw);
      expect(screenDone(off)).toBe(true);
      expect(s1Text(off)).toBe(L3["l3.s1.afterBothOff"]);
      expect(step(off, A.next).screen).toBe("s2");
    }
  });

  it("never flips the LED or opens a clip here, so Screen 2 stays unspoiled", () => {
    const s = run(startLesson(), [A.sw]);
    for (const action of [A.flip, A.clip("minus"), ...LATER]) expect(step(s, action), action.type).toBe(s);
  });
});

describe("Screen 2: predict, give a reason, flip the LED, explain", () => {
  it("carries the tester switch in and locks the bench through Predict and Why?", () => {
    const off = run(startLesson(), [...S1_WORK, A.sw, A.next]);
    expect(off.tester).toEqual({ on: false, clips: { plus: true, minus: true }, led: "forward" });
    for (const s of [toS2(), run(toS2(), [A.predict(0), A.advance])]) {
      expect(controlsLive(s)).toBe(false);
      for (const action of [A.flip, A.sw, A.clip("plus"), A.lamp, A.bulb]) expect(step(s, action), action.type).toBe(s);
    }
  });

  it("never skips Predict or Why?, and a pick alone never commits", () => {
    const s = toS2();
    expect(step(s, A.advance)).toBe(s);
    for (const index of [-1, 4, 1.5, Number.NaN]) expect(step(s, A.predict(index)), String(index)).toBe(s);
    // Arrow keys move the radio pick: the step does not change until the step button is pressed.
    const moved = run(s, [A.predict(0), A.predict(1), A.predict(2), A.predict(3)]);
    expect(moved.s2).toMatchObject({ step: "predict", predict: 3 });
    const why = step(moved, A.advance);
    expect(why.s2.step).toBe("why");
    expect(step(why, A.advance)).toBe(why);
    for (const index of [-1, 4, 0.5]) expect(step(why, A.why(index))).toBe(why);
    expect(step(why, A.predict(2))).toBe(why);
    expect(step(why, A.reconcile(0))).toBe(why);
    const picked = run(why, [A.why(0), A.why(2)]);
    expect(picked.s2).toMatchObject({ step: "why", why: 2 });
    expect(controlsLive(picked)).toBe(false);
  });

  it("opens Test without credit for the lit forward LED it starts with", () => {
    const s = toTest();
    expect(isLit(s)).toBe(true);
    expect(s.s2).toMatchObject({ sawReversed: false, sawForward: false });
    expect(canAdvance(s)).toBe(false);
    expect(step(s, A.advance)).toBe(s);
    expect(s.live).toContain(L3["l3.s2.test.simNote"]);
    expect(s2LockLine(s)).toBe(L3["l3.s2.test.lockContinue"]);
  });

  it("needs both powered orientations: reversed and dark, then forward and lit", () => {
    const dark = step(toTest(), A.flip);
    expect(isLit(dark)).toBe(false);
    expect(dark.s2).toMatchObject({ sawReversed: true, sawForward: false });
    expect(s2Nudge(dark)).toBe(L3["l3.s2.test.nudgeFlipBack"]);
    // The flip turned a lit LED dark, and the line says so.
    expect(dark.live).toBe(`${L3["l3.s2.liveReversedWentDark"]} ${L3["l3.s2.test.nudgeFlipBack"]}`);
    // Off and on again with the LED still reversed: it was dark already, so nothing "went" dark.
    const again = run(dark, [A.sw, A.sw]);
    expect(again.live).toBe(`${L3["l3.s2.liveReversedDark"]} ${L3["l3.s2.test.nudgeFlipBack"]}`);
    expect(step(dark, A.advance)).toBe(dark);
    const lit = step(dark, A.flip);
    expect(isLit(lit)).toBe(true);
    expect(s2Observed(lit.s2)).toBe(true);
    expect(lit.live).toBe(L3["l3.s2.liveForwardLit"]);
    expect(step(lit, A.advance).s2.step).toBe("explain");
  });

  it("counts nothing that happens with the switch off", () => {
    const off = step(toTest(), A.sw);
    expect(s2Prompt(off)).toBe(L3["l3.s2.test.promptSwitchOn"]);
    for (const flips of [1, 2, 3, 6]) {
      const s = run(off, Array.from({ length: flips }, () => A.flip));
      expect(s.s2, `${flips} flips`).toMatchObject({ sawReversed: false, sawForward: false });
      expect(s2Nudge(s)).toBe(L3["l3.s2.test.nudgeSwitchOn"]);
      expect(s.live).toBe(`${L3["l3.s2.liveFlippedSwitchOff"]} ${L3["l3.s2.test.nudgeSwitchOn"]}`);
      expect(step(s, A.advance)).toBe(s);
    }
    // Reversed seen under power, then flipped forward with the switch off: forward is still unseen.
    const half = run(toTest(), [A.flip, A.sw, A.flip]);
    expect(half.s2).toMatchObject({ sawReversed: true, sawForward: false });
    expect(step(half, A.advance)).toBe(half);
    // Switching back on shows the forward LED lit under power.
    expect(s2Observed(step(half, A.sw).s2)).toBe(true);
  });

  it("does not count a lit forward LED seen before the reversed one", () => {
    const s = run(toTest(), [A.sw, A.sw, A.sw, A.sw]);
    expect(isLit(s)).toBe(true);
    expect(s2Observed(s.s2)).toBe(false);
  });

  it("keeps wrap-up and Engineering depth locked until the reconcile pick, which takes either choice once", () => {
    const explain = run(toTest(), [A.flip, A.flip, A.advance]);
    expect(depthUnlocked(explain)).toBe(false);
    expect(screenDone(explain)).toBe(false);
    expect(step(explain, A.next)).toBe(explain);
    expect(s2LockLine(explain)).toBe(L3["l3.s2.lockReconcile"]);
    for (const index of [-1, 2, 0.5]) expect(step(explain, A.reconcile(index))).toBe(explain);
    for (const pick of [0, 1]) {
      const s = step(explain, A.reconcile(pick));
      expect(s.s2.reconcile).toBe(pick);
      expect(s.live).toContain(pick === 0 ? L3["l3.s2.badgeFits"] : L3["l3.s2.badgeCheck"]);
      expect(step(s, A.reconcile(1 - pick))).toBe(s);
      expect(depthUnlocked(s)).toBe(true);
      expect(step(s, A.next).screen).toBe("s3");
    }
    // Flipping during Explain changes no credit.
    expect(run(explain, [A.flip, A.sw]).s2).toEqual(explain.s2);
  });

  it("has one targeted line for each of the sixteen prediction and reason pairs, and none blocks the lesson", () => {
    const keys = new Set<string>();
    for (let p = 0; p < 4; p += 1)
      for (let w = 0; w < 4; w += 1) {
        keys.add(s2FeedbackKey(p, w));
        expect(run(toS2(), [A.predict(p), A.advance, A.why(w), A.advance, A.flip, A.flip, A.advance, A.reconcile(1), A.next]).screen).toBe("s3");
      }
    expect([...keys].sort()).toEqual(["bothMatched", "neitherMatched", "outcomeOnly", "outcomeUncertainWhy", "reasonOnly", "uncertainExplored", "uncertainWithReason"].map((k) => `l3.s2.fb.${k}`).sort());
    expect(s2FeedbackKey(2, 1)).toBe("l3.s2.fb.bothMatched");
    expect(s2FeedbackKey(2, 3)).toBe("l3.s2.fb.outcomeUncertainWhy");
    expect(s2FeedbackKey(3, 1)).toBe("l3.s2.fb.uncertainWithReason");
    expect(s2FeedbackKey(3, 3)).toBe("l3.s2.fb.uncertainExplored");
    expect(s2FeedbackKey(0, 1)).toBe("l3.s2.fb.reasonOnly");
    expect(s2FeedbackKey(1, 2)).toBe("l3.s2.fb.neitherMatched");
  });
  it("says nothing of the answer before the reconcile pick, for all sixteen prediction and reason pairs", () => {
    const answer = [L3["l3.s2.reconcile.explain"], L3["l3.s2.studentDidNotHold"], L3["l3.s2.eng"], L3["l3.s2.badgeFits"], L3["l3.s2.badgeCheck"]];
    for (let predict = 0; predict < 4; predict += 1) {
      for (let why = 0; why < 4; why += 1) {
        const before = run(toS2(), [A.predict(predict), A.advance, A.why(why), A.advance, A.flip, A.flip, A.advance]);
        expect(before.s2).toMatchObject({ step: "explain", reconcile: null });
        // Only the neutral comparison with the learner's own picks, then the question.
        expect(before.live).toBe(`${L3[s2FeedbackKey(predict, why)]} ${L3["l3.s2.reconcile.stem"]}`);
        for (const text of answer) expect(before.live.includes(text), `${predict}/${why}: ${text}`).toBe(false);
        expect(depthUnlocked(before)).toBe(false);
        expect(screenDone(before)).toBe(false);
        for (const pick of [0, 1]) {
          const after = step(before, A.reconcile(pick));
          expect(after.live).toContain(L3["l3.s2.reconcile.explain"]);
          expect(after.live).toContain(L3["l3.s2.studentDidNotHold"]);
          expect(depthUnlocked(after)).toBe(true);
        }
      }
    }
  });
});

describe("Screen 3: read the untrimmed LED and align it", () => {
  it("opens dark with the LED reversed and nothing inspected", () => {
    const s = toS3();
    expect(s.s3).toEqual({ inspected: [], last: null, led: "reversed" });
    expect(statusPill(s)).toBe(L3["l3.status.lightDarkSwitchOn"]);
    expect(step(s, A.sw)).toBe(s);
    expect(step(s, A.clip("plus"))).toBe(s);
  });

  it("never completes on clue inspection alone", () => {
    const s = run(toS3(), [A.inspect("long"), A.inspect("short"), A.inspect("flat")]);
    expect(s3Done(s.s3)).toBe(false);
    expect(s3Nudge(s.s3)).toBe(L3["l3.s3.nudgeAlign"]);
    expect(depthUnlocked(s)).toBe(false);
    expect(step(s, A.next)).toBe(s);
  });

  it("never completes on alignment alone, or with a clue pressed three times", () => {
    const aligned = step(toS3(), A.flip);
    expect(isLit(aligned)).toBe(true);
    expect(s3Nudge(aligned.s3)).toBe(L3["l3.s3.nudgeClues"]);
    expect(step(aligned, A.next)).toBe(aligned);
    const same = run(aligned, [A.inspect("long"), A.inspect("long"), A.inspect("long")]);
    expect(same.s3.inspected).toEqual(["long"]);
    expect(step(same, A.next)).toBe(same);
    expect(step(same, { type: "inspect", clue: "dome" as never })).toBe(same);
  });

  it("completes in either order, and not while the LED is flipped back", () => {
    for (const actions of [S3_WORK, [A.flip, A.inspect("flat"), A.inspect("short"), A.inspect("long")]]) {
      const s = run(toS3(), actions);
      expect(screenDone(s)).toBe(true);
      expect(depthUnlocked(s)).toBe(true);
      const back = step(s, A.flip);
      expect(screenDone(back)).toBe(false);
      expect(step(back, A.next)).toBe(back);
      expect(run(back, [A.flip, A.next]).screen).toBe("s4");
    }
  });
});

/** Screen 4, every dark cell: [repair line, action chip]. Written out by hand from Leo's e6175 partition. */
const S4_PARTITION: Record<string, [string | null, string]> = {
  "on 0 reversed": [null, "l3.s4.prompt"],
  "on 1 forward": ["l3.s4.wrongOpenClip", "l3.s4.promptCloseClip"],
  "on 1 reversed": ["l3.s4.wrongOpenClipAndReversed", "l3.s4.promptFlipAndClip"],
  "on 2 forward": ["l3.s4.wrongOpenClips", "l3.s4.promptCloseClips"],
  "on 2 reversed": ["l3.s4.wrongOpenClipsAndReversed", "l3.s4.promptFlipAndClips"],
  "off 0 forward": ["l3.s4.wrongSwitchOff", "l3.s4.promptSwitchOn"],
  "off 0 reversed": ["l3.s4.wrongSwitchAndReversed", "l3.s4.promptSwitchAndFlip"],
  "off 1 forward": ["l3.s4.wrongSwitchAndClip", "l3.s4.promptSwitchAndClip"],
  "off 1 reversed": ["l3.s4.wrongSwitchAndFault", "l3.s4.promptSwitchAndFix"],
  "off 2 forward": ["l3.s4.wrongSwitchAndClips", "l3.s4.promptSwitchAndClips"],
  "off 2 reversed": ["l3.s4.wrongSwitchAndFaultClips", "l3.s4.promptSwitchAndFixClips"],
};

describe("Screen 4: Professor Ohmie's two checks, then the guided repair", () => {
  it("names one clip or both, the switch and the LED exactly as the tester stands: 11 dark cells, 11 different lines", () => {
    expect(Object.keys(S4_PARTITION)).toHaveLength(11);
    expect(new Set(Object.values(S4_PARTITION).map(([, prompt]) => prompt)).size).toBe(11);
    expect(new Set(Object.values(S4_PARTITION).map(([line]) => line)).size).toBe(11);
    // Closed clips are never called open: switch off with a reversed LED says the clips are closed.
    expect(L3["l3.s4.wrongSwitchAndReversed"]).toMatch(/Both clips are closed/);
    const s: Lesson = { ...toRepair(), tester: { on: false, clips: { plus: true, minus: true }, led: "reversed" } };
    expect([s4LineKey(s), s4PromptKey(s)]).toEqual(["l3.s4.wrongSwitchAndReversed", "l3.s4.promptSwitchAndFlip"]);
  });

  it("with static steps, step 1 names the press that shows step 2, on the button and in the announcement", () => {
    const timed = step(toS4(), A.prof());
    expect([s4TraceButton(toS4()).label, s4TraceButton(timed).label, timed.live]).toEqual([L3["l3.s4.traceBtn"], L3["l3.s4.traceBtn"], `${L3["l3.s4.step1Label"]}.`]);
    const one = step(toS4(), A.prof(true));
    expect(one.live).toBe(L3["l3.s4.liveStep1Reduced"]);
    expect(s4TraceButton(one)).toEqual({ label: L3["l3.s4.traceNextBtn"], description: L3["l3.s4.traceNextBtnAria"], next: true });
    const two = step(one, A.prof(true));
    expect([two.s4.traceStep, two.s4.demoDone, s4TraceButton(two).next]).toEqual([2, true, false]);
  });

  it("opens with the switch on, both clips closed and the LED reversed", () => {
    const s = toS4();
    expect(s.tester).toEqual({ on: true, clips: { plus: true, minus: true }, led: "reversed" });
    expect(statusPill(s)).toBe(L3["l3.status.lightDarkSwitchOn"]);
  });

  it("never opens the controls or Continue before the worked check has finished", () => {
    const start = toS4();
    const step1 = step(start, A.prof());
    const step2 = step(step1, A.profAuto);
    for (const s of [start, step1, step2]) {
      expect(controlsLive(s)).toBe(false);
      for (const action of [A.flip, A.sw, A.clip("plus"), A.clip("minus"), A.next]) expect(step(s, action), action.type).toBe(s);
    }
    expect(controlsLive(step(step2, A.profDone))).toBe(true);
  });

  it("cannot be rushed: a timed check ignores extra presses and out-of-order events", () => {
    const start = toS4();
    expect(step(start, A.profAuto)).toBe(start);
    expect(step(start, A.profDone)).toBe(start);
    const step1 = step(start, A.prof());
    for (const action of [A.prof(), A.prof(true), A.profDone]) expect(step(step1, action)).toBe(step1);
    const step2 = step(step1, A.profAuto);
    expect(step2.s4.demoDone).toBe(false);
    for (const action of [A.prof(), A.profAuto]) expect(step(step2, action)).toBe(step2);
    const done = step(step2, A.profDone);
    expect(done.s4.demoDone).toBe(true);
    expect(step(done, A.profDone)).toBe(done);
  });

  it("shows both checks as static steps, one press each, under reduced motion", () => {
    const one = step(toS4(), A.prof(true));
    expect(one.s4).toMatchObject({ traceStep: 1, instant: true, demoDone: false });
    expect(controlsLive(one)).toBe(false);
    const two = step(one, A.prof(true));
    expect(two.s4).toMatchObject({ traceStep: 2, demoDone: true });
    expect(two.live).toContain(L3["l3.s4.liveModelDone"]);
  });

  it("credits only switch on, both clips closed and LED forward, across all sixteen tester states", () => {
    for (const on of [true, false]) for (const plus of [true, false]) for (const minus of [true, false]) for (const led of ["forward", "reversed"] as LedWay[]) {
      const tester: Tester = { on, clips: { plus, minus }, led };
      const lit = on && plus && minus && led === "forward";
      expect(testerLit(tester), JSON.stringify(tester)).toBe(lit);
      const s: Lesson = { ...toRepair(), tester };
      // Leo's partition (e6175): power x open clips (0, 1, 2) x LED way, one line and one prompt per cell.
      const cell = `${on ? "on" : "off"} ${(plus ? 0 : 1) + (minus ? 0 : 1)} ${led}`;
      const [line, prompt] = S4_PARTITION[cell] ?? [null, "lit"];
      if (!lit) {
        expect(s4LineKey(s), JSON.stringify(tester)).toBe(line);
        expect(s4PromptKey(s)).toBe(prompt);
      }
      expect(failingParts(tester).length === 0).toBe(lit);
    }
  });

  it("reaches every dark state by play without credit, and is done only when the LED lights", () => {
    const paths: Action[][] = [[A.sw], [A.clip("plus")], [A.clip("minus")], [A.clip("plus"), A.clip("minus")], [A.sw, A.flip], [A.clip("minus"), A.flip], [A.sw, A.clip("plus"), A.flip]];
    for (const path of paths) {
      const s = run(toRepair(), path);
      expect(s.s4.done, JSON.stringify(path)).toBe(false);
      expect(isLit(s)).toBe(false);
      expect(step(s, A.next)).toBe(s);
    }
    const detour = run(toRepair(), [A.clip("minus"), A.flip]);
    expect(s4Line(detour)).toBe(L3["l3.s4.wrongOpenClip"]);
    expect(s4Prompt(detour)).toBe(L3["l3.s4.promptCloseClip"]);
    const restored = step(detour, A.clip("minus"));
    expect(restored.s4).toMatchObject({ done: true, detour: true });
    expect(s4Line(restored)).toBe(L3["l3.s4.successRestored"]);
  });

  it("is fixed by flipping the LED, then freezes", () => {
    const s = run(toS4(), S4_WORK);
    expect(s.s4).toMatchObject({ done: true, detour: false });
    expect(s4Line(s)).toBe(L3["l3.s4.success"]);
    expect(s4Prompt(s)).toBe(L3["l3.s4.promptSolved"]);
    expect(controlsLive(s)).toBe(false);
    for (const action of [A.flip, A.sw, A.clip("plus")]) expect(step(s, action), action.type).toBe(s);
    expect(step(s, A.next).screen).toBe("s5");
  });
});

describe("Screen 5: marker pairs, each starting off, no cues", () => {
  it("has Leo's six marker benches in three pairs: one reversed LED and one open minus clip on two different turns", () => {
    expect(PAIRS).toEqual({
      rightBottom: ["rightReversed", "bottomClip"],
      rightTop: ["rightClip", "topReversed"],
      bottomTop: ["bottomReversed", "topClip"],
    });
    expect(MARKERS).toBe(2);
    expect(Object.values(PAIRS).flat().sort()).toEqual([...VARIANT_IDS].sort());
    for (const pair of PAIR_IDS) {
      const [first, second] = PAIRS[pair].map((id) => VARIANTS[id]);
      expect([first.fault, second.fault].sort(), pair).toEqual(["minusClip", "reversed"]);
      expect(first.plus, pair).not.toBe(second.plus);
      expect([first.plus, second.plus], pair).not.toContain("left");
    }
    // Every marker starts with its switch off.
    for (const id of VARIANT_IDS) {
      expect(variantTester(id)).toEqual(
        VARIANTS[id].fault === "reversed" ? { on: false, clips: { plus: true, minus: true }, led: "reversed" } : { on: false, clips: { plus: true, minus: false }, led: "forward" },
      );
    }
  });

  it("deals the first pair first: marker 1 of 2, switch off, dark, neutral, unhinted", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = toS5(seeded(seed));
      expect(s.attempt).toMatchObject({ pair: FIRST_PAIR, kind: "first", marker: 0, markerLit: false, assisted: false, hintLevel: 0, darkTests: 0, touched: false, solved: false });
      expect(variantOf(s)).toBe("rightReversed");
      expect(plusSide(s)).toBe("right");
      expect(s.tester.on).toBe(false);
      expect(isLit(s)).toBe(false);
      expect(s5Hint(s)).toBeNull();
      expect(s5View(s)).toEqual({ text: L3["l3.s5.text"], line: L3["l3.s5.neutralInitial"], solved: false, thisRun: null, best: null, dealLabel: null, progress: "Marker 1 of 2", nextMarker: false });
      expect(statusPill(s)).toBe(L3["l3.status.lightOff"]);
      expect(s.live).toBe(L3["l3.s5.entryLive"]);
    }
  });

  it("lets the learner explore for free with the switch off, on every marker", () => {
    const paths = [[A.flip], [A.flip, A.flip], [A.clip("plus")], [A.clip("minus")], [A.clip("plus"), A.clip("minus"), A.flip], [A.flip, A.clip("minus"), A.flip, A.clip("plus"), A.clip("plus"), A.clip("minus")]];
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      for (const path of paths) {
        const s = run(start, path);
        expect(s.tester.on).toBe(false);
        expect(s.attempt).toMatchObject({ darkTests: 0, touched: false, markerLit: false, solved: false, assisted: false, moves: start.attempt!.moves + path.length });
        expect(s.result).toBeNull();
        expect(s5View(s)?.line).toBe(L3["l3.s5.neutralInitial"]);
        expect(VERDICT.test(s.live), s.live).toBe(false);
        // However long the learner looked around with the switch off, the right bench still passes its first test.
        const lit = solveMarker(s);
        expect(lit.attempt).toMatchObject({ markerLit: true, darkTests: 0 });
      }
    }
  });

  it("answers every dark power test with the same neutral line, whatever is wrong, and never names a fault before a hint", () => {
    const paths = [[A.sw], [A.clip("plus"), A.sw], [A.sw, A.sw, A.sw], [A.flip, A.clip("minus"), A.clip("plus"), A.sw], [A.sw, A.clip("plus")], [A.sw, A.sw, A.clip("plus"), A.clip("minus"), A.sw]];
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      expect([L3["l3.s5.text"], L3["l3.s5.replayTextFresh"]]).toContain(s5EntryText(start));
      // Switching on the bench as dealt: one line for all six benches.
      expect(step(start, A.sw).live, variant).toBe(`${L3["l3.s5.liveSwitchOnDark"]} ${L3["l3.s5.neutralStillDark"]}`);
      for (const path of paths) {
        const s = run(start, path);
        if (s.attempt?.markerLit) continue;
        expect(s5Hint(s)).toBeNull();
        expect(s5View(s)?.line).toBe(L3["l3.s5.neutralStillDark"]);
        expect(s.attempt?.darkTests).toBeGreaterThan(0);
        for (const text of HINTS) expect(s.live.includes(text)).toBe(false);
        expect(VERDICT.test(s.live), s.live).toBe(false);
      }
    }
  });

  it("earns +30 unaided mastery only for both markers lit by their first power test, on every pair", () => {
    for (const pair of PAIR_IDS) {
      const start = s5On(pair);
      const one = solveMarker(start);
      // Marker 1 lit: no XP, no result, no best, nothing but the way on.
      expect(one.attempt).toMatchObject({ marker: 0, markerLit: true, solved: false, darkTests: 0 });
      expect(one.result).toBeNull();
      expect(one.best).toBe(start.best);
      expect(screenDone(one)).toBe(false);
      expect(earnsUnaidedMastery(one)).toBe(false);
      expect(controlsLive(one)).toBe(false);
      expect(one.live).toBe(`${L3["l3.s5.liveSwitchOnLit"]} ${L3["l3.s5.marker1DoneLive"]}`);
      expect(one.live.includes("XP")).toBe(false);
      expect(s5View(one)).toMatchObject({ line: L3["l3.s5.marker1DoneLive"], solved: false, thisRun: null, best: null, dealLabel: null, progress: "Marker 1 of 2", nextMarker: true });
      for (const action of [A.flip, A.sw, A.clip("plus"), A.clip("minus"), A.hint, A.deal, A.restart, A.next]) expect(step(one, action), action.type).toBe(one);
      const two = step(one, A.nextMarker);
      expect(two.attempt).toMatchObject({ pair, marker: 1, markerLit: false, hintLevel: 0, touched: false, darkTests: 0, solved: false });
      expect(variantOf(two)).toBe(PAIRS[pair][1]);
      expect(two.tester).toEqual(variantTester(PAIRS[pair][1]));
      expect(two.live).toBe(`Marker 2 of 2. ${L3["l3.s5.neutralInitial"]}`);
      expect(s5Progress(two.attempt!)).toBe("Marker 2 of 2");
      expect(step(two, A.nextMarker)).toBe(two);
      const done = solveMarker(two);
      expect(done.attempt).toMatchObject({ marker: 1, markerLit: true, solved: true, darkTests: 0 });
      expect(testerLit(done.tester)).toBe(true);
      expect(done.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: pair === FIRST_PAIR ? "first" : "fresh" });
      expect(earnsUnaidedMastery(done)).toBe(true);
      expect(done.best).toBe("unaided");
      expect(s5View(done)).toMatchObject({ line: L3["l3.s5.solvedUnaided"], thisRun: L3["l3.s5.xpUnaided"], dealLabel: L3["l3.s5.practiceAnotherBtn"], nextMarker: false });
      expect(done.live).toContain(L3["l3.s5.doorwayRestoredLive"]);
      expect(step(done, A.nextMarker)).toBe(done);
    }
  });

  it("never pays +30 for one fixed habit applied blind to both markers, on every pair", () => {
    // Each habit is done with the switch off and then tested, the same way on both markers.
    const habits: Record<string, (t: Tester) => Action[]> = {
      "just switch on": () => [A.sw],
      "flip the LED": () => [A.flip, A.sw],
      "close every open clip": (t) => [...CLIP_IDS.filter((c) => !t.clips[c]).map(A.clip), A.sw],
      "flip the LED and close every open clip": (t) => [A.flip, ...CLIP_IDS.filter((c) => !t.clips[c]).map(A.clip), A.sw],
      "press everything once": () => [A.flip, A.clip("plus"), A.clip("minus"), A.sw],
      "press both clips": () => [A.clip("plus"), A.clip("minus"), A.sw],
    };
    for (const pair of PAIR_IDS) {
      for (const [name, habit] of Object.entries(habits)) {
        let s = s5On(pair);
        const dark: number[] = [];
        for (let marker = 0; marker < MARKERS; marker += 1) {
          s = run(s, habit(s.tester));
          if (!s.attempt?.markerLit) {
            dark.push(marker);
            // Recover the right way so the pair can finish.
            s = solveMarker(s);
          }
          if (marker === 0) s = step(s, A.nextMarker);
        }
        expect(dark.length, `${pair}: ${name}`).toBeGreaterThan(0);
        expect(s.attempt?.solved, `${pair}: ${name}`).toBe(true);
        expect(s.result, `${pair}: ${name}`).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: pair === FIRST_PAIR ? "first" : "fresh" });
        expect(earnsUnaidedMastery(s)).toBe(false);
        expect(s.best).not.toBe("unaided");
      }
    }
  });

  it("never pays +30 for blind clicks with the switch on, on either marker of every pair", () => {
    // Switch on first, then press things until the LED lights: every such run starts with a counted dark test.
    const clickers: Action[][] = [
      [A.flip],
      [A.clip("minus")],
      [A.flip, A.flip, A.clip("minus")],
      [A.clip("plus"), A.clip("plus"), A.flip, A.clip("minus")],
      [A.clip("minus"), A.flip, A.flip, A.clip("minus"), A.clip("minus"), A.flip],
    ];
    const blind = (s: Lesson, clicks: Action[]): Lesson => {
      let next = step(s, A.sw);
      for (let i = 0; i < 40 && !next.attempt?.markerLit; i += 1) next = step(next, clicks[i % clicks.length]);
      return next.attempt?.markerLit ? next : solveMarker(next);
    };
    for (const pair of PAIR_IDS) {
      for (const clicks of clickers) {
        // The dark test on marker 1 only, on marker 2 only, and on both.
        for (const where of ["first", "second", "both"] as const) {
          const label = `${pair} ${where} ${JSON.stringify(clicks.map((c) => c.type))}`;
          const start = s5On(pair);
          const one = where === "second" ? solveMarker(start) : blind(start, clicks);
          expect(one.attempt?.markerLit, label).toBe(true);
          expect(one.result, label).toBeNull();
          expect(one.best, label).toBe(start.best);
          expect(one.attempt?.darkTests ?? 0, label).toBe(where === "second" ? 0 : 1);
          const two = step(one, A.nextMarker);
          // The dark test on marker 1 comes along to marker 2.
          expect(two.attempt?.darkTests, label).toBe(one.attempt?.darkTests);
          const done = where === "first" ? solveMarker(two) : blind(two, clicks);
          expect(done.attempt?.solved, label).toBe(true);
          expect(done.attempt?.darkTests, label).toBe(where === "both" ? 2 : 1);
          expect(done.result, label).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: pair === FIRST_PAIR ? "first" : "fresh" });
          expect(earnsUnaidedMastery(done), label).toBe(false);
          expect(done.best, label).not.toBe("unaided");
        }
      }
    }
  });

  it("counts dark power tests across the pair and never forgets one, whatever is changed afterwards", () => {
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      const dark = step(start, A.sw);
      expect(dark.attempt).toMatchObject({ darkTests: 1, touched: true, markerLit: false });
      expect(dark.result).toBeNull();
      // Switch off, fix it with the switch off, switch on: lit, and still a recovery.
      const offFix = solveMarker(step(dark, A.sw));
      expect(offFix.attempt).toMatchObject({ markerLit: true, darkTests: 1 });
      // Fix it with the switch still on: the marker completes, and it is still a recovery.
      const liveFix = solveMarker(dark);
      expect(liveFix.attempt).toMatchObject({ markerLit: true, darkTests: 1 });
      expect(liveFix.tester.on).toBe(true);
      // Off and on again without a fix: each dark test counts.
      const thrice = run(dark, [A.sw, A.sw, A.sw, A.sw]);
      expect(thrice.attempt?.darkTests).toBe(3);
      // Any number of changes with the switch off or on never lowers the count.
      let s = dark;
      for (const action of [A.sw, A.flip, A.flip, A.clip("plus"), A.clip("plus"), A.sw, A.sw, A.clip("minus"), A.clip("minus")]) {
        const before = s.attempt!.darkTests;
        s = step(s, action);
        expect(s.attempt!.darkTests).toBeGreaterThanOrEqual(before);
      }
      for (const fixed of [offFix, liveFix, solveMarker(thrice)]) {
        const done = solve(fixed.attempt!.marker === 0 ? step(fixed, A.nextMarker) : fixed);
        expect(done.attempt?.solved).toBe(true);
        expect(done.result?.outcome, variant).toBe("recovered");
        expect(done.result?.xp).toBe(ASSISTED_XP);
        expect(earnsUnaidedMastery(done)).toBe(false);
      }
    }
  });

  it("words a recovery as a retry, offers a fresh pair while one is left, and keeps +25 as the session best", () => {
    const recovered = solve(step(toS5(), A.sw));
    expect(recovered.result).toEqual({ outcome: "recovered", xp: ASSISTED_XP, kind: "first" });
    expect(recovered.best).toBe("recovered");
    expect(s5View(recovered)).toMatchObject({ line: L3["l3.s5.solvedRecovered"], thisRun: L3["l3.s5.xpRecovered"], dealLabel: L3["l3.s5.tryFreshBtn"], best: null });
    expect(recovered.live).toContain(L3["l3.s5.xpRecovered"]);
    // A fresh pair lit first try upgrades the session.
    const fresh = step(recovered, A.deal);
    expect(fresh.attempt).toMatchObject({ kind: "fresh", viaDeal: true, marker: 0, darkTests: 0, assisted: false });
    expect(solve(fresh)).toMatchObject({ best: "unaided", result: { outcome: "unaided", xp: UNAIDED_XP } });
    // Recover on all three pairs: the last one says every pair appeared, and practice keeps the +25 (retry) best.
    const random = seeded(4);
    let s = toS5(random);
    for (let i = 0; i < PAIR_IDS.length; i += 1) {
      s = solve(step(s, A.sw, random));
      expect(s.result?.outcome).toBe("recovered");
      if (i < PAIR_IDS.length - 1) s = step(s, A.deal, random);
    }
    expect(unseenPairs(s.seen)).toEqual([]);
    expect(s5View(s)).toMatchObject({ line: L3["l3.s5.solvedRecoveredExhausted"], thisRun: L3["l3.s5.xpRecovered"], dealLabel: L3["l3.s5.practiceAnotherBtn"] });
    const practice = solve(step(s, A.deal, random));
    expect(practice.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(practice.best).toBe("recovered");
    expect(s5View(practice)).toMatchObject({ line: L3["l3.s5.solvedPracticeNoHint"], thisRun: L3["l3.s5.xpPracticeOnly"], best: L3["l3.s5.bestRecovered"] });
  });

  it("latches assisted on either hint across both markers, pays +25, and words the second hint by what is wrong", () => {
    const start = s5On("rightBottom");
    const one = step(start, A.hint);
    expect(one.attempt).toMatchObject({ assisted: true, hintLevel: 1 });
    expect(s5Hint(one)).toEqual({ level: 1, text: L3["l3.s5.hint1"], parts: ["batteryPlus", "led"] });
    const two = step(one, A.hint);
    // The bench starts off with the LED reversed: the second hint names the LED, never the switch.
    expect(s5Hint(two)).toEqual({ level: 2, text: L3["l3.s5.hint2Reversed"], parts: ["led"] });
    expect(two.live).toBe(L3["l3.s5.hint2Reversed"]);
    expect(two.attempt?.darkTests).toBe(0);
    expect(step(two, A.hint)).toBe(two);
    const on = step(two, A.sw);
    expect(s5Hint(on)).toEqual({ level: 2, text: L3["l3.s5.hint2Reversed"], parts: ["led"] });
    expect(s5Hint(step(on, A.clip("plus")))).toMatchObject({ text: L3["l3.s5.hint2Both"], parts: ["plusClip", "led"] });
    expect(s5Hint(run(s5Marker("bottomClip"), [A.hint, A.hint]))).toMatchObject({ text: L3["l3.s5.hint2Clip"], parts: ["minusClip"] });
    expect(s5Hint(run(s5Marker("bottomClip"), [A.hint, A.hint, A.sw]))).toMatchObject({ text: L3["l3.s5.hint2Clip"], parts: ["minusClip"] });
    for (const hinted of [one, two, on]) {
      const lit = solveMarker(hinted);
      // A lit marker shows no hint, and the hint is not forgotten on the next marker.
      expect(s5Hint(lit)).toBeNull();
      expect(step(lit, A.hint)).toBe(lit);
      const next = step(lit, A.nextMarker);
      expect(next.attempt).toMatchObject({ assisted: true, hintLevel: 0, marker: 1 });
      expect(s5Hint(next)).toBeNull();
      const solved = solveMarker(next);
      expect(solved.result).toEqual({ outcome: "assisted", xp: ASSISTED_XP, kind: "first" });
      expect(earnsUnaidedMastery(solved)).toBe(false);
      expect(solved.best).toBe("assisted");
      expect(s5View(solved)).toMatchObject({ line: L3["l3.s5.solvedAssisted"], thisRun: L3["l3.s5.xpAssisted"], dealLabel: L3["l3.s5.tryFreshBtn"] });
      expect(step(solved, A.hint)).toBe(solved);
    }
    // A hint on marker 2 only is enough.
    const late = solveMarker(step(step(solveMarker(start), A.nextMarker), A.hint));
    expect(late.result?.outcome).toBe("assisted");
  });

  it("upgrades an assisted session only with a fresh, unseen pair lit unhinted on the first tests", () => {
    const assisted = solve(step(toS5(), A.hint));
    const fresh = step(assisted, A.deal);
    expect(fresh.attempt).toMatchObject({ kind: "fresh", viaDeal: true, assisted: false, darkTests: 0, marker: 0, solved: false });
    expect(fresh.attempt?.pair).not.toBe(assisted.attempt?.pair);
    expect(fresh.tester).toEqual(variantTester(variantOf(fresh)));
    expect(s5EntryText(fresh)).toBe(L3["l3.s5.replayTextFresh"]);
    expect(fresh.live).toBe(`${L3["l3.s5.replayTextFresh"]} Marker 1 of 2. ${L3["l3.s5.neutralInitial"]}`);
    // A dark test on the fresh pair does not upgrade; the session best stays the first +25.
    const again = solve(step(fresh, A.sw));
    expect(again.result?.outcome).toBe("recovered");
    expect(again.best).toBe("assisted");
    const solved = solve(fresh);
    expect(solved.result).toEqual({ outcome: "unaided", xp: UNAIDED_XP, kind: "fresh" });
    expect(solved.best).toBe("unaided");
  });

  it("makes every pair after unaided mastery practice, also across Replay from start", () => {
    const mastered = solve(toS5());
    const practice = step(mastered, A.deal);
    expect(practice.attempt?.kind).toBe("practice");
    expect(practice.tester.on).toBe(false);
    const solved = solve(practice);
    expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(solved.best).toBe("unaided");
    expect(s5View(solved)).toMatchObject({ line: L3["l3.s5.solvedPracticeMasteredNoHint"], thisRun: L3["l3.s5.xpPracticeMastered"], best: L3["l3.s5.bestUnaided"] });
    expect(s5View(solve(step(step(solved, A.deal), A.hint)))?.line).toBe(L3["l3.s5.solvedPracticeMasteredAssisted"]);
    const again = toS5(seeded(3), step(solved, A.restart));
    expect(again.attempt?.kind).toBe("practice");
    expect(solve(again).result?.outcome).toBe("practice");
  });

  it("keeps seen pairs across Replay from start, so after three pairs everything is practice and the best is kept", () => {
    const random = seeded(21);
    let s = toS5(random);
    const order: PairId[] = [];
    for (let i = 0; i < PAIR_IDS.length; i += 1) {
      order.push(s.attempt!.pair);
      s = solve(step(s, A.hint));
      expect(s.result?.outcome).toBe("assisted");
      // Alternate between replaying from the start and dealing in place.
      if (i < PAIR_IDS.length - 1) s = i % 2 === 0 ? toS5(random, step(s, A.restart)) : step(s, A.deal, random);
    }
    expect([...order].sort()).toEqual([...PAIR_IDS].sort());
    expect(unseenPairs(s.seen)).toEqual([]);
    expect(s5View(s)).toMatchObject({ line: L3["l3.s5.solvedAssistedExhausted"], dealLabel: L3["l3.s5.practiceAnotherBtn"] });
    const replay = toS5(random, step(s, A.restart));
    expect(replay.attempt?.kind).toBe("practice");
    expect(s5EntryText(replay)).toBe(L3["l3.s5.replayTextPractice"]);
    const solved = solve(replay);
    expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
    expect(solved.best).toBe("assisted");
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ line: L3["l3.s5.solvedPracticeNoHint"], thisRun: L3["l3.s5.xpPracticeOnly"], best: L3["l3.s5.bestAssisted"] });
    expect(s5View(solve(step(step(solved, A.deal), A.hint)))?.line).toBe(L3["l3.s5.solvedPracticeAssisted"]);
  });

  it("words and frames the second hint by what is wrong, the same with the switch off or on, on every marker bench", () => {
    const expected = (t: Lesson["tester"]) => {
      const open: string[] = [...(t.clips.plus ? [] : ["plusClip"]), ...(t.clips.minus ? [] : ["minusClip"])];
      const reversed = t.led === "reversed";
      if (open.length && reversed) return { level: 2, text: open.length === 2 ? L3["l3.s5.hint2BothClips"] : L3["l3.s5.hint2Both"], parts: [...open, "led"] };
      // One open clip is named in the singular, two in the plural: the words count what the frames show.
      if (open.length) return { level: 2, text: open.length === 2 ? L3["l3.s5.hint2Clips"] : L3["l3.s5.hint2Clip"], parts: open };
      if (reversed) return { level: 2, text: L3["l3.s5.hint2Reversed"], parts: ["led"] };
      return { level: 2, text: L3["l3.s5.hint2Switch"], parts: ["switch"] };
    };
    for (const variant of VARIANT_IDS) {
      const base = run(s5Marker(variant), [A.hint, A.hint]);
      // Every bench state: switch off or on, each clip closed or open, LED either way.
      for (let mask = 0; mask < 16; mask += 1) {
        const tester: Lesson["tester"] = { on: !!(mask & 1), clips: { plus: !(mask & 2), minus: !(mask & 4) }, led: mask & 8 ? "reversed" : "forward" };
        const s: Lesson = { ...base, tester };
        const lit = tester.on && tester.clips.plus && tester.clips.minus && tester.led === "forward";
        if (lit) continue;
        const hint = s5Hint(s);
        expect(hint, `${variant} ${mask}`).toEqual(expected(tester));
        // The switch is named only when the bench is off, both clips are closed and the LED is forward.
        const ready = !tester.on && tester.clips.plus && tester.clips.minus && tester.led === "forward";
        expect(hint?.text === L3["l3.s5.hint2Switch"], `${variant} ${mask}`).toBe(ready);
        expect(hint?.parts.includes("switch"), `${variant} ${mask}`).toBe(ready);
        // The same words and frames whichever way the switch is.
        if (!ready) expect(s5Hint({ ...s, tester: { ...tester, on: !tester.on } }), `${variant} ${mask}`).toEqual(hint);
      }
      // Following the second hint from the dealt bench never causes a dark test.
      let s = base;
      for (let i = 0; i < 6 && !s.attempt?.markerLit; i += 1) {
        const parts = s5Hint(s)!.parts;
        const action = parts.includes("plusClip") ? A.clip("plus") : parts.includes("minusClip") ? A.clip("minus") : parts.includes("led") ? A.flip : A.sw;
        s = step(s, action);
      }
      expect(s.attempt?.markerLit, variant).toBe(true);
      expect(s.attempt?.darkTests, variant).toBe(0);
    }
    // Hint 1 frames the same two parts on every bench.
    for (const variant of VARIANT_IDS) expect(s5Hint(step(s5Marker(variant), A.hint))).toEqual({ level: 1, text: L3["l3.s5.hint1"], parts: ["batteryPlus", "led"] });
  });

  it("announces the second hint again when a bench change gives it new words, and only then", () => {
    // Reversed LED, switch off: flip it, and the hint moves on to the power test.
    const two = run(s5Marker("rightReversed"), [A.hint, A.hint]);
    const flipped = step(two, A.flip);
    expect(s5Hint(flipped)?.text).toBe(L3["l3.s5.hint2Switch"]);
    expect(flipped.live.endsWith(L3["l3.s5.hint2Switch"])).toBe(true);
    // Opening a clip on the reversed bench: both faults now.
    const opened = step(two, A.clip("plus"));
    expect(opened.live.endsWith(L3["l3.s5.hint2Both"])).toBe(true);
    // Closing it again: back to the LED alone.
    expect(step(opened, A.clip("plus")).live.endsWith(L3["l3.s5.hint2Reversed"])).toBe(true);
    // A change that leaves the hint as it was says nothing more: a dark power test on the reversed bench.
    const dark = step(two, A.sw);
    expect(dark.live).toBe(`${L3["l3.s5.liveSwitchOnDark"]} ${L3["l3.s5.neutralStillDark"]}`);
    // Open clip bench, under power: closing the clip lights it, and no hint is said on a lit marker.
    const clip = run(s5Marker("bottomClip"), [A.hint, A.hint, A.sw]);
    expect(HINTS.some((h) => step(clip, A.clip("minus")).live.includes(h))).toBe(false);
    // Hint 1 and no hint: a change never announces a hint.
    for (const s of [s5Marker("rightReversed"), step(s5Marker("rightReversed"), A.hint)]) {
      for (const action of [A.flip, A.clip("plus"), A.sw]) expect(HINTS.some((h) => step(s, action).live.includes(h)), action.type).toBe(false);
    }
  });

  it("shows the still-dark line only on a bench that is on and dark", () => {
    const start = s5Marker("rightReversed");
    expect(s5View(start)?.line).toBe(L3["l3.s5.neutralInitial"]);
    const dark = step(start, A.sw);
    expect(s5View(dark)?.line).toBe(L3["l3.s5.neutralStillDark"]);
    // Switched off again the bench is back to inspecting; the dark test stays counted.
    const off = step(dark, A.sw);
    expect(s5View(off)?.line).toBe(L3["l3.s5.neutralInitial"]);
    expect(off.attempt).toMatchObject({ darkTests: 1, touched: true });
    // Fixed with the switch off and hinted: the line never sits beside a hint that says the bench is ready.
    const ready = run(off, [A.hint, A.hint, A.flip]);
    expect(s5Hint(ready)?.text).toBe(L3["l3.s5.hint2Switch"]);
    expect(s5View(ready)?.line).toBe(L3["l3.s5.neutralInitial"]);
    expect(solve(ready).result).toMatchObject({ outcome: "assisted", xp: ASSISTED_XP });
  });

  it("promises XP after a skip only while XP can still be earned, and hides the best line at zero", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const random = seeded(seed);
      // Direct skips on Screen 5, pair after pair.
      let s = toS5(random);
      for (let i = 0; i < PAIR_IDS.length; i += 1) {
        s = step(s, A.skip);
        const last = i === PAIR_IDS.length - 1;
        expect(unseenPairs(s.seen).length).toBe(PAIR_IDS.length - 1 - i);
        expect(s5View(s), `direct skip ${i}`).toMatchObject({ text: last ? L3["l3.s5.skippedRecapExhausted"] : L3["l3.s5.skippedRecap"], thisRun: L3["l3.s5.xpSkipped"], best: null, dealLabel: null });
        expect(s.live).toBe(last ? L3["l3.s5.skippedRecapExhausted"] : L3["l3.s5.skippedRecap"]);
        s = toS5(random, step(s, A.restart));
      }
      // Everything is used up: practice at zero, with no XP promised and no best line.
      expect(s.attempt?.kind).toBe("practice");
      expect(s5EntryText(s)).toBe(L3["l3.s5.replayTextPractice"]);
      const practice = solve(s);
      expect(s5View(practice)).toMatchObject({ line: L3["l3.s5.solvedPracticeNoHint"], thisRun: L3["l3.s5.xpPracticeOnly"], best: null, dealLabel: L3["l3.s5.practiceAnotherBtn"] });
      expect(s5View(solve(step(step(practice, A.deal, random), A.hint)))).toMatchObject({ line: L3["l3.s5.solvedPracticeAssisted"], thisRun: L3["l3.s5.xpPracticeOnly"], best: null });
      // A skip during practice promises nothing either.
      expect(s5View(step(step(practice, A.deal, random), A.skip))).toMatchObject({ text: L3["l3.s5.skippedRecapExhausted"], best: null });

      // Solves that follow a skip on an earlier screen, run after run.
      // Screens 1 to 3 are played; Screen 4 is skipped.
      const skipS4 = (from: Lesson) => run(from, [...S1_WORK, A.next, ...S2_WORK, A.next, ...S3_WORK, A.next, A.skip], random);
      let t = startLesson();
      for (let i = 0; i < PAIR_IDS.length; i += 1) {
        t = solve(skipS4(t));
        const last = i === PAIR_IDS.length - 1;
        expect(t.result).toMatchObject({ outcome: "skipped", xp: 0 });
        expect(s5View(t), `skipped solve ${i}`).toMatchObject({ line: last ? L3["l3.s5.skippedPriorSolvedExhausted"] : L3["l3.s5.skippedPriorSolved"], thisRun: L3["l3.s5.xpSkipped"], best: null, dealLabel: null });
        expect(t.live.includes(last ? L3["l3.s5.skippedPriorSolvedExhausted"] : L3["l3.s5.skippedPriorSolved"])).toBe(true);
        t = step(t, A.restart);
      }
      // A fourth skipped run is practice, and its solve promises nothing.
      t = solve(skipS4(t));
      expect(t.attempt?.kind).toBe("practice");
      expect(s5View(t)).toMatchObject({ line: L3["l3.s5.skippedPriorSolvedExhausted"], best: null });
      expect(t.best).toBeNull();
    }
    // A mixed session: +25 on pair one, then skips. The best line shows +25 and the last skip promises nothing.
    const random = seeded(3);
    let m = solve(step(toS5(random), A.hint));
    expect(m.best).toBe("assisted");
    m = step(toS5(random, step(m, A.restart)), A.skip);
    expect(s5View(m)).toMatchObject({ text: L3["l3.s5.skippedRecap"], best: L3["l3.s5.bestAssisted"] });
    m = step(toS5(random, step(m, A.restart)), A.skip);
    expect(s5View(m)).toMatchObject({ text: L3["l3.s5.skippedRecapExhausted"], best: L3["l3.s5.bestAssisted"] });
    // Practice after that is ordinary practice at +25; mastered practice is only for +30.
    const p = solve(toS5(random, step(m, A.restart)));
    expect(s5View(p)).toMatchObject({ line: L3["l3.s5.solvedPracticeNoHint"], thisRun: L3["l3.s5.xpPracticeOnly"], best: L3["l3.s5.bestAssisted"] });
    const mastered = solve(step(solve(toS5(seeded(4))), A.deal, seeded(4)));
    expect(s5View(mastered)).toMatchObject({ line: L3["l3.s5.solvedPracticeMasteredNoHint"], thisRun: L3["l3.s5.xpPracticeMastered"], best: L3["l3.s5.bestUnaided"] });
    expect(s5EntryText(step(mastered, A.deal, seeded(4)))).toBe(L3["l3.s5.replayTextPracticeMastered"]);
    // With mastery in hand a skip promises no XP either, and never says the pairs ran out.
    expect(s5View(step(step(mastered, A.deal, seeded(4)), A.skip))).toMatchObject({ text: L3["l3.s5.skippedRecapMastered"], best: L3["l3.s5.bestUnaided"] });
  });

  it("after unaided mastery a skip keeps the +30 wording and never claims every pair appeared, on both routes", () => {
    const EXHAUSTED: string[] = [L3["l3.s5.skippedRecapExhausted"], L3["l3.s5.skippedPriorSolvedExhausted"], L3["l3.s5.solvedPracticeNoHint"], L3["l3.s5.solvedPracticeAssisted"], L3["l3.s5.replayTextPractice"]];
    const claimsAll = (state: Lesson) => {
      const view = s5View(state);
      return [state.live, view?.text, view?.line].some((text) => !!text && (EXHAUSTED.includes(text) || /every (marker )?pair/i.test(text)));
    };
    const skipS1toS4 = (from: Lesson, random: () => number) => run(from, [A.skip, A.skip, A.skip, A.skip], random);
    for (let seed = 1; seed <= 12; seed += 1) {
      const random = seeded(seed);
      // +30 on pair one: one pair seen, two never shown.
      const mastered = solve(toS5(random));
      expect(mastered).toMatchObject({ best: "unaided", seen: [FIRST_PAIR], result: { outcome: "unaided", xp: UNAIDED_XP } });
      expect(unseenPairs(mastered.seen)).toHaveLength(2);

      // Route A: Practice another marker pair, then Next page on Screen 5.
      const practice = step(mastered, A.deal, random);
      expect(practice.attempt?.kind).toBe("practice");
      const skippedA = step(practice, A.skip);
      expect(skippedA.seen, `seed ${seed}`).toEqual([FIRST_PAIR]);
      expect(skippedA.live).toBe(L3["l3.s5.skippedRecapMastered"]);
      expect(s5View(skippedA)).toEqual({ text: L3["l3.s5.skippedRecapMastered"], line: "", solved: false, thisRun: L3["l3.s5.xpSkipped"], best: L3["l3.s5.bestUnaided"], dealLabel: null, progress: null, nextMarker: false });
      expect(claimsAll(skippedA), skippedA.live).toBe(false);
      expect(skippedA).toMatchObject({ best: "unaided", result: { outcome: "skipped", xp: 0 } });

      // Route B: Replay from start, skip Screens 1 to 4, then light the practice pair.
      const entered = skipS1toS4(step(mastered, A.restart), random);
      expect(entered).toMatchObject({ screen: "s5", skipped: true, seen: [FIRST_PAIR], attempt: { kind: "practice" } });
      const solvedB = solve(entered);
      expect(solvedB.seen, `seed ${seed}`).toEqual([FIRST_PAIR]);
      expect(solvedB).toMatchObject({ best: "unaided", result: { outcome: "skipped", xp: 0 } });
      expect(s5View(solvedB)).toMatchObject({ line: L3["l3.s5.skippedPriorSolvedMastered"], solved: true, thisRun: L3["l3.s5.xpSkipped"], best: L3["l3.s5.bestUnaided"], dealLabel: null });
      expect(solvedB.live.includes(L3["l3.s5.skippedPriorSolvedMastered"])).toBe(true);
      expect(claimsAll(solvedB), solvedB.live).toBe(false);
      // The same route, skipped again on Screen 5 instead of solved.
      const skippedB = step(entered, A.skip);
      expect(skippedB.live).toBe(L3["l3.s5.skippedRecapMastered"]);
      expect(claimsAll(skippedB)).toBe(false);

      // Mastery is the reason even once every pair has been shown: +30 on the last unseen pair, then a skip.
      let late = solve(step(toS5(random), A.hint));
      late = solve(step(toS5(random, step(late, A.restart)), A.sw));
      late = solve(toS5(random, step(late, A.restart)));
      expect(late).toMatchObject({ best: "unaided", result: { outcome: "unaided" } });
      expect(unseenPairs(late.seen)).toEqual([]);
      expect(step(step(late, A.deal, random), A.skip).live).toBe(L3["l3.s5.skippedRecapMastered"]);
    }
    // Genuine exhaustion keeps its own words: three pairs shown and no +30.
    const random = seeded(5);
    let used = toS5(random);
    for (let i = 0; i < PAIR_IDS.length; i += 1) used = toS5(random, step(step(used, A.skip), A.restart));
    expect(used).toMatchObject({ best: null, attempt: { kind: "practice" } });
    expect(step(used, A.skip).live).toBe(L3["l3.s5.skippedRecapExhausted"]);
    expect(s5View(solve(skipS1toS4(step(step(used, A.skip), A.restart), random)))?.line).toBe(L3["l3.s5.skippedPriorSolvedExhausted"]);
    // +25 with every pair shown is exhaustion too, never the mastered words.
    let assisted = solve(step(toS5(random, startLesson()), A.hint));
    for (let i = 1; i < PAIR_IDS.length; i += 1) assisted = step(toS5(random, step(assisted, A.restart)), A.skip);
    expect(assisted.best).toBe("assisted");
    expect(assisted.live).toBe(L3["l3.s5.skippedRecapExhausted"]);
  });

  it("names two open clips in the plural and one in the singular, with the switch off or on, and announces each change", () => {
    for (const variant of ["bottomClip", "rightClip", "topClip"] as const) {
      for (const powered of [false, true]) {
        // LED forward, minus clip open, hint 2 up.
        const one = run(s5Marker(variant), powered ? [A.sw, A.hint, A.hint] : [A.hint, A.hint]);
        expect(one.tester).toMatchObject({ on: powered, led: "forward", clips: { plus: true, minus: false } });
        expect(s5Hint(one)).toEqual({ level: 2, text: L3["l3.s5.hint2Clip"], parts: ["minusClip"] });
        // The plus clip opens too: both framed, both named, and the new words announced after the clip line.
        const two = step(one, A.clip("plus"));
        expect(s5Hint(two), `${variant} ${powered}`).toEqual({ level: 2, text: L3["l3.s5.hint2Clips"], parts: ["plusClip", "minusClip"] });
        expect(two.live).toBe(`${L3["l3.s5.clipPlusAria"]} disconnected. The red LED remains dark. ${L3["l3.s5.hint2Clips"]}`);
        // The other power state: the same words and frames, and the switch itself announces no hint.
        const toggled = step(two, A.sw);
        expect(s5Hint(toggled)).toEqual(s5Hint(two));
        expect(HINTS.some((h) => toggled.live.includes(h))).toBe(false);
        // One clip closes: back to the singular, framing only the clip still open, announced.
        for (const clip of ["plus", "minus"] as const) {
          const back = step(two, A.clip(clip));
          const left = clip === "plus" ? "minusClip" : "plusClip";
          expect(s5Hint(back), `${variant} ${powered} ${clip}`).toEqual({ level: 2, text: L3["l3.s5.hint2Clip"], parts: [left] });
          expect(back.live.endsWith(L3["l3.s5.hint2Clip"]), back.live).toBe(true);
          expect(back.live.includes(L3["l3.s5.hint2Clips"])).toBe(false);
          expect(back.said).toBe(two.said + 1);
        }
        // Both clips open and the LED reversed: the both-faults words, never the clips-only ones.
        expect(s5Hint(step(two, A.flip))).toEqual({ level: 2, text: L3["l3.s5.hint2BothClips"], parts: ["plusClip", "minusClip", "led"] });
      }
    }
  });

  it("announces every new pair as a pair that starts powered off, the dark test once, and off again after it", () => {
    const first = toS5(seeded(2));
    expect(first.live).toBe(L3["l3.s5.entryLive"]);
    expect(first.live).toContain("Marker 1 of 2");
    expect(first.live).toContain("powered off");
    expect(first.live).not.toMatch(/\ba (protected )?(fort )?marker light\b/i);
    // Marker 2 of the pair.
    const m2 = step(solveMarker(first), A.nextMarker);
    expect(m2.live).toBe(`Marker 2 of 2. ${L3["l3.s5.neutralInitial"]}`);
    // A fresh pair and a practice pair, dealt in place or entered after Replay from start.
    const random = seeded(2);
    const fresh = step(solve(step(toS5(random), A.hint)), A.deal, random);
    expect(fresh.attempt?.kind).toBe("fresh");
    expect(fresh.live).toBe(`${L3["l3.s5.replayTextFresh"]} Marker 1 of 2. ${L3["l3.s5.neutralInitial"]}`);
    const practice = step(solve(fresh), A.deal, random);
    expect(practice.attempt?.kind).toBe("practice");
    expect(practice.live).toBe(`${L3["l3.s5.replayTextPracticeMastered"]} Marker 1 of 2. ${L3["l3.s5.neutralInitial"]}`);
    const replayed = toS5(random, step(solve(practice), A.restart));
    expect(replayed.live).toBe(`${L3["l3.s5.replayTextPracticeMastered"]} Marker 1 of 2. ${L3["l3.s5.neutralInitial"]}`);
    for (const s of [first, m2, fresh, practice, replayed]) {
      expect(s.tester.on).toBe(false);
      expect(s5View(s)).toMatchObject({ line: L3["l3.s5.neutralInitial"], progress: `Marker ${s.attempt!.marker + 1} of 2` });
    }
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      // The dark test says that the LED stayed dark exactly once.
      const dark = step(start, A.sw);
      expect(dark.live).toBe(`${L3["l3.s5.liveSwitchOnDark"]} ${L3["l3.s5.neutralStillDark"]}`);
      expect(dark.live.match(/dark/g)).toHaveLength(1);
      expect(dark.live).not.toMatch(/went dark|still dark|stays dark/);
      expect(s5View(dark)?.line).toBe(L3["l3.s5.neutralStillDark"]);
      // Off again: the switch line, and the rail goes back to a line that is true of a bench that was tested.
      const off = step(dark, A.sw);
      expect(off.live).toBe(L3["l3.s5.liveSwitchOff"]);
      expect(s5View(off)?.line).toBe(L3["l3.s5.neutralInitial"]);
      expect(L3["l3.s5.neutralInitial"]).not.toMatch(/starts/);
      // A second dark test is announced again, word for word.
      const again = step(off, A.sw);
      expect(again.live).toBe(dark.live);
      expect(again.said).toBe(dark.said + 2);
    }
  });

  it("pays zero for any run with a QA skip, and the pair it showed stays used up", () => {
    const skippedRun = run(startLesson(), [A.skip, A.skip, A.skip, A.skip]);
    expect(skippedRun).toMatchObject({ screen: "s5", skipped: true, seen: [FIRST_PAIR] });
    const solved = solve(skippedRun);
    expect(solved.attempt?.solved).toBe(true);
    expect(solved.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(solved.best).toBeNull();
    // The solve does not give the pair back.
    expect(solved.seen).toEqual([FIRST_PAIR]);
    expect(earnsUnaidedMastery(solved)).toBe(false);
    expect(s5View(solved)).toMatchObject({ line: L3["l3.s5.skippedPriorSolved"], thisRun: L3["l3.s5.xpSkipped"], dealLabel: null });
    expect(step(solved, A.deal)).toBe(solved);
    // One skipped screen anywhere is enough.
    expect(solve(run(toS4(), [A.skip])).result?.outcome).toBe("skipped");
    // An honest replay earns it on a different, unseen pair.
    const replay = toS5(seeded(5), step(solved, A.restart));
    expect(replay.attempt?.pair).not.toBe(FIRST_PAIR);
    expect(replay.attempt?.kind).toBe("fresh");
    expect(solve(replay).result).toMatchObject({ outcome: "unaided", xp: UNAIDED_XP });
  });

  it("uses a pair up on a Screen 5 skip: no skip, hint, dark test or replay buys a clean second go at a seen pair", () => {
    // Look at the pair, take both hints, fail a test, light marker 1, then skip and replay.
    const peeked = step(run(toS5(), [A.hint, A.hint, A.sw, A.flip]), A.skip);
    expect(peeked.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
    expect(peeked.best).toBeNull();
    const restarted = step(peeked, A.restart);
    expect(restarted).toMatchObject({ screen: "s1", attempt: null, seen: [FIRST_PAIR], skipped: false });
    const replay = toS5(seeded(11), restarted);
    expect(replay.attempt?.pair).not.toBe(FIRST_PAIR);
    expect(replay.attempt).toMatchObject({ kind: "fresh", marker: 0, assisted: false, darkTests: 0 });
    // Skip every pair: the session is left with practice only, on any seed, and can never reach +30.
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = seeded(seed);
      let s = toS5(random);
      const shown: PairId[] = [];
      for (let i = 0; i < PAIR_IDS.length; i += 1) {
        expect(s.attempt?.kind).not.toBe("practice");
        shown.push(s.attempt!.pair);
        s = toS5(random, step(step(s, A.skip), A.restart));
      }
      expect(new Set(shown).size).toBe(PAIR_IDS.length);
      expect(s.attempt?.kind).toBe("practice");
      const solved = solve(s);
      expect(solved.result).toEqual({ outcome: "practice", xp: 0, kind: "practice" });
      expect(solved.best).toBeNull();
      expect(earnsUnaidedMastery(solved)).toBe(false);
    }
  });

  it("ends a skipped Screen 5 without a solve and locks the bench, from either marker", () => {
    for (const before of [toS5(), solveMarker(toS5()), step(solveMarker(toS5()), A.nextMarker)]) {
      const s = step(before, A.skip);
      expect(s.result).toEqual({ outcome: "skipped", xp: 0, kind: "first" });
      expect(controlsLive(s)).toBe(false);
      for (const action of [A.flip, A.sw, A.clip("minus"), A.hint, A.nextMarker, A.deal, A.skip, A.next]) expect(step(s, action), action.type).toBe(s);
      expect(s5View(s)).toMatchObject({ text: L3["l3.s5.skippedRecap"], thisRun: L3["l3.s5.xpSkipped"], nextMarker: false });
    }
  });

  it("freezes a solved bench and allows restart only from an ended Screen 5", () => {
    const open = toS5();
    for (const action of [A.restart, A.deal, A.next, A.nextMarker]) expect(step(open, action), action.type).toBe(open);
    const solved = solve(open);
    for (const action of [A.flip, A.sw, A.clip("plus"), A.hint, A.nextMarker, A.next]) expect(step(solved, action), action.type).toBe(solved);
    expect(step(solved, A.restart)).toMatchObject({ screen: "s1", best: "unaided", seen: solved.seen, deals: solved.deals, skipped: false, attempt: null });
  });

  it("never deals the same pair twice running", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = seeded(seed);
      let s = solve(step(toS5(random), A.hint));
      for (let i = 0; i < 8; i += 1) {
        const before = s.attempt?.pair;
        s = step(s, A.deal, random);
        expect(s.attempt?.pair, `seed ${seed} deal ${i}`).not.toBe(before);
        s = solve(step(s, A.hint));
      }
    }
  });
});

describe("the whole model", () => {
  it("applies two actions in one tick in order, with no hidden state", () => {
    expect(solve(toS5(seeded(9)))).toEqual(solve(toS5(seeded(9))));
    expect(solve(run(toS5(), [A.hint, A.flip])).result?.outcome).toBe("assisted");
    // A hint cannot be asked for on a lit marker, and one asked for on marker 2 still counts.
    expect(solve(run(toS5(), [A.flip, A.sw, A.hint])).result?.outcome).toBe("unaided");
    expect(solve(run(toS5(), [A.flip, A.sw, A.nextMarker, A.hint])).result?.outcome).toBe("assisted");
  });

  it("holds its invariants under random play", () => {
    const actions: Action[] = [
      A.lamp, A.bulb, A.sw, A.sw, A.flip, A.advance, A.next, A.hint, A.nextMarker, A.nextMarker, A.deal, A.restart, A.prof(), A.prof(true), A.profAuto, A.profDone, A.reconcile(0), A.reconcile(1),
      ...[0, 1, 2, 3].flatMap((i) => [A.predict(i), A.why(i)]),
      ...CLUE_IDS.map(A.inspect),
      ...CLIP_IDS.map(A.clip),
    ];
    const rank = { unaided: 2, assisted: 1, recovered: 1 } as const;
    let unaided = 0;
    let recovered = 0;
    for (let seed = 1; seed <= 80; seed += 1) {
      const random = seeded(seed);
      const pool = seed % 3 === 0 ? [...actions, A.skip] : actions;
      let s = startLesson();
      const hinted = new Set<number>();
      // Dark power tests seen from outside, per attempt.
      const dark = new Map<number, number>();
      for (let i = 0; i < 1200; i += 1) {
        const action = pool[Math.floor(random() * pool.length)];
        const before = s;
        s = step(s, action, random);
        if (action.type === "hint" && s !== before && s.attempt) hinted.add(s.attempt.id);
        if (action.type === "toggleSwitch" && s !== before && s.screen === "s5" && s.attempt && s.tester.on && !testerLit(s.tester)) dark.set(s.attempt.id, (dark.get(s.attempt.id) ?? 0) + 1);
        expect(s.live.includes("{"), s.live).toBe(false);
        expect((s.best ? rank[s.best] : 0) >= (before.best ? rank[before.best] : 0), "best never lowers").toBe(true);
        if (action.type !== "restart") expect(SCREENS.indexOf(s.screen) >= SCREENS.indexOf(before.screen), "never steps back").toBe(true);
        if (s.attempt && hinted.has(s.attempt.id)) expect(s.attempt.assisted, "hint latch").toBe(true);
        if (s.attempt) expect(s.attempt.darkTests, "dark test count").toBe(dark.get(s.attempt.id) ?? 0);
        if (s.attempt && before.attempt?.id === s.attempt.id) expect(s.attempt.marker >= before.attempt.marker, "marker never steps back").toBe(true);
        if (s.attempt?.markerLit) expect(testerLit(s.tester), "a lit marker is lit").toBe(true);
        if (s.attempt?.solved) expect(s.attempt, "solved means marker 2 lit").toMatchObject({ marker: 1, markerLit: true });
        // A powered, unfinished Screen 5 bench is always dark, and always has a counted dark test behind it.
        if (s.screen === "s5" && s.attempt && !s.attempt.markerLit && s.tester.on) expect(s.attempt.darkTests, "powered and dark").toBeGreaterThan(0);
        if (s.screen === "s4" && s.s4.done) expect(testerLit(s.tester)).toBe(true);
        // XP only for a finished pair: never on marker 1.
        if (s.result && s.result.xp > 0) expect(s.attempt?.solved, "xp only for both markers").toBe(true);
        if (s.attempt && !s.attempt.solved) expect(s.result === null || s.result.outcome === "skipped", "no result before both markers").toBe(true);
        if (s.result?.outcome === "unaided") {
          expect(s.attempt).toMatchObject({ assisted: false, solved: true, darkTests: 0 });
          expect(dark.get(s.attempt!.id) ?? 0).toBe(0);
          expect(hinted.has(s.attempt!.id)).toBe(false);
          expect(s.attempt?.kind).not.toBe("practice");
          expect(s.skipped).toBe(false);
          expect(s.result.xp).toBe(UNAIDED_XP);
          if (before.result === null) unaided += 1;
        }
        if (s.result?.outcome === "recovered") {
          expect(s.attempt).toMatchObject({ assisted: false, solved: true });
          expect(s.attempt!.darkTests).toBeGreaterThan(0);
          if (before.result === null) recovered += 1;
        }
        if (s.result && s.result.outcome !== "unaided") expect(s.result.xp).toBe(s.result.outcome === "assisted" || s.result.outcome === "recovered" ? ASSISTED_XP : 0);
        if (s.best === "unaided" && before.best !== "unaided") expect(earnsUnaidedMastery(s)).toBe(true);
        expect(new Set(s.seen).size).toBe(s.seen.length);
        // A seen pair is never given back, and a seen pair is never dealt again as a pair that can certify.
        for (const pair of before.seen) expect(s.seen, "seen pairs stay seen").toContain(pair);
        if (s.attempt && s.attempt.id !== before.attempt?.id && s.attempt.kind !== "practice") expect(before.seen, "certifying deals are unseen").not.toContain(s.attempt.pair);
      }
    }
    // Random play does finish pairs, so the checks above are not vacuous.
    expect(unaided + recovered).toBeGreaterThan(0);
  });
});

describe("announcements follow what actually changed", () => {
  it("counts every announcement, so the same words twice in a row are said twice", () => {
    // Screen 1: the bulb flipped twice, lit and unlit.
    let s = startLesson();
    expect(s.said).toBe(0);
    const flip1 = step(s, A.bulb);
    const flip2 = step(flip1, A.bulb);
    expect([flip1.live, flip2.live]).toEqual([L3["l3.s1.liveBulbFlipped"], L3["l3.s1.liveBulbFlipped"]]);
    expect([flip1.said, flip2.said]).toEqual([1, 2]);
    const off1 = run(startLesson(), [A.lamp, A.bulb]);
    const off2 = step(off1, A.bulb);
    expect([off1.live, off2.live]).toEqual([L3["l3.s1.liveBulbFlippedOff"], L3["l3.s1.liveBulbFlippedOff"]]);
    expect(off2.said).toBe(off1.said + 1);
    // Screen 2: the LED flipped twice with the switch off.
    const test = toTest();
    const dark = test.tester.on ? step(test, A.sw) : test;
    const s2a = step(dark, A.flip);
    const s2b = step(s2a, A.flip);
    expect(s2a.live).toBe(s2b.live);
    expect(s2a.live.startsWith(L3["l3.s2.liveFlippedSwitchOff"])).toBe(true);
    expect(s2b.said).toBe(s2a.said + 1);
    // Screen 3: a clue pressed again reads again; only the first press counts it.
    for (const clue of ["long", "short", "flat"] as const) {
      const once = step(toS3(), A.inspect(clue));
      const twice = step(once, A.inspect(clue));
      expect([once.live, twice.live], clue).toEqual([CLUE_CAPTIONS[clue], CLUE_CAPTIONS[clue]]);
      expect(twice.said, clue).toBe(once.said + 1);
      expect(twice.s3.inspected).toEqual([clue]);
    }
    // An action that changes nothing says nothing, and a radio pick or Replay from start is silent.
    s = toS2();
    expect(step(s, A.flip)).toBe(s);
    expect(step(s, A.predict(1)).said).toBe(s.said);
    expect(step(step(s, A.predict(1)), A.advance).said).toBe(s.said + 1);
    const ended = solve(toS5());
    const restarted = step(ended, A.restart);
    expect([restarted.live, restarted.said]).toEqual(["", ended.said]);
    // Under random play the count goes up by exactly one for every action that changes the line's turn.
    const random = seeded(11);
    let state = startLesson();
    for (let i = 0; i < 4000; i += 1) {
      const action = ALL_ACTIONS[Math.floor(random() * ALL_ACTIONS.length)];
      const next = step(state, action, random);
      const silent = action.type === "pickPredict" || action.type === "pickWhy" || action.type === "restart";
      expect(next.said - state.said, action.type).toBe(next === state || silent ? 0 : 1);
      if (next !== state && !silent) expect(next.live.length, action.type).toBeGreaterThan(0);
      state = next;
    }
  });

  it("Screen 1: each station has its own status line and its own switch lines", () => {
    const start = startLesson();
    expect(s1Status(start)).toEqual({ bulb: L3["l3.s1.bulbStatusOn"], led: L3["l3.s1.ledStatusOff"] });
    const off = step(start, A.lamp);
    expect(off.live).toBe(L3["l3.s1.liveBulbOff"]);
    expect(s1Status(off).bulb).toBe(L3["l3.s1.bulbStatusOff"]);
    expect(step(off, A.lamp).live).toBe(L3["l3.s1.liveBulbOn"]);
    const led = step(start, A.sw);
    expect(s1Status(led).led).toBe(L3["l3.s1.ledStatusOn"]);
    expect(led.live).toBe(L3["l3.s1.liveLedLit"]);
    // The tester's LED sits forward on Screen 1, so switching off always follows a lit LED.
    expect(isLit(led)).toBe(true);
    expect(step(led, A.sw).live).toBe(L3["l3.s1.liveLedOff"]);
  });

  it("Screen 3: a flip says which way the legs now sit and what the tester did", () => {
    const lit = step(toS3(), A.flip);
    expect(lit.live.startsWith(L3["l3.s3.liveFlippedLit"])).toBe(true);
    expect(isLit(lit)).toBe(true);
    const dark = step(lit, A.flip);
    expect(dark.live).toBe(L3["l3.s3.liveFlippedWentDark"]);
    expect(isLit(dark)).toBe(false);
    const done = run(toS3(), S3_WORK);
    expect(done.live).toBe(`${L3["l3.s3.liveFlippedLit"]} ${L3["l3.s3.explain"]}`);
  });

  it("Screen 4: clip, switch and flip lines match the bench, and a dark LED is never blamed on its direction", () => {
    const start = toRepair();
    const name = CLIP_NAMES.minus;
    const open = step(start, A.clip("minus"));
    // The LED was already dark: the clip line does not say it went dark.
    expect(open.live).toBe(`${fill(L3["l3.clip.liveOpenedStillDark"], { clip: name })} ${L3["l3.s4.wrongOpenClipAndReversed"]}`);
    // Flipped forward with a clip open: it stays dark, and the line after says why (the clip, not the LED).
    const flipped = step(open, A.flip);
    expect(flipped.tester.led).toBe("forward");
    expect(flipped.live).toBe(`${L3["l3.s4.liveFlippedDark"]} ${L3["l3.s4.wrongOpenClip"]}`);
    const closed = step(flipped, A.clip("minus"));
    expect(closed.live).toBe(`${fill(L3["l3.clip.liveConnectedLit"], { clip: name })} ${L3["l3.s4.successRestored"]}`);
    expect(closed.s4.done).toBe(true);
    const reclosed = run(start, [A.clip("plus"), A.clip("plus")]);
    expect(reclosed.live).toBe(`${fill(L3["l3.clip.liveConnectedDark"], { clip: CLIP_NAMES.plus })} ${L3["l3.s4.prompt"]}`);
    const off = step(start, A.sw);
    expect(off.live).toBe(`${L3["l3.s4.liveSwitchOff"]} ${L3["l3.s4.wrongSwitchAndReversed"]}`);
    expect(step(off, A.sw).live).toBe(`${L3["l3.s4.liveSwitchOn"]} ${L3["l3.s4.prompt"]}`);
    expect(step(start, A.flip).live).toBe(`${L3["l3.s4.liveFlippedLit"]} ${L3["l3.s4.success"]}`);
  });

  it("Screen 5: names and lines give positions that match the layout, before and after every flip", () => {
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      const plus = VARIANTS[variant].plus;
      const minus = OPPOSITE[plus];
      const check = (s: Lesson) => {
        const long = longLegSide(plus, s.tester.led);
        expect(s5Positions(s)).toEqual({
          battery: `Battery plus mark on ${plus}, minus mark on ${minus}.`,
          clamp: `Plus clamp on ${plus}, minus clamp on ${minus}.`,
          led: `LED longer leg on ${long}, shorter leg and flat rim edge on ${OPPOSITE[long]}.`,
        });
        // Forward means the longer leg is on the plus clamp's side, whatever way the layout is turned.
        expect(long === plus).toBe(s.tester.led === "forward");
        for (const text of Object.values(s5Positions(s))) expect(/revers|backward|wrong|correct|properly|forward/i.test(text), text).toBe(false);
        for (const clip of CLIP_IDS) expect(s5ClipLabel(s.tester, clip)).toBe(`${S5_CLIP_NAMES[clip]} ${s.tester.clips[clip] ? "connected" : "open"}`);
      };
      check(start);
      // The bench starts off, so no flip can light it: flip twice and read every line.
      let s = start;
      for (let i = 0; i < 2; i += 1) {
        s = step(s, A.flip);
        check(s);
        const long = longLegSide(plus, s.tester.led);
        expect(s.live).toBe(`LED flipped. Longer leg on ${POS_WORDS[long]}, flat rim edge on ${POS_WORDS[OPPOSITE[long]]}. The marker LED remains dark.`);
      }
      expect(s.tester).toEqual(start.tester);
      const on = step(s, A.sw);
      expect(on.live).toBe(`${L3["l3.s5.liveSwitchOnDark"]} ${L3["l3.s5.neutralStillDark"]}`);
      expect(step(on, A.sw).live).toBe(L3["l3.s5.liveSwitchOff"]);
      // The right repair with the switch on: a flip names the new positions and the light; a clip names the clip
      // and the light.
      const fixed = solveMarker(on);
      expect(fixed.attempt?.markerLit).toBe(true);
      if (VARIANTS[variant].fault === "reversed") expect(fixed.live.startsWith(`LED flipped. Longer leg on ${plus}, flat rim edge on ${minus}. The marker LED lit up.`)).toBe(true);
      else expect(fixed.live.startsWith(fill(L3["l3.clip.liveConnectedLit"], { clip: S5_CLIP_NAMES.minus }))).toBe(true);
      check(fixed);
      // The right repair with the switch off, then the test.
      const tested = solveMarker(start);
      expect(tested.live.startsWith(L3["l3.s5.liveSwitchOnLit"])).toBe(true);
      check(tested);
    }
  });

  it("Screen 5, forward LED with the minus clip open: the clip and the switch are told apart from the LED", () => {
    for (const variant of ["bottomClip", "rightClip", "topClip"] as VariantId[]) {
      const start = s5Marker(variant);
      const plus = VARIANTS[variant].plus;
      const minus = OPPOSITE[plus];
      expect(s5ClipLabel(start.tester, "minus")).toBe(`${S5_CLIP_NAMES.minus} open`);
      expect(s5ClipLabel(start.tester, "plus")).toBe(`${S5_CLIP_NAMES.plus} connected`);
      expect(s5Positions(start).led).toBe(`LED longer leg on ${plus}, shorter leg and flat rim edge on ${minus}.`);
      expect(statusPill(start)).toBe(L3["l3.status.lightOff"]);
      // A blind flip: positions swap, the LED stays dark, and no line calls either way round right or wrong.
      const flipped = step(start, A.flip);
      expect(flipped.live).toBe(`LED flipped. Longer leg on ${minus}, flat rim edge on ${plus}. The marker LED remains dark.`);
      expect(flipped.attempt?.markerLit).toBe(false);
      // Closing the clip now: connected, still dark. Switching on: dark (the LED is the wrong way round, which no
      // line says), and that is a counted dark test.
      const closed = step(flipped, A.clip("minus"));
      expect(closed.live).toBe(fill(L3["l3.clip.liveConnectedDark"], { clip: S5_CLIP_NAMES.minus }));
      const tested = step(closed, A.sw);
      expect(tested.live).toBe(`${L3["l3.s5.liveSwitchOnDark"]} ${L3["l3.s5.neutralStillDark"]}`);
      expect(tested.attempt).toMatchObject({ markerLit: false, darkTests: 1 });
      expect(statusPill(tested)).toBe(L3["l3.status.lightDarkSwitchOn"]);
      // Close the clip with the switch off, then switch on: lit by the first test.
      expect(step(start, A.clip("minus")).live).toBe(fill(L3["l3.clip.liveConnectedDark"], { clip: S5_CLIP_NAMES.minus }));
      const on = run(start, [A.clip("minus"), A.sw]);
      expect(on.live.startsWith(L3["l3.s5.liveSwitchOnLit"])).toBe(true);
      expect(on.attempt).toMatchObject({ markerLit: true, darkTests: 0 });
      const reopened = run(start, [A.clip("plus")]);
      expect(reopened.live).toBe(fill(L3["l3.clip.liveOpenedStillDark"], { clip: S5_CLIP_NAMES.plus }));
    }
  });

  it("flip and clip lines say went dark only for a lit LED, and is or remains dark for one that was dark already", () => {
    // Screen 4: light it, flip it (lit to dark), then flip twice more with the switch off (dark to dark).
    const lit4 = step(toRepair(), A.flip);
    expect(isLit(lit4)).toBe(true);
    // Solved locks Screen 4's bench, so the lit-to-dark cases come from an unsolved bench: open a clip, flip forward.
    const open4 = run(toRepair(), [A.clip("plus"), A.flip]);
    expect(open4.live.startsWith(L3["l3.s4.liveFlippedDark"])).toBe(true);
    const off4 = run(toRepair(), [A.sw, A.flip]);
    expect(off4.live.startsWith(L3["l3.s4.liveFlippedDark"])).toBe(true);
    expect(step(off4, A.clip("minus")).live.startsWith(fill(L3["l3.clip.liveOpenedStillDark"], { clip: CLIP_NAMES.minus }))).toBe(true);
    // Screen 5, every marker: a flip of a dark LED that leaves it dark "remains dark", with the legs' new places,
    // with the switch off and with it on.
    for (const variant of VARIANT_IDS) {
      const start = s5Marker(variant);
      const flipped = step(start, A.flip);
      const long = longLegSide(VARIANTS[variant].plus, flipped.tester.led);
      expect(flipped.live, variant).toBe(fill(L3["l3.s5.liveFlippedDark"], { longPos: POS_WORDS[long], shortPos: POS_WORDS[OPPOSITE[long]] }));
      expect(step(flipped, A.clip("plus")).live, variant).toBe(fill(L3["l3.clip.liveOpenedStillDark"], { clip: S5_CLIP_NAMES.plus }));
      const live = run(start, [A.clip("plus"), A.sw, A.flip]);
      expect(live.live, variant).toMatch(/The marker LED remains dark\.$/);
    }
  });

  it("never says the LED went dark unless it was lit a moment before", () => {
    const actions: Action[] = [A.lamp, A.bulb, A.sw, A.flip, A.advance, A.next, A.hint, A.nextMarker, A.deal, A.restart, A.prof(true), A.predict(0), A.why(0), A.reconcile(1), ...CLUE_IDS.map(A.inspect), ...CLIP_IDS.map(A.clip)];
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = seeded(seed);
      let s = startLesson();
      for (let i = 0; i < 600; i += 1) {
        const before = s;
        const action = actions[Math.floor(random() * actions.length)];
        s = step(s, action, random);
        if (s === before) continue;
        const wasLit = action.type === "toggleLamp" ? lampLit(before.lamp) : isLit(before);
        if (/went dark/.test(s.live)) expect(wasLit, `${action.type} on ${before.screen}: ${s.live}`).toBe(true);
        // And the other way round: a flip or a clip that turns a lit LED dark always says it went dark.
        if ((action.type === "flipLed" || action.type === "toggleClip") && s.screen === before.screen && wasLit && !isLit(s)) expect(s.live, `${action.type} on ${before.screen}`).toMatch(/went dark/);
        if ((action.type === "flipLed" || action.type === "toggleClip") && !wasLit) expect(s.live, `${action.type} on ${before.screen}`).not.toMatch(/went dark/);
      }
    }
  });
});

// ── The real deal (Leo, e6179): every marker's open clip and LED way drawn independently ──────────────────────────
describe("Screen 5 deals: independent, even, locked", () => {
  const toS5Dealt = (random: () => number) => [...S1_WORK, A.next, ...S2_WORK, A.next, ...S3_WORK, A.next, ...S4_WORK, A.next].reduce((s, a) => dealtStep(s, a, random), startLesson());
  const CLIP_COMBOS = CLIP_IDS.flatMap((a) => CLIP_IDS.map((b) => [a, b] as const));
  const WAY_COMBOS = LED_WAYS.flatMap((a) => LED_WAYS.map((b) => [a, b] as const));
  /** A dealt pair on a chosen rotation with chosen setups: 3 x 4 x 4 = 48 benches. */
  const dealt = (pair: PairId, clips: readonly [ClipId, ClipId], ways: readonly [LedWay, LedWay]): Lesson => {
    const base = toS5Dealt(seeded(7));
    return rig({ ...base, attempt: { ...base.attempt!, pair } }, [{ open: clips[0], led: ways[0] }, { open: clips[1], led: ways[1] }]);
  };

  it("draws each marker's open clip and LED way evenly and independently, on first, fresh and practice deals", () => {
    const counts: Record<string, Record<string, number>> = { first: {}, fresh: {}, practice: {} };
    const N = 1600;
    for (let seed = 1; seed <= N; seed += 1) {
      const random = seeded(seed);
      let s = toS5Dealt(random);
      const note = (kind: string) => {
        const key = s.attempt!.setups.map((m) => `${m.open}/${m.led}`).join(" ");
        counts[kind][key] = (counts[kind][key] ?? 0) + 1;
        // The bench opens as dealt: switch off, exactly one clip open, the LED as drawn.
        expect(s.tester).toEqual(setupTester(s.attempt!.setups[0]));
        expect([s.tester.on, Number(!s.tester.clips.plus) + Number(!s.tester.clips.minus)]).toEqual([false, 1]);
      };
      expect([s.attempt!.kind, s.attempt!.pair]).toEqual(["first", FIRST_PAIR]);
      note("first");
      // A dark test, then solve: recovered, so the next deal is a fresh pair.
      s = dealtStep(s, A.sw, random);
      s = [...fixActions({ ...s.tester, on: true })].reduce((x, a) => dealtStep(x, a, random), s);
      s = dealtStep(s, A.nextMarker, random);
      s = fixActions(s.tester).reduce((x, a) => dealtStep(x, a, random), s);
      expect(s.result?.outcome).toBe("recovered");
      s = dealtStep(s, A.deal, random);
      expect(s.attempt!.kind).toBe("fresh");
      note("fresh");
      s = fixActions(s.tester).reduce((x, a) => dealtStep(x, a, random), s);
      s = dealtStep(s, A.nextMarker, random);
      s = fixActions(s.tester).reduce((x, a) => dealtStep(x, a, random), s);
      expect(s.result?.outcome).toBe("unaided");
      s = dealtStep(s, A.deal, random);
      expect(s.attempt!.kind).toBe("practice");
      note("practice");
    }
    for (const kind of ["first", "fresh", "practice"]) {
      // All 16 combinations of (clip, way) x (clip, way) appear, each near 1 in 16.
      expect(Object.keys(counts[kind]).sort(), kind).toHaveLength(MARKER_SETUPS.length ** 2);
      for (const [key, n] of Object.entries(counts[kind])) expect(n / N, `${kind} ${key}`).toBeGreaterThan(0.04), expect(n / N, `${kind} ${key}`).toBeLessThan(0.09);
    }
  });

  it("uses each rotation pair once per session, never plus on the left, and keeps the three pairs", () => {
    expect(PAIR_PLUS).toEqual({ rightBottom: ["right", "bottom"], rightTop: ["right", "top"], bottomTop: ["bottom", "top"] });
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      let s = toS5Dealt(random);
      const pairs = [s.attempt!.pair];
      for (let i = 0; i < 2; i += 1) {
        s = dealtStep(s, A.hint, random);
        for (let m = 0; m < 2; m += 1) {
          s = fixActions(s.tester).reduce((x, a) => dealtStep(x, a, random), s);
          if (m === 0) s = dealtStep(s, A.nextMarker, random);
        }
        s = dealtStep(s, A.deal, random);
        pairs.push(s.attempt!.pair);
      }
      expect([...pairs].sort(), `seed ${seed}`).toEqual([...PAIR_IDS].sort());
      expect(s.seen).toHaveLength(3);
    }
  });

  it("locks both setups through hints, bench changes, dark tests and Next marker, on all 48 benches", () => {
    for (const pair of PAIR_IDS) for (const clips of CLIP_COMBOS) for (const ways of WAY_COMBOS) {
      const start = dealt(pair, clips, ways);
      const setups = start.attempt!.setups;
      const where = `${pair} ${clips} ${ways}`;
      expect(plusSide(start), where).toBe(PAIR_PLUS[pair][0]);
      let s = run(start, [A.hint, A.hint, A.flip, A.clip("plus"), A.clip("minus"), A.sw, A.sw, A.flip, A.clip("plus")].map((a) => a), seeded(3));
      expect(s.attempt!.setups, where).toBe(setups);
      s = fixActions(s.tester).reduce((x, a) => dealtStep(x, a), s);
      s = dealtStep(s, A.nextMarker);
      // Marker 2 opens as it was dealt, whatever was done to marker 1.
      expect(s.attempt!.setups, where).toBe(setups);
      expect(s.tester, where).toEqual(setupTester(setups[1]));
      expect(plusSide(s), where).toBe(PAIR_PLUS[pair][1]);
      s = dealtStep(dealtStep(s, A.hint), A.sw);
      expect(s.attempt!.setups, where).toBe(setups);
    }
  });

  it("pays +30 for reading both markers, +25 after a dark test or a hint, on all 48 benches", () => {
    for (const pair of PAIR_IDS) for (const clips of CLIP_COMBOS) for (const ways of WAY_COMBOS) {
      const start = dealt(pair, clips, ways);
      const play = (s: Lesson) => {
        let x = fixActions(s.tester).reduce((y, a) => dealtStep(y, a), s);
        x = dealtStep(x, A.nextMarker);
        return fixActions(x.tester).reduce((y, a) => dealtStep(y, a), x);
      };
      const clean = play(start);
      expect([clean.result?.outcome, clean.result?.xp, earnsUnaidedMastery(clean)], `${pair} ${clips} ${ways}`).toEqual(["unaided", 30, true]);
      const tested = play(dealtStep(dealtStep(start, A.sw), A.sw));
      expect([tested.result?.outcome, tested.result?.xp]).toEqual(["recovered", 25]);
      const hinted = play(dealtStep(start, A.hint));
      expect([hinted.result?.outcome, hinted.result?.xp]).toEqual(["assisted", 25]);
    }
  });

  it("pays +30 to a fixed habit that never reads polarity on exactly 1 of the 4 polarity combinations, per layout", () => {
    // A habit sees everything except which way the LED sits: the marker's order, where battery plus is, and which clip
    // is open. It closes the open clip (that much is plain to see), decides whether to flip, then switches on.
    type Sees = { marker: 0 | 1; plus: PlusSide; open: ClipId };
    const HABITS: Record<string, (sees: Sees) => boolean> = {
      "never flip": () => false,
      "always flip": () => true,
      "Astra: flip unless the minus clip was open": (v) => v.open !== "minus",
      "flip when the minus clip was open": (v) => v.open === "minus",
      "flip marker 1 only": (v) => v.marker === 0,
      "flip marker 2 only": (v) => v.marker === 1,
      "flip when battery plus is on the right": (v) => v.plus === "right",
      "flip when battery plus is on the bottom": (v) => v.plus === "bottom",
      "flip when battery plus is on the top": (v) => v.plus === "top",
      "flip when the open clip is on marker 1's plus or marker 2's minus": (v) => (v.marker === 0) === (v.open === "plus"),
    };
    for (const [name, flips] of Object.entries(HABITS)) for (const pair of PAIR_IDS) for (const clips of CLIP_COMBOS) {
      const wins = WAY_COMBOS.filter((ways) => {
        let s = dealt(pair, clips, ways);
        for (const marker of [0, 1] as const) {
          const sees: Sees = { marker, plus: plusSide(s), open: s.tester.clips.plus ? "minus" : "plus" };
          s = dealtStep(s, A.clip(sees.open));
          if (flips(sees)) s = dealtStep(s, A.flip);
          s = dealtStep(s, A.sw);
          if (!s.attempt!.markerLit) return false;
          if (marker === 0) s = dealtStep(s, A.nextMarker);
        }
        return s.result?.outcome === "unaided" && s.result.xp === 30;
      });
      expect(wins, `${name}, ${pair}, open ${clips}`).toHaveLength(1);
    }
  });

  it("clears the hint and its frames when the marker is skipped", () => {
    for (const setup of MARKER_SETUPS) {
      const hinted = run(dealt("rightTop", [setup.open, "plus"], [setup.led, "forward"]), [A.hint, A.hint]);
      const hint = s5Hint(hinted)!;
      // One frame per part the words name.
      expect(hint.parts).toHaveLength(setup.led === "reversed" ? 2 : 1);
      expect(hint.text).toBe(setup.led === "reversed" ? L3["l3.s5.hint2Both"] : L3["l3.s5.hint2Clip"]);
      const skipped = dealtStep(hinted, A.skip);
      expect([skipped.result?.outcome, s5Hint(skipped)]).toEqual(["skipped", null]);
    }
  });
});
