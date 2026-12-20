// "Inside the wire" desktop runner logic that is not drawing: per-card bench setups, the guided fault's wrong-action
// lines (each shown only while its claim about the bench is true), what a clip close-up shows, the aria-live line for
// every bench action, and the unaided attempt glue. Pure, pinned by wireLesson.test.ts.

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
import { WIRE_GUIDED_FAULT_COPY, WIRE_UNAIDED_COPY, type WireCardId } from "./script";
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
  type WireFaultSetup,
} from "./wireBench";

export const WIRE_CARD_ORDER: readonly WireCardId[] = [
  "strip-sample",
  "copper-atoms",
  "who-moves",
  "predict-count",
  "fault-guided",
  "fault-unaided",
  "recap",
];

/**
 * The bench each card opens on. Cards 1 to 3 start with the battery push at zero so Card 3's "Switch the push on" is
 * the learner's own move; Card 4 keeps the learner's push (or full push if it is off) so the lamp glows while counting.
 */
export function benchForCard(id: WireCardId, current: WireBenchState): WireBenchState {
  switch (id) {
    case "strip-sample":
    case "copper-atoms":
    case "who-moves":
      return makeWireBench({ push: 0 });
    case "predict-count":
      return makeWireBench({ push: current.push > 0 ? current.push : 1 });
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

// ── Card 6 and replays (unaided) ──────────────────────────────────────────────────

export type WireAttempt = FaultAttempt<WireFaultSetup>;

export function startWireAttempt(setup: WireFaultSetup, id: number): WireAttempt {
  return startAttempt(setup, id);
}

export function wireAttemptBench(attempt: WireAttempt): WireBenchState {
  return wireBenchForFault(attempt.setup);
}

export function noteWireChange(attempt: WireAttempt, after: WireBenchState): WireAttempt {
  return noteChange(attempt, isWireRestored(after));
}

export function wireSolvedLine(attempt: WireAttempt): string | null {
  if (!attempt.solved) return null;
  return attempt.solvedAssisted ? WIRE_UNAIDED_COPY.solvedAssisted : WIRE_UNAIDED_COPY.solvedUnaided;
}

export { hasUnaidedMastery };
