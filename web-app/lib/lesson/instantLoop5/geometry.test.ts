// Instant Loop five screens: hit boxes, labels and insets, checked in art space at every stage scale the lesson is
// drawn at (0.7 to 1.6 CSS px per art unit). The browser gates repeat the same checks on the rendered DOM.
import { describe, expect, it } from "vitest";
import {
  CLIP_GAP,
  CLIP_MIN_PX,
  CUT_H,
  CUT_W,
  CUTAWAY,
  CUTAWAY_CALLOUTS,
  HINT_REGION,
  HIT_CLEAR_PX,
  LOOP,
  LOOP_CALLOUTS,
  LOOP_CLIPS,
  LOOP_CLIP_WIRE,
  LOOP_H,
  LOOP_JAW_POSE,
  LOOP_W,
  LOOP_PATH,
  TRACE_DRAG,
  hintCenterline,
  loopGaps,
  pathPosition,
  polylineLength,
  profTrace,
  traceDragHit,
  SOLVED_INSETS,
  SWITCH_MIN_PX,
  TRACE_HITS,
  TRACE_PATHS,
  WIRE_CLIPS,
  WIRE_JAW_POSE,
  boxesOverlap,
  calloutBox,
  cutawayRockerBox,
  hitBox,
  loopJawHit,
  loopSwitchBox,
  openJawBox,
  splitWire,
  type Box,
  type CalloutBox,
  type Pt,
} from "./geometry";
import { CLIP_IDS, GUIDED_CLIP, MASTERY_CLIPS, PLUS_SIDE, WIRE_IDS, type ClipId } from "./lesson";

const SCALES = [0.7, 0.73, 0.76, 0.8, 0.9, 1, 1.12, 1.25, 1.4, 1.6];
/** The loop stage is never drawn below 0.8 (1024x768 is its smallest, about 0.95). */
const LOOP_SCALES = SCALES.filter((scale) => scale >= 0.8);
const named = <T,>(record: Record<string, T>) => Object.entries(record);
const pairs = <T,>(items: T[]): Array<[T, T]> => items.flatMap((a, i) => items.slice(i + 1).map((b) => [a, b] as [T, T]));
const inside = (box: Box, w: number, h: number) => box.left >= 0 && box.top >= 0 && box.right <= w && box.bottom <= h;
const onPolyline = (points: readonly Pt[], at: Pt) => {
  try {
    splitWire(points, at, 0);
    return true;
  } catch {
    return false;
  }
};

describe("Screen 2 cutaway", () => {
  it("keeps both wire clips at least 96 px apart at 1280x640 and each on its own wire", () => {
    const d = Math.hypot(WIRE_CLIPS.plus.x - WIRE_CLIPS.minus.x, WIRE_CLIPS.plus.y - WIRE_CLIPS.minus.y);
    expect(d * 0.73).toBeGreaterThanOrEqual(96);
    expect(onPolyline(CUTAWAY.plus, WIRE_CLIPS.plus)).toBe(true);
    expect(onPolyline(CUTAWAY.minusA, WIRE_CLIPS.minus)).toBe(true);
  });

  it.each(SCALES)("controls never crowd each other at scale %s", (scale) => {
    const clear = HIT_CLEAR_PX / scale;
    const controls: Array<[string, Box[]]> = [
      ["rocker", [cutawayRockerBox(scale)]],
      ...WIRE_IDS.map((id): [string, Box[]] => [id, [hitBox(WIRE_CLIPS[id], scale), openJawBox(WIRE_CLIPS[id], WIRE_JAW_POSE[id])]]),
    ];
    for (const [[an, a], [bn, b]] of pairs(controls)) {
      for (const x of a) for (const y of b) expect(boxesOverlap(x, y, clear), `${an} vs ${bn}`).toBe(false);
    }
    for (const [, boxes] of controls) {
      expect((boxes[0].right - boxes[0].left) * scale).toBeGreaterThanOrEqual(CLIP_MIN_PX - 0.01);
    }
    const rocker = cutawayRockerBox(scale);
    expect((rocker.bottom - rocker.top) * scale).toBeGreaterThanOrEqual(SWITCH_MIN_PX - 0.01);
  });

  it.each(SCALES)("seven labels stay in frame, apart, and 8 px clear of every clip hit box and jaw at scale %s", (scale) => {
    const labels = named<CalloutBox>(CUTAWAY_CALLOUTS).map(([name, spec]) => [name, calloutBox(spec, scale)] as const);
    expect(labels).toHaveLength(7);
    for (const [name, box] of labels) expect(inside(box, CUT_W, CUT_H), `${name} in frame`).toBe(true);
    for (const [[an, a], [bn, b]] of pairs(labels)) expect(boxesOverlap(a, b), `${an} vs ${bn}`).toBe(false);
    const clear = HIT_CLEAR_PX / scale;
    const hits = [cutawayRockerBox(scale), ...WIRE_IDS.flatMap((id) => [hitBox(WIRE_CLIPS[id], scale), openJawBox(WIRE_CLIPS[id], WIRE_JAW_POSE[id])])];
    for (const [name, box] of labels) for (const hit of hits) expect(boxesOverlap(box, hit, clear), `${name} vs a control`).toBe(false);
  });
});

const ALL_ON = Object.fromEntries(CLIP_IDS.map((id) => [id, true])) as Record<ClipId, boolean>;

describe("Screens 3-5 loop", () => {
  it("puts every clip on its wire run, Screen 4's clip on the minus side and never among the mastery clips", () => {
    for (const id of CLIP_IDS) expect(onPolyline(LOOP[LOOP_CLIP_WIRE[id]], LOOP_CLIPS[id]), id).toBe(true);
    expect(MASTERY_CLIPS).not.toContain(GUIDED_CLIP);
    expect(MASTERY_CLIPS).toHaveLength(5);
    expect(LOOP_CLIP_WIRE[GUIDED_CLIP]).toBe("minusA");
  });

  it.each(LOOP_SCALES)("switch, six clips and their raised jaws never crowd each other at scale %s", (scale) => {
    const clear = HIT_CLEAR_PX / scale - 0.01;
    const sw = loopSwitchBox(scale, true);
    expect((sw.bottom - sw.top) * scale).toBeGreaterThanOrEqual(SWITCH_MIN_PX - 0.01);
    expect((sw.right - sw.left) * scale).toBeGreaterThanOrEqual(SWITCH_MIN_PX - 0.01);
    const controls: Array<[string, Box[]]> = [["switch", [sw]], ...CLIP_IDS.map((id): [string, Box[]] => [id, [hitBox(LOOP_CLIPS[id], scale), loopJawHit(id, scale)]])];
    for (const [[an, a], [bn, b]] of pairs(controls)) {
      for (const x of a) for (const y of b) expect(boxesOverlap(x, y, clear), `${an} vs ${bn}`).toBe(false);
    }
    // A trimmed jaw is still a real target over its drawn metal.
    for (const id of CLIP_IDS) {
      const jaw = loopJawHit(id, scale);
      expect(jaw.right - jaw.left).toBeGreaterThan(20);
      expect(jaw.bottom - jaw.top).toBeGreaterThan(14);
    }
  });

  it.each(LOOP_SCALES)("Screen 3 segment buttons and the full-housing switch never crowd at scale %s", (scale) => {
    const clear = HIT_CLEAR_PX / scale;
    const boxes = [loopSwitchBox(scale, false), ...TRACE_HITS.map((p) => hitBox(p, scale))];
    for (const [a, b] of pairs(boxes)) expect(boxesOverlap(a, b, clear)).toBe(false);
    for (const box of boxes) expect(inside(box, LOOP_W, LOOP_H)).toBe(true);
  });

  it("has four trace segments that join end to end around the loop", () => {
    expect(TRACE_PATHS).toHaveLength(4);
    expect(TRACE_HITS).toHaveLength(4);
    const end = (i: number) => TRACE_PATHS[i][TRACE_PATHS[i].length - 1];
    expect(TRACE_PATHS[0][0]).toEqual(LOOP.batteryPlus);
    expect(end(0)).toEqual(TRACE_PATHS[1][0]);
    expect(end(1)).toEqual(TRACE_PATHS[2][0]);
    // The same way round as the cutaway's base switch: the bulb's wire reaches the pivot, the contact goes to battery −.
    expect(end(2)).toEqual(LOOP.pivot);
    expect(TRACE_PATHS[3][0]).toEqual(LOOP.switchContact);
    expect(end(3)).toEqual(LOOP.batteryMinus);
    expect(LOOP_PATH[0]).toEqual(LOOP.batteryPlus);
    expect(LOOP_PATH[LOOP_PATH.length - 1]).toEqual(LOOP.batteryMinus);
  });

  it.each(LOOP_SCALES)("a pressed pointer traces a segment on its own path or on its button, and nowhere else, at scale %s", (scale) => {
    for (let i = 0; i < 4; i += 1) {
      // The drag point sits on the segment's own path.
      expect(() => pathPosition(TRACE_PATHS[i], TRACE_DRAG[i]), `segment ${i + 1}`).not.toThrow();
      expect(traceDragHit(i, TRACE_DRAG[i], scale)).toBe(true);
      expect(traceDragHit(i, TRACE_HITS[i], scale)).toBe(true);
      // No segment's drag point or button traces another segment.
      for (let j = 0; j < 4; j += 1) {
        if (j === i) continue;
        expect(traceDragHit(i, TRACE_DRAG[j], scale), `${i} vs path ${j}`).toBe(false);
        expect(traceDragHit(i, TRACE_HITS[j], scale), `${i} vs button ${j}`).toBe(false);
      }
    }
    expect(traceDragHit(0, { x: 20, y: 20 }, scale)).toBe(false);
  });

  it.each(LOOP_SCALES)("labels and solved insets stay clear of every control at scale %s", (scale) => {
    const clear = HIT_CLEAR_PX / scale;
    const labels = named<CalloutBox>(LOOP_CALLOUTS).map(([name, spec]) => [name, calloutBox(spec, scale)] as const);
    const insets = named(SOLVED_INSETS).map(([name, r]) => [name, { left: r.x, top: r.y, right: r.x + r.w, bottom: r.y + r.h }] as const);
    const clipHits = [loopSwitchBox(scale, true), ...CLIP_IDS.flatMap((id) => [hitBox(LOOP_CLIPS[id], scale), openJawBox(LOOP_CLIPS[id], LOOP_JAW_POSE[id])])];
    // Screen 3 has the segment buttons and the full-housing switch; the insets exist only on Screen 5.
    const traceHits = [loopSwitchBox(scale, false), ...TRACE_HITS.map((p) => hitBox(p, scale))];
    for (const [name, box] of labels) {
      expect(inside(box, LOOP_W, LOOP_H), `${name} in frame`).toBe(true);
      for (const hit of [...clipHits, ...traceHits]) expect(boxesOverlap(box, hit, clear), `${name} vs a control`).toBe(false);
    }
    for (const [name, box] of insets) {
      expect(inside(box, LOOP_W, LOOP_H), `${name} in frame`).toBe(true);
      for (const hit of clipHits) expect(boxesOverlap(box, hit, clear), `${name} vs a control`).toBe(false);
    }
    for (const [[an, a], [bn, b]] of pairs([...labels, ...insets])) expect(boxesOverlap(a, b), `${an} vs ${bn}`).toBe(false);
  });

  it("bands a whole wire run for More help, never one clip", () => {
    const on = (region: "plus" | "minus") => CLIP_IDS.filter((id) => onPolyline(HINT_REGION[region], LOOP_CLIPS[id]));
    expect(on("plus")).toEqual([...PLUS_SIDE]);
    expect(on("minus")).toEqual(CLIP_IDS.filter((id) => !PLUS_SIDE.includes(id)));
    expect(on("plus").length).toBeGreaterThan(1);
    expect(on("minus").length).toBeGreaterThan(1);
  });

  it("stops Professor's two traces either side of the loose return clip", () => {
    const guided = LOOP_CLIPS[GUIDED_CLIP];
    const trace = profTrace({ switchClosed: true, clips: { ...ALL_ON, [GUIDED_CLIP]: false } });
    expect(trace).toHaveLength(2);
    const [fromPlus, fromMinus] = trace.map((points) => points[points.length - 1]);
    expect(fromPlus.y).toBe(guided.y);
    expect(fromMinus.y).toBe(guided.y);
    expect(fromPlus.x).toBeLessThan(guided.x - CLIP_GAP);
    expect(fromMinus.x).toBeGreaterThan(guided.x + CLIP_GAP);
    expect(trace[0][0]).toEqual(LOOP.batteryPlus);
    expect(trace[1][0]).toEqual(LOOP.batteryMinus);
  });

  it("never runs Professor's trace across a gap, in any of the 128 loop states", () => {
    const total = polylineLength(LOOP_PATH);
    for (let mask = 0; mask < 128; mask += 1) {
      const loop = { switchClosed: (mask & 64) === 0, clips: Object.fromEntries(CLIP_IDS.map((id, i) => [id, (mask & (1 << i)) === 0])) as Record<ClipId, boolean> };
      const gaps = loopGaps(loop);
      const trace = profTrace(loop);
      if (gaps.length === 0) {
        expect(trace).toEqual([LOOP_PATH]);
        continue;
      }
      expect(trace).toHaveLength(2);
      const [fromPlus, fromMinus] = trace;
      // Forward: battery + up to the first break. Back: battery − up to the last break. Nothing in between.
      expect(polylineLength(fromPlus), `mask ${mask}`).toBeCloseTo(gaps[0][0], 6);
      expect(polylineLength(fromMinus), `mask ${mask}`).toBeCloseTo(total - gaps[gaps.length - 1][1], 6);
      for (const p of fromPlus) expect(pathPosition(LOOP_PATH, p)).toBeLessThanOrEqual(gaps[0][0] + 1e-6);
      expect(fromMinus[0]).toEqual(LOOP.batteryMinus);
      // With the switch open the trace stops at the switch terminals, never on the lifted blade.
      if (!loop.switchClosed) {
        expect(gaps.some(([from, to]) => from === pathPosition(LOOP_PATH, LOOP.pivot) && to === pathPosition(LOOP_PATH, LOOP.switchContact))).toBe(true);
      }
    }
  });

  it("cuts the More help centre line at every open clip on the banded run", () => {
    for (const id of CLIP_IDS) {
      const region = PLUS_SIDE.includes(id) ? "plus" : "minus";
      const runs = hintCenterline(region, { switchClosed: true, clips: { ...ALL_ON, [id]: false } });
      expect(runs.length, id).toBeGreaterThanOrEqual(1);
      const clip = LOOP_CLIPS[id];
      for (const run of runs) for (const p of run) expect(Math.hypot(p.x - clip.x, p.y - clip.y), id).toBeGreaterThanOrEqual(CLIP_GAP);
      // No run passes over the gap.
      for (const run of runs) expect(onPolyline(run, clip), id).toBe(false);
      expect(runs.reduce((sum, run) => sum + polylineLength(run), 0)).toBeLessThan(polylineLength(HINT_REGION[region]));
    }
    expect(hintCenterline("minus", { switchClosed: true, clips: ALL_ON })).toEqual([HINT_REGION.minus]);
  });
});
