// Build a Beacon, five screens (Section 1 lesson 4, item 643): the pure lesson model behind /qa/section1-l4, built to
// Leo's teaching contract and canonical copy 39a3f995.
//
//   S1 Explore   a bare breadboard and two continuity probes: find one connected pair and one unconnected pair
//   S2 Discover  across the trench? Predict, Why? (both unscored, explicit commits), Test (one reading inside a
//                half-row, one across the trench on one row, one between two rows of one column), Explain (one
//                reconcile pick opens Professor Ohmie's summary and Engineering depth)
//   S3 Model     the same board with an aligned cutaway: toggle it and inspect the row strip, the trench and the rails
//   S4 Guided    Professor Ohmie's worked build (resistor from the plus rail to row 3, LED from row 3 to row 5, jumper
//                from row 5 to the minus rail, then the switch on), then the learner places the LED and the return
//                jumper beside the seated resistor and switches on. The board is handed over with the switch off.
//   S5 Check     an open board, nothing marked: any electrically valid protected layout lights the beacon. Three board
//                setups; two opt-in hint levels. Assisted, practice and skipped runs never count as unaided mastery.
//
// One series loop throughout: two AA cells and a switch → supplied protective series resistor and red LED (either
// order, LED longer leg toward plus) → back to minus. board.ts judges it from connectivity alone: no values, no
// units, no schematics. Every rule Leo listed as "must never earn credit" is enforced here, in `step`, and pinned by
// lesson.test.ts. `step` is pure: the same state, action and random source always give the same next state, so two
// actions in one tick apply in order. Screens 4 and 5 start with the switch off: nothing lights, and nothing trips the
// safety cutoff, until the learner switches on. All learner-facing words come from the generated copy contract.

import { L4, L4_QUESTIONS, type L4Key } from "./contract";
import {
  LEFT_POWER,
  PART_IDS,
  RIGHT_POWER,
  colOf,
  evaluate,
  isHole,
  isPart,
  isRailHole,
  legAt,
  pairKind,
  rowOf,
  sameStrip,
  stripOf,
  type HoleId,
  type PairKind,
  type PartId,
  type Placement,
  type Power,
  type RailId,
  type Reading,
  type Seated,
} from "./board";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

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
export type Outcome = "unaided" | "assisted" | "practice" | "skipped";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt in place from the solved screen. */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip, a reset board or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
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
  /** Board setups dealt as a first or fresh attempt this session (a solve in a skipped run gives its setup back).
   * Kept across Replay from start. */
  seen: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | null;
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
 * either order, any row), or two rows of one main-grid column. A pair with a rail hole meets none. */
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

/** Unaided mastery: a first or fresh board setup, lit with no hint, in a run that skipped nothing. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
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
  if (s3.sawCutaway && !s3ZonesDone(s3)) return L4["l4.s3.nudgeZones"];
  if (!s3.sawCutaway && s3ZonesDone(s3)) return L4["l4.s3.nudgeCutaway"];
  return null;
}

/** Nothing of this screen's kit is left on the tray or in hand. */
const allSeated = (state: Lesson): boolean => trayParts(state).length === 0 && !state.bench.hand;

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
  if (res && sameStrip(res.a, res.b)) return "l4.s4.wrongSameRowResistor";
  if (w.reason === "ledOneStrip") return "l4.s4.wrongSameRowLed";
  if (w.reason === "reversed") return "l4.s4.wrongReversedLed";
  // A gap or a jumper across a part: named only once every part is down, and only while the resistor still sits
  // where Professor Ohmie put it (the line names row 3).
  const guidedSeat = !!res && res.a === GUIDED_RESISTOR.a && res.b === GUIDED_RESISTOR.b;
  return allSeated(state) && guidedSeat ? "l4.s4.wrongRowMismatch" : null;
}
export const s4Line = (state: Lesson): string | null => {
  const key = s4LineKey(state);
  return key ? L4[key] : null;
};

/** Screen 4 action chip for the learner's build. */
export function s4Prompt(state: Lesson): string {
  if (state.s4.done) return L4["l4.s4.promptSolved"];
  const r = reading(state.bench);
  if (r?.state === "cutoff") return r.wiring.kind === "short" ? L4["l4.s4.promptRemoveShort"] : L4["l4.s4.promptKeepResistor"];
  const tray = trayParts(state);
  if (allSeated(state) && !state.bench.switchOn) return L4["l4.s4.promptSwitchOn"];
  const led = tray.includes("led");
  const jumper = tray.includes("jumper1");
  return led && !jumper ? L4["l4.s4.promptLed"] : jumper && !led ? L4["l4.s4.promptJumper"] : L4["l4.s4.prompt"];
}

/** The line under a locked Screen 4 Continue. */
export const s4LockLine = (state: Lesson): string => (state.s4.demoDone ? L4["l4.s4.lockBuild"] : L4["l4.s4.lockContinue"]);
export const S4_STEP_LABELS: readonly string[] = [L4["l4.s4.step1Label"], L4["l4.s4.step2Label"], L4["l4.s4.step3Label"]];

/** Screen 5: what a person at the bench sees. The safety cutoff names what tripped it; nothing else is diagnosed. */
function s5NeutralKey(state: Lesson): L4Key {
  const a = state.attempt;
  if (!a?.touched) return "l4.s5.neutralInitial";
  const r = reading(state.bench);
  if (r?.state === "cutoff") return r.wiring.kind === "short" ? "l4.s5.rejectShort" : "l4.s5.rejectUnprotected";
  return "l4.s5.neutralDark";
}

/** Screen 5 hint for the board as it stands (only after the learner asked). Never names a hole or a row. */
export function s5Hint(state: Lesson): { level: 1 | 2; text: string } | null {
  const a = state.attempt;
  if (state.screen !== "s5" || !a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return { level: 1, text: L4["l4.s5.hint1"] };
  const r = reading(state.bench);
  if (!state.bench.switchOn || !r) return { level: 2, text: L4["l4.s5.hint2Switch"] };
  const w = r.wiring;
  if (w.kind === "short" || w.kind === "unprotected") return { level: 2, text: L4["l4.s5.hint2Cutoff"] };
  if (w.kind === "dark" && w.reason === "reversed") return { level: 2, text: L4["l4.s5.hint2Polarity"] };
  // A part with both legs joined is skipped: the resistor belongs in line with the LED, across separate strips.
  if (w.kind === "dark" && (w.reason === "ledOneStrip" || w.reason === "ledBypassed" || w.reason === "resistorBypassed")) return { level: 2, text: L4["l4.s5.hint2Cutoff"] };
  return { level: 2, text: L4["l4.s5.hint2Open"] };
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

const bestLine = (best: Lesson["best"]): string | null => (best === "unaided" ? L4["l4.s5.bestUnaided"] : best === "assisted" ? L4["l4.s5.bestAssisted"] : null);

/** Screen 5 entry line for a dealt attempt. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? L4["l4.s5.replayTextPracticeMastered"] : L4["l4.s5.replayTextPractice"];
  return a.viaDeal ? L4["l4.s5.replayTextFresh"] : L4["l4.s5.text"];
}

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  const outcome = state.result?.outcome ?? null;
  if (outcome === "skipped" && !a?.solved) {
    return { text: L4["l4.s5.skippedRecap"], line: "", solved: false, thisRun: L4["l4.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  if (!a) return null;
  const text = s5EntryText(state);
  if (!a.solved || !outcome) return { text, line: L4[s5NeutralKey(state)], solved: false, thisRun: null, best: null, dealLabel: null };
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start.
  if (outcome === "skipped") return { text, line: L4["l4.s5.skippedPriorSolved"], solved: true, thisRun: L4["l4.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  const unseenLeft = unseenVariants(state.seen).length > 0;
  if (outcome === "practice") {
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
  // Assisted: a fresh board setup is promised only while an unseen one is left.
  return {
    text,
    line: unseenLeft ? L4["l4.s5.solvedAssisted"] : L4["l4.s5.solvedAssistedExhausted"],
    solved: true,
    thisRun: L4["l4.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? L4["l4.s5.tryFreshBtn"] : L4["l4.s5.practiceAnotherBtn"],
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's board. Once unaided mastery is earned, or once every setup has appeared, the board is practice: it
 * can never pay XP again. Otherwise it is an unseen setup. No deal repeats the setup dealt last while another choice
 * exists. Every deal starts empty with the switch on: nothing seated, nothing in hand. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: false, hintLevel: 0, touched: false, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    bump: false,
    bench: variantBench(variant),
    seen: practice || state.seen.includes(variant) ? state.seen : [...state.seen, variant],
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
      return { ...state, screen, s4: FRESH_S4, bench: { ...BARE_BENCH, power: LEFT_POWER }, live: L4["l4.s4.entryLive"] };
    case "s5": {
      // An unsolved attempt (left by a skip) comes back as dealt and empty, still assisted if it was.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      const next = pending ? { ...state, attempt: { ...pending, touched: false, viaDeal: false }, result: null, bump: false, bench: variantBench(pending.variant) } : dealAttempt(state, false, random);
      const entered = { ...next, screen };
      return { ...entered, live: entered.attempt?.kind === "practice" ? `${s5EntryText(entered)} ${L4["l4.s5.neutralInitial"]}` : L4["l4.s5.entryLive"] };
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
    base = `${PROBE_NAMES[which]}.`;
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
function stepBench(state: Lesson, bench: Bench, live: string): Lesson {
  const lit = reading(bench)?.state === "lit";
  if (state.screen === "s4") {
    const next = { ...state, bench: lit ? { ...bench, hand: null } : bench, s4: { ...state.s4, done: lit } };
    const line = s4Line(next);
    return { ...next, live: [live, statusPill(next) + ".", line].filter(Boolean).join(" ") };
  }
  const a = state.attempt;
  if (!a) return state;
  const attempt: Attempt = { ...a, touched: true, solved: lit };
  if (!lit) {
    const next = { ...state, bench, attempt };
    return { ...next, live: [live, statusPill(next) + ".", L4[s5NeutralKey(next)]].filter(Boolean).join(" ") };
  }
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : outcome === "assisted" && state.best === null ? "assisted" : state.best;
  // A solve in a skipped run certifies nothing, so its setup is not used up: it can still be a fresh board later.
  const seen = outcome === "skipped" ? state.seen.filter((id) => id !== a.variant) : state.seen;
  const next = { ...state, bench: { ...bench, hand: null }, attempt, result, best, seen };
  const view = s5View(next);
  return { ...next, live: [live, view?.line, L4["l4.s5.beaconRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
}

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
  return stepBench(state, { ...bench, placed: { ...bench.placed, [hand.part]: seat }, hand: null }, seatedLine(hand.part, seat));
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
      const base = action.type === "inspect" ? s3Caption(s3) : `${s3.sawCutaway ? L4["l4.s3.chipCutawayDone"] : L4["l4.s3.chipCutawayNeeded"]}.`;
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
      if (Object.keys(state.bench.placed).length === 0 && !state.bench.hand) return state;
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
      return { ...next, live: `${s5EntryText(next)} ${L4["l4.s5.neutralInitial"]}` };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        return { ...state, skipped: true, bench: { ...state.bench, hand: null }, result: { outcome: "skipped", xp: 0, kind: state.attempt?.kind ?? "first" }, live: L4["l4.s5.skippedRecap"] };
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
