// Centerline placement for the electron cutaway (Sheet B v4.3: every glyph strictly inside copper at every bend, no
// air-gap particles). Electrons sit on the wire centerline by arc length; random motion moves them along it and at most
// PERP_MAX across it, so a dot of radius DOT_R never leaves a copper stroke of width WIRE_W, corners included
// (round joins keep the copper within WIRE_W / 2 of the centerline everywhere). Pure, pinned by path.test.ts.

export interface Pt {
  x: number;
  y: number;
}

export const WIRE_W = 18;
export const DOT_R = 5.4;
export const PERP_MAX = WIRE_W / 2 - DOT_R - 0.8;

export interface Track {
  points: Pt[];
  lengths: number[];
  total: number;
}

export function makeTrack(points: Pt[]): Track {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(len);
    total += len;
  }
  return { points, lengths, total };
}

/** Point and unit tangent at arc length s along one track (clamped to its ends). */
export function pointAt(track: Track, s: number): { p: Pt; t: Pt } {
  let rest = Math.min(Math.max(s, 0), track.total);
  for (let i = 0; i < track.lengths.length; i += 1) {
    const len = track.lengths[i];
    if (rest <= len || i === track.lengths.length - 1) {
      const a = track.points[i];
      const b = track.points[i + 1];
      const k = len === 0 ? 0 : Math.min(1, rest / len);
      const t = len === 0 ? { x: 1, y: 0 } : { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      return { p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, t };
    }
    rest -= len;
  }
  const last = track.points[track.points.length - 1];
  return { p: last, t: { x: 1, y: 0 } };
}

/** A loop made of several tracks in electron order (− to +); arc length runs across them in order. */
export interface Circuit {
  tracks: Track[];
  total: number;
}

export function makeCircuit(polylines: Pt[][]): Circuit {
  const tracks = polylines.map(makeTrack);
  return { tracks, total: tracks.reduce((sum, track) => sum + track.total, 0) };
}

/** Which track and local arc length a global arc length falls on (wrapped onto the loop). */
export function locate(circuit: Circuit, s: number): { track: number; local: number } {
  let rest = ((s % circuit.total) + circuit.total) % circuit.total;
  for (let i = 0; i < circuit.tracks.length; i += 1) {
    if (rest < circuit.tracks[i].total || i === circuit.tracks.length - 1) return { track: i, local: rest };
    rest -= circuit.tracks[i].total;
  }
  return { track: 0, local: 0 };
}

/**
 * Where one electron is drawn: global arc length s plus a random-motion offset `along` (kept inside its own track, so
 * no dot jumps across the switch or the bulb) and `perp` across the wire (clamped to PERP_MAX).
 */
export function electronPoint(circuit: Circuit, s: number, along: number, perp: number): Pt & { track: number } {
  const { track, local } = locate(circuit, s);
  const tr = circuit.tracks[track];
  const margin = DOT_R + 1;
  const at = Math.min(Math.max(local + along, margin), Math.max(margin, tr.total - margin));
  const { p, t } = pointAt(tr, at);
  const d = Math.max(-PERP_MAX, Math.min(PERP_MAX, perp));
  return { x: p.x - t.y * d, y: p.y + t.x * d, track };
}

/** Shortest distance from a point to a polyline (tests and gap checks). */
export function distanceToPolyline(points: Pt[], q: Pt): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(q.x - (a.x + dx * k), q.y - (a.y + dy * k)));
  }
  return best;
}

export function polylineD(points: Pt[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

/** Global arc length of the point on the circuit nearest to q (to place clip gaps and markers). */
export function arcOf(circuit: Circuit, q: Pt): number {
  let best = { d: Infinity, s: 0 };
  let offset = 0;
  for (const tr of circuit.tracks) {
    let acc = 0;
    for (let i = 1; i < tr.points.length; i += 1) {
      const a = tr.points[i - 1];
      const b = tr.points[i];
      const len = tr.lengths[i - 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const k = len === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (len * len)));
      const d = Math.hypot(q.x - (a.x + dx * k), q.y - (a.y + dy * k));
      if (d < best.d) best = { d, s: offset + acc + k * len };
      acc += len;
    }
    offset += tr.total;
  }
  return best.s;
}

/**
 * Card 4 marker (Sheet C C8): which of `count` evenly spaced carriers (carrier i sits at i * step + offset) is nearest
 * the marker point at arc length s. Picked afresh on every run, so no earlier drift (a long Card 3 dwell, repeated
 * toggles) moves the ring away from A.
 */
export function nearestCarrier(total: number, count: number, offset: number, s: number): number {
  const step = total / count;
  const rel = (((s - offset) % total) + total) % total;
  return Math.round(rel / step) % count;
}

/** Half the drawn dot (radius plus half its 1.7 stroke): no part of a drawn dot may enter an open-clip gap. */
export const DOT_EXTENT = DOT_R + 0.85;

/** Whether a dot drawn at arc length `drawn` (its random motion included) would touch any gap [a, b] on the loop. */
export function inGap(gaps: Array<[number, number]>, drawn: number, total: number): boolean {
  const w = ((drawn % total) + total) % total;
  return gaps.some(([a, b]) => w >= a - DOT_EXTENT && w <= b + DOT_EXTENT);
}
