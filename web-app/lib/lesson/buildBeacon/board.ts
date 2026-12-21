// Build a Beacon (Section 1 lesson 4): the breadboard and its circuit, as pure topology. No geometry, no words.
//
// The board: ten numbered rows. Each row has five holes left of the center trench (a-e) and five right of it (f-j);
// the five holes on one side share one hidden strip, and the trench separates the two sides. Each side of the board
// also carries a pair of vertical rails, marked + and −, each one strip running the board's length:
//   w  left plus rail     x  left minus rail     y  right plus rail     z  right minus rail
// A rail carries battery plus or minus only when the battery pack is wired to that side's pair.
//
// The circuit: two AA cells with a switch, one supplied protective series resistor, one red LED (longer leg toward
// plus, flat rim edge toward minus) and up to three insulated jumper wires. `wiring` classifies what the board would
// do with the switch on, from connectivity alone:
//
//   lit          one loop: battery plus → (resistor and forward LED, in either order) → battery minus
//   unprotected  the forward LED sits straight across the battery with no resistor in its path (safety cutoff)
//   short        metal joins battery plus straight to battery minus (safety cutoff)
//   dark         anything else, with the first reason a person at the bench would find
//
// Nothing here measures or calculates: no values, no units. board.test.ts checks this classifier against an
// independent numeric solver for every way the four part legs can land on the board's nets.

export const ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const LEFT_COLS = ["a", "b", "c", "d", "e"] as const;
export const RIGHT_COLS = ["f", "g", "h", "i", "j"] as const;
export const RAIL_COLS = ["w", "x", "y", "z"] as const;
/** Every column left to right as drawn: left rail pair, a-e, trench, f-j, right rail pair. */
export const COLS = ["w", "x", ...LEFT_COLS, ...RIGHT_COLS, "y", "z"] as const;
export type Col = (typeof COLS)[number];
export type HoleId = `${Col}${number}`;
export type RailId = "LP" | "LM" | "RP" | "RM";
export type StripId = RailId | `L${number}` | `R${number}`;

export const hole = (col: Col, row: number): HoleId => `${col}${row}`;
export const HOLES: readonly HoleId[] = ROWS.flatMap((row) => COLS.map((col) => hole(col, row)));
const HOLE_SET: ReadonlySet<string> = new Set(HOLES);
export const isHole = (id: unknown): id is HoleId => typeof id === "string" && HOLE_SET.has(id);

export const colOf = (id: HoleId): Col => id[0] as Col;
export const rowOf = (id: HoleId): number => Number(id.slice(1));
const RAIL_OF: Record<string, RailId> = { w: "LP", x: "LM", y: "RP", z: "RM" };
export const isRailHole = (id: HoleId): boolean => colOf(id) in RAIL_OF;
export const sideOf = (id: HoleId): "left" | "right" | "rail" => (isRailHole(id) ? "rail" : (LEFT_COLS as readonly string[]).includes(colOf(id)) ? "left" : "right");

/** The hidden strip under a hole. */
export function stripOf(id: HoleId): StripId {
  const rail = RAIL_OF[colOf(id)];
  if (rail) return rail;
  return `${sideOf(id) === "left" ? "L" : "R"}${rowOf(id)}`;
}
export const RAILS: readonly RailId[] = ["LP", "LM", "RP", "RM"];
export const isRail = (strip: StripId): strip is RailId => (RAILS as readonly string[]).includes(strip);
/** The marking printed beside a rail. */
export const railMark = (rail: RailId): "plus" | "minus" => (rail[1] === "P" ? "plus" : "minus");
export const STRIPS: readonly StripId[] = [...RAILS, ...ROWS.map((r) => `L${r}` as StripId), ...ROWS.map((r) => `R${r}` as StripId)];
export const holesOf = (strip: StripId): HoleId[] => HOLES.filter((id) => stripOf(id) === strip);

/** How two different holes on the bare board relate (the continuity probes).
 *  strip: one half-row. trench: one row, opposite sides. rows: two different rows on one side of the trench (any
 *  columns: a4 and b5 count, a5 and f4 do not, because that pair also crosses the trench).
 *  rail: one rail. other: everything else (all unconnected). */
export type PairKind = "strip" | "trench" | "rows" | "rail" | "other";
export function pairKind(a: HoleId, b: HoleId): PairKind {
  if (isRailHole(a) || isRailHole(b)) return stripOf(a) === stripOf(b) ? "rail" : "other";
  if (rowOf(a) === rowOf(b)) return sideOf(a) === sideOf(b) ? "strip" : "trench";
  return sideOf(a) === sideOf(b) ? "rows" : "other";
}
/** Do two holes share metal on the bare board (no parts)? */
export const sameStrip = (a: HoleId, b: HoleId): boolean => stripOf(a) === stripOf(b);

// ── Parts ─────────────────────────────────────────────────────────────────────

export const JUMPER_IDS = ["jumper1", "jumper2", "jumper3"] as const;
export type JumperId = (typeof JUMPER_IDS)[number];
export const PART_IDS = ["resistor", "led", ...JUMPER_IDS] as const;
export type PartId = (typeof PART_IDS)[number];
export const isPart = (part: unknown): part is PartId => typeof part === "string" && (PART_IDS as readonly string[]).includes(part);

/** A seated part: its two legs. For the LED, `a` is the longer leg (toward plus) and `b` the flat-rim leg. */
export interface Seated {
  a: HoleId;
  b: HoleId;
}
export type Placement = Partial<Record<PartId, Seated>>;

/** The rail pair the battery pack is wired to. */
export interface Power {
  plus: RailId;
  minus: RailId;
}
export const LEFT_POWER: Power = { plus: "LP", minus: "LM" };
export const RIGHT_POWER: Power = { plus: "RP", minus: "RM" };

/** The part leg seated in a hole, if any. */
export function legAt(id: HoleId, placed: Placement): { part: PartId; leg: "a" | "b" } | null {
  for (const part of PART_IDS) {
    const seat = placed[part];
    if (seat?.a === id) return { part, leg: "a" };
    if (seat?.b === id) return { part, leg: "b" };
  }
  return null;
}

// ── Circuit ───────────────────────────────────────────────────────────────────

/** Why a dark beacon is dark, in the order a person would check. */
export type DarkReason =
  /** Both LED legs sit in one strip, so the path skips the LED. */
  | "ledOneStrip"
  /** A jumper joins the LED's two strips, so the path skips the LED. */
  | "ledBypassed"
  /** The LED or the resistor is still on the tray. */
  | "partsOut"
  /** Both resistor legs are joined (one strip, or a jumper across it) and nothing else completes a loop. */
  | "resistorBypassed"
  /** The loop is complete but the LED faces the wrong way. */
  | "reversed"
  /** No complete path from battery plus back to battery minus. */
  | "open";

export type Wiring = { kind: "lit" } | { kind: "unprotected" } | { kind: "short" } | { kind: "dark"; reason: DarkReason };

/** Strips joined by jumper wires: each strip maps to one representative of its group. */
export function nets(placed: Placement): (strip: StripId) => StripId {
  const parent = new Map<StripId, StripId>(STRIPS.map((s) => [s, s]));
  const find = (s: StripId): StripId => {
    let root = s;
    while (parent.get(root) !== root) root = parent.get(root)!;
    return root;
  };
  for (const id of JUMPER_IDS) {
    const seat = placed[id];
    if (!seat) continue;
    const ra = find(stripOf(seat.a));
    const rb = find(stripOf(seat.b));
    if (ra !== rb) parent.set(ra, rb);
  }
  return find;
}

/** What these parts would do with the switch on. */
export function wiring(placed: Placement, power: Power): Wiring {
  const net = nets(placed);
  const plus = net(power.plus);
  const minus = net(power.minus);
  if (plus === minus) return { kind: "short" };

  const led = placed.led;
  const res = placed.resistor;
  const a = led ? net(stripOf(led.a)) : null;
  const c = led ? net(stripOf(led.b)) : null;
  const r1 = res ? net(stripOf(res.a)) : null;
  const r2 = res ? net(stripOf(res.b)) : null;
  const resistorLive = r1 !== null && r2 !== null && r1 !== r2;
  /** The resistor bridges these two nets. */
  const bridges = (x: StripId, y: StripId) => resistorLive && x !== y && ((r1 === x && r2 === y) || (r1 === y && r2 === x));

  if (a !== null && c !== null && a !== c) {
    // Forward: longer leg toward plus.
    if (a === plus && c === minus) return { kind: "unprotected" };
    if ((a === plus && bridges(c, minus)) || (c === minus && bridges(plus, a))) return { kind: "lit" };
    // The same loops with the LED turned round: complete, but the LED blocks.
    if ((c === plus && a === minus) || (c === plus && bridges(a, minus)) || (a === minus && bridges(plus, c))) return { kind: "dark", reason: "reversed" };
  }
  if (led && stripOf(led.a) === stripOf(led.b)) return { kind: "dark", reason: "ledOneStrip" };
  if (led && a === c) return { kind: "dark", reason: "ledBypassed" };
  if (!led || !res) return { kind: "dark", reason: "partsOut" };
  if (!resistorLive) return { kind: "dark", reason: "resistorBypassed" };
  return { kind: "dark", reason: "open" };
}

/** What the bench shows. off: the switch is off. cutoff: the safety cutoff tripped (a short or an unprotected LED). */
export type BeaconState = "off" | "lit" | "dark" | "cutoff";
export interface Reading {
  state: BeaconState;
  wiring: Wiring;
}
export function evaluate(placed: Placement, power: Power, switchOn: boolean): Reading {
  const w = wiring(placed, power);
  if (!switchOn) return { state: "off", wiring: w };
  return { state: w.kind === "lit" ? "lit" : w.kind === "dark" ? "dark" : "cutoff", wiring: w };
}
