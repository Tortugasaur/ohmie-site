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
/** Where a rail pair's name is printed: upright between its two columns, centred on the rows the fort clip leaves
 * open, so the clip never hides it (board-local). */
export function railPairLabel(side: "left" | "right", blocked: readonly number[] = []): Pt {
  const open = ROWS.filter((row) => !blocked.includes(row));
  const rows = open.length > 0 ? open : ROWS;
  return { x: side === "left" ? (COL_X.w + COL_X.x) / 2 : (COL_X.y + COL_X.z) / 2, y: (rowY(rows[0]) + rowY(rows[rows.length - 1])) / 2 };
}

/** Printed length of a rail pair's name at its 11 px size, with a little air (board-local px). */
export const railNameLength = (text: string): number => text.length * 5.6 + 10;
/** Where a rail pair's name goes with parts on the board: on the same line between its two columns, moved to the
 * clear stretch nearest its usual place, so no part or wire that crosses the pair lies under it. Null when no clear
 * stretch is long enough (the name then stays put and is painted over the parts on its halo). */
export function railNameSpot(side: "left" | "right", blocked: readonly number[], seats: ReadonlyArray<{ a: HoleId; b: HoleId }>, length: number): Pt | null {
  const home = railPairLabel(side, blocked);
  const cover = coverBox(blocked);
  const top = cover ? cover.y + cover.h + 10 : TOP_BAND + 2;
  const bottom = rowY(ROWS.length) + HOLE_RECESS / 2 + 2;
  // A part crosses the line between the two columns when its legs sit on either side of it. A jumper's arc and a
  // part's body stand off the straight line between the legs: keep a hole pitch clear around the crossing.
  const busy = seats
    .map(({ a, b }) => [holePoint(a), holePoint(b)] as const)
    .filter(([p, q]) => (p.x - home.x) * (q.x - home.x) < 0)
    .map(([p, q]) => p.y + ((home.x - p.x) / (q.x - p.x)) * (q.y - p.y))
    .sort((m, n) => m - n);
  const edges = [top, ...busy.flatMap((y) => [y - PITCH / 2, y + PITCH / 2]), bottom];
  let best: Pt | null = null;
  for (let i = 0; i < edges.length; i += 2) {
    const from = Math.max(top, edges[i]);
    const to = Math.min(bottom, edges[i + 1]);
    if (to - from < length) continue;
    const y = Math.min(to - length / 2, Math.max(from + length / 2, home.y));
    if (!best || Math.abs(y - home.y) < Math.abs(best.y - home.y)) best = { x: home.x, y };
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
