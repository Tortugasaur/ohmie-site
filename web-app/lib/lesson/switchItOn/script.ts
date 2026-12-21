import type { TwoGapsNudge } from "./goals";
// "Switch it on" desktop guest lesson: the eight cards beside the persistent bench.
//
// Teaching copy is Lesson Leo's final spec for Collin item 558 (2026-12-20), used word for word: card text, prompts,
// action feedback, Engineering depth lines, the Card 4 question and its feedback, the fault feedback and the recap.
// Strings marked `// web copy, not Leo's` fill gaps his spec leaves (the Card 5 return-side nudge, the predict lock,
// the replay card, the guest line) and are listed in the hand-off as needing his pass.
//
// Source lesson: iOS Electronics lesson 0 "Switch it on" (origin/main, OhmicDuolingoApp/Circuits1Section1.swift,
// the 2026-10-07 lesson restored 2026-12-01). Copy caps: D-1877 (teaching text <= 25 words, explanations <= 30,
// bench prompts <= 8, stems <= 20, options <= 6). Tone: D-1871. Pinned by script.test.ts.

import {
  GUIDED_FAULT,
  UNAIDED_FAULT,
  benchForFault,
  makeBenchState,
  type BenchState,
  type FaultSetup,
} from "./circuit";

export type CardMode = "Explore" | "Predict" | "Diagnose" | "Check" | "Recap";
export type Character = "professor" | "student";

/** What the learner has to do on the bench before Continue unlocks. */
export type SideProgressLabels = { plusNeeded: string; plusCounted: string; minusNeeded: string; minusCounted: string };
export type BenchGoal = "lampOn" | "offThenOn" | "pushHighAndZero" | "twoGaps" | "restore";

interface CardBase {
  id: string;
  mode: CardMode;
  character: Character;
  /** Show the character strip. Kept to the cards where the character speaks for itself (D-1714: less Ohmie). */
  showCharacter: boolean;
  /** The bench as this card starts it, or null to keep the bench exactly as the learner left it. */
  setup: ((current: BenchState) => BenchState) | null;
  /** Charges visible inside the copper (the live cutaway). */
  cutaway: boolean;
  /** The battery push slider is on the bench. */
  pushControl: boolean;
  /** The state pill may name the loop (open or closed). False while finding faults: it reports only what is seen. */
  revealLoop: boolean;
}

export interface ActionCard extends CardBase {
  kind: "action";
  text: string;
  prompt: string;
  goal: Exclude<BenchGoal, "restore">;
  actionFeedback: string;
  engineering: string | null;
  /** Shown when the goal is half met in a way the card has to point out (Card 5 without a return-side gap). */
  /** Card 5's state-dependent nudges (Leo, 2026-12-20 review): see goals.ts twoGapsNudge. */
  nudge: Record<TwoGapsNudge, string> | null;
  /** Card 5's visible side pills (l1.c5.progress.*, msg_aa64cf4ba68d): needed / counted per side of the bulb. */
  sideProgress?: SideProgressLabels;
  /** Card 3 (pushHighAndZero) threshold nudges, each shown only while its condition holds. */
  pushNudge?: { closedFirst: string; needHigh: string; needZero: string; bothThresholds: string };
  /** Card 3: the idealized-lamp caveat, shown once a low push has lit the lamp (Core included). */
  simCaveat?: string;
  /**
   * The one polite announcement on the completing action (Leo P2 Finding 2), replacing the change description and the
   * visible feedback: Card 3 by the push it completes at (l1.c3.liveDoneHigh / liveDoneZero), Card 5 (l1.c5.liveDone).
   */
  liveDone?: string | { high: string; zero: string };
  /** Card 2 (offThenOn): shown once the learner switched off in this card, until back on. */
  nudgeOffObserved?: string;
  /**
   * An Engineering line carried over from an earlier card, shown after this card's own once the goal is met (battery
   * lamp Card 2: l1.c1.eng, held back from Card 1 so nothing explains the light before the cutaway).
   */
  engineeringCarried?: string;
}

export interface PredictOption {
  text: string;
  correct: boolean;
  feedback: string;
}

export interface PredictCard extends CardBase {
  kind: "predict";
  stem: string;
  options: PredictOption[];
  /** The bench stays locked until the right answer is picked: predict before act. */
  lockedNote: string;
  /** Replaces lockedNote after a wrong pick, so the locked Continue's description stays mounted (l1.c4.lockedRetry). */
  lockedRetry: string;
  /** Visible per-option result words (l1.c4.badge.*): the state reads in forced colors, not only by tint. */
  badge: { correct: string; retry: string };
}

export interface FaultCard extends CardBase {
  kind: "fault";
  fault: FaultSetup;
  text: string;
  prompt: string;
  /** Guided: wrong-action feedback and the dashed trace. Unaided: no directed hints at all. */
  guided: boolean;
  wrongBattery: string | null;
  wrongSwitchOnly: string | null;
  partialLoopClosedNoPush: string | null;
  partialPushOnGapOpen: string | null;
  success: string;
}

export interface RecapCard extends CardBase {
  kind: "recap";
  text: string;
  upNext: string;
  upNextTitle: string;
  replayLabel: string;
  nextLabel: string;
  replayLessonLabel: string;
  guestNote: string;
}

export type LessonCard = ActionCard | PredictCard | FaultCard | RecapCard;

const working = (layout: BenchState["layout"] = "a") =>
  makeBenchState({ switchClosed: true, push: 1, layout });

export const SWITCH_IT_ON_CARDS: readonly LessonCard[] = [
  {
    kind: "action",
    id: "switch-on",
    mode: "Explore",
    character: "professor",
    showCharacter: true,
    setup: () => makeBenchState({ switchClosed: false, push: 1, layout: "a" }),
    cutaway: false,
    pushControl: false,
    revealLoop: true,
    text: "Flip the fort lamp switch on. The bulb lights right away because of what sits inside the copper cord.",
    prompt: "Turn the fort lamp switch on.",
    goal: "lampOn",
    actionFeedback:
      "Closing the switch sends a push rapidly along the cord, so tiny charges already inside the copper start drifting together.",
    // l1.c1.eng (Neon supplement msg_baa2e3c2aa00, group 4: Fable IL-E7)
    engineering:
      "Closing the switch sends an electric field along the wire at a large fraction of light speed, starting electron drift throughout the loop right away.",
    nudge: null,
  },
  {
    kind: "action",
    id: "inside-the-cord",
    mode: "Explore",
    character: "professor",
    showCharacter: false,
    // Starts lit on the ordinary path, so the off observation always happens here with the cutaway open (Astra P1).
    setup: (current) => working(current.layout),
    cutaway: true,
    pushControl: false,
    revealLoop: true,
    text: "Switch the lamp off and watch the cutaway. Countless tiny charges still move randomly through the copper, going nowhere overall.",
    prompt: "Toggle the switch off, then on.",
    goal: "offThenOn",
    actionFeedback:
      "That shared drift in one direction is electric current. Nothing pours into an empty wire. Existing charges start drifting together.",
    engineering:
      "Thermal motion of conduction electrons continues at zero current. Closing the switch adds a small net drift velocity around the closed loop.",
    nudge: null,
  },
  {
    kind: "action",
    id: "control-the-push",
    mode: "Explore",
    character: "professor",
    showCharacter: false,
    setup: (current) => ({ ...working(current.layout), push: 0.5 }),
    cutaway: true,
    pushControl: true,
    revealLoop: true,
    text: "A push from the battery drives current. More push speeds up the shared drift and brightens the fort lamp.",
    prompt: "Slide the battery push up and down.",
    goal: "pushHighAndZero",
    actionFeedback:
      "Zero push stops the drift, and the bulb goes dark. The charges stay in the copper, moving randomly until the push returns.",
    engineering:
      "Battery voltage sets the driving potential difference. Higher voltage increases current in this resistive lamp loop, raising electrical power and brightness.",
    nudge: null,
    // l1.c3.nudge.* and l1.c3.simCaveat (Neon supplement msg_baa2e3c2aa00, groups 5 and 6)
    pushNudge: {
      closedFirst: "Close the lamp switch first so you can watch push change drift.",
      needHigh: "Slide the battery push to 90% or higher with the switch on.",
      needZero: "Slide the battery push down to 0% with the switch on.",
      bothThresholds: "With the switch on, slide the battery push to at least 90%, then down to 0%.",
    },
    simCaveat: "Simulation note: this idealized lamp glows whenever current flows, even at low push, to show active drift.",
    liveDone: {
      high: "The lamp is bright at high push. Earlier at 0%, steady drift stopped and the lamp went dark.",
      zero: "The lamp is dark at 0% push, with no steady drift. Earlier at high push, the lamp was bright.",
    },
  },
  {
    kind: "predict",
    id: "three-meters",
    mode: "Predict",
    character: "professor",
    showCharacter: false,
    setup: (current) => ({ ...working(current.layout), switchClosed: false }),
    cutaway: true,
    pushControl: true,
    revealLoop: true,
    stem: "A switch sits three meters from the fort bulb. Flip it on. When do the bulb's charges start drifting?",
    options: [
      {
        text: "After charges reach the bulb",
        correct: false,
        feedback:
          "Charges do not wait to travel from the switch. The wire at the bulb is already full of charges ready to drift.",
      },
      {
        text: "Right away at the bulb",
        correct: true,
        feedback:
          "Right away. The push travels rapidly along the wire, so charges already inside the bulb start drifting almost immediately.",
      },
      {
        text: "After charges complete one loop",
        correct: false,
        feedback:
          "The rapid push reaches the whole closed loop almost immediately. Charges at the bulb do not wait for a full lap.",
      },
      {
        text: "After the bulb warms up",
        correct: false,
        feedback:
          "Drift starts before the bulb warms up. The rapid push gets charges drifting almost immediately, and that drift warms the bulb.",
      },
    ],
    lockedNote: "Answer first, then test the bench.", // Leo, 2026-12-20 review
    // Neon High msg_88f1cd07ffe2 (l1.c4.lockedRetry, l1.c4.badge.*); opt1.fb corrected by Leo msg_aa64cf4ba68d.
    lockedRetry: "Pick the right answer to keep going.",
    badge: { correct: "Correct", retry: "Try again" },
  },
  {
    kind: "action",
    id: "break-the-loop",
    mode: "Explore",
    character: "professor",
    showCharacter: false,
    setup: (current) => working(current.layout),
    cutaway: true,
    pushControl: true,
    revealLoop: true,
    // l1.c5.* (Neon High msg_88f1cd07ffe2, Card 5 rule confirmed in msg_aa64cf4ba68d): one powered cycle per side of the
    // bulb, one clip at a time, with finite-speed wording ("after a brief change").
    text: "Current needs one unbroken loop, called a closed circuit. Test one gap at a time on each side of the lamp while it is lit.",
    prompt: "Open and reclose one clip at a time.",
    goal: "twoGaps",
    actionFeedback:
      "After a brief change, steady current drops to zero everywhere in the loop. Charges have nowhere to keep flowing past an open break.",
    engineering:
      "After a brief field change, steady current drops to zero through every element in this series loop because opening any wire breaks continuity.",
    // Recovery nudges l1.c5.nudge.* (Leo P2 Finding 1, Gemini Neon High): goals.ts twoGapsNudge picks one.
    nudge: {
      recloseMany: "Close all open clips before testing one gap at a time.",
      recloseManyKeepPlus: "Plus side stays counted. Close all open clips before starting the next test.",
      recloseManyKeepMinus: "Minus side stays counted. Close all open clips before starting the next test.",
      closeToRestore: "Close the clip to restore the loop.", // l1.c5.nudge.closeClip
      recloseOne: "Close the open clip before testing one gap at a time.",
      recloseOneKeepPlus: "Plus side stays counted. Close the open clip before starting the next test.",
      recloseOneKeepMinus: "Minus side stays counted. Close the open clip before starting the next test.",
      litFirst: "Light the lamp first with the switch on and push up, then open a clip.",
      litBeforeMinus: "Plus side stays counted. Restore light with the switch on and push up, then test a minus-side clip.",
      litBeforePlus: "Minus side stays counted. Restore light with the switch on and push up, then test a plus-side clip.",
      countedPlus: "Plus-side open and reclose counted. Test one clip on the minus side.", // l1.c5.counted.plusSide
      countedMinus: "Minus-side open and reclose counted. Test one clip on the plus side.", // l1.c5.counted.minusSide
    },
    liveDone: "The lamp is lit with the loop closed. Earlier, a gap on either side stopped steady current around the loop.",
    sideProgress: {
      plusNeeded: "Plus-side cycle: needed",
      plusCounted: "Plus-side cycle: counted",
      minusNeeded: "Minus-side cycle: needed",
      minusCounted: "Minus-side cycle: counted",
    },
  },
  {
    kind: "fault",
    id: "fault-guided",
    mode: "Diagnose",
    character: "student",
    showCharacter: true,
    setup: () => benchForFault(GUIDED_FAULT),
    cutaway: true,
    pushControl: true,
    revealLoop: false,
    fault: GUIDED_FAULT,
    guided: true,
    text: "Student Ohmie says the switch is on, so the battery must be dead. Check the battery and trace the whole loop.",
    prompt: "Find and fix the fault.",
    // l1.c6.wrongBattery (Neon supplement msg_baa2e3c2aa00, group 3: direction-neutral)
    wrongBattery: "The battery already has full push, yet current is zero. Trace the wire on both sides of the lamp.",
    wrongSwitchOnly:
      "The switch is closed, but charges still cannot drift. Inspect the wires on both sides of the bulb for a break.",
    partialLoopClosedNoPush: null,
    partialPushOnGapOpen: null,
    success:
      "Fixed. The return wire was unclipped. Even with a healthy battery and closed switch, an open return path stops all current.",
  },
  {
    kind: "fault",
    id: "fault-unaided",
    mode: "Check",
    character: "student",
    showCharacter: true,
    setup: () => benchForFault(UNAIDED_FAULT),
    cutaway: true,
    pushControl: true,
    revealLoop: false,
    fault: UNAIDED_FAULT,
    guided: false,
    text: "Student Ohmie rewired a second fort lamp and it is dark again. Check the whole bench and get it working.",
    prompt: "Restore the second fort lamp.",
    wrongBattery: null,
    wrongSwitchOnly: null,
    // Coordinator override (2026-12-20): no answer-revealing partial feedback during unaided checks or replay, so
    // Leo's two partial-fix lines are not shown here; the bench reports neutral state only.
    partialLoopClosedNoPush: null,
    partialPushOnGapOpen: null,
    success:
      "The fort lamp is lit. You verified both rules of electric current: an active battery push and one unbroken closed loop.",
  },
  {
    kind: "recap",
    id: "recap",
    mode: "Recap",
    character: "professor",
    showCharacter: true,
    // Whatever fault or abandoned replay came before, the recap shows the working, lit fort lamp.
    setup: (current) => working(current.layout),
    cutaway: true,
    pushControl: true,
    revealLoop: true,
    text: "You fixed both dead lamps by checking battery push and loop gaps. Next puzzle: why copper carries current while plastic blocks it.",
    // Fallbacks only (desktopChapter1.ts supplies the live title and teaser): l1.c8.upNextTitle / upNext / nextLabel.
    upNextTitle: "Inside Copper & Insulation",
    upNext:
      "Strip a disconnected virtual wire sample, test plus-minus pull, and sort conductors from insulators on the bench.",
    replayLabel: "Troubleshoot another fault",
    nextLabel: "Continue: Inside Copper & Insulation",
    replayLessonLabel: "Replay lesson", // web copy, not Leo's
    guestNote: "A free account keeps your XP and streak.", // web copy, not Leo's
  },
];

/**
 * Leo's revision for Card 7 and every replay (2026-12-20, supersedes the partial-fix lines): neutral observable state
 * only while unsolved; a hint appears only when the learner presses Help, which marks the attempt assisted for the
 * rest of that attempt (resets and navigation included). Only a fresh unassisted solve earns unaided mastery.
 * Each hint may show only while its stated condition holds (isLoopClosed && push === 0, or push > 0 && a clip open).
 * With both faults still open (or the switch turned off) Help shows `hintBothOpen`, a general inspection cue that
 * names both rules and implies neither is fixed. Leo has not supplied that string; it is web copy awaiting his pass.
 */
export const UNAIDED_CHECK_COPY = {
  neutralInitial: "The fort lamp is dark, and charges inside the cutaway show zero steady drift.",
  neutralAfterChange: "The fort lamp is still dark. No steady drift appears in the copper cutaway yet.",
  hintLoopClosedNoPush: "Assisted hint: the loop is closed, so check whether the battery push is active.",
  hintPushOnGapOpen: "Assisted hint: the battery push is on, so check every clip around the loop for a gap.",
  // web copy, not Leo's: the general cue for both faults open (or the switch turned off); names neither as fixed.
  hintBothOpen:
    "Assisted hint: the lamp needs an active battery push and one unbroken loop. Check the push, the switch and every clip.",
  solvedUnaided:
    "The fort lamp is lit. You verified both rules unaided: an active battery push and one unbroken closed loop.",
  solvedAssisted: "The fort lamp is lit (assisted). Replay a fresh fault without hints to prove unaided mastery.",
  showHintLabel: "Show hint",
  replayUnaidedLabel: "Replay fresh fault (unaided)",
} as const;

/** The replay card that "Troubleshoot another fault" opens: the unaided rules with a freshly dealt fault. */
export const REPLAY_FAULT_COPY = {
  text: "Another fort lamp is dark. Check the whole bench and get it working.", // web copy, not Leo's
  prompt: "Restore the fort lamp.", // web copy, not Leo's
} as const;

export const LESSON_CHAPTER_LABEL = "Electronics · Chapter 1";

export const CHARACTER_NAMES: Record<Character, string> = {
  professor: "Professor Ohmie",
  student: "Student Ohmie",
};

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Every string a learner can read on a card, labelled by its D-1877 budget. */
export function lessonCopyBudgets(): Array<{ where: string; text: string; max: number }> {
  const rows: Array<{ where: string; text: string; max: number }> = [];
  for (const card of SWITCH_IT_ON_CARDS) {
    const at = (field: string) => `${card.id}.${field}`;
    switch (card.kind) {
      case "action":
        rows.push({ where: at("text"), text: card.text, max: 25 });
        rows.push({ where: at("prompt"), text: card.prompt, max: 8 });
        rows.push({ where: at("actionFeedback"), text: card.actionFeedback, max: 30 });
        if (card.engineering) rows.push({ where: at("engineering"), text: card.engineering, max: 30 });
        if (card.engineeringCarried) {
          rows.push({ where: at("engineeringCarried"), text: card.engineeringCarried, max: 30 });
        }
        if (card.nudge) {
          for (const [key, text] of Object.entries(card.nudge)) rows.push({ where: at(`nudge.${key}`), text, max: 25 });
        }
        if (typeof card.liveDone === "string") rows.push({ where: at("liveDone"), text: card.liveDone, max: 25 });
        else if (card.liveDone) {
          rows.push({ where: at("liveDoneHigh"), text: card.liveDone.high, max: 25 });
          rows.push({ where: at("liveDoneZero"), text: card.liveDone.zero, max: 25 });
        }
        break;
      case "predict":
        rows.push({ where: at("stem"), text: card.stem, max: 20 });
        rows.push({ where: at("lockedNote"), text: card.lockedNote, max: 8 });
        rows.push({ where: at("lockedRetry"), text: card.lockedRetry, max: 8 });
        rows.push({ where: at("badge.correct"), text: card.badge.correct, max: 3 });
        rows.push({ where: at("badge.retry"), text: card.badge.retry, max: 3 });
        card.options.forEach((option, index) => {
          rows.push({ where: at(`option${index}`), text: option.text, max: 6 });
          rows.push({ where: at(`feedback${index}`), text: option.feedback, max: 30 });
        });
        break;
      case "fault":
        rows.push({ where: at("text"), text: card.text, max: 25 });
        rows.push({ where: at("prompt"), text: card.prompt, max: 8 });
        for (const field of [
          "wrongBattery",
          "wrongSwitchOnly",
          "partialLoopClosedNoPush",
          "partialPushOnGapOpen",
          "success",
        ] as const) {
          const value = card[field];
          if (value) rows.push({ where: at(field), text: value, max: 30 });
        }
        break;
      case "recap":
        rows.push({ where: at("text"), text: card.text, max: 25 });
        rows.push({ where: at("upNext"), text: card.upNext, max: 25 });
        rows.push({ where: at("replayLabel"), text: card.replayLabel, max: 6 });
        rows.push({ where: at("nextLabel"), text: card.nextLabel, max: 6 });
        rows.push({ where: at("guestNote"), text: card.guestNote, max: 12 });
        break;
    }
  }
  for (const [field, value] of Object.entries(UNAIDED_CHECK_COPY)) {
    if (typeof value === "string") rows.push({ where: `unaided.${field}`, text: value, max: 30 });
  }
  rows.push({ where: "replay.text", text: REPLAY_FAULT_COPY.text, max: 25 });
  rows.push({ where: "replay.prompt", text: REPLAY_FAULT_COPY.prompt, max: 8 });
  return rows;
}

// ── Battery lamp candidate (Darren synthesis msg_228d83d61209, Neon Deck D + supplement msg_baa2e3c2aa00) ──────────
// The private candidate on /qa/instant-loop. The existing preview keeps the fort lamp opener above until Luigi signs
// off. Behavior is shared; only these words, the Card 1 lamp scene and the character roles differ.

export type InstantLoopVariant = "fort" | "lamp";

/** Deck D overrides by card id (exact Neon High strings). */
const LAMP_OVERRIDES: Record<string, Record<string, unknown>> = {
  // Card 1 blanket fort opening (Leo msg_7063c3c8b10f, Luigi's sequence): light the fort first, observe, and only
  // follow the cord into the on-screen model on Continue. No loop reveal on Card 1, visibly or accessibly.
  "switch-on": {
    character: "student",
    text: "Student Ohmie is trying to read inside a dark blanket fort. Flip the cord switch to light the fort lamp.",
    prompt: "Flip the fort lamp switch on.",
    // l1.c1.bridge: Professor Ohmie, after the light, inviting a prediction without spoiling Card 2.
    actionFeedback:
      "The lamp lit the same instant, though glow alone cannot prove what sits inside its cord. Predict what fills the cord before peeking inside.",
    // l1.c1.eng names electron drift throughout the loop, which answers Card 2's question before the cutaway. Collin
    // msg_94b031b1c52d: no premature reveal through Engineering detail, so it moves to Card 2 (engineeringCarried).
    engineering: null,
  },
  "inside-the-cord": {
    showCharacter: true,
    // The fort lamp's switch carries over as the learner left it (Luigi msg_1fa707d085f6: preserve switch state); the
    // off observation still has to happen on this card (goals.ts never seeds sawOff).
    setup: (current: BenchState) => ({ ...working(current.layout), switchClosed: current.switchClosed }),
    // l1.c2.text (Leo msg_27183045b3ec via Collin msg_6f121f3df5e8): the fort lamp traced into the bench model.
    text: "Here is the same lamp loop laid out with a cord cutaway. Switch it off, then on to test whether the copper starts empty.",
    prompt: "Switch the lamp off, then on.",
    actionFeedback:
      "The copper was never empty. Off, charges move randomly with no net drift. On, their shared drift in one direction is electric current.",
    nudgeOffObserved:
      "Even off, the copper stays packed with charges moving randomly, with no steady drift. Switch it back on.",
    // l1.c1.eng (Leo msg_4fed8ddd9755 via Collin msg_6759ecd42790): only here, after off then on, in Engineering depth.
    engineeringCarried:
      "Closing the switch sends an electric field along the wire at a large fraction of light speed, starting electron drift throughout the loop right away.",
  },
  "control-the-push": {
    text: "A push from the battery drives current. More push speeds up the shared drift and brightens the battery lamp.",
  },
  "three-meters": {
    stem: "A switch sits three meters from the battery bulb. Flip it on. When do the bulb's charges start drifting?",
  },
  "fault-unaided": {
    text: "A second battery lamp sits dark on the bench after Student Ohmie rewired it. Check the whole bench and get it working.",
    prompt: "Restore the second battery lamp.",
  },
  recap: {
    text: "You tested the empty-cord guess and fixed both dead lamps. Next puzzle: why copper carries current while plastic blocks it.",
  },
};

export function instantLoopCards(variant: InstantLoopVariant): readonly LessonCard[] {
  if (variant === "fort") return SWITCH_IT_ON_CARDS;
  return SWITCH_IT_ON_CARDS.map((card) => ({ ...card, ...(LAMP_OVERRIDES[card.id] ?? {}) }) as LessonCard);
}

export type UnaidedCheckCopy = { [K in keyof typeof UNAIDED_CHECK_COPY]: string };

/** l1.c7.* (Deck D) for the battery lamp candidate. */
export const LAMP_UNAIDED_CHECK_COPY: UnaidedCheckCopy = {
  ...UNAIDED_CHECK_COPY,
  neutralInitial: "The battery lamp is dark, and charges inside the cutaway show zero steady drift.",
  neutralAfterChange: "The battery lamp is still dark. No steady drift appears in the copper cutaway yet.",
  hintBothOpen:
    "Assisted hint: the lamp needs an active battery push and one unbroken loop. Check the push, the switch, and every clip.",
  solvedUnaided:
    "The battery lamp is lit. You verified both rules unaided: an active battery push and one unbroken closed loop.",
  solvedAssisted: "The battery lamp is lit (assisted). Replay a fresh fault without hints to prove unaided mastery.",
};

export const LAMP_REPLAY_FAULT_COPY: { text: string; prompt: string } = {
  text: "Another battery lamp is dark. Check the whole bench and get it working.",
  prompt: "Restore the battery lamp.",
};

/** l1.replay.* (supplement group 2): single-fault practice replays, dealt only after unaided mastery. */
export const PRACTICE_SOLVED_COPY = {
  gapUnaided:
    "The lamp is lit. Closing that open clip restored one unbroken loop so charges can drift around the circuit.",
  gapAssisted: "The lamp is lit (assisted). Try another practice fault without hints to test yourself unaided.",
  pushUnaided: "The lamp is lit. Raising the battery push drove steady charge drift around the already closed loop.",
  pushAssisted: "The lamp is lit (assisted). Try another practice fault without hints to test yourself unaided.",
} as const;

/** l1.c8.thisRun* / best* (supplement group 7): this run's result apart from the stored best. */
export const RECAP_RESULT_COPY = {
  thisRunUnaided: "This run: +30 XP · Unaided fault check passed",
  thisRunAssisted: "This run: +25 XP · Fault check passed with help",
  bestUnaided: "Best: +30 XP · Unaided",
  bestAssisted: "Best: +25 XP · With help",
} as const;

/** Bench words (Deck D2 and supplement groups 1, 3 and 5). */
export const BENCH_COPY = {
  electronLegend: "Blue minus dots are electrons drifting from − to +.",
  simCueTag: "Idealized lamp: glows whenever current flows.",
  fortAria: "Fort lamp circuit bench",
  fortSwitchAria: "Fort lamp switch",
  lampAria: "Battery lamp circuit bench",
  lampCordSwitchAria: "Battery lamp cord switch",
  lampSwitchAria: "Battery lamp switch",
} as const;

/** Card 1 and 2 opener and character words (supplement group 1, Deck D2, fort opener msg_7063c3c8b10f). */
export const OPENER_COPY = {
  // l1.c1.paneAria (Leo msg_4fed8ddd9755): the pane's name on Card 1; "Circuit bench" from Card 2 on.
  c1PaneAria: "Blanket fort lamp scene",
  paneAria: "Circuit bench",
  betUntested: "Untested",
  betHeld: "Held",
  betDidNotHold: "Didn't hold",
  sketchCaption: "Student Ohmie's guess",
  // l1.viewToggle.* (Lamp | Inside) are not used: Luigi's fort sequence (msg_4f5bbfcfc408) replaced the toggle.
  c2ReducedMotionOff: "Off: random motion, no net drift",
  railObserve: "Observe",
  railResult: "What you saw",
  // l1.c1.* fort opener (Leo msg_7063c3c8b10f; sceneAriaLit and liveRevealed corrected in msg_02a4495eb3de).
  c1SceneAriaOff:
    "Student Ohmie sits inside a dim blanket fort holding a book beside an unlit battery lamp with a cord switch.",
  c1SceneAriaLit: "The blanket fort lights up right away as the battery lamp glows, illuminating Student Ohmie's book.",
  // l1.c1.liveLit (Neon High msg_b4c8d0e9959c): the one effect line per light-on; aria-checked carries the switch state.
  c1LiveLit: "The fort lamp lights up right away, brightening Student Ohmie's book.",
  // l1.c1.statusPillLit: the visual pill (never a live region), as circuit.ts statusPill words it on Card 1.
  c1StatusPillLit: "Switch on · Lamp lit",
  c1StudentBet:
    "Student Ohmie guesses the cord started empty and charges raced from the battery to reach the bulb right away.",
} as const;
