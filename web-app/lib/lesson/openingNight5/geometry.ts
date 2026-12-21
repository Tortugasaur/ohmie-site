// Opening Night: where everything sits on the bench art (800 x 500 art units), and the boxes its HTML controls take.
// Pure numbers, pinned by geometry.test.ts: every control is at least 44 px at the smallest supported stage scale, and
// no two controls, and no control and label, ever overlap, for every board the lesson can show.

import { LEAD_IDS, LEAD_ROWS, LED_ROWS, RESISTOR_ROWS, ROWS, type Board, type CheckId, type Grip, type LeadId } from "./lesson";

export interface Pt {
  x: number;
  y: number;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const STAGE_W = 800;
export const STAGE_H = 500;
/** The smallest hit target, in CSS px. */
export const MIN_HIT_PX = 44;
/** Art units per CSS px floor: the stage is never drawn smaller than this scale on a supported desktop window
 * (1024 x 768 gives about 0.74). */
export const MIN_SCALE = 0.74;

const box = (cx: number, cy: number, w: number, h: number): Box => ({ left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 });
export const boxCenter = (b: Box): Pt => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
export const boxSize = (b: Box): { w: number; h: number } => ({ w: b.right - b.left, h: b.bottom - b.top });
export const boxesOverlap = (a: Box, b: Box, gap = 0): boolean => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

// ── Breadboard ────────────────────────────────────────────────────────────────

export const BREADBOARD: Box = { left: 436, top: 36, right: 770, bottom: 464 };
export const ROW_PITCH = 60;
export const rowY = (row: number): number => 70 + (row - 1) * ROW_PITCH;
export const COLS = { a: 478, b: 504, c: 530, d: 556, e: 582, f: 638, g: 664, h: 690, i: 716, j: 742 } as const;
export const LEFT_COLS = [COLS.a, COLS.b, COLS.c, COLS.d, COLS.e] as const;
export const RIGHT_COLS = [COLS.f, COLS.g, COLS.h, COLS.i, COLS.j] as const;
export const TRENCH: Box = { left: 598, top: 44, right: 622, bottom: 456 };
/** Row numbers are printed in the trench, clear of every wire end. */
export const ROW_NUMBER_X = 610;
export const hole = (col: number, row: number): Pt => ({ x: col, y: rowY(row) });

/** Jumper ends go in column a; the resistor in column c; the LED's legs in column e. */
export const LEAD_COL = COLS.a;
export const RESISTOR = { x: COLS.c, top: rowY(RESISTOR_ROWS[0]), bottom: rowY(RESISTOR_ROWS[1]), body: { left: COLS.c - 10, top: 190, right: COLS.c + 10, bottom: 250 } as Box };
export const LED = { legX: COLS.e, rowA: rowY(LED_ROWS[0]), rowB: rowY(LED_ROWS[1]), center: { x: 676, y: (rowY(LED_ROWS[0]) + rowY(LED_ROWS[1])) / 2 } as Pt, r: 24 };

// ── Battery, clips and jumpers ────────────────────────────────────────────────

/** x of both holder terminals; plus on the upper row, minus on the lower. */
export const HOLDER = { tx: 176, plusY: 200, minusY: 300 };
/** Each jumper runs level from its stripped end to the board, then angles to its row. */
export const JUMPER_Y: Record<LeadId, number> = { plus: rowY(2), minus: rowY(6) };
export const JUMPER = { tipStart: 232, tipEnd: 260, bendX: 396, boardX: 446 };
/** Where the clip's jaws bite along the jumper: on the stripped end, or further along on the plastic cover. */
export const GRIP_X: Record<Grip, number> = { copper: 246, insulation: 306 };
/** The clip's body stands off the wire: above it for plus, below it for minus. */
export const CLIP_SIDE: Record<LeadId, 1 | -1> = { plus: -1, minus: 1 };
export const CLIP_BODY = 34;
const LEAD_RISE_X = 204;

export const clipPoint = (lead: LeadId, grip: Grip): Pt => ({ x: GRIP_X[grip], y: JUMPER_Y[lead] });

/** The battery lead: from the holder terminal out, along, and down (or up) into the clip's tail. */
export function batteryLead(lead: LeadId, grip: Grip): Pt[] {
  const ty = lead === "plus" ? HOLDER.plusY : HOLDER.minusY;
  const side = CLIP_SIDE[lead];
  const railY = JUMPER_Y[lead] + side * (CLIP_BODY + 14);
  const x = GRIP_X[grip];
  return [
    { x: HOLDER.tx, y: ty },
    { x: LEAD_RISE_X, y: ty },
    { x: LEAD_RISE_X, y: railY },
    { x, y: railY },
    { x, y: JUMPER_Y[lead] + side * (CLIP_BODY - 6) },
  ];
}

/** The jumper: stripped end, level run, the angle to its row, and the pin in the hole. */
export function jumperPath(lead: LeadId, row: number): Pt[] {
  const y = JUMPER_Y[lead];
  return [
    { x: JUMPER.tipStart, y },
    { x: JUMPER.bendX, y },
    { x: JUMPER.boardX, y: rowY(row) },
    { x: LEAD_COL, y: rowY(row) },
  ];
}

// ── Controls ──────────────────────────────────────────────────────────────────

/** One clip control per lead. It covers both places the clip can bite, so the target never moves under the pointer. */
export function clipHit(lead: LeadId): Box {
  const side = CLIP_SIDE[lead];
  const y = JUMPER_Y[lead] + (side * (CLIP_BODY - 4)) / 2;
  return box((GRIP_X.copper + GRIP_X.insulation) / 2, y, GRIP_X.insulation - GRIP_X.copper + 60, CLIP_BODY + 30);
}

/** One radio per row a wire end can reach. */
export const HOLE_HIT = 59;
export const rowHit = (row: number): Box => box(LEAD_COL, rowY(row), HOLE_HIT, HOLE_HIT);
export const ledHit = (): Box => box(LED.center.x, LED.center.y, 72, 72);

export interface Control {
  id: string;
  box: Box;
}

export function controls(): Control[] {
  return [
    ...LEAD_IDS.map((lead) => ({ id: `clip-${lead}`, box: clipHit(lead) })),
    ...LEAD_IDS.flatMap((lead) => LEAD_ROWS[lead].map((row) => ({ id: `row-${lead}-${row}`, box: rowHit(row) }))),
    { id: "led", box: ledHit() },
  ];
}

// ── Labels and zones ──────────────────────────────────────────────────────────

/** "Long leg" sits beside the long leg, outside the LED's control, whichever way the LED faces. */
export function longLegLabel(board: Board): { at: Pt; box: Box } {
  const y = board.ledFlipped ? LED.rowB + 30 : LED.rowA - 22;
  const at = { x: 632, y };
  return { at, box: { left: at.x, top: y - 14, right: at.x + 76, bottom: y + 6 } };
}

/** The whole area a check looks at. Used by Professor's worked check and by More help; never a single joint for the
 * two-joint checks. */
export function checkZones(check: CheckId): Box[] {
  if (check === "contact") return LEAD_IDS.map((lead) => clipHit(lead));
  if (check === "rows") return LEAD_IDS.map((lead) => ({ left: LEAD_COL - 34, top: rowY(LEAD_ROWS[lead][0]) - 34, right: COLS.e + 22, bottom: rowY(LEAD_ROWS[lead][LEAD_ROWS[lead].length - 1]) + 34 }));
  return [box(LED.center.x - 30, LED.center.y, 150, 96)];
}

export const ALL_ROWS = ROWS;

// ── Scene (Screens 1 and 5) ───────────────────────────────────────────────────

export const SCENE_W = 800;
export const SCENE_H = 500;
export const SCENE_BEACON: Pt = { x: 560, y: 318 };
export const sceneBeaconHit = (): Box => box(SCENE_BEACON.x, SCENE_BEACON.y + 8, 96, 110);
/** Finale: the two friends' lamps, left dimmer and right brighter. */
export const TEASE_LAMPS: readonly { x: number; y: number; bright: boolean }[] = [
  { x: 668, y: 404, bright: false },
  { x: 738, y: 404, bright: true },
];
