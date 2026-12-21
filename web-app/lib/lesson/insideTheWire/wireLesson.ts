// "Inside Copper & Insulation" desktop runner logic that is not drawing: per-card bench setups, the guided fault's
// wrong-action lines (each shown only while its claim about the bench is true), what a clip close-up shows, the
// aria-live line for every bench action, and the Card 7 classifier attempt glue. Pure, pinned by wireLesson.test.ts.

import {
  hasUnaidedMastery,
  noteChange,
  startAttempt,
  type FaultAttempt,
} from "../switchItOn/attempt";
import {
  CLIP_NAMES,
  RETURN_SIDE_CLIPS,
  formatPushPercent,
  type BenchState,
  type ClipId,
} from "../switchItOn/circuit";
import {
  MATERIALS,
  classifierForSetup,
  isClassifierSolved,
  lampReading,
  probeReading,
  type ClassifierAction,
  type ClassifierSetup,
  type ClassifierState,
} from "./materials";
import { CLASSIFIER_COPY, WIRE_GUIDED_FAULT_COPY, classifierSolvedUnaided, type WireCardId } from "./script";
import {
  GUIDED_WIRE_FAULT,
  clipConducts,
  isWireLampLit,
  isWireRestored,
  makeWireBench,
  wireBenchForFault,
  type WireAction,
  type WireActionResult,
  type WireBenchState,
} from "./wireBench";

export const WIRE_CARD_ORDER: readonly WireCardId[] = [
  "strip-sample",
  "copper-atoms",
  "push-pull",
  "predict-count",
  "material-bay",
  "fault-guided",
  "classifier",
  "recap",
];

/**
 * The bench each card opens on. Cards 1 to 3 start with the battery push at zero so Card 3's battery step is the
 * learner's own move; Card 4 keeps the learner's push (or full push if it is off) so the lamp glows while counting.
 * Card 5's bay runs at full push. Card 7 takes switch and push from the dealt classifier setup (see classifierBench).
 * The recap shows the working lit bench.
 */
export function benchForCard(id: WireCardId, current: WireBenchState): WireBenchState {
  switch (id) {
    case "strip-sample":
    case "copper-atoms":
    case "push-pull":
      return makeWireBench({ push: 0 });
    case "predict-count":
      return makeWireBench({ push: current.push > 0 ? current.push : 1 });
    case "material-bay":
    case "recap":
      return makeWireBench({ push: 1 });
    case "fault-guided":
      return wireBenchForFault(GUIDED_WIRE_FAULT);
    default:
      return current;
  }
}

/** What CircuitBench's electrical drawing (glow, drift, readouts, schematic) should see: a clip on plastic is open. */
export function electricalBench(state: WireBenchState): BenchState {
  const clips = { ...state.clips };
  for (const id of Object.keys(clips) as ClipId[]) clips[id] = clipConducts(state, id);
  return { switchClosed: state.switchClosed, push: state.push, clips, layout: state.layout };
}

/** Jumper ends still wearing their jacket, for drawing. */
export function jacketedEnds(state: WireBenchState): Record<ClipId, boolean> {
  const out = {} as Record<ClipId, boolean>;
  for (const id of Object.keys(state.stripped) as ClipId[]) out[id] = !state.stripped[id];
  return out;
}

// ── Card 5 (guided) ───────────────────────────────────────────────────────────────

export type GuidedWireWrong = "battery" | "returnClip";

/**
 * Leo's two wrong-action lines for the guided fault. "The battery already has full push" is shown only when it did;
 * "The return clip already grips bare copper" only when the return clip touched really did.
 */
export function guidedWireWrong(before: WireBenchState, action: WireAction): GuidedWireWrong | null {
  if (isWireRestored(before)) return null;
  if ((action.type === "inspectBattery" || action.type === "setPush") && before.push === 1) return "battery";
  if (
    (action.type === "inspectClip" || action.type === "toggleClip") &&
    RETURN_SIDE_CLIPS.includes(action.id) &&
    clipConducts(before, action.id)
  ) {
    return "returnClip";
  }
  return null;
}

export function guidedWrongLine(kind: GuidedWireWrong | null): string | null {
  if (kind === "battery") return WIRE_GUIDED_FAULT_COPY.wrongBattery;
  if (kind === "returnClip") return WIRE_GUIDED_FAULT_COPY.wrongReturnClip;
  return null;
}

// ── Clip close-up and live lines ───────────────────────────────────────────────────

/** Short clip names for the close-up caption (the full CLIP_NAMES go to screen readers). */
export const CLIP_SHORT_NAMES: Record<ClipId, string> = {
  batteryPlus: "Battery + clip",
  switchIn: "Switch clip, battery side",
  switchOut: "Switch clip, lamp side",
  lampIn: "Lamp clip, supply side",
  lampOut: "Lamp clip, return side",
  batteryMinus: "Battery − clip",
};

/** What the close-up shows: where the clip is and what its jaws (or the loose end) are made of. Never why it matters. */
export function clipEndObservation(state: WireBenchState, id: ClipId): string {
  const end = state.stripped[id] ? "bare copper" : "the plastic jacket";
  return state.clips[id]
    ? `On its post. The jaws grip ${end}.` // web copy, not Leo's
    : `Off its post, on the tray. The jumper end shows ${end}.`; // web copy, not Leo's
}

export const STRIP_ALREADY_BARE = "This jumper end is already bare copper."; // web copy, not Leo's

function lampLine(before: WireBenchState, after: WireBenchState): string {
  if (isWireLampLit(after)) return "Lamp lit.";
  return isWireLampLit(before) ? "Lamp went off." : "Lamp stays off.";
}

/** The aria-live line for one bench action. Describes what changed, never which fault remains. */
export function describeWireChange(before: WireBenchState, result: WireActionResult, action: WireAction): string {
  const after = result.state;
  switch (action.type) {
    case "toggleSwitch":
      return `Switch ${after.switchClosed ? "on" : "off"}. ${lampLine(before, after)}`;
    case "setPush":
      return `Battery push ${formatPushPercent(after.push)}. ${lampLine(before, after)}`;
    case "inspectBattery":
      return `Battery push ${formatPushPercent(after.push)}.`;
    case "inspectClip":
      return `${CLIP_NAMES[action.id]}. ${clipEndObservation(after, action.id)}`;
    case "toggleClip":
      return `${CLIP_NAMES[action.id]} ${after.clips[action.id] ? "clipped on" : "unclipped"}. ${lampLine(before, after)}`;
    case "stripEnd":
      if (result.refused === "stripWhileConnected") return WIRE_GUIDED_FAULT_COPY.stripRefused;
      if (before.stripped[action.id]) return STRIP_ALREADY_BARE;
      return `Jumper end stripped to bare copper. ${lampLine(before, after)}`; // web copy, not Leo's
    default:
      return lampLine(before, after);
  }
}

// ── Card 7 and replays (unaided classifier) ────────────────────────────────────────

export type ClassifierAttempt = FaultAttempt<ClassifierSetup>;

export function startClassifierAttempt(setup: ClassifierSetup, id: number): ClassifierAttempt {
  return startAttempt(setup, id);
}

/** The sample a (re)started attempt shows: exactly as dealt. */
export function classifierAttemptState(attempt: ClassifierAttempt): ClassifierState {
  return classifierForSetup(attempt.setup);
}

/** The fort-lamp hardware for Card 7: the dealt layout, the classifier's switch and push, every clip on bare copper. */
export function classifierBench(setup: ClassifierSetup, state: ClassifierState): WireBenchState {
  return makeWireBench({ switchClosed: state.switchClosed, push: state.push, layout: setup.layout });
}

export function noteClassifierChange(attempt: ClassifierAttempt, after: ClassifierState): ClassifierAttempt {
  return noteChange(attempt, isClassifierSolved(after));
}

export function classifierSolvedLine(attempt: ClassifierAttempt, state: ClassifierState): string | null {
  if (!attempt.solved) return null;
  return attempt.solvedAssisted ? CLASSIFIER_COPY.solvedAssisted : classifierSolvedUnaided(state);
}

/** The neutral state pill while classifying: the two instrument readings, nothing else. */
export function classifierStatusPill(state: ClassifierState): string {
  return `Fort lamp ${lampReading(state) === "bright" ? "bright" : "dark"} · Outer probe ${probeReading(state)}`;
}

/** The aria-live line for one classifier change: what moved and what the two instruments now read. */
export function describeClassifierChange(before: ClassifierState, after: ClassifierState, action: ClassifierAction): string {
  const readings = `Fort lamp ${lampReading(after)}. Outer test probe ${probeReading(after)}.`;
  switch (action.type) {
    case "setCore":
      return before.core === after.core
        ? `Inner core is already ${MATERIALS[after.core].name}.`
        : `Inner core: ${MATERIALS[after.core].name}. ${readings}`;
    case "setJacket":
      return before.jacket === after.jacket
        ? `Outer jacket is already ${MATERIALS[after.jacket].name}.`
        : `Outer jacket: ${MATERIALS[after.jacket].name}. ${readings}`;
    case "setPush":
      return `Battery push ${formatPushPercent(after.push)}. ${readings}`;
    case "toggleSwitch":
      return `Switch ${after.switchClosed ? "on" : "off"}. ${readings}`;
    default:
      return readings;
  }
}

export { hasUnaidedMastery };
