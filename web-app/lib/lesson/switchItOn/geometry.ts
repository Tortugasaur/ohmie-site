// Bench geometry for "Switch it on", in the SVG's own units (viewBox 0 0 1000 620). Layout "a" puts the battery on
// the left and the fort lamp on the right; layout "b" (the second fort lamp) is its mirror image. Component positions
// stay put within a layout so spatial memory carries from exploring into fault finding.

import type { BenchLayout, ClipId } from "./circuit";

export const BENCH_WIDTH = 1000;
export const BENCH_HEIGHT = 620;

export interface Point {
  x: number;
  y: number;
}

export type LeadId = "supplyA" | "supplyB" | "return";

export interface LeadGeometry {
  id: LeadId;
  /** From the clip at `fromClip` to the clip at `toClip`. */
  points: Point[];
  fromClip: ClipId;
  toClip: ClipId;
  /** Coated red on the source/switch side, charcoal on the return side. */
  insulation: "supply" | "return";
}

export interface BenchGeometry {
  layout: BenchLayout;
  mirrored: boolean;
  battery: { center: Point; width: number; height: number; plus: Point; minus: Point };
  push: { x: number; top: number; bottom: number };
  switchGeo: { hinge: Point; contact: Point; openAngle: number };
  lamp: {
    bulb: Point;
    radius: number;
    socketTop: number;
    inTerminal: Point;
    outTerminal: Point;
    /** The conductor inside the bulb, from the in terminal up one support wire, across the filament, down the other. */
    filament: Point[];
  };
  clips: Record<ClipId, Point>;
  leads: LeadGeometry[];
  /** The loop in the direction electrons drift through the outside circuit: from − around to +, then through the cell. */
  electronPath: PathSegment[];
  /** Small inner schematic, aligned with the hardware around it. */
  schematic: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
}

export type SegmentKind = "wire" | "lamp" | "switch" | "battery";

export interface PathSegment {
  kind: SegmentKind;
  from: Point;
  to: Point;
  /** For wire segments near a clip: the clip this end belongs to. */
  startClip?: ClipId;
  endClip?: ClipId;
}

const p = (x: number, y: number): Point => ({ x, y });

// Layout "a" in full; layout "b" is computed by mirroring x.
const BASE = {
  battery: { center: p(200, 330), width: 104, height: 236, plus: p(200, 182), minus: p(200, 478) },
  push: { x: 88, top: 232, bottom: 428 },
  switchGeo: { hinge: p(432, 110), contact: p(572, 110) },
  lamp: { bulb: p(840, 252), radius: 70, socketTop: 322, inTerminal: p(800, 442), outTerminal: p(880, 442) },
  leads: {
    supplyA: [p(200, 182), p(200, 110), p(432, 110)],
    supplyB: [p(572, 110), p(742, 110), p(742, 442), p(800, 442)],
    return: [p(880, 442), p(948, 442), p(948, 562), p(200, 562), p(200, 478)],
  },
  // Inside the lamp the path climbs one support wire, crosses the filament and drops down the other.
  lampInside: [p(880, 442), p(866, 330), p(852, 262), p(828, 262), p(814, 330), p(800, 442)],
  schematic: { left: 318, right: 640, top: 214, bottom: 486 },
};

function mirrorPoint(point: Point, mirrored: boolean): Point {
  return mirrored ? p(BENCH_WIDTH - point.x, point.y) : point;
}

export function benchGeometry(layout: BenchLayout): BenchGeometry {
  const m = layout === "b";
  const mp = (point: Point) => mirrorPoint(point, m);
  const mx = (x: number) => (m ? BENCH_WIDTH - x : x);

  const battery = {
    center: mp(BASE.battery.center),
    width: BASE.battery.width,
    height: BASE.battery.height,
    plus: mp(BASE.battery.plus),
    minus: mp(BASE.battery.minus),
  };
  const switchGeo = {
    hinge: mp(BASE.switchGeo.hinge),
    contact: mp(BASE.switchGeo.contact),
    // Raise the free end of the blade (screen y grows downward), whichever way the blade points.
    openAngle: m ? 34 : -34,
  };
  const lamp = {
    bulb: mp(BASE.lamp.bulb),
    radius: BASE.lamp.radius,
    socketTop: BASE.lamp.socketTop,
    inTerminal: mp(BASE.lamp.inTerminal),
    outTerminal: mp(BASE.lamp.outTerminal),
    filament: [...BASE.lampInside].reverse().map(mp),
  };

  const supplyA = BASE.leads.supplyA.map(mp);
  const supplyB = BASE.leads.supplyB.map(mp);
  const ret = BASE.leads.return.map(mp);

  const clips: Record<ClipId, Point> = {
    batteryPlus: supplyA[0],
    switchIn: supplyA[supplyA.length - 1],
    switchOut: supplyB[0],
    lampIn: supplyB[supplyB.length - 1],
    lampOut: ret[0],
    batteryMinus: ret[ret.length - 1],
  };

  const leads: LeadGeometry[] = [
    { id: "supplyA", points: supplyA, fromClip: "batteryPlus", toClip: "switchIn", insulation: "supply" },
    { id: "supplyB", points: supplyB, fromClip: "switchOut", toClip: "lampIn", insulation: "supply" },
    { id: "return", points: ret, fromClip: "lampOut", toClip: "batteryMinus", insulation: "return" },
  ];

  const electronPath: PathSegment[] = [];
  const pushPolyline = (points: Point[], kind: SegmentKind, startClip?: ClipId, endClip?: ClipId) => {
    for (let i = 1; i < points.length; i += 1) {
      electronPath.push({
        kind,
        from: points[i - 1],
        to: points[i],
        startClip: i === 1 ? startClip : undefined,
        endClip: i === points.length - 1 ? endClip : undefined,
      });
    }
  };
  // Electrons leave the cell's − terminal, run the return wire to the lamp, cross the filament, run back along the
  // supply side through the switch and into the cell's + terminal.
  pushPolyline([...ret].reverse(), "wire", "batteryMinus", "lampOut");
  pushPolyline(BASE.lampInside.map(mp), "lamp");
  pushPolyline([...supplyB].reverse(), "wire", "lampIn", "switchOut");
  electronPath.push({ kind: "switch", from: switchGeo.contact, to: switchGeo.hinge });
  pushPolyline([...supplyA].reverse(), "wire", "switchIn", "batteryPlus");
  electronPath.push({ kind: "battery", from: battery.plus, to: battery.minus });

  const schematic = {
    left: Math.min(mx(BASE.schematic.left), mx(BASE.schematic.right)),
    right: Math.max(mx(BASE.schematic.left), mx(BASE.schematic.right)),
    top: BASE.schematic.top,
    bottom: BASE.schematic.bottom,
  };

  return {
    layout,
    mirrored: m,
    battery,
    push: { x: mx(BASE.push.x), top: BASE.push.top, bottom: BASE.push.bottom },
    switchGeo,
    lamp,
    clips,
    leads,
    electronPath,
    schematic,
  };
}

export function segmentLength(segment: Pick<PathSegment, "from" | "to">): number {
  return Math.hypot(segment.to.x - segment.from.x, segment.to.y - segment.from.y);
}

export function pathLength(path: PathSegment[]): number {
  return path.reduce((sum, segment) => sum + segmentLength(segment), 0);
}

/** A point `s` units along the path (wrapping), with the segment it falls on and the fraction along that segment. */
export function samplePath(
  path: PathSegment[],
  s: number,
): { point: Point; segment: PathSegment; index: number; t: number; direction: Point } {
  const total = pathLength(path);
  let remaining = ((s % total) + total) % total;
  for (let index = 0; index < path.length; index += 1) {
    const segment = path[index];
    const length = segmentLength(segment);
    if (remaining <= length || index === path.length - 1) {
      const t = length > 0 ? Math.min(1, remaining / length) : 0;
      const dx = segment.to.x - segment.from.x;
      const dy = segment.to.y - segment.from.y;
      return {
        point: p(segment.from.x + dx * t, segment.from.y + dy * t),
        segment,
        index,
        t,
        direction: length > 0 ? p(dx / length, dy / length) : p(1, 0),
      };
    }
    remaining -= length;
  }
  const last = path[path.length - 1];
  return { point: last.to, segment: last, index: path.length - 1, t: 1, direction: p(1, 0) };
}

/** Rotate `point` about `center` by `degrees` (SVG convention: positive turns clockwise on screen). */
export function rotateAbout(point: Point, center: Point, degrees: number): Point {
  const r = (degrees * Math.PI) / 180;
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return p(center.x + dx * Math.cos(r) - dy * Math.sin(r), center.y + dx * Math.sin(r) + dy * Math.cos(r));
}

/** How far a loose wire's copper tip sits back from its post, and how far it sags. */
export const LOOSE_PULLBACK = 26;
export const LOOSE_SAG = 9;

/** Where a lead's end sits: on its post, or pulled back along the wire with a small sag when unclipped. */
export function leadEndPoint(lead: LeadGeometry, end: "from" | "to", clipped: boolean): Point {
  const pts = lead.points;
  const post = end === "from" ? pts[0] : pts[pts.length - 1];
  if (clipped) return post;
  const neighbor = end === "from" ? pts[1] : pts[pts.length - 2];
  const dx = neighbor.x - post.x;
  const dy = neighbor.y - post.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Sag perpendicular to the wire, toward the bottom of the bench (or outward on vertical runs).
  let nx = -uy;
  let ny = ux;
  if (ny < 0 || (ny === 0 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  return p(post.x + ux * LOOSE_PULLBACK + nx * LOOSE_SAG, post.y + uy * LOOSE_PULLBACK + ny * LOOSE_SAG);
}

/** The lead's polyline as drawn, with either end pulled back when that clip is off. */
export function drawnLeadPoints(lead: LeadGeometry, clips: Record<ClipId, boolean>): Point[] {
  const pts = lead.points.slice();
  pts[0] = leadEndPoint(lead, "from", clips[lead.fromClip]);
  pts[pts.length - 1] = leadEndPoint(lead, "to", clips[lead.toClip]);
  return pts;
}

export function polylineD(points: Point[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
}

/**
 * The conducting stretches as polylines over the hardware, for the dashed trace (guided recovery, from + up to the
 * first break) and the Engineering continuity band (`fromMinus`: also from − back to the last break). Runs follow the
 * leads as drawn, so a run ends at the pulled-back wire tip of an open clip and never spans the air gap; inside the
 * lamp it follows the support wires and filament. `drawnClips` is the hardware as drawn when it differs from the
 * electrical state (a clip on its post biting plastic conducts nothing but is drawn on the post).
 */
export function traceFromPlus(
  geometry: BenchGeometry,
  state: { switchClosed: boolean; clips: Record<ClipId, boolean> },
  options: { drawnClips?: Record<ClipId, boolean>; fromMinus?: boolean } = {},
): Point[][] {
  const drawn = options.drawnClips ?? state.clips;
  const lead = (id: LeadId) => drawnLeadPoints(geometry.leads.find((item) => item.id === id) as LeadGeometry, drawn);
  type Step = { clip: ClipId } | { blade: true } | { run: () => Point[] };
  const steps: Step[] = [
    { clip: "batteryPlus" },
    { run: () => lead("supplyA") },
    { clip: "switchIn" },
    { blade: true },
    { clip: "switchOut" },
    { run: () => lead("supplyB") },
    { clip: "lampIn" },
    { run: () => geometry.lamp.filament },
    { clip: "lampOut" },
    { run: () => lead("return") },
    { clip: "batteryMinus" },
  ];
  const blocks = (step: Step) =>
    ("clip" in step && !state.clips[step.clip]) || ("blade" in step && !state.switchClosed);
  const segment = (step: Step): Point[] | null =>
    "run" in step ? step.run() : "blade" in step ? [geometry.switchGeo.hinge, geometry.switchGeo.contact] : null;

  const runs: Point[][] = [];
  let closed = true;
  for (const step of steps) {
    if (blocks(step)) {
      closed = false;
      break;
    }
    const pts = segment(step);
    if (pts) runs.push(pts);
  }
  if (closed || !options.fromMinus) return runs;
  for (const step of [...steps].reverse()) {
    if (blocks(step)) break;
    const pts = segment(step);
    if (pts) runs.push(pts);
  }
  return runs;
}
