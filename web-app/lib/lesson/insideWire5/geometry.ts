// Inside the Wire five screens: stage geometry shared by the art layers and pinned by geometry.test.ts.
// One 880 x 540 bench on every screen: two AA cells, plus-side (amber) wire, bulb, return (slate) wire, rocker switch,
// and one test gap on the return side, bridged by a wire or a sample between two clips. One interior panel inside the
// loop holds the screen's own view: contact lens, sample tray, wire cutaway, inspection close-up or cable rack.

import { calloutBox } from "@/lib/lesson/instantLoop5/geometry";
import type { ClipId, ClipPos, ScreenId } from "./lesson";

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

export const STAGE_W = 880;
export const STAGE_H = 540;

/** Hit boxes never render smaller than this many CSS px (.il-hit). */
export const HIT_MIN_PX = 44;
export const SWITCH_MIN_PX = 48;
/** Clearance kept between neighbouring controls, in CSS px. */
export const HIT_CLEAR_PX = 8;
/** Stage scales the layout is checked at: 960 x 640 (the smallest desktop window), 1024 x 768, 1280 x 640, 1280 x 800
 * and 1440 x 900 windows. */
export const CHECK_SCALES = [0.64, 0.7, 0.78, 0.94, 1.03, 1.2] as const;

/** The interior panel footprint. Never two panels at once. */
export const PANEL: Box = { left: 168, top: 196, right: 712, bottom: 364 };
/** Screen 4's inspection close-up: the same panel, cut short so the cover probe below it stands clear. */
export const MAT_S4: Box = { left: 168, top: 196, right: 712, bottom: 326 };

export const BENCH = {
  /** Holder terminals (both on its right): + on the top row, minus on the bottom row. */
  holder: { tx: 192, topY: 60, gap: 54 },
  bulb: { cx: 440, cy: 72, r: 28, socket: { left: 412.5, right: 467.5, top: 98, bottom: 126 } },
  plus: [
    { x: 192, y: 60 },
    { x: 262, y: 60 },
    { x: 262, y: 112 },
    { x: 414, y: 112 },
  ] as Pt[],
  /** Bulb to switch. */
  returnA: [
    { x: 466, y: 112 },
    { x: 770, y: 112 },
    { x: 770, y: 238 },
  ] as Pt[],
  /** Switch to the right clip's lead. */
  returnB: [
    { x: 770, y: 302 },
    { x: 770, y: 492 },
    { x: 648, y: 492 },
  ] as Pt[],
  /** The left clip's lead back to battery minus. */
  returnC: [
    { x: 232, y: 492 },
    { x: 40, y: 492 },
    { x: 40, y: 172 },
    { x: 228, y: 172 },
    { x: 228, y: 114 },
    { x: 192, y: 114 },
  ] as Pt[],
  housing: { x: 722, y: 238, w: 96, h: 64 },
  switchCenter: { x: 770, y: 270 },
  rockerScale: 1.35,
  /** Where each clip's flexible lead leaves the fixed wire. */
  leadAnchor: { left: { x: 232, y: 492 }, right: { x: 648, y: 492 } } as Record<ClipId, Pt>,
} as const;

/** The wire lying in the gap: 300 long, a 28 tip at each end. */
export const GAP = {
  y: 440,
  x0: 290,
  x1: 590,
  tip: 28,
  /** Jacket 12 thick, bare core 6 thick (the step down at a square collar). */
  jacket: 12,
  core: 6,
  /** Screen 5: the middle of the cable bows up by this much, so it is not Screen 4's straight bar. */
  bow: 6,
} as const;

/** Where a clip bites, along the gap. Screen 1's jacket spot sits further in, so its two targets stay well apart. */
export function clipX(screen: ScreenId, clip: ClipId, pos: ClipPos): number {
  const sign = clip === "left" ? 1 : -1;
  const end = clip === "left" ? GAP.x0 : GAP.x1;
  if (screen === "s2") return clip === "left" ? SAMPLE_GAP.x0 + 8 : SAMPLE_GAP.x1 - 8;
  if (pos === "tip") return end + sign * 14;
  if (pos === "open") return end - sign * 46;
  return end + sign * (screen === "s1" ? 98 : 74);
}
/** The clip's centre: its nose bites the wire at GAP.y; an open clip rests a little below, off the wire. */
export const clipPoint = (screen: ScreenId, clip: ClipId, pos: ClipPos): Pt => ({ x: clipX(screen, clip, pos), y: pos === "open" ? GAP.y + 30 : GAP.y });
/** A clip's control is centred on its body, under the wire, low enough to stay 8 px clear of the cover probe above it
 * on the smallest desktop window. */
export const clipHitCenter = (screen: ScreenId, clip: ClipId, pos: ClipPos): Pt => {
  const p = clipPoint(screen, clip, pos);
  return { x: p.x, y: p.y + 18 };
};

/** Screen 2: the sample test gap (136 between the jaws). */
export const SAMPLE_GAP = { x0: 372, x1: 508, y: GAP.y } as const;

/** Cover check probe: its housing sits over the middle of the gap, with two tips 36 apart on the wire's surface. Its
 * control (120 x 46) wraps the whole 116 x 44 housing, cell end and lamp included, so a focus ring or a forced-colours
 * border goes round the tester and never through it. */
export const PROBE = {
  housing: { x: 382, y: 352, w: 116, h: 44 },
  tips: [422, 458] as const,
  lamp: { cx: 474, cy: 374, r: 8 },
  hit: { x: 440, y: 374, w: 120, h: 46 },
} as const;

export function hitBox(center: Pt, scale: number, w = 44, h = w, minPx = HIT_MIN_PX): Box {
  const hw = Math.max(w, minPx / scale) / 2;
  const hh = Math.max(h, minPx / scale) / 2;
  return { left: center.x - hw, top: center.y - hh, right: center.x + hw, bottom: center.y + hh };
}
export const boxesOverlap = (a: Box, b: Box, clearance = 0): boolean =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > -clearance && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > -clearance;

export const switchBox = (scale: number): Box => hitBox(BENCH.switchCenter, scale, 84, 56, SWITCH_MIN_PX);
export const probeBox = (scale: number): Box => hitBox(PROBE.hit, scale, PROBE.hit.w, PROBE.hit.h);
export const clipBox = (screen: ScreenId, clip: ClipId, pos: ClipPos, scale: number): Box => hitBox(clipHitCenter(screen, clip, pos), scale);

/** A row of equal cells across the panel. */
function row(count: number, top: number, bottom: number, gap: number, left = PANEL.left, right = PANEL.right): Box[] {
  const w = (right - left - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ left: left + i * (w + gap), top, right: left + i * (w + gap) + w, bottom }));
}
/** Screen 2: four sample cards. */
export const TRAY: Box[] = row(4, 204, 356, 16);
/** Screen 5: four rack cells, kept clear of the probe below the panel. */
export const RACK: Box[] = row(4, 204, 326, 16);
/** Screen 3: the two inspect buttons in a column on the panel's left; the cutaway fills the rest. */
export const INSPECT: Box[] = [
  { left: 168, top: 208, right: 318, bottom: 270 },
  { left: 168, top: 290, right: 318, bottom: 352 },
];
export const CUTAWAY: Box = { left: 334, top: 196, right: 712, bottom: 364 };
/** Screen 1: contact lens on the left of the panel, the fort nook on its right. */
export const LENS: Box = { left: 168, top: 196, right: 500, bottom: 364 };
export const NOOK_S1: Box = { left: 520, top: 226, right: 704, bottom: 334 };
/** Screen 5 solved: the restored nook (240 x 140) beside the next-lesson teaser (220 x 116). */
export const NOOK_S5: Box = { left: 190, top: 210, right: 430, bottom: 350 };
export const TEASER: Box = { left: 470, top: 222, right: 690, bottom: 338 };

export const boxCenter = (b: Box): Pt => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
export const boxSize = (b: Box): { w: number; h: number } => ({ w: b.right - b.left, h: b.bottom - b.top });
/** A panel cell's control at a scale: the cell itself, never smaller than the CSS minimum. */
export const cellBox = (cell: Box, scale: number): Box => hitBox(boxCenter(cell), scale, cell.right - cell.left, cell.bottom - cell.top);

export const CALLOUTS = {
  holder: { x: 48, y: 184, w: 98 },
  switch: { x: 876, y: 318, w: 92, anchor: "end" as const },
  probe: { x: 514, y: 360, w: 136, to: { x: 500, y: 374 } },
  gap: { x: 372, y: 392, w: 136 },
  copper: { x: 598, y: 382, w: 124, to: { x: 580, y: 436 } },
  jacket: { x: 372, y: 392, w: 112, to: { x: 440, y: 432 } },
} as const;

/** The holder's name tag sits under the holder. Labels never draw under their minimum size, so on the smallest desktop
 * window (960 wide) the tag grows wide enough to reach the first panel cell; there it slides left, across the return
 * wire, until it stands 5 clear of the panel. */
export function holderCallout(scale: number): { x: number; y: number; w: number } {
  const under = calloutBox(CALLOUTS.holder, scale);
  if (under.right <= PANEL.left - 1) return CALLOUTS.holder;
  return { ...CALLOUTS.holder, x: PANEL.left - 5 - (under.right - under.left) };
}

export const polylineD = (points: readonly Pt[]): string => points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
