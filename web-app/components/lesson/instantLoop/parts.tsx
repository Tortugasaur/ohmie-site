"use client";

// Shared Instant Loop v4 layers: the stage (SVG art with HTML controls laid over it in the same coordinate box), the
// animated electron cutaway, drift chevrons and callout boxes.

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type SVGProps } from "react";
import {
  DOT_R,
  PERP_MAX,
  WIRE_W,
  electronPoint,
  makeCircuit,
  inGap,
  nearestCarrier,
  type Circuit,
  type Pt,
} from "@/lib/lesson/instantLoop/path";
import { IL } from "@/lib/lesson/instantLoop/contract";

export const COLORS = {
  copper: "#E08A45",
  copperEdge: "#8A4B1F",
  // Ohmie blue electrons with a dark edge and white minus, as on Sheets A, B and C.
  electronFill: "#2EA8E6",
  electronEdge: "#0F172A",
  chevron: "#1677A8",
  ink: "#2F3440",
  inkSoft: "#5E646D",
  label: "#FFFFFF",
  labelEdge: "#D9D4C8",
  red: "#C62F25",
} as const;

/** Smallest on-screen size for any art label, in CSS px (Sheet B v4.4: at least 10 px, short heights included). */
export const MIN_LABEL_PX = 10.25;

/** Rendered CSS px per art unit for the enclosing Stage (1 until measured). */
const StageScaleContext = createContext(1);

/** Growth factor for a label drawn at `base` art units so it renders at least MIN_LABEL_PX (1 when already large). */
export function useLabelK(base: number): number {
  const scale = useContext(StageScaleContext);
  return Math.max(1, MIN_LABEL_PX / (scale * base));
}

/** Rendered CSS px per art unit of the enclosing Stage (art and control layer). */
export function useStageScale(): number {
  return useContext(StageScaleContext);
}

/** Font size in art units: `base`, or larger where the stage is drawn small (short viewports). */
export function useLabelSize(): (base: number) => number {
  const scale = useContext(StageScaleContext);
  return (base) => Math.max(base, MIN_LABEL_PX / scale);
}

/** An art text whose font grows on short viewports so it renders at least MIN_LABEL_PX. */
export function Label({ size, children, ...rest }: { size: number; children: ReactNode } & Omit<SVGProps<SVGTextElement>, "fontSize" | "children">) {
  const fs = useLabelSize();
  return (
    <text {...rest} fontSize={fs(size)}>
      {children}
    </text>
  );
}

/** A label group drawn around (0, 0) at its base size, grown about its centre when the stage is drawn small. */
export function Scaled({ x, y, base, children }: { x: number; y: number; base: number; children: ReactNode }) {
  const k = useLabelK(base);
  return <g transform={`translate(${x} ${y})${k > 1 ? ` scale(${k.toFixed(3)})` : ""}`}>{children}</g>;
}

/** The art box: SVG and its HTML control layer share one aspect-locked box, so overlays stay on their parts. */
export function Stage({
  width,
  height,
  label,
  children,
  overlay,
  className,
  style,
  inert = false,
}: {
  inert?: boolean;
  width: number;
  height: number;
  label: string;
  children: ReactNode;
  overlay?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      // Floor to 0.01 so rounding never leaves a label a fraction under the minimum.
      setScale(Math.floor(Math.min(r.width / width, r.height / height) * 100) / 100);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);
  return (
    <div className="il-stage-wrap" inert={inert || undefined}>
      <div ref={boxRef} className={`il-stage ${className ?? ""}`} data-scale={scale} style={{ ["--il-ar" as string]: `${width} / ${height}`, ["--il-arn" as string]: String(width / height), ...style }}>
        <svg className="il-art" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
          <StageScaleContext.Provider value={scale}>{children}</StageScaleContext.Provider>
        </svg>
        <StageScaleContext.Provider value={scale}>{overlay}</StageScaleContext.Provider>
      </div>
    </div>
  );
}

/** Position an HTML control over art coordinates (center point), as a share of the stage box. */
export function at(x: number, y: number, width: number, height: number, w: number, h: number): CSSProperties {
  return {
    left: `${(x / width) * 100}%`,
    top: `${(y / height) * 100}%`,
    width: `${(w / width) * 100}%`,
    height: `${(h / height) * 100}%`,
  };
}

export function useCircuit(polylines: Pt[][]): Circuit {
  const key = JSON.stringify(polylines);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => makeCircuit(polylines), [key]);
}

interface ElectronsProps {
  circuit: Circuit;
  spacing: number;
  /** 0..1 share of full current; 0 means random motion only. */
  drift: number;
  /** Arc length per second at full drift. */
  speed: number;
  paused: boolean;
  reduced: boolean;
  /** Global arc-length intervals where copper is missing (an open clip): no electron is drawn there. */
  gaps?: Array<[number, number]>;
  /** A ringed carrier whose start position is kept as a dashed ghost (Card 4 marker, Sheet C C8). */
  marker?: { s: number; ghost: boolean; resetKey: string; leaderFrom?: { x: number; top: number; h: number } } | null;
  /** Static random-motion ticks while paused or with reduced motion and no drift. */
  ticks?: boolean;
}

/** Reduced motion's static drift frame (Sheet C C8 panel 2): the whole sea sits this far along the wire from its start. */
export const REDUCED_DRIFT_SHIFT = 12;
const MARKER_R = DOT_R + 3.6;
/** Tick distance from the dot centre: past the copper edge (WIRE_W / 2 + 2) even with the dot's sideways motion. */
const TICK_OFFSET = WIRE_W / 2 + 2 + PERP_MAX + 2;

/**
 * The packed conduction electrons. Positions update in requestAnimationFrame through refs (no React render per
 * frame). Random motion always; drift adds a shared slow motion from − to + while current flows. Paused or reduced
 * motion freezes them; reduced motion also skips the loop entirely.
 *
 * The Card 4 marker rings one real carrier: at every new run (resetKey) the carrier nearest the marker point is picked
 * afresh, its start position is pinned as the dashed ghost, and the ring is drawn at that carrier's live position, its
 * random motion included. Reduced motion has no live motion, so while the ghost shows, the frame holds the whole sea
 * REDUCED_DRIFT_SHIFT along the wire (a small static drift) with the ghost at the start.
 */
export function Electrons({ circuit, spacing, drift, speed, paused, reduced, gaps = [], marker = null, ticks = false }: ElectronsProps) {
  const count = Math.max(1, Math.floor(circuit.total / spacing));
  const step = circuit.total / count;
  const refs = useRef<Array<SVGGElement | null>>([]);
  const markerRef = useRef<SVGGElement | null>(null);
  const ghostRef = useRef<SVGCircleElement | null>(null);
  const leaderRef = useRef<SVGPathElement | null>(null);
  const tickRefs = useRef<Array<SVGPathElement | null>>([]);
  const state = useRef({ offset: 0, time: 0, drift, gaps, markerK: -1, ghostPt: null as Pt | null, ghostOn: false });
  state.current.drift = drift;
  state.current.gaps = gaps;
  const ghostOn = Boolean(marker?.ghost);
  /** The marker callout grows on short viewports (Callout with a subline), so its leader leaves the grown box bottom. */
  const leaderK = useLabelK(11);
  /** No drift: the random-motion ticks (paused or reduced) mount, so the frame is placed again. */
  const still = drift === 0;
  const gapsKey = gaps.map(([a, b]) => `${a.toFixed(1)}:${b.toFixed(1)}`).join(",");

  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        a: 1.7 + ((i * 7919) % 13) / 10,
        b: 2.3 + ((i * 104729) % 17) / 10,
        pa: (i * 2.399) % (Math.PI * 2),
        pb: (i * 1.618) % (Math.PI * 2),
      })),
    [count],
  );

  // A fresh run (Card 4 entry or switch on): ring the carrier now nearest the marker point and re-pin its ghost.
  const markerS = marker ? marker.s : null;
  useLayoutEffect(() => {
    if (markerS === null) {
      state.current.markerK = -1;
      state.current.ghostPt = null;
      return;
    }
    state.current.markerK = nearestCarrier(circuit.total, count, state.current.offset, markerS);
    state.current.ghostPt = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marker?.resetKey, markerS, circuit.total, step, count]);

  useEffect(() => {
    state.current.ghostOn = ghostOn;
    const place = () => {
      const { offset, time, gaps: gapList, markerK } = state.current;
      const moving = !reduced;
      const shift = reduced && state.current.ghostOn ? REDUCED_DRIFT_SHIFT : 0;
      let ring: Pt | null = null;
      for (let i = 0; i < count; i += 1) {
        const seed = seeds[i];
        const s = i * step + offset + shift;
        const along = moving ? Math.sin(time * seed.a + seed.pa) * 3.2 : 0;
        const perp = moving ? Math.sin(time * seed.b + seed.pb) * PERP_MAX : 0;
        const pt = electronPoint(circuit, s, along, perp);
        if (i === markerK) {
          ring = pt;
          if (!state.current.ghostPt) state.current.ghostPt = shift ? electronPoint(circuit, s - shift, 0, 0) : { x: pt.x, y: pt.y };
        }
        const node = refs.current[i];
        if (!node) continue;
        const hidden = inGap(gapList, s + along, circuit.total);
        node.setAttribute("transform", `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})`);
        node.setAttribute("opacity", hidden ? "0" : "1");
        const tick = tickRefs.current[i];
        if (tick && tick.isConnected) {
          // Random-motion tick: along the wire, beside it on the outer side (right of travel), clear of the copper.
          const a = electronPoint(circuit, s - 1.5, 0, 0);
          const b = electronPoint(circuit, s + 1.5, 0, 0);
          const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          tick.setAttribute("transform", `rotate(${deg.toFixed(1)}) translate(0 ${TICK_OFFSET})`);
        }
      }
      if (ring && markerRef.current) markerRef.current.setAttribute("transform", `translate(${ring.x.toFixed(2)} ${ring.y.toFixed(2)})`);
      const ghost = state.current.ghostPt;
      if (ghost && ghostRef.current) {
        ghostRef.current.setAttribute("cx", ghost.x.toFixed(2));
        ghostRef.current.setAttribute("cy", ghost.y.toFixed(2));
      }
      const from = marker?.leaderFrom ? { x: marker.leaderFrom.x, y: marker.leaderFrom.top + marker.leaderFrom.h * leaderK } : null;
      if (ring && from && leaderRef.current) {
        const dx = ring.x - from.x;
        const dy = ring.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const end = { x: ring.x - (dx / len) * MARKER_R, y: ring.y - (dy / len) * MARKER_R };
        leaderRef.current.setAttribute("d", `M ${from.x} ${from.y} L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`);
      }
    };
    place();
    if (reduced || paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      state.current.time += dt;
      state.current.offset += state.current.drift * speed * dt;
      place();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [circuit, count, paused, reduced, seeds, speed, step, gapsKey, ghostOn, ticks, still, marker?.resetKey, markerS, marker?.leaderFrom?.x, marker?.leaderFrom?.top, marker?.leaderFrom?.h, leaderK]);

  return (
    <g className="il-electrons" aria-hidden="true">
      {marker && ghostOn ? (
        <circle ref={ghostRef} className="il-marker-ghost" r={MARKER_R} fill="none" stroke={COLORS.inkSoft} strokeWidth={1.6} strokeDasharray="3 2.5" />
      ) : null}
      {seeds.map((_, i) => (
        <g key={i} ref={(node) => { refs.current[i] = node; }}>
          <circle r={DOT_R} fill={COLORS.electronFill} stroke={COLORS.electronEdge} strokeWidth={1.7} />
          <line x1={-2.6} x2={2.6} y1={0} y2={0} stroke="#FFFFFF" strokeWidth={1.7} strokeLinecap="round" />
          {ticks && drift === 0 && i % 5 === 2 ? (
            <path ref={(node) => { tickRefs.current[i] = node; }} className="il-tick" d="M -7 0 L 7 0 M -7 0 l 3 -2.5 M -7 0 l 3 2.5 M 7 0 l -3 -2.5 M 7 0 l -3 2.5" stroke={COLORS.ink} strokeWidth={1.3} fill="none" />
          ) : null}
        </g>
      ))}
      {marker ? (
        <g ref={markerRef} className="il-marker-ring">
          <circle r={MARKER_R} fill="none" stroke={COLORS.ink} strokeWidth={2} />
        </g>
      ) : null}
      {marker?.leaderFrom ? <path ref={leaderRef} className="il-marker-leader" stroke={COLORS.inkSoft} strokeWidth={1.2} strokeDasharray="3 3" fill="none" /> : null}
    </g>
  );
}

/** Copper wire: dark edge, copper core, round joins (the containment rule needs round joins). */
export function Copper({ points, width = 18 }: { points: Pt[]; width?: number }) {
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  return (
    <g className="il-copper">
      <path d={d} fill="none" stroke={COLORS.copperEdge} strokeWidth={width + 4} strokeLinejoin="round" strokeLinecap="round" />
      <path d={d} fill="none" stroke={COLORS.copper} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
    </g>
  );
}

/** External electron drift chevrons (− to +), shown only while current flows. */
export function DriftChevron({ x, y, angle, tag = false, length = 34, double = true }: { x: number; y: number; angle: number; tag?: boolean; length?: number; double?: boolean }) {
  const k = useLabelK(11);
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} className="il-chevron" aria-hidden="true">
      <line x1={-length / 2} y1={0} x2={length / 2} y2={0} stroke={COLORS.chevron} strokeWidth={2} strokeLinecap="round" />
      <path d={`M ${length / 2 - 7} -5 L ${length / 2} 0 L ${length / 2 - 7} 5${double ? ` M ${length / 2 - 13} -5 L ${length / 2 - 6} 0 L ${length / 2 - 13} 5` : ""}`} fill="none" stroke={COLORS.chevron} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {tag ? (
        <g transform={`rotate(${-angle}) translate(${-length / 2 - 12 - 22 * k} 0) scale(${k.toFixed(3)})`}>
          <rect x={-22} y={-9} width={44} height={18} rx={9} fill="#FFFFFF" stroke={COLORS.chevron} strokeWidth={1.4} />
          <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={700} fill={COLORS.chevron}>
            {IL["l1.canvas.driftTag"]}
          </text>
        </g>
      ) : (
        <g transform={`rotate(${-angle})`}>
          <circle cx={0} cy={-14} r={0} />
        </g>
      )}
    </g>
  );
}

/** Small "e⁻" bubble beside a chevron (Sheet A Row 3). */
export function EBadge({ x, y }: { x: number; y: number }) {
  const k = useLabelK(10.5);
  return (
    <g transform={`translate(${x} ${y}) scale(${k.toFixed(3)})`} aria-hidden="true">
      <rect x={-11} y={-8} width={22} height={16} rx={8} fill="#FFFFFF" stroke={COLORS.chevron} strokeWidth={1.3} />
      <text x={0} y={4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COLORS.chevron}>
        e⁻
      </text>
    </g>
  );
}

/** A white callout box with a title, optional subline and a dotted leader to the part it names. */
export interface CalloutBox {
  x: number;
  y: number;
  w: number;
  sub?: boolean;
  to?: Pt;
  anchor?: "start" | "end";
  /** "side": a target beside the box takes its leader from the box's side midpoint instead of a bottom/top corner. */
  exit?: "edge" | "side";
}

/** Box and leader start of a Callout at a Stage scale. Short viewports grow the whole box with its text so every
 * line still renders at least MIN_LABEL_PX. */
export function calloutGeometry({ x, y, w, sub = false, to, anchor = "start", exit = "edge" }: CalloutBox, scale: number) {
  const k = Math.max(1, MIN_LABEL_PX / (scale * (sub ? 11 : 12.5)));
  const bw = w * k;
  const h = (sub ? 40 : 24) * k;
  const left = anchor === "end" ? x - bw : x;
  const beside = !!to && exit === "side" && (to.x < left || to.x > left + bw);
  const lead: Pt | null = to
    ? { x: to.x < left ? left : to.x > left + bw ? left + bw : to.x, y: beside ? y + h / 2 : to.y < y ? y : y + h }
    : null;
  return { k, left, bw, h, lead };
}

export function Callout({
  x,
  y,
  w,
  title,
  sub,
  to,
  tone = "plain",
  anchor = "start",
  exit = "edge",
}: {
  x: number;
  y: number;
  w: number;
  title: string;
  sub?: string;
  to?: Pt;
  /** "plus": Card 5 legend plus-side coding (Sheet C C6 amber box). */
  tone?: "plain" | "warn" | "danger" | "info" | "plus";
  anchor?: "start" | "end";
  exit?: "edge" | "side";
}) {
  const scale = useStageScale();
  const { k, left, bw, h, lead } = calloutGeometry({ x, y, w, sub: !!sub, to, anchor, exit }, scale);
  const stroke = tone === "danger" ? COLORS.red : tone === "warn" || tone === "plus" ? "#D99A1E" : tone === "info" ? "#1677A8" : COLORS.labelEdge;
  const titleFill = tone === "danger" ? COLORS.red : tone === "info" ? "#105A80" : COLORS.ink;
  return (
    <g className="il-callout" aria-hidden="true">
      {to && lead ? <path d={`M ${lead.x} ${lead.y} L ${to.x} ${to.y}`} stroke={COLORS.inkSoft} strokeWidth={1.2} strokeDasharray="3 3" fill="none" /> : null}
      <rect x={left} y={y} width={bw} height={h} rx={7} fill={tone === "plus" ? "#FFF4DA" : "#FFFFFF"} stroke={stroke} strokeWidth={tone === "plain" ? 1.2 : 1.6} />
      <text x={left + 9 * k} y={y + 16 * k} fontSize={12.5 * k} fontWeight={700} fill={titleFill}>
        {title}
      </text>
      {sub ? (
        <text x={left + 9 * k} y={y + 32 * k} fontSize={11 * k} fontWeight={500} fill={COLORS.inkSoft}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

/** Glass bulb with a two-pin socket (left contact to supply +, right contact to the switch side) and filament. */
export function Bulb({
  cx,
  cy,
  r,
  glow,
  heating = false,
  socket,
}: {
  cx: number;
  cy: number;
  r: number;
  /** 0..1 */
  glow: number;
  heating?: boolean;
  socket: { top: number; bottom: number; left: number; right: number };
}) {
  const lit = glow > 0;
  const filament = lit ? "#E86A10" : heating ? "#E0803A" : "#6B6B6B";
  const glass = lit ? "#FFE48A" : "#EEF2F5";
  return (
    <g className="il-bulb" aria-hidden="true">
      <circle cx={cx} cy={cy} r={r * (2.2 + glow * 1.4)} fill="url(#il-glow)" opacity={lit ? 0.35 + glow * 0.65 : 0} className="il-fade" />
      <circle cx={cx} cy={cy} r={r} fill={glass} stroke={lit ? "#D99A1E" : "#8E959C"} strokeWidth={2} className="il-fade-fill" />
      {lit ? <circle cx={cx} cy={cy} r={r * 0.82} fill="url(#il-core)" opacity={0.5 + glow * 0.5} /> : null}
      <path
        d={`M ${cx - r * 0.42} ${cy + r * 0.5} L ${cx - r * 0.42} ${cy - r * 0.05} L ${cx - r * 0.2} ${cy + r * 0.22} L ${cx} ${cy - r * 0.22} L ${cx + r * 0.2} ${cy + r * 0.22} L ${cx + r * 0.42} ${cy - r * 0.05} L ${cx + r * 0.42} ${cy + r * 0.5}`}
        fill="none"
        stroke={filament}
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      <rect x={socket.left} y={socket.top} width={socket.right - socket.left} height={socket.bottom - socket.top} rx={5} fill="#DCE7E1" stroke="#5F7A6C" strokeWidth={1.6} />
      <rect x={cx - 3} y={socket.top + 2} width={6} height={socket.bottom - socket.top - 4} fill="#F7F5EF" stroke="#A9B4AE" strokeWidth={0.8} />
      {/* Each contact runs the full socket height, into its copper run below. */}
      <rect x={socket.left + 4} y={socket.top + 2} width={7} height={socket.bottom - socket.top - 1} rx={2} fill="#D9A56A" stroke="#8A4B1F" strokeWidth={0.8} />
      <rect x={socket.right - 11} y={socket.top + 2} width={7} height={socket.bottom - socket.top - 1} rx={2} fill="#D9A56A" stroke="#8A4B1F" strokeWidth={0.8} />
      {/* Lead-in wires: each filament end down through the glass to its own contact (insulator between them). */}
      {[
        { fx: cx - r * 0.42, px: socket.left + 7.5 },
        { fx: cx + r * 0.42, px: socket.right - 7.5 },
      ].map(({ fx, px }) => (
        <path key={px} className="il-bulb-lead" d={`M ${fx} ${cy + r * 0.5} L ${fx} ${socket.top - 3} L ${px} ${socket.top + 4}`} fill="none" stroke="#4B5058" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {[socket.top + 7, socket.bottom - 7].flatMap((y) => [
        <circle key={`l${y}`} cx={socket.left + 7.5} cy={y} r={2.2} fill="#5A3A1A" />,
        <circle key={`r${y}`} cx={socket.right - 7.5} cy={y} r={2.2} fill="#5A3A1A" />,
      ])}
    </g>
  );
}

/** Shared gradients for glow. Rendered once per SVG. */
export function GlowDefs() {
  return (
    <defs>
      <radialGradient id="il-glow">
        <stop offset="0%" stopColor="#FFE07A" stopOpacity="0.95" />
        <stop offset="45%" stopColor="#FFD54A" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#FFD54A" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="il-core">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="60%" stopColor="#FFE07A" />
        <stop offset="100%" stopColor="#F6B532" />
      </radialGradient>
      <pattern id="il-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="#7D8899" />
        <line x1="0" y1="0" x2="0" y2="8" stroke="#A9B3C2" strokeWidth="3" />
      </pattern>
      <pattern id="il-grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E4DDCD" strokeWidth="1" />
      </pattern>
    </defs>
  );
}

/** Rocker on the lamp base (Sheet A spec 2): the pressed half is recessed (dark face, light glyph 8.25:1). */
/** `muted`: the raised face sits in an unlit room (Card 1 dark fort), so it reads dim rather than bright. */
export function Rocker({ x, y, scale, on, dim = false, muted = false }: { x: number; y: number; scale: number; on: boolean; dim?: boolean; muted?: boolean }) {
  const w = 54;
  const h = 28;
  // Muted face #A9A59D keeps the glyph at 5.9:1.
  const raised = muted ? { fill: "#A9A59D", glyph: "#2A2724" } : { fill: "#F3F1EC", glyph: "#2A2724" };
  const recessed = { fill: "#504B45", glyph: "#F8FAFC" };
  const left = on ? raised : recessed;
  const right = on ? recessed : raised;
  return (
    <g transform={`translate(${x - (w * scale) / 2} ${y - (h * scale) / 2}) scale(${scale})`} opacity={dim ? 0.55 : 1} aria-hidden="true">
      <rect x={-3} y={-3} width={w + 6} height={h + 6} rx={7} fill="#1F1D1B" />
      <rect x={0} y={0} width={w / 2} height={h} rx={4} fill={left.fill} />
      <rect x={w / 2} y={0} width={w / 2} height={h} rx={4} fill={right.fill} />
      <rect x={on ? 2 : w / 2 + 2} y={1.5} width={w / 2 - 4} height={2.5} rx={1.2} fill="#FFFFFF" opacity={muted ? 0.3 : 0.7} />
      <circle cx={w / 4} cy={h / 2} r={5.6} fill="none" stroke={left.glyph} strokeWidth={2.2} />
      <line x1={(3 * w) / 4} y1={h / 2 - 6.5} x2={(3 * w) / 4} y2={h / 2 + 6.5} stroke={right.glyph} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

/**
 * Card 4 strip mini-diagram (Sheet B v4.4 Row 2): step 1 dark bulb with random motion, step 2 dark bulb with local
 * drift, step 3 heated filament then glow with drift. Decorative; the step title and body carry the meaning.
 */
export function StripGlyph({ step }: { step: 1 | 2 | 3 }) {
  const bulb = (x: number, tone: "dark" | "hot" | "lit") => (
    <g transform={`translate(${x} 8)`}>
      <circle r={6} fill={tone === "lit" ? "#FFD54A" : tone === "hot" ? "#FBD3B0" : "#E4E1DA"} stroke={tone === "dark" ? "#6E685F" : "#C2410C"} strokeWidth={1.4} />
      <path d="M -3 2 L -1.5 -2 L 0 1 L 1.5 -2 L 3 2" fill="none" stroke={tone === "dark" ? "#6E685F" : "#C2410C"} strokeWidth={1.2} strokeLinejoin="round" />
    </g>
  );
  const dot = (x: number) => <circle cx={x} cy={8} r={3.6} fill={COLORS.electronFill} stroke={COLORS.electronEdge} strokeWidth={1.2} />;
  const chevrons = (x: number) => (
    <path d={`M ${x} 4.5 L ${x + 3.5} 8 L ${x} 11.5 M ${x + 5} 4.5 L ${x + 8.5} 8 L ${x + 5} 11.5`} fill="none" stroke="#1677A8" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
  );
  return (
    <svg className="il-strip-glyph" viewBox="0 0 56 16" width={56} height={16} aria-hidden="true" focusable="false">
      {step === 1 ? (
        <>
          {bulb(7, "dark")}
          <path d="M 18 8 H 29 M 20.5 5.5 L 18 8 L 20.5 10.5 M 26.5 5.5 L 29 8 L 26.5 10.5" fill="none" stroke="#3C4450" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
          {dot(38)}
          {dot(48)}
        </>
      ) : step === 2 ? (
        <>
          {bulb(7, "dark")}
          {dot(22)}
          {chevrons(30)}
        </>
      ) : (
        <>
          {bulb(7, "hot")}
          <path d="M 16 8 H 22 M 19.5 5.5 L 22 8 L 19.5 10.5" fill="none" stroke="#C2410C" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
          {bulb(31, "lit")}
          {chevrons(42)}
        </>
      )}
    </svg>
  );
}
