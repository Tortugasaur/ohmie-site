// Build a Beacon board: the breadboard's hidden strips and the connectivity-only circuit classifier, checked against
// rules written a second way: strip membership from the printed hole ids, and the circuit from an independent
// numeric network solver (test-only numbers; nothing numeric reaches the lesson).
import { describe, expect, it } from "vitest";
import {
  COLS,
  HOLES,
  JUMPER_IDS,
  LEFT_POWER,
  RAILS,
  RIGHT_POWER,
  ROWS,
  STRIPS,
  evaluate,
  holesOf,
  isHole,
  legAt,
  pairKind,
  sameStrip,
  stripOf,
  wiring,
  type HoleId,
  type Placement,
  type Power,
} from "./board";

/** Strip membership straight from a printed hole id, with no use of board.ts. */
function expectedStrip(id: string): string {
  const col = id[0];
  const row = id.slice(1);
  if ("wxyz".includes(col)) return `rail-${col}`;
  return `${"abcde".includes(col) ? "left" : "right"}-${row}`;
}

describe("the board", () => {
  it("has ten rows of fourteen holes: two rails, a-e, f-j, two rails", () => {
    expect(ROWS).toHaveLength(10);
    expect(COLS.join("")).toBe("wxabcdefghijyz");
    expect(HOLES).toHaveLength(140);
    expect(new Set(HOLES).size).toBe(140);
    expect(isHole("e4")).toBe(true);
    expect(isHole("e11")).toBe(false);
    expect(isHole("k1")).toBe(false);
  });

  it("has exactly 20 five-hole strips and 4 ten-hole rails", () => {
    expect(STRIPS).toHaveLength(24);
    expect(RAILS).toHaveLength(4);
    for (const rail of RAILS) expect(holesOf(rail), rail).toHaveLength(10);
    const rows = STRIPS.filter((s) => !(RAILS as readonly string[]).includes(s));
    expect(rows).toHaveLength(20);
    for (const strip of rows) expect(holesOf(strip), strip).toHaveLength(5);
    expect(STRIPS.flatMap((s) => holesOf(s)).sort()).toEqual([...HOLES].sort());
  });

  it("joins every unordered pair of holes exactly as the 24 strips say: no link across the trench, none between a rail and the grid", () => {
    let linked = 0;
    for (let i = 0; i < HOLES.length; i += 1) {
      for (let j = i + 1; j < HOLES.length; j += 1) {
        const want = expectedStrip(HOLES[i]) === expectedStrip(HOLES[j]);
        if (want) linked += 1;
        expect(sameStrip(HOLES[i], HOLES[j]), `${HOLES[i]} ${HOLES[j]}`).toBe(want);
      }
    }
    // 20 strips x C(5,2) + 4 rails x C(10,2)
    expect(linked).toBe(20 * 10 + 4 * 45);
  });

  it("names how a probe pair relates", () => {
    expect(pairKind("c4", "e4")).toBe("strip");
    expect(pairKind("e4", "f4")).toBe("trench");
    expect(pairKind("j9", "a9")).toBe("trench");
    expect(pairKind("c4", "c6")).toBe("rows");
    expect(pairKind("w1", "w10")).toBe("rail");
    expect(pairKind("w4", "x4")).toBe("other");
    expect(pairKind("x4", "a4")).toBe("other");
    expect(pairKind("j4", "y4")).toBe("other");
    // Two different rows on one side of the trench, any columns; never a pair that also crosses the trench.
    expect(pairKind("a1", "b2")).toBe("rows");
    expect(pairKind("a4", "b5")).toBe("rows");
    expect(pairKind("f2", "h5")).toBe("rows");
    expect(pairKind("c4", "c6")).toBe("rows");
    expect(pairKind("a5", "f4")).toBe("other");
    expect(pairKind("e4", "f5")).toBe("other");
    for (const a of HOLES) for (const b of HOLES) if (a !== b) expect(sameStrip(a, b), `${a} ${b}`).toBe(pairKind(a, b) === "strip" || pairKind(a, b) === "rail");
  });

  it("finds the leg in a hole", () => {
    const placed: Placement = { led: { a: "c3", b: "c5" }, jumper2: { a: "e5", b: "x5" } };
    expect(legAt("c3", placed)).toEqual({ part: "led", leg: "a" });
    expect(legAt("x5", placed)).toEqual({ part: "jumper2", leg: "b" });
    expect(legAt("c4", placed)).toBeNull();
  });
});

// ── Independent solver ────────────────────────────────────────────────────────
// Five nodes: 0 battery plus, 1 battery minus (ground), 2-4 loose strips. Test-only values, chosen so the classes
// sit far apart.

const CELLS = 3;
const CELL_INNER = 0.01;
const SERIES = 100;
const WIRE = 0.001;
const LED_DROP = 1.8;
const LED_ON = 1;
const LEAK = 1e-9;

function solve(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c += 1) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

interface Net {
  led: [number, number] | null;
  res: [number, number] | null;
  wires: Array<[number, number]>;
}

function numeric(net: Net): "lit" | "unprotected" | "short" | "dark" {
  const attempt = (ledOn: boolean) => {
    const g = Array.from({ length: 5 }, () => Array<number>(5).fill(0));
    const i = Array<number>(5).fill(0);
    const link = (a: number, b: number, conductance: number) => {
      if (a === b) return;
      g[a][a] += conductance;
      g[b][b] += conductance;
      g[a][b] -= conductance;
      g[b][a] -= conductance;
    };
    for (let n = 0; n < 5; n += 1) g[n][n] += LEAK;
    link(0, 1, 1 / CELL_INNER);
    i[0] += CELLS / CELL_INNER;
    i[1] -= CELLS / CELL_INNER;
    if (net.res) link(net.res[0], net.res[1], 1 / SERIES);
    for (const [a, b] of net.wires) link(a, b, 1 / WIRE);
    if (ledOn && net.led && net.led[0] !== net.led[1]) {
      link(net.led[0], net.led[1], 1 / LED_ON);
      i[net.led[0]] += LED_DROP / LED_ON;
      i[net.led[1]] -= LED_DROP / LED_ON;
    }
    // Node 1 is ground: drop its row and column.
    const keep = [0, 2, 3, 4];
    const v4 = solve(keep.map((r) => keep.map((c) => g[r][c])), keep.map((r) => i[r]));
    const v = [v4[0], 0, v4[1], v4[2], v4[3]];
    const across = net.led ? v[net.led[0]] - v[net.led[1]] : 0;
    const ledCurrent = ledOn && net.led && net.led[0] !== net.led[1] ? (across - LED_DROP) / LED_ON : 0;
    const cellCurrent = (CELLS - v[0]) / CELL_INNER;
    return { across, ledCurrent, cellCurrent };
  };
  const off = attempt(false);
  const on = attempt(true);
  // The LED conducts only where conducting is self-consistent.
  const state = on.ledCurrent > 0 ? on : off;
  if (state.ledCurrent > 0.2) return "unprotected";
  if (state.cellCurrent > 1) return "short";
  return state.ledCurrent > 0.001 ? "lit" : "dark";
}

/** Holes for each solver node on a left-powered board: plus rail, minus rail, then three loose strips. */
const NODE_HOLES: HoleId[][] = [
  ["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8"],
  ["x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"],
  ["a1", "b1", "c1", "d1", "e1"],
  ["a2", "b2", "c2", "d2", "e2"],
  ["f1", "g1", "h1", "i1", "j1"],
];

function place(net: Net): Placement {
  const used = [0, 0, 0, 0, 0];
  const take = (node: number): HoleId => NODE_HOLES[node][used[node]++];
  const placed: Placement = {};
  if (net.led) placed.led = { a: take(net.led[0]), b: take(net.led[1]) };
  if (net.res) placed.resistor = { a: take(net.res[0]), b: take(net.res[1]) };
  net.wires.forEach(([a, b], n) => {
    placed[JUMPER_IDS[n]] = { a: take(a), b: take(b) };
  });
  return placed;
}

describe("the circuit classifier against the independent solver", () => {
  const nodes = [0, 1, 2, 3, 4];
  const pairs: Array<[number, number]> = nodes.flatMap((a) => nodes.filter((b) => b > a).map((b) => [a, b] as [number, number]));

  it("agrees for every way the LED and resistor legs can land, with no jumper and with every single jumper", () => {
    const counts: Record<string, number> = {};
    for (const la of nodes) for (const lc of nodes) for (const r1 of nodes) for (const r2 of nodes) {
      for (const wires of [[], ...pairs.map((p) => [p])] as Array<Array<[number, number]>>) {
        // No strip has room for more than five legs.
        const net: Net = { led: [la, lc], res: [r1, r2], wires };
        const load = [0, 0, 0, 0, 0];
        for (const n of [la, lc, r1, r2, ...wires.flat()]) load[n] += 1;
        if (load.some((n, node) => n > NODE_HOLES[node].length)) continue;
        const want = numeric(net);
        const got = wiring(place(net), LEFT_POWER).kind;
        counts[want] = (counts[want] ?? 0) + 1;
        expect(got, JSON.stringify(net)).toBe(want);
      }
    }
    expect(Object.keys(counts).sort()).toEqual(["dark", "lit", "short", "unprotected"]);
    expect(counts.lit).toBeGreaterThan(10);
  });

  it("agrees for every pair of jumpers around the two worked layouts and for parts left on the tray", () => {
    const bases: Net[] = [
      { led: [2, 1], res: [0, 2], wires: [] },
      { led: [0, 2], res: [2, 1], wires: [] },
      { led: [2, 3], res: [0, 2], wires: [] },
      { led: [3, 4], res: [0, 2], wires: [] },
      { led: null, res: [0, 1], wires: [] },
      { led: [0, 1], res: null, wires: [] },
      { led: [1, 0], res: null, wires: [] },
      { led: null, res: null, wires: [] },
    ];
    for (const base of bases) for (const p of pairs) for (const q of pairs) for (const r of [null, ...pairs]) {
      const net: Net = { ...base, wires: r ? [p, q, r] : [p, q] };
      const load = [0, 0, 0, 0, 0];
      for (const n of [...(net.led ?? []), ...(net.res ?? []), ...net.wires.flat()]) load[n] += 1;
      if (load.some((n, node) => n > NODE_HOLES[node].length)) continue;
      expect(wiring(place(net), LEFT_POWER).kind, JSON.stringify(net)).toBe(numeric(net));
    }
  });
});

describe("layouts that must light", () => {
  const lit: Array<[string, Placement, Power]> = [
    ["the guided layout: resistor, then LED, on the left half", { resistor: { a: "w3", b: "a3" }, led: { a: "c3", b: "c5" }, jumper1: { a: "e5", b: "x5" } }, LEFT_POWER],
    ["the other order: LED, then resistor", { led: { a: "w2", b: "b2" }, resistor: { a: "d2", b: "x7" } }, LEFT_POWER],
    ["the right half only, a jumper bringing plus across", { jumper1: { a: "w9", b: "f9" }, resistor: { a: "g9", b: "g7" }, led: { a: "j7", b: "j6" }, jumper2: { a: "f6", b: "x6" } }, LEFT_POWER],
    ["a part straddling the trench", { resistor: { a: "w5", b: "e5" }, led: { a: "d5", b: "f5" }, jumper1: { a: "j5", b: "x1" } }, LEFT_POWER],
    ["rows 5-10 only", { resistor: { a: "w10", b: "a10" }, led: { a: "e10", b: "e6" }, jumper1: { a: "a6", b: "x5" } }, LEFT_POWER],
    ["right-side rails", { resistor: { a: "y1", b: "j1" }, led: { a: "f1", b: "f2" }, jumper1: { a: "j2", b: "z10" } }, RIGHT_POWER],
    ["a spare jumper inside one strip", { resistor: { a: "w3", b: "a3" }, led: { a: "c3", b: "c5" }, jumper1: { a: "e5", b: "x5" }, jumper2: { a: "b5", b: "d5" } }, LEFT_POWER],
    ["three jumpers in the chain", { jumper1: { a: "w1", b: "a1" }, resistor: { a: "b1", b: "b4" }, jumper2: { a: "e4", b: "f8" }, led: { a: "g8", b: "g9" }, jumper3: { a: "j9", b: "x2" } }, LEFT_POWER],
    ["the unused rail pair as an ordinary strip", { resistor: { a: "w3", b: "y3" }, led: { a: "y8", b: "z8" }, jumper1: { a: "z1", b: "x1" } }, LEFT_POWER],
  ];
  it.each(lit)("%s", (_name, placed, power) => {
    expect(wiring(placed, power)).toEqual({ kind: "lit" });
    expect(evaluate(placed, power, true).state).toBe("lit");
    expect(evaluate(placed, power, false).state).toBe("off");
  });
});

describe("layouts that must never light", () => {
  const guided: Placement = { resistor: { a: "w3", b: "a3" }, led: { a: "c3", b: "c5" }, jumper1: { a: "e5", b: "x5" } };
  const cases: Array<[string, Placement, Power, ReturnType<typeof wiring>]> = [
    ["LED straight across the rails", { led: { a: "w4", b: "x4" } }, LEFT_POWER, { kind: "unprotected" }],
    ["LED straight across the rails, resistor seated elsewhere", { led: { a: "w4", b: "x4" }, resistor: { a: "a1", b: "a2" } }, LEFT_POWER, { kind: "unprotected" }],
    ["both resistor legs in one strip, LED to minus", { resistor: { a: "w3", b: "w4" }, led: { a: "w6", b: "x6" } }, LEFT_POWER, { kind: "unprotected" }],
    ["both resistor legs in one five-hole strip, loop otherwise complete", { jumper1: { a: "w3", b: "a3" }, resistor: { a: "b3", b: "c3" }, led: { a: "e3", b: "e5" }, jumper2: { a: "a5", b: "x5" } }, LEFT_POWER, { kind: "unprotected" }],
    ["a jumper across the resistor", { ...guided, jumper2: { a: "w8", b: "b3" } }, LEFT_POWER, { kind: "unprotected" }],
    ["a jumper from the plus rail to the minus rail", { ...guided, jumper2: { a: "w8", b: "x8" } }, LEFT_POWER, { kind: "short" }],
    ["a rail short through two jumpers and a strip", { jumper1: { a: "w1", b: "a1" }, jumper2: { a: "e1", b: "x1" } }, LEFT_POWER, { kind: "short" }],
    ["the LED turned round", { ...guided, led: { a: "c5", b: "c3" } }, LEFT_POWER, { kind: "dark", reason: "reversed" }],
    ["the LED turned round straight across the rails", { led: { a: "x4", b: "w4" } }, LEFT_POWER, { kind: "dark", reason: "reversed" }],
    ["both LED legs in one strip", { ...guided, led: { a: "c3", b: "d3" } }, LEFT_POWER, { kind: "dark", reason: "ledOneStrip" }],
    ["a jumper across the LED", { ...guided, jumper2: { a: "b3", b: "b5" } }, LEFT_POWER, { kind: "dark", reason: "ledBypassed" }],
    ["a missed row", { ...guided, led: { a: "c4", b: "c5" } }, LEFT_POWER, { kind: "dark", reason: "open" }],
    ["a leg on the far side of the trench", { ...guided, led: { a: "f3", b: "c5" } }, LEFT_POWER, { kind: "dark", reason: "open" }],
    ["a rail pair the battery is not wired to", { resistor: { a: "y3", b: "j3" }, led: { a: "h3", b: "h5" }, jumper1: { a: "j5", b: "z5" } }, LEFT_POWER, { kind: "dark", reason: "open" }],
    ["the guided layout with the battery on the other side", guided, RIGHT_POWER, { kind: "dark", reason: "open" }],
    ["no return jumper", { resistor: guided.resistor, led: guided.led }, LEFT_POWER, { kind: "dark", reason: "open" }],
    ["the resistor still on the tray", { led: { a: "c3", b: "c5" }, jumper1: { a: "e5", b: "x5" } }, LEFT_POWER, { kind: "dark", reason: "partsOut" }],
    ["an empty board", {}, LEFT_POWER, { kind: "dark", reason: "partsOut" }],
    ["both resistor legs in one strip, nothing else", { resistor: { a: "a3", b: "b3" }, led: { a: "c3", b: "c5" } }, LEFT_POWER, { kind: "dark", reason: "resistorBypassed" }],
  ];
  it.each(cases)("%s", (_name, placed, power, want) => {
    expect(wiring(placed, power)).toEqual(want);
    const on = evaluate(placed, power, true).state;
    expect(on).toBe(want.kind === "dark" ? "dark" : "cutoff");
    expect(evaluate(placed, power, false).state).toBe("off");
  });

  it("never lights with the switch off, whatever the wiring", () => {
    expect(evaluate(guided, LEFT_POWER, false)).toEqual({ state: "off", wiring: { kind: "lit" } });
  });

  it("gives the same answer for the mirrored layout on the right rails", () => {
    const mirror = (id: HoleId): HoleId => `${COLS[COLS.length - 1 - COLS.indexOf(id[0] as (typeof COLS)[number])]}${id.slice(1)}` as HoleId;
    // Mirroring swaps which rail of a pair is nearest the edge: z is the mirror of w, y of x.
    const flipped = Object.fromEntries(Object.entries(guided).map(([part, seat]) => [part, { a: mirror(seat.a), b: mirror(seat.b) }])) as Placement;
    expect(stripOf(flipped.resistor!.a)).toBe("RM");
    expect(wiring(flipped, { plus: "RM", minus: "RP" })).toEqual({ kind: "lit" });
    expect(wiring(flipped, RIGHT_POWER)).toEqual({ kind: "dark", reason: "reversed" });
  });
});
