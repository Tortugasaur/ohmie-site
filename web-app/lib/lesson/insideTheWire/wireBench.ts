// "Inside the wire" (Electronics lesson id 2) bench model: the Switch it on fort-lamp loop with virtual jumper wires
// whose ends may still wear their plastic jacket. A clip only conducts when it is on its post AND the jumper end it
// grips is stripped to bare copper. Coordinator rules (2026-12-20): virtual detached samples only. A jumper end can be
// stripped only while it is unclipped (detached on the tray); nothing is ever stripped, cut or repaired while
// connected, and there are no live tools, shock or safety claims. Pure functions, pinned by wireBench.test.ts.

import {
  CLIP_IDS,
  RETURN_SIDE_CLIPS,
  SUPPLY_SIDE_CLIPS,
  allClipsOn,
  clampPush,
  snapPush,
  type BenchLayout,
  type ClipId,
} from "../switchItOn/circuit";

export { CLIP_IDS, type ClipId };

export interface WireBenchState {
  switchClosed: boolean;
  push: number;
  /** true = clipped onto its post. */
  clips: Record<ClipId, boolean>;
  /** true = the jumper end at this clip is stripped to bare copper; false = the plastic jacket is still on. */
  stripped: Record<ClipId, boolean>;
  layout: BenchLayout;
}

export function allStripped(): Record<ClipId, boolean> {
  return allClipsOn();
}

export function makeWireBench(
  partial: Partial<Omit<WireBenchState, "clips" | "stripped">> & {
    clips?: Partial<Record<ClipId, boolean>>;
    stripped?: Partial<Record<ClipId, boolean>>;
  } = {},
): WireBenchState {
  return {
    switchClosed: partial.switchClosed ?? true,
    push: clampPush(partial.push ?? 1),
    clips: { ...allClipsOn(), ...(partial.clips ?? {}) },
    stripped: { ...allStripped(), ...(partial.stripped ?? {}) },
    layout: partial.layout ?? "a",
  };
}

/** A clip that is on its post but biting plastic: it looks connected and conducts nothing. */
export function bitesJacket(state: WireBenchState, id: ClipId): boolean {
  return state.clips[id] && !state.stripped[id];
}

/** A clip makes contact only when it is on AND grips bare copper. */
export function clipConducts(state: WireBenchState, id: ClipId): boolean {
  return state.clips[id] && state.stripped[id];
}

export function jacketBitten(state: WireBenchState): ClipId[] {
  return CLIP_IDS.filter((id) => bitesJacket(state, id));
}

export function openClipIds(state: WireBenchState): ClipId[] {
  return CLIP_IDS.filter((id) => !state.clips[id]);
}

export function isWireLoopClosed(state: WireBenchState): boolean {
  return state.switchClosed && CLIP_IDS.every((id) => clipConducts(state, id));
}

export function isWireLampLit(state: WireBenchState): boolean {
  return isWireLoopClosed(state) && state.push > 0;
}

export const isWireRestored = isWireLampLit;

/** Relative drift 0..1, shared everywhere in the loop (zero with any break or no push). */
export function wireDrift(state: WireBenchState): number {
  return isWireLampLit(state) ? clampPush(state.push) : 0;
}

/**
 * The Card 4 IN/OUT counter: electrons entering the lamp and leaving it over `seconds` at the bench's drift. The two
 * are always equal, which is the point of the card: the lamp never consumes electrons.
 */
export function inOutCount(state: WireBenchState, seconds: number, perSecondAtFullPush = 12): { in: number; out: number } {
  const n = Math.floor(Math.max(0, seconds) * perSecondAtFullPush * wireDrift(state));
  return { in: n, out: n };
}

// ── Actions ─────────────────────────────────────────────────────────────────────

export type WireAction =
  | { type: "toggleSwitch" }
  | { type: "setPush"; push: number }
  | { type: "inspectBattery" }
  | { type: "toggleClip"; id: ClipId }
  | { type: "inspectClip"; id: ClipId }
  | { type: "stripEnd"; id: ClipId };

export interface WireActionResult {
  state: WireBenchState;
  /** Set when the bench refused the action (stripping a connected end). */
  refused: "stripWhileConnected" | null;
}

export function applyWireAction(state: WireBenchState, action: WireAction): WireActionResult {
  switch (action.type) {
    case "toggleSwitch":
      return { state: { ...state, switchClosed: !state.switchClosed }, refused: null };
    case "setPush": {
      const push = snapPush(action.push);
      return { state: push === state.push ? state : { ...state, push }, refused: null };
    }
    case "toggleClip":
      return { state: { ...state, clips: { ...state.clips, [action.id]: !state.clips[action.id] } }, refused: null };
    case "stripEnd":
      // Only a detached end on the tray can be stripped. A clipped end has to come off first.
      if (state.clips[action.id]) return { state, refused: "stripWhileConnected" };
      if (state.stripped[action.id]) return { state, refused: null };
      return { state: { ...state, stripped: { ...state.stripped, [action.id]: true } }, refused: null };
    case "inspectBattery":
    case "inspectClip":
      return { state, refused: null };
    default:
      return { state, refused: null };
  }
}

// ── Card 1: the detached sample on the tray ─────────────────────────────────────────

export interface TraySample {
  /** Never part of the loop: the sample is a loose virtual wire on the tray. */
  connected: false;
  stripped: boolean;
}

export const TRAY_SAMPLE: TraySample = { connected: false, stripped: false };

export function stripTraySample(sample: TraySample): TraySample {
  return { ...sample, stripped: true };
}

// ── Card 2: one copper atom ───────────────────────────────────────────────────────────

export type ElectronShell = "inner" | "outer";

export interface AtomPulls {
  inner: boolean;
  outer: boolean;
}

/** What a pull does: inner electrons snap back to the atom, the single outer (4s) one is already free to wander. */
export function pullResult(shell: ElectronShell): "snapsBack" | "wanders" {
  return shell === "inner" ? "snapsBack" : "wanders";
}

/** Leo's prompt is "Pull an inner, then an outer electron": the outer pull only counts once an inner one was tried. */
export function recordPull(pulls: AtomPulls, shell: ElectronShell): AtomPulls {
  if (shell === "inner") return { ...pulls, inner: true };
  return pulls.inner ? { ...pulls, outer: true } : pulls;
}

export function atomGoalDone(pulls: AtomPulls): boolean {
  return pulls.inner && pulls.outer;
}

// ── Faults ──────────────────────────────────────────────────────────────────────

/** Fault kinds on the wire bench. The lesson uses the hidden jacket for its guided Card 6 fault. */
export type WireFaultVariant = "openPlusJacket" | "hiddenJacket" | "zeroPush";

export interface WireFaultSetup {
  variant: WireFaultVariant;
  layout: BenchLayout;
  /** Clip left off its post. */
  openClip: ClipId | null;
  /** Clip on its post but biting the unstripped jacket. */
  jacketClip: ClipId | null;
}

export function wireBenchForFault(setup: WireFaultSetup): WireBenchState {
  const clips = allClipsOn();
  const stripped = allStripped();
  if (setup.openClip) clips[setup.openClip] = false;
  if (setup.jacketClip) stripped[setup.jacketClip] = false;
  return {
    switchClosed: true,
    push: setup.variant === "zeroPush" ? 0 : 1,
    clips,
    stripped,
    layout: setup.layout,
  };
}

/** Card 6 (guided): battery full, switch on, return clips on bare copper, the supply clip at the lamp bites plastic. */
export const GUIDED_WIRE_FAULT: WireFaultSetup = {
  variant: "hiddenJacket",
  layout: "a",
  openClip: null,
  jacketClip: "lampIn",
};

/** The neutral state pill during fault finding: only what a person at the bench sees. */
export function wireStatusPill(state: WireBenchState): string {
  return `Switch ${state.switchClosed ? "on" : "off"} · Lamp ${isWireLampLit(state) ? "lit" : "off"}`;
}
