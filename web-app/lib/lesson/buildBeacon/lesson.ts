// Build a Beacon, five screens (Section 1 lesson 4, item 643): the pure lesson model behind /qa/section1-l4, built to
// Leo's teaching contract and canonical copy 01b20471.
//
//   S1 Explore   a bare breadboard and two continuity probes: find one connected pair and one unconnected pair
//   S2 Discover  across the trench? Predict, Why? (both unscored, explicit commits), Test (one reading inside a
//                half-row, one across the trench on one row, one between two rows on one side), Explain (one
//                reconcile pick opens Professor Ohmie's summary and Engineering depth)
//   S3 Model     the same board with an aligned cutaway: toggle it and inspect the row strip, the trench and the rails
//   S4 Guided    Professor Ohmie's worked build (resistor from the plus rail to row 3, LED from row 3 to row 5, jumper
//                from row 5 to the minus rail, then the switch on), then the learner places the LED and the return
//                jumper beside the seated resistor and switches on. The board is handed over with the switch off.
//   S5 Check     an open board, nothing marked: any electrically valid protected layout lights the beacon. Three board
//                setups; two opt-in hint levels. Assisted, practice and skipped runs never count as unaided mastery,
//                and neither does a setup on which the safety cutoff tripped under power (+25, never +30).
//
// One series loop throughout: two AA cells and a switch → supplied protective series resistor and red LED (either
// order, LED longer leg toward plus) → back to minus. board.ts judges it from connectivity alone: no values, no
// units, no schematics. Every rule Leo listed as "must never earn credit" is enforced here, in `step`, and pinned by
// lesson.test.ts. `step` is pure: the same state, action and random source always give the same next state, so two
// actions in one tick apply in order. Screens 4 and 5 start with the switch off: nothing lights, and nothing trips the
// safety cutoff, until the learner switches on. All learner-facing words come from the generated copy contract.

import { L4, L4_QUESTIONS, type L4Key } from "./contract";
import {
  JUMPER_IDS,
  LEFT_POWER,
  PART_IDS,
  RAILS,
  RIGHT_POWER,
  colOf,
  evaluate,
  holesOf,
  isHole,
  isPart,
  isRail,
  isRailHole,
  legAt,
  nets,
  pairKind,
  rowOf,
  sameStrip,
  stripOf,
  wiring,
  type HoleId,
  type JumperId,
  type PairKind,
  type PartId,
  type Placement,
  type Power,
  type RailId,
  type Reading,
  type Seated,
  type StripId,
  STRIPS,
} from "./board";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;
/** A solve with no hint on a setup whose safety cutoff tripped under power. */
export const RECOVERED_XP = 25;

/** Screen 2: the pair the prediction is about (tagged on the board). Any pair across the trench on one row counts. */
export const S2_TRENCH: readonly [HoleId, HoleId] = ["e4", "f4"];
export type S2Reading = "strip" | "trench" | "rows";
export const S2_REQUIRED: readonly S2Reading[] = ["strip", "trench", "rows"];

export const ZONES = ["row", "trench", "rail"] as const;
export type Zone = (typeof ZONES)[number];

/** Screen 4: the resistor sits here at the start of the learner's build. */
export const GUIDED_RESISTOR: Seated = { a: "w3", b: "a3" };
/** Screen 4: Professor Ohmie's worked build, in order. */
export const DEMO_STEPS: ReadonlyArray<{ part: PartId; seat: Seated }> = [
  { part: "resistor", seat: GUIDED_RESISTOR },
  { part: "led", seat: { a: "c3", b: "c5" } },
  { part: "jumper1", seat: { a: "e5", b: "x5" } },
];
/** Screen 4: the learner's kit. The resistor starts seated; the LED and one jumper start on the tray. */
export const GUIDED_PARTS: readonly PartId[] = ["resistor", "led", "jumper1"];

/** Screen 5's three board setups. */
export const VARIANTS = {
  /** Open board, battery on the left rail pair. */
  standard: { power: LEFT_POWER, blocked: [] as readonly number[] },
  /** The fort mounting clip covers rows 1-4; battery on the left rail pair. */
  covered: { power: LEFT_POWER, blocked: [1, 2, 3, 4] as readonly number[] },
  /** Open board, battery on the right rail pair. */
  rightPower: { power: RIGHT_POWER, blocked: [] as readonly number[] },
} as const satisfies Record<string, { power: Power; blocked: readonly number[] }>;
export type VariantId = keyof typeof VARIANTS;
export const VARIANT_IDS = Object.keys(VARIANTS) as VariantId[];

export const MODE_NAMES: Record<ScreenId, string> = {
  s1: L4["l4.mode.explore"],
  s2: L4["l4.mode.discover"],
  s3: L4["l4.mode.model"],
  s4: L4["l4.mode.guided"],
  s5: L4["l4.mode.check"],
};

export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));

/** A part's name. The three jumpers carry a number. */
export function partLabel(part: PartId): string {
  if (part === "resistor") return L4["l4.canvas.seriesResistor"];
  if (part === "led") return L4["l4.canvas.redLed"];
  return `${L4["l4.canvas.jumperWire"]} ${part.slice(-1)}`;
}
const RAIL_HOLE_KEY: Record<RailId, L4Key> = { LP: "l4.canvas.holeRailLeftPlus", LM: "l4.canvas.holeRailLeftMinus", RP: "l4.canvas.holeRailRightPlus", RM: "l4.canvas.holeRailRightMinus" };
const railHoleName = (id: HoleId): string => fill(L4[RAIL_HOLE_KEY[stripOf(id) as RailId]], { row: rowOf(id) });
/** A hole's name inside a sentence: its printed id in the main grid (e4), the rail's name and row on a rail. */
export const holeLabel = (id: HoleId): string => (isRailHole(id) ? railHoleName(id) : `${colOf(id)}${rowOf(id)}`);
/** A hole's own accessible name: where it is, never what it connects to. */
export const holeName = (id: HoleId): string => (isRailHole(id) ? railHoleName(id) : fill(L4["l4.canvas.holeGridAria"], { row: rowOf(id), col: colOf(id) }));
/** A hole in the tray's short form: e4 in the main grid; on a rail its side, mark and row (L+3, R−3), so a part from
 *  the left plus rail to the right plus rail on one row never reads as one hole twice. */
export const holeShort = (id: HoleId): string => {
  if (!isRailHole(id)) return `${colOf(id)}${rowOf(id)}`;
  const rail = stripOf(id) as RailId;
  return `${rail[0]}${L4[rail[1] === "P" ? "l4.canvas.symbolPlus" : "l4.canvas.symbolMinus"]}${rowOf(id)}`;
};
export const PROBE_NAMES = { a: L4["l4.canvas.probeA"], b: L4["l4.canvas.probeB"] } as const;
export type Leg = "a" | "b";
/** A part leg's name. The LED's leg a is its longer leg. */
export function legLabel(part: PartId, leg: Leg): string {
  if (part === "led") return leg === "a" ? L4["l4.part.ledLongLeg"] : L4["l4.part.ledShortLeg"];
  if (part === "resistor") return leg === "a" ? L4["l4.part.resistorEnd1"] : L4["l4.part.resistorEnd2"];
  return leg === "a" ? L4["l4.part.jumperEnd1"] : L4["l4.part.jumperEnd2"];
}
/** A hole's accessible name with what sits in it: a probe, a part leg or the fort clip. Never connectivity. */
export function holeAria(bench: Bench, id: HoleId): string {
  const name = holeName(id);
  if (bench.blocked.includes(rowOf(id))) return fill(L4["l4.canvas.holeBlockedAria"], { hole: name });
  const probe = bench.probes.a === id ? PROBE_NAMES.a : bench.probes.b === id ? PROBE_NAMES.b : null;
  if (probe) return fill(L4["l4.canvas.holeOccupiedAria"], { hole: name, part: probe });
  const leg = legAt(id, bench.placed) ?? (bench.hand && (bench.hand.a === id || bench.hand.b === id) ? { part: bench.hand.part, leg: (bench.hand.a === id ? "a" : "b") as Leg } : null);
  return leg ? fill(L4["l4.canvas.holeOccupiedAria"], { hole: name, part: legLabel(leg.part, leg.leg) }) : name;
}

// ── State ─────────────────────────────────────────────────────────────────────

/** A part being placed: off the tray, or one end lifted by Move end. */
export interface Hand {
  part: PartId;
  /** Legs already in a hole. */
  a: HoleId | null;
  b: HoleId | null;
  /** The leg the next hole press seats. */
  next: Leg;
  /** The seat this part was lifted from by Move end (Cancel puts it back); null for a part off the tray. */
  origin: Seated | null;
}

export type ProbeId = "a" | "b";
export interface Probes {
  a: HoleId | null;
  b: HoleId | null;
  /** The probe the next press on an empty hole moves. */
  next: ProbeId;
}

export interface Bench {
  /** The rail pair the battery is wired to, or null for the bare board of Screens 1-3. */
  power: Power | null;
  switchOn: boolean;
  /** Rows covered by the fort mounting clip: their holes take nothing. */
  blocked: readonly number[];
  placed: Placement;
  hand: Hand | null;
  probes: Probes;
}

export interface S1 {
  /** A reading with both probes in lit the tester / left it dark. */
  connected: boolean;
  open: boolean;
}

export type S2Step = "predict" | "why" | "test" | "explain";
export interface S2 {
  step: S2Step;
  predict: number | null;
  why: number | null;
  /** Required readings taken with both probes in during Test or Explain. Never cleared. */
  observed: S2Reading[];
  /** First and only reconcile pick. */
  reconcile: number | null;
}

export interface S3 {
  /** The plastic cover is peeled back right now. */
  cutaway: boolean;
  sawCutaway: boolean;
  /** Zones inspected so far. */
  zones: Zone[];
  /** The zone inspected last (its caption shows). */
  zone: Zone | null;
}

export interface S4 {
  /** Professor Ohmie's worked build: 0 not started, 1-3 parts seated so far, 4 switched on and lit. */
  demoStep: 0 | 1 | 2 | 3 | 4;
  /** The demo was started with static steps (reduced motion): the learner presses for each step. */
  instant: boolean;
  /** The worked build has finished and the board is the learner's: resistor seated, LED and jumper on the tray,
   * switch off. */
  demoDone: boolean;
  done: boolean;
}

/** first: the session's first independent board. fresh: a later board setup not seen yet. practice: unaided mastery
 * is already earned, or every setup already appeared this session, so this board can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
/** recovered: lit with no hint after the safety cutoff tripped on this setup. */
export type Outcome = "unaided" | "assisted" | "recovered" | "practice" | "skipped";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt in place from the solved screen. */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip, a reset board or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  /** The safety cutoff tripped on this setup with the switch on. Never cleared: not by Reset board, an edit, the
   * switch, a skip or Replay from start. A fault built with the switch off trips nothing and costs nothing. */
  cutoff: boolean;
  touched: boolean;
  solved: boolean;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  s1: S1;
  s2: S2;
  s3: S3;
  s4: S4;
  bench: Bench;
  attempt: Attempt | null;
  /** Result of the solved attempt on screen, or the skipped recap. */
  result: RunResult | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Every board setup dealt this session. A setup never leaves: not by a skip, a skipped solve or Replay from start,
   * so a setup that was seen once can never be dealt as a fresh board again. */
  seen: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | "recovered" | null;
  /** Screen 5, solved: the optional fort-bump preview is showing. It never touches the solved board. */
  bump: boolean;
  /** Polite live-region text for the latest change. */
  live: string;
}

export type Action =
  /** Any press on a board hole: a probe (S1-2), or the next leg of the part in hand (S4-5). */
  | { type: "tapHole"; hole: HoleId }
  | { type: "pickPredict"; index: number }
  | { type: "pickWhy"; index: number }
  /** The rail's explicit step button on Screen 2: Next (Predict), Probe the breadboard (Why?), Next (Test). */
  | { type: "advance" }
  | { type: "reconcile"; index: number }
  | { type: "toggleCutaway" }
  | { type: "inspect"; zone: Zone }
  /** Watch Professor build. `instant` (reduced motion): static steps, one press each. Otherwise the press only starts
   * the build; the later steps arrive by themselves. */
  | { type: "profBuild"; instant?: boolean }
  /** The animated worked build moving on by itself (never starts it). */
  | { type: "profBuildTick" }
  | { type: "toggleSwitch" }
  /** Take a part off the tray; pressing the part in hand puts it back. */
  | { type: "pickPart"; part: PartId }
  /** Cancel placement: a tray part goes back to the tray, a lifted end goes back where it was. */
  | { type: "dropHand" }
  /** A seated part's actions. */
  | { type: "moveEnd"; part: PartId; end: Leg }
  | { type: "flipLed" }
  | { type: "removePart"; part: PartId }
  /** Screen 5, solved: show or hide the fort-bump preview. */
  | { type: "toggleBump" }
  | { type: "clearBoard" }
  | { type: "hint" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const NO_PROBES: Probes = { a: null, b: null, next: "a" };
const BARE_BENCH: Bench = { power: null, switchOn: false, blocked: [], placed: {}, hand: null, probes: NO_PROBES };
const FRESH_S1: S1 = { connected: false, open: false };
const FRESH_S2: S2 = { step: "predict", predict: null, why: null, observed: [], reconcile: null };
const FRESH_S3: S3 = { cutaway: false, sawCutaway: false, zones: [], zone: null };
const FRESH_S4: S4 = { demoStep: 0, instant: false, demoDone: false, done: false };

export function startLesson(): Lesson {
  return {
    screen: "s1",
    s1: FRESH_S1,
    s2: FRESH_S2,
    s3: FRESH_S3,
    s4: FRESH_S4,
    bench: BARE_BENCH,
    attempt: null,
    result: null,
    skipped: false,
    seen: [],
    lastDealt: null,
    deals: 0,
    best: null,
    bump: false,
    live: "",
  };
}

// ── Circuit and probes ────────────────────────────────────────────────────────

/** The beacon reading for the bench (Screens 4-5), or null where no battery is wired. */
export const reading = (bench: Bench): Reading | null => (bench.power ? evaluate(bench.placed, bench.power, bench.switchOn) : null);

/** Is the beacon glowing right now? */
export const isLit = (state: Lesson): boolean => reading(state.bench)?.state === "lit";

/** The tester: null until both probes are in, then whether the two holes share metal. */
export function probeReading(probes: Probes): { kind: PairKind; connected: boolean } | null {
  if (!probes.a || !probes.b) return null;
  return { kind: pairKind(probes.a, probes.b), connected: sameStrip(probes.a, probes.b) };
}

/** The Screen 2 requirement a probe pair meets, if any: one half-row, one row across the trench (a-e against f-j,
 * either order, any row), or two different rows on one side of the trench. A pair with a rail hole meets none. */
export function s2ReadingOf(probes: Probes): S2Reading | null {
  const probe = probeReading(probes);
  if (!probe) return null;
  return probe.kind === "strip" || probe.kind === "rows" || probe.kind === "trench" ? probe.kind : null;
}

/** Can a part leg or a probe go in this hole? */
export function holeFree(bench: Bench, id: HoleId): boolean {
  if (bench.blocked.includes(rowOf(id))) return false;
  if (bench.probes.a === id || bench.probes.b === id || bench.hand?.a === id || bench.hand?.b === id) return false;
  return legAt(id, bench.placed) === null;
}

// ── Gates ─────────────────────────────────────────────────────────────────────

export const s1Done = (s1: S1): boolean => s1.connected && s1.open;
export const s2Missing = (s2: S2): S2Reading[] => S2_REQUIRED.filter((kind) => !s2.observed.includes(kind));
export const s2Observed = (s2: S2): boolean => s2Missing(s2).length === 0;
/** Screen 2 Explain: the one reconcile pick is made (Professor Ohmie and Engineering depth open). */
export const s2Reconciled = (s2: S2): boolean => s2.step === "explain" && s2.reconcile !== null;
export const s3ZonesDone = (s3: S3): boolean => ZONES.every((zone) => s3.zones.includes(zone));
export const s3Done = (s3: S3): boolean => s3.sawCutaway && s3ZonesDone(s3);

/** Board holes, the tray and the switch take input. Screen 3 has no board input: its controls are its four buttons. */
export function controlsLive(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return true;
    case "s2":
      return state.s2.step === "test" || state.s2.step === "explain";
    case "s3":
      return false;
    case "s4":
      return state.s4.demoDone && !state.s4.done;
    case "s5":
      return !!state.attempt && !state.attempt.solved && !state.result;
  }
}

/** The screen's own work is finished (Continue opens; Screen 5 has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return s1Done(state.s1);
    case "s2":
      return s2Reconciled(state.s2);
    case "s3":
      return s3Done(state.s3);
    case "s4":
      return state.s4.done;
    case "s5":
      return !!state.attempt?.solved;
  }
}

/** Engineering depth (Screens 2 and 3) opens only once the screen is finished. */
export const depthUnlocked = (state: Lesson): boolean => (state.screen === "s2" || state.screen === "s3") && screenDone(state);

/** The rail's step button is ready (Screen 2). */
export function canAdvance(state: Lesson): boolean {
  if (state.screen !== "s2") return false;
  const { step, predict, why } = state.s2;
  return step === "predict" ? predict !== null : step === "why" ? why !== null : step === "test" ? s2Observed(state.s2) : false;
}

export const unseenVariants = (seen: readonly VariantId[]): VariantId[] => VARIANT_IDS.filter((id) => !seen.includes(id));

/** Unaided mastery: a first or fresh board setup, lit with no hint and no safety cutoff, in a run that skipped
 * nothing. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && !a.cutoff && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

/** The parts this screen hands the learner (seated or not). */
export const screenParts = (screen: ScreenId): readonly PartId[] => (screen === "s4" ? GUIDED_PARTS : screen === "s5" ? PART_IDS : []);
/** Parts still on the tray (a part taken off the tray is still listed: its button puts it back). A part with one end
 * lifted by Move end is not on the tray. */
export function trayParts(state: Lesson): PartId[] {
  if (state.screen === "s4" && !state.s4.demoDone) return [];
  const { placed, hand } = state.bench;
  return screenParts(state.screen).filter((part) => !placed[part] && !(hand?.part === part && hand.origin));
}

// ── Words ─────────────────────────────────────────────────────────────────────

export function statusPill(state: Lesson): string {
  if (state.screen === "s1" || state.screen === "s2" || state.screen === "s3") {
    const probe = probeReading(state.bench.probes);
    return probe === null ? L4["l4.canvas.breadboard"] : probe.connected ? L4["l4.status.probeConnected"] : L4["l4.status.probeOpen"];
  }
  const r = reading(state.bench);
  if (r?.state === "lit") return L4["l4.status.beaconLit"];
  if (r?.state === "cutoff") return L4["l4.status.cutoffTripped"];
  if (r?.state === "dark") return L4["l4.status.beaconDark"];
  return L4["l4.status.beaconOff"];
}

const PREDICT_KEY = L4_QUESTIONS.L4_S2_Predict.correctIndex;
const WHY_KEY = L4_QUESTIONS.L4_S2_Why.correctIndex;
const UNSURE = 3;
export const RECONCILE_KEY = L4_QUESTIONS.L4_S2_Reconcile.correctIndex;

export const PREDICT_OPTIONS: readonly string[] = [L4["l4.s2.predict.opt0"], L4["l4.s2.predict.opt1"], L4["l4.s2.predict.opt2"], L4["l4.s2.predict.opt3"]];
export const WHY_OPTIONS: readonly string[] = [L4["l4.s2.why.opt0"], L4["l4.s2.why.opt1"], L4["l4.s2.why.opt2"], L4["l4.s2.why.opt3"]];
export const RECONCILE_OPTIONS: readonly string[] = [L4["l4.s2.reconcile.opt0"], L4["l4.s2.reconcile.opt1"]];

/** Leo's sixteen prediction and reason pairs (uncertainty included): one targeted line each, never a penalty. */
export function s2FeedbackKey(predict: number, why: number): L4Key {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "l4.s2.fb.bothMatched" : why === UNSURE ? "l4.s2.fb.outcomeUncertainWhy" : "l4.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "l4.s2.fb.uncertainWithReason" : "l4.s2.fb.uncertainExplored";
  return whyKey ? "l4.s2.fb.reasonOnly" : "l4.s2.fb.neitherMatched";
}

/** The line under a disabled Screen 2 step button. */
export function s2LockLine(state: Lesson): string {
  const { step } = state.s2;
  return step === "predict" ? L4["l4.s2.lockPredict"] : step === "why" ? L4["l4.s2.lockWhy"] : step === "test" ? L4["l4.s2.test.lockContinue"] : L4["l4.s2.lockReconcile"];
}

const ZONE_CAPTION: Record<Zone, L4Key> = { row: "l4.s3.zoneRowCaption", trench: "l4.s3.zoneTrenchCaption", rail: "l4.s3.zoneRailCaption" };
export const s3Caption = (s3: S3): string | null => (s3.zone ? L4[ZONE_CAPTION[s3.zone]] : null);
/** Screen 3: the line that says what is still missing once one of the two jobs is done. */
export function s3Nudge(s3: S3): string | null {
  if (s3Done(s3)) return null;
  // The cutaway has been seen and zones remain: the line says whether the cover is open now or closed again.
  if (s3.sawCutaway && !s3ZonesDone(s3)) return s3.cutaway ? L4["l4.s3.nudgeZones"] : L4["l4.s3.nudgeZonesClosed"];
  if (!s3.sawCutaway && s3ZonesDone(s3)) return L4["l4.s3.nudgeCutaway"];
  return null;
}

/** The line under a locked Screen 3 Continue: only the work that is still left. */
export const s3LockLine = (s3: S3): string => (s3.sawCutaway && !s3ZonesDone(s3) ? L4["l4.s3.lockZones"] : !s3.sawCutaway && s3ZonesDone(s3) ? L4["l4.s3.lockCutaway"] : L4["l4.s3.lockContinue"]);
/** What the Screen 3 stage shows right now: the plastic cover, or the copper under it. */
export const s3StageLine = (s3: S3): string => (s3.cutaway ? L4["l4.s3.stageOpen"] : L4["l4.s3.stageClosed"]);

/** Nothing of this screen's kit is left on the tray or in hand. */
const allSeated = (state: Lesson): boolean => trayParts(state).length === 0 && !state.bench.hand;

/** The guided build as the board's connectivity has it right now (Screen 4, after the handover). Every field is read
 * from the nets the seated parts and jumpers form, never from which hole a part sits in. */
export interface GuidedWiring {
  /** Step 1: the resistor bridges the powered plus rail to another strip that is not the minus rail. */
  resistor: boolean;
  /** The net the resistor feeds (its end away from plus), or null. */
  feed: StripId | null;
  /** Step 2: the LED's longer leg is on the resistor's strip and its flat-edge leg on a different one. */
  led: boolean;
  /** The LED's flat-edge leg sits on the resistor's strip: seated across the right strips, the wrong way round. */
  ledReversed: boolean;
  /** The net of the LED's flat-edge leg once step 2 holds, or null. */
  ledMinus: StripId | null;
  /** Step 3: the LED's flat-edge strip reaches the powered minus rail (by a jumper, or by sitting in it). */
  returned: boolean;
  plus: StripId;
  minus: StripId;
  net: (strip: StripId) => StripId;
}
export function guidedWiring(bench: Bench): GuidedWiring | null {
  if (!bench.power) return null;
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  const res = bench.placed.resistor;
  const led = bench.placed.led;
  let feed: StripId | null = null;
  if (res && plus !== minus) {
    const r1 = net(stripOf(res.a));
    const r2 = net(stripOf(res.b));
    if (r1 === plus && r2 !== plus && r2 !== minus) feed = r2;
    else if (r2 === plus && r1 !== plus && r1 !== minus) feed = r1;
  }
  const a = led ? net(stripOf(led.a)) : null;
  const c = led ? net(stripOf(led.b)) : null;
  const ledOk = feed !== null && a === feed && c !== null && c !== feed && c !== plus;
  const ledReversed = feed !== null && c === feed && a !== null && a !== feed && a !== plus;
  return { resistor: feed !== null, feed, led: ledOk, ledReversed, ledMinus: ledOk ? c : null, returned: ledOk && c === minus, plus, minus, net };
}

export type StepState = "done" | "current" | "todo";

/** What the learner's Screen 4 board holds, in either series order and with the switch on or off: the resistor across
 * two separate strips, the LED across two separate strips, and a protected loop closed between the powered rails. */
export function s4Held(bench: Bench): [boolean, boolean, boolean] {
  if (!bench.power) return [false, false, false];
  const net = nets(bench.placed);
  const { resistor, led } = bench.placed;
  const across = (seat: Seated | undefined): boolean => !!seat && net(stripOf(seat.a)) !== net(stripOf(seat.b));
  return [across(resistor), across(led), evaluate(bench.placed, bench.power, true).wiring.kind === "lit"];
}
/** Professor Ohmie's build line names row 3 only while the resistor still sits from the plus rail to row 3. */
export function s4BuildText(state: Lesson): string {
  const res = state.bench.placed.resistor;
  const power = state.bench.power;
  const starter = !!res && !!power && [stripOf(res.a), stripOf(res.b)].includes(power.plus) && [stripOf(res.a), stripOf(res.b)].includes("L3");
  return starter ? L4["l4.s4.textBuild"] : L4["l4.s4.textBuildCustom"];
}
/** Screen 4's three steps. During the worked build they follow Professor Ohmie's demonstration; after the handover
 * they follow the learner's own board, so a step is ticked only while its connection really holds. */
export function s4Steps(state: Lesson): { phase: "demo" | "build"; steps: [StepState, StepState, StepState] } {
  const { s4 } = state;
  if (!s4.demoDone) {
    const at = (n: number): StepState => (s4.demoStep > n ? "done" : s4.demoStep === n ? "current" : "todo");
    return { phase: "demo", steps: [at(1), at(2), at(3)] };
  }
  if (s4.done) return { phase: "build", steps: ["done", "done", "done"] };
  const held = s4Held(state.bench);
  const first = held.indexOf(false);
  return { phase: "build", steps: held.map((ok, i) => (ok ? "done" : i === first ? "current" : "todo")) as [StepState, StepState, StepState] };
}

/** Screen 4: the strips to mark for the part in hand, from connectivity: the whole net the next leg belongs in,
 * never one hole. Screen 5 never marks any. A strip is marked only when seating the leg there, with the part's other
 * end where it already is, is a good move: no rail short, no LED without its resistor (straight across the battery
 * or on a tapped junction), no bypassed LED, never both ends in one strip. The return jumper is marked only while the
 * return is still missing and its seated end is on one of the two strips it joins; its marked strip lights the loop. */
export function s4Cues(state: Lesson): StripId[] {
  const { bench } = state;
  const hand = bench.hand;
  const power = bench.power;
  if (state.screen !== "s4" || !controlsLive(state) || !hand || !power) return [];
  const g = guidedWiring(bench);
  if (!g) return [];
  const stripsOf = (target: StripId | null): StripId[] => (target === null ? [] : STRIPS.filter((strip) => g.net(strip) === target));
  const seatedAt = (strip: StripId, fixed: { a: HoleId | null; b: HoleId | null }): Seated => {
    const free = holesOf(strip)[0];
    return { a: fixed.a ?? free, b: fixed.b ?? free };
  };
  const after = (seat: Seated): Bench => ({ ...bench, placed: { ...bench.placed, [hand.part]: seat }, hand: null });
  const sound = (seat: Seated): boolean => {
    if (stripOf(seat.a) === stripOf(seat.b)) return false;
    const next = after(seat);
    const w = wiring(next.placed, power);
    if (w.kind === "short" || w.kind === "unprotected" || noProtection(next)) return false;
    return !(w.kind === "dark" && (w.reason === "ledOneStrip" || w.reason === "ledBypassed"));
  };
  // The LED's longer leg belongs on the strip the resistor feeds, wherever the resistor's ends were put.
  if (hand.part === "led") {
    if (hand.next !== "a") return [];
    const targets = stripsOf(g.feed);
    return hand.b === null ? targets : targets.filter((strip) => sound(seatedAt(strip, hand)));
  }
  // The return jumper joins the LED's flat-edge strip to the powered minus rail, either end first. Nothing is marked
  // once the LED already reaches minus, or while the seated end is on neither of those two strips.
  if (hand.part !== "jumper1" || !g.led || g.returned) return [];
  const down = hand.a ?? hand.b;
  if (down === null) return stripsOf(g.ledMinus);
  const at = g.net(stripOf(down));
  const targets = at === g.ledMinus ? stripsOf(g.minus) : at === g.minus ? stripsOf(g.ledMinus) : [];
  return targets.filter((strip) => {
    const seat = seatedAt(strip, hand);
    return sound(seat) && wiring(after(seat).placed, power).kind === "lit";
  });
}

/** A jumper end already sits on battery plus: a seated jumper, or the seated end of the one in hand. Such a wire is
 * never sent on to the minus side: its other end there would short the rails or leave the LED unprotected. */
export function plusAnchored(bench: Bench): boolean {
  if (!bench.power) return false;
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const ends: HoleId[] = JUMPER_IDS.flatMap((id) => (bench.placed[id] ? [bench.placed[id]!.a, bench.placed[id]!.b] : []));
  const hand = bench.hand;
  if (hand && (JUMPER_IDS as readonly string[]).includes(hand.part)) for (const end of [hand.a, hand.b]) if (end) ends.push(end);
  return ends.some((end) => net(stripOf(end)) === plus);
}

/** Screen 4's row line holds: "Plug the LED longer leg into row 3 and the return jumper into the shorter leg's
 * strip." The resistor itself runs from the battery plus rail to row 3, neither LED leg is in a rail, a jumper really
 * is the return (exactly one end in the battery minus rail), a part misses its row, and the line's two moves light
 * the beacon with no cutoff and no unprotected LED whichever is made first. */
export function rowLineHolds(bench: Bench): boolean {
  const power = bench.power;
  const { led, resistor } = bench.placed;
  if (!power || !led || !resistor) return false;
  const ends = [stripOf(resistor.a), stripOf(resistor.b)];
  if (!ends.includes("L3") || !ends.includes(power.plus)) return false;
  if (isRail(stripOf(led.a)) || isRail(stripOf(led.b))) return false;
  const g = guidedWiring(bench);
  if (!g?.resistor || g.feed !== g.net("L3")) return false;
  const id = JUMPER_IDS.find((j) => {
    const seat = bench.placed[j];
    return !!seat && (stripOf(seat.a) === power.minus) !== (stripOf(seat.b) === power.minus);
  });
  if (!id) return false;
  const seat = bench.placed[id]!;
  const free: Leg = stripOf(seat.a) === power.minus ? "b" : "a";
  if (stripOf(led.a) === "L3" && stripOf(seat[free]) === stripOf(led.b)) return false;
  const ledMoved: Seated = { a: holesOf("L3")[0], b: led.b };
  const jumperMoved: Seated = { ...seat, [free]: led.b };
  const safe = (placed: Placement): boolean => {
    const w = wiring(placed, power);
    return w.kind !== "short" && w.kind !== "unprotected" && !noProtection({ ...bench, placed });
  };
  return safe({ ...bench.placed, led: ledMoved }) && safe({ ...bench.placed, [id]: jumperMoved }) && wiring({ ...bench.placed, led: ledMoved, [id]: jumperMoved }, power).kind === "lit";
}

/** What the learner's Screen 4 board still lacks once the LED sits across two strips, the resistor is seated and no
 * protection fault stands (no short, no LED straight across a rail pair, no joined resistor, no finished loop on the
 * pair without the battery). Read from the nets alone, in either series order.
 *   bypassSeries     a jumper joins the LED's two strips; without the jumpers the resistor and LED are in series
 *   bypassBare       a jumper joins the LED's two strips and the resistor is not in series with the LED
 *   reversed         in series, with the LED facing away from the end that is already on a battery rail
 *   unpoweredReturn  in series from battery plus, and a jumper takes the minus end to a rail without the battery
 *   unpoweredReturnEnd  in series from battery plus, and the minus end sits in a rail without the battery some other way
 *   unpoweredFeedEnd    in series back to battery minus, and the plus end sits in a rail without the battery
 *   unpoweredFeed    in series with neither free end on a battery rail, one reaches a rail without the battery, and
 *                    the whole loop can be carried to the battery rails without a cutoff on the way
 *   return           the guided order (plus rail, resistor, LED longer leg) held by the two parts alone, with the
 *                    minus end not on the minus rail
 *   connect          the resistor comes off the plus rail and the LED's longer leg is free to join its strip
 *   noSeries         the resistor is not in series with the LED
 *   open             in series, with a gap somewhere else */
export type S4Gap = "bypassSeries" | "bypassBare" | "reversed" | "unpoweredReturn" | "unpoweredReturnEnd" | "unpoweredFeedEnd" | "unpoweredFeed" | "return" | "connect" | "noSeries" | "open";
export function s4Gap(bench: Bench): S4Gap | null {
  const { led, resistor } = bench.placed;
  if (!bench.power || !led || !resistor || stripOf(led.a) === stripOf(led.b)) return null;
  const net = nets(bench.placed);
  if (net(stripOf(led.a)) === net(stripOf(led.b))) return seriesPair({ ...bench, placed: { led, resistor } }) ? "bypassSeries" : "bypassBare";
  const chain = seriesChain(bench);
  const g = guidedWiring(bench);
  if (!chain) {
    const plus = net(bench.power.plus);
    const minus = net(bench.power.minus);
    const long = net(stripOf(led.a));
    // The longer leg can go to the resistor's strip as it stands: it is on no battery rail, and the other leg is not
    // on battery plus (that would put the LED beside the resistor, not after it).
    return g?.resistor && long !== plus && long !== minus && net(stripOf(led.b)) !== plus ? "connect" : "noSeries";
  }
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  if (chain.plusEnd === minus || chain.minusEnd === plus) return "reversed";
  const other = otherPower(bench.power);
  const far = (end: StripId): boolean => end !== plus && end !== minus && (end === net(other.plus) || end === net(other.minus));
  // A jumper whose rail end sits in a far rail, and whose move to the battery minus rail would light the beacon.
  const minusHole: HoleId = bench.power.minus === "LM" ? "x1" : "z1";
  const farReturn = JUMPER_IDS.some((id) => {
    const seat = bench.placed[id];
    if (!seat) return false;
    const onFar = (hole: HoleId): boolean => stripOf(hole) === other.plus || stripOf(hole) === other.minus;
    if (onFar(seat.a) === onFar(seat.b)) return false;
    const moved: Seated = onFar(seat.a) ? { a: minusHole, b: seat.b } : { a: seat.a, b: minusHole };
    return wiring({ ...bench.placed, [id]: moved }, bench.power!).kind === "lit";
  });
  // A jumper across the two far rails: carried over to the battery rails it is a rail short, so no far-rail line of
  // any kind is given and the board is only open (Leo e6516).
  const farJoined = net(other.plus) === net(other.minus);
  if (far(chain.minusEnd) && farReturn && !farJoined && !farMoveTrips(bench)) return "unpoweredReturn";
  // Never when one leg moved from a far rail to a battery rail would trip the cutoff: that board is only open.
  if (far(chain.plusEnd) || far(chain.minusEnd)) {
    if (farJoined || farMoveTrips(bench)) return "open";
    // One end already on its battery rail: only the other end is missing (Leo e6468).
    if (chain.plusEnd === plus && far(chain.minusEnd)) return "unpoweredReturnEnd";
    if (chain.minusEnd === minus && far(chain.plusEnd)) return "unpoweredFeedEnd";
    // The rails line asks for the whole loop to be moved. Where that move, followed to its end, trips the cutoff or
    // leaves the LED without its resistor (a junction on a far rail, say), the board is only open (Fable e6517).
    return transferTrips(bench) ? "open" : "unpoweredFeed";
  }
  // The guided order has to stand on the parts alone: Screen 4's one jumper cannot feed the LED and return it too.
  return g?.led && guidedWiring({ ...bench, placed: { led, resistor } })?.led ? "return" : "open";
}

/** Screen 4 build line: the success line once lit, otherwise the one targeted line for the board as it stands. With
 * the switch off the bench shows nothing, so the only line is the finished loop waiting for its switch. */
export function s4LineKey(state: Lesson): L4Key | null {
  const { s4, bench } = state;
  if (s4.done) return "l4.s4.success";
  if (!s4.demoDone) return null;
  const r = reading(bench);
  if (!r) return null;
  const w = r.wiring;
  if (!bench.switchOn) return w.kind === "lit" ? "l4.s4.wrongSwitchOff" : null;
  if (w.kind === "short") return "l4.s4.wrongShort";
  if (w.kind === "unprotected") return "l4.s4.wrongUnprotected";
  if (w.kind !== "dark") return null;
  const res = bench.placed.resistor;
  const led = bench.placed.led;
  // Both legs in one strip: a power rail is named as a rail, a half-row as a five-hole strip.
  if (res && sameStrip(res.a, res.b)) return isRail(stripOf(res.a)) ? "l4.s4.wrongSameRailResistor" : "l4.s4.wrongSameRowResistor";
  // The resistor is off the board. A lifted end says nothing yet: the learner is still moving it.
  if (!res) return bench.hand?.part === "resistor" ? null : "l4.s4.wrongResistorUnseated";
  // Only the LED's own legs in one strip: a jumper joining its two strips is named further down.
  if (w.reason === "ledOneStrip") return led && isRail(stripOf(led.a)) ? "l4.s4.wrongSameRailLed" : "l4.s4.wrongSameRowLed";
  // Protection before polarity: an LED straight across the battery rails is dark only because it is backwards, and
  // flipping it would trip the cutoff. It is sent through the resistor first.
  if (noProtection(bench)) return "l4.s4.wrongResistorUnseated";
  // A working loop on the rails the battery is not wired to.
  if (unpoweredLoop(bench)) return "l4.s4.wrongUnpoweredRails";
  const gap = s4Gap(bench);
  if (gap === null) return null;
  // A jumper across the LED: named as the bypass only when lifting it leaves the LED behind its resistor.
  if (gap === "bypassSeries") return "l4.s4.wrongLedJumperBypass";
  if (gap === "bypassBare") return "l4.s4.wrongResistorUnseated";
  if (gap === "reversed") return "l4.s4.wrongReversedLed";
  // A gap is named only once every part is down.
  if (!allSeated(state)) return null;
  if (gap === "unpoweredReturn") return "l4.s4.wrongUnpoweredReturn";
  if (gap === "unpoweredReturnEnd") return "l4.s4.wrongUnpoweredReturnEnd";
  if (gap === "unpoweredFeedEnd") return "l4.s4.wrongUnpoweredFeedEnd";
  if (gap === "unpoweredFeed") return "l4.s4.wrongUnpoweredRails";
  // The row line names row 3 and the return jumper, so it speaks only when both of its moves are true of this board
  // and safe in either order (rowLineHolds). Otherwise an open board is only open.
  const row = rowLineHolds(bench);
  if (gap === "open") return "l4.s4.wrongOpenLoop";
  if (gap === "return" || gap === "connect") return row ? "l4.s4.wrongRowMismatch" : "l4.s4.wrongOpenLoop";
  // Not in series.
  return row ? "l4.s4.wrongRowMismatch" : "l4.s4.wrongResistorUnseated";
}
export const s4Line = (state: Lesson): string | null => {
  const key = s4LineKey(state);
  return key ? L4[key] : null;
};

/** Screen 4 action chip for the learner's build: the next connection the board still lacks. A move it names never
 * trips the safety cutoff: the minus return is offered only to an LED that is already behind its resistor. */
export function s4PromptKey(state: Lesson): L4Key {
  if (state.s4.done) return "l4.s4.promptSolved";
  const { bench } = state;
  const r = reading(bench);
  if (r?.state === "cutoff") return r.wiring.kind === "short" ? "l4.s4.promptRemoveShort" : "l4.s4.promptKeepResistor";
  // The switch is promised only to a board that will light: a protected, forward loop between the battery rails.
  if (r?.wiring.kind === "lit" && !bench.switchOn) return "l4.s4.promptSwitchOn";
  // A rail short with the switch off: the switch is never offered to a board that would trip the cutoff.
  if (r?.wiring.kind === "short") return "l4.s4.promptRemoveShortBeforePower";
  // Switch off or on: no protection in the LED's path comes before any word about power; then a protected loop on
  // the rails without a battery.
  if (r?.wiring.kind === "unprotected" || noProtection(bench)) return "l4.s4.promptKeepResistor";
  if (unpoweredLoop(bench)) return "l4.s4.promptPoweredRails";
  const tray = trayParts(state);
  // The opening line promises the switch, so it shows only while the switch is still off.
  if (tray.includes("led")) return tray.includes("jumper1") && !bench.switchOn ? "l4.s4.prompt" : "l4.s4.promptLed";
  const led = bench.placed.led;
  // In hand, or seated with both legs in one strip: it still has to go across two strips.
  if (!led || stripOf(led.a) === stripOf(led.b)) return "l4.s4.promptLed";
  if (!bench.placed.resistor) return "l4.s4.promptKeepResistor";
  // The minus return is asked for only while it is really missing (the guided order stands on the two parts alone and
  // the LED's flat-edge strip is not on minus yet) and no jumper end is on battery plus.
  const base = guidedWiring({ ...bench, placed: { led, resistor: bench.placed.resistor } });
  const wantsReturn = !!base?.led && !base.returned && !plusAnchored(bench);
  switch (s4Gap(bench)) {
    case "bypassSeries":
      // Without the jumper the guided order stands: the jumper belongs on the way to minus.
      return wantsReturn ? "l4.s4.promptJumper" : "l4.s4.promptCloseLoop";
    case "reversed":
      return "l4.s4.promptFlipLed";
    case "unpoweredReturnEnd":
    case "unpoweredFeedEnd":
    case "unpoweredReturn":
      // One series end is on its battery rail already and the other sits in a far rail, itself or through the return
      // jumper: one connection closes the loop. The rails chip is kept for a loop with no end on the battery.
      return "l4.s4.promptCloseLoop";
    case "unpoweredFeed":
      return "l4.s4.promptPoweredRails";
    case "return":
      return wantsReturn ? "l4.s4.promptJumper" : "l4.s4.promptCloseLoop";
    case "connect":
      return "l4.s4.promptConnectResistorStrip";
    case "open":
      return "l4.s4.promptCloseLoop";
    default:
      return "l4.s4.promptKeepResistor";
  }
}
export const s4Prompt = (state: Lesson): string => L4[s4PromptKey(state)];

/** The line under a locked Screen 4 Continue. */
export const s4LockLine = (state: Lesson): string => (state.s4.demoDone ? L4["l4.s4.lockBuild"] : L4["l4.s4.lockContinue"]);
export const S4_STEP_LABELS: readonly string[] = [L4["l4.s4.step1Label"], L4["l4.s4.step2Label"], L4["l4.s4.step3Label"]];

/** Screen 5: what a person at the bench sees. The safety cutoff names what tripped it; nothing else is diagnosed. */
function s5NeutralKey(state: Lesson): L4Key {
  const a = state.attempt;
  if (!a?.touched) return "l4.s5.neutralInitial";
  // A board cleared back to nothing with the switch off is the starting board again.
  if (Object.keys(state.bench.placed).length === 0 && !state.bench.hand && !state.bench.switchOn) return "l4.s5.neutralInitial";
  const r = reading(state.bench);
  if (r?.state === "cutoff") return r.wiring.kind === "short" ? "l4.s5.rejectShort" : "l4.s5.rejectUnprotected";
  return "l4.s5.neutralDark";
}

/** What More help speaks to, most urgent first: the switch, a true rail short, a missing protection path (the LED
 * straight across the rails either way round, or a resistor with both ends joined), an LED with both legs joined, a
 * protected loop with the LED reversed, and last an open path. Protection always comes before polarity. A joined LED
 * is told apart by what joins it: its own two legs in one physical strip (ledBypassed), exactly one jumper whose
 * removal separates them (ledJumperBypassUnique, which names that jumper's two holes), or any other jumper path
 * (ledJumperBypass). */
export type S5Diagnosis = "switch" | "short" | "unprotected" | "ledSameRail" | "ledBypassed" | "ledJumperBypassUnique" | "ledJumperBypass" | "unpoweredRails" | "polarity" | "open";

/** The one jumper that joins the LED's two strips: lifting it alone separates them. Null when the LED's legs sit in
 * one physical strip, when they are not joined, or when no single jumper (or more than one) does it. */
export function ledBypassJumper(placed: Placement): JumperId | null {
  const led = placed.led;
  if (!led || stripOf(led.a) === stripOf(led.b)) return null;
  const joined = (p: Placement) => {
    const net = nets(p);
    return net(stripOf(led.a)) === net(stripOf(led.b));
  };
  if (!joined(placed)) return null;
  const alone = JUMPER_IDS.filter((id) => {
    if (!placed[id]) return false;
    const { [id]: _lifted, ...rest } = placed;
    return !joined(rest);
  });
  return alone.length === 1 ? alone[0] : null;
}

export function s5Diagnosis(bench: Bench): S5Diagnosis {
  if (!bench.power) return "switch";
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  const { led, resistor } = bench.placed;
  const a = led ? net(stripOf(led.a)) : null;
  const c = led ? net(stripOf(led.b)) : null;
  const ledAcrossRails = (a === plus && c === minus) || (a === minus && c === plus);
  const resistorJoined = !!resistor && net(stripOf(resistor.a)) === net(stripOf(resistor.b));
  const unprotected = ledAcrossRails || resistorJoined || bareAcrossOtherRails(bench) || tappedJunction(bench);
  // Protection before power: with the switch off, a board that would trip the cutoff is never told to switch on.
  // With neither the resistor nor the LED seated there is no loop to test yet: the open line, never the switch.
  if (!bench.switchOn) return plus === minus ? "short" : unprotected ? "unprotected" : led || resistor ? "switch" : "open";
  if (plus === minus) return "short";
  if (unprotected) return "unprotected";
  if (led && a === c) return stripOf(led.a) === stripOf(led.b) ? (isRail(stripOf(led.a)) ? "ledSameRail" : "ledBypassed") : ledBypassJumper(bench.placed) ? "ledJumperBypassUnique" : "ledJumperBypass";
  // A working loop on the rails the battery is not wired to: named before the generic open line.
  if (unpoweredLoop(bench)) return "unpoweredRails";
  const w = evaluate(bench.placed, bench.power, true).wiring;
  return w.kind === "dark" && w.reason === "reversed" ? "polarity" : "open";
}
const HINT2_KEY: Record<S5Diagnosis, L4Key> = {
  switch: "l4.s5.hint2Switch",
  short: "l4.s5.hint2Short",
  unprotected: "l4.s5.hint2Unprotected",
  ledSameRail: "l4.s5.hint2LedSameRail",
  ledBypassed: "l4.s5.hint2LedBypassed",
  ledJumperBypassUnique: "l4.s5.hint2LedJumperBypassUnique",
  ledJumperBypass: "l4.s5.hint2LedJumperBypass",
  unpoweredRails: "l4.s5.hint2UnpoweredRails",
  polarity: "l4.s5.hint2Polarity",
  open: "l4.s5.hint2Open",
};

/** Screen 5 hint for the board as it stands (only after the learner asked). Hint 1 marks nothing. Hint 2 names what
 * its line is about; `part` is the part to mark, and only the one-jumper bypass line names holes (that jumper's). */
/** The jumpers that make a rail short: lifting any one of them alone clears it. Empty when no single jumper does. */
export function shortJumpers(bench: Bench): JumperId[] {
  if (!bench.power) return [];
  const { plus, minus } = bench.power;
  const shorted = (p: Placement) => {
    const net = nets(p);
    return net(plus) === net(minus);
  };
  if (!shorted(bench.placed)) return [];
  return JUMPER_IDS.filter((id) => {
    if (!bench.placed[id]) return false;
    const { [id]: _lifted, ...rest } = bench.placed;
    return !shorted(rest);
  });
}

export function s5Hint(state: Lesson): { level: 1 | 2; text: string; about: S5Diagnosis | null; part: PartId | null; parts: PartId[] } | null {
  const a = state.attempt;
  if (state.screen !== "s5" || !a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return { level: 1, text: L4["l4.s5.hint1"], about: null, part: null, parts: [] };
  const about = s5Diagnosis(state.bench);
  const jumper = about === "ledJumperBypassUnique" ? ledBypassJumper(state.bench.placed) : null;
  const seat = jumper ? state.bench.placed[jumper] : undefined;
  const text = seat ? fill(L4[HINT2_KEY[about]], { hole1: holeLabel(seat.a), hole2: holeLabel(seat.b) }) : L4[HINT2_KEY[about]];
  const part: PartId | null = jumper ?? (about === "unprotected" ? "resistor" : about === "ledSameRail" || about === "ledBypassed" || about === "ledJumperBypass" || about === "polarity" ? "led" : null);
  // A rail short marks the wire that makes it (every jumper whose removal alone clears it), with the rails.
  return { level: 2, text, about, part, parts: about === "short" ? shortJumpers(state.bench) : part ? [part] : [] };
}

/** A resistor or LED seated across more than four hole pitches is drawn with insulated extension leads. */
export const LONG_SPAN_PITCHES = 4;
export function spanPitches(seat: Seated): number {
  const COLUMNS = "wxabcdefghijyz";
  return Math.hypot(COLUMNS.indexOf(colOf(seat.a)) - COLUMNS.indexOf(colOf(seat.b)), rowOf(seat.a) - rowOf(seat.b));
}
export const needsExtension = (part: PartId, seat: Seated): boolean => (part === "led" || part === "resistor") && spanPitches(seat) > LONG_SPAN_PITCHES;
/** The note under the board while a long resistor or LED is seated: every electrically valid layout stays valid. */
export function extensionNote(bench: Bench): string | null {
  const { led, resistor } = bench.placed;
  return (led && needsExtension("led", led)) || (resistor && needsExtension("resistor", resistor)) ? L4["l4.canvas.extensionLeadsNote"] : null;
}

/** How each power rail is fed: straight from the battery pack, through jumpers from a battery rail, or not at all.
 * `carries` is the battery side the rail is joined to (both are joined in a rail short: plus is reported). */
export type RailFeed = { feed: "battery" | "jumper" | "resistor" | "none"; carries: "plus" | "minus" | null };
export function railFeeds(bench: Bench): Record<RailId, RailFeed> {
  const out = {} as Record<RailId, RailFeed>;
  const net = nets(bench.placed);
  for (const rail of RAILS) {
    if (!bench.power) out[rail] = { feed: "none", carries: null };
    else if (rail === bench.power.plus) out[rail] = { feed: "battery", carries: "plus" };
    else if (rail === bench.power.minus) out[rail] = { feed: "battery", carries: "minus" };
    else if (net(rail) === net(bench.power.plus)) out[rail] = { feed: "jumper", carries: "plus" };
    else if (net(rail) === net(bench.power.minus)) out[rail] = { feed: "jumper", carries: "minus" };
    else out[rail] = { feed: "none", carries: null };
  }
  // With no rail short, a rail of the other pair that the resistor joins to a battery rail is fed through the
  // resistor: it is no longer unpowered, and it carries neither battery side outright. Each rail is read on its own:
  // a jumper bridging the pair's other rail changes nothing for this one.
  const res = bench.placed.resistor;
  if (bench.power && res && net(bench.power.plus) !== net(bench.power.minus)) {
    const battery = [net(bench.power.plus), net(bench.power.minus)];
    const r = [net(stripOf(res.a)), net(stripOf(res.b))];
    for (const rail of RAILS) {
      if (out[rail].feed !== "none") continue;
      const here = net(rail);
      if ((r[0] === here && battery.includes(r[1])) || (r[1] === here && battery.includes(r[0]))) out[rail] = { feed: "resistor", carries: null };
    }
  }
  return out;
}
/** The rail pair the battery pack is not wired to. */
export const otherPower = (power: Power): Power => (power.plus === "LP" ? RIGHT_POWER : LEFT_POWER);
/** How many rails of the other pair jumpers have joined to the battery rails: 0, 1 or 2. */
export function bridgedRails(bench: Bench): 0 | 1 | 2 {
  if (!bench.power) return 0;
  const feeds = railFeeds(bench);
  const other = otherPower(bench.power);
  return ([other.plus, other.minus].filter((rail) => feeds[rail].feed === "jumper").length) as 0 | 1 | 2;
}
/** How many rails of the other pair are fed through the resistor: 0, 1, or 2 when a jumper joins the two. */
export function resistorFedRails(bench: Bench): 0 | 1 | 2 {
  if (!bench.power) return 0;
  const feeds = railFeeds(bench);
  const other = otherPower(bench.power);
  return ([other.plus, other.minus].filter((rail) => feeds[rail].feed === "resistor").length) as 0 | 1 | 2;
}
/** Metal joins battery plus straight to battery minus. */
export function railShort(bench: Bench): boolean {
  if (!bench.power) return false;
  const net = nets(bench.placed);
  return net(bench.power.plus) === net(bench.power.minus);
}
/** What jumpers have done to the pair without the battery (the pair's one name; each rail's own stripe follows
 * railFeeds, so a rail fed through the resistor beside a bridged one keeps its stripe under the bridge's name). one / both: joined to the battery side each rail's own
 * printed mark names. oneCrossed / bothCrossed: joined to the opposite side. bothPlus / bothMinus: both rails joined
 * to one battery side. During a rail short every joined rail touches both sides, so only the count is reported. */
export type OtherRails = "none" | "resistorFed" | "one" | "oneCrossed" | "both" | "bothCrossed" | "bothPlus" | "bothMinus";
export function otherRails(bench: Bench): OtherRails {
  if (!bench.power) return "none";
  const feeds = railFeeds(bench);
  const other = otherPower(bench.power);
  const p = feeds[other.plus];
  const m = feeds[other.minus];
  const fed = (p.feed === "jumper" ? 1 : 0) + (m.feed === "jumper" ? 1 : 0);
  if (fed === 0) return p.feed === "resistor" || m.feed === "resistor" ? "resistorFed" : "none";
  if (railShort(bench)) return fed === 2 ? "both" : "one";
  if (fed === 1) return (p.feed === "jumper" ? p.carries === "plus" : m.carries === "minus") ? "one" : "oneCrossed";
  if (p.carries === m.carries) return p.carries === "plus" ? "bothPlus" : "bothMinus";
  return p.carries === "plus" ? "both" : "bothCrossed";
}
const OTHER_RAILS_LABEL: Record<OtherRails, L4Key> = {
  none: "l4.canvas.railUnpowered",
  resistorFed: "l4.canvas.railResistorFed",
  one: "l4.canvas.railOneBridged",
  oneCrossed: "l4.canvas.railOneCrossed",
  both: "l4.canvas.railBothBridged",
  bothCrossed: "l4.canvas.railBothCrossed",
  bothPlus: "l4.canvas.railBothSamePlus",
  bothMinus: "l4.canvas.railBothSameMinus",
};
const OTHER_RAILS_ARIA: Record<Exclude<OtherRails, "none">, L4Key> = {
  resistorFed: "l4.canvas.railResistorFedAria",
  one: "l4.canvas.railOneBridgedAria",
  oneCrossed: "l4.canvas.railOneCrossedAria",
  both: "l4.canvas.railBothBridgedAria",
  bothCrossed: "l4.canvas.railBothCrossedAria",
  bothPlus: "l4.canvas.railBothSamePlusAria",
  bothMinus: "l4.canvas.railBothSameMinusAria",
};
/** The other pair's name on the board, and what a screen reader hears about it (null while nothing is bridged). The
 * words say what each rail really carries: straight, crossed, or both on one battery side. */
export const otherRailsLabel = (bench: Bench): string => L4[OTHER_RAILS_LABEL[otherRails(bench)]];
export function otherRailsAria(bench: Bench): string | null {
  const kind = otherRails(bench);
  if (kind === "none") return null;
  // A rail fed through the resistor beside a bridged one is said after the bridge's own line.
  const mixed = kind !== "resistorFed" && resistorFedRails(bench) > 0;
  return mixed ? `${L4[OTHER_RAILS_ARIA[kind]]} ${L4["l4.canvas.railResistorFedAria"]}` : L4[OTHER_RAILS_ARIA[kind]];
}
/** What to say when a bench change alters what the other pair carries: its new state, once, with the action that
 * made it. Nothing during a rail short (the cutoff line speaks), and nothing when the pair is as it was. Under an
 * unchanged bridge a rail that starts or stops being fed through the resistor is a change too. */
export function otherRailsLive(before: Bench, after: Bench): string | null {
  if (railShort(after)) return null;
  const was = railShort(before) ? null : otherRails(before);
  const now = otherRails(after);
  // Under an unchanged bridge, a rail newly fed through the resistor is said on its own.
  if (was === now) {
    if (now === "none" || now === "resistorFed") return null;
    const [fedBefore, fedNow] = [resistorFedRails(before), resistorFedRails(after)];
    if (fedNow > 0 && fedBefore === 0) return L4["l4.canvas.railResistorFedAria"];
    // The resistor's rail gone dark beside the same bridge: the pair as it now stands, without the resistor line.
    return fedBefore > 0 && fedNow === 0 ? otherRailsAria(after) : null;
  }
  if (now === "none") return was === null ? null : L4["l4.canvas.railUnpoweredLive"];
  return otherRailsAria(after);
}
/** The same board with the LED turned round. */
const flippedLed = (placed: Placement): Placement => (placed.led ? { ...placed, led: { a: placed.led.b, b: placed.led.a } } : placed);
/** A protected loop (the resistor and the LED in series, the LED either way round) between the rails the battery is
 * not wired to, while those rails are still cut off from the battery. A bare LED across that pair is not a loop: it
 * would trip the cutoff the moment it was moved to the battery rails the right way round. */
export function unpoweredLoop(bench: Bench): boolean {
  if (!bench.power || bridgedRails(bench) > 0) return false;
  if (wiring(bench.placed, bench.power).kind !== "dark") return false;
  const other = otherPower(bench.power);
  if (wiring(bench.placed, other).kind !== "lit" && wiring(flippedLed(bench.placed), other).kind !== "lit") return false;
  // Under the real battery the two parts still have to be in series, with their junction on neither battery rail:
  // a junction a jumper ties to the battery is no loop to move, it is an LED with nothing between it and the battery.
  return seriesPair(bench) && !farMoveTrips(bench) && !transferTrips(bench);
}
/** The whole loop carried over to the battery rails, as the rails line asks: every resistor leg, LED leg and jumper
 * end in a rail without the battery moved to a battery rail, like for like (plus to plus, minus to minus) or swapped,
 * in any order. True when some stage of either transfer trips the cutoff or leaves the LED without its resistor.
 * Every subset of those ends is a stage of some order, so every subset is tried. */
export function transferTrips(bench: Bench): boolean {
  if (!bench.power) return false;
  const power = bench.power;
  const other = otherPower(power);
  const legs: Array<{ part: PartId; end: Leg; rail: StripId }> = [];
  for (const part of PART_IDS) {
    const seat = bench.placed[part];
    if (!seat) continue;
    for (const end of ["a", "b"] as const) {
      const rail = stripOf(seat[end]);
      if (rail === other.plus || rail === other.minus) legs.push({ part, end, rail });
    }
  }
  if (legs.length === 0) return false;
  const railHole = (rail: StripId): HoleId => `${rail === "LP" ? "w" : rail === "LM" ? "x" : rail === "RP" ? "y" : "z"}1` as HoleId;
  for (const swapped of [false, true]) {
    const to = (rail: StripId): StripId => ((rail === other.plus) !== swapped ? power.plus : power.minus);
    for (let mask = 1; mask < 1 << legs.length; mask += 1) {
      let placed = bench.placed;
      legs.forEach(({ part, end, rail }, i) => {
        if ((mask >> i) & 1) placed = { ...placed, [part]: { ...placed[part]!, [end]: railHole(to(rail)) } };
      });
      if (evaluate(placed, power, true).state === "cutoff" || noProtection({ ...bench, placed })) return true;
    }
  }
  return false;
}
/** Moving one resistor leg, LED leg or jumper end from a rail without the battery to either battery rail would trip
 * the cutoff.
 * Advice to bring a loop over to the battery rails is never given to such a board. */
export function farMoveTrips(bench: Bench): boolean {
  if (!bench.power) return false;
  const power = bench.power;
  const other = otherPower(power);
  const railHole = (rail: StripId): HoleId => `${rail === "LP" ? "w" : rail === "LM" ? "x" : rail === "RP" ? "y" : "z"}1` as HoleId;
  const onFar = (hole: HoleId): boolean => stripOf(hole) === other.plus || stripOf(hole) === other.minus;
  for (const part of ["led", "resistor", ...JUMPER_IDS] as const) {
    const seat = bench.placed[part];
    if (!seat) continue;
    for (const end of ["a", "b"] as const) {
      if (!onFar(seat[end])) continue;
      for (const rail of [power.plus, power.minus]) if (evaluate({ ...bench.placed, [part]: { ...seat, [end]: railHole(rail) } }, power, true).state === "cutoff") return true;
    }
  }
  return false;
}
/** The resistor and the LED each span two nets and a net they share is tied to a battery rail, directly or through
 * a jumper. The resistor then hangs off the battery beside the LED instead of standing between the LED and the
 * battery: closing the LED's other side would put it straight across the battery (Leo e6339). */
export function tappedJunction(bench: Bench): boolean {
  if (!bench.power) return false;
  const { led, resistor } = bench.placed;
  if (!led || !resistor) return false;
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  if (plus === minus) return false;
  const l = [net(stripOf(led.a)), net(stripOf(led.b))];
  const r = [net(stripOf(resistor.a)), net(stripOf(resistor.b))];
  if (l[0] === l[1] || r[0] === r[1]) return false;
  return l.some((n) => r.includes(n) && (n === plus || n === minus));
}
/** The resistor and the LED in series: the resistor's two ends sit on different nets, the LED's two legs sit on
 * different nets, and they share exactly one junction that touches neither battery rail. Whatever is joined to the
 * two free ends, current through the LED also runs through the resistor. A resistor beside the LED (both junctions
 * shared), a resistor hanging off a battery rail the LED also touches, and a jumper across either part are not it.
 * `plusEnd` is the free end the LED's longer leg faces (it has to reach battery plus), `minusEnd` the other one. */
export interface SeriesChain {
  junction: StripId;
  ledEnd: StripId;
  resistorEnd: StripId;
  plusEnd: StripId;
  minusEnd: StripId;
}
export function seriesChain(bench: Bench): SeriesChain | null {
  if (!bench.power) return null;
  const { led, resistor } = bench.placed;
  if (!led || !resistor) return null;
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  const l = [net(stripOf(led.a)), net(stripOf(led.b))];
  const r = [net(stripOf(resistor.a)), net(stripOf(resistor.b))];
  if (l[0] === l[1] || r[0] === r[1]) return null;
  const shared = l.filter((n) => r.includes(n));
  if (shared.length !== 1 || shared[0] === plus || shared[0] === minus) return null;
  const junction = shared[0];
  const ledEnd = l[0] === junction ? l[1] : l[0];
  const resistorEnd = r[0] === junction ? r[1] : r[0];
  const longLegOut = l[0] === ledEnd;
  return { junction, ledEnd, resistorEnd, plusEnd: longLegOut ? ledEnd : resistorEnd, minusEnd: longLegOut ? resistorEnd : ledEnd };
}
export const seriesPair = (bench: Bench): boolean => seriesChain(bench) !== null;
/** The LED sits straight across the pair without the battery (either way round) and the resistor is not in series
 * with it: missing, joined end to end, somewhere else, beside the LED in parallel, or hanging off a battery rail.
 * Connecting that pair to power would put the LED straight across the battery. */
export function bareAcrossOtherRails(bench: Bench): boolean {
  if (!bench.power) return false;
  const { led } = bench.placed;
  if (!led) return false;
  const net = nets(bench.placed);
  const other = otherPower(bench.power);
  const op = net(other.plus);
  const om = net(other.minus);
  const a = net(stripOf(led.a));
  const c = net(stripOf(led.b));
  if (op === om || !((a === op && c === om) || (a === om && c === op))) return false;
  return !seriesPair(bench);
}
/** No protection in the LED's path, whichever way it faces: the LED sits straight across the battery rails, the
 * resistor's two ends are joined, or the LED sits bare across the pair without the battery. */
export function noProtection(bench: Bench): boolean {
  if (!bench.power) return false;
  const net = nets(bench.placed);
  const plus = net(bench.power.plus);
  const minus = net(bench.power.minus);
  const { led, resistor } = bench.placed;
  const a = led ? net(stripOf(led.a)) : null;
  const c = led ? net(stripOf(led.b)) : null;
  return (a === plus && c === minus) || (a === minus && c === plus) || (!!led && !!resistor && net(stripOf(resistor.a)) === net(stripOf(resistor.b))) || bareAcrossOtherRails(bench) || tappedJunction(bench);
}

/** The powered rail pair, named (Screens 4-5). */
export const powerLabel = (bench: Bench): string | null => (!bench.power ? null : bench.power.plus === "LP" ? L4["l4.canvas.leftRailsPowered"] : L4["l4.canvas.rightRailsPowered"]);
/** The board setup for a screen reader: where the two AA cells are wired, and the fort clip if it is on. */
export function setupAria(bench: Bench): string | null {
  if (!bench.power) return null;
  if (bench.power.plus === "RP") return L4["l4.s5.setupRightRailsAria"];
  return bench.blocked.length > 0 ? L4["l4.s5.setupClipRailsAria"] : L4["l4.s5.setupLeftRailsAria"];
}

export interface S5View {
  /** Teaching line at the top of the rail. */
  text: string;
  /** Neutral observation while unsolved; the solved line after. */
  line: string;
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-board button on the solved screen. */
  dealLabel: string | null;
}

const bestLine = (best: Lesson["best"]): string | null =>
  best === "unaided" ? L4["l4.s5.bestUnaided"] : best === "assisted" ? L4["l4.s5.bestAssisted"] : best === "recovered" ? L4["l4.s5.bestRecovered"] : null;

/** The first board's line names its setup: the fort clip, or power on the right rails. */
const SETUP_TEXT: Record<VariantId, L4Key> = { standard: "l4.s5.text", covered: "l4.s5.textCovered", rightPower: "l4.s5.textRightPower" };

/** Screen 5 entry line for a dealt attempt. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? L4["l4.s5.replayTextPracticeMastered"] : L4["l4.s5.replayTextPractice"];
  return a.viaDeal ? L4["l4.s5.replayTextFresh"] : L4[SETUP_TEXT[a.variant]];
}

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  const outcome = state.result?.outcome ?? null;
  if (outcome === "skipped" && !a?.solved) {
    // The skipped board comes back on Replay from start exactly as it was dealt: only a practice board can no longer
    // earn anything.
    const recap = state.best === "unaided" ? L4["l4.s5.skippedRecapMastered"] : a?.kind === "practice" ? L4["l4.s5.skippedRecapExhausted"] : L4["l4.s5.skippedRecap"];
    return { text: recap, line: "", solved: false, thisRun: L4["l4.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  if (!a) return null;
  const text = s5EntryText(state);
  if (!a.solved || !outcome) return { text, line: L4[s5NeutralKey(state)], solved: false, thisRun: null, best: null, dealLabel: null };
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start. Its setup stays seen, so
  // once nothing is left to earn the line says so instead of promising XP.
  if (outcome === "skipped") {
    // Mastery comes before exhaustion: with +30 on record the line never claims every setup appeared.
    const line = state.best === "unaided" ? L4["l4.s5.skippedPriorSolvedMastered"] : unseenVariants(state.seen).length === 0 ? L4["l4.s5.skippedPriorSolvedExhausted"] : L4["l4.s5.skippedPriorSolved"];
    return { text, line, solved: true, thisRun: L4["l4.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  const unseenLeft = unseenVariants(state.seen).length > 0;
  if (outcome === "practice") {
    // The mastered lines only once +30 is on record. The wording follows this round's hints alone: a cutoff on a
    // practice board changes nothing.
    const mastered = state.best === "unaided";
    const line = mastered
      ? a.assisted
        ? L4["l4.s5.solvedPracticeMasteredAssisted"]
        : L4["l4.s5.solvedPracticeMasteredNoHint"]
      : a.assisted
        ? L4["l4.s5.solvedPracticeAssisted"]
        : L4["l4.s5.solvedPracticeNoHint"];
    return { text, line, solved: true, thisRun: mastered ? L4["l4.s5.xpPracticeMastered"] : L4["l4.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: L4["l4.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { text, line: L4["l4.s5.solvedUnaided"], solved: true, thisRun: L4["l4.s5.xpUnaided"], best: null, dealLabel: L4["l4.s5.practiceAnotherBtn"] };
  // Assisted, or recovered after a safety cutoff, on a first or fresh board in a run that skipped nothing (+25): a
  // fresh board setup is promised only while an unseen one is left.
  const recovered = outcome === "recovered";
  return {
    text,
    line: recovered ? (unseenLeft ? L4["l4.s5.solvedRecovered"] : L4["l4.s5.solvedRecoveredExhausted"]) : unseenLeft ? L4["l4.s5.solvedAssisted"] : L4["l4.s5.solvedAssistedExhausted"],
    solved: true,
    thisRun: recovered ? L4["l4.s5.xpRecovered"] : L4["l4.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? L4["l4.s5.tryFreshBtn"] : L4["l4.s5.practiceAnotherBtn"],
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's board. Once unaided mastery is earned, or once every setup has appeared, the board is practice: it
 * can never pay XP again. Otherwise it is an unseen setup. No deal repeats the setup dealt last while another choice
 * exists. Every deal starts empty with the switch off: nothing seated, nothing in hand, no cutoff on record. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: false, hintLevel: 0, cutoff: false, touched: false, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    bump: false,
    bench: variantBench(variant),
    seen: state.seen.includes(variant) ? state.seen : [...state.seen, variant],
    lastDealt: variant,
    deals: state.deals + 1,
  };
}

const variantBench = (variant: VariantId): Bench => ({ ...BARE_BENCH, power: VARIANTS[variant].power, blocked: VARIANTS[variant].blocked });

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      return { ...state, screen, s2: FRESH_S2, bench: BARE_BENCH, live: L4["l4.s2.entryLive"] };
    case "s3":
      return { ...state, screen, s3: FRESH_S3, bench: BARE_BENCH, live: L4["l4.s3.entryLive"] };
    case "s4":
      // Battery on the left rails, switch off, empty board: Professor Ohmie builds first.
      return { ...state, screen, s4: FRESH_S4, bench: { ...BARE_BENCH, power: LEFT_POWER }, live: `${L4["l4.s4.entryLive"]} ${L4["l4.s5.setupLeftRailsAria"]}` };
    case "s5": {
      // An unsolved attempt (left by a skip) comes back as dealt and empty, still assisted if it was.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      const next = pending ? { ...state, attempt: { ...pending, touched: false, viaDeal: false }, result: null, bump: false, bench: variantBench(pending.variant) } : dealAttempt(state, false, random);
      const entered = { ...next, screen };
      const setup = setupAria(entered.bench);
      return { ...entered, live: [entered.attempt?.kind === "practice" ? `${s5EntryText(entered)} ${L4["l4.s5.neutralInitial"]}` : L4["l4.s5.entryLive"], setup].filter(Boolean).join(" ") };
    }
    default:
      return { ...state, screen };
  }
}

/** Screens 1-2: a press on a hole lifts the probe that is in it, or moves the next probe there. */
function stepProbe(state: Lesson, id: HoleId): Lesson {
  const { probes } = state.bench;
  let next: Probes;
  let base: string;
  if (probes.a === id || probes.b === id) {
    const which: ProbeId = probes.a === id ? "a" : "b";
    next = { ...probes, [which]: null, next: which };
    base = fill(L4["l4.canvas.probeLiftedLive"], { probe: PROBE_NAMES[which], hole: holeLabel(id) });
  } else {
    // An empty slot fills first; with both probes in, they take turns.
    const which: ProbeId = probes.a === null ? "a" : probes.b === null ? "b" : probes.next;
    next = { ...probes, [which]: id, next: which === "a" ? "b" : "a" };
    base = `${PROBE_NAMES[which]}: ${holeLabel(id)}.`;
  }
  const bench = { ...state.bench, probes: next };
  const probe = probeReading(next);
  if (!probe || !next.a || !next.b) return { ...state, bench, live: base };
  const line = fill(probe.connected ? L4["l4.s1.liveConnected"] : L4["l4.s1.liveNotConnected"], { holeA: holeLabel(next.a), holeB: holeLabel(next.b) });
  if (state.screen === "s1") {
    const s1: S1 = { connected: state.s1.connected || probe.connected, open: state.s1.open || !probe.connected };
    return { ...state, bench, s1, live: !s1Done(state.s1) && s1Done(s1) ? `${line} ${L4["l4.s1.afterBoth"]}` : line };
  }
  const kind = s2ReadingOf(next);
  const observed = kind && !state.s2.observed.includes(kind) ? [...state.s2.observed, kind] : state.s2.observed;
  return { ...state, bench, s2: { ...state.s2, observed }, live: line };
}

/** Screens 4-5: the bench changed (a part seated or lifted, the board reset, the switch flipped). */
function stepBench(state: Lesson, bench: Bench, said: string): Lesson {
  const lit = reading(bench)?.state === "lit";
  // A change in what the other rail pair carries is said once, with the action that made it.
  const live = [said, otherRailsLive(state.bench, bench)].filter(Boolean).join(" ");
  if (state.screen === "s4") {
    const next = { ...state, bench: lit ? { ...bench, hand: null } : bench, s4: { ...state.s4, done: lit } };
    const line = s4Line(next);
    return { ...next, live: [live, statusPill(next) + ".", line].filter(Boolean).join(" ") };
  }
  const a = state.attempt;
  if (!a) return state;
  // The safety cutoff tripping under power goes on this setup's record for good. With the switch off nothing trips.
  const attempt: Attempt = { ...a, touched: true, solved: lit, cutoff: a.cutoff || reading(bench)?.state === "cutoff" };
  if (!lit) {
    const next = { ...state, bench, attempt };
    return { ...next, live: [live, statusPill(next) + ".", L4[s5NeutralKey(next)]].filter(Boolean).join(" ") };
  }
  // +30 only for a first or fresh setup lit with no hint and no cutoff. A hint, or a cutoff recovered from without
  // one, earns +25. Practice and skipped runs earn nothing.
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : attempt.cutoff ? "recovered" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : outcome === "recovered" ? RECOVERED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : (outcome === "assisted" || outcome === "recovered") && state.best === null ? outcome : state.best;
  // A solve in a skipped run pays nothing and gives nothing back: its setup stays seen.
  const next = { ...state, bench: { ...bench, hand: null }, attempt, result, best };
  const view = s5View(next);
  return { ...next, live: [live, view?.line, L4["l4.s5.beaconRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
}

/** A seated part's short line for its dock slot, with holes as the board prints them. */
export const seatedChip = (part: PartId, seat: Seated): string => fill(L4["l4.part.dockSeatedChip"], { part: partLabel(part), hole1: holeShort(seat.a), hole2: holeShort(seat.b) });
export const seatedLine = (part: PartId, seat: Seated): string =>
  fill(L4["l4.part.seatedSummary"], { part: partLabel(part), leg1: legLabel(part, "a"), hole1: holeLabel(seat.a), leg2: legLabel(part, "b"), hole2: holeLabel(seat.b) });
/** The line that asks for the next hole of the part in hand. */
export const placePrompt = (part: PartId, leg: Leg): string => fill(L4[leg === "a" ? "l4.action.placeFirstPrompt" : "l4.action.placeSecondPrompt"], { leg: legLabel(part, leg) });

/** Screens 4-5: a press on a hole seats the next leg of the part in hand. With nothing in hand a press changes
 * nothing (the bench opens a seated part's actions instead). One leg per hole; covered rows take nothing. */
function stepBuildHole(state: Lesson, id: HoleId): Lesson {
  const { bench } = state;
  const hand = bench.hand;
  if (!hand) return state;
  if (bench.blocked.includes(rowOf(id))) return { ...state, live: fill(L4["l4.action.blockedLive"], { hole: holeLabel(id) }) };
  if (!holeFree(bench, id)) return { ...state, live: fill(L4["l4.action.occupiedLive"], { hole: holeLabel(id) }) };
  const legs = { a: hand.a, b: hand.b, [hand.next]: id } as { a: HoleId | null; b: HoleId | null };
  if (legs.a === null || legs.b === null) {
    const next: Leg = hand.next === "a" ? "b" : "a";
    return { ...state, bench: { ...bench, hand: { ...hand, ...legs, next } }, live: `${legLabel(hand.part, hand.next)}: ${holeLabel(id)}. ${placePrompt(hand.part, next)}` };
  }
  const seat: Seated = { a: legs.a, b: legs.b };
  const said = needsExtension(hand.part, seat) ? `${seatedLine(hand.part, seat)} ${L4["l4.canvas.extensionLeadsNote"]}` : seatedLine(hand.part, seat);
  return stepBench(state, { ...bench, placed: { ...bench.placed, [hand.part]: seat }, hand: null }, said);
}

/** The bench with nothing in hand: a lifted end goes back where it was, a tray part back to the tray. */
function releaseHand(bench: Bench): Bench {
  const hand = bench.hand;
  if (!hand) return bench;
  return hand.origin ? { ...bench, placed: { ...bench.placed, [hand.part]: hand.origin }, hand: null } : { ...bench, hand: null };
}

/** Screen 4: the worked build moves on one step: three parts with the switch off, then the switch on, then the board
 * becomes the learner's (resistor seated, switch off). */
function advanceDemo(state: Lesson): Lesson {
  const { s4, bench } = state;
  if (s4.demoStep < 3) {
    const demoStep = (s4.demoStep + 1) as 1 | 2 | 3;
    const { part, seat } = DEMO_STEPS[demoStep - 1];
    return { ...state, s4: { ...s4, demoStep }, bench: { ...bench, placed: { ...bench.placed, [part]: seat } }, live: `${S4_STEP_LABELS[demoStep - 1]}. ${seatedLine(part, seat)}` };
  }
  if (s4.demoStep === 3) {
    const next = { ...state, s4: { ...s4, demoStep: 4 as const }, bench: { ...bench, switchOn: true } };
    return { ...next, live: `${L4["l4.canvas.switchOn"]}. ${statusPill(next)}.` };
  }
  // The LED and the jumper go back to the tray and the switch goes off; the resistor stays where it was put.
  return {
    ...state,
    s4: { ...s4, demoDone: true },
    bench: { ...bench, switchOn: false, placed: { resistor: GUIDED_RESISTOR }, hand: null },
    live: `${L4["l4.s4.liveModelDone"]} ${L4["l4.s4.textBuild"]}`,
  };
}

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  switch (action.type) {
    case "tapHole": {
      if (!isHole(action.hole) || !controlsLive(state)) return state;
      if (state.screen === "s1" || state.screen === "s2") return stepProbe(state, action.hole);
      if (state.screen === "s4" || state.screen === "s5") return stepBuildHole(state, action.hole);
      return state;
    }
    case "pickPredict":
      return state.screen === "s2" && state.s2.step === "predict" && Number.isInteger(action.index) && action.index >= 0 && action.index < PREDICT_OPTIONS.length
        ? { ...state, s2: { ...state.s2, predict: action.index } }
        : state;
    case "pickWhy":
      return state.screen === "s2" && state.s2.step === "why" && Number.isInteger(action.index) && action.index >= 0 && action.index < WHY_OPTIONS.length
        ? { ...state, s2: { ...state.s2, why: action.index } }
        : state;
    case "advance": {
      if (!canAdvance(state)) return state;
      const { s2 } = state;
      if (s2.step === "predict") return { ...state, s2: { ...s2, step: "why" }, live: L4["l4.s2.why.stem"] };
      if (s2.step === "why") return { ...state, s2: { ...s2, step: "test" }, live: L4["l4.s2.test.text"] };
      const fb = L4[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: `${L4["l4.s2.studentDidNotHold"]} ${fb} ${L4["l4.s2.reconcile.stem"]}` };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? L4["l4.s2.badgeFits"] : L4["l4.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${L4["l4.s2.reconcile.explain"]}` };
    }
    case "toggleCutaway":
    case "inspect": {
      if (state.screen !== "s3") return state;
      if (action.type === "inspect" && !ZONES.includes(action.zone)) return state;
      const s3: S3 =
        action.type === "toggleCutaway"
          ? { ...state.s3, cutaway: !state.s3.cutaway, sawCutaway: true }
          : { ...state.s3, zone: action.zone, zones: state.s3.zones.includes(action.zone) ? state.s3.zones : [...state.s3.zones, action.zone] };
      const tail = s3Done(s3) ? (s3Done(state.s3) ? null : L4["l4.s3.explain"]) : s3Nudge(s3);
      const base = action.type === "inspect" ? s3Caption(s3) : s3.cutaway ? L4["l4.s3.cutawayOpenedLive"] : L4["l4.s3.cutawayClosedLive"];
      return { ...state, s3, live: [base, tail].filter(Boolean).join(" ") };
    }
    case "profBuild":
    case "profBuildTick": {
      if (state.screen !== "s4" || state.s4.demoDone) return state;
      const starting = state.s4.demoStep === 0;
      if (action.type === "profBuildTick") return starting || state.s4.instant ? state : advanceDemo(state);
      if (starting) return advanceDemo({ ...state, s4: { ...state.s4, instant: !!action.instant } });
      // An animated build runs by itself once started: a second press never jumps a step.
      return state.s4.instant ? advanceDemo(state) : state;
    }
    case "toggleSwitch": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state)) return state;
      const switchOn = !state.bench.switchOn;
      return stepBench(state, { ...state.bench, switchOn }, `${switchOn ? L4["l4.canvas.switchOn"] : L4["l4.canvas.switchOff"]}.`);
    }
    case "pickPart": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state) || !isPart(action.part)) return state;
      if (!trayParts(state).includes(action.part)) return state;
      const { bench } = state;
      // The part in hand goes back to the tray (a seated first leg comes out with it).
      if (bench.hand?.part === action.part) return { ...state, bench: { ...bench, hand: null }, live: `${L4["l4.action.cancelPlace"]}: ${partLabel(action.part)}.` };
      const released = releaseHand(bench);
      const next = { ...released, hand: { part: action.part, a: null, b: null, next: "a" as Leg, origin: null } };
      const live = `${partLabel(action.part)}. ${placePrompt(action.part, "a")}`;
      return released.placed === bench.placed ? { ...state, bench: next, live } : stepBench(state, next, live);
    }
    case "dropHand": {
      const hand = state.bench.hand;
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state) || !hand) return state;
      const released = releaseHand(state.bench);
      const live = `${L4["l4.action.cancelPlace"]}: ${partLabel(hand.part)}.`;
      return hand.origin ? stepBench(state, released, `${live} ${seatedLine(hand.part, hand.origin)}`) : { ...state, bench: released, live };
    }
    case "moveEnd": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state) || !isPart(action.part) || (action.end !== "a" && action.end !== "b")) return state;
      const bench = releaseHand(state.bench);
      const seat = bench.placed[action.part];
      if (!seat) return state;
      const { [action.part]: _lifted, ...placed } = bench.placed;
      const hand: Hand = { part: action.part, a: action.end === "a" ? null : seat.a, b: action.end === "b" ? null : seat.b, next: action.end, origin: seat };
      return stepBench(state, { ...bench, placed, hand }, placePrompt(action.part, action.end));
    }
    case "flipLed": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state)) return state;
      const bench = releaseHand(state.bench);
      const seat = bench.placed.led;
      if (!seat) return state;
      const flipped: Seated = { a: seat.b, b: seat.a };
      return stepBench(state, { ...bench, placed: { ...bench.placed, led: flipped } }, seatedLine("led", flipped));
    }
    case "removePart": {
      if ((state.screen !== "s4" && state.screen !== "s5") || !controlsLive(state) || !isPart(action.part)) return state;
      const bench = releaseHand(state.bench);
      if (!bench.placed[action.part]) return state;
      const { [action.part]: _removed, ...placed } = bench.placed;
      return stepBench(state, { ...bench, placed }, `${L4["l4.action.removePart"]}: ${partLabel(action.part)}.`);
    }
    case "toggleBump": {
      if (state.screen !== "s5" || !state.attempt?.solved) return state;
      const bump = !state.bump;
      return { ...state, bump, live: bump ? L4["l4.s5.bumpLive"] : L4["l4.s5.beaconRestoredLive"] };
    }
    case "clearBoard": {
      if (state.screen !== "s5" || !controlsLive(state)) return state;
      // Nothing seated: the button rests (a part in hand is put back with Cancel, not here).
      if (Object.keys(state.bench.placed).length === 0) return state;
      return stepBench(state, { ...state.bench, placed: {}, hand: null }, `${L4["l4.s5.clearBoardBtn"]}.`);
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 } };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "deal": {
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      // The new setup is said once with the deal: the covered rows, and which rails the battery is wired to.
      return { ...next, live: [`${s5EntryText(next)} ${L4["l4.s5.neutralInitial"]}`, setupAria(next.bench)].filter(Boolean).join(" ") };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        const next = { ...state, skipped: true, bench: { ...state.bench, hand: null }, result: { outcome: "skipped" as const, xp: 0, kind: state.attempt?.kind ?? ("first" as const) } };
        return { ...next, live: s5View(next)?.text ?? "" };
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen and earned, and an unsolved attempt stays
      // exactly as assisted as it was.
      if (state.screen !== "s5" || !(state.attempt?.solved || state.result)) return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, lastDealt: state.lastDealt, deals: state.deals, best: state.best, attempt: state.attempt && !state.attempt.solved ? state.attempt : null };
    }
    default:
      return state;
  }
}
