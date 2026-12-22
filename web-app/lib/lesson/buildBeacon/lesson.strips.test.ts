// Build a Beacon eighth repair (e6385 Astra, e6387 and e6394 Leo, e6389 Darren, e6395 Neon, e6408 Fable): every
// Screen 4 chip, line and cue, and every Screen 5 More help line, checked on every board there is at strip level.
// The advice model reads strips and nets only, so one hole per strip stands for all of them. Each named move is
// carried out with the other end where it really is, in both end orders, with the switch off and on.
import { describe, expect, it } from "vitest";
import { L4 } from "./contract";
import { JUMPER_IDS, LEFT_POWER, RIGHT_POWER, evaluate, nets, stripOf, wiring, type HoleId, type PartId, type Placement, type Power, type Seated, type StripId } from "./board";
import {
  VARIANT_IDS,
  guidedWiring,
  otherRails,
  otherRailsAria,
  otherRailsLabel,
  otherRailsLive,
  plusAnchored,
  railFeeds,
  reading,
  resistorFedRails,
  rowLineHolds,
  s4Cues,
  s4Gap,
  s4LineKey,
  s4PromptKey,
  s5Diagnosis,
  s5Hint,
  setupAria,
  startLesson,
  step,
  unpoweredLoop,
  type Action,
  type Bench,
  type Hand,
  type Lesson,
} from "./lesson";

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++] ?? 0;
};
const run = (state: Lesson, actions: Action[], random: () => number = () => 0): Lesson => actions.reduce((s, a) => step(s, a, random), state);
const tap = (hole: HoleId): Action => ({ type: "tapHole", hole });
const seat = (part: PartId, a: HoleId, b: HoleId): Action[] => [{ type: "pickPart", part }, tap(a), tap(b)];
const CONT: Action = { type: "continue" };
const SWITCH: Action = { type: "toggleSwitch" };
const S1_WORK: Action[] = [tap("a1"), tap("b1"), tap("a2")];
const S2_WORK: Action[] = [
  { type: "pickPredict", index: 2 },
  { type: "advance" },
  { type: "pickWhy", index: 1 },
  { type: "advance" },
  tap("c4"),
  tap("e4"),
  tap("f4"),
  tap("e6"),
  tap("e4"),
  { type: "advance" },
  { type: "reconcile", index: 0 },
];
const S3_WORK: Action[] = [{ type: "toggleCutaway" }, { type: "inspect", zone: "row" }, { type: "inspect", zone: "trench" }, { type: "inspect", zone: "rail" }];
const DEMO: Action[] = Array.from({ length: 5 }, () => ({ type: "profBuild", instant: true }) as Action);
const S4_BUILD: Action[] = [...seat("led", "c3", "c5"), ...seat("jumper1", "e5", "x5"), SWITCH];
const atS4Build = (): Lesson => run(startLesson(), [...S1_WORK, CONT, ...S2_WORK, CONT, ...S3_WORK, CONT, ...DEMO]);
const atS5 = (random: () => number = () => 0): Lesson => run(atS4Build(), [...S4_BUILD, CONT], random);
const atVariant = (variant: (typeof VARIANT_IDS)[number]): Lesson => {
  const s = atS5(seq(VARIANT_IDS.indexOf(variant) / 3 + 0.01));
  expect(s.attempt?.variant).toBe(variant);
  return s;
};
const noStarter: Action = { type: "removePart", part: "resistor" };
type Pair = [HoleId, HoleId];
/** A Screen 4 board after the handover: the resistor (null keeps the starter w3-a3), the LED (longer leg first), the jumper. */
const s4Board = (resistor: Pair | null, led: Pair | null, jumper: Pair | null): Lesson =>
  run(atS4Build(), [...(resistor ? [noStarter, ...seat("resistor", ...resistor)] : []), ...(led ? seat("led", ...led) : []), ...(jumper ? seat("jumper1", ...jumper) : [])]);
const move = (part: PartId, end: "a" | "b", to: HoleId): Action[] => [{ type: "moveEnd", part, end }, tap(to)];

// ── Strip-level boards ────────────────────────────────────────────────────────

const RAIL_COL: Record<string, string> = { LP: "w", LM: "x", RP: "y", RM: "z" };
const ROW_COLS = ["a", "b", "c", "d", "e"];
/** Every way the given parts' ends can land on the strips, up to renaming the interchangeable rows. `fixed` strips
 * are told apart (the four rails, and row 3 on Screen 4); `rows` are interchangeable and are taken in order, so a
 * board never uses a later row before an earlier one. `unordered` parts are listed once, not once per end order.
 * A later part is seated only when every earlier one of `chain` is (canonical jumper numbering). */
function strips(fixed: StripId[], rows: StripId[], parts: PartId[], opts: { unordered?: PartId[]; chain?: PartId[] }, visit: (placed: Placement) => void): number {
  const chosen: Array<[StripId, StripId] | null> = [];
  const count = new Map<StripId, number>();
  const room = (strip: StripId): boolean => (count.get(strip) ?? 0) < (strip in RAIL_COL ? 10 : 5);
  let boards = 0;
  const options = (usedRows: number): StripId[] => [...fixed, ...rows.slice(0, Math.min(rows.length, usedRows + 1))].filter(room);
  const emit = () => {
    const used = new Map<StripId, number>();
    const hole = (strip: StripId): HoleId => {
      const n = used.get(strip) ?? 0;
      used.set(strip, n + 1);
      return (strip in RAIL_COL ? `${RAIL_COL[strip]}${n + 1}` : `${ROW_COLS[n]}${strip.slice(1)}`) as HoleId;
    };
    const placed: Placement = {};
    chosen.forEach((ends, i) => {
      if (ends) placed[parts[i]] = { a: hole(ends[0]), b: hole(ends[1]) };
    });
    boards++;
    visit(placed);
  };
  const walk = (i: number, usedRows: number) => {
    if (i === parts.length) return emit();
    const part = parts[i];
    chosen[i] = null;
    walk(i + 1, usedRows);
    const at = opts.chain?.indexOf(part) ?? -1;
    if (at > 0 && !chosen[parts.indexOf(opts.chain![at - 1])]) return;
    const first = options(usedRows);
    for (const s1 of first) {
      count.set(s1, (count.get(s1) ?? 0) + 1);
      const rows1 = Math.max(usedRows, rows.indexOf(s1) + 1);
      const second = options(rows1);
      for (const s2 of second) {
        if (opts.unordered?.includes(part) && second.indexOf(s2) < second.indexOf(s1)) continue;
        count.set(s2, (count.get(s2) ?? 0) + 1);
        chosen[i] = [s1, s2];
        walk(i + 1, Math.max(rows1, rows.indexOf(s2) + 1));
        count.set(s2, count.get(s2)! - 1);
      }
      count.set(s1, count.get(s1)! - 1);
    }
    chosen[i] = null;
  };
  walk(0, 0);
  return boards;
}

// ── An oracle of its own: what a board would do, and what leaves the LED without its resistor ────────────────────────

const trips = (placed: Placement, power: Power): boolean => evaluate(placed, power, true).state === "cutoff";
/** The LED has no resistor between it and the battery, or would have none the moment its loop closed: straight across
 * the battery either way round, its resistor joined end to end, or the resistor on a battery net the LED also touches. */
function exposed(placed: Placement, power: Power): boolean {
  const { led, resistor } = placed;
  if (!led) return false;
  const net = nets(placed);
  const plus = net(power.plus);
  const minus = net(power.minus);
  const l = [net(stripOf(led.a)), net(stripOf(led.b))];
  if (l[0] === l[1]) return false;
  if (l.includes(plus) && l.includes(minus)) return true;
  if (!resistor) return false;
  const r = [net(stripOf(resistor.a)), net(stripOf(resistor.b))];
  if (r[0] === r[1]) return true;
  return plus !== minus && l.some((n) => r.includes(n) && (n === plus || n === minus));
}
const ledJoined = (placed: Placement): boolean => {
  const net = nets(placed);
  return !!placed.led && net(stripOf(placed.led.a)) === net(stripOf(placed.led.b));
};
/** A hole standing for a strip (the nets read strips only). */
const at = (strip: StripId): HoleId => (strip in RAIL_COL ? `${RAIL_COL[strip]}10` : `e${strip.slice(1)}`) as HoleId;
const FAR: Record<string, StripId[]> = { LP: ["RP", "RM"], RP: ["LP", "LM"] };
/** Every single end (resistor, LED or jumper) sitting in a rail without the battery, moved to either battery rail. */
function farMoves(placed: Placement, power: Power): Placement[] {
  const out: Placement[] = [];
  for (const [part, s] of Object.entries(placed) as Array<[PartId, Seated]>)
    for (const end of ["a", "b"] as const) {
      if (!FAR[power.plus].includes(stripOf(s[end]))) continue;
      for (const rail of [power.plus, power.minus]) out.push({ ...placed, [part]: { ...s, [end]: at(rail) } });
    }
  return out;
}

/** The whole loop carried over to the battery rails: every end in a far rail moved to a battery rail, like for like
 * (plus to plus, minus to minus) or swapped, in every order (every subset of the ends is some stage of some order).
 * The first stage that trips the cutoff or leaves the LED without its resistor, or null. */
function wholeTransfer(placed: Placement, power: Power): string | null {
  const far = FAR[power.plus];
  const legs: Array<[PartId, "a" | "b", StripId]> = [];
  for (const [part, s] of Object.entries(placed) as Array<[PartId, Seated]>) for (const end of ["a", "b"] as const) if (far.includes(stripOf(s[end]))) legs.push([part, end, stripOf(s[end])]);
  for (const swapped of [false, true]) {
    const to = (rail: StripId): StripId => ((rail === far[0]) !== swapped ? power.plus : power.minus);
    for (let mask = 1; mask < 1 << legs.length; mask++) {
      let p = placed;
      legs.forEach(([part, end, rail], i) => {
        if ((mask >> i) & 1) p = { ...p, [part]: { ...p[part]!, [end]: at(to(rail)) } };
      });
      if (trips(p, power)) return `${swapped ? "swapped" : "direct"} trips at ${legs.filter((_, i) => (mask >> i) & 1).map(([part, end]) => `${part}.${end}`).join(",")}`;
      if (exposed(p, power)) return `${swapped ? "swapped" : "direct"} exposes the LED at ${legs.filter((_, i) => (mask >> i) & 1).map(([part, end]) => `${part}.${end}`).join(",")}`;
    }
  }
  return null;
}

// ── Screen 4 ──────────────────────────────────────────────────────────────────

const S4_FIXED: StripId[] = ["LP", "LM", "RP", "RM", "L3"];
const S4_ROWS: StripId[] = ["L4", "L5", "L6", "L7", "L8", "L9"];
const S4_PARTS: PartId[] = ["resistor", "led", "jumper1"];
const s4Base = atS4Build();
const s4State = (placed: Placement, switchOn: boolean, hand: Hand | null = null): Lesson => ({ ...s4Base, bench: { ...s4Base.bench, placed, switchOn, hand }, s4: { ...s4Base.s4, done: false } });
const P = LEFT_POWER;

describe("eighth repair, Screen 4: every strip-level board, switch off and on", () => {
  it("every move a chip or a line names is carried out with its real fixed end, in both end orders, and never trips the cutoff", () => {
    const seen: Record<string, number> = {};
    const tally = (key: string) => (seen[key] = (seen[key] ?? 0) + 1);
    const fails: string[] = [];
    const fail = (why: string, placed: Placement, on: boolean) => {
      if (fails.length < 12) fails.push(`${why} ${on ? "on" : "off"} ${JSON.stringify(placed)}`);
    };
    const boards = strips(S4_FIXED, S4_ROWS, S4_PARTS, {}, (placed) => {
      const w = wiring(placed, P);
      for (const on of [false, true]) {
        if (on && w.kind === "lit") continue; // solved: the lesson has moved on
        const state = s4State(placed, on);
        const chip = s4PromptKey(state);
        const line = s4LineKey(state);
        tally(chip);
        if (line) tally(line);
        const { led, resistor, jumper1 } = placed;
        // The switch, the short and the unprotected LED are named exactly when they are true.
        if ((chip === "l4.s4.promptSwitchOn") !== (!on && w.kind === "lit")) fail("switch chip", placed, on);
        if (w.kind === "short" && chip !== (on ? "l4.s4.promptRemoveShort" : "l4.s4.promptRemoveShortBeforePower")) fail("short chip", placed, on);
        if (w.kind === "unprotected" && chip !== "l4.s4.promptKeepResistor") fail("unprotected chip", placed, on);
        if (on && w.kind === "short" && line !== "l4.s4.wrongShort") fail("short line", placed, on);
        if (on && w.kind === "unprotected" && line !== "l4.s4.wrongUnprotected") fail("unprotected line", placed, on);
        if (!on && line !== null && line !== "l4.s4.wrongSwitchOff") fail("line with the switch off", placed, on);
        // All three parts seated and dark under power: there is always a line.
        if (on && led && resistor && jumper1 && w.kind === "dark" && line === null) fail("no line", placed, on);

        // Battery rails advice (chip and both lines): no end in a far rail, the jumper's included, trips when moved.
        if (chip === "l4.s4.promptPoweredRails" || line === "l4.s4.wrongUnpoweredRails" || line === "l4.s4.wrongUnpoweredReturn") {
          if (farMoves(placed, P).some((p) => trips(p, P))) fail("far transfer trips", placed, on);
        }
        // Ninth repair. One series end already on a battery rail and the other in a far rail: the chip closes the loop
        // and the line names the one end. Joining that far rail to the named battery rail lights the beacon, and no
        // far end moved or far rail joined to either battery rail trips the cutoff.
        if ((line === "l4.s4.wrongUnpoweredReturnEnd" || line === "l4.s4.wrongUnpoweredFeedEnd") && chip !== "l4.s4.promptCloseLoop") fail("single missing end without the close-loop chip", placed, on);
        if (line === "l4.s4.wrongUnpoweredReturn" && chip !== "l4.s4.promptCloseLoop") fail("far return jumper without the close-loop chip", placed, on);
        // Tenth repair (Fable e6515 and e6517, Leo e6516). The rails chip and line ask for the whole loop to be moved:
        // every end in a far rail carried to the battery rails, like for like or swapped, in any order, never trips
        // the cutoff and never leaves the LED without its resistor on the way. The return jumper is not such a loop.
        if (chip === "l4.s4.promptPoweredRails" || line === "l4.s4.wrongUnpoweredRails") {
          const hazard = wholeTransfer(placed, P);
          if (hazard) fail(`whole transfer: ${hazard}`, placed, on);
          if (s4Gap(state.bench) === "unpoweredReturn") fail("rails chip for a return jumper", placed, on);
        }
        // No far-rail advice of any kind while a jumper joins the two far rails: carried over, it is a rail short.
        if (chip === "l4.s4.promptPoweredRails" || line === "l4.s4.wrongUnpoweredRails" || line === "l4.s4.wrongUnpoweredReturn" || line === "l4.s4.wrongUnpoweredReturnEnd" || line === "l4.s4.wrongUnpoweredFeedEnd") {
          const net = nets(placed);
          if (net("RP") === net("RM")) fail("far-rail advice with the far rails joined", placed, on);
        }
        // A return end named as sitting in a far rail really has a part leg in one.
        if (line === "l4.s4.wrongUnpoweredReturnEnd" && ![led!.a, led!.b, resistor!.a, resistor!.b].some((h) => FAR.LP.includes(stripOf(h)))) fail("return end with no leg in a far rail", placed, on);
        if (line === "l4.s4.wrongUnpoweredReturnEnd" || line === "l4.s4.wrongUnpoweredFeedEnd") {
          const net = nets(placed);
          const open = FAR.LP.filter((rail) => net(rail) !== net("LP") && net(rail) !== net("LM"));
          const to: StripId = line === "l4.s4.wrongUnpoweredReturnEnd" ? "LM" : "LP";
          const joined = (rail: StripId, battery: StripId): Placement => ({ ...placed, jumper2: { a: at(rail), b: at(battery) } });
          if (farMoves(placed, P).some((p) => trips(p, P))) fail("single end: a far transfer trips", placed, on);
          if (open.some((rail) => trips(joined(rail, "LP"), P) || trips(joined(rail, "LM"), P))) fail("single end: joining a far rail trips", placed, on);
          if (!open.some((rail) => wiring(joined(rail, to), P).kind === "lit")) fail("single end: connecting it does not light", placed, on);
          const ends = [led!.a, led!.b, resistor!.a, resistor!.b].map((h) => net(stripOf(h)));
          if (!ends.includes(net(to === "LM" ? "LP" : "LM"))) fail("single end: the other end is not on its battery rail", placed, on);
        }
        // The whole-loop rails advice is kept for loops with no series end on a battery rail.
        if (line === "l4.s4.wrongUnpoweredRails" || (chip === "l4.s4.promptPoweredRails" && s4Gap(state.bench) !== "unpoweredReturn")) {
          const net = nets(placed);
          const ends = [led, resistor].flatMap((s) => (s ? [net(stripOf(s.a)), net(stripOf(s.b))] : []));
          if (ends.includes(net("LP")) || ends.includes(net("LM"))) fail("rails advice with a series end already on a battery rail", placed, on);
          if (resistorFedRails(state.bench) > 0) fail("rails advice beside a rail fed through the resistor", placed, on);
        }
        if (line === "l4.s4.wrongUnpoweredReturn") {
          const s = jumper1!;
          const end = FAR.LP.includes(stripOf(s.a)) ? "a" : "b";
          if (wiring({ ...placed, jumper1: { ...s, [end]: at("LM") } }, P).kind !== "lit") fail("unpowered return does not light", placed, on);
        }
        if (chip === "l4.s4.promptFlipLed" || line === "l4.s4.wrongReversedLed") {
          if (trips({ ...placed, led: { a: led!.b, b: led!.a } }, P)) fail("flip trips", placed, on);
        }
        if (chip === "l4.s4.promptConnectResistorStrip") {
          const g = guidedWiring(state.bench)!;
          const moved = { ...placed, led: { a: at(g.feed!), b: led!.b } };
          if (trips(moved, P) || exposed(moved, P)) fail("connect move exposes the LED", placed, on);
        }
        if (line === "l4.s4.wrongLedJumperBypass") {
          const { jumper1: _lifted, ...rest } = placed;
          if (trips(rest, P)) fail("lifting the bypass trips", placed, on);
        }
        // The minus return: asked for only while it is missing, never of a wire that already sits on battery plus, and
        // re-seating the jumper lights the beacon in every end order with no cutoff on the way.
        if (chip === "l4.s4.promptJumper") {
          const base = guidedWiring({ ...state.bench, placed: { led, resistor } })!;
          if (!base.led || base.returned) fail("return asked for with no return missing", placed, on);
          if (plusAnchored(state.bench)) fail("return asked of a plus-anchored jumper", placed, on);
          const targets: [StripId, StripId] = [stripOf(led!.b), "LM"];
          if (!jumper1) {
            if (wiring({ ...placed, jumper1: { a: at(targets[0]), b: at(targets[1]) } }, P).kind !== "lit") fail("return does not light", placed, on);
          } else {
            for (const [toA, toB] of [targets, [targets[1], targets[0]] as [StripId, StripId]]) {
              const viaA = { ...placed, jumper1: { a: at(toA), b: jumper1.b } };
              const viaB = { ...placed, jumper1: { a: jumper1.a, b: at(toB) } };
              const done = { ...placed, jumper1: { a: at(toA), b: at(toB) } };
              if (trips(viaA, P) || trips(viaB, P)) fail("return order trips", placed, on);
              if (wiring(done, P).kind !== "lit") fail("return does not light", placed, on);
            }
          }
        }
        // The row line: a real return jumper, no LED leg in a rail, and its two moves safe in either order.
        if (line === "l4.s4.wrongRowMismatch") {
          const j = jumper1;
          const onMinus = j ? [stripOf(j.a) === "LM", stripOf(j.b) === "LM"] : [false, false];
          const res = resistor ? [stripOf(resistor.a), stripOf(resistor.b)] : [];
          if (!j || onMinus[0] === onMinus[1]) fail("row line without a return jumper", placed, on);
          else if (!res.includes("LP") || !res.includes("L3")) fail("row line without the row 3 resistor", placed, on);
          else if ([led!.a, led!.b].some((h) => stripOf(h) in RAIL_COL)) fail("row line with an LED leg in a rail", placed, on);
          else {
            const free = onMinus[0] ? "b" : "a";
            const one = { ...placed, led: { a: at("L3"), b: led!.b } };
            const two = { ...placed, jumper1: { ...j, [free]: at(stripOf(led!.b)) } };
            const both = { ...one, jumper1: two.jumper1 };
            if (trips(one, P) || trips(two, P) || exposed(one, P) || exposed(two, P)) fail("row move trips", placed, on);
            if (wiring(both, P).kind !== "lit") fail("row moves do not light", placed, on);
          }
          if (!rowLineHolds(state.bench)) fail("row line without rowLineHolds", placed, on);
        }
      }
    });
    expect(fails).toEqual([]);
    expect(boards).toBe(77743);
    // Nothing was tested vacuously: each piece of advice is still given somewhere.
    for (const key of ["l4.s4.promptJumper", "l4.s4.promptPoweredRails", "l4.s4.promptConnectResistorStrip", "l4.s4.promptFlipLed", "l4.s4.promptCloseLoop", "l4.s4.wrongRowMismatch", "l4.s4.wrongUnpoweredRails", "l4.s4.wrongUnpoweredReturn", "l4.s4.wrongUnpoweredReturnEnd", "l4.s4.wrongUnpoweredFeedEnd", "l4.s4.wrongLedJumperBypass", "l4.s4.wrongOpenLoop"])
      expect([key, seen[key] ?? 0]).not.toEqual([key, 0]);
  });

  it("every marked strip, for every part in hand with either end seated first, is a good place for the next end", () => {
    const fails: string[] = [];
    let marked = 0;
    let genuine = 0;
    const check = (placed: Placement, hand: Hand, on: boolean) => {
      const state = s4State(placed, on, hand);
      const cues = s4Cues(state);
      const fixed = hand.a ?? hand.b;
      const note = (why: string) => {
        if (fails.length < 12) fails.push(`${why} ${on ? "on" : "off"} ${JSON.stringify({ placed, hand })}`);
      };
      const base = guidedWiring(state.bench);
      if (hand.part === "jumper1") {
        // A return that already stands, and an end seated on neither strip the return joins, mark nothing.
        if (base?.returned && cues.length > 0) note("cue for a return that already stands");
        if (wiring(placed, P).kind === "lit" && cues.length > 0) note("cue on a lit loop");
        if (fixed && base?.led && ![base.ledMinus, base.minus].includes(base.net(stripOf(fixed))) && cues.length > 0) note("cue with the seated end off both targets");
        // The genuine return keeps its marks: the shorter leg's strip first, then the minus rail, either end first.
        if (base?.led && !base.returned) {
          if (!fixed && !cues.includes(base.ledMinus!)) note("no cue for the missing return");
          if (fixed && base.net(stripOf(fixed)) === base.ledMinus && !cues.includes("LM")) note("no minus cue after the shorter leg's strip");
          if (fixed && stripOf(fixed) === "LM" && !cues.includes(stripOf(placed.led!.b))) note("no strip cue after the minus rail");
          if (cues.length > 0) genuine++;
        }
      }
      if (!fixed) return;
      for (const strip of cues) {
        marked++;
        const seated: Seated = { a: hand.a ?? at(strip), b: hand.b ?? at(strip) };
        const after = { ...placed, [hand.part]: seated };
        const w = wiring(after, P);
        if (stripOf(seated.a) === stripOf(seated.b)) note("cue on the seated end's own strip");
        else if (w.kind === "short") note("cue completes a rail short");
        else if (w.kind === "unprotected" || exposed(after, P)) note("cue leaves the LED unprotected or on a tapped junction");
        else if (ledJoined(after)) note("cue bypasses the LED");
        else if (hand.part === "jumper1" && w.kind !== "lit") note("jumper cue does not light");
      }
    };
    const firstEnds: StripId[] = [...S4_FIXED, ...S4_ROWS];
    strips(S4_FIXED, S4_ROWS, S4_PARTS, {}, (placed) => {
      for (const on of [false, true]) {
        if (on && wiring(placed, P).kind === "lit") continue;
        for (const part of ["led", "jumper1"] as const) {
          const s = placed[part];
          const { [part]: _lifted, ...rest } = placed;
          if (s) {
            // One end lifted by Move end: the other stays where it is.
            check(rest, { part, a: null, b: s.b, next: "a", origin: s }, on);
            check(rest, { part, a: s.a, b: null, next: "b", origin: s }, on);
          } else {
            // From the tray: nothing down yet, then the first end down on every strip.
            check(rest, { part, a: null, b: null, next: "a", origin: null }, on);
            for (const strip of firstEnds) check(rest, { part, a: at(strip), b: null, next: "b", origin: null }, on);
          }
        }
      }
    });
    expect(fails).toEqual([]);
    expect(marked).toBeGreaterThan(1000);
    expect(genuine).toBeGreaterThan(100);
  });
});

describe("eighth repair, Screen 4: the reviewers' boards", () => {
  const chips = (s: Lesson) => [s4PromptKey(s), s4LineKey(s)];

  it("a return that already stands marks nothing, with the jumper in hand or its first end on battery plus (Astra 1, Darren 1A)", () => {
    for (const led of [["b3", "x5"], ["c3", "x5"]] as Pair[])
      for (const first of ["w7", "w5"] as HoleId[]) {
        const picked = run(s4Board(null, led, null), [{ type: "pickPart", part: "jumper1" }]);
        expect(s4Cues(picked)).toEqual([]);
        const down = step(picked, tap(first));
        expect(s4Cues(down)).toEqual([]);
        // The old cue: the minus rail. Seating there shorts the rails.
        expect(reading(run(down, [tap("x7"), SWITCH]).bench)?.state).toBe("cutoff");
      }
  });

  it("a first end on battery plus or on row 3 marks nothing, and the chip never sends a plus-anchored wire to minus (Darren 1B, Leo, Astra 3)", () => {
    for (const first of ["w5", "b3"] as HoleId[]) {
      const down = run(s4Board(null, ["c3", "c5"], null), [{ type: "pickPart", part: "jumper1" }, tap(first)]);
      expect([first, s4Cues(down)]).toEqual([first, []]);
    }
    expect(s4PromptKey(run(s4Board(null, ["c3", "c5"], null), [{ type: "pickPart", part: "jumper1" }, tap("w5")]))).toBe("l4.s4.promptCloseLoop");
    for (const jumper of [["w7", "e7"], ["w6", "c7"]] as Pair[]) {
      const on = step(s4Board(null, ["c3", "c5"], jumper), SWITCH);
      expect(chips(on)).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
      for (const end of ["a", "b"] as const) expect(s4Cues(step(on, { type: "moveEnd", part: "jumper1", end }))).toEqual([]);
    }
    // A wire from row 3: the return is still missing and is asked for, but nothing is marked from row 3.
    const row3 = step(s4Board(null, ["c3", "c5"], ["b3", "e7"]), SWITCH);
    expect(chips(row3)).toEqual(["l4.s4.promptJumper", "l4.s4.wrongOpenLoop"]);
    expect(s4Cues(step(row3, { type: "moveEnd", part: "jumper1", end: "b" }))).toEqual([]);
    expect(s4Cues(step(row3, { type: "moveEnd", part: "jumper1", end: "a" }))).toEqual([]);
  });

  it("the LED's longer leg is never sent to the strip its other leg is in (Darren 1C)", () => {
    const back = s4Board(null, ["c5", "c3"], null);
    expect(s4Cues(step(back, { type: "moveEnd", part: "led", end: "a" }))).toEqual([]);
    // From the tray, and with the other leg somewhere else, row 3 is still marked.
    expect(s4Cues(run(atS4Build(), [{ type: "pickPart", part: "led" }]))).toEqual(["L3"]);
    expect(s4Cues(step(s4Board(null, ["c4", "c5"], null), { type: "moveEnd", part: "led", end: "a" }))).toEqual(["L3"]);
  });

  it("the genuine return keeps its marks and lights, either end first, switch off or on", () => {
    for (const on of [false, true]) {
      const led = run(s4Board(null, ["c3", "c5"], null), on ? [SWITCH] : []);
      expect(s4PromptKey(led)).toBe("l4.s4.promptJumper");
      const picked = step(led, { type: "pickPart", part: "jumper1" });
      expect(s4Cues(picked)).toEqual(["L5"]);
      expect(s4Cues(step(picked, tap("e5")))).toEqual(["LM"]);
      expect(s4Cues(step(picked, tap("x5")))).toEqual(["L5"]);
      const done = run(picked, [tap("x5"), tap("e5"), ...(on ? [] : [SWITCH])]);
      expect(done.s4.done).toBe(true);
    }
    // A return jumper with its minus end right and its other end in the wrong row: chip, row line, cue, lit.
    const off = step(s4Board(null, ["c3", "c5"], ["x7", "e7"]), SWITCH);
    expect(chips(off)).toEqual(["l4.s4.promptJumper", "l4.s4.wrongRowMismatch"]);
    const lifted = step(off, { type: "moveEnd", part: "jumper1", end: "b" });
    expect(s4Cues(lifted)).toEqual(["L5"]);
    expect(step(lifted, tap("d5")).s4.done).toBe(true);
    // A jumper across the LED on the guided order: still the return, with the bypass line.
    expect(chips(step(s4Board(null, ["c3", "c5"], ["d3", "d5"]), SWITCH))).toEqual(["l4.s4.promptJumper", "l4.s4.wrongLedJumperBypass"]);
  });

  it("a bypass on an LED that already reaches minus asks for no return (Astra 3, Darren 3)", () => {
    for (const [led, jumper] of [
      [["b3", "x5"], ["c3", "x4"]],
      [["c3", "x5"], ["e3", "x6"]],
    ] as Array<[Pair, Pair]>) {
      const off = s4Board(null, led, jumper);
      expect(s4PromptKey(off)).toBe("l4.s4.promptCloseLoop");
      const on = step(off, SWITCH);
      expect(chips(on)).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongLedJumperBypass"]);
      expect(step(on, { type: "removePart", part: "jumper1" }).s4.done).toBe(true);
    }
  });

  it("battery rails advice is never given where moving the jumper's far-rail end trips the cutoff (Astra 2, Leo, Darren 2, Fable 1)", () => {
    // [resistor, LED, jumper, the jumper end and where the old advice sent it, what that does]
    const BOARDS: Array<[Pair | null, Pair, Pair, "a" | "b", HoleId, "unprotected" | "short"]> = [
      [["y5", "z5"], ["w7", "a7"], ["z7", "b7"], "a", "x7", "unprotected"],
      [["y5", "z5"], ["w5", "a3"], ["z6", "b3"], "a", "x6", "unprotected"],
      [["y7", "z7"], ["w5", "f5"], ["g5", "y5"], "b", "x5", "unprotected"],
      [null, ["b3", "y5"], ["w6", "z5"], "b", "x5", "short"],
      [null, ["c3", "y5"], ["w1", "z5"], "b", "x5", "short"],
      [["y4", "c3"], ["w3", "a3"], ["w7", "z4"], "b", "x4", "short"],
    ];
    for (const [res, led, jumper, end, to, kind] of BOARDS) {
      const off = s4Board(res, led, jumper);
      const tag = JSON.stringify([res, led, jumper]);
      expect([tag, s4Gap(off.bench), s4PromptKey(off), s4LineKey(off)]).toEqual([tag, "open", "l4.s4.promptCloseLoop", null]);
      const on = step(off, SWITCH);
      expect([tag, ...chips(on)]).toEqual([tag, "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
      expect(on.live).not.toContain(L4["l4.s4.wrongUnpoweredRails"]);
      const moved = run(on, move("jumper1", end, to));
      expect([tag, reading(moved.bench)?.state, reading(moved.bench)?.wiring.kind]).toEqual([tag, "cutoff", kind]);
    }
    // A loop standing alone on the far rails, jumper and all, is still sent over, and every end moves safely.
    const loop = step(s4Board(["y5", "j5"], ["i5", "i7"], ["h7", "z7"]), SWITCH);
    expect(chips(loop)).toEqual(["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails"]);
    expect(reading(run(loop, move("jumper1", "b", "w7")).bench)?.state).toBe("dark");
    expect(run(loop, [...move("resistor", "a", "w5"), ...move("jumper1", "b", "x7")]).s4.done).toBe(true);
  });

  it("the row line needs a real return jumper and an LED clear of the rails (Leo, Darren 5)", () => {
    // A floating jumper, a plus-anchored one, a row 3 one: the loop is open; nothing sends them to the shorter leg.
    for (const jumper of [["e7", "f7"], ["w7", "e7"], ["b3", "e7"]] as Pair[]) {
      expect(s4LineKey(step(s4Board(null, ["c3", "c5"], jumper), SWITCH))).toBe("l4.s4.wrongOpenLoop");
      expect(s4LineKey(step(s4Board(null, ["c4", "c5"], jumper), SWITCH))).toBe("l4.s4.wrongOpenLoop");
    }
    // The old line's move: e7 to the shorter leg's strip.
    expect(noProtectionAfter(step(s4Board(null, ["c3", "c5"], ["w7", "e7"]), SWITCH), move("jumper1", "b", "e5"))).toBe("l4.s4.promptKeepResistor");
    const darren = step(s4Board(["w1", "a3"], ["x1", "a4"], ["w2", "y1"]), SWITCH);
    expect(chips(darren)).toEqual(["l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated"]);
    // Real row errors with a real return keep the row line, and both orders light with no cutoff.
    for (const [led, jumper] of [
      [["c4", "c5"], ["x7", "e5"]],
      [["c4", "c5"], ["x7", "e7"]],
      [["c3", "c5"], ["e7", "x7"]],
    ] as Array<[Pair, Pair]>) {
      const on = step(s4Board(null, led, jumper), SWITCH);
      expect(s4LineKey(on)).toBe("l4.s4.wrongRowMismatch");
      const free = jumper[0][0] === "x" ? "b" : "a";
      const m1 = stripOf(led[0]) === "L3" ? [] : move("led", "a", "d3");
      const m2 = stripOf(jumper[free === "a" ? 0 : 1]) === "L5" ? [] : move("jumper1", free, "d5");
      for (const order of [[...m1, ...m2], [...m2, ...m1]]) {
        let s = on;
        for (const a of order) {
          s = step(s, a);
          expect(reading(s.bench)?.state).not.toBe("cutoff");
        }
        expect(s.s4.done).toBe(true);
      }
    }
  });
  const noProtectionAfter = (s: Lesson, actions: Action[]) => s4PromptKey(run(s, actions));
});

describe("eighth repair: a rail of the other pair fed through the resistor (Leo e6394, F5)", () => {
  it("is named, drawn as fed with no side of its own, and said once when it comes and goes", () => {
    const start = s4Board(["w5", "y5"], null, null);
    expect([otherRails(start.bench), otherRailsLabel(start.bench), otherRailsAria(start.bench)]).toEqual(["resistorFed", L4["l4.canvas.railResistorFed"], L4["l4.canvas.railResistorFedAria"]]);
    expect(start.live).toContain(L4["l4.canvas.railResistorFedAria"]);
    expect(railFeeds(start.bench)).toMatchObject({ LP: { feed: "battery" }, LM: { feed: "battery" }, RP: { feed: "resistor", carries: null }, RM: { feed: "none" } });
    // The beacon lights through that rail, and the label stays true while it does.
    const lit = run(start, [...seat("led", "y7", "x7"), SWITCH]);
    expect([lit.s4.done, otherRails(lit.bench)]).toEqual([true, "resistorFed"]);
    expect(lit.live.split(L4["l4.canvas.railResistorFedAria"]).length - 1).toBe(0);
    // Back to unpowered: said once.
    const gone = step(start, { type: "removePart", part: "resistor" });
    expect([otherRails(gone.bench), otherRailsLabel(gone.bench), otherRailsAria(gone.bench)]).toEqual(["none", L4["l4.canvas.railUnpowered"], null]);
    expect(gone.live.split(L4["l4.canvas.railUnpoweredLive"]).length - 1).toBe(1);
    expect(otherRailsLive(start.bench, gone.bench)).toBe(L4["l4.canvas.railUnpoweredLive"]);
  });

  it("covers either battery rail, either far rail and a far rail reached through a row; a bridge or a short takes over", () => {
    for (const res of [["w5", "y5"], ["w5", "z5"], ["x5", "y5"], ["z5", "x5"]] as Pair[]) expect([res, otherRails(s4Board(res, null, null).bench)]).toEqual([res, "resistorFed"]);
    for (const variant of ["standard", "rightPower"] as const) {
      const s5 = atVariant(variant);
      const through = run(s5, [...seat("resistor", variant === "standard" ? "w6" : "y6", "a6"), ...seat("jumper1", "b6", variant === "standard" ? "y6" : "w6")]);
      expect([variant, otherRails(through.bench)]).toEqual([variant, "resistorFed"]);
      expect(through.live).toContain(L4["l4.canvas.railResistorFedAria"]);
    }
    // A resistor on the far pair alone, or between two rows, feeds nothing.
    expect(otherRails(s4Board(["y5", "z5"], null, null).bench)).toBe("none");
    expect(otherRails(s4Board(["a5", "a6"], null, null).bench)).toBe("none");
    // A jumper bridge names the bridge; a rail short names only the count.
    const bridged = s4Board(["w5", "y5"], null, ["x7", "z7"]);
    expect([otherRails(bridged.bench), railFeeds(bridged.bench).RP.feed, railFeeds(bridged.bench).RM]).toEqual(["one", "resistor", { feed: "jumper", carries: "minus" }]);
    expect(bridged.live).toContain(L4["l4.canvas.railOneBridgedAria"]);
    const shorted = s4Board(["w5", "y5"], null, ["w7", "x7"]);
    expect([otherRails(shorted.bench), railFeeds(shorted.bench).RP.feed]).toEqual(["none", "none"]);
  });
});

// ── Ninth repair (e6454 Astra, e6461 and e6468 Leo, e6464 Darren, e6465 Neon, e6469 Fable) ─────────────────────────

/** What feeds each rail, worked out rail by rail from the nets and nothing else. */
function feedOracle(placed: Placement, power: Power): Record<string, string> {
  const net = nets(placed);
  const plus = net(power.plus);
  const minus = net(power.minus);
  const res = placed.resistor ? [net(stripOf(placed.resistor.a)), net(stripOf(placed.resistor.b))] : null;
  const out: Record<string, string> = {};
  for (const rail of ["LP", "LM", "RP", "RM"] as StripId[]) {
    const here = net(rail);
    if (rail === power.plus || rail === power.minus) out[rail] = "battery";
    else if (here === plus) out[rail] = "jumper:plus";
    else if (here === minus) out[rail] = "jumper:minus";
    else if (plus !== minus && res && ((res[0] === here && (res[1] === plus || res[1] === minus)) || (res[1] === here && (res[0] === plus || res[0] === minus)))) out[rail] = "resistor";
    else out[rail] = "none";
  }
  return out;
}
const feedsOf = (bench: Bench): Record<string, string> => Object.fromEntries(Object.entries(railFeeds(bench)).map(([rail, f]) => [rail, f.feed === "jumper" ? `jumper:${f.carries}` : f.feed]));

describe("ninth repair: each rail of the other pair is fed on its own (Astra e6454, Leo e6461, Darren e6464)", () => {
  it("a rail fed through the resistor stays fed when a jumper bridges the other rail, in both directions, and the pair keeps its name", () => {
    // Astra: the return rail bridged to minus, the plus rail through the resistor. Darren: the same with x3-z3.
    for (const [res, led, jumper] of [
      [["w3", "y3"], ["y5", "z5"], ["z9", "x9"]],
      [["w3", "y3"], ["y6", "z6"], ["x3", "z3"]],
    ] as Array<[Pair, Pair, Pair]>) {
      const before = s4Board(res, led, null);
      expect(feedsOf(before.bench)).toMatchObject({ RP: "resistor", RM: "none" });
      const off = s4Board(res, led, jumper);
      expect([feedsOf(off.bench).RP, feedsOf(off.bench).RM, otherRails(off.bench), otherRailsLabel(off.bench)]).toEqual(["resistor", "jumper:minus", "one", L4["l4.canvas.railOneBridged"]]);
      const lit = step(off, SWITCH);
      expect([lit.s4.done, feedsOf(lit.bench).RP]).toEqual([true, "resistor"]);
    }
    // The other direction: the plus rail bridged by a jumper, the minus rail through the resistor.
    const converse = s4Board(["x5", "z5"], ["y6", "z6"], ["w7", "y7"]);
    expect([feedsOf(converse.bench).RP, feedsOf(converse.bench).RM, otherRails(converse.bench)]).toEqual(["jumper:plus", "resistor", "one"]);
    expect(step(converse, SWITCH).s4.done).toBe(true);
    // Crossed: the far minus rail carries plus, the far plus rail is fed through the resistor from minus.
    const crossed = s4Board(["x5", "y5"], ["z6", "y6"], ["w7", "z7"]);
    expect([feedsOf(crossed.bench).RP, feedsOf(crossed.bench).RM, otherRails(crossed.bench), otherRailsLabel(crossed.bench)]).toEqual(["resistor", "jumper:plus", "oneCrossed", L4["l4.canvas.railOneCrossed"]]);
    expect(step(crossed, SWITCH).s4.done).toBe(true);
    // A rail short still takes over: nothing is fed through the resistor then.
    const shorted = s4Board(["w5", "y5"], null, ["w7", "x7"]);
    expect([feedsOf(shorted.bench).RP, resistorFedRails(shorted.bench)]).toEqual(["none", 0]);
  });

  it("Screen 5 lights for +30 through the mixed pair with the resistor rail drawn fed, on every setup (Leo, Astra)", () => {
    const MIRROR: Record<string, string> = { w: "y", x: "z", y: "w", z: "x", a: "j", b: "i", c: "h", d: "g", e: "f", f: "e", g: "d", h: "c", i: "b", j: "a" };
    const mirror = (id: HoleId): HoleId => `${MIRROR[id[0]]}${id.slice(1)}` as HoleId;
    for (const variant of VARIANT_IDS) {
      const m = (id: HoleId) => (variant === "rightPower" ? mirror(id) : id);
      const far = variant === "rightPower" ? { plus: "LP", minus: "LM" } : { plus: "RP", minus: "RM" };
      // Leo: jumper x7-z7, resistor w5-y5, LED y7-z8.
      const leo = run(atVariant(variant), [...seat("jumper1", m("x7"), m("z7")), ...seat("resistor", m("w5"), m("y5")), ...seat("led", m("y7"), m("z8"))]);
      expect([variant, feedsOf(leo.bench)[far.plus], feedsOf(leo.bench)[far.minus], otherRails(leo.bench)]).toEqual([variant, "resistor", "jumper:minus", "one"]);
      const lit = step(leo, SWITCH);
      expect([variant, lit.result?.outcome, lit.result?.xp, feedsOf(lit.bench)[far.plus]]).toEqual([variant, "unaided", 30, "resistor"]);
      // Astra: the resistor reaches the far plus rail from a row a jumper ties to battery plus; a second jumper returns.
      const astra = run(atVariant(variant), [...seat("resistor", m("j7"), m("y7")), ...seat("led", m("y5"), m("z5")), ...seat("jumper1", m("w7"), m("f7")), ...seat("jumper2", m("z9"), m("x9")), SWITCH]);
      expect([variant, astra.result?.xp, feedsOf(astra.bench)[far.plus], feedsOf(astra.bench)[far.minus]]).toEqual([variant, 30, "resistor", "jumper:minus"]);
    }
  });

  it("matches a rail-by-rail oracle on every Screen 4 board and every Screen 5 board with up to two jumpers, both battery sides", { timeout: 600_000 }, () => {
    const fails: string[] = [];
    let mixed = 0;
    let litMixed = 0;
    const check = (placed: Placement, power: Power, bench: Bench) => {
      const want = feedOracle(placed, power);
      const got = feedsOf({ ...bench, placed });
      if (JSON.stringify(want) !== JSON.stringify(got)) {
        if (fails.length < 12) fails.push(`${power.plus} ${JSON.stringify(placed)} want ${JSON.stringify(want)} got ${JSON.stringify(got)}`);
        return;
      }
      const kinds = Object.values(got);
      if (kinds.includes("resistor") && kinds.some((k) => k.startsWith("jumper"))) {
        mixed++;
        if (wiring(placed, power).kind === "lit") litMixed++;
      }
      // A lit loop never runs through a rail drawn unpowered.
      if (wiring(placed, power).kind === "lit") {
        const net = nets(placed);
        const loop = [placed.led!.a, placed.led!.b, placed.resistor!.a, placed.resistor!.b].map((h) => net(stripOf(h)));
        for (const rail of FAR[power.plus]) if (loop.includes(net(rail)) && got[rail] === "none") if (fails.length < 12) fails.push(`lit through an unpowered ${rail} ${JSON.stringify(placed)}`);
      }
    };
    strips(S4_FIXED, S4_ROWS, S4_PARTS, {}, (placed) => check(placed, P, s4Base.bench));
    expect([mixed > 0, litMixed > 0]).toEqual([true, true]);
    const benches: Record<string, Bench> = { LP: atVariant("standard").bench, RP: atVariant("rightPower").bench };
    strips(["LP", "LM", "RP", "RM"], ["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8"], ["led", "resistor", "jumper1", "jumper2"], { unordered: ["resistor", "jumper1", "jumper2"], chain: ["jumper1", "jumper2"] }, (placed) => {
      for (const power of [LEFT_POWER, RIGHT_POWER]) check(placed, power, benches[power.plus]);
    });
    expect(fails).toEqual([]);
    expect(litMixed).toBeGreaterThan(100);
  });

  it("says the resistor rail beside a bridged one: in the chip line, and once when it arrives", () => {
    const both = `${L4["l4.canvas.railOneBridgedAria"]} ${L4["l4.canvas.railResistorFedAria"]}`;
    // The resistor first, then the bridge: the new pair state is said in full.
    const first = s4Board(["w5", "y5"], null, null);
    const bridged = run(first, seat("jumper1", "x7", "z7"));
    expect([otherRailsAria(bridged.bench), otherRailsLive(first.bench, bridged.bench)]).toEqual([both, both]);
    expect(bridged.live.split(L4["l4.canvas.railResistorFedAria"]).length - 1).toBe(1);
    // The bridge first, then the resistor: only the resistor rail is new.
    const start = run(atS4Build(), [noStarter, ...seat("jumper1", "x7", "z7")]);
    expect(otherRailsAria(start.bench)).toBe(L4["l4.canvas.railOneBridgedAria"]);
    const fed = run(start, seat("resistor", "w5", "y5"));
    expect([otherRailsAria(fed.bench), otherRailsLive(start.bench, fed.bench)]).toEqual([both, L4["l4.canvas.railResistorFedAria"]]);
    expect(fed.live.split(L4["l4.canvas.railOneBridgedAria"]).length - 1).toBe(0);
    // Nothing is said again for a change that leaves the pair as it was.
    expect(otherRailsLive(fed.bench, run(fed, seat("led", "y6", "a6")).bench)).toBeNull();
    // The bridge lifted: the pair is the resistor rail alone.
    const lifted = step(fed, { type: "removePart", part: "jumper1" });
    expect([otherRails(lifted.bench), otherRailsLive(fed.bench, lifted.bench)]).toEqual(["resistorFed", L4["l4.canvas.railResistorFedAria"]]);
    // A jumper joining both far rails while the resistor feeds them: both are fed through the resistor.
    const pair = s4Board(["w5", "y5"], null, ["y7", "z7"]);
    expect([feedsOf(pair.bench).RP, feedsOf(pair.bench).RM, resistorFedRails(pair.bench), otherRails(pair.bench)]).toEqual(["resistor", "resistor", 2, "resistorFed"]);
  });
});

describe("tenth repair: a rail that stops being fed through the resistor is said (Leo low 3, Fable F2, Astra 3, Neon F4.3)", () => {
  it("under a standing bridge the pair is said again, without the resistor line, once", () => {
    const bridge = L4["l4.canvas.railOneBridgedAria"];
    const fedLine = L4["l4.canvas.railResistorFedAria"];
    const start = run(atS4Build(), [noStarter, ...seat("jumper1", "x7", "z7")]);
    const fed = run(start, seat("resistor", "w5", "y5"));
    expect(otherRailsAria(fed.bench)).toBe(`${bridge} ${fedLine}`);
    // The resistor lifted: the bridge stands, the resistor rail is unpowered again.
    const lifted = step(fed, { type: "removePart", part: "resistor" });
    expect([otherRails(lifted.bench), resistorFedRails(lifted.bench), otherRailsAria(lifted.bench)]).toEqual([otherRails(fed.bench), 0, bridge]);
    expect(otherRailsLive(fed.bench, lifted.bench)).toBe(bridge);
    expect([lifted.live.split(bridge).length - 1, lifted.live.includes(fedLine)]).toEqual([1, false]);
    // The same when only the resistor's far end is moved off the rail (Astra's w3-y5 beside x8-z8).
    const astra = run(atS4Build(), [noStarter, ...seat("jumper1", "x8", "z8"), ...seat("resistor", "w3", "y5")]);
    const moved = run(astra, move("resistor", "b", "a5"));
    expect([resistorFedRails(astra.bench), resistorFedRails(moved.bench), otherRailsLive(astra.bench, moved.bench)]).toEqual([1, 0, bridge]);
    // It is said with the action that takes the feed away (the end lifted), and not again when the end comes down.
    const [lift, down] = move("resistor", "b", "a5");
    const lifting = step(astra, lift);
    expect([lifting.live.split(bridge).length - 1, lifting.live.includes(fedLine)]).toEqual([1, false]);
    expect(step(lifting, down).live).not.toContain(bridge);
    // Nothing is said again by a change that leaves the feeds alone.
    expect(otherRailsLive(lifted.bench, run(lifted, seat("led", "c3", "c5")).bench)).toBeNull();
    expect(otherRailsLive(fed.bench, run(fed, seat("led", "c3", "c5")).bench)).toBeNull();
    // The resistor rail alone going dark keeps its own line.
    const alone = s4Board(["w5", "y5"], null, null);
    expect(otherRailsLive(alone.bench, step(alone, { type: "removePart", part: "resistor" }).bench)).toBe(L4["l4.canvas.railUnpoweredLive"]);
  });

  it("every single change on a mixed-feed board that drops the resistor feed under an unchanged bridge is announced", () => {
    let dropped = 0;
    for (const [ja, jb] of [["x7", "z7"], ["w7", "y7"], ["w7", "z7"], ["x7", "y7"]] as Array<[HoleId, HoleId]>)
      for (const [ra, rb] of [["w5", "y5"], ["w5", "z5"], ["x5", "y5"], ["x5", "z5"], ["y5", "w5"], ["z5", "x5"]] as Array<[HoleId, HoleId]>) {
        const before = run(atS4Build(), [noStarter, ...seat("jumper1", ja, jb), ...seat("resistor", ra, rb)]);
        if (resistorFedRails(before.bench) === 0 || otherRails(before.bench) === "resistorFed") continue;
        const after = step(before, { type: "removePart", part: "resistor" });
        if (otherRails(after.bench) !== otherRails(before.bench)) continue;
        dropped++;
        expect(otherRailsLive(before.bench, after.bench), `${ja}-${jb} ${ra}-${rb}`).toBe(otherRailsAria(after.bench));
        expect(after.live, `${ja}-${jb} ${ra}-${rb}`).toContain(otherRailsAria(after.bench)!);
      }
    expect(dropped).toBeGreaterThanOrEqual(4);
  });
});

describe("ninth repair, Screen 4: one missing end is named as one end (Astra e6454, Leo e6461 and e6468, Fable L4)", () => {
  const chips = (s: Lesson) => [s4PromptKey(s), s4LineKey(s)];

  it("a missing return beside a rail fed through the resistor: close the loop, connect the return end, and both ways light", () => {
    for (const [res, led, jumper] of [
      [["w5", "y5"], ["y6", "z6"], ["a7", "b7"]],
      [["w3", "y3"], ["y5", "z5"], ["b7", "a7"]],
      [["w3", "y3"], ["y6", "z6"], ["a8", "a9"]],
    ] as Array<[Pair, Pair, Pair]>) {
      const off = s4Board(res, led, jumper);
      const tag = JSON.stringify([res, led, jumper]);
      expect([tag, otherRails(off.bench), s4PromptKey(off), s4LineKey(off)]).toEqual([tag, "resistorFed", "l4.s4.promptCloseLoop", null]);
      const on = step(off, SWITCH);
      expect([tag, s4Gap(on.bench), ...chips(on)]).toEqual([tag, "unpoweredReturnEnd", "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd"]);
      expect(on.live).toContain(L4["l4.s4.wrongUnpoweredReturnEnd"]);
      expect(on.live).not.toContain(L4["l4.s4.wrongUnpoweredRails"]);
      // Move the leg, or bridge the rail with the jumper: either lights, and neither order of the jumper trips.
      expect(run(on, move("led", "b", `x${led[1].slice(1)}` as HoleId)).s4.done).toBe(true);
      for (const order of [[...move("jumper1", "a", "z9"), ...move("jumper1", "b", "x9")], [...move("jumper1", "b", "x9"), ...move("jumper1", "a", "z9")]]) {
        let s = on;
        for (const a of order) {
          s = step(s, a);
          expect(reading(s.bench)?.state).not.toBe("cutoff");
        }
        expect(s.s4.done).toBe(true);
      }
    }
  });

  it("a missing feed: the plus end in a far rail is sent to battery plus", () => {
    const on = step(s4Board(["x5", "z5"], ["y6", "z6"], ["a7", "b7"]), SWITCH);
    expect([s4Gap(on.bench), ...chips(on)]).toEqual(["unpoweredFeedEnd", "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredFeedEnd"]);
    expect(run(on, move("led", "a", "w6")).s4.done).toBe(true);
    expect(run(on, [...move("jumper1", "a", "y7"), ...move("jumper1", "b", "w7")]).s4.done).toBe(true);
    // The resistor leads, the LED's flat leg already on minus, the resistor's far end in the far plus rail.
    const lead = step(s4Board(["y5", "a5"], ["b5", "x6"], ["a8", "a9"]), SWITCH);
    expect(chips(lead)).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredFeedEnd"]);
    expect(run(lead, move("resistor", "a", "w5")).s4.done).toBe(true);
  });

  it("the return jumper in a far rail keeps its own line; a loop with no end on the battery keeps the rails line", () => {
    const jumper = step(s4Board(null, ["c3", "c5"], ["e5", "z5"]), SWITCH);
    expect([s4Gap(jumper.bench), ...chips(jumper)]).toEqual(["unpoweredReturn", "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn"]);
    expect(run(jumper, move("jumper1", "b", "x5")).s4.done).toBe(true);
    const loop = step(s4Board(["y5", "j5"], ["i5", "i7"], ["h7", "z7"]), SWITCH);
    expect(chips(loop)).toEqual(["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails"]);
    const half = step(s4Board(["y5", "j5"], ["i5", "i7"], ["a8", "a9"]), SWITCH);
    expect(chips(half)).toEqual(["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails"]);
  });

  it("an end whose move would trip the cutoff is never sent anywhere: the board is only open", () => {
    // The LED from battery plus to the far plus rail, the resistor across the far rails: moving y5 to minus puts the
    // LED straight across the battery.
    const on = step(s4Board(["y6", "z6"], ["w5", "y5"], ["a8", "a9"]), SWITCH);
    expect([s4Gap(on.bench), ...chips(on)]).toEqual(["open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
    expect(reading(run(on, move("led", "b", "x5")).bench)?.wiring.kind).toBe("unprotected");
  });

  it("a wire from the resistor's strip keeps the return chip, marks nothing, and its move to minus first is dark with no cutoff (Leo low 4)", () => {
    const row3 = step(s4Board(null, ["c3", "c5"], ["b3", "e7"]), SWITCH);
    expect(chips(row3)).toEqual(["l4.s4.promptJumper", "l4.s4.wrongOpenLoop"]);
    for (const end of ["a", "b"] as const) expect(s4Cues(step(row3, { type: "moveEnd", part: "jumper1", end }))).toEqual([]);
    const tapped = run(row3, move("jumper1", "b", "x7"));
    expect([reading(tapped.bench)?.state, s4PromptKey(tapped)]).toEqual(["dark", "l4.s4.promptKeepResistor"]);
    expect(run(tapped, move("jumper1", "a", "e5")).s4.done).toBe(true);
  });
});

describe("ninth repair: a rail short that hides a bare LED (Astra e6454 P3, Leo e6468)", () => {
  it("the short chip promises no reset, and lifting the short leaves the cutoff with the resistor chip and line", () => {
    for (const key of ["l4.s4.promptRemoveShort", "l4.s4.promptRemoveShortBeforePower", "l4.s4.wrongShort", "l4.s5.rejectShort", "l4.s5.hint2Short"] as const) expect([key, /reset/i.test(L4[key])]).toEqual([key, false]);
    const on = step(s4Board(null, ["w6", "x6"], ["w7", "x7"]), SWITCH);
    expect([reading(on.bench)?.state, s4PromptKey(on), s4LineKey(on)]).toEqual(["cutoff", "l4.s4.promptRemoveShort", "l4.s4.wrongShort"]);
    const lifted = step(on, { type: "removePart", part: "jumper1" });
    expect([reading(lifted.bench)?.state, reading(lifted.bench)?.wiring.kind, s4PromptKey(lifted), s4LineKey(lifted)]).toEqual(["cutoff", "unprotected", "l4.s4.promptKeepResistor", "l4.s4.wrongUnprotected"]);
    // Screen 5: the same board says the short, then the unprotected LED; the cutoff stays on the record.
    const s5 = run(atVariant("standard"), [...seat("resistor", "w3", "a3"), ...seat("led", "w6", "x6"), ...seat("jumper1", "w7", "x7"), SWITCH, { type: "hint" }, { type: "hint" }]);
    expect(s5Hint(s5)?.about).toBe("short");
    const gone = step(s5, { type: "removePart", part: "jumper1" });
    expect([reading(gone.bench)?.state, s5Hint(gone)?.about, gone.attempt?.cutoff]).toEqual(["cutoff", "unprotected", true]);
  });
});

describe("tenth repair, Screen 4: the rails advice is followed to the end (Fable e6515 and e6517, Leo e6516)", () => {
  const chips = (s: Lesson) => [s4PromptKey(s), s4LineKey(s)];
  const RAILS_ADVICE = ["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails"];

  it("Fable's board: a junction on a far rail is only open, switch off and on, and the literal transfer is why", () => {
    const off = s4Board(["y1", "a3"], ["y2", "z1"], ["w1", "w2"]);
    expect([s4Gap(off.bench), ...chips(off)]).toEqual(["open", "l4.s4.promptCloseLoop", null]);
    const on = step(off, SWITCH);
    expect([s4Gap(on.bench), ...chips(on)]).toEqual(["open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
    // The move the old line asked for, like for like: it ends with the LED straight across the battery.
    const moved = run(on, [...move("resistor", "a", "w3"), ...move("led", "a", "w5"), ...move("led", "b", "x5")]);
    expect(reading(moved.bench)?.wiring.kind).toBe("unprotected");
    // The same board with the jumper still on the tray: the chip alone never sends it to the battery rails either.
    for (const s of [s4Board(["y1", "a3"], ["y2", "z1"], null), step(s4Board(["y1", "a3"], ["y2", "z1"], null), SWITCH)]) expect(RAILS_ADVICE).not.toContain(s4PromptKey(s));
  });

  it("the resistor across the far rails with the LED off their junction is only open", () => {
    const on = step(s4Board(["y1", "z1"], ["y2", "a3"], ["a8", "a9"]), SWITCH);
    expect([s4Gap(on.bench), ...chips(on)]).toEqual(["open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
  });

  it("a jumper across the far rails takes every far-rail line away: whole loop and single end", () => {
    const loop = step(s4Board(["y1", "a3"], ["b3", "a5"], ["y2", "z1"]), SWITCH);
    expect([s4Gap(loop.bench), ...chips(loop)]).toEqual(["open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
    const end = step(s4Board(["w5", "a5"], ["b5", "y5"], ["y6", "z6"]), SWITCH);
    expect([s4Gap(end.bench), ...chips(end)]).toEqual(["open", "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop"]);
  });

  it("a bare LED across the far rails keeps the resistor chip and line, switch off and on", () => {
    const off = s4Board(null, ["y2", "z1"], ["a8", "a9"]);
    expect(chips(off)).toEqual(["l4.s4.promptKeepResistor", null]);
    expect(chips(step(off, SWITCH))).toEqual(["l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated"]);
  });

  it("one safe missing end keeps its own line beside a rail fed through the resistor, and connecting it lights", () => {
    const on = step(s4Board(["w5", "y5"], ["y6", "z6"], ["a8", "a9"]), SWITCH);
    expect(chips(on)).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd"]);
    expect(run(on, move("led", "b", "x6")).s4.done).toBe(true);
  });

  it("the return jumper in a far rail gets the close-loop chip with its own line, switch off and on", () => {
    for (const board of [s4Board(null, ["c3", "c5"], ["e5", "z5"]), s4Board(["w5", "y5"], ["y6", "c6"], ["e6", "z6"])]) {
      expect([s4Gap(board.bench), ...chips(board)]).toEqual(["unpoweredReturn", "l4.s4.promptCloseLoop", null]);
      const on = step(board, SWITCH);
      expect(chips(on)).toEqual(["l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn"]);
      expect(run(on, move("jumper1", "b", "x9")).s4.done).toBe(true);
    }
  });

  it("a protected loop standing on the far rails alone keeps the rails chip and line, and both transfers are safe", () => {
    for (const board of [s4Board(["y5", "j5"], ["i5", "i7"], ["h7", "z7"]), s4Board(["y5", "j5"], ["i5", "i7"], ["a8", "a9"])]) {
      const on = step(board, SWITCH);
      expect(chips(on)).toEqual(RAILS_ADVICE);
      expect(wholeTransfer(on.bench.placed, P)).toBeNull();
    }
  });
});

describe("eighth repair: a dealt setup is said once with the deal (Neon e6395)", () => {
  const SETUP = { standard: "l4.s5.setupLeftRailsAria", covered: "l4.s5.setupClipRailsAria", rightPower: "l4.s5.setupRightRailsAria" } as const;
  const LAYOUT = (variant: string): Action[] => (variant === "rightPower" ? [...seat("resistor", "y6", "j6"), ...seat("led", "i6", "i8"), ...seat("jumper1", "h8", "z8")] : [...seat("resistor", "w6", "a6"), ...seat("led", "b6", "b8"), ...seat("jumper1", "c8", "x8")]);
  const count = (text: string, part: string) => text.split(part).length - 1;
  const setups = (live: string) => Object.values(SETUP).filter((key) => live.includes(L4[key]));

  it("fresh deals and practice deals name the covered rows and the battery's rails, exactly once, for every setup", () => {
    const seen = new Set<string>();
    for (const first of [0, 0.4, 0.8])
      for (const pickNext of [0, 0.6]) {
        let s = atS5(seq(first));
        // Six deals: the first hinted solves bring the two fresh setups, the rest are practice.
        for (let i = 0; i < 6; i++) {
          const variant = s.attempt!.variant;
          const solved = run(s, [{ type: "hint" }, ...LAYOUT(variant), SWITCH]);
          expect(solved.attempt?.solved).toBe(true);
          const dealt = step(solved, { type: "deal" }, () => pickNext);
          const next = dealt.attempt!;
          expect(setupAria(dealt.bench)).toBe(L4[SETUP[next.variant]]);
          expect([next.kind, setups(dealt.live)]).toEqual([next.kind, [SETUP[next.variant]]]);
          expect(count(dealt.live, L4[SETUP[next.variant]])).toBe(1);
          expect(dealt.live.endsWith(L4[SETUP[next.variant]])).toBe(true);
          seen.add(`${next.kind}:${next.variant}`);
          s = dealt;
        }
      }
    for (const kind of ["fresh", "practice"]) for (const variant of VARIANT_IDS) expect([...seen]).toContain(`${kind}:${variant}`);
  });
});

// ── Screen 5 ──────────────────────────────────────────────────────────────────

describe("eighth repair, Screen 5: every strip-level board with up to two jumpers, both battery sides, switch off and on", () => {
  it("More help never sends a board into the cutoff, and an isolated loop is still named", { timeout: 600_000 }, () => {
    const FIXED: StripId[] = ["LP", "LM", "RP", "RM"];
    const ROWS: StripId[] = ["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8"];
    const benches: Record<string, Bench> = { left: atVariant("standard").bench, right: atVariant("rightPower").bench };
    const fails: string[] = [];
    const seen: Record<string, number> = {};
    const boards = strips(FIXED, ROWS, ["led", "resistor", "jumper1", "jumper2"], { unordered: ["resistor", "jumper1", "jumper2"], chain: ["jumper1", "jumper2"] }, (placed) => {
      for (const [side, power] of [["left", LEFT_POWER], ["right", RIGHT_POWER]] as Array<[string, Power]>) {
        const w = wiring(placed, power);
        for (const on of [false, true]) {
          if (on && w.kind === "lit") continue;
          const bench: Bench = { ...benches[side], placed, switchOn: on };
          const about = s5Diagnosis(bench);
          seen[about] = (seen[about] ?? 0) + 1;
          const note = (why: string) => {
            if (fails.length < 12) fails.push(`${why} ${side} ${on ? "on" : "off"} ${JSON.stringify(placed)}`);
          };
          if (w.kind === "short" && about !== "short") note("short not named");
          if ((w.kind === "unprotected" || exposed(placed, power)) && w.kind !== "short" && about !== "unprotected") note("unprotected not named");
          if (about === "switch" && (on || trips(placed, power) || exposed(placed, power))) note("switch line on a board that would trip");
          if (about === "polarity" && wiring({ ...placed, led: { a: placed.led!.b, b: placed.led!.a } }, power).kind !== "lit") note("flip does not light");
          if (about === "unpoweredRails") {
            if (farMoves(placed, power).some((p) => trips(p, power))) note("far transfer trips");
            if (!unpoweredLoop(bench)) note("rails line without a loop");
            const hazard = wholeTransfer(placed, power);
            if (hazard) note(`whole transfer: ${hazard}`);
          }
          if (about === "ledJumperBypassUnique" || about === "ledJumperBypass") {
            for (const id of JUMPER_IDS) {
              if (!placed[id]) continue;
              const { [id]: _lifted, ...rest } = placed;
              if (!ledJoined(rest) && trips(rest, power)) note("lifting the bypass trips");
            }
          }
          // A protected loop standing alone between the far rails (either LED direction, nothing tied to the battery)
          // keeps its rails line.
          if (on && about !== "unpoweredRails" && w.kind === "dark") {
            const other = power === LEFT_POWER ? RIGHT_POWER : LEFT_POWER;
            const net = nets(placed);
            const alone = net(other.plus) !== net(power.plus) && net(other.plus) !== net(power.minus) && net(other.minus) !== net(power.plus) && net(other.minus) !== net(power.minus);
            const loop = alone && placed.led && (wiring(placed, other).kind === "lit" || wiring({ ...placed, led: { a: placed.led.b, b: placed.led.a } }, other).kind === "lit");
            const tied = [placed.led, placed.resistor].some((s) => !!s && [s.a, s.b].some((h) => net(stripOf(h)) === net(power.plus) || net(stripOf(h)) === net(power.minus)));
            const tiedJumper = JUMPER_IDS.some((id) => !!placed[id] && [placed[id]!.a, placed[id]!.b].some((h) => net(stripOf(h)) === net(power.plus) || net(stripOf(h)) === net(power.minus)));
            if (loop && !tied && !tiedJumper && !exposed(placed, power) && !ledJoined(placed)) note(`isolated loop named ${about}`);
          }
        }
      }
    });
    expect(fails).toEqual([]);
    expect(boards).toBeGreaterThan(40_000);
    for (const about of ["switch", "short", "unprotected", "unpoweredRails", "polarity", "open", "ledJumperBypassUnique"]) expect([about, seen[about] ?? 0]).not.toEqual([about, 0]);
  });

  it("an unsafe far transfer gets the open line and marks nothing, on both battery sides (Leo e6394)", () => {
    const HINTS: Action[] = [{ type: "hint" }, { type: "hint" }];
    const MIRROR: Record<string, string> = { w: "y", x: "z", y: "w", z: "x", a: "j", b: "i", c: "h", d: "g", e: "f", f: "e", g: "d", h: "c", i: "b", j: "a" };
    const mirror = (id: HoleId): HoleId => `${MIRROR[id[0]]}${id.slice(1)}` as HoleId;
    for (const variant of ["standard", "covered", "rightPower"] as const) {
      const m = (id: HoleId) => (variant === "rightPower" ? mirror(id) : id);
      // The resistor across the far rails, the LED from battery plus, one jumper from the LED to the far minus rail.
      const s = run(atVariant(variant), [...seat("resistor", m("y6"), m("z6")), ...seat("led", m("w7"), m("a7")), ...seat("jumper1", m("z8"), m("b7")), SWITCH, ...HINTS]);
      const hint = s5Hint(s)!;
      expect([variant, hint.about, hint.text, hint.parts]).toEqual([variant, "open", L4["l4.s5.hint2Open"], []]);
      const moved = run(s, move("jumper1", "a", m("x8")));
      expect(reading(moved.bench)?.state).toBe("cutoff");
    }
  });
});
