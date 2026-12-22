// The One-Way Light: art geometry shared by the stage layers and pinned by geometry.test.ts.
//
// One protected series loop in every view: two AA cells + → plus-side wire → card plus post → built-in protection →
// plus clamp → LED → minus clamp → card minus post → minus-side wire → switch → battery −. The loop is drawn once, in
// its own frame (origin at the frame centre, plus on the left), and placed on the 880 x 560 stage by a rigid turn:
// never a mirror, so the card's clipped corner, the protection capsule and the square and round plates keep their
// true places. Words and + / − marks are placed separately and stay upright.

import { calloutBox, hitBox, openJawBox, boxesOverlap, type Box, type CalloutBox, type ClipPoint, type JawPose, type Pt } from "@/lib/lesson/instantLoop5/geometry";
import type { ClipId, ClueId, PlusSide } from "./lesson";

export { calloutBox, hitBox, boxesOverlap, type Box, type CalloutBox, type ClipPoint, type JawPose, type Pt };

export const STAGE_W = 880;
export const STAGE_H = 560;
/** Hit boxes never render smaller than these many CSS px. */
export const CLIP_MIN_PX = 44;
export const CLUE_MIN_PX = 44;
export const SWITCH_MIN_PX = 48;
/** The switch button's side in frame units of its loop: wider than the rocker's bezel (60), inside the housing (76).
 * On a small stage the button keeps SWITCH_MIN_PX; on a large one it grows with the art, so its border never cuts
 * the rocker's paddles (Neon e6538, Darren e6544). */
export const SWITCH_HIT = 64;
export const FLIP_MIN_PX = 48;
/** Controls keep at least this many CSS px between their boxes. */
export const HIT_CLEAR_PX = 8;

/** Counter-clockwise turn of the whole tester, in degrees, for each place battery plus can sit. */
export const TURN: Record<PlusSide, 0 | 90 | 180 | 270> = { left: 0, bottom: 90, right: 180, top: 270 };

/** Where a loop frame sits on the stage: centre, turn and size. */
export interface Placement {
  cx: number;
  cy: number;
  plus: PlusSide;
  k: number;
}

/** A frame point after the frame's turn (y runs down, so a counter-clockwise quarter turn takes left to bottom). */
export function turn(p: Pt, plus: PlusSide): Pt {
  switch (TURN[plus]) {
    case 90:
      return { x: p.y, y: -p.x };
    case 180:
      return { x: -p.x, y: -p.y };
    case 270:
      return { x: -p.y, y: p.x };
    default:
      return { x: p.x, y: p.y };
  }
}

/** A frame point on the stage. */
export const place = (p: Pt, at: Placement): Pt => {
  const t = turn(p, at.plus);
  return { x: at.cx + t.x * at.k, y: at.cy + t.y * at.k };
};

/** A frame box on the stage (a quarter turn swaps its sides; it stays a box). */
export function placeBox(box: Box, at: Placement): Box {
  const a = place({ x: box.left, y: box.top }, at);
  const b = place({ x: box.right, y: box.bottom }, at);
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
}

/** The SVG transform that draws frame art at a placement. */
export const frameTransform = (at: Placement): string => `translate(${at.cx} ${at.cy}) rotate(${-TURN[at.plus]}) scale(${at.k})`;

/** Which side of the stage a frame direction ends up on. */
export function sideOf(p: Pt, plus: PlusSide): PlusSide {
  const t = turn(p, plus);
  return Math.abs(t.x) >= Math.abs(t.y) ? (t.x < 0 ? "left" : "right") : t.y < 0 ? "top" : "bottom";
}

// ── The protected LED test card (150 x 224 in its own units) ───────────────────

export const CARD_W = 150;
export const CARD_H = 224;
/** The LED's centre line on the card. It sits right of centre, so the plus path has room for the capsule. */
const AXIS = 95;
const ROW = 119;
const PITCH = 12.7;

export const CARD = {
  corner: 18,
  cradle: { left: 68, top: 22, right: 122, bottom: 80 },
  window: { left: 76, top: 140, right: 114, bottom: 202 },
  /** The row the plus path runs along: post, strip, capsule, strip, clamp. */
  row: ROW,
  plusPost: { x: 11, y: ROW, half: 9 },
  minusPost: { x: 139, y: ROW, r: 9 },
  /** Bare copper entering and leaving the capsule (the gates measure both). */
  stripIn: { left: 20, right: 32 },
  capsule: { left: 32, top: ROW - 7, right: 66, bottom: ROW + 7 },
  stripOut: { left: 66, right: 78 },
  plusClamp: { left: 78, top: ROW - 7, right: AXIS - PITCH / 2 - 1.2, bottom: ROW + 7 },
  minusClamp: { left: AXIS + PITCH / 2 + 1.2, top: ROW - 7, right: 112, bottom: ROW + 7 },
  minusStrip: { left: 112, right: 130 },
  plusMark: { x: 80, y: 99, half: 6.5 },
  minusMark: { x: 110, y: 99, r: 6.5 },
} as const;

/** The untrimmed 5 mm LED at bench size (5 units per mm), standing in the card: dome up, legs down. */
export const LED = {
  axis: AXIS,
  dome: { cx: AXIS, cy: 46, r: 12.5 },
  bodyBottom: 64,
  /** The collar steps 4 units past the dome on the longer leg's side, so the flat edge reads at bench size. */
  rim: { top: 64, bottom: 70, step: 4 },
  pitch: PITCH,
  legTop: 70,
  // 22 units apart: 13 CSS px on Screens 1 and 3 at 1024 x 768, where the loop is drawn at 0.8.
  longTip: 195,
  shortTip: 173,
  legWidth: 2.4,
  /** The control over the LED (Screens 4 and 5): centred on the cradle, which is also its outline and focus mark. */
  hit: { x: AXIS, y: 51 },
} as const;

/** The longer leg's tip is this much lower than the shorter leg's. */
export const LEG_DELTA = LED.longTip - LED.shortTip;

// ── The loop frame (plus on the left; 500 x 500 around the origin) ──────────────

export const FRAME_HALF = 250;
export const CARD_K = 1.1;
const CARD_X = -(CARD_W * CARD_K) / 2;
const CARD_Y = -244;
/** A card point in the loop frame. */
export const onCard = (x: number, y: number): Pt => ({ x: CARD_X + x * CARD_K, y: CARD_Y + y * CARD_K });
export const CARD_ORIGIN: Pt = { x: CARD_X, y: CARD_Y };
export const cardBox: Box = { left: CARD_X, top: CARD_Y, right: CARD_X + CARD_W * CARD_K, bottom: CARD_Y + CARD_H * CARD_K };

const POST_Y = onCard(0, ROW).y;
const SIDE = 200;
const FLOOR = 240;

/** The holder's centre line. It sits left of the frame's centre, so the space between the holder and the switch is
 * wide enough for the holder's label and the switch's label at every stage scale from 0.6 (a 960 px window) up:
 * no label lies on a wire, on the holder or on a ring. */
export const HOLDER_X = -58;
export const HOLDER = {
  box: { left: HOLDER_X - 42, top: 30, right: HOLDER_X + 42, bottom: 222 },
  /** Both leads leave the bottom end: plus on the left, minus on the right. */
  plus: { x: HOLDER_X - 21, y: 222 },
  minus: { x: HOLDER_X + 21, y: 222 },
  /** The square + plate and the round − plate beside the leads. */
  plusMark: { x: HOLDER_X - 21, y: 200, half: 9 },
  minusMark: { x: HOLDER_X + 21, y: 200, r: 9 },
  /** Left cell: − up (spring), + down. Right cell: + up, − down (spring). A brass bridge joins them at the top. */
  cells: [
    { x: HOLDER_X - 35, top: 54, bottom: 166, plusDown: true, glyph: { x: HOLDER_X - 21, y: 104 } },
    { x: HOLDER_X + 7, top: 54, bottom: 166, plusDown: false, glyph: { x: HOLDER_X + 21, y: 120 } },
  ],
  cellW: 28,
} as const;

export const SWITCH = { x: SIDE, y: 150, half: 38 } as const;
/** A wire's jacket at its widest: 16 units in the normal palette, 18 in forced colours. */
export const WIRE_STROKE = 16;
export const WIRE_STROKE_MAX = 18;

export const LOOP = {
  /** Battery + → up the left side → the card's plus post. */
  plus: [HOLDER.plus, { x: HOLDER.plus.x, y: FLOOR }, { x: -SIDE, y: FLOOR }, { x: -SIDE, y: POST_Y }, { x: CARD_X, y: POST_Y }] as Pt[],
  /** The card's minus post → down the right side → the switch. */
  minusA: [{ x: -CARD_X, y: POST_Y }, { x: SIDE, y: POST_Y }, { x: SIDE, y: SWITCH.y - SWITCH.half }] as Pt[],
  /** The switch → along the bottom → battery −. */
  minusB: [{ x: SIDE, y: SWITCH.y + SWITCH.half }, { x: SIDE, y: FLOOR }, { x: HOLDER.minus.x, y: FLOOR }, HOLDER.minus] as Pt[],
} as const;

export const LOOP_CLIPS: Record<ClipId, ClipPoint> = {
  plus: { x: -SIDE, y: 70, vertical: true },
  minus: { x: SIDE, y: -10, vertical: true },
};
/** Both open jaws lift into the loop, away from the stage edge. */
export const LOOP_JAW_POSE: Record<ClipId, JawPose> = {
  plus: { tx: -4, ty: -24, rot: -28 },
  minus: { tx: -4, ty: 24, rot: 28 },
};

export type PartId = "led" | "switch" | "plusClip" | "minusClip" | "batteryPlus";

/** The spot a round ring is drawn around for each part but the LED (Professor's check, the guided ring, Screen 5's
 * hints). The LED's ring is a frame round its cradle: LED_RING. */
export const PART_RING: Record<Exclude<PartId, "led">, { at: Pt; r: number }> = {
  // 55, so the ring and its backing clear the switch focus outline (29 px from the centre) at stage scale 0.6.
  switch: { at: { x: SWITCH.x, y: SWITCH.y }, r: 55 },
  // 51, so a round 44 px clip button's focus outline (2 px off, 3 px wide: 27 px from the centre) sits inside the ring
  // and its widest backing at every stage scale from 0.6 up (Neon e6538, Darren e6544).
  plusClip: { at: LOOP_CLIPS.plus, r: 51 },
  minusClip: { at: LOOP_CLIPS.minus, r: 51 },
  batteryPlus: { at: { x: HOLDER.plusMark.x, y: HOLDER.plusMark.y }, r: 20 },
};

/** Guide and hint rings: 4.7 to 1 on white, 3.9 to 1 on the card. Professor's rings keep the trace colour. */
export const RING_COLOR = "#1279B8";
/** A hint ring is dashed, and so is its backing: the art shows through the gaps. */
export const RING_DASH = "7 5";
/** A ring's stroke (frame units) and a control outline's stroke (CSS px, whatever the stage scale). */
export const RING_STROKE = 3;
/** The page-colour backing under a ring's stroke (frame units). */
export const RING_BACK = 6;
export const OUTLINE_PX = 2;
/** The LED's outline when it is the keyboard focus mark. */
export const FOCUS_PX = 3;

/** A card box in the loop frame. */
const cardFrameBox = (b: Box): Box => {
  const a = onCard(b.left, b.top);
  const c = onCard(b.right, b.bottom);
  return { left: a.x, top: a.y, right: c.x, bottom: c.y };
};
/** A card box grown by `by` card units on every side. */
const grow = (b: Box, by: number): Box => ({ left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by });
export const CRADLE_RX = 8;

/**
 * The LED's own button (Screens 4 and 5) has no box of its own on the art. Its outline in forced colours and its
 * keyboard focus mark in every palette are the cradle's border: a rounded frame the LED already stands in, with the
 * dome and rim well inside it and the legs drawn over its lower edge, as they are in the normal art. So no outline
 * or focus stroke ever cuts across a leg or pokes through the cradle. The frame is in loop-frame units.
 */
export const LED_OUTLINE: { box: Box; rx: number } = { box: cardFrameBox(CARD.cradle), rx: CRADLE_RX * CARD_K };
/** How far outside the cradle the LED's ring runs, in card units: the 3 px focus mark on the cradle keeps 1 px to
 * the ring's stroke at every stage scale from 0.6 up, and the ring keeps clear of the clamp marks below it. */
export const LED_RING_OFFSET = 7;
/**
 * The ring round the LED (Professor's check, the guided ring, Screen 5's hints): a rounded frame just outside the
 * cradle, concentric with it, drawn under the LED so the legs pass over it and stay whole.
 */
export const LED_RING: { box: Box; rx: number; card: Box; cardRx: number } = {
  box: cardFrameBox(grow(CARD.cradle, LED_RING_OFFSET)),
  rx: (CRADLE_RX + LED_RING_OFFSET) * CARD_K,
  card: grow(CARD.cradle, LED_RING_OFFSET),
  cardRx: CRADLE_RX + LED_RING_OFFSET,
};
/** The stage box a part's ring covers, stroke and backing included. */
export function ringBox(part: PartId, at: Placement): Box {
  const half = RING_BACK / 2;
  if (part === "led") return placeBox(grow(LED_RING.box, half), at);
  const { at: c, r } = PART_RING[part];
  return placeBox({ left: c.x - r - half, top: c.y - r - half, right: c.x + r + half, bottom: c.y + r + half }, at);
}

/** A box grown by `by` on every side. */
export const growBox = (b: Box, by: number): Box => ({ left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by });

/**
 * Everything a loop draws that a label must never touch, as named stage boxes: each wire run at its widest stroke,
 * the holder, the switch housing, the card, every ring (shown or not) and both clips' raised jaws.
 */
export function loopObstacles(at: Placement): Array<{ id: string; box: Box }> {
  const out: Array<{ id: string; box: Box }> = [];
  for (const [name, pts] of Object.entries(LOOP) as Array<[string, Pt[]]>)
    for (let i = 0; i + 1 < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const run: Box = { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
      out.push({ id: `wire-${name}-${i}`, box: placeBox(growBox(run, WIRE_STROKE_MAX / 2), at) });
    }
  out.push({ id: "holder", box: placeBox(growBox(HOLDER.box, 0.8), at) });
  out.push({ id: "housing", box: placeBox(growBox({ left: SWITCH.x - SWITCH.half, top: SWITCH.y - SWITCH.half, right: SWITCH.x + SWITCH.half, bottom: SWITCH.y + SWITCH.half }, 0.8), at) });
  out.push({ id: "card", box: placeBox(growBox(cardBox, 1.1), at) });
  for (const part of ["led", "switch", "plusClip", "minusClip", "batteryPlus"] as PartId[]) out.push({ id: `ring-${part}`, box: ringBox(part, at) });
  for (const id of ["plus", "minus"] as ClipId[]) out.push({ id: `jaw-${id}`, box: jawBox(id, at) });
  return out;
}

/** Professor's step 2: battery + along the plus wire, through the protection capsule, to the plus clamp. */
export const PLUS_PATH: Pt[] = [...LOOP.plus, onCard(CARD.plusClamp.right, ROW)];

// Controls, on the stage.

export const ledHitCenter = (at: Placement): Pt => place(onCard(LED.hit.x, LED.hit.y), at);
export const switchCenter = (at: Placement): Pt => place({ x: SWITCH.x, y: SWITCH.y }, at);
export const clipCenter = (id: ClipId, at: Placement): Pt => place(LOOP_CLIPS[id], at);

/** An open clip's raised jaw on the stage: its button also takes clicks here. */
export function jawBox(id: ClipId, at: Placement): Box {
  return placeBox(openJawBox(LOOP_CLIPS[id], LOOP_JAW_POSE[id]), at);
}

export interface Control {
  id: string;
  box: Box;
}

const controlBox = (center: Pt, scale: number, minPx: number): Box => hitBox(center, scale, minPx, minPx);
/** The switch button of a loop on the stage: SWITCH_HIT of the loop's own units, never under SWITCH_MIN_PX. */
export const switchBox = (at: Placement, scale: number): Box => hitBox(switchCenter(at), scale, SWITCH_HIT * at.k, SWITCH_MIN_PX);

/** Every control of a loop scene at a stage scale, as it is hit in the browser. */
export function loopControls(at: Placement, scale: number, opts: { clips: boolean; led: boolean }): Control[] {
  const controls: Control[] = [{ id: "switch", box: switchBox(at, scale) }];
  if (opts.led) controls.push({ id: "led", box: controlBox(ledHitCenter(at), scale, FLIP_MIN_PX) });
  if (opts.clips) for (const id of ["plus", "minus"] as ClipId[]) controls.push({ id: `clip-${id}`, box: controlBox(clipCenter(id, at), scale, CLIP_MIN_PX) });
  return controls;
}

// Labels. Each is a white box with a dotted leader, given in frame units around the frame centre for plus on the
// left and plus on the bottom; the other two layouts are the same boxes turned half way round. The holder's and the
// switch's labels sit inside the loop, between the holder and the switch: a label keeps its text size when the stage
// is small, so its box grows in frame units, and at every stage scale from 0.6 up no label touches a wire (at its
// widest stroke, WIRE_STROKE_MAX), the holder, the switch housing, the card, a ring, a control or another label.

type LabelId = "holder" | "switch" | "protection";
const BASE_LABELS: Record<"left" | "bottom" | "top", Record<LabelId, CalloutBox>> = {
  left: {
    holder: { x: -6, y: 40, w: 104, to: { x: -16, y: 52 } },
    switch: { x: 138, y: 150, w: 96, anchor: "end", to: { x: 162, y: 162 } },
    protection: { x: -94, y: -164, w: 142, anchor: "end", to: { x: -28.6, y: -121 } },
  },
  bottom: {
    holder: { x: 40, y: -30, w: 104, to: { x: 100, y: 16 } },
    switch: { x: 62, y: -126, w: 96, to: { x: 150, y: -162 } },
    // Plus on the bottom: the label grows down toward the plus clip's ring on a small stage, so it sits a little higher.
    protection: { x: -96, y: 108, w: 142, to: { x: -105, y: 34 } },
  },
  // Plus on the top, given as for plus on the bottom and turned half way round: there the label grows toward the
  // holder, so it keeps its place.
  top: {
    holder: { x: 40, y: -30, w: 104, to: { x: 100, y: 16 } },
    switch: { x: 62, y: -126, w: 96, to: { x: 150, y: -162 } },
    protection: { x: -96, y: 115, w: 142, to: { x: -105, y: 34 } },
  },
};
const LABEL_H = 24;
const halfTurn = (spec: CalloutBox): CalloutBox => ({
  ...spec,
  x: -spec.x,
  y: -spec.y - LABEL_H,
  anchor: spec.anchor === "end" ? "start" : "end",
  to: spec.to ? { x: -spec.to.x, y: -spec.to.y } : undefined,
});

/** The three loop labels on the stage for a placement. */
export function loopLabels(at: Placement): Record<LabelId, CalloutBox> {
  const base = BASE_LABELS[at.plus === "left" || at.plus === "right" ? "left" : at.plus];
  const turned = at.plus === "right" || at.plus === "top";
  const out = {} as Record<LabelId, CalloutBox>;
  for (const id of Object.keys(base) as LabelId[]) {
    const spec = turned ? halfTurn(base[id]) : base[id];
    out[id] = { ...spec, x: at.cx + spec.x * at.k, y: at.cy + spec.y * at.k, to: spec.to ? { x: at.cx + spec.to.x * at.k, y: at.cy + spec.to.y * at.k } : undefined };
  }
  return out;
}

/** Upright + and − marks of a loop, on the stage: the card's posts and clamp marks, and the holder's plates. */
export function loopGlyphs(at: Placement): Array<{ id: string; sign: "plus" | "minus"; at: Pt }> {
  return [
    { id: "post-plus", sign: "plus", at: place(onCard(CARD.plusPost.x, CARD.plusPost.y), at) },
    { id: "post-minus", sign: "minus", at: place(onCard(CARD.minusPost.x, CARD.minusPost.y), at) },
    { id: "clamp-plus", sign: "plus", at: place(onCard(CARD.plusMark.x, CARD.plusMark.y), at) },
    { id: "clamp-minus", sign: "minus", at: place(onCard(CARD.minusMark.x, CARD.minusMark.y), at) },
    { id: "battery-plus", sign: "plus", at: place({ x: HOLDER.plusMark.x, y: HOLDER.plusMark.y }, at) },
    { id: "battery-minus", sign: "minus", at: place({ x: HOLDER.minusMark.x, y: HOLDER.minusMark.y }, at) },
  ];
}

/** Everything a loop draws, as one stage box (wires, card, lit rays, holder, switch housing, raised jaws). */
export function loopExtent(at: Placement): Box {
  return placeBox({ left: -SIDE - 44, top: CARD_Y, right: SIDE + 44, bottom: FLOOR + 8 }, at);
}

// ── Scenes ─────────────────────────────────────────────────────────────────────

/** Screen 1: the fort bulb station on the left, the protected LED tester on the right. */
export const S1 = {
  bulb: { cx: 222, cy: 306, plus: "left", k: 0.8 } as Placement,
  tester: { cx: 658, cy: 306, plus: "left", k: 0.8 } as Placement,
  /** The bulb station's own frame: the same loop with the two-pin bulb in place of the card. */
  socket: { left: -27.5, right: 27.5, top: -131, bottom: -95 },
  bulbArt: { cx: 0, cy: -165, r: 34 },
  wireY: -106,
  /** Flip fort bulb: a worded button above the bulb. */
  flip: { x: 222, y: 88 },
  titles: {
    bulb: { x: 150, y: 6, w: 128 } as CalloutBox,
    tester: { x: 566, y: 6, w: 166 } as CalloutBox,
  },
} as const;

/** The protection label of the small tester (Screens 1 and 3): above the plus wire, left of the card. */
export const SMALL_PROTECTION: CalloutBox = { x: 584, y: 120, w: 142, anchor: "end", to: { x: 628, y: 208 } };

export const s1BulbWires = {
  plus: [HOLDER.plus, { x: HOLDER.plus.x, y: FLOOR }, { x: -SIDE, y: FLOOR }, { x: -SIDE, y: S1.wireY }, { x: S1.socket.left, y: S1.wireY }] as Pt[],
  minusA: [{ x: S1.socket.right, y: S1.wireY }, { x: SIDE, y: S1.wireY }, { x: SIDE, y: SWITCH.y - SWITCH.half }] as Pt[],
  minusB: LOOP.minusB,
};

/** Screen 2: the tester alone, with a worded flip button beside the LED. */
export const S2 = {
  loop: { cx: 560, cy: 282, plus: "left", k: 1 } as Placement,
  flip: { x: 130, y: 104 },
} as const;

/** Screens 4 and 5: the tester on the left, the doorway on the right. */
export const S4 = {
  loop: { cx: 330, cy: 280, plus: "left", k: 1 } as Placement,
  doorway: { x: 646, y: 16, w: 220, h: 144 },
} as const;
export const S5 = {
  loop: (plus: PlusSide): Placement => ({ cx: 330, cy: 280, plus, k: 1 }),
  doorway: { x: 606, y: 22, w: 260, h: 170 },
  teaser: { x: 626, y: 212, w: 220, h: 150 },
} as const;

/** Screen 3: the magnified LED (11 units per mm) in a loupe on the left, the same tester as Screen 1 on the right. */
const M_AXIS = 186;
export const S3 = {
  led: {
    axis: M_AXIS,
    dome: { cx: M_AXIS, cy: 92, r: 27.5 },
    bodyBottom: 142,
    rim: { top: 142, bottom: 155, step: 5.5 },
    pitch: 28,
    legTop: 155,
    longTip: 452,
    shortTip: 420,
    legWidth: 5.5,
  },
  loupe: { left: 30, top: 30, right: 404, bottom: 526 },
  /** The clue buttons sit outside the legs, so their boxes stay apart although the legs are 28 units apart. */
  clues: {
    long: { x: M_AXIS - 14 - 52, y: 440 },
    short: { x: M_AXIS + 14 + 52, y: 406 },
    flat: { x: M_AXIS + 27.5 + 44, y: 148 },
  } as Record<ClueId, Pt>,
  /** What each clue button points at. */
  clueTargets: {
    long: { x: M_AXIS - 14, y: 446 },
    short: { x: M_AXIS + 14, y: 414 },
    flat: { x: M_AXIS + 27.5, y: 148 },
  } as Record<ClueId, Pt>,
  clueLabels: {
    long: { x: 40, y: 482, w: 118 },
    short: { x: 236, y: 448, w: 124 },
    flat: { x: 236, y: 78, w: 132 },
  } as Record<ClueId, CalloutBox>,
  /** The LED seen from underneath: a round collar with one straight edge on the shorter leg's side. */
  inset: { x: 300, y: 204, size: 96 },
  tester: { cx: 658, cy: 306, plus: "left", k: 0.8 } as Placement,
  /** Flip LED orientation: a worded button above the LED. */
  flip: { x: 676, y: 66 },
} as const;

export const S3_LEG_DELTA = S3.led.longTip - S3.led.shortTip;
