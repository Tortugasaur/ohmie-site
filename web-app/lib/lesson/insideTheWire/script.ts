// "Inside the wire" (Electronics lesson id 2) desktop cards. Teaching copy is Lesson Leo's final spec for Collin item
// 564 (~/Developer/ohmie-decks/ch1-next2-desktop-specs.html, 2026-12-20), word for word. Strings marked
// `// web copy, not Leo's` fill gaps and need his pass. Caps (D-1877): teaching <= 25 words, explanations <= 30,
// prompts <= 8, stems <= 20, options <= 6. Pinned by script.test.ts.

import { RETURN_SIDE_CLIPS, SUPPLY_SIDE_CLIPS } from "../switchItOn/circuit";
import {
  clipConducts,
  isWireLoopClosed,
  isWireRestored,
  jacketBitten,
  openClipIds,
  type WireBenchState,
} from "./wireBench";

export const INSIDE_THE_WIRE_LESSON_ID = 2;

export type WireCardId =
  | "strip-sample"
  | "copper-atoms"
  | "who-moves"
  | "predict-count"
  | "fault-guided"
  | "fault-unaided"
  | "recap";

export interface WireActionCardCopy {
  id: Exclude<WireCardId, "predict-count" | "fault-guided" | "fault-unaided" | "recap">;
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
    id: "who-moves",
    mode: "Explore",
    character: "professor",
    text: "Turn the battery push on and watch the copper grid. Every loose electron carries a minus charge, shown by its minus sign.",
    prompt: "Switch the push on. Watch who drifts.",
    actionFeedback:
      "Only the loose outer electrons drift along the wire. Copper atoms stay locked in their grid, vibrating in place without traveling toward the bulb.",
    engineering:
      "Positive copper ion cores vibrate thermally around fixed lattice sites. Under an electric field, conduction electrons acquire a slow net drift opposite the field.",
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

export const WIRE_UNAIDED_COPY = {
  id: "fault-unaided" as const,
  mode: "Check" as const,
  character: "student" as const,
  text: "Student Ohmie wired a second battery fort lamp with virtual jumpers and it stays dark. Check the bench and restore it.",
  prompt: "Restore the second fort lamp.",
  neutralInitial: "The fort lamp is dark, and the copper cutaway shows zero steady electron drift.",
  neutralAfterChange: "The fort lamp is still dark. Steady electron drift in the copper remains zero.",
  hintGapOpen:
    "Assisted hint: bare copper meets the return clip now, so inspect the rest of the loop for an open gap.",
  hintJacketClamped:
    "Assisted hint: the supply clip is closed, so inspect whether another clip bites onto plastic instead of bare copper.",
  hintZeroPush: "Assisted hint: bare copper meets every clip around a closed loop, so check the battery push slider.",
  // web copy, not Leo's: any unsolved state the three condition-bound hints do not describe truthfully.
  hintGeneral:
    "Assisted hint: the lamp needs bare copper in every clip, one closed loop and an active battery push. Check each.",
  solvedUnaided:
    "The fort lamp is lit. You restored bare copper contact and closed-loop current unaided so copper's loose outer electrons drift under push.",
  solvedAssisted: "The fort lamp is lit (assisted). Replay a fresh fault without hints to prove unaided mastery.",
  showHintLabel: "Show hint",
  replayUnaidedLabel: "Replay fresh fault (unaided)",
  replayText: "Another fort lamp with virtual jumpers is dark. Check the bench and restore it.", // web copy, not Leo's
  replayPrompt: "Restore the fort lamp.", // web copy, not Leo's
} as const;

export const WIRE_RECAP = {
  id: "recap" as const,
  mode: "Recap" as const,
  text: "You stripped a disconnected wire sample, saw only loose outer electrons drift, and fixed two jumper faults. Copper conducts while plastic blocks.",
  upNextTitle: "Conductors & insulators",
  upNext: "Test six bench materials, including aluminum, glass, and salt water, to see which ones light the fort lamp and why.",
  replayLabel: "Troubleshoot another fault",
  nextLabel: "Continue: Conductors & insulators",
} as const;

/**
 * The Help line for an unaided wire fault. Each of Leo's hints makes claims about the bench ("bare copper meets the
 * return clip now", "the supply clip is closed", "bare copper meets every clip around a closed loop"); a hint shows
 * only while every claim it makes is true, otherwise the general cue does. Null once the lamp is restored.
 */
export function wireHintFor(state: WireBenchState): string | null {
  if (isWireRestored(state)) return null;
  const open = openClipIds(state);
  const bitten = jacketBitten(state);
  if (isWireLoopClosed(state) && state.push === 0) return WIRE_UNAIDED_COPY.hintZeroPush;
  const returnOnCopper = RETURN_SIDE_CLIPS.every((id) => clipConducts(state, id));
  if (returnOnCopper && open.length > 0 && bitten.length === 0 && state.push > 0) return WIRE_UNAIDED_COPY.hintGapOpen;
  const supplyClosed = SUPPLY_SIDE_CLIPS.every((id) => state.clips[id]);
  if (supplyClosed && open.length === 0 && bitten.length > 0 && state.switchClosed) return WIRE_UNAIDED_COPY.hintJacketClamped;
  return WIRE_UNAIDED_COPY.hintGeneral;
}

export function wireNeutralLine(touched: boolean): string {
  return touched ? WIRE_UNAIDED_COPY.neutralAfterChange : WIRE_UNAIDED_COPY.neutralInitial;
}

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
  const u = WIRE_UNAIDED_COPY;
  rows.push({ where: "unaided.text", text: u.text, max: 25 });
  rows.push({ where: "unaided.prompt", text: u.prompt, max: 8 });
  for (const k of [
    "neutralInitial",
    "neutralAfterChange",
    "hintGapOpen",
    "hintJacketClamped",
    "hintZeroPush",
    "hintGeneral",
    "solvedUnaided",
    "solvedAssisted",
  ] as const) {
    rows.push({ where: `unaided.${k}`, text: u[k], max: 30 });
  }
  rows.push({ where: "unaided.replayText", text: u.replayText, max: 25 });
  rows.push({ where: "unaided.replayPrompt", text: u.replayPrompt, max: 8 });
  rows.push({ where: "recap.text", text: WIRE_RECAP.text, max: 25 });
  rows.push({ where: "recap.upNext", text: WIRE_RECAP.upNext, max: 25 });
  rows.push({ where: "recap.replayLabel", text: WIRE_RECAP.replayLabel, max: 6 });
  return rows;
}
