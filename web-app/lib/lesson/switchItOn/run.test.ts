// Pins the Instant Loop run rules (run.ts) and the battery lamp candidate's copy hygiene (item 564): guidance lines only
// while their premise holds, Student Ohmie's bet chip, this run vs best on the recap, the bench freeze, the live line,
// zero placeholders and no superseded or premature Card 1 wording.
import { describe, expect, it } from "vitest";
import {
  GUIDED_FAULT,
  applyBenchAction,
  benchForFault,
  makeBenchState,
  statusPill,
  type BenchAction,
  type BenchState,
} from "./circuit";
import { startGoal, trackGoal, type GoalProgress } from "./goals";
import {
  FRESH_REPLAY,
  benchLocked,
  bestOf,
  betChipLabel,
  cardCaveat,
  cardLiveDone,
  cardNudge,
  liveLine,
  recapResultLines,
  recapReturnLine,
  studentBet,
} from "./run";
import {
  BENCH_COPY,
  LAMP_REPLAY_FAULT_COPY,
  LAMP_UNAIDED_CHECK_COPY,
  OPENER_COPY,
  PRACTICE_SOLVED_COPY,
  RECAP_RESULT_COPY,
  instantLoopCards,
  type LessonCard,
} from "./script";

const lampCards = instantLoopCards("lamp");
const fortCards = instantLoopCards("fort");
const byId = (cards: readonly LessonCard[], id: string) => cards.find((card) => card.id === id) as LessonCard;

function run(card: LessonCard, bench: BenchState, actions: BenchAction[]): { goal: GoalProgress; bench: BenchState } {
  const kind = card.kind === "action" ? card.goal : "restore";
  let goal = startGoal(kind, bench);
  let b = bench;
  for (const action of actions) {
    const after = applyBenchAction(b, action);
    goal = trackGoal(goal, b, after, action);
    b = after;
  }
  return { goal, bench: b };
}

const lit = () => makeBenchState({ switchClosed: true, push: 1, layout: "a" });

describe("cardNudge holds only while its premise is true", () => {
  it("Card 2: the off nudge shows while off after the off observation, and goes once back on", () => {
    const card = byId(lampCards, "inside-the-cord");
    const off = run(card, lit(), [{ type: "toggleSwitch" }]);
    expect(cardNudge(card, off.goal, off.bench)).toBe(
      "Even off, the copper stays packed with charges moving randomly, with no steady drift. Switch it back on.",
    );
    const on = run(card, lit(), [{ type: "toggleSwitch" }, { type: "toggleSwitch" }]);
    expect(on.goal.done).toBe(true);
    expect(cardNudge(card, on.goal, on.bench)).toBeNull();
  });

  it("Card 6: the battery line vanishes when its premise (full push with a clip open) expires", () => {
    const card = byId(lampCards, "fault-guided");
    const start = benchForFault(GUIDED_FAULT);
    const blamed = run(card, start, [{ type: "inspectBattery" }]);
    expect(blamed.goal.lastWrong).toBe("battery");
    expect(cardNudge(card, blamed.goal, blamed.bench)).toMatch(/^The battery already has full push/);
    // Same remembered wrong move, but the push is no longer full: the line must not show.
    const lowered = { ...blamed.bench, push: 0.5 };
    expect(cardNudge(card, blamed.goal, lowered)).toBeNull();
    expect(GUIDED_FAULT.openClip).toBe("lampOut");
    const fixed = run(card, start, [{ type: "setClip", id: "lampOut", on: true }]);
    expect(fixed.goal.done).toBe(true);
    expect(cardNudge(card, fixed.goal, fixed.bench)).toBeNull();
  });

  it("no nudge on a card whose goal is met", () => {
    const card = byId(lampCards, "switch-on");
    const done = run(card, makeBenchState({ switchClosed: false, push: 1, layout: "a" }), [{ type: "toggleSwitch" }]);
    expect(done.goal.done).toBe(true);
    expect(cardNudge(card, done.goal, done.bench)).toBeNull();
  });
});

describe("cardCaveat", () => {
  it("Card 3 shows the idealized-lamp caveat only after a low push lit the lamp", () => {
    const card = byId(lampCards, "control-the-push");
    const fresh = startGoal("pushHighAndZero", lit());
    expect(cardCaveat(card, fresh)).toBeNull();
    expect(cardCaveat(card, { ...fresh, sawLowGlow: true })).toMatch(/^Simulation note:/);
    expect(cardCaveat(byId(lampCards, "inside-the-cord"), { ...fresh, sawLowGlow: true })).toBeNull();
  });
});

describe("Student Ohmie's bet (battery lamp candidate)", () => {
  it("Card 1: no bet before the press, Untested with the empty-cord sketch after it", () => {
    const card = byId(lampCards, "switch-on");
    const dark = makeBenchState({ switchClosed: false, push: 1, layout: "a" });
    expect(studentBet(card, startGoal("lampOn", dark))).toBeNull();
    const pressed = run(card, dark, [{ type: "toggleSwitch" }]);
    expect(studentBet(card, pressed.goal)).toEqual({ chip: "untested", sketch: "empty" });
  });

  it("Card 2: Untested through the off observation, Didn't hold with charges drawn in only after off then on", () => {
    const card = byId(lampCards, "inside-the-cord");
    expect(studentBet(card, startGoal("offThenOn", lit()))).toEqual({ chip: "untested", sketch: "empty" });
    const off = run(card, lit(), [{ type: "toggleSwitch" }]);
    expect(studentBet(card, off.goal)).toEqual({ chip: "untested", sketch: "empty" });
    const back = run(card, lit(), [{ type: "toggleSwitch" }, { type: "toggleSwitch" }]);
    expect(back.goal.done).toBe(true);
    expect(studentBet(card, back.goal)).toEqual({ chip: "didNotHold", sketch: "filled" });
  });

  it("never on the unaided check, and chip labels come from the supplement", () => {
    expect(studentBet(byId(lampCards, "fault-unaided"), null)).toBeNull();
    expect(studentBet(byId(lampCards, "recap"), null)).toBeNull();
    expect(betChipLabel("untested")).toBe("Untested");
    expect(betChipLabel("didNotHold")).toBe("Didn't hold");
  });
});

describe("l1.c1.eng placement (Leo msg_4fed8ddd9755)", () => {
  const eng =
    "Closing the switch sends an electric field along the wire at a large fraction of light speed, starting electron drift throughout the loop right away.";
  it("is absent from Card 1 and carried on Card 2 beside its thermal-motion line", () => {
    const card1 = byId(lampCards, "switch-on");
    const card2 = byId(lampCards, "inside-the-cord");
    if (card1.kind !== "action" || card2.kind !== "action") throw new Error("action cards expected");
    expect(card1.engineering).toBeNull();
    expect(card1.engineeringCarried).toBeUndefined();
    expect(card2.engineeringCarried).toBe(eng);
    expect(card2.engineering).toMatch(/^Thermal motion of conduction electrons continues at zero current/);
    for (const other of lampCards) {
      if (other.id !== "inside-the-cord") expect(other.kind === "action" ? other.engineeringCarried : undefined).toBeUndefined();
    }
  });
  it("Card 2 keeps the switch as Card 1 left it on the natural fort; the fort preview still starts it on", () => {
    const card2 = byId(lampCards, "inside-the-cord");
    const leftOff = makeBenchState({ switchClosed: false, push: 1, layout: "a" });
    expect(card2.setup?.(leftOff).switchClosed).toBe(false);
    expect(card2.setup?.(lit()).switchClosed).toBe(true);
    expect(card2.setup?.(leftOff)).toMatchObject({ push: 1, layout: "a" });
    expect(byId(fortCards, "inside-the-cord").setup?.(leftOff).switchClosed).toBe(true);
    // Starting off never counts as the off observation: on, off, then on again completes it.
    if (card2.kind !== "action") throw new Error("action card expected");
    const start = card2.setup!(leftOff);
    expect(run(card2, start, [{ type: "toggleSwitch" }]).goal.done).toBe(false);
    expect(run(card2, start, [{ type: "toggleSwitch" }, { type: "toggleSwitch" }, { type: "toggleSwitch" }]).goal.done).toBe(true);
  });

  it("leaves the fort preview's Card 1 Engineering line where it was", () => {
    const fort1 = byId(fortCards, "switch-on");
    expect(fort1.kind === "action" && fort1.engineering).toBe(eng);
    const fort2 = byId(fortCards, "inside-the-cord");
    expect(fort2.kind === "action" && fort2.engineeringCarried).toBeUndefined();
  });
});

describe("recap result lines and best", () => {
  it("shows this run, and the best only when it beats this run", () => {
    expect(recapResultLines(null, { xp: 30, unaided: true })).toEqual({ thisRun: null, best: null });
    expect(recapResultLines({ xp: 25, unaided: false }, { xp: 30, unaided: true })).toEqual({
      thisRun: RECAP_RESULT_COPY.thisRunAssisted,
      best: RECAP_RESULT_COPY.bestUnaided,
    });
    expect(recapResultLines({ xp: 30, unaided: true }, { xp: 30, unaided: true })).toEqual({
      thisRun: RECAP_RESULT_COPY.thisRunUnaided,
      best: null,
    });
    expect(recapResultLines({ xp: 25, unaided: false }, { xp: 25, unaided: false }).best).toBeNull();
  });

  it("bestOf never goes down and never double counts", () => {
    expect(bestOf(null, { xp: 25, unaided: false })).toEqual({ xp: 25, unaided: false });
    expect(bestOf({ xp: 30, unaided: true }, { xp: 25, unaided: false })).toEqual({ xp: 30, unaided: true });
    expect(bestOf({ xp: 25, unaided: false }, { xp: 25, unaided: false })).toEqual({ xp: 25, unaided: false });
  });
});

describe("benchLocked", () => {
  const base = { predictLocked: false, unaidedActive: false, attempt: null, guidedDone: false };
  it("locks before the Card 4 answer, after an unaided solve and after the guided fix", () => {
    expect(benchLocked(base)).toBe(false);
    expect(benchLocked({ ...base, predictLocked: true })).toBe(true);
    expect(benchLocked({ ...base, unaidedActive: true, attempt: { solved: false } })).toBe(false);
    expect(benchLocked({ ...base, unaidedActive: true, attempt: { solved: true } })).toBe(true);
    expect(benchLocked({ ...base, guidedDone: true })).toBe(true);
  });
});

describe("completion announcements (Leo P2 Finding 2)", () => {
  const HIGH = "The lamp is bright at high push. Earlier at 0%, steady drift stopped and the lamp went dark.";
  const ZERO = "The lamp is dark at 0% push, with no steady drift. Earlier at high push, the lamp was bright.";
  const C5 = "The lamp is lit with the loop closed. Earlier, a gap on either side stopped steady current around the loop.";
  for (const [name, cards] of [["lamp", lampCards], ["fort", fortCards]] as const) {
    it(`${name}: Card 3 names the push it completes at, Card 5 has one line, other cards none`, () => {
      const c3 = byId(cards, "control-the-push");
      const high = run(c3, lit(), [{ type: "setPush", push: 0 }, { type: "setPush", push: 1 }]);
      expect(high.goal.done).toBe(true);
      expect(cardLiveDone(c3, high.bench)).toBe(HIGH);
      const zero = run(c3, lit(), [{ type: "setPush", push: 0.95 }, { type: "setPush", push: 0 }]);
      expect(zero.goal.done).toBe(true);
      expect(cardLiveDone(c3, zero.bench)).toBe(ZERO);
      // Completed by closing the switch on a 0% push set while off (Fable E3).
      const viaSwitch = run(c3, lit(), [
        { type: "setPush", push: 1 },
        { type: "toggleSwitch" },
        { type: "setPush", push: 0 },
        { type: "toggleSwitch" },
      ]);
      expect(viaSwitch.goal.done).toBe(true);
      expect(cardLiveDone(c3, viaSwitch.bench)).toBe(ZERO);
      const c5 = byId(cards, "break-the-loop");
      const low = makeBenchState({ switchClosed: true, push: 0.05, layout: "a" });
      const done = run(c5, low, [
        { type: "toggleClip", id: "lampOut" },
        { type: "toggleClip", id: "lampOut" },
        { type: "toggleClip", id: "batteryPlus" },
        { type: "toggleClip", id: "batteryPlus" },
      ]);
      expect(done.goal.done).toBe(true);
      expect(cardLiveDone(c5, done.bench)).toBe(C5);
      expect(cardLiveDone(byId(cards, "inside-the-cord"), lit())).toBeNull();
      expect(cardLiveDone(byId(cards, "three-meters"), lit())).toBeNull();
    });
  }
});

describe("live lines", () => {
  it("joins parts and drops empty ones", () => {
    expect(liveLine("Switch on. Lamp lit.", null, undefined, false, "", "Done.")).toBe("Switch on. Lamp lit. Done.");
  });
  it("the recap return names its position and the lit lamp", () => {
    expect(recapReturnLine(8, 8, lit())).toBe("Card 8 of 8. Loop closed · Lamp lit.");
    expect(recapReturnLine(8, 8, makeBenchState({ switchClosed: false, push: 1, layout: "a" }))).toBe("Card 8 of 8.");
  });
  it("a fresh replay record has nothing dealt", () => {
    expect(FRESH_REPLAY).toEqual({ active: false, previous: null, count: 0 });
  });
});

// ── Copy hygiene for Luigi's candidate (/qa/instant-loop) ─────────────────────────────────────────────────────────

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => strings(item, out));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => strings(item, out));
  return out;
}

const lampCopy = [
  ...strings(lampCards),
  ...strings(OPENER_COPY),
  ...strings(BENCH_COPY),
  ...strings(LAMP_UNAIDED_CHECK_COPY),
  ...strings(LAMP_REPLAY_FAULT_COPY),
  ...strings(PRACTICE_SOLVED_COPY),
  ...strings(RECAP_RESULT_COPY),
];

describe("battery lamp candidate copy", () => {
  it("has no placeholders", () => {
    expect(lampCopy.length).toBeGreaterThan(60);
    for (const text of lampCopy) {
      expect(text, text).not.toMatch(/TODO|TBD|FIXME|XXX|placeholder|lorem|draft|\{[^}]*\}|\[[^\]]*\]|<[^>]+>/i);
      expect(text.trim(), "empty string").not.toBe("");
    }
  });

  it("has none of the superseded Card 1 and Card 2 wording", () => {
    const superseded = [
      /lamp shell opens/i,
      /battery loop inside/i,
      /now visible/i,
      /Battery lamp on table/i,
      /cut open/i,
      /bets this battery lamp's cord/i,
      /Professor Ohmie opens the copper cutaway/i,
    ];
    for (const text of lampCopy) for (const pattern of superseded) expect(text, text).not.toMatch(pattern);
  });

  it("Card 1 names no loop, circuit, drift or electrons before Card 2 (text, prompt, bridge, scene and live words)", () => {
    const card = byId(lampCards, "switch-on");
    expect(card.kind).toBe("action");
    if (card.kind !== "action") return;
    expect(card.engineering).toBeNull();
    const card1 = [
      card.text,
      card.prompt,
      card.actionFeedback,
      OPENER_COPY.c1SceneAriaOff,
      OPENER_COPY.c1SceneAriaLit,
      OPENER_COPY.c1LiveLit,
      OPENER_COPY.c1PaneAria,
      BENCH_COPY.fortSwitchAria,
    ];
    for (const text of card1) expect(text, text).not.toMatch(/\bloop\b|circuit|drift|electron/i);
    // The pill on Card 1 reports only what is seen.
    expect(statusPill(makeBenchState({ switchClosed: false, push: 1, layout: "a" }), false)).toBe("Switch off · Lamp off");
    expect(statusPill(lit(), false)).toBe("Switch on · Lamp lit");
  });

  it("uses the corrected fort lines (msg_02a4495eb3de, msg_27183045b3ec) and keeps the fort preview words", () => {
    // l1.c1.liveLit, l1.c1.switchAria and l1.c1.statusPillLit (Neon High msg_b4c8d0e9959c). The live line names the
    // effect only: aria-checked already speaks the switch state, so it never repeats "Switch on".
    expect(OPENER_COPY.c1LiveLit).toBe("The fort lamp lights up right away, brightening Student Ohmie's book.");
    expect(OPENER_COPY.c1LiveLit).not.toMatch(/switch/i);
    expect(BENCH_COPY.fortSwitchAria).toBe("Fort lamp switch");
    expect(OPENER_COPY.c1StatusPillLit).toBe("Switch on · Lamp lit");
    expect(statusPill(lit(), false)).toBe(OPENER_COPY.c1StatusPillLit);
    expect(OPENER_COPY.c1PaneAria).toBe("Blanket fort lamp scene");
    expect(OPENER_COPY.paneAria).toBe("Circuit bench");
    expect(byId(lampCards, "inside-the-cord").kind === "action" && byId(lampCards, "inside-the-cord")).toMatchObject({
      text: "Here is the same lamp loop laid out with a cord cutaway. Switch it off, then on to test whether the copper starts empty.",
    });
    const fortCard1 = byId(fortCards, "switch-on");
    expect(fortCard1.kind === "action" && fortCard1.text).toBe(
      "Flip the fort lamp switch on. The bulb lights right away because of what sits inside the copper cord.",
    );
  });
});
