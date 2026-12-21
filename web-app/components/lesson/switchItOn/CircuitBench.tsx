"use client";

import { useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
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
}

/**
 * Card 1 of the battery lamp candidate (Luigi via Collin msg_94b031b1c52d): "dark" and "lit" cover the bench with the
 * blanket fort; "leaving" fades it (cord last) into the cutaway drawn at the same coordinates on Card 2.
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

const FORT = {
  wall: "#7A4E3A",
  wallStripe: "#8E5E46",
  wallStripeDark: "#68412F",
  roof: "#5C3A2B",
  drapeLeft: "#3F6E8C",
  drapeLeftFold: "#335C76",
  drapeRight: "#B5543C",
  drapeRightFold: "#994431",
  pole: "#A07B4E",
  poleEdge: "#6E5232",
  rug: "#C99A4B",
  rugStripe: "#B0823A",
  crate: "#C8955A",
  crateEdge: "#8E6538",
  cord: "#EDE6D6",
  cordGroove: "#A89F8C",
  veil: "#0B0F1C",
};

/**
 * Card 1 of the battery lamp candidate (Luigi via Collin msg_94b031b1c52d, Leo msg_7063c3c8b10f): Student Ohmie tries to
 * read in a dim blanket fort beside the battery lamp. Everything a later card shows sits where the bench draws it: the
 * two-cell pack on the battery spot, the bulb under its shade on the bench bulb, and the paired cord along the bench
 * leads (supply along the ridge pole, return along the rug), so the fade on Card 2 lands on the same places. Pure
 * decoration: the scene is aria-hidden and the bench group carries the accessible description.
 */
function FortScene({ geometry, state, lit }: { geometry: BenchGeometry; state: ShellState["state"]; lit: boolean }) {
  const { battery, lamp } = geometry;
  const supply = [
    ...(geometry.leads.find((lead) => lead.id === "supplyA")?.points ?? []),
    ...(geometry.leads.find((lead) => lead.id === "supplyB")?.points ?? []),
  ];
  const ret = geometry.leads.find((lead) => lead.id === "return")?.points ?? [];
  const bulb = { x: lamp.bulb.x, y: lamp.bulb.y + 10 };
  const bulbR = 30;
  const shadeTop = bulb.y - 112;
  const shadeBottom = bulb.y - 22;
  const baseTop = lamp.inTerminal.y - 14;
  const crateTop = baseTop + 40;
  const cord = (points: Point[], key: string) => (
    <g key={key}>
      <path d={polylineD(points)} fill="none" stroke="#3A2A20" strokeOpacity={0.35} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <path d={polylineD(points)} fill="none" stroke={FORT.cord} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
      <path d={polylineD(points)} fill="none" stroke={FORT.cordGroove} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
  const cellX = battery.center.x - battery.width / 2 + 10;
  const cellW = battery.width - 20;
  return (
    <g className="sio-fort" data-state={state} data-lit={lit ? "true" : "false"} aria-hidden="true" pointerEvents="none">
      <defs>
        <clipPath id="sio-fort-clip">
          <rect x={0} y={0} width={BENCH_WIDTH} height={BENCH_HEIGHT} rx={18} />
        </clipPath>
        <radialGradient id="sio-fort-light" cx={bulb.x} cy={bulb.y} r={760} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE7A3" stopOpacity={0.7} />
          <stop offset="30%" stopColor="#FFD27A" stopOpacity={0.32} />
          <stop offset="100%" stopColor="#FFC75A" stopOpacity={0} />
        </radialGradient>
      </defs>
      <g clipPath="url(#sio-fort-clip)">
        <g className="sio-fort-scene">
          {/* back blanket, a plaid quilt hanging from the ridge pole */}
          <rect x={0} y={0} width={BENCH_WIDTH} height={BENCH_HEIGHT} fill={FORT.wall} />
          {[140, 300, 460, 620, 780, 940].map((x) => (
            <rect key={`v${x}`} x={x} y={92} width={22} height={470} fill={FORT.wallStripe} opacity={0.7} />
          ))}
          {[180, 330, 480].map((y) => (
            <rect key={`h${y}`} x={0} y={y} width={BENCH_WIDTH} height={16} fill={FORT.wallStripeDark} opacity={0.55} />
          ))}
          <path d={`M 0 0 L ${BENCH_WIDTH} 0 L ${BENCH_WIDTH} 96 Q 500 78 0 96 Z`} fill={FORT.roof} />
          {/* side drapes */}
          <path d="M 0 60 Q 118 92 104 330 Q 92 470 132 620 L 0 620 Z" fill={FORT.drapeLeft} />
          <path d="M 0 60 Q 62 160 52 360 Q 46 500 70 620 L 0 620 Z" fill={FORT.drapeLeftFold} />
          <path d={`M ${BENCH_WIDTH} 60 Q 900 96 922 320 Q 934 470 900 620 L ${BENCH_WIDTH} 620 Z`} fill={FORT.drapeRight} />
          <path d={`M ${BENCH_WIDTH} 60 Q 950 170 962 360 Q 968 500 952 620 L ${BENCH_WIDTH} 620 Z`} fill={FORT.drapeRightFold} />
          {/* rug */}
          <rect x={0} y={548} width={BENCH_WIDTH} height={72} fill={FORT.rug} />
          {[566, 592].map((y) => (
            <rect key={y} x={0} y={y} width={BENCH_WIDTH} height={6} fill={FORT.rugStripe} />
          ))}
          {/* ridge pole and the side pole the cord runs down */}
          <rect x={0} y={84} width={BENCH_WIDTH} height={14} rx={7} fill={FORT.pole} stroke={FORT.poleEdge} strokeWidth={2} />
          <rect x={718} y={92} width={12} height={460} rx={6} fill={FORT.pole} stroke={FORT.poleEdge} strokeWidth={2} />
          {/* crate under the lamp */}
          <rect x={lamp.bulb.x - 84} y={crateTop} width={168} height={556 - crateTop} rx={6} fill={FORT.crate} stroke={FORT.crateEdge} strokeWidth={2} />
          {[1, 2].map((i) => (
            <line
              key={i}
              x1={lamp.bulb.x - 84}
              x2={lamp.bulb.x + 84}
              y1={crateTop + ((556 - crateTop) * i) / 3}
              y2={crateTop + ((556 - crateTop) * i) / 3}
              stroke={FORT.crateEdge}
              strokeWidth={2}
            />
          ))}
          {/* battery lamp: pedestal base, stem, bulb, shade */}
          <rect x={lamp.bulb.x - 50} y={baseTop} width={100} height={40} rx={12} fill="#6B5B4A" stroke="#4A3E33" strokeWidth={2} />
          <rect x={lamp.bulb.x - 6} y={bulb.y + bulbR - 4} width={12} height={baseTop - bulb.y - bulbR + 6} fill="#8A7A66" />
          <rect x={lamp.bulb.x - 14} y={bulb.y + bulbR - 10} width={28} height={16} rx={4} fill="#9AA0A8" stroke="#6B7178" strokeWidth={1.5} />
          {lit ? <circle cx={bulb.x} cy={bulb.y} r={bulbR * 4} fill="url(#sio-glow)" /> : null}
          <circle cx={bulb.x} cy={bulb.y} r={bulbR} fill={lit ? "#FFF4C2" : "#E4E1D8"} stroke={lit ? "#E8A400" : "#8A9099"} strokeWidth={3} />
          <path
            d={`M ${bulb.x - 10} ${bulb.y + 4} q 3.3 -8 6.6 0 q 3.3 8 6.6 0 q 3.3 -8 6.6 0`}
            fill="none"
            stroke={lit ? "#E8A400" : "#6B7178"}
            strokeWidth={lit ? 3.5 : 2.5}
          />
          <path
            d={`M ${bulb.x - 50} ${shadeTop} L ${bulb.x + 50} ${shadeTop} L ${bulb.x + 86} ${shadeBottom} L ${bulb.x - 86} ${shadeBottom} Z`}
            fill={lit ? "#FFE6A6" : "#D9C9A3"}
            stroke={lit ? "#E8A400" : "#A8946C"}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {/* two-cell battery pack on the bench battery spot */}
          <rect
            x={battery.center.x - battery.width / 2 - 6}
            y={battery.plus.y - 6}
            width={battery.width + 12}
            height={battery.minus.y - battery.plus.y + 12}
            rx={16}
            fill="#3A3F47"
            stroke="#22262C"
            strokeWidth={2}
          />
          {[0, 1].map((i) => {
            const top = i === 0 ? battery.plus.y + 14 : battery.center.y + 6;
            const bottom = i === 0 ? battery.center.y - 6 : battery.minus.y - 14;
            return (
              <g key={i}>
                <rect x={cellX} y={top} width={cellW} height={bottom - top} rx={10} fill="#1F2329" />
                <rect x={cellX} y={top} width={cellW} height={16} rx={8} fill={COLORS.copper} />
              </g>
            );
          })}
          {/* Student Ohmie with a book */}
          <ellipse cx={482} cy={540} rx={120} ry={14} fill="#000000" opacity={0.18} />
          <image href="/brand/ohmie-neutral.webp" x={372} y={316} width={220} height={213} preserveAspectRatio="xMidYMid meet" />
          <g>
            <path d="M 404 468 L 482 482 L 560 468 L 560 528 L 482 542 L 404 528 Z" fill="#B3261E" />
            <path d="M 410 466 L 480 478 L 480 534 L 410 522 Z" fill={lit ? "#FFF8E7" : "#D8D2C2"} />
            <path d="M 484 478 L 554 466 L 554 522 L 484 534 Z" fill={lit ? "#FFF8E7" : "#D8D2C2"} />
            {[0, 1, 2, 3].map((i) => (
              <g key={i} stroke="#B8AE98" strokeWidth={2} strokeLinecap="round">
                <line x1={420} y1={482 + i * 11} x2={470} y2={490 + i * 11} />
                <line x1={494} y1={490 + i * 11} x2={544} y2={482 + i * 11} />
              </g>
            ))}
          </g>
          {/* the dark: a veil that lifts the moment the lamp lights; then the warm light pool */}
          <rect className="sio-fort-veil" x={0} y={0} width={BENCH_WIDTH} height={BENCH_HEIGHT} fill={FORT.veil} />
          <rect className="sio-fort-light" x={0} y={0} width={BENCH_WIDTH} height={BENCH_HEIGHT} fill="url(#sio-fort-light)" />
        </g>
        {/* the paired cord, last to fade: supply along the ridge pole, return along the rug */}
        <g className="sio-fort-cord">{[cord(supply, "supply"), cord(ret, "return")]}</g>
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
}: CircuitBenchProps) {
  const elec = electrical ?? bench;
  const geometry = useMemo(() => benchGeometry(bench.layout), [bench.layout]);
  const glow = lampGlow(elec);
  const lit = glow > 0;
  const values = readouts(elec);
  const centerContent = center ? center(CENTER_BOX) : null;
  const pushTrackRef = useRef<SVGRectElement | null>(null);
  const draggingRef = useRef(false);
  // Card 1 fort scene: drawn over the bench, which is then hidden from assistive tech. Its fade on Card 2 is skipped
  // under reduced motion (an instant swap to the cutaway).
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
  // Knife switch: base plate, contact, hinged blade. Angle and gap carry the state, not color. On the fort scene the
  // same switch is drawn as the lamp cord's rocker at the same spot, and crossfades back to the knife on Card 2.
  const switchNode = (
    <g
      role="switch"
      aria-checked={bench.switchClosed}
      aria-label={switchLabel}
      aria-disabled={interactive ? undefined : true}
      tabIndex={interactive ? 0 : -1}
      className="sio-bench-target sio-switch"
      data-shell={shellState ?? undefined}
      onClick={() => interactive && onAction({ type: "toggleSwitch" })}
      onKeyDown={(event) => interactive && activate(event, () => onAction({ type: "toggleSwitch" }))}
      style={{ cursor: interactive ? "pointer" : "default" }}
    >
      {/* Hit area over the whole switch, the raised blade included, so the open switch has no dead middle. */}
      <rect x={switchHit.x} y={switchHit.y} width={switchHit.width} height={switchHit.height} fill="transparent" pointerEvents="all" />
      <g className={shellState ? "sio-knife" : undefined}>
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
      {shellState ? (
        <g className="sio-rocker" aria-hidden="true">
          {/* inline cord rocker: housing, a paddle that tips toward the pressed side, and the state in words */}
          <rect x={switchCenter.x - 48} y={switchCenter.y - 20} width={96} height={40} rx={12} fill="#F4EFE4" stroke="#6B7178" strokeWidth={2.5} />
          <g
            className="sio-rocker-paddle"
            style={{ transform: `rotate(${bench.switchClosed ? -9 : 9}deg)` }}
          >
            <rect x={switchCenter.x - 30} y={switchCenter.y - 11} width={60} height={22} rx={6} fill={COLORS.ink} />
            <line x1={switchCenter.x - 18} x2={switchCenter.x - 18} y1={switchCenter.y - 6} y2={switchCenter.y + 6} stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" />
            <circle cx={switchCenter.x + 18} cy={switchCenter.y} r={5} fill="none" stroke="#FFFFFF" strokeWidth={2.2} />
          </g>
          <rect x={switchCenter.x - 32} y={switchCenter.y + 26} width={64} height={26} rx={13} fill="#FFFFFF" stroke="#6B7178" strokeWidth={1.5} />
          <text x={switchCenter.x} y={switchCenter.y + 45} textAnchor="middle" fontSize={16} fontWeight={700} fill={COLORS.ink}>
            {bench.switchClosed ? "ON" : "OFF"}
          </text>
        </g>
      ) : null}
      {shellState ? (
        <rect {...switchHit} rx={14} fill="transparent" className="sio-focus-ring sio-focus-halo" />
      ) : null}
      <rect {...switchHit} rx={14} fill="transparent" className="sio-focus-ring" />
    </g>
  );

  return (
    <div className="sio-bench-wrap">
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

        <g aria-hidden={shellCovers ? true : undefined}>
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
            fill="#B7BCC4"
            stroke={COLORS.steelDark}
            strokeWidth={2}
          />
          {[0, 1, 2].map((i) => (
            <line
              key={i}
              x1={lamp.bulb.x - 46}
              x2={lamp.bulb.x + 46}
              y1={lamp.socketTop + 20 + i * 22}
              y2={lamp.socketTop + 20 + i * 22}
              stroke={COLORS.steelDark}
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

        {shellState ? null : switchNode}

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

        {shellState ? <FortScene geometry={geometry} state={shellState} lit={lit} /> : null}
        {shellState ? switchNode : null}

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
