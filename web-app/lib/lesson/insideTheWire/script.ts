// "Inside the wire" (Electronics lesson id 2) desktop cards. Teaching copy is Lesson Leo's final spec for Collin item
// 564 (~/Developer/ohmie-decks/ch1-next2-desktop-specs.html, 2026-12-20), word for word. Strings marked
// `// web copy, not Leo's` fill gaps and need his pass. Caps (D-1877): teaching <= 25 words, explanations <= 30,
// prompts <= 8, stems <= 20, options <= 6. Pinned by script.test.ts.

// "Inside Copper & Insulation" (desktop Chapter 1 lesson 2, source Electronics id 2) teaching copy.
//
// Lesson Leo's revised Section 1 spec (2026-12-20, http://training-pc.tailf7435c.ts.net:8791/ch1-section1-reordered-specs.html)
// merges "Inside the wire" with the solid half of "Conductors & insulators": Cards 1, 2, 4 and 6 keep his Inside the
// wire copy word for word, Card 3 (+/- push/pull), Card 5 (five solid samples) and the recap are his new lines, and
// Card 7 reuses his two-layer classifier lines from the earlier Conductors & insulators spec (salt water and the wet
// cloth cut). Strings marked `// web copy, not Leo's` fill gaps and need his pass. Caps: D-1877.

import { MATERIALS, conducts, lampReading, probeReading, type ClassifierState } from "./materials";

export const INSIDE_THE_WIRE_LESSON_ID = 2;

export type WireCardId =
  | "strip-sample"
  | "copper-atoms"
  | "push-pull"
  | "predict-count"
  | "material-bay"
  | "fault-guided"
  | "classifier"
  | "recap";

export interface WireActionCardCopy {
  id: "strip-sample" | "copper-atoms" | "push-pull" | "material-bay";
  mode: "Explore";
  character: "professor";
  text: string;
  prompt: string;
  actionFeedback: string;
  engineering: string;
}

export const WIRE_ACTION_CARDS: readonly WireActionCardCopy[] = [
  {
    id: "strip-sample",
    mode: "Explore",
    character: "professor",
    text: "This virtual wire sample sits disconnected on the bench tray. Strip its plastic jacket to see what lies inside a wire.",
    prompt: "Strip the disconnected virtual wire sample.",
    actionFeedback:
      "Plastic forms an outer insulating sleeve around the wire. Underneath sits bare copper, packed with charges ready to drift in a circuit.",
    engineering:
      "Polymer or silicone jacketing provides high electrical resistance. Stripping a de-energized wire exposes annealed copper strands that form the conductive path.",
  },
  {
    id: "copper-atoms",
    mode: "Explore",
    character: "professor",
    text: "Zoom into bare copper. Its atoms sit locked in a grid, while tiny charged particles called electrons surround each atom in shells.",
    prompt: "Pull an inner, then an outer electron.",
    actionFeedback:
      "Inner electrons stay locked to each atom. Copper's outermost electron sits so loose that it already wanders freely between neighboring copper atoms.",
    engineering:
      "Copper has atomic number 29, with a single 4s valence electron. In solid copper, valence electrons delocalize into a conduction band across the crystal lattice.",
  },
  {
    id: "push-pull",
    mode: "Explore",
    character: "professor",
    text: "Charge comes in two kinds: positive (+) and negative (-). Test how like and opposite charges push or pull each other.",
    prompt: "Test minus-minus, then minus-plus charges.",
    actionFeedback:
      "Like charges push apart, and opposite charges pull together. A battery uses that push-pull to drive loose negative electrons around the copper loop.",
    // web copy, not Leo's (Darren's Card 3 depth notes: Coulomb, fixed Cu+ lattice vs drift toward +)
    engineering:
      "Coulomb's law: like charges repel and unlike charges attract. Positive copper ion cores stay fixed in the lattice while conduction electrons drift toward battery plus.",
  },
  {
    id: "material-bay",
    mode: "Explore",
    character: "professor",
    text: "Test all five solid virtual samples in the bay. Watch which ones light the lamp and inspect their zoomed atoms.",
    prompt: "Test all five samples in the bay.", // adapted from Leo's earlier "Test all six samples in the bay."
    actionFeedback:
      "Copper and aluminum are conductors with loose outer electrons. Rubber, glass, and dry wood are insulators whose atoms keep every electron bound in place.",
    // Leo's Engineering depth line from his earlier Conductors & insulators Card 1.
    engineering:
      "Metals have overlapping conduction bands with mobile electrons. Insulators like rubber have a large band gap, preventing steady electron drift under normal voltages.",
  },
];

export const WIRE_PREDICT = {
  id: "predict-count" as const,
  mode: "Predict" as const,
  stem: "The fort lamp glows for an hour. What happens to the number of electrons inside the copper wire?",
  options: [
    {
      text: "The bulb uses them up",
      correct: false,
      feedback:
        "A bulb turns electrical energy into light and heat, not electrons. Every electron that enters the bulb leaves through the return wire.",
    },
    {
      text: "The total stays the same",
      correct: true,
      feedback:
        "The total stays the same. For every electron entering one end of the copper wire, another leaves the other end. The lamp never consumes electrons.",
    },
    {
      text: "They jam inside the bulb",
      correct: false,
      feedback:
        "Electrons do not jam inside the bulb. Steady current means the same count enters one side and exits the other.",
    },
    {
      text: "Atoms turn into extra electrons",
      correct: false,
      feedback:
        "Copper atoms stay locked in place as copper. Only their loose outer electrons drift through the loop and keep cycling around.",
    },
  ],
  engineering:
    "By Kirchhoff's current law and charge conservation, steady current entering any branch equals current leaving. Loads dissipate electrical power, never net electron count.",
  counterLabels: { in: "Into the lamp", out: "Out of the lamp" }, // web copy, not Leo's
} as const;

export const WIRE_GUIDED_FAULT_COPY = {
  id: "fault-guided" as const,
  mode: "Diagnose" as const,
  character: "student" as const,
  text: "Student Ohmie clamped an unstripped virtual jumper wire into the battery lamp clip and says the wire is empty. Inspect it.",
  prompt: "Find and fix the connection.",
  wrongBattery: "The battery already has full push. Zoom into the lamp clip where the metal jaws bite the plastic jacket.",
  wrongReturnClip:
    "The return clip already grips bare copper. Check the other jumper end where plastic sits inside the clip.",
  success:
    "Fixed. Plastic blocked bare copper from touching the clip. Stripping the disconnected jumper end lets copper's loose electrons bridge into the loop.",
  /** Shown when the learner tries to strip a jumper end that is still clipped on. */
  stripRefused: "Unclip this jumper end first. Strip it only while it sits disconnected on the tray.", // web copy, not Leo's
};

/** Card 3 step labels and lines around Leo's copy. */
export const PUSH_PULL_COPY = {
  minusMinusLabel: "Push minus + minus", // Darren's keyboard pill label
  minusPlusLabel: "Pull minus + plus", // Darren's keyboard pill label
  pushApart: "Two minus charges push apart.", // web copy, not Leo's
  pullTogether: "A minus and a plus pull together.", // web copy, not Leo's
  nowPush: "Now switch the battery push on and watch the loose electrons.", // web copy, not Leo's
} as const;

/** Card 5 lines around Leo's copy. */
export const MATERIAL_BAY_COPY = {
  emptyBay: "Pick a sample from the tray to clip it into the bay.", // web copy, not Leo's
} as const;

export const CLASSIFIER_COPY = {
  id: "classifier" as const,
  mode: "Check" as const,
  character: "student" as const,
  text: "Student Ohmie built a simulated two-layer sample with rubber inside and foil outside. Assign materials so the core conducts and the jacket insulates.",
  prompt: "Assign core and jacket test materials.",
  readingsDarkConducting: "Test readings: the fort lamp is dark, and the outer test probe reads conducting.",
  readingsLitConducting: "Test readings: the fort lamp is lit, and the outer test probe reads conducting.",
  readingsDarkInsulated: "Test readings: the fort lamp is dark, and the outer test probe reads insulated.",
  hintJacketConducting:
    "Assisted hint: the inner core conducts now, so check whether the outer jacket material is an insulator.",
  hintCoreInsulating: "Assisted hint: the outer jacket insulates, so check whether the inner core material is a metal conductor.",
  hintZeroPush: "Assisted hint: both sample layers are classified right, so check the battery push slider.",
  hintGeneral:
    "Assisted hint: the core needs a metal conductor, the jacket needs an insulator, and the battery needs push. Check each.", // web copy, not Leo's
  solvedAssisted: "Both checks passed (assisted). Replay a fresh sample fault without hints to prove unaided mastery.",
  showHintLabel: "Show hint",
  replayUnaidedLabel: "Replay fresh sample (unaided)", // web copy, not Leo's
  replayHeading: "Classify another sample", // web copy, not Leo's
  replayText:
    "Student Ohmie built another simulated two-layer sample. Assign materials so the core conducts and the jacket insulates.", // web copy, not Leo's
  replayPrompt: "Assign core and jacket test materials.",
} as const;

/**
 * Leo's unaided solved line names "dry rubber outside"; any solid insulator passes as the jacket, so the line names the
 * jacket actually on the sample (rubber, glass or dry wood) and keeps the rest of his words.
 */
export function classifierSolvedUnaided(state: ClassifierState): string {
  const jacket = MATERIALS[state.jacket].name.toLowerCase();
  return `Both checks passed. Metal inside provides loose electrons for current, and ${jacket} outside binds its electrons tightly so the outer probe reads insulated.`;
}

/** The neutral readings line while unsolved: what the two instruments show, never what to change. */
export function classifierReadingsLine(state: ClassifierState): string {
  const lit = lampReading(state) === "bright";
  const conducting = probeReading(state) === "conducting";
  if (conducting) return lit ? CLASSIFIER_COPY.readingsLitConducting : CLASSIFIER_COPY.readingsDarkConducting;
  return CLASSIFIER_COPY.readingsDarkInsulated;
}

/**
 * The Help line (marks the attempt assisted). Each of Leo's hints claims something about the sample ("the inner core
 * conducts now", "the outer jacket insulates", "both sample layers are classified right"); a hint shows only while its
 * claims are true, otherwise the general cue does. Null once both checks pass.
 */
export function classifierHintFor(state: ClassifierState): string | null {
  const coreOk = conducts(state.core);
  const jacketOk = !conducts(state.jacket);
  if (coreOk && jacketOk && state.switchClosed && state.push > 0) return null;
  if (coreOk && jacketOk && state.push === 0) return CLASSIFIER_COPY.hintZeroPush;
  if (coreOk && !jacketOk) return CLASSIFIER_COPY.hintJacketConducting;
  if (!coreOk && jacketOk) return CLASSIFIER_COPY.hintCoreInsulating;
  return CLASSIFIER_COPY.hintGeneral;
}

export const WIRE_RECAP = {
  id: "recap" as const,
  mode: "Recap" as const,
  text: "You exposed copper's loose electrons, tested plus-minus push-pull, and classified conductors from insulators. Ready to wire a real LED beacon circuit.",
  upNextTitle: "Wire Your First Circuit",
  upNext:
    "Meet the breadboard's hidden strips and one-way LED, then wire your first glowing workbench circuit from scratch.",
  replayLabel: "Classify another sample", // web copy, not Leo's
  replayLessonLabel: "Replay the lesson", // web copy, not Leo's
  nextLabel: "Continue: Wire Your First Circuit",
} as const;

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Every learner-visible string with its D-1877 budget. */
export function wireCopyBudgets(): Array<{ where: string; text: string; max: number }> {
  const rows: Array<{ where: string; text: string; max: number }> = [];
  for (const card of WIRE_ACTION_CARDS) {
    rows.push({ where: `${card.id}.text`, text: card.text, max: 25 });
    rows.push({ where: `${card.id}.prompt`, text: card.prompt, max: 8 });
    rows.push({ where: `${card.id}.actionFeedback`, text: card.actionFeedback, max: 30 });
    rows.push({ where: `${card.id}.engineering`, text: card.engineering, max: 30 });
  }
  rows.push({ where: "predict.stem", text: WIRE_PREDICT.stem, max: 20 });
  rows.push({ where: "predict.engineering", text: WIRE_PREDICT.engineering, max: 30 });
  WIRE_PREDICT.options.forEach((option, i) => {
    rows.push({ where: `predict.option${i}`, text: option.text, max: 6 });
    rows.push({ where: `predict.feedback${i}`, text: option.feedback, max: 30 });
  });
  const g = WIRE_GUIDED_FAULT_COPY;
  rows.push({ where: "guided.text", text: g.text, max: 25 });
  rows.push({ where: "guided.prompt", text: g.prompt, max: 8 });
  for (const k of ["wrongBattery", "wrongReturnClip", "success", "stripRefused"] as const) {
    rows.push({ where: `guided.${k}`, text: g[k], max: 30 });
  }
  rows.push({ where: "pushPull.nowPush", text: PUSH_PULL_COPY.nowPush, max: 30 });
  rows.push({ where: "bay.emptyBay", text: MATERIAL_BAY_COPY.emptyBay, max: 30 });
  const c = CLASSIFIER_COPY;
  rows.push({ where: "classifier.text", text: c.text, max: 25 });
  rows.push({ where: "classifier.prompt", text: c.prompt, max: 8 });
  for (const k of [
    "readingsDarkConducting",
    "readingsLitConducting",
    "readingsDarkInsulated",
    "hintJacketConducting",
    "hintCoreInsulating",
    "hintZeroPush",
    "hintGeneral",
    "solvedAssisted",
  ] as const) {
    rows.push({ where: `classifier.${k}`, text: c[k], max: 30 });
  }
  for (const jacket of ["rubber", "glass", "dryWood"] as const) {
    rows.push({
      where: `classifier.solvedUnaided.${jacket}`,
      text: classifierSolvedUnaided({ core: "copperStrip", jacket, push: 1, switchClosed: true }),
      max: 30,
    });
  }
  rows.push({ where: "classifier.replayText", text: c.replayText, max: 25 });
  rows.push({ where: "classifier.replayPrompt", text: c.replayPrompt, max: 8 });
  rows.push({ where: "recap.text", text: WIRE_RECAP.text, max: 25 });
  rows.push({ where: "recap.upNext", text: WIRE_RECAP.upNext, max: 25 });
  rows.push({ where: "recap.replayLabel", text: WIRE_RECAP.replayLabel, max: 6 });
  return rows;
}
