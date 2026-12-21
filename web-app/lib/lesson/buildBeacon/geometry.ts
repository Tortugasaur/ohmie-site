// Build a Beacon: art coordinates for the breadboard bench (one 780 x 384 stage on every screen), with the hit boxes
// the browser gates and geometry.test.ts check. The cutaway strips are drawn from the same hole points as the holes,
// so the "aligned cutaway" is aligned by construction and the test pins it.

import { COLS, HOLES, ROWS, colOf, holesOf, rowOf, type Col, type HoleId, type RailId, type StripId } from "./board";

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

export const ART_W = 780;
export const ART_H = 384;
/** Hole spacing, in art units, along rows and columns. */
export const PITCH = 32;
/** A hole's press target, in art units: two units clear of its neighbours. */
export const HOLE_HIT = 30;
/** Holes are a keyboard grid (arrow keys), so their pointer target only has to clear WCAG 2.5.8's 24 px. */
export const HOLE_MIN_PX = 24;
export const CONTROL_MIN_PX = 44;

const COL_X: Record<Col, number> = { w: 40, x: 72, a: 124, b: 156, c: 188, d: 220, e: 252, f: 310, g: 342, h: 374, i: 406, j: 438, y: 490, z: 522 };
const ROW_TOP = 58;
export const colX = (col: Col): number => COL_X[col];
export const rowY = (row: number): number => ROW_TOP + (row - 1) * PITCH;
export const holePoint = (id: HoleId): Pt => ({ x: COL_X[colOf(id)], y: rowY(rowOf(id)) });

export const BOARD: Box = { x: 16, y: 22, w: 530, h: 350 };
export const TRENCH: Box = { x: 270, y: 44, w: 22, h: 318 };
/** Column letters sit above row 1; row numbers sit between each rail pair and the main grid. */
export const COL_LABEL_Y = 38;
export const ROW_LABEL_X = [98, 464] as const;

export const boxesOverlap = (a: Box, b: Box, clearance = 0): boolean =>
  a.x < b.x + b.w + clearance && b.x < a.x + a.w + clearance && a.y < b.y + b.h + clearance && b.y < a.y + a.h + clearance;
export const boxContains = (box: Box, p: Pt): boolean => p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h;

export function holeBox(id: HoleId): Box {
  const p = holePoint(id);
  return { x: p.x - HOLE_HIT / 2, y: p.y - HOLE_HIT / 2, w: HOLE_HIT, h: HOLE_HIT };
}

/** The copper strip under a strip's holes, as drawn in the cutaway. */
export function stripBox(strip: StripId): Box {
  const points = holesOf(strip).map(holePoint);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = 9;
  return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
}

/** The rows the fort mounting clip covers, as one plate across the board. */
export function coverBox(rows: readonly number[]): Box | null {
  if (rows.length === 0) return null;
  const top = rowY(Math.min(...rows)) - PITCH / 2;
  const bottom = rowY(Math.max(...rows)) + PITCH / 2;
  return { x: BOARD.x - 6, y: top, w: BOARD.w + 12, h: bottom - top };
}

// ── Right column: battery pack and switch (Screens 4-5), tester (Screens 1-2) ──

export const SIDE: Box = { x: 566, y: 24, w: 198, h: 348 };
export const HOLDER: Box = { x: 574, y: 32, w: 182, h: 104 };
export const SWITCH = { cx: 665, cy: 172, w: 132, h: 48 } as const;
export const switchBox = (): Box => ({ x: SWITCH.cx - SWITCH.w / 2, y: SWITCH.cy - SWITCH.h / 2, w: SWITCH.w, h: SWITCH.h });
export const TESTER: Box = { x: 574, y: 32, w: 182, h: 150 };
/** The two solved vignettes: the lit entrance beacon, then the bumped fort. */
export const INSETS: readonly [Box, Box] = [
  { x: 574, y: 208, w: 182, h: 76 },
  { x: 574, y: 292, w: 182, h: 76 },
];

/** Where a rail's battery terminal sits (above row 1). */
export const railTerminal = (rail: RailId): Pt => ({ x: COL_X[({ LP: "w", LM: "x", RP: "y", RM: "z" } as const)[rail]], y: BOARD.y + 12 });

/** A battery lead from the holder to a rail terminal, routed along the top edge. */
export function leadPath(rail: RailId, side: "plus" | "minus"): Pt[] {
  const end = railTerminal(rail);
  const lane = side === "plus" ? 8 : 15;
  const from: Pt = { x: HOLDER.x + (side === "plus" ? 30 : 60), y: HOLDER.y };
  return [from, { x: from.x, y: lane }, { x: end.x, y: lane }, end];
}

export const polylineD = (points: readonly Pt[]): string => points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

/** A part between two holes: its midpoint, length and angle, for drawing along the line between its legs. */
export function span(a: HoleId, b: HoleId): { mid: Pt; length: number; angle: number } {
  const p = holePoint(a);
  const q = holePoint(b);
  return { mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, length: Math.hypot(q.x - p.x, q.y - p.y), angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI };
}

/** A jumper's curved run between its two holes. */
export function jumperD(a: HoleId, b: HoleId): string {
  const p = holePoint(a);
  const q = holePoint(b);
  const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const bulge = Math.min(22, length * 0.22);
  const nx = -(q.y - p.y) / length;
  const ny = (q.x - p.x) / length;
  return `M ${p.x} ${p.y} Q ${(p.x + q.x) / 2 + nx * bulge} ${(p.y + q.y) / 2 + ny * bulge} ${q.x} ${q.y}`;
}

/** Arrow-key movement on the hole grid: the next hole in that direction, or the same hole at an edge. */
export function gridMove(id: HoleId, key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End"): HoleId {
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
  }
}

export { HOLES };
