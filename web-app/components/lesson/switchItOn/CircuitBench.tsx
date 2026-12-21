"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import {
  CLIP_IDS,
  CLIP_NAMES,
  driftLevel,
  formatAmps,
  formatOhms,
  formatPushPercent,
  formatVolts,
  isLampLit,
  lampGlow,
  readouts,
  snapPush,
  type BenchAction,
  type BenchState,
  type ClipId,
} from "@/lib/lesson/switchItOn/circuit";
import {
  BENCH_HEIGHT,
  BENCH_WIDTH,
  benchGeometry,
  drawnLeadPoints,
  leadEndPoint,
  pathLength,
  polylineD,
  rotateAbout,
  samplePath,
  traceFromPlus,
  type BenchGeometry,
  type Point,
} from "@/lib/lesson/switchItOn/geometry";

export interface CircuitBenchProps {
  bench: BenchState;
  onAction: (action: BenchAction) => void;
  /** Charges drawn inside the copper. */
  cutaway: boolean;
  pushControl: boolean;
  clipsEnabled: boolean;
  /** Whole bench read-only (Card 4 before the prediction). */
  locked: boolean;
  engineering: boolean;
  /** Engineering continuity highlight. Off during fault finding. */
  continuity: boolean;
  /** Guided recovery: dashed trace from + up to the first break. */
  guidedTrace: boolean;
  /**
   * Neutral Engineering depth (an unaided check, unsolved and unassisted): no schematic with its gap marks and no loop
   * resistance, since an infinite reading or a marked gap points at the fault. Supply, lamp volts and current stay.
   */
  neutral?: boolean;
  reducedMotion: boolean;
  statusText: string;
  /**
   * What the electrical drawing (glow, drift, readouts, schematic, traces) sees when it differs from the hardware
   * drawn, e.g. Inside the wire, where a clip on its post but biting plastic conducts nothing. Defaults to `bench`.
   */
  electrical?: BenchState;
  /** Jumper ends still wearing their plastic jacket (Inside the wire). Omitted: every end is bare copper. */
  jackets?: Partial<Record<ClipId, boolean>>;
  /** When set, a clip is a button that calls this (e.g. to inspect it) instead of toggling on its post. */
  onClipActivate?: (id: ClipId) => void;
  selectedClip?: ClipId | null;
  /** SVG content for the free middle of the bench (zoom windows). Replaces the schematic while it returns content. */
  center?: (box: CenterBox) => ReactNode;
  /** Bench controls below the drawing (e.g. the clip close-up actions). */
  toolbar?: ReactNode;
  // ── Instant Loop options (item 564). Every default keeps the bench exactly as Inside Copper draws it. ──
  /** Accessible name of the bench drawing. */
  benchLabel?: string;
  /** Accessible name of the lamp switch. */
  switchLabel?: string;
  /** Cells in the battery pack, drawn and in the schematic symbol (Fable IL-E8: one two-cell 3.0 V pack). */
  cells?: 1 | 2;
  /** Under the drawing while current flows in the cutaway (Collin msg_9719a929bf42): what the blue dots are. */
  electronLegend?: string;
  /** Under the drawing while the lamp glows below "Bright" (Collin msg_bf8d2816649e): the idealized-lamp cue. */
  simCue?: string;
  /** Reduced motion only, switch off with the cutaway open: the static words for zero net drift (Card 2). */
  offIndicator?: string;
  /** One ringed tracer electron, with a range bracket while the switch is off (Darren 1B, Card 2). */
  tracer?: boolean;
  /** Card 1 fort scene over the bench (battery lamp candidate), or its fade into the cutaway on Card 2. */
  shell?: ShellState | null;
  /** Engineering readouts, the Idealized tag and the pack volts. Off on Card 1 of the battery lamp candidate. */
  instruments?: boolean;
  /** The battery can be pressed to check its push. */
  batteryInteractive?: boolean;
  /** "lantern": the Card 1 fort lamp's teal base, brass collar and bail on the bench lamp, so it reads as the same lamp. */
  lampStyle?: "plain" | "lantern";
}

/**
 * Card 1 of the battery lamp candidate (Luigi msg_1fa707d085f6): "dark" and "lit" show the blanket fort room instead of
 * the bench; "leaving" (Card 2) traces its parts onto the bench while the room fades.
 */
export interface ShellState {
  state: "dark" | "lit" | "leaving";
}

/** The free middle of the bench, clear of every lead, the switch, the battery and the lamp in both layouts. */
export interface CenterBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const CENTER_BOX: CenterBox = { left: 284, right: 716, top: 176, bottom: 536 };

const COLORS = {
  copper: "#C8763E",
  copperDark: "#9C5A2C",
  supply: "#D94A38",
  ret: "#3D434C",
  electron: "#2EA8E6",
  ink: "#3C3C3C",
  ink2: "#5E646D",
  cta: "#1677A8",
  stroke: "#D9D4C8",
  steel: "#8A9099",
  steelDark: "#5E646D",
  glass: "#FFFDF6",
  lit: "#FFD54A",
};

const ELECTRON_SPACING = 30;
/** Path units per second at full drift. Slow on purpose: drift is a crawl, the push is what travels fast. */
const DRIFT_SPEED = 46;

function lampBadge(glow: number): string {
  if (glow <= 0) return "Off";
  return glow < 0.6 ? "Dim glow" : "Bright";
}

function activate(event: ReactKeyboardEvent, run: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    run();
  }
}

/** Electrons along the wire path (not inside the cell), animated by refs so React never re-renders per frame. */
function Electrons({
  geometry,
  bench,
  electrical,
  reducedMotion,
  tracer = false,
}: {
  geometry: BenchGeometry;
  bench: BenchState;
  electrical: BenchState;
  reducedMotion: boolean;
  tracer?: boolean;
}) {
  const path = useMemo(() => geometry.electronPath.filter((segment) => segment.kind !== "battery"), [geometry]);
  const total = useMemo(() => pathLength(path), [path]);
  const count = Math.floor(total / ELECTRON_SPACING);
  const refs = useRef<Array<SVGGElement | null>>([]);
  const offsetRef = useRef(0);
  const drift = driftLevel(electrical);
  const driftRef = useRef(drift);
  driftRef.current = drift;
  // Tracer (Darren 1B): the ring rides one charge. It is re-picked near the middle of the bottom return run whenever
  // the drift stops, so the off observation always rings a visible charge; the bracket marks its range while off.
  const ringRef = useRef<SVGGElement | null>(null);
  const bracketRef = useRef<SVGGElement | null>(null);
  const tracerIndexRef = useRef(-1);
  const lastDriftRef = useRef<number | null>(null);
  const anchor = useMemo(() => {
    const ret = geometry.leads.find((lead) => lead.id === "return")?.points ?? [];
    return ret.length >= 4 ? { x: (ret[2].x + ret[3].x) / 2, y: ret[2].y } : { x: 0, y: 0 };
  }, [geometry]);

  const openPosts = useMemo(
    () => CLIP_IDS.filter((id) => !bench.clips[id]).map((id) => geometry.clips[id]),
    [bench.clips, geometry],
  );
  const openPostsRef = useRef(openPosts);
  openPostsRef.current = openPosts;

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const place = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reducedMotion) offsetRef.current += driftRef.current * DRIFT_SPEED * dt;
      const t = now / 1000;
      const stopped = driftRef.current <= 0;
      if (tracer && (tracerIndexRef.current < 0 || (stopped && (lastDriftRef.current ?? 0) > 0))) {
        let best = -1;
        let bestDistance = Infinity;
        for (let i = 0; i < count; i += 1) {
          const sample = samplePath(path, i * ELECTRON_SPACING + offsetRef.current);
          if (sample.segment.kind === "lamp") continue;
          const distance = Math.hypot(sample.point.x - anchor.x, sample.point.y - anchor.y);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
          }
        }
        tracerIndexRef.current = best;
      }
      lastDriftRef.current = driftRef.current;
      for (let i = 0; i < count; i += 1) {
        const node = refs.current[i];
        if (!node) continue;
        const sample = samplePath(path, i * ELECTRON_SPACING + offsetRef.current);
        const near = openPostsRef.current.some(
          (post) => Math.hypot(post.x - sample.point.x, post.y - sample.point.y) < 34,
        );
        // Thermal jostle never stops: small random-looking motion around each charge's place.
        const jx = reducedMotion ? 0 : Math.sin(t * (5.1 + (i % 7)) + i * 1.7) * 2.6;
        const jy = reducedMotion ? 0 : Math.cos(t * (4.3 + (i % 5)) + i * 2.3) * 2.6;
        const at = `translate(${(sample.point.x + jx).toFixed(1)} ${(sample.point.y + jy).toFixed(1)})`;
        node.setAttribute("transform", at);
        // Inside the lamp the path runs through the socket and glass: keep the cutaway to the cord.
        const hidden = near || sample.segment.kind === "lamp";
        node.style.opacity = hidden ? "0" : "1";
        if (tracer && i === tracerIndexRef.current) {
          const ring = ringRef.current;
          const bracket = bracketRef.current;
          if (ring) {
            ring.setAttribute("transform", at);
            ring.style.opacity = hidden ? "0" : "1";
          }
          if (bracket) {
            // Along the wire, kept on the upper side of it whichever way the charges drift.
            let angle = (Math.atan2(sample.direction.y, sample.direction.x) * 180) / Math.PI;
            if (angle > 90) angle -= 180;
            if (angle <= -90) angle += 180;
            bracket.setAttribute(
              "transform",
              `translate(${sample.point.x.toFixed(1)} ${sample.point.y.toFixed(1)}) rotate(${angle.toFixed(1)})`,
            );
            bracket.style.opacity = stopped && !hidden ? "1" : "0";
          }
        }
      }
      if (!reducedMotion) frame = requestAnimationFrame(place);
    };
    place(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [anchor, count, path, reducedMotion, bench, tracer]);

  // Reduced motion: drift is shown as static arrows along the wires instead of moving charges.
  const arrows = useMemo(() => {
    if (!reducedMotion || drift <= 0) return [];
    const out: Array<{ at: Point; angle: number }> = [];
    for (let s = ELECTRON_SPACING * 2; s < total; s += ELECTRON_SPACING * 6) {
      const sample = samplePath(path, s);
      if (sample.segment.kind === "lamp") continue;
      // Keep chevrons on the straight wire runs, clear of the bulb, its socket and the lamp terminals.
      // (A chevron is drawn 16 units above its wire.)
      const { bulb, radius, inTerminal } = geometry.lamp;
      const drawnY = sample.point.y - 16;
      if (
        Math.abs(sample.point.x - bulb.x) < radius + 24 &&
        drawnY > bulb.y - radius - 24 &&
        drawnY < inTerminal.y + 24
      ) {
        continue;
      }
      out.push({ at: sample.point, angle: (Math.atan2(sample.direction.y, sample.direction.x) * 180) / Math.PI });
    }
    return out;
  }, [drift, path, reducedMotion, total]);

  return (
    <g aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <g
          key={i}
          ref={(node) => {
            refs.current[i] = node;
          }}
        >
          <circle r={5.2} fill={COLORS.electron} stroke="#FFFFFF" strokeWidth={1.2} />
          <line x1={-2.4} x2={2.4} y1={0} y2={0} stroke="#0B2A3A" strokeWidth={1.6} strokeLinecap="round" />
        </g>
      ))}
      {arrows.map((arrow, i) => (
        <path
          key={`arrow-${i}`}
          d="M -7 -6 L 3 0 L -7 6"
          fill="none"
          stroke={COLORS.cta}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={`translate(${arrow.at.x} ${arrow.at.y - 16}) rotate(${arrow.angle})`}
        />
      ))}
      {tracer ? (
        <>
          <g ref={ringRef} style={{ opacity: 0 }}>
            <circle r={12.5} fill="none" stroke="#FFFFFF" strokeWidth={2.5} />
            <circle r={10} fill="none" stroke={COLORS.ink} strokeWidth={2.5} />
          </g>
          <g ref={bracketRef} style={{ opacity: 0 }}>
            <path d="M -18 -15 L -18 -22 L 18 -22 L 18 -15" fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinejoin="round" />
            <path d="M -18 -15 L -18 -22 L 18 -22 L 18 -15" fill="none" stroke={COLORS.ink} strokeWidth={2.2} strokeLinejoin="round" />
          </g>
        </>
      ) : null}
    </g>
  );
}

const SCHEMATIC_GAP = 20;

const p2 = (x: number, y: number): Point => ({ x, y });

/** Shorten a polyline by `atStart` and `atEnd` path units. */
function trimRun(points: Point[], atStart: number, atEnd: number): Point[] {
  const cut = (pts: Point[], amount: number): Point[] => {
    if (amount <= 0 || pts.length < 2) return pts;
    const [a, b] = pts;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const t = Math.min(amount, len - 1) / len;
    return [p2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), ...pts.slice(1)];
  };
  return cut(cut(points, atStart).reverse(), atEnd).reverse();
}

function SchematicGap({ terminal, wireEnd }: { terminal: Point; wireEnd: Point }) {
  return (
    <g>
      <circle cx={terminal.x} cy={terminal.y} r={4} fill="#FFFFFF" stroke="#B3261E" strokeWidth={2} />
      <circle cx={wireEnd.x} cy={wireEnd.y} r={4} fill="#FFFFFF" stroke="#B3261E" strokeWidth={2} />
    </g>
  );
}

function Schematic({ geometry, bench, cells = 1 }: { geometry: BenchGeometry; bench: BenchState; cells?: 1 | 2 }) {
  const { left, right, top, bottom } = geometry.schematic;
  const w = right - left;
  const h = bottom - top;
  const m = geometry.mirrored;
  // Battery on the battery's side, lamp on the lamp's side, switch along the top: the drawing matches the hardware.
  const batX = m ? right - 34 : left + 34;
  const lampX = m ? left + 34 : right - 34;
  const midY = top + h / 2 + 10;
  const topY = top + 44;
  const botY = bottom - 22;
  // The battery symbol's top (+) and bottom (−) plates: one cell, or two cells in series (long-short, long-short).
  const batTop = cells === 2 ? midY - 24 : midY - 16;
  const batBottom = cells === 2 ? midY + 12 : midY + 10;
  const swA = left + w * 0.38;
  const swB = left + w * 0.62;
  const contactX = m ? swA : swB;
  // The three wire runs, each between two clips, so an open clip is drawn as a real gap at that end of its run.
  const runs: Array<{ pts: Point[]; from: ClipId; to: ClipId }> = [
    { pts: [p2(batX, batTop), p2(batX, topY), p2(m ? swB : swA, topY)], from: "batteryPlus", to: "switchIn" },
    { pts: [p2(contactX, topY), p2(lampX, topY), p2(lampX, midY - 18)], from: "switchOut", to: "lampIn" },
    {
      pts: [p2(lampX, midY + 18), p2(lampX, botY), p2(batX, botY), p2(batX, batBottom)],
      from: "lampOut",
      to: "batteryMinus",
    },
  ];
  const bladeEnd = bench.switchClosed ? { x: m ? swA : swB, y: topY } : rotateAbout({ x: m ? swA : swB, y: topY }, { x: m ? swB : swA, y: topY }, m ? 30 : -30);
  const hinge = m ? swB : swA;
  return (
    <g aria-hidden="true">
      <rect x={left} y={top} width={w} height={h} rx={14} fill="#FFFFFF" fillOpacity={0.92} stroke={COLORS.stroke} />
      <text x={left + 14} y={top + 22} fontSize={15} fontWeight={700} fill={COLORS.ink2}>
        Schematic
      </text>
      {/* Wire runs: supply (battery + to the switch, switch to the lamp) and return (lamp back to battery −). */}
      {runs.map((run) => {
        const fromOpen = !bench.clips[run.from];
        const toOpen = !bench.clips[run.to];
        const pts = trimRun(run.pts, fromOpen ? SCHEMATIC_GAP : 0, toOpen ? SCHEMATIC_GAP : 0);
        const broken = fromOpen || toOpen;
        return (
          <g key={run.from}>
            <polyline
              points={pts.map((pt) => `${pt.x},${pt.y}`).join(" ")}
              fill="none"
              stroke={broken ? "#B3261E" : COLORS.ink}
              strokeWidth={3}
            />
            {/* An open clip: the wire stops short of its terminal, both ends drawn as open circles. */}
            {fromOpen ? <SchematicGap terminal={run.pts[0]} wireEnd={pts[0]} /> : null}
            {toOpen ? <SchematicGap terminal={run.pts[run.pts.length - 1]} wireEnd={pts[pts.length - 1]} /> : null}
          </g>
        );
      })}
      <line x1={hinge} y1={topY} x2={bladeEnd.x} y2={bladeEnd.y} stroke={COLORS.ink} strokeWidth={3} strokeLinecap="round" />
      <circle cx={hinge} cy={topY} r={4} fill={COLORS.ink} />
      <circle cx={m ? swA : swB} cy={topY} r={4} fill="#FFFFFF" stroke={COLORS.ink} strokeWidth={2} />
      {/* lamp */}
      <circle cx={lampX} cy={midY} r={18} fill={isLampLit(bench) ? "#FFF1B8" : "#FFFFFF"} stroke={COLORS.ink} strokeWidth={3} />
      <line x1={lampX - 12} y1={midY - 12} x2={lampX + 12} y2={midY + 12} stroke={COLORS.ink} strokeWidth={2.5} />
      <line x1={lampX - 12} y1={midY + 12} x2={lampX + 12} y2={midY - 12} stroke={COLORS.ink} strokeWidth={2.5} />
      {cells === 2 ? (
        <>
          {/* two cells in series: long plate + on top, short plate, a link, long plate, short plate − below */}
          <line x1={batX - 20} y1={midY - 24} x2={batX + 20} y2={midY - 24} stroke={COLORS.ink} strokeWidth={3} />
          <line x1={batX - 11} y1={midY - 14} x2={batX + 11} y2={midY - 14} stroke={COLORS.ink} strokeWidth={6} />
          <line x1={batX} y1={midY - 14} x2={batX} y2={midY + 2} stroke={COLORS.ink} strokeWidth={3} />
          <line x1={batX - 20} y1={midY + 2} x2={batX + 20} y2={midY + 2} stroke={COLORS.ink} strokeWidth={3} />
          <line x1={batX - 11} y1={midY + 12} x2={batX + 11} y2={midY + 12} stroke={COLORS.ink} strokeWidth={6} />
          <text x={batX + (m ? -28 : 28)} y={midY - 18} fontSize={16} fontWeight={700} fill={COLORS.ink} textAnchor="middle">
            +
          </text>
          <text x={batX + (m ? -28 : 28)} y={midY + 24} fontSize={16} fontWeight={700} fill={COLORS.ink} textAnchor="middle">
            −
          </text>
        </>
      ) : (
        <>
          {/* cell: long plate + on top, short plate − below */}
          <line x1={batX - 20} y1={midY - 16} x2={batX + 20} y2={midY - 16} stroke={COLORS.ink} strokeWidth={3} />
          <line x1={batX - 11} y1={midY + 10} x2={batX + 11} y2={midY + 10} stroke={COLORS.ink} strokeWidth={6} />
          <text x={batX + (m ? -28 : 28)} y={midY - 10} fontSize={16} fontWeight={700} fill={COLORS.ink} textAnchor="middle">
            +
          </text>
          <text x={batX + (m ? -28 : 28)} y={midY + 20} fontSize={16} fontWeight={700} fill={COLORS.ink} textAnchor="middle">
            −
          </text>
        </>
      )}
    </g>
  );
}

/**
 * One jumper end. Bare: a copper neck between the insulation and the clip jaws. Jacketed: a plastic sleeve over the
 * tip, wider than the jaws so it shows on both sides of them. Shape, not just color, tells them apart.
 */
function JumperEnd({ tip, inward, jacket, insulation }: { tip: Point; inward: Point; jacket: boolean; insulation: string }) {
  const dx = inward.x - tip.x;
  const dy = inward.y - tip.y;
  const len = Math.hypot(dx, dy) || 1;
  const angle = (Math.atan2(dy / len, dx / len) * 180) / Math.PI;
  return (
    <g transform={`translate(${tip.x} ${tip.y}) rotate(${angle})`} aria-hidden="true">
      {jacket ? (
        <>
          <rect x={-14} y={-12} width={40} height={24} rx={12} fill={insulation} stroke="#1F2329" strokeOpacity={0.45} strokeWidth={2} />
          <line x1={-6} x2={18} y1={-5} y2={-5} stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2.5} strokeLinecap="round" />
        </>
      ) : (
        <>
          <line x1={0} x2={24} y1={0} y2={0} stroke={COLORS.copper} strokeWidth={9} strokeLinecap="round" />
          {[-2.5, 0, 2.5].map((y) => (
            <line key={y} x1={2} x2={22} y1={y} y2={y} stroke={COLORS.copperDark} strokeWidth={0.9} />
          ))}
          <circle cx={0} cy={0} r={5} fill={COLORS.copper} stroke={COLORS.copperDark} strokeWidth={1.5} />
        </>
      )}
    </g>
  );
}

/** Card 1 fort room palette (Darren item 622: muted dusk cloth, quilt pad, clay cushion; original illustration). */
const ROOM = {
  wall: "#4A5A80",
  wallFold: "#43527A",
  canopy: "#3B4A6B",
  canopyHem: "#33415F",
  drape: "#3B4A6B",
  drapeFold: "#314061",
  floor: "#CDBB9A",
  quilt: "#EADBC2",
  quiltStitch: "#CDB894",
  cushion: "#C9744F",
  cushionFold: "#B3633F",
  dusk: "#1F2A44",
  cord: "#2F343C",
  cordSeam: "#464C56",
  teal: "#2E7D7A",
  tealEdge: "#1F5D5B",
  brass: "#C9A34A",
  brassEdge: "#8E6F28",
  bookCover: "#8C3B2E",
};

/**
 * Where each Card 1 part sits in the room (viewBox units). Lamp-scale, not the bench layout (Luigi msg_1fa707d085f6):
 * Student Ohmie reads on a quilt; a small lantern lamp stands beside them with its two-cell pack by the base, and the
 * inline rocker on its short two-conductor cord lies by the book. Pack to switch is one zip cord, switch to lamp
 * another, the way a real battery lamp is wired.
 */
const ROOM_PARTS = {
  student: { x: 212, y: 246, w: 267, h: 300 },
  lamp: { cx: 650, globeY: 440, globeR: 48 },
  pack: { x: 726, y: 428, w: 64, h: 120 },
  rocker: { cx: 510, cy: 566, w: 120, h: 44 },
  /** The HTML switch over the rocker and its state tag: >= 48 CSS px at the smallest bench scale (about 0.58). */
  switchHit: { x: 440, y: 498, w: 140, h: 100 },
};

/** The furniture and hardware are drawn at room scale, then enlarged about this point to fill the pane. */
const ROOM_SCALE = 1.2;
const ROOM_PIVOT: Point = { x: 500, y: 430 };
const ROOM_TRANSFORM = `translate(${ROOM_PIVOT.x} ${ROOM_PIVOT.y}) scale(${ROOM_SCALE}) translate(${-ROOM_PIVOT.x} ${-ROOM_PIVOT.y})`;
/** Room coordinates to drawing coordinates, and back. */
const roomToView = (pt: Point): Point => ({
  x: ROOM_PIVOT.x + (pt.x - ROOM_PIVOT.x) * ROOM_SCALE,
  y: ROOM_PIVOT.y + (pt.y - ROOM_PIVOT.y) * ROOM_SCALE,
});
const viewToRoom = (pt: Point): Point => ({
  x: ROOM_PIVOT.x + (pt.x - ROOM_PIVOT.x) / ROOM_SCALE,
  y: ROOM_PIVOT.y + (pt.y - ROOM_PIVOT.y) / ROOM_SCALE,
});

const ROOM_CORD_TO_LAMP = "M 570 566 C 590 566 588 532 604 532";
const ROOM_CORD_TO_PACK = "M 758 548 C 760 598 700 608 600 608 C 500 608 420 608 414 590 C 408 572 428 566 450 566";

const STUDENT_SCENE = {
  rest: "/lesson/instant-loop/student-ohmie-rest-scene.png",
  surprised: "/lesson/instant-loop/student-ohmie-surprised-scene.png",
};

/**
 * One Card 1 part's glide onto its bench counterpart on Continue (Card 2): origin, offset and scale as CSS vars, in
 * room coordinates (the part sits inside the enlarged room group). `size` is the part's size in the room, `toSize` its
 * counterpart's on the bench.
 */
function traceStyle(from: Point, to: Point, size: number, toSize: number): CSSProperties {
  const target = viewToRoom(to);
  return {
    ["--ox" as string]: `${from.x}px`,
    ["--oy" as string]: `${from.y}px`,
    ["--dx" as string]: `${target.x - from.x}px`,
    ["--dy" as string]: `${target.y - from.y}px`,
    ["--s" as string]: String(toSize / ROOM_SCALE / size),
  };
}

/** Large lighting changes on the fort spaced at least this far apart (Fable 5.2, WCAG 2.3.1 three flashes). */
export const FORT_LIGHT_SPACING_MS = 350;

/**
 * The fort's lighting as drawn: follows `lit`, but never changes twice within `spacingMs`. The first change is
 * immediate; a change inside the window waits for it to close and then shows the latest input only (nothing queues, so
 * fast toggling can neither flash nor drift from the switch). Only the room's light; the switch itself is never held.
 */
export function useSpacedLight(lit: boolean, spacingMs: number = FORT_LIGHT_SPACING_MS): boolean {
  const [shown, setShown] = useState(lit);
  /** When the drawn light last changed, taken after the change committed so the window never starts early. */
  const lastChangeRef = useRef(Number.NEGATIVE_INFINITY);
  const committedRef = useRef(lit);
  const timerRef = useRef<number | null>(null);
  useEffect(() => {
    if (committedRef.current !== shown) {
      committedRef.current = shown;
      lastChangeRef.current = performance.now();
    }
  }, [shown]);
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (lit === shown) return;
    const apply = () => {
      timerRef.current = null;
      setShown(lit);
    };
    const wait = lastChangeRef.current + spacingMs - performance.now();
    if (wait <= 0) apply();
    else timerRef.current = window.setTimeout(apply, wait);
  }, [lit, shown, spacingMs]);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  return shown;
}

/**
 * Card 1 of the battery lamp candidate (Luigi msg_1fa707d085f6, Darren item 622): Student Ohmie reads in a dim blanket
 * fort beside a small battery lamp. The only control is the inline cord switch, a real HTML switch over the drawn
 * rocker. "dark" and "lit" are the whole pane; "leaving" (Card 2, motion allowed) fades the room while the pack, the
 * switch and the lamp each glide onto the same part on the bench and the cord fades, so identity, switch state and
 * connections carry over while the layout changes. The drawing is aria-hidden; the pane and svg carry the scene names.
 */
function FortRoom({
  geometry,
  state,
  lit,
  switchOn,
  switchLabel,
  onToggle,
}: {
  geometry: BenchGeometry;
  state: ShellState["state"];
  lit: boolean;
  switchOn: boolean;
  switchLabel: string;
  onToggle: (() => void) | null;
}) {
  const lightOn = useSpacedLight(lit);
  const { student, lamp, pack, rocker, switchHit } = ROOM_PARTS;
  const g = geometry;
  const packCenter = { x: pack.x + pack.w / 2, y: pack.y + pack.h / 2 };
  const knifeCenter = { x: (g.switchGeo.hinge.x + g.switchGeo.contact.x) / 2, y: g.switchGeo.hinge.y + 20 };
  const knifeWidth = Math.abs(g.switchGeo.contact.x - g.switchGeo.hinge.x) + 68;
  const pages = lightOn ? "#FFF8E7" : "#DCD4C2";
  const bandY = pack.y + 54;
  const globe = roomToView({ x: lamp.cx, y: lamp.globeY });
  return (
    <g className="sio-room" data-state={state} data-lit={lightOn ? "true" : "false"}>
      <defs>
        <radialGradient id="sio-room-light" cx={globe.x} cy={globe.y} r={620} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE7A3" stopOpacity={0.62} />
          <stop offset="34%" stopColor="#FFD27A" stopOpacity={0.26} />
          <stop offset="100%" stopColor="#FFC75A" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="sio-room-spot" cx={rocker.cx} cy={rocker.cy - 14} r={120} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ROOM.quilt} stopOpacity={0.85} />
          <stop offset="55%" stopColor={ROOM.quilt} stopOpacity={0.7} />
          <stop offset="100%" stopColor={ROOM.quilt} stopOpacity={0} />
        </radialGradient>
        <radialGradient id="sio-room-glow">
          <stop offset="0%" stopColor="#FFE58A" stopOpacity={0.95} />
          <stop offset="55%" stopColor="#FFD54A" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#FFD54A" stopOpacity={0} />
        </radialGradient>
      </defs>

      {/* The room: back blanket, canopy, drapes, floor, quilt pad, cushion, Student Ohmie and the book; the dusk and
          the warm light pool sit over it and under the hardware, so the switch and its labels keep their contrast. */}
      <g className="sio-room-backdrop" aria-hidden="true" pointerEvents="none">
        <rect x={-700} y={-500} width={2400} height={1600} fill={ROOM.wall} />
        {[-120, 40, 200, 360, 520, 680, 840, 1000].map((x) => (
          <path key={x} d={`M ${x} 40 Q ${x + 24} 300 ${x - 6} 540`} fill="none" stroke={ROOM.wallFold} strokeWidth={18} strokeLinecap="round" />
        ))}
        {/* floor blanket */}
        <rect x={-700} y={roomToView({ x: 0, y: 536 }).y} width={2400} height={800} fill={ROOM.floor} />
        {/* overhead canopy with a scalloped hem, and the drapes pulled aside */}
        <path
          d={`M -700 -500 L 1700 -500 L 1700 52 ${Array.from({ length: 16 }, (_, i) => {
            const x0 = 1700 - i * 150;
            return `Q ${x0 - 75} ${i % 2 ? 108 : 96} ${x0 - 150} 52`;
          }).join(" ")} L -700 52 Z`}
          fill={ROOM.canopy}
        />
        <path d="M -700 30 L 1700 30" stroke={ROOM.canopyHem} strokeWidth={10} />
        <path d="M -700 -500 L 40 -500 L 40 40 Q 104 300 70 640 L -700 640 Z" fill={ROOM.drape} />
        <path d="M 10 40 Q 60 300 30 640" fill="none" stroke={ROOM.drapeFold} strokeWidth={14} strokeLinecap="round" />
        <path d="M 1700 -500 L 960 -500 L 960 40 Q 896 300 930 640 L 1700 640 Z" fill={ROOM.drape} />
        <path d="M 990 40 Q 940 300 970 640" fill="none" stroke={ROOM.drapeFold} strokeWidth={14} strokeLinecap="round" />
        <g transform={ROOM_TRANSFORM}>
        {/* the quilt pad Student Ohmie sits on */}
        <rect x={120} y={524} width={760} height={150} rx={26} fill={ROOM.quilt} />
        {[300, 480, 660].map((x) => (
          <line key={x} x1={x} x2={x} y1={532} y2={666} stroke={ROOM.quiltStitch} strokeWidth={2} strokeDasharray="8 7" />
        ))}
        <line x1={128} x2={872} y1={600} y2={600} stroke={ROOM.quiltStitch} strokeWidth={2} strokeDasharray="8 7" />
        {/* clay cushion behind Student Ohmie */}
        <rect x={176} y={372} width={340} height={196} rx={70} fill={ROOM.cushion} />
        <path d="M 206 430 Q 346 402 486 430" fill="none" stroke={ROOM.cushionFold} strokeWidth={6} strokeLinecap="round" />
        {/* Student Ohmie (classic v7 stills): expectant while reading in the dark, intrigued once the lamp lights */}
        <ellipse cx={student.x + student.w / 2} cy={student.y + student.h - 4} rx={128} ry={14} fill="#000000" opacity={0.16} />
        <image className="sio-room-pose" data-pose="rest" href={STUDENT_SCENE.rest} x={student.x} y={student.y} width={student.w} height={student.h} preserveAspectRatio="xMidYMid meet" />
        <image className="sio-room-pose" data-pose="surprised" href={STUDENT_SCENE.surprised} x={student.x} y={student.y} width={student.w} height={student.h} preserveAspectRatio="xMidYMid meet" />
        {/* a plain cloth-bound book, open, held in both mittens */}
        <path d="M 249 432 L 345 442 L 441 432 L 441 494 L 345 504 L 249 494 Z" fill={ROOM.bookCover} />
        <path className="sio-room-page" d="M 255 436 L 343 446 L 343 496 L 255 486 Z" fill={pages} />
        <path className="sio-room-page" d="M 347 446 L 435 436 L 435 486 L 347 496 Z" fill={pages} />
        {[0, 1, 2].map((i) => (
          <g key={i} stroke="#B8AE98" strokeWidth={2} strokeLinecap="round">
            <line x1={266} y1={452 + i * 11} x2={332} y2={459 + i * 11} />
            <line x1={358} y1={459 + i * 11} x2={424} y2={452 + i * 11} />
          </g>
        ))}
        <circle cx={258} cy={466} r={13} fill="#F9C433" stroke="#E39B12" strokeWidth={2} />
        <circle cx={432} cy={466} r={13} fill="#F9C433" stroke="#E39B12" strokeWidth={2} />
        </g>
        <rect className="sio-room-dusk" x={-700} y={-500} width={2400} height={1600} fill={ROOM.dusk} />
        <rect className="sio-room-light" x={-700} y={-500} width={2400} height={1600} fill="url(#sio-room-light)" />
        {/* the quilt stays readable around the switch so its focus ring keeps contrast in the dark */}
        <ellipse transform={ROOM_TRANSFORM} cx={rocker.cx} cy={rocker.cy - 14} rx={120} ry={78} fill="url(#sio-room-spot)" />
      </g>

      <g transform={ROOM_TRANSFORM}>

      {/* Hardware, above the dusk. */}
      <g className="sio-room-cord" aria-hidden="true" pointerEvents="none">
        {[ROOM_CORD_TO_PACK, ROOM_CORD_TO_LAMP].map((d) => (
          <g key={d}>
            <path d={d} fill="none" stroke={ROOM.cord} strokeWidth={12} strokeLinecap="round" />
            <path d={d} fill="none" stroke={ROOM.cordSeam} strokeWidth={1.6} strokeLinecap="round" />
          </g>
        ))}
      </g>

      <g
        className="sio-room-part"
        data-part="lamp"
        aria-hidden="true"
        pointerEvents="none"
        style={traceStyle({ x: lamp.cx, y: lamp.globeY }, g.lamp.bulb, lamp.globeR, g.lamp.radius)}
      >
        <circle className="sio-room-glow" cx={lamp.cx} cy={lamp.globeY} r={150} fill="url(#sio-room-glow)" />
        <path d={`M ${lamp.cx - 20} 394 Q ${lamp.cx} 330 ${lamp.cx + 20} 394`} fill="none" stroke="#B08D3C" strokeWidth={4} strokeLinecap="round" />
        <rect x={lamp.cx - 16} y={386} width={32} height={12} rx={4} fill={ROOM.brass} stroke={ROOM.brassEdge} strokeWidth={2} />
        <circle
          className="sio-room-globe"
          cx={lamp.cx}
          cy={lamp.globeY}
          r={lamp.globeR}
          fill={lightOn ? "#FFF1C2" : "#EEF2F4"}
          stroke="#8A9099"
          strokeWidth={2.5}
        />
        <path d={`M ${lamp.cx - 30} ${lamp.globeY - 22} Q ${lamp.cx - 36} ${lamp.globeY} ${lamp.cx - 28} ${lamp.globeY + 22}`} fill="none" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" opacity={0.8} />
        <path d={`M ${lamp.cx - 12} 488 L ${lamp.cx - 10} 448 M ${lamp.cx + 12} 488 L ${lamp.cx + 10} 448`} stroke="#6B7178" strokeWidth={2} />
        <path
          d={`M ${lamp.cx - 10} 448 q 3.3 -8 6.6 0 q 3.3 8 6.6 0 q 3.3 -8 6.6 0`}
          fill="none"
          stroke={lightOn ? "#FFB020" : "#6B7178"}
          strokeWidth={lightOn ? 3.5 : 2.5}
          className="sio-room-filament"
        />
        <rect x={lamp.cx - 32} y={486} width={64} height={16} rx={4} fill={ROOM.brass} stroke={ROOM.brassEdge} strokeWidth={2} />
        <rect x={lamp.cx - 48} y={500} width={96} height={48} rx={12} fill={ROOM.teal} stroke={ROOM.tealEdge} strokeWidth={2.5} />
        <line x1={lamp.cx - 40} x2={lamp.cx + 40} y1={516} y2={516} stroke={ROOM.tealEdge} strokeWidth={2} />
      </g>

      <g
        className="sio-room-part"
        data-part="pack"
        aria-hidden="true"
        pointerEvents="none"
        style={traceStyle(packCenter, g.battery.center, pack.h, g.battery.height)}
      >
        <rect x={pack.x + pack.w / 2 - 8} y={pack.y - 8} width={16} height={10} rx={3} fill="#9AA0A8" />
        <rect x={pack.x} y={pack.y} width={pack.w} height={pack.h} rx={12} fill="#3A3F47" stroke="#22262C" strokeWidth={2} />
        {[0, 1].map((i) => {
          const top = i === 0 ? pack.y + 6 : bandY + 30;
          const bottom = i === 0 ? bandY - 4 : pack.y + pack.h - 6;
          return (
            <g key={i}>
              <rect x={pack.x + 6} y={top} width={pack.w - 12} height={bottom - top} rx={8} fill="#1F2329" />
              <rect x={pack.x + 6} y={top} width={pack.w - 12} height={7} rx={3.5} fill="#C8763E" />
            </g>
          );
        })}
        <text x={pack.x + pack.w / 2} y={pack.y + 44} textAnchor="middle" fontSize={26} fontWeight={700} fill="#FFFFFF">
          +
        </text>
        <rect x={pack.x - 2} y={bandY} width={pack.w + 4} height={26} rx={5} fill="#F4EFE4" stroke="#22262C" strokeWidth={1.5} />
        <text x={pack.x + pack.w / 2} y={bandY + 20} textAnchor="middle" fontSize={20} fontWeight={800} fill="#1F2329">
          3 V
        </text>
        <text x={pack.x + pack.w / 2} y={pack.y + pack.h - 12} textAnchor="middle" fontSize={28} fontWeight={700} fill="#FFFFFF">
          −
        </text>
      </g>

      <g
        className="sio-room-part"
        data-part="switch"
        aria-hidden="true"
        pointerEvents="none"
        style={traceStyle({ x: rocker.cx, y: rocker.cy }, knifeCenter, rocker.w, knifeWidth)}
      >
        {/* inline cord rocker: housing, a paddle tipped toward the pressed side, and the state in words */}
        <rect x={rocker.cx - 35} y={rocker.cy - 62} width={70} height={30} rx={15} fill="#FFFFFF" stroke="#6B7178" strokeWidth={1.5} />
        <text x={rocker.cx} y={rocker.cy - 40} textAnchor="middle" fontSize={21} fontWeight={800} fill="#3C3C3C">
          {switchOn ? "ON" : "OFF"}
        </text>
        <rect
          x={rocker.cx - rocker.w / 2}
          y={rocker.cy - rocker.h / 2}
          width={rocker.w}
          height={rocker.h}
          rx={14}
          fill="#F4EFE4"
          stroke="#6B7178"
          strokeWidth={2.5}
        />
        <g className="sio-room-paddle" style={{ transform: `rotate(${switchOn ? -9 : 9}deg)` }}>
          <rect x={rocker.cx - 36} y={rocker.cy - 13} width={72} height={26} rx={7} fill="#3C3C3C" />
          <line x1={rocker.cx - 20} x2={rocker.cx - 20} y1={rocker.cy - 7} y2={rocker.cy + 7} stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={rocker.cx + 20} cy={rocker.cy} r={6} fill="none" stroke="#FFFFFF" strokeWidth={2.2} />
        </g>
      </g>

      {onToggle ? (
        <foreignObject x={switchHit.x} y={switchHit.y} width={switchHit.w} height={switchHit.h}>
          <button
            type="button"
            role="switch"
            aria-checked={switchOn}
            aria-label={switchLabel}
            className="sio-room-switch"
            onClick={onToggle}
          />
        </foreignObject>
      ) : null}
      </g>
    </g>
  );
}

export function CircuitBench({
  bench,
  onAction,
  cutaway,
  pushControl,
  clipsEnabled,
  locked,
  engineering,
  continuity,
  guidedTrace,
  neutral = false,
  reducedMotion,
  statusText,
  electrical,
  jackets,
  onClipActivate,
  selectedClip = null,
  center,
  toolbar,
  benchLabel = "Fort lamp circuit bench",
  switchLabel = "Fort lamp switch",
  cells = 1,
  electronLegend,
  simCue,
  offIndicator,
  tracer = false,
  shell = null,
  instruments = true,
  batteryInteractive = true,
  lampStyle = "plain",
}: CircuitBenchProps) {
  const lantern = lampStyle === "lantern";
  const elec = electrical ?? bench;
  const geometry = useMemo(() => benchGeometry(bench.layout), [bench.layout]);
  const glow = lampGlow(elec);
  const lit = glow > 0;
  const values = readouts(elec);
  const centerContent = center ? center(CENTER_BOX) : null;
  const pushTrackRef = useRef<SVGRectElement | null>(null);
  const draggingRef = useRef(false);
  // Card 1 fort room: the whole pane on Card 1 (no bench drawn). Its trace into the bench on Card 2 is skipped under
  // reduced motion (an instant swap to the cutaway).
  const shellState = shell && !(shell.state === "leaving" && reducedMotion) ? shell.state : null;
  const shellCovers = shellState === "dark" || shellState === "lit";
  const showInstruments = instruments && engineering;
  const batteryOn = !locked && batteryInteractive;
  // One quiet line under the drawing, each note only while it is true (never on the fort scene).
  const notes = Boolean(electronLegend || simCue || offIndicator);
  const showOff = Boolean(offIndicator) && reducedMotion && cutaway && !bench.switchClosed && !shellCovers;
  const showLegend = Boolean(electronLegend) && cutaway && lit && !shellCovers;
  const showSimCue = Boolean(simCue) && glow > 0 && glow < 0.6 && !shellCovers;

  const { battery, switchGeo, lamp, push } = geometry;
  const m = geometry.mirrored;
  const bladeTip = bench.switchClosed ? switchGeo.contact : rotateAbout(switchGeo.contact, switchGeo.hinge, switchGeo.openAngle);
  // Runs follow the leads as drawn (pulled back at an open clip) and the filament, never the air gap or a lug chord.
  const plusRuns = guidedTrace || continuity ? traceFromPlus(geometry, elec, { drawnClips: bench.clips }) : [];
  const minusRuns =
    continuity && !guidedTrace
      ? traceFromPlus(geometry, elec, { drawnClips: bench.clips, fromMinus: true }).slice(plusRuns.length)
      : [];
  const interactive = !locked;

  const pushY = push.bottom - (push.bottom - push.top) * bench.push;

  const pushFromPointer = (clientY: number) => {
    const track = pushTrackRef.current;
    if (!track) return;
    const box = track.getBoundingClientRect();
    if (box.height <= 0) return;
    const ratio = 1 - (clientY - box.top) / box.height;
    onAction({ type: "setPush", push: snapPush(ratio) });
  };

  const onPushKey = (event: ReactKeyboardEvent) => {
    const step = event.key === "PageUp" || event.key === "PageDown" ? 0.25 : 0.05;
    let next: number | null = null;
    if (event.key === "ArrowUp" || event.key === "ArrowRight" || event.key === "PageUp") next = bench.push + step;
    if (event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "PageDown") next = bench.push - step;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = 1;
    if (next !== null) {
      event.preventDefault();
      onAction({ type: "setPush", push: snapPush(next) });
    }
  };

  const switchCenter = {
    x: (switchGeo.hinge.x + switchGeo.contact.x) / 2,
    y: switchGeo.hinge.y,
  };
  const switchHit = {
    x: Math.min(switchGeo.hinge.x, switchGeo.contact.x) - 38,
    y: switchGeo.hinge.y - 64,
    width: Math.abs(switchGeo.contact.x - switchGeo.hinge.x) + 76,
    height: 116,
  };
  // Knife switch: base plate, contact, hinged blade. Angle and gap carry the state, not color.
  const switchNode = (
    <g
      role="switch"
      aria-checked={bench.switchClosed}
      aria-label={switchLabel}
      aria-disabled={interactive ? undefined : true}
      tabIndex={interactive ? 0 : -1}
      className="sio-bench-target sio-switch"
      onClick={() => interactive && onAction({ type: "toggleSwitch" })}
      onKeyDown={(event) => interactive && activate(event, () => onAction({ type: "toggleSwitch" }))}
      style={{ cursor: interactive ? "pointer" : "default" }}
    >
      {/* Hit area over the whole switch, the raised blade included, so the open switch has no dead middle. */}
      <rect x={switchHit.x} y={switchHit.y} width={switchHit.width} height={switchHit.height} fill="transparent" pointerEvents="all" />
      <g>
        <rect
          x={Math.min(switchGeo.hinge.x, switchGeo.contact.x) - 34}
          y={switchGeo.hinge.y - 8}
          width={Math.abs(switchGeo.contact.x - switchGeo.hinge.x) + 68}
          height={56}
          rx={12}
          fill="#E1D7C3"
          stroke={COLORS.stroke}
          strokeWidth={2}
        />
        <rect x={switchGeo.contact.x - 9} y={switchGeo.contact.y - 16} width={18} height={30} rx={4} fill={COLORS.steel} />
        <line
          x1={switchGeo.hinge.x}
          y1={switchGeo.hinge.y}
          x2={bladeTip.x}
          y2={bladeTip.y}
          stroke={COLORS.steelDark}
          strokeWidth={10}
          strokeLinecap="round"
          className="sio-blade"
        />
        <circle cx={bladeTip.x} cy={bladeTip.y} r={11} fill={COLORS.ink} />
        <circle cx={switchGeo.hinge.x} cy={switchGeo.hinge.y} r={10} fill={COLORS.steel} stroke={COLORS.steelDark} strokeWidth={2} />
        <text x={switchCenter.x} y={switchGeo.hinge.y + 38} textAnchor="middle" fontSize={16} fontWeight={700} fill={COLORS.ink} aria-hidden="true">
          {bench.switchClosed ? "ON" : "OFF"}
        </text>
      </g>
      <rect {...switchHit} rx={14} fill="transparent" className="sio-focus-ring" />
    </g>
  );

  return (
    <div className="sio-bench-wrap" data-scene={shellCovers ? "fort" : shellState === "leaving" ? "leaving" : undefined}>
      <div className="sio-bench-top">
        <span className="sio-pill" data-lit={lit ? "true" : "false"}>
          <span aria-hidden="true" className="sio-pill-dot" />
          {statusText}
        </span>
        {showInstruments ? <span className="sio-idealized">Idealized values</span> : null}
      </div>

      <svg
        className="sio-bench-svg"
        viewBox={`0 0 ${BENCH_WIDTH} ${BENCH_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={benchLabel}
      >
        <defs>
          <radialGradient id="sio-glow">
            <stop offset="0%" stopColor="#FFE58A" stopOpacity={0.95} />
            <stop offset="55%" stopColor="#FFD54A" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#FFD54A" stopOpacity={0} />
          </radialGradient>
        </defs>

        {shellCovers ? null : (
        <g>
        {engineering && !neutral && !centerContent ? <Schematic geometry={geometry} bench={elec} cells={cells} /> : null}

        {/* Engineering continuity, under the leads: the stretch joined to + has a solid ink outline, the stretch joined
            to − a dashed one, and an open gap stays visibly unbridged between them. */}
        {continuity && !guidedTrace
          ? [
              ...plusRuns.map((run) => ({ run, side: "plus" as const })),
              ...minusRuns.map((run) => ({ run, side: "minus" as const })),
            ].map(({ run, side }, i) => (
              <g key={`cont-${side}-${i}`} aria-hidden="true">
                <path
                  d={polylineD(run)}
                  fill="none"
                  stroke="#3C3C3C"
                  strokeWidth={34}
                  strokeDasharray={side === "minus" ? "7 6" : undefined}
                  strokeLinecap={side === "minus" ? "butt" : "round"}
                  strokeLinejoin="round"
                />
                <path
                  d={polylineD(run)}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={28}
                  strokeLinecap={side === "minus" ? "butt" : "round"}
                  strokeLinejoin="round"
                />
              </g>
            ))
          : null}

        {/* Leads: insulation, with the copper core showing through the cutaway. */}
        {geometry.leads.map((lead) => {
          const pts = drawnLeadPoints(lead, bench.clips);
          const d = polylineD(pts);
          return (
            <g key={lead.id} aria-hidden="true">
              <path
                d={d}
                fill="none"
                stroke={lead.insulation === "supply" ? COLORS.supply : COLORS.ret}
                strokeWidth={cutaway ? 22 : 14}
                strokeOpacity={cutaway ? 0.32 : 1}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {cutaway ? (
                <path d={d} fill="none" stroke={COLORS.copper} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
              ) : null}
              {/* bare copper tips at each end, or a plastic sleeve where the jacket was never stripped */}
              {jackets
                ? ([
                    [lead.fromClip, pts[0], pts[1]],
                    [lead.toClip, pts[pts.length - 1], pts[pts.length - 2]],
                  ] as const).map(([clipId, tip, inward]) => (
                    <JumperEnd
                      key={clipId}
                      tip={tip}
                      inward={inward}
                      jacket={Boolean(jackets[clipId])}
                      insulation={lead.insulation === "supply" ? COLORS.supply : COLORS.ret}
                    />
                  ))
                : [pts[0], pts[pts.length - 1]].map((tip, i) => (
                    <circle key={i} cx={tip.x} cy={tip.y} r={5} fill={COLORS.copper} stroke={COLORS.copperDark} strokeWidth={1.5} />
                  ))}
            </g>
          );
        })}

        {/* Guided recovery: ink dashes in a white casing along the conducting stretch from +, ending at the first break.
            Three gentle pulses when it appears, then stationary (static at once under reduced motion); never streaming,
            since no current flows in an open loop. */}
        {guidedTrace
          ? plusRuns.map((run, i) => (
              <g key={`trace-${i}`} aria-hidden="true" className={reducedMotion ? undefined : "sio-trace"}>
                <path
                  d={polylineD(run)}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={polylineD(run)}
                  fill="none"
                  stroke="#3C3C3C"
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="14 12"
                />
              </g>
            ))
          : null}

        {/* Lamp: glow, glass, filament, socket. */}
        <g aria-hidden="true">
          {lantern ? (
            <g>
              <path
                d={`M ${lamp.bulb.x - 30} ${lamp.bulb.y - lamp.radius + 4} Q ${lamp.bulb.x} ${lamp.bulb.y - lamp.radius - 92} ${lamp.bulb.x + 30} ${lamp.bulb.y - lamp.radius + 4}`}
                fill="none"
                stroke="#B08D3C"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <rect x={lamp.bulb.x - 22} y={lamp.bulb.y - lamp.radius - 12} width={44} height={16} rx={5} fill="#C9A34A" stroke="#8E6F28" strokeWidth={2} />
            </g>
          ) : null}
          <circle
            cx={lamp.bulb.x}
            cy={lamp.bulb.y}
            r={lamp.radius * 2.3}
            fill="url(#sio-glow)"
            opacity={glow}
            className="sio-glow"
          />
          {lit
            ? Array.from({ length: 10 }, (_, i) => {
                const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
                if (Math.sin(angle) > 0.55) return null; // keep rays off the socket
                const r1 = lamp.radius + 14;
                const r2 = lamp.radius + 14 + 14 + 22 * glow;
                return (
                  <line
                    key={i}
                    x1={lamp.bulb.x + Math.cos(angle) * r1}
                    y1={lamp.bulb.y + Math.sin(angle) * r1}
                    x2={lamp.bulb.x + Math.cos(angle) * r2}
                    y2={lamp.bulb.y + Math.sin(angle) * r2}
                    stroke="#E8A400"
                    strokeWidth={5}
                    strokeLinecap="round"
                    className="sio-glow"
                  />
                );
              })
            : null}
          <circle
            cx={lamp.bulb.x}
            cy={lamp.bulb.y}
            r={lamp.radius}
            fill={lit ? "#FFF4C2" : COLORS.glass}
            stroke={COLORS.ink2}
            strokeWidth={3}
          />
          <polyline
            points={[
              [lamp.inTerminal.x + (m ? 0 : 0), lamp.socketTop],
              [m ? lamp.bulb.x + 14 : lamp.bulb.x - 14, lamp.bulb.y + 10],
              [m ? lamp.bulb.x + 12 : lamp.bulb.x - 12, lamp.bulb.y],
            ]
              .map((pt) => pt.join(","))
              .join(" ")}
            fill="none"
            stroke={COLORS.steelDark}
            strokeWidth={2.5}
          />
          <polyline
            points={[
              [lamp.outTerminal.x, lamp.socketTop],
              [m ? lamp.bulb.x - 14 : lamp.bulb.x + 14, lamp.bulb.y + 10],
              [m ? lamp.bulb.x - 12 : lamp.bulb.x + 12, lamp.bulb.y],
            ]
              .map((pt) => pt.join(","))
              .join(" ")}
            fill="none"
            stroke={COLORS.steelDark}
            strokeWidth={2.5}
          />
          <path
            d={`M ${lamp.bulb.x - 12} ${lamp.bulb.y} q 4 -10 8 0 q 4 10 8 0 q 4 -10 8 0`}
            fill="none"
            stroke={lit ? "#E8A400" : COLORS.steelDark}
            strokeWidth={lit ? 4 : 3}
          />
          <rect
            x={lamp.bulb.x - 46}
            y={lamp.socketTop}
            width={92}
            height={lamp.inTerminal.y - lamp.socketTop - 18}
            rx={10}
            fill={lantern ? "#2E7D7A" : "#B7BCC4"}
            stroke={lantern ? "#1F5D5B" : COLORS.steelDark}
            strokeWidth={2}
          />
          {lantern ? (
            <rect x={lamp.bulb.x - 40} y={lamp.socketTop - 8} width={80} height={18} rx={5} fill="#C9A34A" stroke="#8E6F28" strokeWidth={2} />
          ) : null}
          {[0, 1, 2].map((i) => (
            <line
              key={i}
              x1={lamp.bulb.x - 46}
              x2={lamp.bulb.x + 46}
              y1={lamp.socketTop + 20 + i * 22}
              y2={lamp.socketTop + 20 + i * 22}
              stroke={lantern ? "#1F5D5B" : COLORS.steelDark}
              strokeWidth={1.5}
            />
          ))}
          {/* Socket lugs: the lamp's two terminals hang from the base down to their clip posts. */}
          {[lamp.inTerminal, lamp.outTerminal].map((terminal) => (
            <rect
              key={terminal.x}
              x={terminal.x - 7}
              y={lamp.inTerminal.y - 22}
              width={14}
              height={22}
              rx={3}
              fill={COLORS.steel}
              stroke={COLORS.steelDark}
              strokeWidth={1.5}
            />
          ))}
          <g>
            <rect x={lamp.bulb.x - 52} y={500} width={104} height={34} rx={17} fill="#FFFFFF" stroke={COLORS.stroke} strokeWidth={2} />
            <text x={lamp.bulb.x} y={523} textAnchor="middle" fontSize={17} fontWeight={700} fill={COLORS.ink}>
              {lampBadge(glow)}
            </text>
          </g>
        </g>

        {cutaway ? (
          <Electrons geometry={geometry} bench={bench} electrical={elec} reducedMotion={reducedMotion} tracer={tracer} />
        ) : null}

        {/* Battery: a cell in its holder. Pressing it checks the push. */}
        <g
          role="button"
          tabIndex={batteryOn ? 0 : -1}
          aria-disabled={batteryOn ? undefined : true}
          aria-label={`Battery, push ${formatPushPercent(bench.push)}. Check the battery`}
          className="sio-bench-target"
          onClick={() => batteryOn && onAction({ type: "inspectBattery" })}
          onKeyDown={(event) => batteryOn && activate(event, () => onAction({ type: "inspectBattery" }))}
          style={{ cursor: batteryOn ? "pointer" : "default" }}
        >
          <rect
            x={battery.center.x - battery.width / 2 - 10}
            y={battery.plus.y - 6}
            width={battery.width + 20}
            height={battery.minus.y - battery.plus.y + 12}
            rx={18}
            fill="#ECE7DB"
            stroke={COLORS.stroke}
            strokeWidth={2}
          />
          {cells === 2 ? (
            <>
              {/* Two cells in series, + end up: the same pack as the fort scene and the schematic symbol. */}
              {[0, 1].map((i) => {
                const top = i === 0 ? battery.plus.y + 22 : battery.center.y + 8;
                const bottom = i === 0 ? battery.center.y - 8 : battery.minus.y - 22;
                return (
                  <g key={i}>
                    <rect
                      x={battery.center.x - battery.width / 2 + 8}
                      y={top}
                      width={battery.width - 16}
                      height={bottom - top}
                      rx={12}
                      fill="#2F343B"
                    />
                    <text
                      x={battery.center.x}
                      y={i === 0 ? bottom - 18 : top + 30}
                      textAnchor="middle"
                      fontSize={13}
                      fontWeight={700}
                      fill="#E9EDF2"
                      letterSpacing={1}
                    >
                      CELL
                    </text>
                  </g>
                );
              })}
              <rect x={battery.center.x - 16} y={battery.plus.y + 10} width={32} height={14} rx={4} fill={COLORS.steel} />
              <rect x={battery.center.x - 12} y={battery.center.y - 4} width={24} height={10} rx={3} fill={COLORS.steel} />
              <text x={battery.center.x} y={battery.plus.y + 62} textAnchor="middle" fontSize={34} fontWeight={700} fill="#FFFFFF">
                +
              </text>
              <text x={battery.center.x} y={battery.minus.y - 32} textAnchor="middle" fontSize={34} fontWeight={700} fill="#FFFFFF">
                −
              </text>
              {showInstruments ? (
                <g>
                  <rect x={battery.center.x - 32} y={battery.center.y - 13} width={64} height={26} rx={9} fill="#FFFFFF" stroke={COLORS.stroke} />
                  <text x={battery.center.x} y={battery.center.y + 6} textAnchor="middle" fontSize={15} fontWeight={700} fill={COLORS.ink}>
                    {formatVolts(values.supplyVolts)}
                  </text>
                </g>
              ) : null}
            </>
          ) : (
            <>
              <rect
                x={battery.center.x - battery.width / 2 + 8}
                y={battery.plus.y + 22}
                width={battery.width - 16}
                height={battery.minus.y - battery.plus.y - 44}
                rx={12}
                fill="#2F343B"
              />
              <rect x={battery.center.x - 16} y={battery.plus.y + 10} width={32} height={14} rx={4} fill={COLORS.steel} />
              <text x={battery.center.x} y={battery.plus.y + 62} textAnchor="middle" fontSize={34} fontWeight={700} fill="#FFFFFF">
                +
              </text>
              <text x={battery.center.x} y={battery.minus.y - 32} textAnchor="middle" fontSize={34} fontWeight={700} fill="#FFFFFF">
                −
              </text>
              <text
                x={battery.center.x}
                y={battery.center.y + 6}
                textAnchor="middle"
                fontSize={16}
                fontWeight={700}
                fill="#E9EDF2"
                letterSpacing={1}
              >
                CELL
              </text>
              {showInstruments ? (
                <text x={battery.center.x} y={battery.center.y + 30} textAnchor="middle" fontSize={15} fontWeight={600} fill="#C9D3DD">
                  {formatVolts(values.supplyVolts)}
                </text>
              ) : null}
            </>
          )}
          <rect
            x={battery.center.x - battery.width / 2 - 14}
            y={battery.plus.y - 10}
            width={battery.width + 28}
            height={battery.minus.y - battery.plus.y + 20}
            rx={20}
            fill="none"
            className="sio-focus-ring"
          />
        </g>

        {/* Battery push slider. */}
        {pushControl ? (
          <g>
            <text
              x={push.x}
              y={push.top - 34}
              textAnchor="middle"
              fontSize={15}
              fontWeight={700}
              fill={COLORS.ink2}
              aria-hidden="true"
            >
              Push
            </text>
            <rect
              ref={pushTrackRef}
              className="sio-push-track"
              x={push.x - 9}
              y={push.top}
              width={18}
              height={push.bottom - push.top}
              rx={9}
              fill="#E3DDCF"
              stroke={COLORS.stroke}
            />
            <rect
              x={push.x - 9}
              y={pushY}
              width={18}
              height={push.bottom - pushY}
              rx={9}
              fill={COLORS.cta}
              opacity={0.85}
              aria-hidden="true"
            />
            <g
              role="slider"
              tabIndex={interactive ? 0 : -1}
              aria-label="Battery push"
              aria-orientation="vertical"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(bench.push * 100)}
              aria-valuetext={`${formatPushPercent(bench.push)}${engineering ? `, ${formatVolts(values.supplyVolts)}` : ""}`}
              aria-disabled={interactive ? undefined : true}
              className="sio-bench-target"
              style={{ cursor: interactive ? "grab" : "default", touchAction: "none" }}
              onKeyDown={(event) => interactive && onPushKey(event)}
              onPointerDown={(event) => {
                if (!interactive) return;
                draggingRef.current = true;
                (event.currentTarget as SVGGElement).setPointerCapture(event.pointerId);
                pushFromPointer(event.clientY);
              }}
              onPointerMove={(event) => {
                if (draggingRef.current) pushFromPointer(event.clientY);
              }}
              onPointerUp={(event) => {
                draggingRef.current = false;
                (event.currentTarget as SVGGElement).releasePointerCapture(event.pointerId);
              }}
            >
              <rect x={push.x - 30} y={push.top - 18} width={60} height={push.bottom - push.top + 36} fill="transparent" />
              <rect
                x={push.x - 24}
                y={pushY - 12}
                width={48}
                height={24}
                rx={12}
                fill="#FFFFFF"
                stroke={COLORS.cta}
                strokeWidth={3}
              />
              <rect
                x={push.x - 30}
                y={pushY - 18}
                width={60}
                height={36}
                rx={18}
                fill="none"
                className="sio-focus-ring"
              />
            </g>
            <text
              x={push.x}
              y={push.bottom + 40}
              textAnchor="middle"
              fontSize={17}
              fontWeight={700}
              fill={COLORS.ink}
              className="sio-num"
              aria-hidden="true"
            >
              {formatPushPercent(bench.push)}
            </text>
          </g>
        ) : null}

        {switchNode}

        {/* Clips: posts with a clip on, or the bare post with the lead's tip pulled back. */}
        {geometry.leads.flatMap((lead) =>
          (["from", "to"] as const).map((end) => {
            const id = end === "from" ? lead.fromClip : lead.toClip;
            const post = geometry.clips[id];
            const on = bench.clips[id];
            const tip = leadEndPoint(lead, end, on);
            const canUse = interactive && clipsEnabled;
            const use = () => (onClipActivate ? onClipActivate(id) : onAction({ type: "toggleClip", id }));
            const selected = selectedClip === id;
            return (
              <g
                key={id}
                {...(onClipActivate
                  ? {
                      role: "button",
                      "aria-pressed": selected,
                      "aria-label": `${CLIP_NAMES[id]}, ${on ? "on its post" : "off its post"}. Inspect`,
                    }
                  : { role: "switch", "aria-checked": on, "aria-label": CLIP_NAMES[id] })}
                aria-disabled={canUse ? undefined : true}
                tabIndex={canUse ? 0 : -1}
                className="sio-bench-target"
                onClick={() => canUse && use()}
                onKeyDown={(event) => canUse && activate(event, use)}
                style={{ cursor: canUse ? "pointer" : "default" }}
              >
                {selected ? (
                  <circle
                    cx={post.x}
                    cy={post.y}
                    r={25}
                    fill="none"
                    stroke={COLORS.cta}
                    strokeWidth={3}
                    strokeDasharray="6 5"
                    aria-hidden="true"
                  />
                ) : null}
                <circle cx={post.x} cy={post.y} r={30} fill="transparent" />
                <circle cx={post.x} cy={post.y} r={9} fill="#D8D2C4" stroke={COLORS.steelDark} strokeWidth={2} />
                {on ? (
                  <g transform={`translate(${post.x} ${post.y})`}>
                    <rect x={-12} y={-9} width={24} height={18} rx={5} fill={COLORS.steel} stroke={COLORS.steelDark} strokeWidth={2} />
                    <line x1={-8} x2={8} y1={0} y2={0} stroke={COLORS.steelDark} strokeWidth={2} />
                  </g>
                ) : (
                  <g>
                    <rect
                      x={tip.x - 10}
                      y={tip.y - 8}
                      width={20}
                      height={16}
                      rx={5}
                      fill="#FFFFFF"
                      stroke={COLORS.steelDark}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                    />
                  </g>
                )}
                <circle cx={post.x} cy={post.y} r={30} fill="none" className="sio-focus-ring" />
              </g>
            );
          }),
        )}

        </g>
        )}

        {shellState ? (
          <FortRoom
            geometry={geometry}
            state={shellState}
            lit={lit}
            switchOn={bench.switchClosed}
            switchLabel={switchLabel}
            onToggle={shellCovers && interactive ? () => onAction({ type: "toggleSwitch" }) : null}
          />
        ) : null}

        {centerContent}
      </svg>

      {notes ? (
        <div className="sio-bench-notes">
          {showOff ? <span className="sio-bench-note sio-bench-note-strong">{offIndicator}</span> : null}
          {showLegend ? (
            <span className="sio-bench-note">
              <svg width={14} height={14} viewBox="-7 -7 14 14" aria-hidden="true">
                <circle r={5.6} fill={COLORS.electron} stroke="#FFFFFF" strokeWidth={1} />
                <line x1={-2.6} x2={2.6} y1={0} y2={0} stroke="#0B2A3A" strokeWidth={1.6} strokeLinecap="round" />
              </svg>
              {electronLegend}
            </span>
          ) : null}
          {showSimCue ? <span className="sio-bench-note">{simCue}</span> : null}
        </div>
      ) : null}

      {toolbar}

      {showInstruments ? (
        <dl className="sio-readouts" aria-label="Idealized readouts">
          <div>
            <dt>Supply</dt>
            <dd className="sio-num">{formatVolts(values.supplyVolts)}</dd>
          </div>
          <div>
            <dt>Across lamp</dt>
            <dd className="sio-num">{formatVolts(values.lampVolts)}</dd>
          </div>
          <div>
            <dt>Current</dt>
            <dd className="sio-num">{formatAmps(values.currentAmps)}</dd>
          </div>
          {neutral ? null : (
            <div>
              <dt>Loop resistance</dt>
              <dd className="sio-num">{formatOhms(values.loopOhms)}</dd>
            </div>
          )}
        </dl>
      ) : null}
    </div>
  );
}

export default CircuitBench;
