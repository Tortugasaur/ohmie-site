// The One-Way Light: hit boxes, labels and insets, checked in art space at every stage scale the lesson is drawn at
// and at all four turns of the tester. The browser gates repeat the same checks on the rendered DOM.
import { describe, expect, it } from "vitest";
import { splitWire } from "@/lib/lesson/instantLoop5/geometry";
import {
  CARD,
  CARD_H,
  CARD_K,
  CARD_W,
  CLIP_MIN_PX,
  CLUE_MIN_PX,
  FLIP_MIN_PX,
  FOCUS_PX,
  HIT_CLEAR_PX,
  HOLDER,
  CRADLE_RX,
  LED,
  LED_OUTLINE,
  LED_RING,
  LEG_DELTA,
  LOOP,
  LOOP_CLIPS,
  OUTLINE_PX,
  PART_RING,
  RING_BACK,
  RING_STROKE,
  PLUS_PATH,
  S1,
  S2,
  S3,
  S3_LEG_DELTA,
  S4,
  S5,
  SMALL_PROTECTION,
  STAGE_H,
  STAGE_W,
  SWITCH,
  SWITCH_MIN_PX,
  switchBox,
  SWITCH_HIT,
  TURN,
  boxesOverlap,
  calloutBox,
  cardBox,
  clipCenter,
  hitBox,
  jawBox,
  ledHitCenter,
  loopControls,
  loopExtent,
  loopGlyphs,
  loopLabels,
  loopObstacles,
  ringBox,
  type PartId,
  onCard,
  place,
  sideOf,
  switchCenter,
  turn,
  type Box,
  type Placement,
} from "./geometry";
import { CLIP_IDS, CLUE_IDS, OPPOSITE, SETS, SET_IDS, type PlusSide } from "./lesson";

/** CSS px per art unit: 1024 x 768 draws the stage at about 0.74, 1440 x 900 at about 1.2. */
const SCALES = [0.7, 0.74, 0.8, 0.9, 1, 1.1, 1.2, 1.3];
const SIDES: PlusSide[] = ["left", "bottom", "right", "top"];
const pairs = <T,>(items: T[]): Array<[T, T]> => items.flatMap((a, i) => items.slice(i + 1).map((b) => [a, b] as [T, T]));
const inside = (box: Box) => box.left >= 0 && box.top >= 0 && box.right <= STAGE_W && box.bottom <= STAGE_H;
/** A worded stage button: at most 172 CSS px wide and 56 tall (oneWayLight.css; the browser gates measure the real ones). */
const wordedBox = (c: { x: number; y: number }, scale: number): Box => ({ left: c.x - 86 / scale, right: c.x + 86 / scale, top: c.y - 28 / scale, bottom: c.y + 28 / scale });

describe("the tester turns, never mirrors", () => {
  it("puts battery plus, the plus post and the plus clamp on the named side at every turn", () => {
    for (const plus of SIDES) {
      // The holder's plus plate is on the plus side of its minus plate.
      expect(sideOf({ x: HOLDER.plusMark.x - HOLDER.minusMark.x, y: 0 }, plus)).toBe(plus);
      expect(sideOf({ x: HOLDER.minusMark.x - HOLDER.plusMark.x, y: 0 }, plus)).toBe(OPPOSITE[plus]);
      const post = onCard(CARD.plusPost.x, CARD.plusPost.y);
      const minusPost = onCard(CARD.minusPost.x, CARD.minusPost.y);
      expect(sideOf({ x: post.x - minusPost.x, y: 0 }, plus)).toBe(plus);
      const clamp = onCard(CARD.plusClamp.left, CARD.row);
      const minusClamp = onCard(CARD.minusClamp.right, CARD.row);
      expect(sideOf({ x: clamp.x - minusClamp.x, y: 0 }, plus)).toBe(plus);
      // A forward LED's longer leg sits at the plus clamp: left of the LED's centre line in the card's own frame.
      expect(sideOf({ x: -LED.pitch, y: 0 }, plus)).toBe(plus);
    }
  });

  it("is a rigid turn: handedness is kept, so the layout is never a mirror image", () => {
    for (const plus of SIDES) {
      const a = turn({ x: 1, y: 0 }, plus);
      const b = turn({ x: 0, y: 1 }, plus);
      expect(a.x * b.y - a.y * b.x).toBe(1);
    }
    expect(Object.values(TURN).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
    // Screen 5 never uses the layout the learner has already seen worked (plus on the left).
    expect(SET_IDS.flatMap((id) => [...SETS[id]])).not.toContain("left");
  });
});

describe("the protected LED test card", () => {
  it("keeps the protection capsule in the plus path, with bare copper entering and leaving", () => {
    expect(CARD.capsule.right - CARD.capsule.left).toBe(34);
    expect(CARD.capsule.bottom - CARD.capsule.top).toBe(14);
    expect(CARD.stripIn.right).toBe(CARD.capsule.left);
    expect(CARD.stripOut.left).toBe(CARD.capsule.right);
    expect(CARD.stripOut.right).toBe(CARD.plusClamp.left);
    // At least 8 CSS px of strip on each side at the smallest stage (full-size loop).
    for (const strip of [CARD.stripIn, CARD.stripOut]) expect((strip.right - strip.left) * CARD_K * 0.7).toBeGreaterThanOrEqual(8);
    // Post, strip, capsule, strip and clamp follow each other left to right, all left of the longer leg.
    expect(CARD.plusPost.x + CARD.plusPost.half).toBeLessThanOrEqual(CARD.stripIn.left);
    expect(CARD.plusClamp.right).toBeLessThan(LED.axis - LED.pitch / 2);
    expect(CARD.minusClamp.left).toBeGreaterThan(LED.axis + LED.pitch / 2);
  });

  it("shows both leg tips in the open window, the longer one clearly lower", () => {
    const { window: w } = CARD;
    for (const x of [LED.axis - LED.pitch / 2, LED.axis + LED.pitch / 2]) expect(x > w.left + 2 && x < w.right - 2).toBe(true);
    for (const tip of [LED.longTip, LED.shortTip]) expect(tip > w.top + 8 && tip < w.bottom - 4).toBe(true);
    expect(CARD.plusClamp.bottom).toBeLessThan(w.top);
    // At least 12 CSS px of difference at 1024 x 768 on the full-size loop, and on Screen 3's magnified LED.
    expect(LEG_DELTA * CARD_K * 0.74).toBeGreaterThanOrEqual(12);
    expect(S3_LEG_DELTA * 0.74).toBeGreaterThanOrEqual(12);
    expect(CARD_W).toBe(150);
    expect(CARD_H).toBe(224);
    expect(LED.dome.cy - LED.dome.r - 26).toBeGreaterThanOrEqual(0);
  });
});

describe("loop scenes: controls, labels and art", () => {
  const scenes: Array<{ name: string; at: Placement; clips: boolean; led: boolean; extra?: Box[]; worded?: { x: number; y: number } }> = [
    { name: "s1 tester", at: S1.tester, clips: false, led: false },
    { name: "s2", at: S2.loop, clips: false, led: false, worded: S2.flip },
    { name: "s3 tester", at: S3.tester, clips: false, led: false, worded: S3.flip },
    { name: "s4", at: S4.loop, clips: true, led: true, extra: [{ left: S4.doorway.x, top: S4.doorway.y, right: S4.doorway.x + S4.doorway.w, bottom: S4.doorway.y + S4.doorway.h }] },
    ...SIDES.map((plus) => ({
      name: `s5 ${plus}`,
      at: S5.loop(plus),
      clips: true,
      led: true,
      extra: [S5.doorway, S5.teaser].map((b) => ({ left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h })),
    })),
  ];

  it("clip points sit on their wires", () => {
    expect(() => splitWire(LOOP.plus, LOOP_CLIPS.plus, 0)).not.toThrow();
    expect(() => splitWire(LOOP.minusA, LOOP_CLIPS.minus, 0)).not.toThrow();
    expect(PLUS_PATH[0]).toEqual(HOLDER.plus);
  });

  for (const scene of scenes) {
    it(`${scene.name}: every control is on the stage and ${HIT_CLEAR_PX} px clear of the others`, () => {
      for (const scale of SCALES) {
        const controls = loopControls(scene.at, scale, scene);
        if (scene.worded) controls.push({ id: "worded", box: wordedBox(scene.worded, scale) });
        for (const c of controls) expect(inside(c.box), `${c.id} at ${scale}`).toBe(true);
        for (const [a, b] of pairs(controls)) expect(boxesOverlap(a.box, b.box, HIT_CLEAR_PX / scale), `${a.id} / ${b.id} at ${scale}`).toBe(false);
        // An open clip's raised jaw never reaches another control.
        if (scene.clips)
          for (const id of CLIP_IDS) {
            const jaw = jawBox(id, scene.at);
            expect(inside(jaw)).toBe(true);
            for (const c of controls.filter((c) => c.id !== `clip-${id}`)) expect(boxesOverlap(jaw, c.box, HIT_CLEAR_PX / scale), `${id} jaw / ${c.id} at ${scale}`).toBe(false);
          }
      }
    });

    it(`${scene.name}: labels stay on the stage, clear of controls, of each other and of the insets`, () => {
      for (const scale of SCALES) {
        const small = scene.at.k < 1;
        const labels = small ? [{ id: "protection", box: calloutBox(SMALL_PROTECTION, scale) }] : Object.entries(loopLabels(scene.at)).map(([id, spec]) => ({ id, box: calloutBox(spec, scale) }));
        const controls = loopControls(scene.at, scale, scene);
        if (scene.worded) controls.push({ id: "worded", box: wordedBox(scene.worded, scale) });
        for (const l of labels) {
          expect(inside(l.box), `${l.id} at ${scale}`).toBe(true);
          for (const c of controls) expect(boxesOverlap(l.box, c.box, 4 / scale), `${l.id} / ${c.id} at ${scale}`).toBe(false);
          for (const e of scene.extra ?? []) expect(boxesOverlap(l.box, e, 2), `${l.id} / inset at ${scale}`).toBe(false);
          // No label covers the LED or the capsule.
          const led = place(onCard(LED.axis, LED.dome.cy), scene.at);
          const cap = place(onCard((CARD.capsule.left + CARD.capsule.right) / 2, CARD.row), scene.at);
          for (const p of [led, cap]) expect(boxesOverlap(l.box, { left: p.x - 14, top: p.y - 14, right: p.x + 14, bottom: p.y + 14 }), `${l.id} over a part at ${scale}`).toBe(false);
        }
        for (const [a, b] of pairs(labels)) expect(boxesOverlap(a.box, b.box, 2), `${a.id} / ${b.id} at ${scale}`).toBe(false);
      }
    });

    it(`${scene.name}: the loop and its insets fit the stage without touching`, () => {
      const extent = loopExtent(scene.at);
      expect(inside(extent)).toBe(true);
      for (const e of scene.extra ?? []) {
        expect(inside(e)).toBe(true);
        expect(boxesOverlap(extent, e, 8)).toBe(false);
      }
      for (const g of loopGlyphs(scene.at)) expect(g.at.x > 0 && g.at.x < STAGE_W && g.at.y > 0 && g.at.y < STAGE_H).toBe(true);
    });
  }

  // Stage scales from a 960 px window (0.6), 1024 x 768 (0.67) and 1101 x 700 (0.7) to a large desktop. A label keeps
  // its text size on a small stage, so its box grows in art units as the stage shrinks.
  const LABEL_SCALES = [0.6, 0.63, 0.67, 0.7, 0.75, 0.8, 0.88, 0.94, 1, 1.1, 1.2, 1.3];
  const LABEL_CLEAR_PX = 2;
  const gap = (a: Box, b: Box) => Math.max(Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));

  for (const scene of scenes.filter((s) => s.at.k === 1)) {
    it(`${scene.name}: no label touches a wire at its widest stroke, the holder, the switch, the card, a ring, a jaw, a control or an inset, from a 960 px window up`, () => {
      const touching: string[] = [];
      for (const scale of LABEL_SCALES) {
        const labels = Object.entries(loopLabels(scene.at)).map(([id, spec]) => ({ id, box: calloutBox(spec, scale) }));
        const others = [...loopObstacles(scene.at), ...loopControls(scene.at, scale, { clips: true, led: true }), ...(scene.extra ?? []).map((box, i) => ({ id: `inset-${i}`, box }))];
        // A worded button is taken at its largest allowed size, which is wider than the stage allows under 0.7; the
        // browser gates measure the real button against the labels at 960 px.
        if (scene.worded && scale >= 0.7) others.push({ id: "worded", box: wordedBox(scene.worded, scale) });
        for (const l of labels) {
          if (!inside(l.box)) touching.push(`${l.id} off the stage at ${scale}`);
          for (const o of [...others, ...labels.filter((m) => m !== l)]) {
            const px = gap(l.box, o.box) * scale;
            if (px < LABEL_CLEAR_PX) touching.push(`${l.id} / ${o.id} at ${scale}: ${px.toFixed(1)} px`);
          }
        }
      }
      expect(touching).toEqual([]);
    });
  }

  it("the obstacle list names every wire run, the holder, the switch housing, the card, five rings and two jaws", () => {
    const ids = loopObstacles(S4.loop).map((o) => o.id);
    expect(ids.filter((id) => id.startsWith("wire-")).length).toBe(LOOP.plus.length - 1 + LOOP.minusA.length - 1 + LOOP.minusB.length - 1);
    expect(ids.filter((id) => !id.startsWith("wire-"))).toEqual(["holder", "housing", "card", "ring-led", "ring-switch", "ring-plusClip", "ring-minusClip", "ring-batteryPlus", "jaw-plus", "jaw-minus"]);
    // The bottom run is one obstacle 18 units thick (the forced-colours stroke), from the switch to battery minus.
    const floor = loopObstacles(S4.loop).find((o) => o.id === "wire-minusB-1")!.box;
    expect(floor.bottom - floor.top).toBe(18);
    // The holder sits left of the frame's centre, with both leads still inside the bottom run.
    expect(HOLDER.box.right).toBeLessThan(0);
    expect(HOLDER.plus.x).toBeGreaterThan(LOOP.plus[2].x);
  });

  it("rings sit on their parts", () => {
    expect(PART_RING.plusClip.at).toEqual(LOOP_CLIPS.plus);
    expect(PART_RING.minusClip.at).toEqual(LOOP_CLIPS.minus);
    expect(LED_RING.box.left > cardBox.left && LED_RING.box.right < cardBox.right && LED_RING.box.top > cardBox.top && LED_RING.box.bottom < cardBox.bottom).toBe(true);
    for (const plus of SIDES) {
      const at = S5.loop(plus);
      expect(place(PART_RING.switch.at, at)).toEqual(switchCenter(at));
      const ring = ringBox("led", at);
      expect((ring.left + ring.right) / 2).toBeCloseTo(ledHitCenter(at).x, 6);
      expect((ring.top + ring.bottom) / 2).toBeCloseTo(ledHitCenter(at).y, 6);
      for (const id of CLIP_IDS) expect(clipCenter(id, at)).toEqual(place(LOOP_CLIPS[id], at));
    }
  });
});

describe("the LED's control: outline, focus mark and ring", () => {
  // Stage scales from a 960 px window (0.6) and 1024 x 768 (0.67) to a large desktop; frame units are stage units on
  // Screens 4 and 5 (k = 1).
  const SCALES = [0.6, 0.67, 0.7, 0.75, 0.88, 0.94, 1, 1.1, 1.2];
  /** The forced-colours contrast gate samples the card 2 px outside the head's outline: the LED's outline keeps off it. */
  const HEAD_ROOM_PX = 3;
  const MIN_CLEAR_PX = 1;
  const cradle = CARD.cradle;
  const centre = (b: Box) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });

  it("the LED's button, its outline and its ring share one centre: the cradle's", () => {
    const c = onCard((cradle.left + cradle.right) / 2, (cradle.top + cradle.bottom) / 2);
    expect(onCard(LED.hit.x, LED.hit.y)).toEqual(c);
    expect(centre(LED_OUTLINE.box).x).toBeCloseTo(c.x, 6);
    expect(centre(LED_OUTLINE.box).y).toBeCloseTo(c.y, 6);
    expect(centre(LED_RING.box).x).toBeCloseTo(c.x, 6);
    expect(centre(LED_RING.box).y).toBeCloseTo(c.y, 6);
    expect(LED_OUTLINE.rx).toBeCloseTo(CRADLE_RX * CARD_K, 6);
    // Concentric: the ring's corners are the cradle's corners moved out by the same offset as its sides.
    expect(LED_RING.cardRx - CRADLE_RX).toBe(cradle.left - LED_RING.card.left);
  });

  it("the outline holds the dome and the rim, either way round, with clear space, as the 3 px focus mark too", () => {
    const { dome, rim } = LED;
    const edge = 0.8; // half the 1.6 unit outline of the dome and rim, in card units
    // The rim's step is on the longer leg's side: left when forward, right when reversed.
    const room = Math.min(dome.cy - dome.r - cradle.top, dome.cx - dome.r - rim.step - cradle.left, cradle.right - (dome.cx + dome.r + rim.step), cradle.bottom - rim.bottom);
    expect(room).toBeGreaterThan(edge);
    for (const scale of SCALES) expect((room - edge) * CARD_K * scale - FOCUS_PX / 2).toBeGreaterThanOrEqual(HEAD_ROOM_PX);
  });

  it("nothing but the two legs crosses the outline, and they cross its straight lower edge", () => {
    const { rim, pitch, legWidth, legTop, shortTip } = LED;
    expect(rim.bottom).toBeLessThan(cradle.bottom);
    expect(legTop).toBeLessThan(cradle.bottom);
    expect(shortTip).toBeGreaterThan(LED_RING.card.bottom);
    for (const x of [LED.axis - pitch / 2, LED.axis + pitch / 2]) {
      expect(x - legWidth / 2).toBeGreaterThan(cradle.left + CRADLE_RX);
      expect(x + legWidth / 2).toBeLessThan(cradle.right - CRADLE_RX);
    }
    // The clamps, their marks, the posts, the capsule and the window all lie below the ring.
    for (const top of [CARD.plusClamp.top, CARD.minusClamp.top, CARD.plusMark.y - CARD.plusMark.half, CARD.minusMark.y - CARD.minusMark.r, CARD.capsule.top, CARD.plusPost.y - CARD.plusPost.half, CARD.window.top]) expect(top).toBeGreaterThan(LED_RING.card.bottom);
  });

  it("the ring runs outside the outline: the 3 px focus mark keeps 1 px to the ring's stroke and its backing", () => {
    const offset = (cradle.left - LED_RING.card.left) * CARD_K;
    for (const scale of SCALES) {
      expect((offset - RING_STROKE / 2) * scale - FOCUS_PX / 2).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
      expect((offset - RING_BACK / 2) * scale - FOCUS_PX / 2).toBeGreaterThanOrEqual(0);
      expect((offset - RING_STROKE / 2) * scale - OUTLINE_PX / 2).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
    }
  });

  it("the ring, backing included, clears both clamp marks and the card's edges and clipped corner", () => {
    const half = RING_BACK / 2 / CARD_K;
    const r = LED_RING.card;
    const marks = Math.min(CARD.plusMark.y - CARD.plusMark.half, CARD.minusMark.y - CARD.minusMark.r) - 0.9;
    for (const scale of SCALES) {
      expect((marks - (r.bottom + half)) * CARD_K * scale).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
      expect(Math.min(r.left - half, r.top - half, CARD_W - (r.right + half)) * CARD_K * scale).toBeGreaterThanOrEqual(MIN_CLEAR_PX + 1);
    }
    // The clipped corner runs from (CARD_W - corner, 0) to (CARD_W, corner): the ring's rounded corner stays inside it.
    const cx = r.right - LED_RING.cardRx;
    const cy = r.top + LED_RING.cardRx;
    expect((CARD_W - CARD.corner - (cx - cy)) / Math.SQRT2 - (LED_RING.cardRx + half)).toBeGreaterThan(2);
  });

  it("a round clip button's outline sits inside the clip's ring, and the switch's square one inside its ring", () => {
    for (const scale of SCALES) {
      const clip = Math.max(CLIP_MIN_PX, CLIP_MIN_PX * scale) / 2;
      for (const id of ["plusClip", "minusClip"] as const) expect((PART_RING[id].r - RING_STROKE / 2) * scale - clip).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
      const corner = (Math.max(SWITCH_MIN_PX, SWITCH_MIN_PX * scale) / 2) * Math.SQRT2;
      // The switch button's corners are rounded (12 px), so its outline's far point is nearer than the sharp corner.
      const rounded = corner - 12 * (Math.SQRT2 - 1);
      expect((PART_RING.switch.r - RING_STROKE / 2) * scale - rounded).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
    }
  });

  it("a focused clip or switch stays inside its ring and the ring's widest backing, corners included (Neon e6538, Darren e6544)", () => {
    // Focus is a 3 px outline 2 px off the button; a hint ring's backing is 8 units wide in forced colours. A clip's
    // button is round. The switch's has 24 px corners, so its outline's far point is a corner arc.
    const SWITCH_CORNER_PX = 24;
    for (const scale of SCALES) {
      const clip = Math.max(CLIP_MIN_PX, CLIP_MIN_PX * scale) / 2 + 2 + 3;
      for (const id of ["plusClip", "minusClip"] as const) expect((PART_RING[id].r - 4) * scale - clip, `${id} at ${scale}`).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
      const half = Math.max(SWITCH_MIN_PX, SWITCH_HIT * scale) / 2;
      const reach = (half - SWITCH_CORNER_PX) * Math.SQRT2 + SWITCH_CORNER_PX + 2 + 3;
      expect((PART_RING.switch.r - 4) * scale - reach, `switch at ${scale}`).toBeGreaterThanOrEqual(MIN_CLEAR_PX);
    }
  });

  it("the switch's border clears the rocker's paddles and bezel at every stage scale, and stays inside the housing (Neon e6538)", () => {
    // The shared rocker: paddles 54 x 28 units, bezel 60 x 34. The button's border is 2 px in forced colours.
    for (const k of [0.8, 1])
      for (const scale of [0.6, 0.67, 0.7, 0.75, 0.8, 0.88, 0.94, 1, 1.1, 1.2, 1.3]) {
        const box = switchBox({ cx: 0, cy: 0, plus: "left", k }, scale);
        const half = ((box.right - box.left) / 2) * scale;
        expect(half * 2, `k ${k} at ${scale}`).toBeGreaterThanOrEqual(SWITCH_MIN_PX - 0.001);
        expect(half - 2 - 27 * k * scale, `paddles, k ${k} at ${scale}`).toBeGreaterThanOrEqual(1.5);
        expect(half - 30 * k * scale, `bezel, k ${k} at ${scale}`).toBeGreaterThanOrEqual(0);
        if (SWITCH_HIT * k * scale >= SWITCH_MIN_PX) expect(SWITCH.half * k * scale - half, `housing, k ${k} at ${scale}`).toBeGreaterThanOrEqual(4);
      }
  });

  it("rings stay on the stage at every turn, and no two rings touch", () => {
    const parts: PartId[] = ["led", "switch", "plusClip", "minusClip", "batteryPlus"];
    for (const plus of SIDES) {
      const at = S5.loop(plus);
      const boxes = parts.map((part) => ringBox(part, at));
      for (const box of boxes) expect(inside(box)).toBe(true);
      for (const [a, b] of pairs(boxes)) expect(boxesOverlap(a, b, 2)).toBe(false);
    }
  });
});

describe("Screen 1: two stations", () => {
  it("keeps the bulb flip, both switches and both titles apart at every scale", () => {
    for (const scale of SCALES) {
      const controls = [
        { id: "flip-bulb", box: wordedBox(S1.flip, scale) },
        { id: "bulb-switch", box: hitBox(switchCenter(S1.bulb), scale, SWITCH_MIN_PX, SWITCH_MIN_PX) },
        { id: "led-switch", box: hitBox(switchCenter(S1.tester), scale, SWITCH_MIN_PX, SWITCH_MIN_PX) },
      ];
      for (const c of controls) expect(inside(c.box), `${c.id} at ${scale}`).toBe(true);
      for (const [a, b] of pairs(controls)) expect(boxesOverlap(a.box, b.box, HIT_CLEAR_PX / scale), `${a.id} / ${b.id} at ${scale}`).toBe(false);
      const labels = [calloutBox(S1.titles.bulb, scale), calloutBox(S1.titles.tester, scale), calloutBox(SMALL_PROTECTION, scale)];
      for (const l of labels) {
        expect(inside(l)).toBe(true);
        for (const c of controls) expect(boxesOverlap(l, c.box, 4 / scale), `label / ${c.id} at ${scale}`).toBe(false);
      }
      for (const [a, b] of pairs(labels)) expect(boxesOverlap(a, b, 2)).toBe(false);
    }
    expect(boxesOverlap(loopExtent(S1.bulb), loopExtent(S1.tester), 8)).toBe(false);
    // The lit bulb's rays stay under the flip button.
    const raysTop = S1.bulb.cy + (S1.bulbArt.cy - S1.bulbArt.r - 15) * S1.bulb.k;
    expect(raysTop).toBeGreaterThan(S1.flip.y + 28 / 0.7);
  });
});

describe("Screen 3: the magnified LED", () => {
  it("keeps the three clue buttons 44 px targets, 8 px apart, with the flat edge well above the legs", () => {
    for (const scale of SCALES) {
      const controls = [...CLUE_IDS.map((id) => ({ id, box: hitBox(S3.clues[id], scale, CLUE_MIN_PX, CLUE_MIN_PX) })), { id: "flip", box: wordedBox(S3.flip, scale) }];
      for (const c of controls) expect(inside(c.box), `${c.id} at ${scale}`).toBe(true);
      for (const [a, b] of pairs(controls)) expect(boxesOverlap(a.box, b.box, HIT_CLEAR_PX / scale), `${a.id} / ${b.id} at ${scale}`).toBe(false);
      const inset: Box = { left: S3.inset.x, top: S3.inset.y, right: S3.inset.x + S3.inset.size, bottom: S3.inset.y + S3.inset.size };
      const labels = CLUE_IDS.map((id) => ({ id, box: calloutBox(S3.clueLabels[id], scale) }));
      for (const l of labels) {
        expect(l.box.left >= S3.loupe.left && l.box.right <= S3.loupe.right && l.box.top >= S3.loupe.top && l.box.bottom <= S3.loupe.bottom, `${l.id} label in the loupe at ${scale}`).toBe(true);
        for (const c of controls) expect(boxesOverlap(l.box, c.box, 4 / scale), `${l.id} label / ${c.id} at ${scale}`).toBe(false);
        expect(boxesOverlap(l.box, inset, 2)).toBe(false);
      }
      for (const [a, b] of pairs(labels)) expect(boxesOverlap(a.box, b.box, 2)).toBe(false);
      for (const c of controls) expect(boxesOverlap(inset, c.box, 4 / scale), `inset / ${c.id} at ${scale}`).toBe(false);
    }
    expect(Math.min(S3.clues.long.y, S3.clues.short.y) - S3.clues.flat.y).toBeGreaterThanOrEqual(96 / 0.7);
    expect(S3.led.pitch).toBe(28);
    expect(S3.inset.size).toBe(96);
    expect(S3.loupe.right).toBeLessThan(loopExtent(S3.tester).left);
    expect(calloutBox(SMALL_PROTECTION, 0.7).left).toBeGreaterThan(S3.loupe.right);
  });

  it("draws the longer leg on the left, the flat edge on the right, matching the tester's plus on the left", () => {
    expect(S3.clueTargets.long.x).toBeLessThan(S3.led.axis);
    expect(S3.clueTargets.short.x).toBeGreaterThan(S3.led.axis);
    expect(S3.clueTargets.flat.x).toBeGreaterThan(S3.led.axis);
    expect(S3.led.longTip).toBeGreaterThan(S3.led.shortTip);
  });
});

describe("sizes", () => {
  it("names the minimum hit sizes the browser gates measure", () => {
    expect([CLIP_MIN_PX, CLUE_MIN_PX, SWITCH_MIN_PX, FLIP_MIN_PX, HIT_CLEAR_PX]).toEqual([44, 44, 48, 48, 8]);
  });
});
