// Opening Night, five screens (Section 1 lesson 5, private desktop build): the pure lesson model behind
// /qa/section1-l5. One blanket fort story: friends arrive, the bumped entrance beacon is dark, the fort is relit.
//
//   S1 Explore   the dark fort entrance: switch the beacon on (it stays dark) AND inspect the bumped board
//   S2 Discover  a reversed LED and an off-row jumper: Predict, Why, then test under power (flip the LED first and see
//                the beacon stay dark, keep that fix, move the jumper), then one reconcile pick. Nothing is graded.
//   S3 Model     Professor Ohmie's four-point check, in order, on the same beacon
//   S4 Guided    Professor's worked check (cannot be rushed), then three single-fault rounds: clip on plastic, wrong
//                row, reversed LED
//   S5 Check     a changed two-fault beacon with no cues and two opt-in hint levels, then the fort relit and the
//                two-lamp tease
//
// The board is a real breadboard: ten rows, a five-hole strip on each side of the trench, and two power rails on each
// side. `evaluate` works the circuit out from the nets (union-find over rails and strips), so "lit" is an electrical
// fact and never a comparison with a stored answer: any protected series repair lights the beacon, and a bypassed
// resistor or a rail short trips the safety cutoff. No voltage, values, meters or schematics anywhere.
//
// Every "must never earn credit" rule of the teaching contract is enforced in `step` and pinned by lesson.test.ts.
// `step` is pure: the same state, action and random source always give the same next state. All learner-facing words
// come from the generated copy contract (Leo's canonical copy 99c77f4f).

import { L5, L5_QUESTIONS, type L5Key } from "./contract";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

// ── Board ─────────────────────────────────────────────────────────────────────

export const ROW_COUNT = 10;
/** Columns left to right: two rails, a–e, the trench, f–j, two rails. */
export const COLS = ["L+", "L-", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "R+", "R-"] as const;
export type Col = (typeof COLS)[number];
export type Side = "L" | "R";
/** A hole is its column then its row: "e4", "L+7". */
export type Hole = string;

export const hole = (col: Col, row: number): Hole => `${col}${row}`;
export function parseHole(h: Hole): { col: Col; row: number } | null {
  const m = /^(L\+|L-|R\+|R-|[a-j])(\d{1,2})$/.exec(h);
  if (!m) return null;
  const row = Number(m[2]);
  return row >= 1 && row <= ROW_COUNT ? { col: m[1] as Col, row } : null;
}
export const ALL_HOLES: readonly Hole[] = Array.from({ length: ROW_COUNT }, (_, r) => COLS.map((c) => hole(c, r + 1))).flat();
const isRail = (col: Col): boolean => col.length === 2;

/** The metal a hole belongs to: a whole rail, or one five-hole strip. Rails touch no strip unless a part joins them. */
export function netOf(h: Hole): string {
  const p = parseHole(h);
  if (!p) return `?${h}`;
  if (isRail(p.col)) return `rail:${p.col}`;
  return `strip:${p.row}${p.col <= "e" ? "L" : "R"}`;
}

export const LEAD_IDS = ["plus", "minus"] as const;
export type LeadId = (typeof LEAD_IDS)[number];
export type Grip = "copper" | "plastic";

/** Every movable end: both resistor legs, both LED legs, both ends of the return jumper. */
export const END_IDS = ["resA", "resB", "ledA", "ledB", "jmpA", "jmpB"] as const;
export type EndId = (typeof END_IDS)[number];

export interface Board {
  /** Which pair of rails the two power jumpers are pushed into. */
  side: Side;
  switchOn: boolean;
  /** What each battery clip grips on its power jumper: the bare copper tip or the plastic jacket. */
  clips: Record<LeadId, Grip>;
  ends: Record<EndId, Hole>;
  /** false: the LED's long leg is the ledA end. true: turned around, the long leg is the ledB end. */
  ledFlipped: boolean;
}

/** The fixed rail holes of the two power jumpers (bottom row, so no layout uses them). */
export const powerHole = (side: Side, lead: LeadId): Hole => hole(`${side}${lead === "plus" ? "+" : "-"}` as Col, ROW_COUNT);

/** The beacon as built in Build a Beacon: resistor from the plus rail to row `top`, LED long leg in row `top` and
 * short leg two rows down, return jumper from that row to the minus rail. */
export function goodBoard(side: Side, top: number): Board {
  const part: Col = side === "L" ? "c" : "h";
  const led: Col = side === "L" ? "e" : "f";
  return {
    side,
    switchOn: true,
    clips: { plus: "copper", minus: "copper" },
    ends: {
      resA: hole(`${side}+` as Col, top),
      resB: hole(part, top),
      ledA: hole(led, top),
      ledB: hole(led, top + 2),
      jmpA: hole(part, top + 2),
      jmpB: hole(`${side}-` as Col, top + 2),
    },
    ledFlipped: false,
  };
}

export type Fault = { type: "clip"; lead: LeadId } | { type: "move"; end: EndId; hole: Hole } | { type: "led" };

export function withFaults(board: Board, faults: readonly Fault[]): Board {
  const next: Board = { ...board, clips: { ...board.clips }, ends: { ...board.ends } };
  for (const f of faults) {
    if (f.type === "clip") next.clips[f.lead] = "plastic";
    else if (f.type === "move") next.ends[f.end] = f.hole;
    else next.ledFlipped = !next.ledFlipped;
  }
  return next;
}

export type Circuit = "lit" | "off" | "open" | "reversed" | "bypassed" | "unprotected" | "shorted";

/**
 * Works the circuit out from the nets. A clip joins its battery end to its rail only when it grips copper; the jumper
 * joins its two holes; the resistor joins its two holes; the LED conducts from its long leg to its short leg.
 *   off          the switch is open: nothing is powered and nothing is judged
 *   shorted      plus and minus are joined by bare metal
 *   unprotected  the LED sits forward across the cells with no resistor in its path
 *   bypassed     both LED legs share one strip, or plus reaches minus through the resistor with the LED left out
 *   lit          plus → resistor → LED forward → minus, in either series order
 *   reversed     that same path with the LED facing the wrong way
 *   open         some part of the path is missing
 * Only `lit` lights the beacon. `shorted` and `unprotected` trip the safety cutoff.
 */
export function evaluate(board: Board): Circuit {
  if (!board.switchOn) return "off";
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    if (p === undefined || p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const join = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const lead of LEAD_IDS) if (board.clips[lead] === "copper") join(lead === "plus" ? "P" : "N", netOf(powerHole(board.side, lead)));
  join(netOf(board.ends.jmpA), netOf(board.ends.jmpB));
  const same = (a: string, b: string) => find(a) === find(b);
  const r1 = netOf(board.ends.resA);
  const r2 = netOf(board.ends.resB);
  const anode = netOf(board.ledFlipped ? board.ends.ledB : board.ends.ledA);
  const cathode = netOf(board.ledFlipped ? board.ends.ledA : board.ends.ledB);

  if (same("P", "N")) return "shorted";
  if (same("P", anode) && same("N", cathode)) return "unprotected";
  if (same(anode, cathode)) return "bypassed";
  const through = (from: string, a: string, b: string, to: string) => (same(from, r1) && same(r2, a) && same(b, to)) || (same(from, r2) && same(r1, a) && same(b, to));
  // Series order one: plus, resistor, LED, minus. Order two: plus, LED, resistor, minus.
  const series = (first: string, second: string) =>
    through("P", first, second, "N") || (same("P", first) && ((same(second, r1) && same(r2, "N")) || (same(second, r2) && same(r1, "N"))));
  if (!same(r1, r2) && series(anode, cathode)) return "lit";
  if (!same(r1, r2) && series(cathode, anode)) return "reversed";
  if (!same(r1, r2) && ((same("P", r1) && same("N", r2)) || (same("P", r2) && same("N", r1)))) return "bypassed";
  return "open";
}

export const boardLit = (board: Board): boolean => evaluate(board) === "lit";
export const cutoff = (board: Board): boolean => {
  const c = evaluate(board);
  return c === "unprotected" || c === "shorted";
};

/** A wiring hazard on the board whatever the power is doing: what the cutoff would say with the switch on and both
 * clips on copper. `shorted` and `unprotected` only; null when restoring power would trip nothing. */
export type Hazard = "shorted" | "unprotected";
export function hazard(board: Board): Hazard | null {
  const c = evaluate({ ...board, switchOn: true, clips: { plus: "copper", minus: "copper" } });
  return c === "shorted" || c === "unprotected" ? c : null;
}
/** The same hazard while the board is de-energized (switch off or a clip on plastic), so nothing has tripped yet. No
 * prompt, hint, frame or live line may ask for power or copper while this stands: it would trip the cutoff. */
export const latentHazard = (board: Board): Hazard | null => (cutoff(board) ? null : hazard(board));
/** No hazard as the board stands, but the LED sits reversed straight across the rails with no resistor in its path:
 * turning it around would be an unprotected LED. No text may ask for a flip while this stands. */
export const flipHazard = (board: Board): boolean => !hazard(board) && hazard({ ...board, ledFlipped: !board.ledFlipped }) === "unprotected";

/** The one wiring fault of the board as it stands, if any: tripped now (`active`), waiting behind an open switch or a
 * clip on plastic (`latent`), or one LED flip away (`flip`). */
export type WiringFault = { kind: "active" | "latent" | "flip"; hazard: Hazard };
export function wiringFault(board: Board): WiringFault | null {
  const h = hazard(board);
  if (h) return { kind: cutoff(board) ? "active" : "latent", hazard: h };
  return flipHazard(board) ? { kind: "flip", hazard: "unprotected" } : null;
}

/** The four-point check, always in this order. */
export const CHECK_IDS = ["switch", "insulation", "row", "led"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** The earliest point of the check that fails for the board as it stands, or null when the beacon is lit. */
export function earliestFailing(board: Board): CheckId | null {
  // A rail short or an LED with no resistor comes before power and copper, tripped or still waiting: Check 1 or 2
  // must never send the learner to restore power into it.
  const h = hazard(board);
  if (h) return h === "shorted" ? "row" : "led";
  // A reversed LED across the rails with no resistor: Check 4 (the resistor in line) before anything else.
  if (flipHazard(board)) return "led";
  if (!board.switchOn) return "switch";
  if (board.clips.plus !== "copper" || board.clips.minus !== "copper") return "insulation";
  const c = evaluate(board);
  if (c === "lit") return null;
  return c === "reversed" || c === "unprotected" ? "led" : "row";
}

/** What the board as it stands needs, worked out from its connections alone and never from which part was touched or
 * in what order. A part is named only when the circuit says it is the one thing left:
 *   clip  a clip grips plastic, and copper alone would light the beacon
 *   row   the return jumper is off its row: one end sits in the powered minus rail, the other in a strip on the
 *         built side, and moving that strip end alone into the built row would light the beacon
 *   led   turning the LED around, and nothing else, would light the beacon
 *   open  anything else: no part is blamed */
export type Diagnosis = "lit" | "switch" | "unprotected" | "shorted" | "clip" | "row" | "led" | "open";
export function diagnose(board: Board, good: Board): Diagnosis {
  if (!board.switchOn) return "switch";
  const c = evaluate(board);
  if (c === "lit" || c === "unprotected" || c === "shorted") return c;
  if (LEAD_IDS.some((lead) => board.clips[lead] !== "copper")) return boardLit({ ...board, clips: { plus: "copper", minus: "copper" } }) ? "clip" : "open";
  const home = good.ends.jmpA;
  const minusRail = netOf(powerHole(board.side, "minus"));
  for (const [stripEnd, railEnd] of [["jmpA", "jmpB"], ["jmpB", "jmpA"]] as const) {
    const net = netOf(board.ends[stripEnd]);
    if (netOf(board.ends[railEnd]) !== minusRail || !net.startsWith("strip:") || net.slice(-1) !== netOf(home).slice(-1)) continue;
    if (boardLit({ ...board, ends: { ...board.ends, [stripEnd]: home } })) return "row";
  }
  if (boardLit({ ...board, ledFlipped: !board.ledFlipped })) return "led";
  return "open";
}

/** Movable things, for comparing two boards (the switch is not one of them). */
export type Element = `clip:${LeadId}` | `end:${EndId}` | "led";
export function changedElements(board: Board, from: Board): Element[] {
  const out: Element[] = [];
  for (const lead of LEAD_IDS) if (board.clips[lead] !== from.clips[lead]) out.push(`clip:${lead}`);
  for (const end of END_IDS) if (board.ends[end] !== from.ends[end]) out.push(`end:${end}`);
  if (board.ledFlipped !== from.ledFlipped) out.push("led");
  return out;
}

/** Every hole something sits in (the power jumpers' rail holes included). */
export function occupied(board: Board): Hole[] {
  return [...END_IDS.map((id) => board.ends[id]), powerHole(board.side, "plus"), powerHole(board.side, "minus")];
}
export const endAt = (board: Board, h: Hole): EndId | null => END_IDS.find((id) => board.ends[id] === h) ?? null;

/** Screens 2 and 3 use this beacon; Screen 4's rounds start from it. */
export const BENCH_BOARD: Board = goodBoard("L", 4);
/** Screen 2: a reversed LED and a return jumper one row off. */
const S2_GOOD: Board = BENCH_BOARD;
export const S2_FAULTS: readonly Fault[] = [{ type: "led" }, { type: "move", end: "jmpA", hole: "c7" }];
/** Screen 4: one fault per round, in the order of the check. */
export const ROUND_FAULTS: readonly Fault[] = [{ type: "clip", lead: "plus" }, { type: "move", end: "jmpA", hole: "c7" }, { type: "led" }];
export const ROUND_ELEMENT: readonly Element[] = ["clip:plus", "end:jmpA", "led"];
export const ROUNDS = ROUND_FAULTS.length;

/** Screen 5: the four changed two-fault beacons of the teaching contract. */
export const VARIANTS = {
  A: { side: "L", top: 6, faults: [{ type: "clip", lead: "plus" }, { type: "led" }] },
  B: { side: "R", top: 3, faults: [{ type: "move", end: "jmpA", hole: "h6" }, { type: "led" }] },
  C: { side: "L", top: 2, faults: [{ type: "clip", lead: "minus" }, { type: "move", end: "ledB", hole: "f4" }] },
  D: { side: "R", top: 7, faults: [{ type: "move", end: "resB", hole: "h6" }, { type: "led" }] },
} as const satisfies Record<string, { side: Side; top: number; faults: readonly [Fault, Fault] }>;
export type VariantId = keyof typeof VARIANTS;
export const VARIANT_IDS = Object.keys(VARIANTS) as VariantId[];
export const variantBoard = (id: VariantId): Board => withFaults(goodBoard(VARIANTS[id].side, VARIANTS[id].top), VARIANTS[id].faults);

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));

/** Fills a line of copy. A name that lands inside the sentence takes a lower-case first letter ("moved to row 4"),
 * unless it opens with an initialism ("LED longer leg"). */
export const fillLine = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (slot, key: string, at: number) => {
    const value = values[key];
    if (value === undefined) return slot;
    return at > 0 && /^[A-Z][a-z]/.test(value) ? value[0].toLowerCase() + value.slice(1) : value;
  });

// ── Names for assistive technology (all from the copy). They say what is where, never whether it is right. ──────

const RAIL_NAME: Record<string, L5Key> = { "L+": "l5.canvas.holeRailLeftPlus", "L-": "l5.canvas.holeRailLeftMinus", "R+": "l5.canvas.holeRailRightPlus", "R-": "l5.canvas.holeRailRightMinus" };
export function holeLabel(h: Hole): string {
  const p = parseHole(h);
  if (!p) return h;
  const rail = RAIL_NAME[p.col];
  return rail ? fill(L5[rail], { row: p.row }) : fill(L5["l5.canvas.holeGridAria"], { row: p.row, col: p.col });
}
export const longLegEnd = (board: Board): EndId => (board.ledFlipped ? "ledB" : "ledA");
export const shortLegEnd = (board: Board): EndId => (board.ledFlipped ? "ledA" : "ledB");
const LEG_NAME: Record<Exclude<EndId, "ledA" | "ledB">, L5Key> = { resA: "l5.part.resistorLeg1", resB: "l5.part.resistorLeg2", jmpA: "l5.part.jumperLeg1", jmpB: "l5.part.jumperLeg2" };
export function legLabel(board: Board, end: EndId): string {
  if (end === "ledA" || end === "ledB") return L5[end === longLegEnd(board) ? "l5.part.ledLongLeg" : "l5.part.ledShortLeg"];
  return L5[LEG_NAME[end]];
}
export const clipLabel = (lead: LeadId): string => L5[lead === "plus" ? "l5.clip.plusAria" : "l5.clip.minusAria"];
export const clipStateLabel = (board: Board, lead: LeadId): string =>
  fillLine(L5[board.clips[lead] === "copper" ? "l5.clip.stateCopper" : "l5.clip.stateJacket"], { clip: clipLabel(lead) });
const ledHoles = (board: Board) => ({ longHole: holeLabel(board.ends[longLegEnd(board)]), shortHole: holeLabel(board.ends[shortLegEnd(board)]) });
export const ledOrientationLabel = (board: Board): string => fillLine(L5["l5.part.ledOrientationAria"], ledHoles(board));
/** The power feed wire fixed in this hole, if one is. */
export const powerFeedAt = (board: Board, h: Hole): LeadId | null => LEAD_IDS.find((lead) => powerHole(board.side, lead) === h) ?? null;
/** A hole tile: its place, and the leg in it if there is one. */
export function holeTileLabel(board: Board, h: Hole): string {
  const end = END_IDS.find((id) => board.ends[id] === h);
  const feed = powerFeedAt(board, h);
  const part = end ? legLabel(board, end) : feed ? L5[feed === "plus" ? "l5.part.powerFeedPlus" : "l5.part.powerFeedMinus"] : null;
  return part ? fillLine(L5["l5.canvas.holeOccupiedAria"], { hole: holeLabel(h), part }) : holeLabel(h);
}
export const legPlaceLabel = (board: Board, end: EndId): string => fillLine(L5["l5.part.legPosAria"], { leg: legLabel(board, end), hole: holeLabel(board.ends[end]) });
export const SWITCH_NAME: Record<ScreenId, string> = {
  s1: L5["l5.s1.switchAria"],
  s2: L5["l5.s2.switchAria"],
  s3: L5["l5.canvas.switchAria"],
  s4: L5["l5.s4.switchAria"],
  s5: L5["l5.s5.switchAria"],
};

/** What one bench change did, said from the board before and the board after: the control that moved, where it is
 * now, and whether the beacon lit, went dark or stayed dark. It never says whether the move was a fix. */
export function changeLine(before: Board, after: Board): string | null {
  const wasLit = boardLit(before);
  const lit = boardLit(after);
  if (before.switchOn !== after.switchOn) return L5[!after.switchOn ? "l5.live.switchOff" : lit ? "l5.live.switchOnLit" : "l5.live.switchOnDark"];
  for (const lead of LEAD_IDS) {
    if (before.clips[lead] === after.clips[lead]) continue;
    const key: L5Key = after.clips[lead] === "copper" ? (lit ? "l5.clip.liveToCopperLit" : "l5.clip.liveToCopperDark") : wasLit ? "l5.clip.liveToJacketWentDark" : "l5.clip.liveToJacketDark";
    return fillLine(L5[key], { clip: clipLabel(lead) });
  }
  const outcome = <T,>(litKey: T, wentDark: T, dark: T): T => (lit ? litKey : wasLit ? wentDark : dark);
  if (before.ledFlipped !== after.ledFlipped) return fillLine(L5[outcome<L5Key>("l5.led.liveFlippedLit", "l5.led.liveFlippedWentDark", "l5.led.liveFlippedDark")], ledHoles(after));
  for (const end of END_IDS) {
    if (before.ends[end] === after.ends[end]) continue;
    return fillLine(L5[outcome<L5Key>("l5.part.liveMovedLit", "l5.part.liveMovedWentDark", "l5.part.liveMovedDark")], { leg: legLabel(after, end), hole: holeLabel(after.ends[end]) });
  }
  return null;
}

export const MODE_NAMES: Record<ScreenId, string> = {
  s1: L5["l5.mode.explore"],
  s2: L5["l5.mode.discover"],
  s3: L5["l5.mode.model"],
  s4: L5["l5.mode.guided"],
  s5: L5["l5.mode.check"],
};

// ── State ─────────────────────────────────────────────────────────────────────

export interface S1 {
  switchOn: boolean;
  /** The close-up has been opened at least once; and whether it is open now. */
  inspected: boolean;
  closeUp: boolean;
}

export type S2Step = "predict" | "why" | "test" | "explain";
export interface S2 {
  step: S2Step;
  /** The highlighted option. Moving it (arrow keys included) commits nothing: only the step button does. */
  predict: number | null;
  why: number | null;
  /** The LED alone was fixed and the beacon was seen dark with the switch on. Never cleared. */
  seenDark: boolean;
  /** Both repairs were tested under power: the dark first fix was seen and the beacon is lit. */
  tested: boolean;
  /** The test was lit on wiring other than the built beacon (any other protected loop). Screen 3 then says that its
   * check runs on the standard beacon. */
  equivalent: boolean;
  reconcile: number | null;
}

export interface S3 {
  /** Checkpoints visited, in order (0..4). */
  visited: number;
}

export interface S4 {
  /** Professor's worked check: 0 not started, 1 switch, 2 bare copper (the clip on plastic is found here). */
  modelStep: 0 | 1 | 2;
  /** Started with static steps (reduced motion): one press per step and nothing animates. */
  instant: boolean;
  /** Step 2 has finished showing. The rounds open only now, however fast the learner presses. */
  modelDone: boolean;
  round: number;
  /** The round on the bench was lit, protected, with the switch on. */
  roundDone: boolean;
}

/** first: the session's first independent beacon. fresh: a later beacon with a layout not seen yet. practice: unaided
 * mastery is already earned, or every layout already appeared this session, so this beacon can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
export type Outcome = "unaided" | "assisted" | "practice" | "skipped";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt by Try a fresh two-fault board / Practice another two-fault board. */
  viaDeal: boolean;
  /** A hint was shown on this layout, now or earlier in the session. Never cleared. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  touched: boolean;
  solved: boolean;
  /** Bench changes made on this beacon. A measure only. */
  moves: number;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  s1: S1;
  /** The board on the bench (Screens 2-5). */
  board: Board;
  /** The board the bench started from (Screen 4: this round's start). */
  start: Board;
  s2: S2;
  s3: S3;
  s4: S4;
  attempt: Attempt | null;
  /** Result of the solved attempt, or the skipped recap. */
  result: RunResult | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Layouts dealt as a first or fresh beacon this session (a skipped run gives its layout back). Kept across Replay
   * from start. */
  seen: VariantId[];
  /** Layouts a hint was shown on this session. A hinted layout is assisted whenever it comes back. */
  hinted: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: "unaided" | "assisted" | null;
  hintsShown: number;
  /** Polite live-region text for the latest change. */
  live: string;
}

export type Action =
  /** Screen 1 (the entrance beacon) and the bench switch on Screens 2, 4 and 5. */
  | { type: "toggleSwitch" }
  /** Screen 1: open or close the board close-up. */
  | { type: "inspect" }
  | { type: "toggleClip"; lead: LeadId }
  | { type: "moveEnd"; end: EndId; hole: Hole }
  | { type: "flipLed" }
  | { type: "pickPredict"; index: number }
  | { type: "pickWhy"; index: number }
  /** The rail's step button: commit Predict, commit Why, leave Test for Explain (Screen 2); next round (Screen 4). */
  | { type: "advance" }
  | { type: "reconcile"; index: number }
  /** Screen 3: a checkpoint hotspot (in order only) or the Check next point button. */
  | { type: "check"; index: number }
  | { type: "checkNext" }
  /** Watch Professor check. `instant` (reduced motion): static steps, one press each. Otherwise the press only starts
   * the check; step 2 and its end arrive by themselves. */
  | { type: "profCheck"; instant?: boolean }
  | { type: "profCheckAuto" }
  | { type: "profCheckDone" }
  | { type: "hint" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const FRESH_S1: S1 = { switchOn: false, inspected: false, closeUp: false };
const FRESH_S2: S2 = { step: "predict", predict: null, why: null, seenDark: false, tested: false, equivalent: false, reconcile: null };
const FRESH_S3: S3 = { visited: 0 };
const FRESH_S4: S4 = { modelStep: 0, instant: false, modelDone: false, round: 0, roundDone: false };
const S2_BOARD: Board = withFaults(BENCH_BOARD, S2_FAULTS);
export const roundBoard = (round: number): Board => withFaults(BENCH_BOARD, [ROUND_FAULTS[round]]);

export function startLesson(): Lesson {
  return {
    screen: "s1",
    s1: FRESH_S1,
    board: S2_BOARD,
    start: S2_BOARD,
    s2: FRESH_S2,
    s3: FRESH_S3,
    s4: FRESH_S4,
    attempt: null,
    result: null,
    skipped: false,
    seen: [],
    hinted: [],
    lastDealt: null,
    deals: 0,
    best: null,
    hintsShown: 0,
    live: "",
  };
}

// ── Gates ─────────────────────────────────────────────────────────────────────

/** Is the beacon on this screen lit? Screen 1 is always dark. */
export function isLit(state: Lesson): boolean {
  if (state.screen === "s1") return false;
  if (state.screen === "s5") return !!state.attempt?.solved;
  return boardLit(state.board);
}

export const s3Done = (s3: S3): boolean => s3.visited >= CHECK_IDS.length;

/** Which bench controls take input now. `led`: only the switch and the LED flip (Screen 2 before the dark first fix
 * has been seen). */
export function controls(state: Lesson): "none" | "switch" | "led" | "all" {
  switch (state.screen) {
    case "s1":
      return "switch";
    case "s2":
      if (state.s2.step !== "test" || state.s2.tested) return "none";
      return state.s2.seenDark ? "all" : "led";
    case "s3":
      return "none";
    case "s4":
      return state.s4.modelDone && !state.s4.roundDone ? "all" : "none";
    case "s5":
      return state.attempt && !state.attempt.solved && !state.result ? "all" : "none";
  }
}

/** The screen's own work is finished (Continue opens; Screen 5 has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return state.s1.switchOn && state.s1.inspected;
    case "s2":
      return state.s2.step === "explain" && state.s2.reconcile !== null;
    case "s3":
      return s3Done(state.s3);
    case "s4":
      return state.s4.modelDone && state.s4.round === ROUNDS - 1 && state.s4.roundDone;
    case "s5":
      return false;
  }
}

/** The rail's step button is ready. */
export function canAdvance(state: Lesson): boolean {
  if (state.screen === "s2") {
    if (state.s2.step === "predict") return state.s2.predict !== null;
    if (state.s2.step === "why") return state.s2.why !== null;
    return state.s2.step === "test" && state.s2.tested;
  }
  if (state.screen === "s4") return state.s4.roundDone && state.s4.round < ROUNDS - 1;
  return false;
}

/** Engineering depth opens only once its screen's work is done. */
export const depthOpen = (state: Lesson): boolean => (state.screen === "s2" || state.screen === "s3") && screenDone(state);

export const unseenVariants = (seen: readonly VariantId[]): VariantId[] => VARIANT_IDS.filter((id) => !seen.includes(id));

/** Unaided mastery: a first or fresh two-fault beacon, lit and protected with the switch on, with no hint on that
 * layout, in a run with no skipped screen. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

/** XP this session holds. It is the best single result, so a retry or a repeat can never add to it. */
export const sessionXp = (state: Lesson): number => (state.best === "unaided" ? UNAIDED_XP : state.best === "assisted" ? ASSISTED_XP : 0);

// ── Words ─────────────────────────────────────────────────────────────────────

export function boardPill(board: Board): string {
  const c = evaluate(board);
  if (c === "off") return L5["l5.status.beaconOff"];
  if (c === "unprotected" || c === "shorted") return L5["l5.status.cutoffTripped"];
  return c === "lit" ? L5["l5.status.beaconLit"] : L5["l5.status.beaconDark"];
}

export function statusPill(state: Lesson): string {
  if (state.screen === "s1") return state.s1.switchOn ? L5["l5.status.beaconDark"] : L5["l5.status.beaconOff"];
  if (state.screen === "s3") return L5["l5.status.beaconLit"];
  if (state.screen === "s5" && state.attempt?.solved) return L5["l5.status.beaconLit"];
  return boardPill(state.board);
}

export const PREDICT_KEY = L5_QUESTIONS.L5_S2_Predict.correctIndex;
export const WHY_KEY = L5_QUESTIONS.L5_S2_Why.correctIndex;
export const RECONCILE_KEY = L5_QUESTIONS.L5_S2_Reconcile.correctIndex;
export const UNSURE = 3;
export const PREDICT_OPTIONS: readonly string[] = [L5["l5.s2.predict.opt0"], L5["l5.s2.predict.opt1"], L5["l5.s2.predict.opt2"], L5["l5.s2.predict.opt3"]];
export const WHY_OPTIONS: readonly string[] = [L5["l5.s2.why.opt0"], L5["l5.s2.why.opt1"], L5["l5.s2.why.opt2"], L5["l5.s2.why.opt3"]];
export const RECONCILE_OPTIONS: readonly string[] = [L5["l5.s2.reconcile.opt0"], L5["l5.s2.reconcile.opt1"]];

/** One of the 16 Predict and Why pairs to its feedback line. Never a penalty. */
export function s2FeedbackKey(predict: number, why: number): L5Key {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "l5.s2.fb.bothMatched" : why === UNSURE ? "l5.s2.fb.outcomeUncertainWhy" : "l5.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "l5.s2.fb.uncertainWithReason" : "l5.s2.fb.uncertainExplored";
  return whyKey ? "l5.s2.fb.reasonOnly" : "l5.s2.fb.neitherMatched";
}

const CUTOFF_KEY = (c: Circuit): L5Key | null => (c === "unprotected" ? "l5.s5.rejectUnprotected" : c === "shorted" ? "l5.s5.rejectShort" : null);

/** Screen 2 Test, switch on and beacon dark: what the board as it stands still needs (`diagnose`). The jumper is
 * named only when one end sits in the powered minus rail, the other in a left strip, and moving that end alone into
 * row 6 lights the beacon. A wrong rail, an end across the trench or a reversed LED all stay neutral. */
const HAZARD_OFF_KEY: Record<Hazard, L5Key> = { shorted: "l5.s5.warnShortOff", unprotected: "l5.s5.warnUnprotectedOff" };
type S2Need = "cutoff" | "jumper" | "clip" | "open";
function s2Need(board: Board): S2Need | null {
  const d = diagnose(board, S2_GOOD);
  if (d === "switch" || d === "lit") return null;
  if (d === "unprotected" || d === "shorted") return "cutoff";
  return d === "clip" ? "clip" : d === "row" ? "jumper" : "open";
}

export function s2Prompt(state: Lesson): string | null {
  // Once both repairs were tested under power there is nothing left to ask for.
  if (state.s2.tested) return null;
  // The cutoff as tripped, then a hazard waiting behind an open switch or a clip on plastic, before any ask for power.
  if (cutoff(state.board)) return L5["l5.s2.test.promptCutoff"];
  if (latentHazard(state.board)) return L5["l5.s2.test.promptBeforePower"];
  if (flipHazard(state.board)) return L5["l5.s2.test.promptBeforeFlip"];
  if (!state.board.switchOn) return L5["l5.s2.test.promptSwitchOn"];
  if (!state.s2.seenDark) return L5["l5.s2.test.prompt"];
  const need = s2Need(state.board);
  if (need === "clip") return L5["l5.s2.test.promptClipCopper"];
  return need === "jumper" ? L5["l5.s2.test.promptJumper"] : L5["l5.s2.test.promptStillOpen"];
}

/** Screen 2 Test: the paragraph above the prompt, for the board as it stands. The starting instruction (flip with the
 * power on) shows only until the dark first fix was seen, and never beside a wiring fault. */
export function s2TextKey(state: Lesson): L5Key {
  if (state.s2.tested) return "l5.s2.test.textDone";
  if (wiringFault(state.board)) return "l5.s2.test.textHazard";
  if (!state.s2.seenDark) return "l5.s2.test.text";
  return s2Need(state.board) === "jumper" ? "l5.s2.test.textAfterFlip" : "l5.s2.test.textChanged";
}

/** Screen 2 lit on wiring other than the built beacon. */
const s2OffReference = (board: Board): boolean => board.ledFlipped || changedElements(board, S2_GOOD).length > 0;

/** Screen 3's opening text: the same beacon, or the standard one after an alternate Screen 2 repair. */
export const s3TextKey = (state: Lesson): L5Key => (state.s2.equivalent ? "l5.s3.textFromEquivalent" : "l5.s3.text");

/** Screen 2 Test: the one line for the board as it stands, or null. */
export function s2LineKey(state: Lesson): L5Key | null {
  if (state.screen !== "s2" || state.s2.step !== "test") return null;
  // The beacon lit the intended way (the LED flipped back, the jumper seated home, nothing else moved) names those
  // two fixes. Any other protected loop gets the line that names none.
  if (state.s2.tested) return s2OffReference(state.board) ? "l5.s2.liveEquivalentLit" : "l5.s2.liveBothFixedLit";
  if (cutoff(state.board)) return "l5.s2.test.nudgeCutoff";
  const waiting = latentHazard(state.board);
  if (waiting) return HAZARD_OFF_KEY[waiting];
  if (flipHazard(state.board)) return "l5.s5.warnFlipUnprotected";
  if (!state.board.switchOn) return "l5.s2.test.nudgeSwitchOn";
  const need = s2Need(state.board);
  if (!state.s2.seenDark || need === null) return null;
  return need === "jumper" ? "l5.s2.test.nudgeSecondFault" : need === "clip" ? "l5.s2.test.nudgeClipPlastic" : "l5.s2.test.nudgeStillOpen";
}

const CHECK_BTN: readonly L5Key[] = ["l5.s3.check1Btn", "l5.s3.check2Btn", "l5.s3.check3Btn", "l5.s3.check4Btn"];
const CHECK_CAPTION: readonly L5Key[] = ["l5.s3.check1Caption", "l5.s3.check2Caption", "l5.s3.check3Caption", "l5.s3.check4Caption"];
export const CHECK_LABELS: readonly string[] = CHECK_BTN.map((k) => L5[k]);
export const CHECK_CAPTIONS: readonly string[] = CHECK_CAPTION.map((k) => L5[k]);

const ROUND_TEXT: readonly L5Key[] = ["l5.s4.round1Text", "l5.s4.round2Text", "l5.s4.round3Text"];
const ROUND_PROMPT: readonly L5Key[] = ["l5.s4.round1Prompt", "l5.s4.round2Prompt", "l5.s4.round3Prompt"];
const ROUND_SUCCESS: readonly L5Key[] = ["l5.s4.round1Success", "l5.s4.round2Success", "l5.s4.round3Success"];
const ROUND_CHIP: readonly (readonly [L5Key, L5Key])[] = [
  ["l5.s4.chipRound1Needed", "l5.s4.chipRound1Done"],
  ["l5.s4.chipRound2Needed", "l5.s4.chipRound2Done"],
  ["l5.s4.chipRound3Needed", "l5.s4.chipRound3Done"],
];

/** Screen 4: the three round chips. */
export function s4Chips(state: Lesson): { text: string; done: boolean; current: boolean }[] {
  const { round, roundDone, modelDone } = state.s4;
  return ROUND_CHIP.map(([needed, done], i) => {
    const isDone = i < round || (i === round && roundDone);
    return { text: L5[isDone ? done : needed], done: isDone, current: modelDone && i === round && !roundDone };
  });
}

/** Screen 4: the one diagnosis of the round as it stands. Everything the round says and shows comes from it.
 *   done         the beacon is lit
 *   clean        the round's own fault is the one thing left (the plus clip alone on plastic; the jumper off its row;
 *                the LED the wrong way round), wherever sound parts sit inside their own strips and rails
 *   switch       the switch is off
 *   unprotected  the LED has no resistor in line (safety cutoff)
 *   shorted      a rail short (safety cutoff)
 *   shortedOff, unprotectedOff  the same two hazards with the power cut (switch off or a clip on plastic): fix the
 *                wiring before restoring power
 *   flipUnprotected  the LED sits reversed across the rails with no resistor: the resistor goes in line before a flip
 *   clip         copper alone would light it, and it is not round 1's own plus clip alone
 *   other        anything else */
export type S4Diagnosis = "done" | "clean" | "switch" | "unprotected" | "shorted" | "unprotectedOff" | "shortedOff" | "flipUnprotected" | "clip" | "other";
export function s4Diagnosis(state: Lesson): S4Diagnosis | null {
  const { s4, board } = state;
  if (state.screen !== "s4" || !s4.modelDone) return null;
  if (s4.roundDone) return "done";
  const active = evaluate(board);
  if (active === "shorted" || active === "unprotected") return active;
  const waiting = hazard(board);
  if (waiting) return `${waiting}Off`;
  if (hazard({ ...board, ledFlipped: !board.ledFlipped }) === "unprotected") return "flipUnprotected";
  const d = diagnose(board, BENCH_BOARD);
  if (d === "switch" || d === "unprotected" || d === "shorted") return d;
  if (d === "clip") return s4.round === 0 && board.clips.plus === "plastic" && board.clips.minus === "copper" ? "clean" : "clip";
  if ((d === "row" && s4.round === 1) || (d === "led" && s4.round === 2)) return "clean";
  return "other";
}

/** The strips the LED's longer and short legs sit in. */
const ledNets = (board: Board): string => `${netOf(board.ends[longLegEnd(board)])}>${netOf(board.ends[shortLegEnd(board)])}`;
/** The strips or rails a two-ended part joins, whichever end is where. */
const pairNets = (board: Board, a: EndId, b: EndId): string => [netOf(board.ends[a]), netOf(board.ends[b])].sort().join("=");
/** The loop as wired: the resistor's and the jumper's strips and the LED's by leg. A part slid along its own strip or
 * rail leaves it unchanged. */
const loopNets = (board: Board): string => `${pairNets(board, "resA", "resB")}|${ledNets(board)}|${pairNets(board, "jmpA", "jmpB")}`;

/** A finished round's line. A round names its own fix only when that fix is what the board shows:
 *   round 2  the resistor, the LED by leg and the jumper sit in the built strips and rails (a slide along one is the
 *            same wiring); any other protected lit board is the equivalent line
 *   round 3  the LED was flipped and its legs are not back in the strips they were dealt in, or its legs sit in the
 *            built strips (turned around by hand); a loop rerouted around the reversed LED is the equivalent line */
function s4SuccessKey(state: Lesson): L5Key {
  const { s4, board, start } = state;
  if (s4.round === 1) return loopNets(board) === loopNets(BENCH_BOARD) ? "l5.s4.round2Success" : "l5.s4.round2SuccessEquivalent";
  if (s4.round === ROUNDS - 1) return (!board.ledFlipped && ledNets(board) !== ledNets(start)) || ledNets(board) === ledNets(BENCH_BOARD) ? "l5.s4.round3Success" : "l5.s4.round3SuccessEquivalent";
  return ROUND_SUCCESS[s4.round];
}

/** What each diagnosis off the round's own fault says and frames. `zone` is a point of the check, or the whole hole
 * area with every rail ("board"), or nothing. */
export type S4Zone = CheckId | "board" | null;
const S4_OFF: Record<Exclude<S4Diagnosis, "done" | "clean">, { prompt: L5Key; line: L5Key; zone: S4Zone }> = {
  switch: { prompt: "l5.s4.promptSwitchOn", line: "l5.s4.wrongSwitchOff", zone: "switch" },
  unprotected: { prompt: "l5.s2.test.promptCutoff", line: "l5.s4.wrongUnprotected", zone: "led" },
  shorted: { prompt: "l5.s2.test.promptCutoff", line: "l5.s5.rejectShort", zone: "board" },
  shortedOff: { prompt: "l5.s2.test.promptBeforePower", line: "l5.s5.warnShortOff", zone: "board" },
  unprotectedOff: { prompt: "l5.s2.test.promptBeforePower", line: "l5.s5.warnUnprotectedOff", zone: "led" },
  flipUnprotected: { prompt: "l5.s2.test.promptBeforeFlip", line: "l5.s5.warnFlipUnprotected", zone: "led" },
  clip: { prompt: "l5.s2.test.promptClipCopper", line: "l5.s4.wrongClipPlastic", zone: "insulation" },
  other: { prompt: "l5.s2.test.promptStillOpen", line: "l5.s4.wrongOtherPart", zone: null },
};
const ROUND_ZONE: readonly CheckId[] = ["insulation", "row", "led"];

export interface S4View {
  diagnosis: S4Diagnosis | null;
  /** Professor Ohmie's text. */
  text: string;
  prompt: string | null;
  /** The feedback line, also the live line's second half. */
  lineKey: L5Key | null;
  line: { tone: "ok" | "hint"; text: string } | null;
  zone: S4Zone;
}

/** Screen 4: Professor's text, the prompt, the framed region and the feedback line, all from `s4Diagnosis`. The
 * round's own words stay only while its own fault is the one thing left (and once it is lit). */
export function s4View(state: Lesson): S4View {
  const { s4 } = state;
  const diagnosis = s4Diagnosis(state);
  if (diagnosis === null) return { diagnosis, text: L5["l5.s4.textModel"], prompt: null, lineKey: null, line: null, zone: null };
  if (diagnosis === "done") {
    // A lit round asks for nothing more: Professor's text is the done line in every round, however it was lit.
    const lineKey = s4SuccessKey(state);
    return { diagnosis, text: L5["l5.s4.textDone"], prompt: null, lineKey, line: { tone: "ok", text: L5[lineKey] }, zone: null };
  }
  if (diagnosis === "clean") return { diagnosis, text: L5[ROUND_TEXT[s4.round]], prompt: L5[ROUND_PROMPT[s4.round]], lineKey: null, line: null, zone: ROUND_ZONE[s4.round] };
  const off = S4_OFF[diagnosis];
  // A wiring fault takes the paragraph too: "the four-point check in order" would start with power and copper.
  return { diagnosis, text: L5[wiringFault(state.board) ? "l5.s2.test.textHazard" : "l5.s4.textChanged"], prompt: L5[off.prompt], lineKey: off.line, line: { tone: "hint", text: L5[off.line] }, zone: off.zone };
}

/** Screen 4: the one line for the round as it stands: its success, or what is in the way, or null. */
export const s4LineKey = (state: Lesson): L5Key | null => s4View(state).lineKey;

const HINT2: Record<CheckId, L5Key> = { switch: "l5.s5.hint2Switch", insulation: "l5.s5.hint2Insulation", row: "l5.s5.hint2Row", led: "l5.s5.hint2Led" };

/** Screen 5 hint for the beacon as it stands (only after the learner asked). Level 2 names the earliest failing point
 * of the check, never a part, a hole or a count. */
export function s5Hint(state: Lesson): { level: 1 | 2; text: string; check: CheckId | null } | null {
  const a = state.attempt;
  if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 0) return null;
  // A wiring fault comes before the checklist in both hints: tripped, waiting behind the switch or a clip, or one
  // flip away (Leo e6501). The moment it clears, the usual hint is back.
  const fault = wiringFault(state.board);
  if (a.hintLevel === 1) return { level: 1, text: L5[fault ? "l5.s5.hint1Hazard" : "l5.s5.hint1"], check: null };
  if (fault) return fault.hazard === "shorted" ? { level: 2, text: L5["l5.s5.hint2Short"], check: "row" } : { level: 2, text: L5["l5.s5.hint2Unprotected"], check: "led" };
  const check = earliestFailing(state.board);
  return check ? { level: 2, text: L5[HINT2[check]], check } : { level: 1, text: L5["l5.s5.hint1"], check: null };
}

/** Screen 5 entry line for a dealt attempt: the fault's own paragraph while a wiring fault stands. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return L5["l5.s5.text"];
  if (!a.solved && !state.result && wiringFault(state.board)) return L5["l5.s2.test.textHazard"];
  if (a.kind === "practice") return state.best === "unaided" ? L5["l5.s5.replayTextPracticeMastered"] : L5["l5.s5.replayTextPractice"];
  return a.viaDeal ? L5["l5.s5.replayTextFresh"] : L5["l5.s5.text"];
}

/** Screen 5's prompt: the two-fault ask, or the fault's own ask while a wiring fault stands. */
export function s5Prompt(state: Lesson): string {
  const fault = state.attempt && !state.attempt.solved && !state.result ? wiringFault(state.board) : null;
  if (!fault) return L5["l5.s5.prompt"];
  return L5[fault.kind === "active" ? "l5.s2.test.promptCutoff" : fault.kind === "latent" ? "l5.s2.test.promptBeforePower" : "l5.s2.test.promptBeforeFlip"];
}

/** Screen 5 while unsolved: only what a person at the bench sees. One fault left or two read the same. */
export function s5ObservationKey(state: Lesson): L5Key {
  const stop = CUTOFF_KEY(evaluate(state.board));
  if (stop) return stop;
  const waiting = latentHazard(state.board);
  if (waiting) return HAZARD_OFF_KEY[waiting];
  if (flipHazard(state.board)) return "l5.s5.warnFlipUnprotected";
  return state.attempt?.touched ? "l5.s5.neutralStillDark" : "l5.s5.neutralInitial";
}

export interface S5Result {
  line: string;
  tone: "ok" | "hint";
  solved: boolean;
  thisRun: string;
  best: string | null;
  /** Label of the next-beacon button, or null when only Replay from start is offered. */
  dealLabel: string | null;
}

const bestLine = (best: Lesson["best"]): string | null => (best === "unaided" ? L5["l5.s5.bestUnaided"] : best === "assisted" ? L5["l5.s5.bestAssisted"] : null);

/** The recap of a Screen 5 skip. Unaided mastery comes first: +30 is already saved and every later round is practice,
 * however many layouts are unseen. Otherwise the skipped layout comes back on the next run, so nothing is left to
 * earn on only when the skipped beacon was practice and every layout has appeared. */
const skipRecapLine = (state: Lesson): string =>
  L5[state.best === "unaided" ? "l5.s5.skippedRecapMastered" : state.attempt?.kind === "practice" && unseenVariants(state.seen).length === 0 ? "l5.s5.skippedRecapExhausted" : "l5.s5.skippedRecap"];

/** Screen 5 once the run has a result: the solve, or the skipped recap. Null while the beacon is being repaired. */
export function s5Result(state: Lesson): S5Result | null {
  if (state.screen !== "s5" || !state.result) return null;
  const a = state.attempt;
  const outcome = state.result.outcome;
  const unseenLeft = unseenVariants(state.seen).length > 0;
  // A skipped run: the recap, or its exhausted twin once every layout has appeared (nothing fresh is left to earn on).
  if (!a?.solved) return { line: skipRecapLine(state), tone: "hint", solved: false, thisRun: L5["l5.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  if (outcome === "skipped") return { line: L5[state.best === "unaided" ? "l5.s5.skippedPriorSolvedMastered" : unseenLeft ? "l5.s5.skippedPriorSolved" : "l5.s5.skippedPriorSolvedExhausted"], tone: "hint", solved: true, thisRun: L5["l5.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  if (outcome === "practice") {
    // Practice says what happened on this attempt: hints count only if one was opened now. The mastered lines are
    // for a +30 session only.
    const mastered = state.best === "unaided";
    const hints = a.hintLevel > 0;
    const line = mastered
      ? hints
        ? L5["l5.s5.solvedPracticeMasteredAssisted"]
        : L5["l5.s5.solvedPracticeMasteredNoHint"]
      : hints
        ? L5["l5.s5.solvedPracticeAssisted"]
        : L5["l5.s5.solvedPracticeNoHint"];
    return { line, tone: hints ? "hint" : "ok", solved: true, thisRun: mastered ? L5["l5.s5.xpPracticeMastered"] : L5["l5.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: L5["l5.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { line: L5["l5.s5.solvedUnaided"], tone: "ok", solved: true, thisRun: L5["l5.s5.xpUnaided"], best: null, dealLabel: L5["l5.s5.practiceAnotherBtn"] };
  // Assisted: a fresh beacon is promised only while an unseen layout is left. An earlier unaided best stays shown.
  return {
    line: unseenLeft ? L5["l5.s5.solvedAssisted"] : L5["l5.s5.solvedAssistedExhausted"],
    tone: "hint",
    solved: true,
    thisRun: L5["l5.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? L5["l5.s5.tryFreshBtn"] : L5["l5.s5.practiceAnotherBtn"],
  };
}

/** The fault banner (Screens 2, 4 and 5 while the bench takes input): the status words and the warning line of the
 * wiring fault that stands, for a window where the status pill and the rail's line can be out of view. Sighted only:
 * the live region already says the same line once. */
export function faultBanner(state: Lesson): { kind: WiringFault["kind"]; header: string; lineKey: L5Key } | null {
  if (!benchScreen(state) || controls(state) !== "all") return null;
  const fault = wiringFault(state.board);
  if (!fault) return null;
  const lineKey = state.screen === "s2" ? s2LineKey(state) : state.screen === "s4" ? s4LineKey(state) : s5ObservationKey(state);
  if (!lineKey) return null;
  return { kind: fault.kind, header: L5[fault.kind === "active" ? "l5.status.cutoffTripped" : "l5.status.wiringFaultOff"], lineKey };
}

/** Every instruction the rail shows for the bench as it stands (Screens 2, 4 and 5), top to bottom, as copy keys. The
 * safety tests read the whole stack, so no paragraph can contradict the warning under it. */
export function instructionKeys(state: Lesson): L5Key[] {
  const keyOf = (text: string | null | undefined): L5Key | null => (text ? ((Object.keys(L5) as L5Key[]).find((k) => L5[k] === text) ?? null) : null);
  const keys: (L5Key | null)[] = [];
  if (state.screen === "s2" && state.s2.step === "test") keys.push(s2TextKey(state), keyOf(s2Prompt(state)), s2LineKey(state));
  else if (state.screen === "s4") {
    const v = s4View(state);
    keys.push(keyOf(v.text), keyOf(v.prompt), v.lineKey);
  } else if (state.screen === "s5" && state.attempt && !state.result) keys.push(keyOf(s5EntryText(state)), keyOf(s5Prompt(state)), s5ObservationKey(state), keyOf(s5Hint(state)?.text));
  return keys.filter((k): k is L5Key => !!k);
}

/** The learning measures the playbook asks for, as plain values (nothing is sent anywhere from the QA route). */
export function learningMeasures(state: Lesson) {
  const a = state.attempt;
  return {
    predictFirstAttemptHeld: state.s2.predict === null || state.s2.step === "predict" ? null : state.s2.predict === PREDICT_KEY,
    explainFirstAttemptFits: state.s2.reconcile === null ? null : state.s2.reconcile === RECONCILE_KEY,
    transferOutcome: state.result?.outcome ?? null,
    hintLevel: a?.hintLevel ?? 0,
    hintsShown: state.hintsShown,
    replayUpgrade: !!a && a.viaDeal && state.result?.outcome === "unaided",
    completed: !!a?.solved && !state.skipped,
    moves: a?.moves ?? 0,
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
const say = (...parts: (string | null | undefined)[]): string => parts.filter(Boolean).join(" ");

/** Deal Screen 5's two-fault beacon. Once unaided mastery is earned, or once every layout has appeared, the beacon is
 * practice: it can never pay XP again. Otherwise it is an unseen layout. No deal repeats the layout dealt last while
 * another choice exists. A layout a hint was ever shown on comes back assisted. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: state.hinted.includes(variant), hintLevel: 0, touched: false, solved: false, moves: 0 };
  const board = variantBoard(variant);
  return {
    ...state,
    attempt,
    result: null,
    board,
    start: board,
    seen: practice || state.seen.includes(variant) ? state.seen : [...state.seen, variant],
    lastDealt: variant,
    deals: state.deals + 1,
  };
}

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      return { ...state, screen, s2: FRESH_S2, board: S2_BOARD, start: S2_BOARD, live: L5["l5.s2.entryLive"] };
    case "s3":
      // Screen 3 always runs on the standard beacon; after an alternate Screen 2 repair the entry line says so.
      return { ...state, screen, s3: FRESH_S3, board: BENCH_BOARD, start: BENCH_BOARD, live: state.s2.equivalent ? L5["l5.s3.textFromEquivalent"] : L5["l5.s3.entryLive"] };
    case "s4":
      return { ...state, screen, s4: FRESH_S4, board: roundBoard(0), start: roundBoard(0), live: L5["l5.s4.entryLive"] };
    case "s5": {
      // An unsolved attempt (left by a skip) comes back as dealt: the same layout, still assisted if it was hinted.
      const pending = state.attempt && !state.attempt.solved ? state.attempt : null;
      let next: Lesson;
      if (pending) {
        const board = variantBoard(pending.variant);
        const counts = pending.kind !== "practice" && !state.seen.includes(pending.variant);
        next = { ...state, attempt: { ...pending, touched: false, viaDeal: false, hintLevel: 0, assisted: pending.assisted || state.hinted.includes(pending.variant) }, result: null, board, start: board, seen: counts ? [...state.seen, pending.variant] : state.seen };
      } else next = dealAttempt(state, false, random);
      const entered: Lesson = { ...next, screen };
      return { ...entered, live: entered.attempt?.kind === "practice" ? say(s5EntryText(entered), L5["l5.s5.neutralInitial"]) : L5["l5.s5.entryLive"] };
    }
    default:
      return { ...state, screen };
  }
}

/** A bench change on Screens 2, 4 and 5. Nothing is described in invented words: the live line is what the change
 * did (changeLine, from the board before and after), the cutoff status if it tripped, and the screen's own line for
 * the board as it now stands. */
function stepBoardChange(state: Lesson, board: Board): Lesson {
  // One thing is said once: what the change did, then at most one line about the board. The status pill is not
  // repeated (the action line already says lit or dark, and the cutoff lines name the cutoff themselves).
  const moved = changeLine(state.board, board);
  const lit = boardLit(board);

  if (state.screen === "s2") {
    // The dark first fix: only the LED has been turned (nothing else can move yet), the switch is on, and the beacon
    // is dark because the loop is still open at the jumper.
    const darkFirstFix = !state.s2.seenDark && board.switchOn && !board.ledFlipped && evaluate(board) === "open";
    const seenDark = state.s2.seenDark || darkFirstFix;
    const tested = seenDark && lit;
    const next: Lesson = { ...state, board, s2: { ...state.s2, seenDark, tested, equivalent: tested && s2OffReference(board) } };
    const key = s2LineKey(next);
    // Lit is said once: the tested line alone.
    return { ...next, live: next.s2.tested && key ? L5[key] : say(moved, key ? L5[key] : null) };
  }

  if (state.screen === "s4") {
    const next: Lesson = { ...state, board, s4: { ...state.s4, roundDone: lit } };
    const key = s4LineKey(next);
    // A finished round is its success line alone. Round 3's own line does not say the beacon lit, so the status is
    // said ahead of it (Fable P3-4).
    return { ...next, live: lit && key ? say(key === "l5.s4.round3Success" ? L5["l5.status.beaconLit"] : null, L5[key]) : say(moved, key ? L5[key] : null) };
  }

  // Screen 5.
  const a = state.attempt;
  if (!a) return state;
  const attempt: Attempt = { ...a, touched: true, solved: lit, moves: a.moves + 1 };
  if (!lit) {
    const next: Lesson = { ...state, board, attempt };
    // A partial repair speaks only the hardware action; the neutral line stays on screen. A cutoff, or the same
    // hazard waiting with the power cut, adds its line.
    // An open hint whose text changed (Hint 1 for a fault or back, Hint 2 naming another point) is said once, after them; unchanged, it is not said
    // again.
    const was = s5Hint(state);
    const now = s5Hint(next);
    const hintChanged = now && was && now.text !== was.text ? now.text : null;
    return { ...next, live: say(moved, wiringFault(board) ? L5[s5ObservationKey(next)] : null, hintChanged) };
  }
  const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : "unaided";
  const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" ? ASSISTED_XP : 0, kind: a.kind };
  const best: Lesson["best"] = outcome === "unaided" ? "unaided" : outcome === "assisted" && state.best === null ? "assisted" : state.best;
  // A solved layout has been worked, so it stays seen even in a skipped run: it can never come back as a fresh
  // beacon for +30.
  const next: Lesson = { ...state, board, attempt, result, best };
  const view = s5Result(next);
  return { ...next, live: say(L5["l5.s5.fortRelitLive"], view?.line, view?.thisRun) };
}

const benchScreen = (state: Lesson): boolean => state.screen === "s2" || state.screen === "s4" || state.screen === "s5";

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  switch (action.type) {
    case "toggleSwitch": {
      if (state.screen === "s1") {
        const switchOn = !state.s1.switchOn;
        const s1 = { ...state.s1, switchOn };
        const both = switchOn && s1.inspected;
        return { ...state, s1, live: switchOn ? (both ? L5["l5.s1.afterBoth"] : L5["l5.s1.liveSwitchOnDark"]) : L5["l5.live.switchOff"] };
      }
      if (!benchScreen(state) || controls(state) === "none") return state;
      return stepBoardChange(state, { ...state.board, switchOn: !state.board.switchOn });
    }
    case "inspect": {
      if (state.screen !== "s1") return state;
      const closeUp = !state.s1.closeUp;
      const s1 = { ...state.s1, closeUp, inspected: state.s1.inspected || closeUp };
      if (!closeUp) return { ...state, s1, live: s1.switchOn ? L5["l5.s1.afterBoth"] : L5["l5.s1.lockContinue"] };
      return { ...state, s1, live: say(L5["l5.s1.liveInspected"], s1.switchOn ? L5["l5.s1.afterBoth"] : null) };
    }
    case "toggleClip": {
      if (!benchScreen(state) || controls(state) !== "all") return state;
      const grip: Grip = state.board.clips[action.lead] === "copper" ? "plastic" : "copper";
      return stepBoardChange(state, { ...state.board, clips: { ...state.board.clips, [action.lead]: grip } });
    }
    case "moveEnd": {
      if (!benchScreen(state) || controls(state) !== "all") return state;
      // A real, empty hole only; a press on the hole the end already sits in changes nothing.
      if (!END_IDS.includes(action.end) || !parseHole(action.hole) || occupied(state.board).includes(action.hole)) return state;
      return stepBoardChange(state, { ...state.board, ends: { ...state.board.ends, [action.end]: action.hole } });
    }
    case "flipLed": {
      if (!benchScreen(state) || controls(state) === "none" || controls(state) === "switch") return state;
      return stepBoardChange(state, { ...state.board, ledFlipped: !state.board.ledFlipped });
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
      if (state.screen === "s4") {
        const round = state.s4.round + 1;
        const board = roundBoard(round);
        return { ...state, s4: { ...state.s4, round, roundDone: false }, board, start: board, live: L5[ROUND_TEXT[round]] };
      }
      const { s2 } = state;
      if (s2.step === "predict") return { ...state, s2: { ...s2, step: "why" }, live: L5["l5.s2.why.stem"] };
      if (s2.step === "why") {
        const next: Lesson = { ...state, s2: { ...s2, step: "test" } };
        return { ...next, live: say(L5[s2TextKey(next)], state.board.switchOn ? null : L5["l5.s2.test.nudgeSwitchOn"]) };
      }
      const fb = L5[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: say(L5["l5.s2.studentDidNotHold"], fb, L5["l5.s2.reconcile.stem"]) };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? L5["l5.s2.badgeFits"] : L5["l5.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${L5["l5.s2.reconcile.explain"]}` };
    }
    case "check":
    case "checkNext": {
      if (state.screen !== "s3" || s3Done(state.s3)) return state;
      // Checkpoints go in order only: pressing a later one does nothing.
      if (action.type === "check" && action.index !== state.s3.visited) return state;
      const s3 = { visited: state.s3.visited + 1 };
      return { ...state, s3, live: say(CHECK_CAPTIONS[state.s3.visited], s3Done(s3) ? L5["l5.s3.explain"] : null) };
    }
    case "profCheck":
    case "profCheckAuto": {
      if (state.screen !== "s4" || state.s4.modelStep === 2) return state;
      if (action.type === "profCheckAuto" && state.s4.modelStep !== 1) return state;
      const starting = state.s4.modelStep === 0;
      const instant = starting ? action.type === "profCheck" && !!action.instant : state.s4.instant;
      // An animated check runs by itself once started: a second press never jumps the first step.
      if (action.type === "profCheck" && !starting && !instant) return state;
      if (starting) return { ...state, s4: { ...state.s4, modelStep: 1, instant }, live: CHECK_CAPTIONS[0] };
      // Step 2. Static steps finish at once; the animated step finishes with profCheckDone.
      return {
        ...state,
        s4: { ...state.s4, modelStep: 2, modelDone: instant },
        live: instant ? say(CHECK_CAPTIONS[1], L5["l5.s4.liveModelDone"], L5[ROUND_TEXT[0]]) : CHECK_CAPTIONS[1],
      };
    }
    case "profCheckDone": {
      if (state.screen !== "s4" || state.s4.modelStep !== 2 || state.s4.modelDone) return state;
      return { ...state, s4: { ...state.s4, modelDone: true }, live: say(L5["l5.s4.liveModelDone"], L5[ROUND_TEXT[0]]) };
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next: Lesson = {
        ...state,
        attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 },
        hinted: state.hinted.includes(a.variant) ? state.hinted : [...state.hinted, a.variant],
        hintsShown: state.hintsShown + 1,
      };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "deal": {
      // After a solve only, never in a skipped run.
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      return { ...next, live: say(s5EntryText(next), L5["l5.s5.neutralInitial"]) };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        const a = state.attempt;
        if (!a || a.solved || state.result) return state;
        // The unsolved layout is given back: it was never worked, so it can still be a fresh beacon.
        const next: Lesson = { ...state, skipped: true, seen: a.kind === "practice" ? state.seen : state.seen.filter((id) => id !== a.variant), result: { outcome: "skipped", xp: 0, kind: a.kind } };
        return { ...next, live: skipRecapLine(next) };
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen, hinted and earned, and an unsolved attempt
      // comes back as it was.
      if (state.screen !== "s5" || !state.result) return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, hinted: state.hinted, lastDealt: state.lastDealt, deals: state.deals, best: state.best, hintsShown: state.hintsShown, attempt: state.attempt && !state.attempt.solved ? state.attempt : null };
    }
    default:
      return state;
  }
}
