// "Switch it on" bench model: one series loop of a battery with a variable push, a switch, a fort lamp and
// three insulated leads held on by six clips. Pure functions only, so the physics the lesson teaches is
// pinned by unit tests (circuit.test.ts) and the bench view never decides what the circuit does.
//
// Values are idealized on purpose and the bench says so: an ideal 3.0 V source scaled by the push,
// zero-ohm wires and clips, and a lamp held at 12 ohms (a real filament's resistance rises as it heats).

export const NOMINAL_SUPPLY_VOLTS = 3.0;
export const LAMP_OHMS = 12;
export const MAX_CURRENT_AMPS = NOMINAL_SUPPLY_VOLTS / LAMP_OHMS; // 0.25 A

/** The six clips, in loop order from the battery's + terminal (conventional current direction). */
export const CLIP_IDS = [
  "batteryPlus",
  "switchIn",
  "switchOut",
  "lampIn",
  "lampOut",
  "batteryMinus",
] as const;
export type ClipId = (typeof CLIP_IDS)[number];

/** The supply side runs from the battery's + terminal to the lamp; the return side runs past the lamp back to −. */
export const SUPPLY_SIDE_CLIPS: readonly ClipId[] = ["batteryPlus", "switchIn", "switchOut", "lampIn"];
export const RETURN_SIDE_CLIPS: readonly ClipId[] = ["lampOut", "batteryMinus"];

export function isReturnSideClip(id: ClipId): boolean {
  return RETURN_SIDE_CLIPS.includes(id);
}

export type BenchLayout = "a" | "b";

export interface BenchState {
  /** true = blade down on the contact (switch on). */
  switchClosed: boolean;
  /** Battery push, 0 to 1. */
  push: number;
  /** true = clipped onto its post. */
  clips: Record<ClipId, boolean>;
  /** "a": battery left, lamp right. "b": the second fort lamp, wired as a mirror image. */
  layout: BenchLayout;
}

export function allClipsOn(): Record<ClipId, boolean> {
  return {
    batteryPlus: true,
    switchIn: true,
    switchOut: true,
    lampIn: true,
    lampOut: true,
    batteryMinus: true,
  };
}

export function makeBenchState(
  partial: Partial<Omit<BenchState, "clips">> & { clips?: Partial<Record<ClipId, boolean>> } = {},
): BenchState {
  return {
    switchClosed: partial.switchClosed ?? false,
    push: clampPush(partial.push ?? 1),
    clips: { ...allClipsOn(), ...(partial.clips ?? {}) },
    layout: partial.layout ?? "a",
  };
}

export function clampPush(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Snap a push to the slider's 5% steps so readouts never show 0.37 of a step. */
export function snapPush(value: number): number {
  return clampPush(Math.round(clampPush(value) * 20) / 20);
}

// ── Loop continuity ─────────────────────────────────────────────────────────────

/** Every element of the loop in order from the + terminal; the lamp's filament is always intact on this bench. */
export type LoopElement = { kind: "clip"; id: ClipId } | { kind: "switch" };

export const LOOP_ORDER: readonly LoopElement[] = [
  { kind: "clip", id: "batteryPlus" },
  { kind: "clip", id: "switchIn" },
  { kind: "switch" },
  { kind: "clip", id: "switchOut" },
  { kind: "clip", id: "lampIn" },
  { kind: "clip", id: "lampOut" },
  { kind: "clip", id: "batteryMinus" },
];

function elementIsOpen(state: BenchState, element: LoopElement): boolean {
  return element.kind === "switch" ? !state.switchClosed : !state.clips[element.id];
}

/** All breaks in the loop, in order from the + terminal. */
export function openings(state: BenchState): LoopElement[] {
  return LOOP_ORDER.filter((element) => elementIsOpen(state, element));
}

export function openClips(state: BenchState): ClipId[] {
  return CLIP_IDS.filter((id) => !state.clips[id]);
}

/** A closed circuit: the switch is on and every clip is on its post. */
export function isLoopClosed(state: BenchState): boolean {
  return openings(state).length === 0;
}

/** The first break met walking the loop from the + terminal, or null when the loop is closed. */
export function firstBreakFromPlus(state: BenchState): LoopElement | null {
  return openings(state)[0] ?? null;
}

// ── Electrical readouts (idealized) ────────────────────────────────────────────────

export function supplyVolts(state: BenchState): number {
  return NOMINAL_SUPPLY_VOLTS * clampPush(state.push);
}

export function currentAmps(state: BenchState): number {
  return isLoopClosed(state) ? supplyVolts(state) / LAMP_OHMS : 0;
}

/**
 * Volts across the lamp's terminals. With no current the intact lamp drops nothing (V = I x R = 0), wherever the
 * gap is; the whole supply then sits across the gap instead.
 */
export function lampVolts(state: BenchState): number {
  return currentAmps(state) * LAMP_OHMS;
}

/** Resistance the source sees around the loop: the lamp when closed, unbounded when any gap is open. */
export function loopOhms(state: BenchState): number {
  return isLoopClosed(state) ? LAMP_OHMS : Number.POSITIVE_INFINITY;
}

export function lampWatts(state: BenchState): number {
  return lampVolts(state) * currentAmps(state);
}

/** Lamp glow 0..1. Proportional to current (the square root of power), so low push still reads as a dim glow. */
export function lampGlow(state: BenchState): number {
  return MAX_CURRENT_AMPS > 0 ? Math.min(1, currentAmps(state) / MAX_CURRENT_AMPS) : 0;
}

export function isLampLit(state: BenchState): boolean {
  return currentAmps(state) > 0;
}

/**
 * Shared drift 0..1 around the loop. It is the same everywhere in a series loop: zero with any gap or no push.
 * Random thermal motion never stops, so the view keeps the charges jostling whatever this returns.
 */
export function driftLevel(state: BenchState): number {
  return lampGlow(state);
}

export interface Readouts {
  supplyVolts: number;
  lampVolts: number;
  currentAmps: number;
  loopOhms: number;
  lampWatts: number;
}

export function readouts(state: BenchState): Readouts {
  return {
    supplyVolts: supplyVolts(state),
    lampVolts: lampVolts(state),
    currentAmps: currentAmps(state),
    loopOhms: loopOhms(state),
    lampWatts: lampWatts(state),
  };
}

/** Hundredths of a volt, so V = I x R holds on the panel at low push (0.15 V at 5%). */
export function formatVolts(volts: number): string {
  return `${volts.toFixed(2)} V`;
}

/** Tenths of a milliamp (12.5 mA at 5% push, 250.0 mA at full push). */
export function formatAmps(amps: number): string {
  return `${(amps * 1000).toFixed(1)} mA`;
}

export function formatOhms(ohms: number): string {
  return Number.isFinite(ohms) ? `${Math.round(ohms)} Ω` : "∞ Ω";
}

export function formatPushPercent(push: number): string {
  return `${Math.round(clampPush(push) * 100)}%`;
}

// ── Actions ─────────────────────────────────────────────────────────────────────

export type BenchAction =
  | { type: "setSwitch"; closed: boolean }
  | { type: "toggleSwitch" }
  | { type: "setClip"; id: ClipId; on: boolean }
  | { type: "toggleClip"; id: ClipId }
  | { type: "setPush"; push: number }
  | { type: "inspectBattery" };

export function applyBenchAction(state: BenchState, action: BenchAction): BenchState {
  switch (action.type) {
    case "setSwitch":
      return state.switchClosed === action.closed ? state : { ...state, switchClosed: action.closed };
    case "toggleSwitch":
      return { ...state, switchClosed: !state.switchClosed };
    case "setClip":
      return state.clips[action.id] === action.on
        ? state
        : { ...state, clips: { ...state.clips, [action.id]: action.on } };
    case "toggleClip":
      return { ...state, clips: { ...state.clips, [action.id]: !state.clips[action.id] } };
    case "setPush": {
      const push = snapPush(action.push);
      return push === state.push ? state : { ...state, push };
    }
    case "inspectBattery":
      return state;
    default:
      return state;
  }
}

// ── Faults ──────────────────────────────────────────────────────────────────────

/** Leo's replay pool (Card 8 "Troubleshoot another fault"). The switch is on in every variant. */
export type FaultVariant = "compound" | "openReturn" | "zeroPush";

export const FAULT_VARIANTS: readonly FaultVariant[] = ["compound", "openReturn", "zeroPush"];

export interface FaultSetup {
  variant: FaultVariant;
  layout: BenchLayout;
  /** The clip left off, for the variants that have one. */
  openClip: ClipId | null;
}

export function benchForFault(setup: FaultSetup): BenchState {
  const clips = allClipsOn();
  if (setup.openClip) clips[setup.openClip] = false;
  return makeBenchState({
    switchClosed: true,
    push: setup.variant === "openReturn" ? 1 : 0,
    clips,
    layout: setup.layout,
  });
}

/** Card 6: switch on, full push, the return wire unclipped right past the bulb. */
export const GUIDED_FAULT: FaultSetup = { variant: "openReturn", layout: "a", openClip: "lampOut" };

/** Card 7: the second fort lamp, mirrored, with zero push and the supply wire unclipped at the lamp. */
export const UNAIDED_FAULT: FaultSetup = { variant: "compound", layout: "b", openClip: "lampIn" };

/**
 * Deal a replay fault without hints. `random` returns [0, 1). Never repeats the previous variant, so pressing replay
 * always changes what is wrong.
 *
 * `mastery`: this replay can still earn unaided mastery (Fable IL-E1, Astra). Then it is always a compound fault
 * (zero push and a supply-side gap, the same two rules as Card 7) and never the exact setup dealt last, so a
 * one-move fix can never certify both rules.
 */
export function dealReplayFault(
  previous: FaultVariant | FaultSetup | null,
  random: () => number = Math.random,
  options: { mastery?: boolean } = {},
): FaultSetup {
  const pick = <T,>(items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
  const previousSetup = previous && typeof previous === "object" ? previous : null;
  const previousVariant = previousSetup ? previousSetup.variant : (previous as FaultVariant | null);
  if (options.mastery) {
    const setups: FaultSetup[] = [];
    for (const layout of ["a", "b"] as const) {
      for (const openClip of SUPPLY_SIDE_CLIPS) setups.push({ variant: "compound", layout, openClip });
    }
    const fresh = setups.filter(
      (setup) => !previousSetup || setup.layout !== previousSetup.layout || setup.openClip !== previousSetup.openClip,
    );
    return pick(fresh);
  }
  const pool = FAULT_VARIANTS.filter((variant) => variant !== previousVariant);
  const variant = pick(pool);
  const layout: BenchLayout = random() < 0.5 ? "a" : "b";
  const openClip =
    variant === "compound" ? pick(SUPPLY_SIDE_CLIPS) : variant === "openReturn" ? pick(RETURN_SIDE_CLIPS) : null;
  return { variant, layout, openClip };
}

/** Leo's restoration rule: a closed loop, the switch on and push above zero, so the lamp lights. */
export function isRestored(state: BenchState): boolean {
  return state.switchClosed && isLoopClosed(state) && state.push > 0;
}

/** Which half of a two-part fault is still unresolved, for Leo's partial-fix feedback. */
export type PartialFix = "loopClosedNoPush" | "pushOnGapOpen" | null;

export function partialFixState(state: BenchState): PartialFix {
  if (isRestored(state)) return null;
  const closed = isLoopClosed(state);
  if (closed && state.push === 0) return "loopClosedNoPush";
  if (!closed && state.push > 0 && openClips(state).length > 0) return "pushOnGapOpen";
  return null;
}

// ── Words the bench shows and announces ─────────────────────────────────────────────

export const CLIP_NAMES: Record<ClipId, string> = {
  batteryPlus: "Supply wire clip at battery +",
  switchIn: "Supply wire clip at switch",
  switchOut: "Lamp wire clip at switch",
  lampIn: "Lamp wire clip at lamp",
  lampOut: "Return wire clip at lamp",
  batteryMinus: "Return wire clip at battery −",
};

/**
 * The state pill. While teaching (`revealLoop`) it names the loop; during fault finding it reports only what a person
 * at the bench can see (switch and lamp), so it never says where, or whether, the loop is broken.
 */
export function statusPill(state: BenchState, revealLoop: boolean): string {
  const lit = isLampLit(state);
  if (!revealLoop) {
    return `Switch ${state.switchClosed ? "on" : "off"} · Lamp ${lit ? "lit" : "off"}`;
  }
  if (isLoopClosed(state)) {
    return lit ? "Loop closed · Lamp lit" : "Loop closed · No push · Lamp off";
  }
  return "Loop open · Lamp off";
}

/**
 * What changed, for the screen reader's polite live region. Observations only; no reasons during fault finding.
 * Volts are spoken only in Engineering depth (Leo, msg_73ce2c56acc4: Core never introduces V before Section 2).
 */
export function describeChange(
  before: BenchState,
  after: BenchState,
  action: BenchAction,
  options: { engineering?: boolean } = {},
): string {
  const lamp = isLampLit(after) ? "Lamp lit." : isLampLit(before) ? "Lamp went off." : "Lamp stays off.";
  switch (action.type) {
    case "setSwitch":
    case "toggleSwitch":
      return `Switch ${after.switchClosed ? "on" : "off"}. ${lamp}`;
    case "setClip":
    case "toggleClip": {
      const id = action.id;
      return `${CLIP_NAMES[id]} ${after.clips[id] ? "clipped on" : "unclipped"}. ${lamp}`;
    }
    case "setPush":
      return `Battery push ${formatPushPercent(after.push)}. ${lamp}`;
    case "inspectBattery":
      return options.engineering
        ? `Battery push ${formatPushPercent(after.push)}, ${formatVolts(supplyVolts(after))}.`
        : `Battery push ${formatPushPercent(after.push)}.`;
    default:
      return lamp;
  }
}
