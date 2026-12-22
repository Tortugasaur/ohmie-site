// Opening Night stage geometry, in stage units (1 unit = 1 CSS px at 1280x640 and at 1024x768). Pure numbers: the
// component draws from these and geometry.test.ts pins hit sizes, spacing and overlap. The board is the shared
// Lesson 4 / Lesson 5 breadboard: 654 x 472, ten rows, L+ L- | a-e | 26 px trench | f-j | R+ R-, one 44 x 44 tile per
// hole (tiles touch and never overlap; the grid is one roving-focus control).

import { COLS, END_IDS, ROW_COUNT, parseHole, powerHole, type Board, type CheckId, type Col, type Hole, type LeadId } from "./lesson";

export type StageMode = "wide" | "stacked";
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

export const CELL = 44;
export const TRENCH = 26;
export const BOARD = { w: 654, h: 472, padX: 6, padY: 16 } as const;
/** Largest scale the stage is drawn at (51.9 px tiles at 1440x900). */
export const MAX_SCALE = 1.18;
/** Movable handles outside the grid keep at least this much between centres, and 8 px between edges. */
export const HANDLE_PITCH = 52;
export const CLEARANCE = 8;

export const STAGE: Record<StageMode, { w: number; h: number; board: Point }> = {
  /** 214 dock, 12 gap, board. */
  wide: { w: 880, h: 560, board: { x: 226, y: 44 } },
  /** Board on top at full size, power dock beneath. In a window too short for it the bench scrolls (openingNight5.css);
   * the stage is not drawn smaller. */
  stacked: { w: 672, h: 696, board: { x: 9, y: 8 } },
};

const colX = (col: Col): number => {
  const i = COLS.indexOf(col);
  return BOARD.padX + i * CELL + (i >= 7 ? TRENCH : 0);
};

/** The 44 x 44 tile of a hole. */
export function holeBox(mode: StageMode, h: Hole): Box {
  const p = parseHole(h);
  if (!p) throw new Error(`no such hole ${h}`);
  const { board } = STAGE[mode];
  return { x: board.x + colX(p.col), y: board.y + BOARD.padY + (p.row - 1) * CELL, w: CELL, h: CELL };
}
export const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const holeCenter = (mode: StageMode, h: Hole): Point => center(holeBox(mode, h));
export const boardBox = (mode: StageMode): Box => ({ ...STAGE[mode].board, w: BOARD.w, h: BOARD.h });

const sq = (cx: number, cy: number, size: number): Box => ({ x: cx - size / 2, y: cy - size / 2, w: size, h: size });

export interface Dock {
  holder: Box;
  switch: Box;
  clip: Record<LeadId, Box>;
  flip: Box;
  /** Where the status pill sits (top-left corner). */
  pill: Point;
  /** Where the Controls locked chip sits when it is not under the pill. */
  lock?: Point;
}

/** The power dock: the cell holder, the rocker switch (56 x 56), both clips (48 x 48) and the LED flip (48 x 48). */
export const DOCK: Record<StageMode, Dock> = {
  wide: {
    pill: { x: 6, y: 4 },
    // The holder sits low enough for Screen 3's first checkpoint to stand above it, clear of the status pill.
    holder: { x: 22, y: 110, w: 170, h: 96 },
    switch: sq(107, 250, 56),
    clip: { plus: sq(58, 330, 48), minus: sq(156, 330, 48) },
    flip: sq(107, 472, 48),
  },
  stacked: {
    pill: { x: 14, y: 508 },
    // The lock chip stands beside the pill, right of the minus feed wire, not under it against the holder.
    lock: { x: 462, y: 508 },
    holder: { x: 14, y: 566, w: 170, h: 96 },
    switch: sq(238, 614, 56),
    clip: { plus: sq(334, 614, 48), minus: sq(430, 614, 48) },
    flip: sq(560, 614, 48),
  },
};

/** The polyline a power jumper follows from its clip to its rail hole. */
export function powerPath(mode: StageMode, side: Board["side"], lead: LeadId): Point[] {
  const from = center(DOCK[mode].clip[lead]);
  const to = holeCenter(mode, powerHole(side, lead));
  const b = boardBox(mode);
  if (mode === "wide") {
    // Down the dock, then along the channel under the board, then up into the bottom-row rail hole.
    const lane = b.y + b.h + (lead === "plus" ? 12 : 26);
    return [{ x: from.x, y: from.y + 24 }, { x: from.x, y: lane }, { x: to.x, y: lane }, to];
  }
  const lane = b.y + b.h + (lead === "plus" ? 6 : 14);
  return [{ x: from.x, y: from.y - 24 }, { x: from.x, y: lane }, { x: to.x, y: lane }, to];
}

const union = (boxes: Box[], pad = 0): Box => {
  const x0 = Math.min(...boxes.map((b) => b.x)) - pad;
  const y0 = Math.min(...boxes.map((b) => b.y)) - pad;
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
  const y1 = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** The region each point of the check looks at. `tight` (Screens 3 and 4) frames the strips the beacon uses; the
 * Screen 5 hint frames the whole strip area, so it never points at a row. */
export function checkZone(mode: StageMode, board: Board, check: CheckId, tight: boolean): Box {
  const dock = DOCK[mode];
  if (check === "switch") return union([dock.holder, dock.switch], 6);
  if (check === "insulation") return union([dock.clip.plus, dock.clip.minus], 6);
  if (check === "led") return union([board.ends.resA, board.ends.resB, board.ends.ledA, board.ends.ledB].map((h) => holeBox(mode, h)), 2);
  // The Screen 5 hint: every hole a lead can sit in, both pairs of rails included (a lead in the wrong rail hole is
  // a wrong row too).
  // The frame's top edge keeps 1 unit, not 2, above the first row it holds: in row 1 it then stands clear of the
  // column letters' descenders (g, j).
  const rowsZone = (z: Box): Box => ({ ...z, y: z.y + 1, h: z.h - 1 });
  if (!tight) return rowsZone(union([holeBox(mode, "L+1"), holeBox(mode, `R-${ROW_COUNT}`)], 2));
  const rows = END_IDS.map((id) => parseHole(board.ends[id])!.row);
  // The parts' own rows, from rail to rail: check 3 matches the rail leads to the powered rails as well as the strips.
  return rowsZone(union([holeBox(mode, `L+${Math.min(...rows)}`), holeBox(mode, `R-${Math.max(...rows)}`)], 2));
}

/** The baseline of the column letters and rail signs, in units below the board's top edge: 6 above row 1, so a
 * descender ends 3 units clear of a frame around that row. */
export const COL_LABEL_Y = BOARD.padY - 6;

/** Screen 3: the 44 x 44 numbered hotspot of each checkpoint, clear of the others. */
export function checkHotspot(mode: StageMode, board: Board, check: CheckId): Box {
  const z = checkZone(mode, board, check, true);
  // Stacked: the first checkpoint stands 38 units further right, over the rocker's far side, so the status pill (HTML,
  // a fixed size) stays clear of it even when a narrow window draws the stage smaller.
  if (check === "switch") return { x: z.x + z.w - 44 + (mode === "stacked" ? 38 : 0), y: z.y - 44 - 4, w: 44, h: 44 };
  if (check === "insulation") return mode === "wide" ? { x: z.x + z.w / 2 - 22, y: z.y + z.h + 4, w: 44, h: 44 } : { x: z.x + z.w / 2 - 22, y: z.y - 44 - 4, w: 44, h: 44 };
  if (check === "row") return { x: z.x + z.w - 44, y: z.y - 44 - 4, w: 44, h: 44 };
  return { x: z.x, y: z.y - 44 - 4, w: 44, h: 44 };
}

export const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const gap = (a: Box, b: Box): number => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
export const inside = (a: Box, outer: Box): boolean => a.x >= outer.x && a.y >= outer.y && a.x + a.w <= outer.x + outer.w && a.y + a.h <= outer.y + outer.h;
export const stageBox = (mode: StageMode): Box => ({ x: 0, y: 0, w: STAGE[mode].w, h: STAGE[mode].h });

/** Arrow-key travel on the hole grid: the next hole in a direction, or the same hole at an edge. */
export function nextHole(h: Hole, key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"): Hole {
  const p = parseHole(h);
  if (!p) return h;
  const c = COLS.indexOf(p.col);
  const col = key === "ArrowLeft" ? Math.max(0, c - 1) : key === "ArrowRight" ? Math.min(COLS.length - 1, c + 1) : c;
  const row = key === "ArrowUp" ? Math.max(1, p.row - 1) : key === "ArrowDown" ? Math.min(ROW_COUNT, p.row + 1) : p.row;
  return `${COLS[col]}${row}`;
}
