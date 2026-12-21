// Instant Loop v4 (item 564, Luigi approval Dec 21): the circuit model behind Cards 1-8.
//
// Cards 1-2 are the all-in-one fort lamp: two 1.5 V AA cells in series sealed in the base, + to bulb to base switch
// to −, the switch blade the only gap. Cards 3-8 are the bench version of the same series loop with the AA cells
// swapped for an adjustable 0 to 3 V supply (Card 4: fixed 3.00 V) and six clips, in loop order from supply +:
//   supply + ─(1 supplyPlus)─ wire ─(2 lampIn)─ bulb ─(3 lampOut)─ wire ─(4 switchBulb)─ switch
//   ─(5 switchSupply)─ wire ─(6 supplyMinus)─ supply −
// Plus side = clips 1-2 (supply + to bulb); minus side = clips 3-6 (bulb to supply −), the switch on the minus side.
// Idealized: lamp 12 ohm, I = V / R, the lamp glows whenever current flows (l1.c3.simCaveat). Pure, pinned by tests.

import { IL } from "./contract";

export const FULL_VOLTS = 3.0;
export const LAMP_OHMS = 12;
export const SUPPLY_STEP = 5;
export const HIGH_PCT = 90;

export const CLIP_IDS = ["supplyPlus", "lampIn", "lampOut", "switchBulb", "switchSupply", "supplyMinus"] as const;
export type ClipId = (typeof CLIP_IDS)[number];

export const PLUS_SIDE: readonly ClipId[] = ["supplyPlus", "lampIn"];
export const MINUS_SIDE: readonly ClipId[] = ["lampOut", "switchBulb", "switchSupply", "supplyMinus"];

export function isPlusSide(id: ClipId): boolean {
  return PLUS_SIDE.includes(id);
}

export const CLIP_NAMES: Record<ClipId, string> = {
  supplyPlus: IL["l1.bench.clip.supplyPlus"],
  lampIn: IL["l1.bench.clip.lampIn"],
  lampOut: IL["l1.bench.clip.lampOut"],
  switchBulb: IL["l1.bench.clip.switchBulb"],
  switchSupply: IL["l1.bench.clip.switchSupply"],
  supplyMinus: IL["l1.bench.clip.supplyMinus"],
};

export interface Bench {
  switchClosed: boolean;
  /** Supply setting in percent, 0..100 in 5% steps. Cards 1-2 (AA cells) and Card 4 (fixed) sit at 100. */
  pct: number;
  clips: Record<ClipId, boolean>;
}

export function allClips(on = true): Record<ClipId, boolean> {
  return Object.fromEntries(CLIP_IDS.map((id) => [id, on])) as Record<ClipId, boolean>;
}

export function makeBench(partial: Partial<Bench> = {}): Bench {
  return { switchClosed: false, pct: 100, clips: allClips(), ...partial };
}

export function snapPct(value: number): number {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return Math.round(clamped / SUPPLY_STEP) * SUPPLY_STEP;
}

export function openClips(bench: Bench): ClipId[] {
  return CLIP_IDS.filter((id) => !bench.clips[id]);
}

export function isLoopClosed(bench: Bench): boolean {
  return bench.switchClosed && openClips(bench).length === 0;
}

export function volts(bench: Bench): number {
  return (FULL_VOLTS * bench.pct) / 100;
}

export function currentAmps(bench: Bench): number {
  return isLoopClosed(bench) ? volts(bench) / LAMP_OHMS : 0;
}

/** 0..1: share of full current. Drives drift speed and glow. */
export function driftLevel(bench: Bench): number {
  return isLoopClosed(bench) ? bench.pct / 100 : 0;
}

/** Drawn lamp brightness 0..1: monotonic in the supply setting with no floor (5% is dimmer than 30%); any current at
 * all still shows the lit glass and halo as the low-current cue. */
export function lampGlow(bench: Bench): number {
  return driftLevel(bench);
}

export function isLit(bench: Bench): boolean {
  return driftLevel(bench) > 0;
}

/** Restored: switch on, one unbroken loop and supply voltage above 0%. */
export function isRestored(bench: Bench): boolean {
  return isLit(bench);
}

// ── Words ─────────────────────────────────────────────────────────────────────

export function fmtV(bench: Pick<Bench, "pct">): string {
  return ((FULL_VOLTS * bench.pct) / 100).toFixed(2);
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

/** l1.bench.supplyReadoutVisual: "50% (1.50 V)". */
export function readoutVisual(bench: Pick<Bench, "pct">): string {
  return fill(IL["l1.bench.supplyReadoutVisual"], { pct: String(bench.pct), V: fmtV(bench) });
}

/** l1.c3.sliderValueText: "50 percent, 1.50 volts". */
export function sliderValueText(bench: Pick<Bench, "pct">): string {
  return fill(IL["l1.c3.sliderValueText"], { pct: String(bench.pct), V: fmtV(bench) });
}

export function readoutAria(bench: Pick<Bench, "pct">): string {
  return fill(IL["l1.bench.supplyReadoutAria"], { pct: String(bench.pct), V: fmtV(bench) });
}

export function readoutLive(bench: Pick<Bench, "pct">): string {
  return fill(IL["l1.bench.supplyReadoutLive"], { pct: String(bench.pct), V: fmtV(bench) });
}

export function clipStateLine(id: ClipId, on: boolean): string {
  return fill(on ? IL["l1.bench.clip.stateClipped"] : IL["l1.bench.clip.stateUnclipped"], { name: CLIP_NAMES[id] });
}

/** l1.c3.statusPill: "Switch on · 50% (1.50 V)". */
export function supplyPill(bench: Bench): string {
  return fill(IL["l1.c3.statusPill"], {
    state: bench.switchClosed ? IL["l1.c3.stateOn"] : IL["l1.c3.stateOff"],
    pct: String(bench.pct),
    V: fmtV(bench),
  });
}

/**
 * The bench status pill, which reports only what a person at the bench sees (never where a loop is broken):
 * lamp lit or switch off use the Card 1 pills; Card 5's single open clip uses its own pill; any other dark state reads
 * the switch and supply setting (l1.c3.statusPill).
 */
export function benchPill(bench: Bench, options: { card5?: boolean; card5Relit?: boolean } = {}): string {
  if (!bench.switchClosed) return IL["l1.c1.statusPillOff"];
  if (isLit(bench)) return options.card5 && options.card5Relit ? IL["l1.c5.statusPillRelit"] : IL["l1.c1.statusPillLit"];
  // Card 5 with one or more open clips and power up: the lamp is dark because a clip is open (Darren P2-4: two gaps
  // used to fall back to the supply pill).
  if (options.card5 && openClips(bench).length >= 1 && bench.pct > 0) return IL["l1.c5.statusPillOpen"];
  return supplyPill(bench);
}

// ── Actions ───────────────────────────────────────────────────────────────────

export type BenchAction =
  | { type: "toggleSwitch" }
  | { type: "setPct"; pct: number }
  /** Relative supply step (arrow keys, Page keys, the − and + buttons): applied to the latest setting, so two steps in
   * one tick both count (Neon polish 2). */
  | { type: "stepPct"; delta: number }
  | { type: "toggleClip"; id: ClipId }
  | { type: "checkSupply" };

export function applyAction(bench: Bench, action: BenchAction): Bench {
  switch (action.type) {
    case "toggleSwitch":
      return { ...bench, switchClosed: !bench.switchClosed };
    case "setPct": {
      const pct = snapPct(action.pct);
      return pct === bench.pct ? bench : { ...bench, pct };
    }
    case "stepPct": {
      const pct = snapPct(bench.pct + action.delta);
      return pct === bench.pct ? bench : { ...bench, pct };
    }
    case "toggleClip":
      return { ...bench, clips: { ...bench.clips, [action.id]: !bench.clips[action.id] } };
    case "checkSupply":
      return bench;
    default:
      return bench;
  }
}

// ── Faults (Cards 6-8) ─────────────────────────────────────────────────────────

/** compound: supply at 0% and one clip open (both rules); openGap: one clip open; zeroSupply: supply at 0%. */
export type FaultVariant = "compound" | "openGap" | "zeroSupply";
export const FAULT_VARIANTS: readonly FaultVariant[] = ["compound", "openGap", "zeroSupply"];

export interface FaultSetup {
  variant: FaultVariant;
  openClip: ClipId | null;
  /**
   * A compound setup dealt again after all six compound clips already appeared this session (Leo r2 supplement): it is
   * practice, keeps the earlier score and can never certify unaided mastery, whatever the learner does.
   */
  practiceOnly?: boolean;
}

export function benchForFault(setup: FaultSetup): Bench {
  const clips = allClips();
  if (setup.openClip) clips[setup.openClip] = false;
  return makeBench({ switchClosed: true, pct: setup.variant === "openGap" ? 100 : 0, clips });
}

/** Card 6 (l1.c6.success): the minus-side return wire unclipped at the bulb return end, full supply, switch on. */
export const GUIDED_FAULT: FaultSetup = { variant: "openGap", openClip: "lampOut" };

/** Card 7: the second bench lamp, rewired: supply at 0% and the plus-side clip at the bulb supply end open. */
export const CHECK_FAULT: FaultSetup = { variant: "compound", openClip: "lampIn" };

/**
 * Deal a replay fault. While unaided mastery is still open every deal is compound (both rules, like Card 7) and never
 * the setup dealt last. After mastery, practice deals never repeat the previous variant. `random` returns [0, 1).
 */
export function dealFault(
  previous: FaultSetup | null,
  random: () => number = Math.random,
  options: { mastery?: boolean; avoid?: readonly ClipId[] } = {},
): FaultSetup {
  const pick = <T,>(items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
  if (options.mastery) {
    const last = previous?.variant === "compound" ? previous.openClip : null;
    const unseen = CLIP_IDS.filter((id) => id !== last && !(options.avoid ?? []).includes(id));
    return { variant: "compound", openClip: pick(unseen.length > 0 ? unseen : CLIP_IDS.filter((id) => id !== last)) };
  }
  const variant = pick(FAULT_VARIANTS.filter((v) => v !== previous?.variant));
  return { variant, openClip: variant === "zeroSupply" ? null : pick(CLIP_IDS) };
}

/**
 * Card 7's fault for this run: CHECK_FAULT the first time; after any compound clip was dealt this session (Card 7 or a
 * replay), a compound fault on a clip not dealt yet, so a remembered repair is never credited as a fresh unaided check.
 */
export function checkFaultFor(dealt: readonly ClipId[], random: () => number = Math.random): FaultSetup {
  if (dealt.length === 0) return CHECK_FAULT;
  return markPractice(dealFault(null, random, { mastery: true, avoid: dealt }), dealt, false);
}

/** Compound clips not yet dealt this session (Card 7 and every replay, across Replay from start). */
export function unseenCompound(dealt: readonly (ClipId | null)[]): ClipId[] {
  return CLIP_IDS.filter((id) => !dealt.includes(id));
}

/**
 * Mark a freshly dealt setup practice-only when it repeats a compound clip already dealt this session while unaided
 * mastery is still open (Leo r2: the pool of six is exhausted, so a remembered repair must never count as fresh).
 * `dealt` is the session list before this deal.
 */
export function markPractice(setup: FaultSetup, dealt: readonly (ClipId | null)[], mastery: boolean): FaultSetup {
  const repeat = setup.variant === "compound" && setup.openClip !== null && dealt.includes(setup.openClip);
  return repeat && !mastery ? { ...setup, practiceOnly: true } : setup;
}

/** Only a compound fault tests both rules, so only it can certify unaided mastery. */
export function isMasteryCheck(setup: FaultSetup): boolean {
  return setup.variant === "compound" && !setup.practiceOnly;
}
