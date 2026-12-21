// "Inside Copper & Insulation" (desktop Chapter 1 lesson 2, source Electronics id 2): the pieces that are new on top
// of the wire bench. Card 3's two-step +/- push/pull, Card 5's five-sample test bay, and Card 7's simulated two-layer
// classifier (inner core + outer jacket, graded only by the two live readouts). Leo's revised Section 1 spec and
// Darren's Part A item 2 (Collin msg_8ca01667fb58): solid virtual samples only (no salt water, no wet cloth, no
// balloon), simulated material probes, no live tools, cord repair, shock or safety claims. Pure, pinned by
// materials.test.ts.

import { allClipsOn, clampPush, snapPush, type BenchLayout, type BenchState, type ClipId } from "../switchItOn/circuit";

// ── Card 3: like and opposite charges ─────────────────────────────────────────────

export type ChargePairTest = "minusMinus" | "minusPlus";

export interface PushPullProgress {
  minusMinus: boolean;
  minusPlus: boolean;
}

export const NO_CHARGE_TESTS: PushPullProgress = { minusMinus: false, minusPlus: false };

/** Like charges push apart; a minus and a plus pull together. */
export function chargePairResult(test: ChargePairTest): "pushApart" | "pullTogether" {
  return test === "minusMinus" ? "pushApart" : "pullTogether";
}

export function recordChargeTest(progress: PushPullProgress, test: ChargePairTest): PushPullProgress {
  return progress[test] ? progress : { ...progress, [test]: true };
}

export function chargeTestsDone(progress: PushPullProgress): boolean {
  return progress.minusMinus && progress.minusPlus;
}

/** Card 3 is done once both pairs were tested and the battery push then drives a drift (step 3). */
export function pushPullGoalDone(progress: PushPullProgress, drift: number): boolean {
  return chargeTestsDone(progress) && drift > 0;
}

// ── Materials ───────────────────────────────────────────────────────────────────

export type MaterialId = "copperStrip" | "aluminumFoil" | "rubber" | "glass" | "dryWood";

export interface Material {
  id: MaterialId;
  name: string;
  /** Metals with loose outer electrons conduct; the insulators keep every electron bound. */
  conductor: boolean;
}

export const MATERIALS: Record<MaterialId, Material> = {
  copperStrip: { id: "copperStrip", name: "Copper strip", conductor: true },
  aluminumFoil: { id: "aluminumFoil", name: "Aluminum foil", conductor: true },
  rubber: { id: "rubber", name: "Rubber", conductor: false },
  glass: { id: "glass", name: "Glass", conductor: false },
  dryWood: { id: "dryWood", name: "Dry wood", conductor: false },
};

/** Tray order: the two metals, then the three insulators. Five solid samples only. */
export const MATERIAL_ORDER: readonly MaterialId[] = ["copperStrip", "aluminumFoil", "rubber", "glass", "dryWood"];

export function conducts(id: MaterialId): boolean {
  return MATERIALS[id].conductor;
}

// ── Card 5: the test bay ───────────────────────────────────────────────────────────

export interface BayState {
  /** The sample clipped between the bay's two jaws, or null while the bay is empty. */
  sample: MaterialId | null;
  /** Every sample tried so far, in the order first tried. */
  tested: MaterialId[];
}

export const EMPTY_BAY: BayState = { sample: null, tested: [] };

export function placeInBay(bay: BayState, id: MaterialId): BayState {
  if (bay.sample === id) return bay;
  return { sample: id, tested: bay.tested.includes(id) ? bay.tested : [...bay.tested, id] };
}

export function bayConducts(bay: BayState): boolean {
  return bay.sample !== null && conducts(bay.sample);
}

export function bayGoalDone(bay: BayState): boolean {
  return MATERIAL_ORDER.every((id) => bay.tested.includes(id));
}

// ── Card 7: the simulated two-layer classifier ─────────────────────────────────────

/** Leo's replay pool: A rubber core + foil jacket, B copper core + foil jacket, C glass core + rubber jacket at 0% push. */
export type ClassifierVariant = "A" | "B" | "C";

export const CLASSIFIER_VARIANTS: readonly ClassifierVariant[] = ["A", "B", "C"];

export interface ClassifierSetup {
  variant: ClassifierVariant;
  core: MaterialId;
  jacket: MaterialId;
  push: number;
  layout: BenchLayout;
}

const VARIANT_LAYERS: Record<ClassifierVariant, Omit<ClassifierSetup, "variant" | "layout">> = {
  A: { core: "rubber", jacket: "aluminumFoil", push: 1 },
  B: { core: "copperStrip", jacket: "aluminumFoil", push: 1 },
  C: { core: "glass", jacket: "rubber", push: 0 },
};

export function classifierSetup(variant: ClassifierVariant, layout: BenchLayout = "a"): ClassifierSetup {
  return { variant, layout, ...VARIANT_LAYERS[variant] };
}

/** Card 7 opens on Leo's variant A (his card text names it: rubber inside, foil outside). */
export const FIRST_CLASSIFIER: ClassifierSetup = classifierSetup("A", "b");

export interface ClassifierState {
  core: MaterialId;
  jacket: MaterialId;
  push: number;
  switchClosed: boolean;
}

export function classifierForSetup(setup: ClassifierSetup): ClassifierState {
  return { core: setup.core, jacket: setup.jacket, push: clampPush(setup.push), switchClosed: true };
}

export type ClassifierAction =
  | { type: "setCore"; id: MaterialId }
  | { type: "setJacket"; id: MaterialId }
  | { type: "setPush"; push: number }
  | { type: "toggleSwitch" };

export function applyClassifierAction(state: ClassifierState, action: ClassifierAction): ClassifierState {
  switch (action.type) {
    case "setCore":
      return state.core === action.id ? state : { ...state, core: action.id };
    case "setJacket":
      return state.jacket === action.id ? state : { ...state, jacket: action.id };
    case "setPush": {
      const push = snapPush(action.push);
      return push === state.push ? state : { ...state, push };
    }
    case "toggleSwitch":
      return { ...state, switchClosed: !state.switchClosed };
    default:
      return state;
  }
}

/** The fort lamp tests the inner core: bright only with a conducting core, the switch on and some battery push. */
export function lampReading(state: ClassifierState): "bright" | "dark" {
  return conducts(state.core) && state.switchClosed && state.push > 0 ? "bright" : "dark";
}

/** The outer test probe is a pure continuity check on the jacket surface, independent of the battery. */
export function probeReading(state: ClassifierState): "conducting" | "insulated" {
  return conducts(state.jacket) ? "conducting" : "insulated";
}

/** Graded by the two live outputs only: lamp bright and outer probe insulated. */
export function isClassifierSolved(state: ClassifierState): boolean {
  return lampReading(state) === "bright" && probeReading(state) === "insulated";
}

export function dealClassifierReplay(
  previous: ClassifierVariant | null,
  random: () => number = Math.random,
): ClassifierSetup {
  const pool = CLASSIFIER_VARIANTS.filter((item) => item !== previous);
  const variant = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const layout: BenchLayout = random() < 0.5 ? "a" : "b";
  return classifierSetup(variant, layout);
}

// ── What the fort-lamp drawing sees ──────────────────────────────────────────────────

/** The bay (Card 5) or the classifier core (Card 7) sits in the lamp's supply lead, at the lamp's supply clip. */
export const BAY_CLIP: ClipId = "lampIn";

/** CircuitBench's electrical view: every clip conducts except the bay's when its sample is missing or insulating. */
export function bayElectrical(input: {
  switchClosed: boolean;
  push: number;
  layout: BenchLayout;
  conducting: boolean;
}): BenchState {
  const clips = allClipsOn();
  clips[BAY_CLIP] = input.conducting;
  return { switchClosed: input.switchClosed, push: clampPush(input.push), clips, layout: input.layout };
}
