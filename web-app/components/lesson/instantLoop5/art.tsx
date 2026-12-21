"use client";

// Instant Loop five screens: shared art layers. The stage is SVG art with real HTML controls laid over it in the same
// aspect-locked box. Parts carried from the approved masters (Sheet A v4.2): the rocker, the two-pin bulb in its split
// socket, the paired AA holder and callout boxes. No electrons, meters or supply plate exist anywhere in this lesson.

import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type SVGProps } from "react";
import { IL5 } from "@/lib/lesson/instantLoop5/contract";
import {
  CLIP_GAP,
  MIN_LABEL_PX,
  calloutGeometry,
  jawTransform,
  polylineD,
  polylineLength,
  splitWire,
  type Box,
  type ClipPoint,
  type JawPose,
  type Pt,
} from "@/lib/lesson/instantLoop5/geometry";

export const COLORS = {
  copper: "#C87D4B",
  copperEdge: "#9A5A2E",
  plusJacket: "#E8902E",
  plusEdge: "#8A4B1F",
  minusJacket: "#4A4F57",
  minusEdge: "#22262C",
  ink: "#2F3440",
  inkSoft: "#5E646D",
  labelEdge: "#D9D4C8",
  trace: "#12658C",
  target: "#2EA8E6",
} as const;

const StageScaleContext = createContext(1);

/** Rendered CSS px per art unit of the enclosing Stage (1 until measured). */
export function useStageScale(): number {
  return useContext(StageScaleContext);
}

/** Growth factor for a label drawn at `base` art units so it renders at least MIN_LABEL_PX. */
export function useLabelK(base: number): number {
  const scale = useContext(StageScaleContext);
  return Math.max(1, MIN_LABEL_PX / (scale * base));
}

/** An art text whose font grows where the stage is drawn small. */
export function Label({ size, children, ...rest }: { size: number; children: ReactNode } & Omit<SVGProps<SVGTextElement>, "fontSize" | "children">) {
  const scale = useContext(StageScaleContext);
  return (
    <text {...rest} fontSize={Math.max(size, MIN_LABEL_PX / scale)}>
      {children}
    </text>
  );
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
  onPress,
}: {
  width: number;
  height: number;
  label: string;
  children: ReactNode;
  overlay?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** A pressed pointer (mouse button down, finger or pen) on the stage, in art units, for every down and move. */
  onPress?: (point: Pt, phase: "down" | "move" | "up") => void;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const activePointer = useRef<number | null>(null);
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
  const press = (phase: "down" | "move" | "up") => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onPress) return;
    // One pointer at a time, and only while it is pressed: the press starts with a primary-button or contact down on
    // the stage, moves count only from that same pointer with its primary button or contact still down (so a
    // hovering pen or mouse, or a second finger, traces nothing), and its up, cancel or leave ends it.
    if (phase === "down") {
      if (!event.isPrimary || event.button !== 0) return;
      activePointer.current = event.pointerId;
    } else {
      if (activePointer.current !== event.pointerId) return;
      if (phase === "up" || (event.buttons & 1) === 0) {
        activePointer.current = null;
        if (phase === "move") {
          onPress({ x: 0, y: 0 }, "up");
          return;
        }
      }
    }
    const r = event.currentTarget.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    onPress({ x: ((event.clientX - r.left) / r.width) * width, y: ((event.clientY - r.top) / r.height) * height }, phase);
  };
  return (
    <div className="il-stage-wrap">
      <div
        ref={boxRef}
        className={`il-stage ${className ?? ""}`}
        data-scale={scale}
        data-drag={onPress ? "true" : undefined}
        onPointerDown={onPress ? press("down") : undefined}
        onPointerMove={onPress ? press("move") : undefined}
        onPointerUp={onPress ? press("up") : undefined}
        onPointerCancel={onPress ? press("up") : undefined}
        onPointerLeave={onPress ? press("up") : undefined}
        style={{ ["--il-ar" as string]: `${width} / ${height}`, ["--il-arn" as string]: String(width / height), ...style }}>
        <svg className="il-art" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
          <StageScaleContext.Provider value={scale}>{children}</StageScaleContext.Provider>
        </svg>
        <StageScaleContext.Provider value={scale}>{overlay}</StageScaleContext.Provider>
      </div>
    </div>
  );
}

/** Position an HTML control over art coordinates (centre point), as a share of the stage box. */
export function at(x: number, y: number, width: number, height: number, w: number, h: number): CSSProperties {
  return { left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%`, width: `${(w / width) * 100}%`, height: `${(h / height) * 100}%` };
}

// ── Labels ────────────────────────────────────────────────────────────────────

/** A white label box with a title, optional subline and a dotted leader to the part it names. */
export function Callout({ x, y, w, title, sub, to, anchor = "start" }: { x: number; y: number; w: number; title: string; sub?: string | boolean; to?: Pt; anchor?: "start" | "end" }) {
  const scale = useStageScale();
  const { k, left, bw, h, lead } = calloutGeometry({ x, y, w, sub: !!sub, to, anchor }, scale);
  return (
    <g className="il-callout" aria-hidden="true">
      {to && lead ? <path d={`M ${lead.x} ${lead.y} L ${to.x} ${to.y}`} stroke={COLORS.inkSoft} strokeWidth={1.2} strokeDasharray="3 3" fill="none" /> : null}
      <rect x={left} y={y} width={bw} height={h} rx={7} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.2} />
      <text x={left + 9 * k} y={y + 16 * k} fontSize={12.5 * k} fontWeight={700} fill={COLORS.ink}>
        {title}
      </text>
      {typeof sub === "string" ? (
        <text x={left + 9 * k} y={y + 32 * k} fontSize={11 * k} fontWeight={500} fill={COLORS.inkSoft}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

// ── Parts ─────────────────────────────────────────────────────────────────────

/** Shared glow gradients. Rendered once per SVG. */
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
    </defs>
  );
}

/** Glass bulb in a split two-pin socket: left pad to the plus-side wire, right pad to the minus-side wire, a ceramic
 * divider between them. Lit adds crisp rays and a bright filament, so lit and dark never rest on a gradient alone. */
export function Bulb({ cx, cy, r, lit, socket }: { cx: number; cy: number; r: number; lit: boolean; socket: { top: number; bottom: number; left: number; right: number } }) {
  return (
    <g className="il-bulb" aria-hidden="true" data-lit={lit ? "true" : "false"}>
      <circle cx={cx} cy={cy} r={r * 3.2} fill="url(#il-glow)" opacity={lit ? 1 : 0} className="il-fade il5-halo" />
      {lit
        ? [-150, -120, -90, -60, -30].map((deg) => {
            const a = (deg * Math.PI) / 180;
            return <line key={deg} className="il5-ray" x1={cx + Math.cos(a) * (r + 6)} y1={cy + Math.sin(a) * (r + 6)} x2={cx + Math.cos(a) * (r + 15)} y2={cy + Math.sin(a) * (r + 15)} stroke="#B86E00" strokeWidth={2.6} strokeLinecap="round" />;
          })
        : null}
      <circle cx={cx} cy={cy} r={r} fill={lit ? "#FFE48A" : "#EEF2F5"} stroke={lit ? "#B86E00" : "#6E757D"} strokeWidth={2} className="il-fade-fill il5-glass" />
      {lit ? <circle cx={cx} cy={cy} r={r * 0.82} fill="url(#il-core)" /> : null}
      <path
        className="il5-filament"
        d={`M ${cx - r * 0.42} ${cy + r * 0.5} L ${cx - r * 0.42} ${cy - r * 0.05} L ${cx - r * 0.2} ${cy + r * 0.22} L ${cx} ${cy - r * 0.22} L ${cx + r * 0.2} ${cy + r * 0.22} L ${cx + r * 0.42} ${cy - r * 0.05} L ${cx + r * 0.42} ${cy + r * 0.5}`}
        fill="none"
        stroke={lit ? "#D9480F" : "#5B6068"}
        strokeWidth={lit ? 3.4 : 2.6}
        strokeLinejoin="round"
      />
      <rect x={socket.left} y={socket.top} width={socket.right - socket.left} height={socket.bottom - socket.top} rx={5} fill="#DCE7E1" stroke="#5F7A6C" strokeWidth={1.6} />
      <rect x={cx - 3} y={socket.top + 1} width={6} height={socket.bottom - socket.top - 2} fill="#F7F5EF" stroke="#8C9892" strokeWidth={0.9} />
      <rect x={socket.left + 4} y={socket.top + 2} width={7} height={socket.bottom - socket.top - 1} rx={2} fill="#D9A56A" stroke={COLORS.copperEdge} strokeWidth={0.8} />
      <rect x={socket.right - 11} y={socket.top + 2} width={7} height={socket.bottom - socket.top - 1} rx={2} fill="#D9A56A" stroke={COLORS.copperEdge} strokeWidth={0.8} />
      {[
        { fx: cx - r * 0.42, px: socket.left + 7.5 },
        { fx: cx + r * 0.42, px: socket.right - 7.5 },
      ].map(({ fx, px }) => (
        <path key={px} d={`M ${fx} ${cy + r * 0.5} L ${fx} ${socket.top - 3} L ${px} ${socket.top + 4}`} fill="none" stroke="#4B5058" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </g>
  );
}

/** Rocker on the lamp base (Sheet A): the pressed half is recessed (dark face, light glyph). `muted`: the raised face
 * sits in an unlit room, so it reads dim rather than bright. */
export function Rocker({ x, y, scale, on, dim = false, muted = false }: { x: number; y: number; scale: number; on: boolean; dim?: boolean; muted?: boolean }) {
  const w = 54;
  const h = 28;
  const raised = muted ? { fill: "#A9A59D", glyph: "#2A2724" } : { fill: "#F3F1EC", glyph: "#2A2724" };
  const recessed = { fill: "#57524B", glyph: "#F8FAFC" };
  const left = on ? raised : recessed;
  const right = on ? recessed : raised;
  return (
    <g transform={`translate(${x - (w * scale) / 2} ${y - (h * scale) / 2}) scale(${scale})`} opacity={dim ? 0.55 : 1} aria-hidden="true" className="il5-rocker">
      <rect x={-3} y={-3} width={w + 6} height={h + 6} rx={7} fill="#1F1D1B" />
      <rect x={0} y={0} width={w / 2} height={h} rx={4} fill={left.fill} />
      <rect x={w / 2} y={0} width={w / 2} height={h} rx={4} fill={right.fill} />
      <rect x={on ? 2 : w / 2 + 2} y={1.5} width={w / 2 - 4} height={2.5} rx={1.2} fill="#FFFFFF" opacity={muted ? 0.3 : 0.7} />
      <circle cx={w / 4} cy={h / 2} r={5.6} fill="none" stroke={left.glyph} strokeWidth={2.2} />
      <line x1={(3 * w) / 4} y1={h / 2 - 6.5} x2={(3 * w) / 4} y2={h / 2 + 6.5} stroke={right.glyph} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

function Cell({ x, y, plusLeft }: { x: number; y: number; plusLeft: boolean }) {
  const w = 112;
  const h = 28;
  const capW = 26;
  const capX = plusLeft ? x : x + w - capW;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={5} fill="#1F2A44" stroke="#0F1626" strokeWidth={1.5} />
      <rect x={capX} y={y} width={capW} height={h} rx={4} fill="#E8902E" stroke="#8A4B1F" strokeWidth={1.2} />
      <rect x={plusLeft ? x - 6 : x + w} y={y + 9} width={6} height={10} rx={2} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <Label x={capX + capW / 2} y={y + 19} textAnchor="middle" size={15} fontWeight={800} fill="#2A1A08">
        {IL5["il5.canvas.symbolPlus"]}
      </Label>
      <Label x={plusLeft ? x + w - 10 : x + 10} y={y + 19} textAnchor="middle" size={15} fontWeight={800} fill="#FFFFFF">
        {IL5["il5.canvas.symbolMinus"]}
      </Label>
      <Label x={plusLeft ? x + capW + (w - capW - 18) / 2 : x + 18 + (w - capW - 18) / 2} y={y + 18} textAnchor="middle" size={10.5} fontWeight={700} fill="#FFFFFF">
        {IL5["il5.canvas.cellLabel"]}
      </Label>
    </g>
  );
}

/** A three-turn coil spring from x to x + amp, touching a cell's − end. */
function Spring({ x, y, amp = 10 }: { x: number; y: number; amp?: number }) {
  const d = `M ${x} ${y - 8} ${Array.from({ length: 6 }, (_, i) => `L ${x + (i % 2 === 0 ? amp : 0)} ${y - 8 + (i + 1) * 2.7}`).join(" ")}`;
  return <path d={d} fill="none" stroke="#8C939C" strokeWidth={2} />;
}

/**
 * The paired AA holder, the same in the lamp base and on the unfolded loop: two cells in series with opposite
 * orientations and a flat brass bridge on the left (top cell − to bottom cell +). `tx` is the x of both right-hand
 * terminals: + on the top row (y = topY), − on the bottom row (y = topY + gap).
 */
export function AAHolder({ tx, topY, gap, lip }: { tx: number; topY: number; gap: number; lip: number }) {
  const cx = tx - 118;
  const bottomY = topY + gap;
  return (
    <g aria-hidden="true" className="il5-holder">
      <rect x={tx - 150} y={topY - 32} width={150 + lip} height={gap + 62} rx={10} fill="#F6F3EC" stroke="#8C8577" strokeWidth={1.6} />
      <Cell x={cx} y={topY - 14} plusLeft={false} />
      <Cell x={cx} y={bottomY - 14} plusLeft />
      <Spring x={cx - 10} y={topY} />
      <Spring x={cx + 112} y={bottomY} />
      <rect x={tx - 6} y={topY - 10} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <rect x={cx - 12} y={bottomY - 10} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <path d={`M ${cx - 8} ${topY - 8} L ${cx - 24} ${topY - 8} L ${cx - 24} ${bottomY} L ${cx - 10} ${bottomY}`} fill="none" stroke="#C99A1E" strokeWidth={5} strokeLinejoin="round" />
    </g>
  );
}

// ── Wires and clips ───────────────────────────────────────────────────────────

const TIP = 12;

/** One run of jacketed wire: amber on the plus side, slate on the minus side, bare copper showing at both ends. */
function WireRun({ points, side, tipStart = TIP, tipEnd = TIP }: { points: Pt[]; side: "plus" | "minus"; tipStart?: number; tipEnd?: number }) {
  const d = polylineD(points);
  const length = polylineLength(points);
  const jacket = Math.max(0, length - tipStart - tipEnd);
  const dash = `0 ${tipStart} ${jacket} ${tipEnd + 1}`;
  return (
    <g className="il5-wire" data-side={side}>
      <path d={d} fill="none" stroke={COLORS.copperEdge} strokeWidth={12} strokeLinejoin="round" strokeLinecap="butt" />
      <path d={d} fill="none" stroke={COLORS.copper} strokeWidth={8.5} strokeLinejoin="round" strokeLinecap="butt" />
      <path d={d} fill="none" stroke={side === "plus" ? COLORS.plusEdge : COLORS.minusEdge} strokeWidth={16} strokeLinejoin="round" strokeLinecap="butt" strokeDasharray={dash} />
      <path d={d} fill="none" stroke={side === "plus" ? COLORS.plusJacket : COLORS.minusJacket} strokeWidth={12.5} strokeLinejoin="round" strokeLinecap="butt" strokeDasharray={dash} />
    </g>
  );
}

/**
 * A wire with its clips. Each clip cuts the wire where it sits: closed, the bare ends meet under the clip body; open,
 * a true air gap is left (no ghost wire across it) between two bare copper ends. Nothing coloured marks the gap: an
 * open clip is told apart only by that gap and its lifted jaws.
 */
export function Wire({ points, side, clips = [] }: { points: Pt[]; side: "plus" | "minus"; clips?: Array<{ point: ClipPoint; open: boolean }> }) {
  let runs: Pt[][] = [points];
  for (const clip of clips) {
    const index = runs.findIndex((run) => {
      try {
        splitWire(run, clip.point, 0);
        return true;
      } catch {
        return false;
      }
    });
    if (index < 0) continue;
    const [a, b] = splitWire(runs[index], clip.point, clip.open ? CLIP_GAP : 0);
    runs = [...runs.slice(0, index), a, b, ...runs.slice(index + 1)];
  }
  return (
    <g aria-hidden="true">
      {runs.map((run, i) => (
        <WireRun key={i} points={run} side={side} />
      ))}
    </g>
  );
}

const CLIP_STYLE = {
  plus: { body: COLORS.plusJacket, edge: COLORS.plusEdge, boot: "#B4561B" },
  minus: { body: COLORS.minusJacket, edge: COLORS.minusEdge, boot: "#2F3440" },
} as const;

/** The clip itself, drawn above the wires. Every clip looks the same whether or not it is the loose one: an open clip
 * differs only by its lifted jaws and the gap under it. */
export function ClipArt({ id, point, side, open, pose, dim }: { id: string; point: ClipPoint; side: "plus" | "minus"; open: boolean; pose: JawPose; dim: boolean }) {
  const style = CLIP_STYLE[side];
  return (
    <g transform={`translate(${point.x} ${point.y}) rotate(${point.vertical ? 90 : 0})`} opacity={dim ? 0.62 : 1} aria-hidden="true" className="il-clip" data-clip={id} data-side={side} data-open={open || undefined}>
      {open ? (
        <g transform={jawTransform(pose)}>
          <path d="M -16 -5 L 8 -5 L 16 -11 M 8 5 L 16 11 M -16 5 L 8 5" fill="none" stroke="#3C4450" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          <rect x={-26} y={-6} width={14} height={12} rx={3} fill={style.body} stroke={style.edge} strokeWidth={1.6} />
        </g>
      ) : (
        <>
          <rect x={-16} y={-8} width={26} height={16} rx={4} fill={style.body} stroke={style.edge} strokeWidth={1.4} />
          <path d="M 10 -8 L 16 -3 L 10 -1 M 10 8 L 16 3 L 10 1" fill="#B8BEC6" stroke="#22262C" strokeWidth={1} />
          <rect x={-24} y={-5} width={9} height={10} rx={2} fill={style.boot} stroke={style.edge} strokeWidth={1} />
        </>
      )}
    </g>
  );
}

/**
 * One clip control: a real switch button on the clip's spot (the gap), one Tab stop and one name. When the clip is
 * open, a child area over the raised jaw takes clicks for the same button.
 */
export function ClipHit({
  id,
  point,
  label,
  on,
  locked,
  inert = false,
  jaw,
  stageW,
  stageH,
  onToggle,
}: {
  id: string;
  point: ClipPoint;
  label: string;
  on: boolean;
  locked: boolean;
  /** Out of the Tab order (a finished bench that takes no more input). */
  inert?: boolean;
  /** Art-space box of the raised jaw (open clips only). */
  jaw: Box | null;
  stageW: number;
  stageH: number;
  onToggle: () => void;
}) {
  const scale = useStageScale();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-disabled={locked || undefined}
      tabIndex={inert ? -1 : undefined}
      className="il-hit il-hit-clip"
      data-open={!on || undefined}
      data-clip={id}
      style={at(point.x, point.y, stageW, stageH, 44, 44)}
      onClick={() => {
        if (!locked) onToggle();
      }}
    >
      {jaw && !on ? (
        <span
          className="il-hit-jaw"
          aria-hidden="true"
          style={{
            left: `calc(50% + ${((jaw.left - point.x) * scale).toFixed(2)}px)`,
            top: `calc(50% + ${((jaw.top - point.y) * scale).toFixed(2)}px)`,
            width: `${((jaw.right - jaw.left) * scale).toFixed(2)}px`,
            height: `${((jaw.bottom - jaw.top) * scale).toFixed(2)}px`,
          }}
        />
      ) : null}
    </button>
  );
}
