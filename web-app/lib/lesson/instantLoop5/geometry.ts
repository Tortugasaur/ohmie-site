// Instant Loop five screens: art geometry shared by the stage layers and pinned by geometry.test.ts.
// One series loop in every view: battery + → plus-side wire → bulb → minus-side wire → switch → battery −.

import { CLIP_IDS, type ClipId, type WireId } from "./lesson";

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
/** A clip on a wire: `vertical` turns its frame a quarter turn (frame x runs down the wire). */
export interface ClipPoint extends Pt {
  vertical: boolean;
}
/** Where an open clip's lifted jaw sits, in the clip's own frame (before the vertical turn). */
export interface JawPose {
  tx: number;
  ty: number;
  rot: number;
  mirror?: boolean;
}

/** Half the bare gap left in the wire at an open clip, along the wire. */
export const CLIP_GAP = 11;
/** Hit boxes never render smaller than this many CSS px (globals.css .il-hit). */
export const CLIP_MIN_PX = 44;
export const SWITCH_MIN_PX = 48;

export function polylineLength(points: readonly Pt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return total;
}

export const polylineD = (points: readonly Pt[]): string => points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

/** Cut a wire at a point on it, leaving `gap` bare on each side (0 = the two halves meet under a closed clip). */
export function splitWire(points: readonly Pt[], at: Pt, gap: number): [Pt[], Pt[]] {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    const t = ((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / (len * len);
    const off = Math.abs((at.x - a.x) * (b.y - a.y) - (at.y - a.y) * (b.x - a.x)) / len;
    if (t < 0 || t > 1 || off > 0.5) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    return [
      [...points.slice(0, i), { x: at.x - ux * gap, y: at.y - uy * gap }],
      [{ x: at.x + ux * gap, y: at.y + uy * gap }, ...points.slice(i)],
    ];
  }
  throw new Error(`clip point ${at.x},${at.y} is not on the wire`);
}

/** The open jaw as drawn in its own frame: grip block, two prong tips and the outline its hit area must cover. */
export const JAW_SHAPE = {
  grip: { x: -19, y: 0 },
  prongTop: { x: 16, y: -11 },
  prongBottom: { x: 16, y: 11 },
  outline: [
    { x: -27, y: -7 },
    { x: -11, y: -7 },
    { x: -11, y: 7 },
    { x: -27, y: 7 },
    { x: 17, y: -12 },
    { x: 17, y: 12 },
    { x: 8, y: -6 },
    { x: 8, y: 6 },
  ],
} as const;

/** A point of the open jaw's frame in art coordinates (jaw pose, then the clip's turn and position). */
export function jawPoint(clip: ClipPoint, pose: JawPose, p: Pt): Pt {
  const r = (pose.rot * Math.PI) / 180;
  let x = p.x * Math.cos(r) - p.y * Math.sin(r);
  const y0 = p.x * Math.sin(r) + p.y * Math.cos(r);
  if (pose.mirror) x = -x;
  x += pose.tx;
  const y = y0 + pose.ty;
  return clip.vertical ? { x: clip.x - y, y: clip.y + x } : { x: clip.x + x, y: clip.y + y };
}

/** The padded art-space box around a drawn open jaw: the clip's button also takes clicks here. */
export function openJawBox(clip: ClipPoint, pose: JawPose, pad = 3): Box {
  const pts = JAW_SHAPE.outline.map((p) => jawPoint(clip, pose, p));
  return {
    left: Math.min(...pts.map((p) => p.x)) - pad,
    top: Math.min(...pts.map((p) => p.y)) - pad,
    right: Math.max(...pts.map((p) => p.x)) + pad,
    bottom: Math.max(...pts.map((p) => p.y)) + pad,
  };
}

export const jawTransform = (pose: JawPose): string => `translate(${pose.tx} ${pose.ty})${pose.mirror ? " scale(-1 1)" : ""} rotate(${pose.rot})`;

/** A control's square hit box in art units at a stage scale: `size` art units or the CSS minimum, whichever is larger. */
export function hitBox(center: Pt, scale: number, size = 44, minPx = CLIP_MIN_PX): Box {
  const half = Math.max(size, minPx / scale) / 2;
  return { left: center.x - half, top: center.y - half, right: center.x + half, bottom: center.y + half };
}

/** Smallest on-screen size for any art label, in CSS px (Design.md: at least 10.5 px at every viewport). */
export const MIN_LABEL_PX = 10.6;

export interface CalloutBox {
  x: number;
  y: number;
  w: number;
  sub?: boolean;
  to?: Pt;
  anchor?: "start" | "end";
}

/** Box and leader start of a Callout at a Stage scale. Small stages grow the whole box with its text. */
export function calloutGeometry({ x, y, w, sub = false, to, anchor = "start" }: CalloutBox, scale: number) {
  const k = Math.max(1, MIN_LABEL_PX / (scale * (sub ? 11 : 12.5)));
  const bw = w * k;
  const h = (sub ? 40 : 24) * k;
  const left = anchor === "end" ? x - bw : x;
  const beside = !!to && to.y > y && to.y < y + h;
  const lead: Pt | null = to ? { x: to.x < left ? left : to.x > left + bw ? left + bw : to.x, y: beside ? y + h / 2 : to.y < y ? y : y + h } : null;
  return { k, left, bw, h, lead };
}

export const calloutBox = (spec: CalloutBox, scale: number): Box => {
  const g = calloutGeometry(spec, scale);
  return { left: g.left, top: spec.y, right: g.left + g.bw, bottom: spec.y + g.h };
};

export const boxesOverlap = (a: Box, b: Box, clearance = 0): boolean =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > -clearance && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > -clearance;

// ── Screen 2: the fort lamp, magnified 1.95x and cut away (780 x 612; the lamp sits OX right of the old 600 frame) ──

export const CUT_W = 780;
export const CUT_H = 612;
const OX = 90;
const cut = (x: number, y: number): Pt => ({ x: x + OX, y });

export const CUTAWAY = {
  ox: OX,
  pivot: cut(372, 446),
  contact: cut(448, 446),
  rocker: cut(410, 512),
  rockerHit: { w: 124, h: 70 },
  bulb: { cx: 300 + OX, cy: 150, r: 34, socket: { left: 272.5 + OX, right: 327.5 + OX, top: 186, bottom: 230 } },
  /** Plus-side wire: battery + (top cell, right end) → left stem → bulb left pad. */
  plus: [cut(254, 460), cut(280, 460), cut(280, 230)],
  /** Minus-side wire, first run: bulb right pad → right stem → switch pivot. */
  minusA: [cut(320, 230), cut(320, 446), cut(372, 446)],
  /** Minus-side wire, second run: switch contact → bottom run → battery − (bottom cell, right end). */
  minusB: [cut(448, 446), cut(484, 446), cut(484, 554), cut(300, 554), cut(300, 502), cut(258, 502)],
} as const;

/** One quick-disconnect clip per internal wire, staggered along the stems so their centres sit well apart. */
export const WIRE_CLIPS: Record<WireId, ClipPoint> = {
  plus: { ...cut(280, 266), vertical: true },
  minus: { ...cut(320, 404), vertical: true },
};
/** The plus clip lifts to the left of the stem, the minus clip to the right, each away from the other wire. */
export const WIRE_JAW_POSE: Record<WireId, JawPose> = {
  plus: { tx: -4, ty: 24, rot: 28 },
  minus: { tx: -4, ty: -24, rot: -28 },
};

/** Screen 2's seven labels. Each sits clear of both wire clips' hit boxes and raised jaws at every stage scale
 * (geometry.test.ts): the left column beside the plus stem, the right column beside the minus stem, the series
 * bridge label under the base. */
export const CUTAWAY_CALLOUTS = {
  insulator: { x: 8, y: 150, w: 128, to: { x: 390, y: 204 } },
  socket: { x: 772, y: 92, w: 178, sub: true, anchor: "end", to: { x: 418, y: 200 } },
  plusWire: { x: 312, y: 288, w: 118, anchor: "end", to: { x: 364, y: 302 } },
  minusWire: { x: 452, y: 262, w: 124, to: { x: 418, y: 276 } },
  holder: { x: 8, y: 330, w: 170, sub: true, to: { x: 204, y: 434 } },
  bridge: { x: 8, y: 582, w: 192, to: { x: 202, y: 500 } },
  baseSwitch: { x: 700, y: 336, w: 138, anchor: "end", to: { x: 510, y: 438 } },
} as const satisfies Record<string, CalloutBox>;

export const cutawayRockerBox = (scale: number): Box => {
  const w = Math.max(CUTAWAY.rockerHit.w, SWITCH_MIN_PX / scale);
  const h = Math.max(CUTAWAY.rockerHit.h, SWITCH_MIN_PX / scale);
  return { left: CUTAWAY.rocker.x - w / 2, right: CUTAWAY.rocker.x + w / 2, top: CUTAWAY.rocker.y - h / 2, bottom: CUTAWAY.rocker.y + h / 2 };
};

// ── Screens 3-5: the same parts unfolded into a flat rectangular loop (640 x 450) ───────────────────────────────

export const LOOP_W = 640;
export const LOOP_H = 450;

export const LOOP = {
  /** The blade hinges where the bulb's wire arrives and closes onto the contact on the battery − side, the same way
   * round as the lamp's base switch in the cutaway. */
  pivot: { x: 540, y: 178 },
  switchContact: { x: 540, y: 262 },
  switchCenter: { x: 540, y: 220 },
  bladeLength: 84,
  housing: { x: 498, y: 164, w: 84, h: 112 },
  batteryPlus: { x: 196, y: 252 },
  batteryMinus: { x: 196, y: 318 },
  bulb: { cx: 320, cy: 52, r: 28, socket: { left: 292.5, right: 347.5, top: 78, bottom: 106 } },
  /** Plus-side wire: battery + → bulb left pad. */
  plus: [
    { x: 196, y: 252 },
    { x: 250, y: 252 },
    { x: 250, y: 120 },
    { x: 300, y: 120 },
    { x: 300, y: 104 },
  ] as Pt[],
  /** Minus-side wire, first run: bulb right pad → switch pivot. */
  minusA: [
    { x: 340, y: 104 },
    { x: 340, y: 120 },
    { x: 540, y: 120 },
    { x: 540, y: 178 },
  ] as Pt[],
  /** Minus-side wire, second run: switch contact → battery −. */
  minusB: [
    { x: 540, y: 262 },
    { x: 540, y: 400 },
    { x: 250, y: 400 },
    { x: 250, y: 318 },
    { x: 196, y: 318 },
  ] as Pt[],
} as const;

/** Through the bulb: left pad, lead-in, filament, lead-in, right pad. */
const FILAMENT: Pt[] = [
  { x: 300, y: 104 },
  { x: 300, y: 82 },
  { x: 308.2, y: 75 },
  { x: 308.2, y: 50.6 },
  { x: 314.4, y: 58.2 },
  { x: 320, y: 45.8 },
  { x: 325.6, y: 58.2 },
  { x: 331.8, y: 50.6 },
  { x: 331.8, y: 75 },
  { x: 340, y: 82 },
  { x: 340, y: 104 },
];

/** Screen 3's four trace segments in loop order (il5.s3.seg1Aria..seg4Aria). Segment 3 ends at the switch pivot and
 * segment 4 starts at the switch contact; the blade between them is drawn by the stage at its current angle. */
export const TRACE_PATHS: Pt[][] = [LOOP.plus, FILAMENT, LOOP.minusA, LOOP.minusB];
/** Where each segment's stage button sits (centre), clear of the switch and of each other. Segment 2's sits beside
 * the bulb so the filament stays in view. */
export const TRACE_HITS: Pt[] = [
  { x: 250, y: 186 },
  { x: 372, y: 48 },
  { x: 440, y: 120 },
  { x: 300, y: 400 },
];
/** A point on each segment's own path: a pressed pointer passing over it (or over the segment's button) traces it. */
export const TRACE_DRAG: Pt[] = [
  { x: 250, y: 186 },
  { x: 320, y: 45.8 },
  { x: 440, y: 120 },
  { x: 300, y: 400 },
];
/** Does a pressed pointer at `p` (art units) trace segment `index`? */
export function traceDragHit(index: number, p: Pt, scale: number): boolean {
  const reach = Math.max(22, 22 / scale);
  const on = TRACE_DRAG[index];
  if (Math.hypot(p.x - on.x, p.y - on.y) <= reach) return true;
  const box = hitBox(TRACE_HITS[index], scale);
  return p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
}

/** Six clips on the loop, clockwise from battery plus. */
export const LOOP_CLIPS: Record<ClipId, ClipPoint> = {
  batteryPlus: { x: 222, y: 252, vertical: false },
  lampIn: { x: 274, y: 120, vertical: false },
  lampOut: { x: 368, y: 120, vertical: false },
  switchBulb: { x: 540, y: 150, vertical: true },
  switchBattery: { x: 540, y: 330, vertical: true },
  batteryMinus: { x: 222, y: 318, vertical: false },
};
/** Which wire run each clip sits on. */
export const LOOP_CLIP_WIRE: Record<ClipId, "plus" | "minusA" | "minusB"> = {
  batteryPlus: "plus",
  lampIn: "plus",
  lampOut: "minusA",
  switchBulb: "minusA",
  switchBattery: "minusB",
  batteryMinus: "minusB",
};
/** Battery clips stand straight up (plus) or down (minus), clear of the holder; lampOut is mirrored clear of the socket. */
export const LOOP_JAW_POSE: Record<ClipId, JawPose> = {
  batteryPlus: { tx: 0, ty: -30, rot: -90 },
  lampIn: { tx: -4, ty: -24, rot: -28 },
  lampOut: { tx: 4, ty: -24, rot: -28, mirror: true },
  switchBulb: { tx: -4, ty: -24, rot: -28 },
  switchBattery: { tx: -4, ty: -24, rot: -28 },
  batteryMinus: { tx: 0, ty: 30, rot: 90 },
};

/** Clearance kept between neighbouring controls, in CSS px. */
export const HIT_CLEAR_PX = 8;

/** The model switch's hit box: the full housing when no clips are live (Screen 3); with clips it spans the room left
 * between the two switch clips' boxes, HIT_CLEAR_PX clear of each, so the three never crowd at any stage scale. */
export function loopSwitchHit(scale: number, clips: boolean): { cy: number; w: number; h: number } {
  const w = Math.max(76, SWITCH_MIN_PX / scale);
  if (!clips) return { cy: LOOP.switchCenter.y, w, h: 112 };
  const half = Math.max(22, CLIP_MIN_PX / 2 / scale);
  const margin = Math.max(2, HIT_CLEAR_PX / scale);
  const top = LOOP_CLIPS.switchBulb.y + half + margin;
  const bottom = LOOP_CLIPS.switchBattery.y - half - margin;
  return { cy: (top + bottom) / 2, w, h: Math.max(SWITCH_MIN_PX / scale, Math.min(112, bottom - top)) };
}

export function loopSwitchBox(scale: number, clips: boolean): Box {
  const sw = loopSwitchHit(scale, clips);
  return { left: LOOP.switchCenter.x - sw.w / 2, right: LOOP.switchCenter.x + sw.w / 2, top: sw.cy - sw.h / 2, bottom: sw.cy + sw.h / 2 };
}

/** An open loop clip's jaw hit area, trimmed so it stays HIT_CLEAR_PX clear of the switch's box. */
export function loopJawHit(id: ClipId, scale: number): Box {
  const box = openJawBox(LOOP_CLIPS[id], LOOP_JAW_POSE[id]);
  const swBox = loopSwitchBox(scale, true);
  const clear = HIT_CLEAR_PX / scale;
  if (boxesOverlap(box, swBox, clear)) {
    if (LOOP_CLIPS[id].y < (swBox.top + swBox.bottom) / 2) box.bottom = Math.min(box.bottom, swBox.top - clear);
    else box.top = Math.max(box.top, swBox.bottom + clear);
  }
  return box;
}

/** Loop labels: the holder's name under it, the switch state inside the loop under the switch. */
export const LOOP_CALLOUTS = {
  holder: { x: 14, y: 382, w: 160, sub: true },
  switch: { x: 488, y: 356, w: 104, anchor: "end", to: { x: 530, y: 272 } },
} as const satisfies Record<string, CalloutBox>;

/** Screen 5 solved: the restored fort book vignette and the plastic vs copper teaser, inside the loop. */
export const SOLVED_INSETS = {
  fort: { x: 270, y: 158, w: 218, h: 112 },
  teaser: { x: 270, y: 276, w: 218, h: 70 },
} as const;

/** Screen 5 More help: the whole wire run on one side of the bulb, never a single clip. */
export const HINT_REGION: Record<"plus" | "minus", Pt[]> = {
  plus: LOOP.plus.slice(0, 4),
  minus: [{ x: 340, y: 120 }, { x: 540, y: 120 }, { x: 540, y: 400 }, { x: 250, y: 400 }, { x: 250, y: 318 }, { x: 196, y: 318 }],
};

/** The whole loop as one path from battery + to battery −. The step from the switch pivot to its contact is the blade. */
export const LOOP_PATH: Pt[] = [...LOOP.plus, ...FILAMENT.slice(1), ...LOOP.minusA.slice(1), ...LOOP.minusB];

/** Distance along a polyline to a point on it. */
export function pathPosition(points: readonly Pt[], at: Pt): number {
  let run = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0) {
      const t = ((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / (len * len);
      const off = Math.abs((at.x - a.x) * (b.y - a.y) - (at.y - a.y) * (b.x - a.x)) / len;
      if (t >= 0 && t <= 1 && off <= 0.5) return run + t * len;
    }
    run += len;
  }
  throw new Error(`point ${at.x},${at.y} is not on the path`);
}

/** The part of a polyline between two distances along it. */
export function slicePath(points: readonly Pt[], from: number, to: number): Pt[] {
  const out: Pt[] = [];
  let run = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const lo = Math.max(from, run);
    const hi = Math.min(to, run + len);
    if (len > 0 && hi > lo) {
      const pt = (d: number): Pt => ({ x: a.x + ((b.x - a.x) * (d - run)) / len, y: a.y + ((b.y - a.y) * (d - run)) / len });
      if (out.length === 0) out.push(pt(lo));
      out.push(pt(hi));
    }
    run += len;
  }
  return out;
}

export interface LoopGapState {
  switchClosed: boolean;
  clips: Record<ClipId, boolean>;
}

/** Every break in the loop as it stands, as [from, to] distances along LOOP_PATH: open clips and the open switch. */
export function loopGaps(loop: LoopGapState, pad = 3): Array<[number, number]> {
  const gaps: Array<[number, number]> = CLIP_IDS.filter((id) => !loop.clips[id]).map((id) => {
    const at = pathPosition(LOOP_PATH, LOOP_CLIPS[id]);
    return [at - CLIP_GAP - pad, at + CLIP_GAP + pad];
  });
  if (!loop.switchClosed) gaps.push([pathPosition(LOOP_PATH, LOOP.pivot), pathPosition(LOOP_PATH, LOOP.switchContact)]);
  return gaps.sort((a, b) => a[0] - b[0]);
}

/**
 * Screen 4 worked trace for the loop as it stands: from battery + forward to the first break, and from battery − back
 * to the first break it meets. It never runs across an open clip or the open switch. With nothing open it is the
 * whole loop.
 */
export function profTrace(loop: LoopGapState): Pt[][] {
  const gaps = loopGaps(loop);
  if (gaps.length === 0) return [LOOP_PATH];
  const total = polylineLength(LOOP_PATH);
  const fromPlus = slicePath(LOOP_PATH, 0, gaps[0][0]);
  const fromMinus = slicePath(LOOP_PATH, gaps[gaps.length - 1][1], total).reverse();
  return [fromPlus, fromMinus];
}

/** Screen 5 More help: the dashed centre line of the banded run, cut at every open clip on it. */
export function hintCenterline(region: "plus" | "minus", loop: LoopGapState): Pt[][] {
  let runs: Pt[][] = [HINT_REGION[region]];
  for (const id of CLIP_IDS) {
    if (loop.clips[id]) continue;
    const index = runs.findIndex((run) => {
      try {
        pathPosition(run, LOOP_CLIPS[id]);
        return true;
      } catch {
        return false;
      }
    });
    if (index < 0) continue;
    const [a, b] = splitWire(runs[index], LOOP_CLIPS[id], CLIP_GAP + 3);
    runs = [...runs.slice(0, index), a, b, ...runs.slice(index + 1)];
  }
  return runs.filter((run) => polylineLength(run) > 0);
}

export { CLIP_IDS };
