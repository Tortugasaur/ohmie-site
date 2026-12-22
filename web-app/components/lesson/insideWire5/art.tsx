"use client";

// Inside the Wire five screens: the lesson's own art. Bare copper and plastic jacket differ by shape first (a thick
// matte jacket stepping down at a square collar to a narrow grooved copper tip) and by colour second, so the difference
// survives forced colours and greyscale. No voltage markings, meters, numbers or schematic symbols anywhere: the cell
// holder and the cover probe's own cell show AA, + and minus only.

import { L2 } from "@/lib/lesson/insideWire5/contract";
import { BENCH, CUTAWAY, GAP, PROBE, type Box, type Pt } from "@/lib/lesson/insideWire5/geometry";
import type { CableKind, ClipId, ClipPos, Layer, SampleId } from "@/lib/lesson/insideWire5/lesson";
import { COLORS, Label } from "@/components/lesson/instantLoop5/art";
import { FortArt } from "@/components/lesson/instantLoop5/FortScene";

export const INK = "#3C3C3C";
const SLATE = COLORS.minusJacket;
const SLATE_EDGE = COLORS.minusEdge;
const PALE = "#EFE8D6";
const PALE_EDGE = "#A89F8A";
const HONEY = "#FFC94D";
const HONEY_EDGE = "#8A5A00";

/** What a cable looks like, in neutral words for the DOM: never a verdict. */
export const SHAPE: Record<CableKind, string> = { valid: "tips", unstrippedLeft: "covered-left", unstrippedRight: "covered-right", bare: "strand", nonmetal: "pale-tips" };

// ── Cells ─────────────────────────────────────────────────────────────────────

function Cell({ x, y, w, h, plusLeft, size }: { x: number; y: number; w: number; h: number; plusLeft: boolean; size: number }) {
  const capW = Math.round(w * 0.23);
  const capX = plusLeft ? x : x + w - capW;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={5} fill="#1F2A44" stroke="#0F1626" strokeWidth={1.5} />
      <rect x={capX} y={y} width={capW} height={h} rx={4} fill="#E8902E" stroke="#8A4B1F" strokeWidth={1.2} />
      <rect x={plusLeft ? x - 5 : x + w} y={y + h / 2 - 5} width={5} height={10} rx={2} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <Label x={capX + capW / 2} y={y + h / 2 + size * 0.36} textAnchor="middle" size={size} fontWeight={800} fill="#2A1A08" data-cell-text="plus">
        {L2["l2.canvas.symbolPlus"]}
      </Label>
      <Label x={plusLeft ? x + w - 10 : x + 10} y={y + h / 2 + size * 0.36} textAnchor="middle" size={size} fontWeight={800} fill="#FFFFFF" data-cell-text="minus">
        {L2["l2.canvas.symbolMinus"]}
      </Label>
      <Label x={plusLeft ? x + capW + (w - capW - 18) / 2 : x + 18 + (w - capW - 18) / 2} y={y + h / 2 + size * 0.3} textAnchor="middle" size={size * 0.74} fontWeight={700} fill="#FFFFFF" data-cell-text="glyph">
        {L2["l2.canvas.cellGlyph"]}
      </Label>
    </g>
  );
}

function Spring({ x, y, amp = 10 }: { x: number; y: number; amp?: number }) {
  const d = `M ${x} ${y - 8} ${Array.from({ length: 6 }, (_, i) => `L ${x + (i % 2 === 0 ? amp : 0)} ${y - 8 + (i + 1) * 2.7}`).join(" ")}`;
  return <path d={d} fill="none" stroke="#8C939C" strokeWidth={2} />;
}

/** The paired AA holder from Instant Loop with no rating on it: two cells in series, springs, a flat brass bridge. */
export function Holder() {
  const { tx, topY, gap } = BENCH.holder;
  const cx = tx - 118;
  const bottomY = topY + gap;
  return (
    <g aria-hidden="true" className="iw5-holder">
      <rect x={tx - 150} y={topY - 30} width={156} height={gap + 60} rx={10} fill="#F6F3EC" stroke="#8C8577" strokeWidth={1.6} />
      <Cell x={cx} y={topY - 14} w={112} h={28} plusLeft={false} size={15} />
      <Cell x={cx} y={bottomY - 14} w={112} h={28} plusLeft size={15} />
      <Spring x={cx - 10} y={topY} />
      <Spring x={cx + 112} y={bottomY} />
      <rect x={tx - 6} y={topY - 10} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <rect x={cx - 12} y={bottomY - 10} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <path d={`M ${cx - 8} ${topY - 8} L ${cx - 24} ${topY - 8} L ${cx - 24} ${bottomY} L ${cx - 10} ${bottomY}`} fill="none" stroke="#C99A1E" strokeWidth={5} strokeLinejoin="round" />
    </g>
  );
}

// ── The step-down wire family ─────────────────────────────────────────────────

/** A lengthwise path from xa to xb at height y, bowing up by `bow` in the middle third. */
function runPath(xa: number, xb: number, x0: number, x1: number, y: number, bow: number): string {
  if (bow === 0) return `M ${xa} ${y} L ${xb} ${y}`;
  const mid = (x0 + x1) / 2;
  const half = (x1 - x0) * 0.16;
  return `M ${xa} ${y} L ${mid - half} ${y} Q ${mid} ${y - 2 * bow} ${mid + half} ${y} L ${xb} ${y}`;
}

/** Height of the cable's centre line above `y` at x, for the same bow as runPath. */
export function bowAt(x: number, x0: number, x1: number, bow: number): number {
  if (bow === 0) return 0;
  const mid = (x0 + x1) / 2;
  const half = (x1 - x0) * 0.16;
  const t = (x - (mid - half)) / (2 * half);
  return t <= 0 || t >= 1 ? 0 : 4 * bow * t * (1 - t);
}

/**
 * One cable of the family, drawn from x0 to x1: insulated copper with two bare tips, a tip still covered on the left
 * or right, a bare strand with no jacket, or an insulated cable with pale, dull tips. The same drawing serves the
 * gap, the rack and the close-up at any size.
 */
export function ExtWire({ kind, x0, x1, y, tip = GAP.tip, jacket = GAP.jacket, core = GAP.core, bow = 0 }: { kind: CableKind; x0: number; x1: number; y: number; tip?: number; jacket?: number; core?: number; bow?: number }) {
  const copper = kind !== "nonmetal";
  const hasJacket = kind !== "bare";
  const ja = kind === "unstrippedLeft" ? x0 : x0 + tip;
  const jb = kind === "unstrippedRight" ? x1 : x1 - tip;
  const full = runPath(x0, x1, x0, x1, y, bow);
  const collar = (x: number) => <rect key={x} x={x - 2.5} y={y - jacket / 2 - 2.5} width={5} height={jacket + 5} fill="#33373E" stroke={SLATE_EDGE} strokeWidth={1.2} className="iw5-collar iw5-edge" />;
  return (
    <g className="iw5-extwire" data-shape={SHAPE[kind]} aria-hidden="true">
      <path d={full} fill="none" stroke={copper ? COLORS.copperEdge : PALE_EDGE} strokeWidth={core + 2.4} strokeLinecap="butt" />
      <path d={full} fill="none" stroke={copper ? COLORS.copper : PALE} strokeWidth={core} strokeLinecap="butt" />
      {/* Strand grooves: bare copper is hatched, so it never rests on colour alone. */}
      {copper ? <path d={full} fill="none" stroke="#6B3A18" strokeWidth={core} strokeDasharray="1.4 4.2" strokeLinecap="butt" opacity={0.6} className="iw5-grooves" /> : null}
      {hasJacket ? (
        <>
          <path d={runPath(ja, jb, x0, x1, y, bow)} fill="none" stroke={INK} strokeWidth={jacket + 4} strokeLinecap="butt" className="iw5-edge" />
          <path d={runPath(ja + (ja === x0 ? 2 : 0), jb - (jb === x1 ? 2 : 0), x0, x1, y, bow)} fill="none" stroke={SLATE} strokeWidth={jacket} strokeLinecap="butt" className="iw5-jacket" />
          {[ja, jb].filter((x) => x !== x0 && x !== x1).map(collar)}
        </>
      ) : null}
    </g>
  );
}

// ── Clips ─────────────────────────────────────────────────────────────────────

/** An alligator clip seen from above, biting the wire from below: nose over the wire, slate grip under it. An open
 * clip rests off the wire with its jaws spread. Both clips look the same wherever they sit. */
export function ClipPart({ clip, point, pos }: { clip: ClipId; point: Pt; pos: ClipPos }) {
  const open = pos === "open";
  return (
    <g transform={`translate(${point.x} ${point.y})`} className="iw5-clip" data-clip={clip} data-pos={pos} aria-hidden="true">
      {open ? (
        <path d="M -6 16 L -12 -8 M 6 16 L 12 -8" fill="none" stroke="#3C4450" strokeWidth={3.4} strokeLinecap="round" className="iw5-edge" />
      ) : (
        <>
          <path d="M -7 16 L -5 -7 Q 0 -12 5 -7 L 7 16 Z" fill="#C9CED6" stroke="#22262C" strokeWidth={1.4} strokeLinejoin="round" />
          <path d="M -5.6 -3 l 3 1.6 M -6 2 l 3 1.6 M 5.6 -3 l -3 1.6 M 6 2 l -3 1.6" fill="none" stroke="#22262C" strokeWidth={1} />
        </>
      )}
      <circle cx={0} cy={12} r={2} fill="#22262C" />
      <rect x={-9} y={15} width={18} height={23} rx={4} fill={SLATE} stroke={SLATE_EDGE} strokeWidth={1.4} className="iw5-edge" />
      <rect x={-5} y={37} width={10} height={8} rx={2} fill="#2F3440" stroke={SLATE_EDGE} strokeWidth={1} className="iw5-edge" />
    </g>
  );
}

/** The clip's flexible lead from the fixed return wire. */
export function Lead({ anchor, point }: { anchor: Pt; point: Pt }) {
  const dir = anchor.x < point.x ? 1 : -1;
  const d = `M ${anchor.x} ${anchor.y} C ${anchor.x + dir * 34} ${anchor.y}, ${point.x} ${point.y + 74}, ${point.x} ${point.y + 44}`;
  return (
    <g aria-hidden="true" className="iw5-lead">
      <path d={d} fill="none" stroke={SLATE_EDGE} strokeWidth={9} strokeLinecap="round" className="iw5-edge" />
      <path d={d} fill="none" stroke={SLATE} strokeWidth={6} strokeLinecap="round" />
    </g>
  );
}

// ── Lamps ─────────────────────────────────────────────────────────────────────

/** A small indicator: honey fill and six dark-edged rays when lit, a plain outline when dark. */
export function MiniLamp({ cx, cy, r, lit }: { cx: number; cy: number; r: number; lit: boolean }) {
  return (
    <g className="iw5-minilamp" data-lit={lit ? "true" : "false"}>
      {lit
        ? [0, 60, 120, 180, 240, 300].map((deg) => {
            const a = ((deg + 30) * Math.PI) / 180;
            return <line key={deg} className="iw5-ray" x1={cx + Math.cos(a) * (r + 2.5)} y1={cy + Math.sin(a) * (r + 2.5)} x2={cx + Math.cos(a) * (r + 6.5)} y2={cy + Math.sin(a) * (r + 6.5)} stroke={HONEY_EDGE} strokeWidth={2.2} strokeLinecap="round" />;
          })
        : null}
      <circle cx={cx} cy={cy} r={r} fill={lit ? HONEY : "#EEF2F5"} stroke={lit ? HONEY_EDGE : "#6E757D"} strokeWidth={1.8} />
      {lit ? <circle cx={cx} cy={cy} r={r * 0.45} fill="#FFF6D8" /> : null}
    </g>
  );
}

/** Sample result stamp (viewBox 0 0 24 24): a rayed bulb for lit, a plain bulb outline for dark. */
export function BulbStamp({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" className="iw5-stamp" data-stamp={lit ? "lit" : "dark"}>
      {lit ? [-150, -110, -70, -30, 190, -10].map((deg) => <line key={deg} x1={12 + Math.cos((deg * Math.PI) / 180) * 8.2} y1={10 + Math.sin((deg * Math.PI) / 180) * 8.2} x2={12 + Math.cos((deg * Math.PI) / 180) * 11.4} y2={10 + Math.sin((deg * Math.PI) / 180) * 11.4} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />) : null}
      <circle cx={12} cy={10} r={6} fill={lit ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} />
      <rect x={9} y={16.4} width={6} height={4.6} rx={1} fill="none" stroke="currentColor" strokeWidth={1.6} />
    </svg>
  );
}

// ── Cover check probe ─────────────────────────────────────────────────────────

/**
 * The cover check probe: its own AA cell, its own lamp and two tips that lower onto the middle surface of the wire.
 * The lamp lights only when both tips touch exposed metal. An outlined caution triangle and a dashed bracket mark the
 * exposed middle once the probe has found it.
 */
export function ProbeArt({ lowered, lit, surfaceY }: { lowered: boolean; lit: boolean; surfaceY: number }) {
  const { housing: h, tips, lamp } = PROBE;
  const tipY = lowered ? surfaceY : h.y + h.h + 12;
  return (
    <g className="iw5-probe" data-lowered={lowered ? "true" : "false"} data-probe-lit={lit ? "true" : "false"} role="img" aria-label={L2["l2.canvas.coverProbeAria"]}>
      {tips.map((x, i) => (
        <g key={x}>
          <line x1={x} y1={h.y + h.h} x2={x} y2={tipY - 3} stroke="#5E646D" strokeWidth={2.6} />
          <path d={`M ${x - 2.6} ${tipY - 4} L ${x + 2.6} ${tipY - 4} L ${x} ${tipY} Z`} fill="#B8BEC6" stroke="#22262C" strokeWidth={0.9} />
          {/* Boots match the cell above them: slate under its minus end (left), amber under its + cap (right). */}
          <rect x={x - 4.5} y={h.y + h.h - 1} width={9} height={9} rx={2} fill={i === 1 ? COLORS.plusJacket : SLATE} stroke={i === 1 ? COLORS.plusEdge : SLATE_EDGE} strokeWidth={1} data-boot={i === 1 ? "plus" : "minus"} />
        </g>
      ))}
      <rect x={h.x} y={h.y} width={h.w} height={h.h} rx={9} fill="#FBF7EC" stroke="#8C8577" strokeWidth={1.6} data-probe-housing="true" />
      <Cell x={h.x + 12} y={h.y + 11} w={58} h={22} plusLeft={false} size={12.5} />
      <MiniLamp cx={lamp.cx} cy={lamp.cy} r={lamp.r} lit={lit} />
      {lit && lowered ? (
        <g className="iw5-caution" data-caution="true">
          <path d={`M ${tips[0] - 9} ${surfaceY - 5} L ${tips[0] - 9} ${surfaceY + 13} L ${tips[1] + 9} ${surfaceY + 13} L ${tips[1] + 9} ${surfaceY - 5}`} fill="none" stroke={HONEY_EDGE} strokeWidth={1.8} strokeDasharray="4 3" />
          <path d={`M 440 ${surfaceY + 18} L 453 ${surfaceY + 40} L 427 ${surfaceY + 40} Z`} fill="#FFF7D6" stroke={HONEY_EDGE} strokeWidth={2.2} strokeLinejoin="round" />
          <line x1={440} y1={surfaceY + 25.5} x2={440} y2={surfaceY + 32.5} stroke={HONEY_EDGE} strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={440} cy={surfaceY + 36.4} r={1.4} fill={HONEY_EDGE} />
        </g>
      ) : null}
    </g>
  );
}

// ── Screen 2 samples ──────────────────────────────────────────────────────────

/** An everyday sample lying from x0 to x1 at height y (the gap pose and the tray pose use the same drawing). */
export function SampleArt({ id, x0, x1, y }: { id: SampleId; x0: number; x1: number; y: number }) {
  const w = x1 - x0;
  if (id === "foil") {
    const pts = Array.from({ length: 9 }, (_, i) => `${x0 + (w * i) / 8},${y - 7 + (i % 2 === 0 ? 0 : 2.4)}`).join(" ");
    const back = Array.from({ length: 9 }, (_, i) => `${x1 - (w * i) / 8},${y + 7 - (i % 2 === 0 ? 0 : 2.4)}`).join(" ");
    return (
      <g className="iw5-sample" data-sample={id} aria-hidden="true">
        <polygon points={`${pts} ${back}`} fill="#DDE2E8" stroke="#6E757D" strokeWidth={1.6} strokeLinejoin="round" />
        {[0.2, 0.42, 0.63, 0.82].map((t) => (
          <line key={t} x1={x0 + w * t} y1={y - 4.5} x2={x0 + w * t + 5} y2={y + 4.5} stroke="#FFFFFF" strokeWidth={1.6} />
        ))}
      </g>
    );
  }
  if (id === "clip") {
    const d = `M ${x0 + 2} ${y - 7} H ${x1 - 9} a 7 7 0 0 1 0 14 H ${x0 + 16} a 4.4 4.4 0 0 1 0 -8.8 H ${x1 - 22}`;
    return (
      <g className="iw5-sample" data-sample={id} aria-hidden="true">
        <path d={d} fill="none" stroke="#4B5058" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} fill="none" stroke="#C9CED6" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  if (id === "wood") {
    return (
      <g className="iw5-sample" data-sample={id} aria-hidden="true">
        <rect x={x0} y={y - 8} width={w} height={16} rx={8} fill="#E3C08A" stroke="#8F6A38" strokeWidth={1.6} />
        <path d={`M ${x0 + 12} ${y - 2.5} Q ${x0 + w / 2} ${y - 5.5} ${x1 - 12} ${y - 2.5} M ${x0 + 16} ${y + 3} Q ${x0 + w / 2} ${y + 0.5} ${x1 - 16} ${y + 3}`} fill="none" stroke="#B88F52" strokeWidth={1.1} />
      </g>
    );
  }
  return (
    <g className="iw5-sample" data-sample={id} aria-hidden="true">
      <path d={`M ${x0 + 5} ${y - 10} H ${x1 - 5} L ${x1} ${y - 5} V ${y + 10} H ${x0} V ${y - 5} Z`} fill="#E79AA6" stroke="#8E4352" strokeWidth={1.6} strokeLinejoin="round" />
      <path d={`M ${x0} ${y - 5} H ${x1}`} fill="none" stroke="#C97685" strokeWidth={1.4} />
    </g>
  );
}

// ── Side view: contact lens (Screen 1) and inspection close-up (Screen 4) ─────

/**
 * A magnified side view of the wire, cut open lengthwise: the copper core runs inside the jacket's two walls and steps
 * out bare at the tips. Each clip is a pair of jaws resting on whatever surface it grips: the teeth never pierce the
 * plastic. leftTip 0 (the Screen 1 lens, a close-up of the right end only) runs the jacket unbroken out of the left
 * edge of the view: no bare stub and no collar there.
 */
export function SideView({ box, x0, x1, tip, leftTip = tip, jacket, core, jaws, probeTips, label }: { box: Box; x0: number; x1: number; tip: number; leftTip?: number; jacket: number; core: number; jaws: Array<{ x: number; onCopper: boolean }>; probeTips?: number[]; label?: string }) {
  const y = (box.top + box.bottom) / 2 + 6;
  const wall = (jacket - core) / 2;
  const ja = leftTip === 0 ? x0 : Math.max(x0 + leftTip, box.left + 6);
  const jb = x1 - tip;
  return (
    <g className="iw5-sideview" aria-hidden="true" data-view={label}>
      <rect x={box.left} y={box.top} width={box.right - box.left} height={box.bottom - box.top} rx={12} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.6} />
      <clipPath id={`iw5-side-${label}`}>
        <rect x={box.left + 2} y={box.top + 2} width={box.right - box.left - 4} height={box.bottom - box.top - 4} rx={10} />
      </clipPath>
      <g clipPath={`url(#iw5-side-${label})`}>
        <rect x={x0} y={y - core / 2} width={x1 - x0} height={core} fill={COLORS.copper} stroke={COLORS.copperEdge} strokeWidth={1.6} />
        {Array.from({ length: Math.floor((x1 - x0) / 9) }, (_, i) => x0 + 4 + i * 9).map((x) => (
          <line key={x} x1={x} y1={y + core / 2 - 2} x2={x + core * 0.5} y2={y - core / 2 + 2} stroke="#6B3A18" strokeWidth={1.3} opacity={0.6} />
        ))}
        {[y - jacket / 2, y + core / 2].map((top) => (
          <rect key={top} className="iw5-side-wall" x={ja} y={top} width={jb - ja} height={wall} fill={SLATE} stroke={INK} strokeWidth={2} />
        ))}
        {[ja, jb].filter((x) => x > box.left + 8).map((x) => (
          <rect key={x} className="iw5-side-collar" x={x - 3} y={y - jacket / 2 - 3} width={6} height={jacket + 6} fill="#33373E" stroke={SLATE_EDGE} strokeWidth={1.2} />
        ))}
        {jaws.map(({ x, onCopper }) => {
          const reach = onCopper ? core / 2 : jacket / 2;
          return (
            <g key={x} className="iw5-jaws" data-on={onCopper ? "copper" : "jacket"}>
              {[-1, 1].map((s) => (
                <g key={s}>
                  <path d={`M ${x - 13} ${y + s * (reach + 30)} L ${x - 11} ${y + s * (reach + 5)} L ${x + 11} ${y + s * (reach + 5)} L ${x + 13} ${y + s * (reach + 30)} Z`} fill="#C9CED6" stroke="#22262C" strokeWidth={1.5} strokeLinejoin="round" />
                  <path d={`M ${x - 11} ${y + s * (reach + 5)} l 3.6 ${-s * 4.4} l 3.7 ${s * 4.4} l 3.7 ${-s * 4.4} l 3.7 ${s * 4.4} l 3.7 ${-s * 4.4} l 3.6 ${s * 4.4}`} fill="#C9CED6" stroke="#22262C" strokeWidth={1.3} strokeLinejoin="round" />
                </g>
              ))}
            </g>
          );
        })}
        {(probeTips ?? []).map((x) => (
          <g key={x} className="iw5-side-tip">
            <line x1={x} y1={box.top} x2={x} y2={y - jacket / 2 - 6} stroke="#5E646D" strokeWidth={3} />
            <path d={`M ${x - 4} ${y - jacket / 2 - 7} L ${x + 4} ${y - jacket / 2 - 7} L ${x} ${y - jacket / 2 - 1} Z`} fill="#B8BEC6" stroke="#22262C" strokeWidth={1} />
          </g>
        ))}
      </g>
    </g>
  );
}

// ── Screen 3 cutaway ──────────────────────────────────────────────────────────

const RING_GAP = 42;

/**
 * The same wire, enlarged and cut lengthwise. Jacket sleeves (top and bottom): bound charges, each shut in its own
 * closed cell, never moving. Copper core: loose outer charges on one continuous band; with the switch on they shift
 * together along it (a short calm glide, then at rest with direction marks; static marks only under reduced motion).
 */
export function Cutaway({ view, on, reduced }: { view: Layer | null; on: boolean; reduced: boolean }) {
  const { left, right } = CUTAWAY;
  const sleeves = [
    { top: 206, bottom: 250 },
    { top: 310, bottom: 354 },
  ];
  const core = { top: 250, bottom: 310 };
  const cy = (core.top + core.bottom) / 2;
  const cells = Array.from({ length: Math.floor((right - left - 12) / 30) }, (_, i) => left + 21 + i * 30);
  const rings = Array.from({ length: Math.ceil((right - left) / RING_GAP) + 2 }, (_, i) => left - RING_GAP + 18 + i * RING_GAP);
  return (
    <g className="iw5-cutaway" aria-hidden="true" data-view={view ?? "none"} data-on={on ? "true" : "false"}>
      <clipPath id="iw5-core-clip">
        <rect x={left} y={core.top} width={right - left} height={core.bottom - core.top} />
      </clipPath>
      {sleeves.map(({ top, bottom }) => (
        <g key={top} className="iw5-sleeve">
          <rect x={left} y={top} width={right - left} height={bottom - top} fill={SLATE} stroke={INK} strokeWidth={2} />
          {cells.map((x) => (
            <g key={x} className="iw5-bound">
              <rect x={x - 11} y={(top + bottom) / 2 - 11} width={22} height={22} rx={6} fill="#5B616B" stroke="#D5D9DF" strokeWidth={1.4} />
              <circle cx={x} cy={(top + bottom) / 2} r={3.4} fill="#F1F4F7" />
            </g>
          ))}
        </g>
      ))}
      <rect x={left} y={core.top} width={right - left} height={core.bottom - core.top} fill={COLORS.copper} stroke={COLORS.copperEdge} strokeWidth={2} />
      <g clipPath="url(#iw5-core-clip)">
        <line x1={left} y1={cy} x2={right} y2={cy} stroke={COLORS.trace} strokeWidth={12} opacity={0.3} />
        <g className={on && !reduced ? "iw5-glide" : undefined} transform={on && reduced ? `translate(${RING_GAP / 3} 0)` : undefined} data-loose="true">
          {rings.map((x) => (
            <circle key={x} cx={x} cy={cy} r={7.5} fill="#FFFFFF" stroke={COLORS.trace} strokeWidth={2.6} />
          ))}
        </g>
        {on
          ? rings.slice(1).map((x) => <path key={x} className="iw5-chevron" d={`M ${x + RING_GAP / 2 - 3} ${core.top + 9} l 5 4.5 l -5 4.5`} fill="none" stroke="#0B4A68" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />)
          : null}
      </g>
      {view === "copper" ? <rect className="iw5-frame" x={left - 3} y={core.top - 2} width={right - left + 6} height={core.bottom - core.top + 4} rx={4} fill="none" stroke={COLORS.trace} strokeWidth={3} /> : null}
      {view === "jacket" ? sleeves.map(({ top, bottom }) => <rect key={top} className="iw5-frame" x={left - 3} y={top - 3} width={right - left + 6} height={bottom - top + 6} rx={4} fill="none" stroke={COLORS.trace} strokeWidth={3} />) : null}
    </g>
  );
}

// ── Fort nook and the next-lesson teaser ──────────────────────────────────────

/** The back reading nook of the blanket fort: dark while the extension does not work, lit once it does. */
export function Nook({ box, lit, on = lit }: { box: Box; lit: boolean; on?: boolean }) {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  return (
    <g aria-hidden="true" className="iw5-nook" data-nook={lit ? "lit" : "dark"}>
      <svg x={box.left} y={box.top} width={w} height={h} viewBox="110 236 590 320" preserveAspectRatio="xMidYMid slice">
        <FortArt lit={lit} on={on} />
      </svg>
      <rect x={box.left} y={box.top} width={w} height={h} rx={4} fill="none" stroke="#1A2240" strokeWidth={3} />
    </g>
  );
}

/**
 * Next lesson's mystery, as two calm stills: a tiny red LED inside a sleeved, protected tester module clipped between
 * the new copper ends. One way round it is lit; turned around it is dark. The LED is never drawn bare across the cells.
 */
export const TEASER_RAYS = { dx: 12, deg: [-150, -120, -90, -60, -30], r1: 14, r2: 20 } as const;

export function Teaser({ box }: { box: Box }) {
  const w = box.right - box.left;
  const mid = box.left + w / 2;
  const y = (box.top + box.bottom) / 2 + 8;
  const still = (cx: number, lit: boolean) => {
    const flip = lit ? 1 : -1;
    return (
      <g data-teaser={lit ? "lit" : "dark"}>
        {[-1, 1].map((s) => (
          <g key={s}>
            <line x1={cx + s * 48} y1={y} x2={cx + s * 30} y2={y} stroke={COLORS.copperEdge} strokeWidth={8} />
            <line x1={cx + s * 48} y1={y} x2={cx + s * 30} y2={y} stroke={COLORS.copper} strokeWidth={5} />
            <path d={`M ${cx + s * 35} ${y - 7} L ${cx + s * 27} ${y - 4} L ${cx + s * 27} ${y + 4} L ${cx + s * 35} ${y + 7} Z`} fill="#C9CED6" stroke="#22262C" strokeWidth={1.2} />
          </g>
        ))}
        {/* The sleeved module: a clear sleeve around the LED and its built-in protection block. */}
        <rect x={cx - 28} y={y - 13} width={56} height={26} rx={13} fill="#F4F7FA" stroke="#5E646D" strokeWidth={1.8} className="iw5-sleeve-module" />
        <g transform={`translate(${cx} ${y}) scale(${flip} 1)`}>
          <rect x={-21} y={-5} width={15} height={10} rx={2} fill="#D8C7A0" stroke="#7A6A45" strokeWidth={1.1} />
          <line x1={-16.5} y1={-5} x2={-16.5} y2={5} stroke="#7A6A45" strokeWidth={1.4} />
          <line x1={-12} y1={-5} x2={-12} y2={5} stroke="#7A6A45" strokeWidth={1.4} />
          <line x1={-6} y1={0} x2={4} y2={0} stroke="#5E646D" strokeWidth={1.6} />
          <path d="M 4 -7 L 12 -7 A 7 7 0 0 1 12 7 L 4 7 Z" fill={lit ? "#FF5A4D" : "#B98F8B"} stroke="#7A1F18" strokeWidth={1.4} className="iw5-led-dome" />
          {lit ? <circle cx={11} cy={0} r={3} fill="#FFE9E4" /> : null}
        </g>
        {/* Five rays fanned over the top of the lit dome, centred on it. */}
        {lit
          ? TEASER_RAYS.deg.map((deg) => {
              const a = (deg * Math.PI) / 180;
              const ox = cx + TEASER_RAYS.dx;
              return <line key={deg} x1={ox + Math.cos(a) * TEASER_RAYS.r1} y1={y + Math.sin(a) * TEASER_RAYS.r1} x2={ox + Math.cos(a) * TEASER_RAYS.r2} y2={y + Math.sin(a) * TEASER_RAYS.r2} stroke="#B3261E" strokeWidth={2} strokeLinecap="round" className="iw5-led-ray" />;
            })
          : null}
      </g>
    );
  };
  return (
    <g aria-hidden="true" className="iw5-teaser">
      <rect x={box.left} y={box.top} width={w} height={box.bottom - box.top} rx={8} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.4} />
      <line x1={mid} y1={box.top + 8} x2={mid} y2={box.bottom - 8} stroke={COLORS.labelEdge} strokeWidth={1.4} strokeDasharray="3 3" />
      {still(box.left + w / 4, true)}
      {still(box.left + (3 * w) / 4, false)}
    </g>
  );
}
