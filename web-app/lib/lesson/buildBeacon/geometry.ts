// Build a Beacon: the bench in art units, one unit to one CSS px at the smallest supported windows (1280x640 and
// 1024x768). Lesson-owned, and written to be the same map Lesson 5 uses (Darren, items 643/651).
//
// The board is one 654 x 472 map: ten rows; columns L+ L− | a-e | center trench (26 extra) | f-j | R+ R−. Every hole
// is the centre of a 44 x 44 cell and the cells tile with no gap and no overlap, so each hole is a 44 px target at
// 1.0x and 48-52 px where the window lets the stage grow (capped at 1.18x). The cutaway's copper is drawn from the
// same hole points, so it is aligned by construction; geometry.test.ts pins it.
//
// Two stage layouts carry the same board at the same scale:
//   landscape (window 1200 px or wider)  214 dock | 12 | 654 board, with a 44 control strip below      880 x 516
//   stacked   (narrower)                 654 board on top, a 176 dock band below                       654 x 648
// The status row above the stage is HTML (36 px landscape, 40 px stacked), giving 552 and 688 in all.

import { COLS, HOLES, JUMPER_IDS, PART_IDS, ROWS, colOf, holesOf, rowOf, type Col, type HoleId, type PartId, type Placement, type RailId, type StripId } from "./board";

export interface Pt {
  x: number;
  y: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hole cell pitch: the hard floor for a hole's target, in CSS px, at scale 1. */
export const PITCH = 44;
export const CELL_MIN_PX = 44;
export const CONTROL_MIN_PX = 44;
export const SWITCH_MIN_PX = 48;
/** Edge-to-edge clearance between controls that are not tiled grid cells. */
export const CLEARANCE_PX = 8;
export const MAX_SCALE = 1.18;
export const MIN_LABEL_PX = 10.5;

export const BOARD_W = 654;
export const BOARD_H = 472;
const SIDE_MARGIN = 6;
export const TRENCH_EXTRA = 26;
/** Column letters and rail marks sit in this band above row 1. */
export const TOP_BAND = 24;
/** Battery leads run in this band below row 10. */
export const BOTTOM_BAND = BOARD_H - TOP_BAND - ROWS.length * PITCH;

/** Board-local x of each column's centre. */
const COL_X = Object.fromEntries(COLS.map((col, i) => [col, SIDE_MARGIN + PITCH / 2 + i * PITCH + (i >= 7 ? TRENCH_EXTRA : 0)])) as Record<Col, number>;
export const colX = (col: Col): number => COL_X[col];
export const rowY = (row: number): number => TOP_BAND + PITCH / 2 + (row - 1) * PITCH;
/** Board-local centre of a hole. */
export const holePoint = (id: HoleId): Pt => ({ x: COL_X[colOf(id)], y: rowY(rowOf(id)) });
/** Board-local 44 x 44 cell of a hole: its whole press target. */
export function holeCell(id: HoleId): Box {
  const p = holePoint(id);
  return { x: p.x - PITCH / 2, y: p.y - PITCH / 2, w: PITCH, h: PITCH };
}
/** The trench: the strip of plain plastic between column e and column f. Row numbers are printed in it. */
export const TRENCH: Box = { x: COL_X.e + PITCH / 2, y: TOP_BAND, w: TRENCH_EXTRA, h: ROWS.length * PITCH };
export const HOLE_RECESS = 14;

export const boxesOverlap = (a: Box, b: Box, clearance = 0): boolean =>
  a.x < b.x + b.w + clearance && b.x < a.x + a.w + clearance && a.y < b.y + b.h + clearance && b.y < a.y + a.h + clearance;
export const boxContains = (box: Box, p: Pt): boolean => p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h;
export const shift = (box: Box, by: Pt): Box => ({ ...box, x: box.x + by.x, y: box.y + by.y });

/** The copper under a strip's holes, as drawn in the cutaway (board-local). */
export const COPPER_HALF = 9;
export function stripBox(strip: StripId): Box {
  const points = holesOf(strip).map(holePoint);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { x: Math.min(...xs) - COPPER_HALF, y: Math.min(...ys) - COPPER_HALF, w: Math.max(...xs) - Math.min(...xs) + 2 * COPPER_HALF, h: Math.max(...ys) - Math.min(...ys) + 2 * COPPER_HALF };
}

/** The rows the fort mounting clip covers, as one plate across the board (board-local). */
export function coverBox(rows: readonly number[]): Box | null {
  if (rows.length === 0) return null;
  const top = rowY(Math.min(...rows)) - PITCH / 2;
  const bottom = rowY(Math.max(...rows)) + PITCH / 2;
  return { x: 0, y: top, w: BOARD_W, h: bottom - top };
}

const RAIL_COL: Record<RailId, Col> = { LP: "w", LM: "x", RP: "y", RM: "z" };
/** Where a rail's battery terminal sits: just below row 10 (board-local). */
export const railTerminal = (rail: RailId): Pt => ({ x: COL_X[RAIL_COL[rail]], y: TOP_BAND + ROWS.length * PITCH + 1 });
/** The two lead lanes in the band below row 10 (board-local y). */
export const LEAD_LANE = { plus: BOARD_H - 5.5, minus: BOARD_H - 2 } as const;
/** Clear plastic between a rail's row 10 recess and the top of its lead ferrule: room for a rail cue's outline. */
const FERRULE_GAP = 6;
/** The ferrule's outline width. */
export const FERRULE_STROKE = 1.2;
/** A lead's metal ferrule: it rises from the rail's terminal to just under the rail's row 10 hole, so the lead is seen
 * to plug into that rail and no other (board-local). Drawn above the board face. */
export function leadFerrule(rail: RailId): Box {
  const end = railTerminal(rail);
  const top = rowY(ROWS.length) + HOLE_RECESS / 2 + FERRULE_GAP;
  return { x: end.x - 3.5, y: top, w: 7, h: end.y - top };
}
/** Each rail's printed stripe runs beside its holes, on the side away from the pair's other rail (board-local dx). */
export const RAIL_STRIPE_DX: Record<RailId, number> = { LP: -17, LM: 17, RP: -17, RM: 17 };
/** Stripe widths: the battery's own rails are drawn heavy, every other rail lighter. */
export const RAIL_STRIPE_W = { battery: 4.5, other: 3 } as const;
/** A rail's cue outline (Screen 4 cue, Screen 5 More help): the centre line of a stroke `stroke` wide. It runs
 * around the rail's ten holes, inside the stripe and above the lead ferrule, so its stroke touches neither. */
export const RAIL_CUE = { half: 12, stroke: 2.5, radius: 12 } as const;
export function railCueBox(rail: RailId): Box {
  const x = COL_X[RAIL_COL[rail]];
  const top = rowY(1) - HOLE_RECESS / 2 - 9;
  // Its lower edge runs midway between row 10's recess and the ferrule's outline.
  const bottom = rowY(ROWS.length) + HOLE_RECESS / 2 + (FERRULE_GAP - FERRULE_STROKE / 2) / 2;
  return { x: x - RAIL_CUE.half, y: top, w: 2 * RAIL_CUE.half, h: bottom - top };
}
/** Screen 3's zone outline around a strip: the centre line of a stroke 3 wide. Around a row it stands six units off
 * the copper. Around a rail it keeps the rail cue's half-width, so its stroke stays two units inside the stripe. */
export const ZONE_STROKE = 3;
export function zoneBox(strip: StripId): Box {
  const b = stripBox(strip);
  if (!(strip in RAIL_COL)) return { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 };
  const x = COL_X[RAIL_COL[strip as RailId]];
  return { x: x - RAIL_CUE.half, y: b.y - 6, w: 2 * RAIL_CUE.half, h: b.h + 12 };
}

/** A Hint 2 part ring: its usual radius, the smaller one it takes in the row right under the fort clip, and the air
 * it keeps: `clear` from the clip, the band above row 1 and row 10's lower edge, `ferrule` from a battery lead's
 * ferrule, `side` from the board's left and right edges, `hold` between the marked point and the ring itself. */
export const CUE_RING = { r: 24, tight: 19.5, stroke: 2.5, clear: 3, ferrule: 2, side: 1, hold: 3 } as const;
export interface Ring {
  x: number;
  y: number;
  r: number;
}
/** Where a part's Hint 2 ring goes: on the part's middle (a jumper's is on its arc), kept clear of the fort clip, the
 * band above row 1, the battery lead ferrules, the lead lanes below row 10 and the board's edges. Where the middle
 * leaves no such place (a jumper over a ferrule in row 10), the ring marks the nearest point along the part that does. */
export function cueRing(part: PartId, seat: { a: HoleId; b: HoleId }, cover: Box | null, ferrules: readonly RailId[] = []): Ring {
  const p = holePoint(seat.a);
  const q = holePoint(seat.b);
  const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const bulge = (JUMPER_IDS as readonly string[]).includes(part) ? Math.min(26, length * 0.22) : 0;
  // The quadratic's control point, as jumperD draws it.
  const c = { x: (p.x + q.x) / 2 - ((q.y - p.y) / length) * bulge, y: (p.y + q.y) / 2 + ((q.x - p.x) / length) * bulge };
  const half = CUE_RING.stroke / 2;
  const floor = cover ? cover.y + cover.h + 1 + CUE_RING.clear : TOP_BAND - 2;
  const boxes = ferrules.map((rail) => {
    const f = leadFerrule(rail);
    return { x: f.x - FERRULE_STROKE / 2, y: f.y - FERRULE_STROKE / 2, w: f.w + FERRULE_STROKE };
  });
  const ringAt = (t: number): { ring: Ring; hold: number } => {
    const at = { x: (1 - t) * (1 - t) * p.x + 2 * t * (1 - t) * c.x + t * t * q.x, y: (1 - t) * (1 - t) * p.y + 2 * t * (1 - t) * c.y + t * t * q.y };
    let r: number = CUE_RING.r;
    let y = at.y;
    if (at.y - r - half < floor) {
      r = cover ? CUE_RING.tight : CUE_RING.r;
      y = Math.max(at.y, floor + r + half);
    }
    const reach = r + half;
    const x = Math.min(BOARD_W - reach - CUE_RING.side, Math.max(reach + CUE_RING.side, at.x));
    // Above row 10's lower edge: the lead lanes run in the band below it.
    y = Math.min(y, rowY(ROWS.length) + PITCH / 2 - CUE_RING.clear - reach);
    for (const f of boxes) {
      const dx = Math.max(f.x - x, 0, x - f.x - f.w);
      const R = reach + CUE_RING.ferrule;
      if (dx < R) y = Math.min(y, f.y - Math.sqrt(R * R - dx * dx));
    }
    return { ring: { x, y, r }, hold: r - Math.hypot(at.x - x, at.y - y) };
  };
  let best = ringAt(0.5);
  for (let step = 1; best.hold < CUE_RING.hold && step <= 20; step++)
    for (const t of [0.5 + step * 0.02, 0.5 - step * 0.02]) {
      const next = ringAt(t);
      if (next.hold >= CUE_RING.hold) {
        best = next;
        break;
      }
      if (next.hold > best.hold) best = next;
    }
  return best.ring;
}

/** A Hint 2 rail outline with room left for the part rings: the rounded rectangle `box` (the centre line of a stroke
 * RAIL_CUE.stroke wide) as runs of points, with every stretch left out that would come within `air` units of a
 * ring's stroke. One closed run when no ring is near. */
export function railHintRuns(box: Box, rings: readonly Ring[], air = 4): Pt[][] {
  const r = Math.min(RAIL_CUE.radius, box.w / 2, box.h / 2);
  const points: Pt[] = [];
  const line = (from: Pt, to: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
    for (let i = 0; i < n; i++) points.push({ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
  };
  const arc = (cx: number, cy: number, from: number) => {
    const n = Math.max(1, Math.ceil((Math.PI / 2) * r));
    for (let i = 0; i < n; i++) {
      const a = from + ((Math.PI / 2) * i) / n;
      points.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  };
  const [l, t, rt, bt] = [box.x, box.y, box.x + box.w, box.y + box.h];
  if (box.w > 2 * r) line({ x: l + r, y: t }, { x: rt - r, y: t });
  arc(rt - r, t + r, -Math.PI / 2);
  if (box.h > 2 * r) line({ x: rt, y: t + r }, { x: rt, y: bt - r });
  arc(rt - r, bt - r, 0);
  if (box.w > 2 * r) line({ x: rt - r, y: bt }, { x: l + r, y: bt });
  arc(l + r, bt - r, Math.PI / 2);
  if (box.h > 2 * r) line({ x: l, y: bt - r }, { x: l, y: t + r });
  arc(l + r, t + r, Math.PI);
  const clear = (p: Pt) => rings.every((ring) => Math.hypot(p.x - ring.x, p.y - ring.y) >= ring.r + CUE_RING.stroke / 2 + RAIL_CUE.stroke / 2 + air);
  const keep = points.map(clear);
  if (keep.every(Boolean)) return [[...points, points[0]]];
  // Start the walk at a left-out point so no run wraps around the end of the list.
  const start = keep.indexOf(false);
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  for (let i = 1; i <= points.length; i++) {
    const at = (start + i) % points.length;
    if (keep[at]) run.push(points[at]);
    else {
      if (run.length >= 2) runs.push(run);
      run = [];
    }
  }
  return runs;
}
/** The same outline as SVG path data. */
export const railHintD = (box: Box, rings: readonly Ring[]): string =>
  railHintRuns(box, rings)
    .map((run) => run.map((p, i) => `${i === 0 ? "M" : "L"} ${Number(p.x.toFixed(2))} ${Number(p.y.toFixed(2))}`).join(" "))
    .join(" ");

/** Where a rail pair's name is printed: upright between its two columns, centred on the rows the fort clip leaves
 * open, so the clip never hides it (board-local). */
export function railPairLabel(side: "left" | "right", blocked: readonly number[] = []): Pt {
  const open = ROWS.filter((row) => !blocked.includes(row));
  const rows = open.length > 0 ? open : ROWS;
  return { x: side === "left" ? (COL_X.w + COL_X.x) / 2 : (COL_X.y + COL_X.z) / 2, y: (rowY(rows[0]) + rowY(rows[rows.length - 1])) / 2 };
}

/** Printed length of a rail pair's name at its 11 px size, with a little air (board-local px). */
export const railNameLength = (text: string): number => text.length * 5.6 + 10;
/** Where the LED's + and − marks are printed: 13 units off each leg, across the LED's line, both on one side. A
 * mark beside a rail hole that would stand more than 8 units toward that rail's stripe goes to the other side of its
 * leg, so its sign and halo never cut the stripe. */
export function ledMarks(seat: { a: HoleId; b: HoleId }): { plus: Pt; minus: Pt } {
  const p = holePoint(seat.a);
  const q = holePoint(seat.b);
  const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const u = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
  const side = { x: -u.y, y: u.x };
  const mark = (hole: HoleId, at: Pt, along: number): Pt => {
    const rail = (Object.keys(RAIL_COL) as RailId[]).find((id) => RAIL_COL[id] === colOf(hole));
    const flip = rail !== undefined && (side.x * 13 + along * u.x) * Math.sign(RAIL_STRIPE_DX[rail]) > 8 ? -1 : 1;
    return { x: at.x + flip * side.x * 13 + along * u.x, y: at.y + flip * side.y * 13 + along * u.y };
  };
  return { plus: mark(seat.a, p, -2), minus: mark(seat.b, q, 2) };
}

/** Where a rail pair's name goes with parts on the board: on the same line between its two columns, moved to the
 * clear stretch nearest its usual place, so no part or wire that crosses the pair lies under it. Null when no clear
 * stretch is long enough (the name is then left out). Each part is read as it is drawn: a jumper's arc, any other
 * part's straight lead, the LED's two marks. A seat given without its part is a straight lead. */
const NAME_CORRIDOR = 14;
export function railNameSpot(side: "left" | "right", blocked: readonly number[], seats: ReadonlyArray<{ part?: PartId; a: HoleId; b: HoleId }>, length: number): Pt | null {
  const home = railPairLabel(side, blocked);
  const cover = coverBox(blocked);
  const top = cover ? cover.y + cover.h + 10 : TOP_BAND + 2;
  const bottom = rowY(ROWS.length) + HOLE_RECESS / 2 + 2;
  const busy: Array<[number, number]> = [];
  for (const { part, a, b } of seats) {
    const p = holePoint(a);
    const q = holePoint(b);
    // A part crosses the line between the two columns when its legs sit on either side of it. A part's body stands
    // off the straight line between the legs: keep a hole pitch clear around the crossing.
    if ((p.x - home.x) * (q.x - home.x) < 0) {
      const y = p.y + ((home.x - p.x) / (q.x - p.x)) * (q.y - p.y);
      busy.push([y - PITCH / 2, y + PITCH / 2]);
    }
    // The drawn line itself, wherever it runs inside the name's corridor: a steep diagonal lies in it for many rows,
    // and an arc can swing into it with both legs on one side.
    const span = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const bulge = part !== undefined && (JUMPER_IDS as readonly string[]).includes(part) ? Math.min(26, span * 0.22) : 0;
    const c = { x: (p.x + q.x) / 2 - ((q.y - p.y) / span) * bulge, y: (p.y + q.y) / 2 + ((q.x - p.x) / span) * bulge };
    const steps = Math.max(8, Math.ceil(span / 2));
    const points: Pt[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return { x: (1 - t) * (1 - t) * p.x + 2 * t * (1 - t) * c.x + t * t * q.x, y: (1 - t) * (1 - t) * p.y + 2 * t * (1 - t) * c.y + t * t * q.y };
    });
    if (part === "led") {
      const marks = ledMarks({ a, b });
      points.push(marks.plus, marks.minus);
    }
    const ys = points.filter((at) => Math.abs(at.x - home.x) <= NAME_CORRIDOR + 2).map((at) => at.y);
    if (ys.length > 0) busy.push([Math.min(...ys) - 8, Math.max(...ys) + 8]);
  }
  busy.sort((m, n) => m[0] - n[0]);
  let best: Pt | null = null;
  let from = top;
  for (const [start, end] of [...busy, [bottom, bottom] as [number, number]]) {
    const to = Math.min(bottom, start);
    if (to - from >= length) {
      const y = Math.min(to - length / 2, Math.max(from + length / 2, home.y));
      if (!best || Math.abs(y - home.y) < Math.abs(best.y - home.y)) best = { x: home.x, y };
    }
    from = Math.max(from, end);
  }
  return best;
}

// ── Stage layouts ─────────────────────────────────────────────────────────────

export type LayoutId = "landscape" | "stacked";
export const DOCK_SLOTS = ["tray0", "tray1", "tray2", "tray3", "tray4", "reset"] as const;
export type DockSlot = (typeof DOCK_SLOTS)[number];

export interface Layout {
  id: LayoutId;
  /** Stage art size. */
  w: number;
  h: number;
  /** Height of the HTML status row above the stage. */
  top: number;
  /** Board origin on the stage. */
  board: Pt;
  holder: Box;
  switch: Box;
  tester: Box;
  slots: Record<DockSlot, Box>;
  /** The control strip: one button (cutaway toggle, bump preview) and the caption beside it. */
  stripButton: Box;
  caption: Box;
  /** Screen 3's zone caption: the dock is empty there, so the stacked layout gives it three lines. */
  zoneCaption: Box;
  /** The fort entrance vignette shown once Screen 5 is solved (over the tray). */
  vignette: Box;
  /** The action row beside the strip button: a seated part's actions, or Cancel and the placing line. */
  actions: Box;
  /** Where the battery leads leave the holder, for power on the left rail pair and on the right. */
  leadFrom: Record<"left" | "right", { plus: Pt; minus: Pt }>;
}

const DOCK_W = 214;
const DOCK_GAP = 12;
const STRIP_H = 44;
const slotColumn = (x: number, w: number, y0: number): Record<DockSlot, Box> =>
  Object.fromEntries(DOCK_SLOTS.map((slot, i) => [slot, { x, y: y0 + i * (CONTROL_MIN_PX + CLEARANCE_PX), w, h: CONTROL_MIN_PX }])) as Record<DockSlot, Box>;

const LANDSCAPE: Layout = {
  id: "landscape",
  w: DOCK_W + DOCK_GAP + BOARD_W,
  h: BOARD_H + STRIP_H,
  top: 36,
  board: { x: DOCK_W + DOCK_GAP, y: 0 },
  slots: slotColumn(8, 198, 8),
  switch: { x: 32, y: 324, w: 150, h: 48 },
  holder: { x: 8, y: 384, w: 198, h: 80 },
  tester: { x: 8, y: 8, w: 198, h: 190 },
  stripButton: { x: 8, y: BOARD_H, w: 198, h: STRIP_H },
  caption: { x: DOCK_W + DOCK_GAP, y: BOARD_H + 4, w: BOARD_W, h: STRIP_H - 8 },
  zoneCaption: { x: DOCK_W + DOCK_GAP, y: BOARD_H + 2, w: BOARD_W, h: STRIP_H - 4 },
  vignette: { x: 8, y: 8, w: 198, h: 252 },
  actions: { x: DOCK_W + DOCK_GAP, y: BOARD_H, w: BOARD_W, h: STRIP_H },
  leadFrom: { left: { plus: { x: 174, y: 464 }, minus: { x: 150, y: 464 } }, right: { plus: { x: 174, y: 464 }, minus: { x: 150, y: 464 } } },
};

const STACK_Y = BOARD_H;
const stackSlot = (col: number, row: number): Box => ({ x: 186 + col * 156, y: STACK_Y + 8 + row * 52, w: 148, h: 44 });
const STACKED: Layout = {
  id: "stacked",
  w: BOARD_W,
  h: BOARD_H + 176,
  top: 40,
  board: { x: 0, y: 0 },
  slots: { tray0: stackSlot(0, 0), tray1: stackSlot(1, 0), tray2: stackSlot(2, 0), tray3: stackSlot(0, 1), tray4: stackSlot(1, 1), reset: stackSlot(2, 1) },
  holder: { x: 8, y: STACK_Y + 12, w: 162, h: 76 },
  switch: { x: 14, y: STACK_Y + 100, w: 150, h: 48 },
  tester: { x: 8, y: STACK_Y + 12, w: 162, h: 156 },
  stripButton: { x: 186, y: STACK_Y + 120, w: 148, h: 44 },
  caption: { x: 342, y: STACK_Y + 120, w: 304, h: 44 },
  zoneCaption: { x: 342, y: STACK_Y + 100, w: 304, h: 64 },
  vignette: { x: 186, y: STACK_Y + 8, w: 304, h: 100 },
  actions: { x: 186, y: STACK_Y + 120, w: 460, h: 44 },
  // Left power rises straight into the left rails. Right power leaves the holder clear of the left rail columns, so
  // the leads are never seen to point at the unpowered pair.
  leadFrom: { left: { plus: { x: COL_X.w, y: STACK_Y + 12 }, minus: { x: COL_X.x, y: STACK_Y + 12 } }, right: { plus: { x: 122, y: STACK_Y + 12 }, minus: { x: 146, y: STACK_Y + 12 } } },
};

export const LAYOUTS: Record<LayoutId, Layout> = { landscape: LANDSCAPE, stacked: STACKED };
/** Windows narrower than this stack the dock under the board. */
export const STACK_BELOW_PX = 1200;
/** The landscape stage keeps its full size from this width; the stacked one from this height. */
export const LANDSCAPE_FULL_PX = 1280;
export const STACKED_FULL_PX = 768;
/** The stacked layout: any window under 1200 px wide, and one from 1200 to 1279 px wide that is tall enough for the
 * stacked stage at full size (there the landscape stage would shrink its 44 px holes). */
export const STACKED_QUERY = `(max-width: ${STACK_BELOW_PX - 1}px), (max-width: ${LANDSCAPE_FULL_PX - 1}px) and (min-height: ${STACKED_FULL_PX}px)`;
export const layoutFor = (width: number, height: number): LayoutId => (width < STACK_BELOW_PX || (width < LANDSCAPE_FULL_PX && height >= STACKED_FULL_PX) ? "stacked" : "landscape");

/** A hole's cell on the stage. */
export const stageCell = (layout: Layout, id: HoleId): Box => shift(holeCell(id), layout.board);
export const stagePoint = (layout: Layout, id: HoleId): Pt => {
  const p = holePoint(id);
  return { x: p.x + layout.board.x, y: p.y + layout.board.y };
};

/** A battery lead from the holder to a rail terminal, along its lane below row 10 (stage units). */
export function leadPath(layout: Layout, rail: RailId, side: "plus" | "minus"): Pt[] {
  const end = railTerminal(rail);
  const lane = layout.board.y + LEAD_LANE[side];
  const from = layout.leadFrom[rail[0] === "L" ? "left" : "right"][side];
  const x = layout.board.x + end.x;
  return [from, { x: from.x, y: lane }, { x, y: lane }, { x, y: layout.board.y + end.y }];
}

/** One of `count` equal buttons across the action row, 8 px apart; `spanTo` stretches it over later places. */
export function actionSlot(layout: Layout, index: number, count: number, spanTo = index): Box {
  const { x, y, w, h } = layout.actions;
  const each = (w - (count - 1) * CLEARANCE_PX) / count;
  return { x: x + index * (each + CLEARANCE_PX), y, w: each * (spanTo - index + 1) + CLEARANCE_PX * (spanTo - index), h };
}

export const polylineD = (points: readonly Pt[]): string => points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

/** A part between two holes: its midpoint, length and angle (board-local). */
export function span(a: HoleId, b: HoleId): { mid: Pt; length: number; angle: number } {
  const p = holePoint(a);
  const q = holePoint(b);
  return { mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, length: Math.hypot(q.x - p.x, q.y - p.y), angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI };
}

/** A jumper's soft arc between its two holes (board-local). */
export function jumperD(a: HoleId, b: HoleId): string {
  const p = holePoint(a);
  const q = holePoint(b);
  const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const bulge = Math.min(26, length * 0.22);
  const nx = -(q.y - p.y) / length;
  const ny = (q.x - p.x) / length;
  return `M ${p.x} ${p.y} Q ${(p.x + q.x) / 2 + nx * bulge} ${(p.y + q.y) / 2 + ny * bulge} ${q.x} ${q.y}`;
}

const distToSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};
/** How near a press must land to a part's drawn body to pick it up (board units). */
export const BODY_REACH = 13;
/** The seated part whose drawn body a board-local point lands on: the nearest one within reach, or null. A jumper's
 * arc is followed in short straight pieces. */
export function partNear(placed: Placement, p: Pt): PartId | null {
  let best: { part: PartId; dist: number } | null = null;
  for (const part of PART_IDS) {
    const seat = placed[part];
    if (!seat) continue;
    const a = holePoint(seat.a);
    const b = holePoint(seat.b);
    let dist: number;
    if ((JUMPER_IDS as readonly string[]).includes(part)) {
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const bulge = Math.min(26, length * 0.22);
      const c = { x: (a.x + b.x) / 2 - ((b.y - a.y) / length) * bulge, y: (a.y + b.y) / 2 + ((b.x - a.x) / length) * bulge };
      const at = (t: number): Pt => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });
      dist = Infinity;
      for (let i = 0; i < 12; i += 1) dist = Math.min(dist, distToSegment(p, at(i / 12), at((i + 1) / 12)));
    } else dist = distToSegment(p, a, b);
    if (dist <= BODY_REACH && (!best || dist < best.dist)) best = { part, dist };
  }
  return best?.part ?? null;
}

export const GRID_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"] as const;
export type GridKey = (typeof GRID_KEYS)[number];
export const isGridKey = (key: string): key is GridKey => (GRID_KEYS as readonly string[]).includes(key);

/** Keyboard movement on the hole grid: arrows step one hole, Home and End jump to the row's ends, PageUp and
 * PageDown to rows 1 and 10. At an edge the hole stays. */
export function gridMove(id: HoleId, key: GridKey): HoleId {
  const col = COLS.indexOf(colOf(id));
  const row = rowOf(id);
  const first = ROWS[0];
  const last = ROWS[ROWS.length - 1];
  switch (key) {
    case "ArrowUp":
      return `${COLS[col]}${Math.max(first, row - 1)}`;
    case "ArrowDown":
      return `${COLS[col]}${Math.min(last, row + 1)}`;
    case "ArrowLeft":
      return `${COLS[Math.max(0, col - 1)]}${row}`;
    case "ArrowRight":
      return `${COLS[Math.min(COLS.length - 1, col + 1)]}${row}`;
    case "Home":
      return `${COLS[0]}${row}`;
    case "End":
      return `${COLS[COLS.length - 1]}${row}`;
    case "PageUp":
      return `${COLS[col]}${first}`;
    case "PageDown":
      return `${COLS[col]}${last}`;
  }
}

/** Did a move step over the center trench (between column e and column f)? */
export const crossedTrench = (from: HoleId, to: HoleId): boolean => {
  const pair = [colOf(from), colOf(to)].sort().join("");
  return pair === "ef" && rowOf(from) === rowOf(to);
};

export { HOLES };
