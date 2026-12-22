"use client";

// The One-Way Light: art layers. Flat 2D parts in the Instant Loop hand: the protected LED test card with its
// built-in protection capsule, the untrimmed red LED, a paired AA holder that shows AA, + and − only, the switch
// housing, the fort doorway and the loose-clip teaser. The stage box, wires, clips, rocker and callouts are the
// Instant Loop ones. No voltage, resistor value, meter, schematic symbol or electron exists anywhere in this lesson.
// A loop is drawn in its own frame and turned as a whole; every word and every + / − mark is placed upright after.

import { useRef, type ReactNode } from "react";
import { L3 } from "@/lib/lesson/oneWayLight/contract";
import {
  CARD,
  CARD_H,
  CARD_K,
  CARD_ORIGIN,
  CARD_W,
  HOLDER,
  CRADLE_RX,
  LED,
  LED_RING,
  LOOP,
  LOOP_CLIPS,
  LOOP_JAW_POSE,
  PART_RING,
  PLUS_PATH,
  RING_BACK,
  RING_COLOR,
  RING_DASH,
  RING_STROKE,
  SWITCH,
  frameTransform,
  loopGlyphs,
  place,
  type CalloutBox,
  type PartId,
  type Placement,
  type Pt,
} from "@/lib/lesson/oneWayLight/geometry";
import { CLIP_IDS, type LedWay, type Tester } from "@/lib/lesson/oneWayLight/lesson";
import { polylineD } from "@/lib/lesson/instantLoop5/geometry";
import { COLORS, Callout, ClipArt, Label, Rocker, Wire } from "../instantLoop5/art";

export const INK = "#3C3C3C";
const LED_COLORS = {
  lit: { fill: "#E5362B", edge: "#7A1710" },
  dark: { fill: "#D9A7A0", edge: "#8C5A54" },
  core: "#FFE9DF",
  leg: "#B8BEC6",
  legEdge: "#5E646D",
} as const;

export interface LedSpec {
  axis: number;
  dome: { cx: number; cy: number; r: number };
  bodyBottom: number;
  rim: { top: number; bottom: number; step: number };
  pitch: number;
  legTop: number;
  longTip: number;
  shortTip: number;
  legWidth: number;
}

const RAY_ANGLES = [-168, -142, -116, -90, -64, -38, -12];

/** True once `value` has changed since this part was first drawn. A part that is only being shown (a new screen, a
 * new marker, the teaser) never plays the turn-and-seat animation; a part the learner turned does. */
export function useTurned(value: unknown): boolean {
  const seen = useRef({ value, turned: false });
  if (seen.current.value !== value) seen.current = { value, turned: true };
  return seen.current.turned;
}

/**
 * A standard untrimmed LED: dome, a rim with one flat edge on the shorter leg's side, two straight legs. Forward
 * puts the longer leg on the left of its centre line. Reversed is the same part turned round, so the longer leg and
 * the rim's step change sides together. Lit adds seven dark-edged rays and a pale core, so lit and dark differ by
 * shape as well as colour; a dark LED is whole, never cracked or scorched.
 */
export function LedArt({ spec, way, lit, unit = 1 }: { spec: LedSpec; way: LedWay; lit: boolean; unit?: number }) {
  const { axis, dome, bodyBottom, rim, pitch, legTop, longTip, shortTip, legWidth } = spec;
  const colors = lit ? LED_COLORS.lit : LED_COLORS.dark;
  const turned = useTurned(way);
  const leg = (x: number, tip: number, id: "long" | "short") => (
    <rect className="owl-leg" data-leg={id} x={x - legWidth / 2} y={legTop} width={legWidth} height={tip - legTop} rx={legWidth / 3} fill={LED_COLORS.leg} stroke={LED_COLORS.legEdge} strokeWidth={0.7 * unit} />
  );
  return (
    <g className="owl-led" data-way={way} data-lit={lit ? "true" : "false"} aria-hidden="true">
      <g key={way} className={turned ? "owl-seat" : undefined} data-turned={turned ? "true" : "false"} transform={way === "forward" ? undefined : `translate(${2 * axis} 0) scale(-1 1)`}>
        {leg(axis - pitch / 2, longTip, "long")}
        {leg(axis + pitch / 2, shortTip, "short")}
        {lit
          ? RAY_ANGLES.map((deg, i) => {
              const a = (deg * Math.PI) / 180;
              const from = dome.r + 6 * unit;
              const to = from + (i % 2 === 0 ? 14 : 20) * unit;
              return <line key={deg} className="owl-ray" x1={dome.cx + Math.cos(a) * from} y1={dome.cy + Math.sin(a) * from} x2={dome.cx + Math.cos(a) * to} y2={dome.cy + Math.sin(a) * to} stroke={LED_COLORS.lit.edge} strokeWidth={3 * unit} strokeLinecap="round" />;
            })
          : null}
        <path
          className="owl-dome"
          data-lit={lit ? "true" : "false"}
          d={`M ${dome.cx - dome.r} ${bodyBottom} L ${dome.cx - dome.r} ${dome.cy} A ${dome.r} ${dome.r} 0 0 1 ${dome.cx + dome.r} ${dome.cy} L ${dome.cx + dome.r} ${bodyBottom} Z`}
          fill={colors.fill}
          stroke={colors.edge}
          strokeWidth={1.6 * unit}
          strokeLinejoin="round"
        />
        {lit ? <ellipse className="owl-core" cx={dome.cx} cy={dome.cy + dome.r * 0.25} rx={dome.r * 0.4} ry={dome.r * 0.62} fill={LED_COLORS.core} /> : null}
        {/* The rim: a step past the dome on the longer leg's side, cut flush with the dome on the shorter leg's side. */}
        <rect className="owl-rim" data-lit={lit ? "true" : "false"} x={dome.cx - dome.r - rim.step} y={rim.top} width={2 * dome.r + rim.step} height={rim.bottom - rim.top} fill={colors.fill} stroke={colors.edge} strokeWidth={1.6 * unit} strokeLinejoin="round" />
        {/* The flat edge's line sits half a unit inside, so its stroke stays flush with the dome on that side. */}
        <line className="owl-flat" data-flat="true" x1={dome.cx + dome.r - 0.5 * unit} y1={rim.top - 2 * unit} x2={dome.cx + dome.r - 0.5 * unit} y2={rim.bottom} stroke={colors.edge} strokeWidth={2.6 * unit} strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Built-in protection: a plain tan barrel with plain end caps under a clear cover. No bands, no numbers. */
export function Capsule({ left, top, right, bottom }: { left: number; top: number; right: number; bottom: number }) {
  const h = bottom - top;
  return (
    <g data-asset="protection-capsule" className="owl-capsule">
      <rect x={left} y={top} width={right - left} height={h} rx={h / 2} fill="#D9C7A3" stroke="#8A7650" strokeWidth={1.2} />
      <rect x={left + 3} y={top + 1.5} width={5} height={h - 3} rx={1.5} fill="#BFA877" />
      <rect x={right - 8} y={top + 1.5} width={5} height={h - 3} rx={1.5} fill="#BFA877" />
      <rect x={left - 2.5} y={top - 2.5} width={right - left + 5} height={h + 5} rx={(h + 5) / 2} fill="none" stroke={INK} strokeWidth={1} strokeOpacity={0.55} />
    </g>
  );
}

const copperStrip = (x1: number, x2: number, y: number) => (
  <>
    <rect x={x1} y={y - 3} width={x2 - x1} height={6} fill={COLORS.copperEdge} />
    <rect x={x1} y={y - 2} width={x2 - x1} height={4} fill={COLORS.copper} />
  </>
);

/**
 * The protected LED test card in its own 150 x 224 units: one clipped corner, an LED cradle, two brass clamps on the
 * legs, an open window where both leg tips show, and the protection capsule in the plus path between the square plus
 * post and the plus clamp.
 */
export type RingKind = "guide" | "hint" | "prof";
const ringColor = (kind: RingKind) => (kind === "prof" ? COLORS.trace : RING_COLOR);

/**
 * `control`: the LED is a control here (Screens 4 and 5) and the cradle it stands in is that control's outline and
 * keyboard focus mark (oneWayLight.css): live when it takes input, locked when it does not. `ring`: the ring that
 * marks the LED, a rounded frame just outside the cradle. Both are drawn under the LED, so its legs pass over them
 * whole.
 */
export function CardArt({ way, lit, control, ring }: { way: LedWay; lit: boolean; control?: "live" | "locked"; ring?: RingKind }) {
  const c = CARD;
  const outline = `M 8 0 L ${CARD_W - c.corner} 0 L ${CARD_W} ${c.corner} L ${CARD_W} ${CARD_H - 8} Q ${CARD_W} ${CARD_H} ${CARD_W - 8} ${CARD_H} L 8 ${CARD_H} Q 0 ${CARD_H} 0 ${CARD_H - 8} L 0 8 Q 0 0 8 0 Z`;
  return (
    <g className="owl-card" data-asset="led-test-card" aria-hidden="true">
      <path className="owl-board" d={outline} fill="#EDE8DC" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      {ring ? (
        <g className="owl-ring" data-ring={ring} data-part="led">
          {(["back", "line"] as const).map((layer) => (
            <rect
              key={layer}
              className={`owl-ring-${layer}`}
              x={LED_RING.card.left}
              y={LED_RING.card.top}
              width={LED_RING.card.right - LED_RING.card.left}
              height={LED_RING.card.bottom - LED_RING.card.top}
              rx={LED_RING.cardRx}
              fill="none"
              stroke={layer === "back" ? "#FFFFFF" : ringColor(ring)}
              strokeWidth={(layer === "back" ? RING_BACK : RING_STROKE) / CARD_K}
              strokeDasharray={ring === "hint" ? RING_DASH : undefined}
            />
          ))}
        </g>
      ) : null}
      <rect className="owl-cradle" data-control={control} x={c.cradle.left} y={c.cradle.top} width={c.cradle.right - c.cradle.left} height={c.cradle.bottom - c.cradle.top} rx={CRADLE_RX} fill="#DDD6C6" stroke="#A9A08C" strokeWidth={1.2} />
      <rect className="owl-window" x={c.window.left} y={c.window.top} width={c.window.right - c.window.left} height={c.window.bottom - c.window.top} rx={6} fill="#F7F4EC" stroke="#8C8577" strokeWidth={1.4} />
      <g className="owl-plus-path">
        {copperStrip(c.stripIn.left, c.stripIn.right, c.row)}
        {copperStrip(c.stripOut.left, c.stripOut.right, c.row)}
        <Capsule {...c.capsule} />
      </g>
      {copperStrip(c.minusStrip.left, c.minusStrip.right, c.row)}
      {/* Posts: square and amber for plus, round and slate for minus. Their marks are drawn upright on top. */}
      <rect className="owl-plate" data-sign="plus" x={c.plusPost.x - c.plusPost.half} y={c.plusPost.y - c.plusPost.half} width={2 * c.plusPost.half} height={2 * c.plusPost.half} rx={2} fill="#FFF6E5" stroke={COLORS.plusJacket} strokeWidth={2.4} />
      <circle className="owl-plate" data-sign="minus" cx={c.minusPost.x} cy={c.minusPost.y} r={c.minusPost.r} fill="#F1F2F4" stroke={COLORS.minusJacket} strokeWidth={2.4} />
      <rect className="owl-plate" data-sign="plus" x={c.plusMark.x - c.plusMark.half} y={c.plusMark.y - c.plusMark.half} width={2 * c.plusMark.half} height={2 * c.plusMark.half} rx={1.5} fill="#FFF6E5" stroke={COLORS.plusJacket} strokeWidth={1.8} />
      <circle className="owl-plate" data-sign="minus" cx={c.minusMark.x} cy={c.minusMark.y} r={c.minusMark.r} fill="#F1F2F4" stroke={COLORS.minusJacket} strokeWidth={1.8} />
      <LedArt spec={LED} way={way} lit={lit} />
      {/* Brass clamps grip each leg from its outer side, above the window. */}
      {[c.plusClamp, c.minusClamp].map((clamp, i) => (
        <rect key={i} className="owl-clamp" x={clamp.left} y={clamp.top} width={clamp.right - clamp.left} height={clamp.bottom - clamp.top} rx={2} fill="#D9A56A" stroke={COLORS.copperEdge} strokeWidth={1.2} />
      ))}
    </g>
  );
}

function CellArt({ x, top, bottom, plusDown, w }: { x: number; top: number; bottom: number; plusDown: boolean; w: number }) {
  const cap = 26;
  const spring = (from: number, dir: 1 | -1) => `M ${x + 5} ${from} ${Array.from({ length: 6 }, (_, i) => `L ${x + (i % 2 === 0 ? w - 5 : 5)} ${from + dir * (i + 1) * 2}`).join(" ")}`;
  return (
    <g>
      <rect x={x} y={top} width={w} height={bottom - top} rx={5} fill="#1F2A44" stroke="#0F1626" strokeWidth={1.5} />
      <rect x={x} y={plusDown ? bottom - cap : top} width={w} height={cap} rx={4} fill={COLORS.plusJacket} stroke={COLORS.plusEdge} strokeWidth={1.2} />
      <rect x={x + w / 2 - 5} y={plusDown ? bottom : top - 6} width={10} height={6} rx={2} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <path d={plusDown ? spring(top, -1) : spring(bottom, 1)} fill="none" stroke="#8C939C" strokeWidth={2} />
    </g>
  );
}

/** Two AA cells in a paired holder: a brass bridge joins them at one end, and both leads leave the other end, plus
 * on the left and minus on the right. It shows AA, + and − only. */
export function HolderArt() {
  const { box, cells, cellW, plus, minus, plusMark, minusMark } = HOLDER;
  const bridgeY = cells[0].top - 16;
  return (
    <g className="owl-holder" data-asset="aa-holder" aria-hidden="true">
      <rect x={box.left} y={box.top} width={box.right - box.left} height={box.bottom - box.top} rx={10} fill="#F6F3EC" stroke="#8C8577" strokeWidth={1.6} />
      {cells.map((cell) => (
        <CellArt key={cell.x} x={cell.x} top={cell.top} bottom={cell.bottom} plusDown={cell.plusDown} w={cellW} />
      ))}
      <path d={`M ${plus.x} ${cells[0].top - 12} L ${plus.x} ${bridgeY} L ${minus.x} ${bridgeY} L ${minus.x} ${cells[1].top - 6}`} fill="none" stroke="#C99A1E" strokeWidth={5} strokeLinejoin="round" />
      {/* Lead tabs under each cell, down to where the wires leave. */}
      <rect x={plus.x - 3} y={cells[0].bottom + 6} width={6} height={plus.y - cells[0].bottom - 6} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <rect x={minus.x - 3} y={cells[1].bottom + 12} width={6} height={minus.y - cells[1].bottom - 12} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <rect className="owl-plate" data-sign="plus" x={plusMark.x - plusMark.half} y={plusMark.y - plusMark.half} width={2 * plusMark.half} height={2 * plusMark.half} rx={2} fill="#FFF6E5" stroke={COLORS.plusJacket} strokeWidth={2.4} />
      <circle className="owl-plate" data-sign="minus" cx={minusMark.x} cy={minusMark.y} r={minusMark.r} fill="#F1F2F4" stroke={COLORS.minusJacket} strokeWidth={2.4} />
    </g>
  );
}

export function SwitchHousing() {
  return <rect className="owl-housing" x={SWITCH.x - SWITCH.half} y={SWITCH.y - SWITCH.half} width={2 * SWITCH.half} height={2 * SWITCH.half} rx={12} fill="#ECE8DE" stroke="#9B958A" strokeWidth={1.6} aria-hidden="true" />;
}

/** A ring around a part (the LED's is a frame round its cradle, drawn by CardArt). `guide`: the guided repair's
 * target. `hint`: Screen 5's opt-in help, dashed. `prof`: Professor Ohmie's worked check. Screen 5 draws none of
 * these before the learner asks. */
export function Ring({ part, kind }: { part: Exclude<PartId, "led">; kind: RingKind }) {
  const { at, r } = PART_RING[part];
  const dash = kind === "hint" ? RING_DASH : undefined;
  return (
    <g className="owl-ring" data-ring={kind} data-part={part} aria-hidden="true">
      <circle className="owl-ring-back" cx={at.x} cy={at.y} r={r} fill="none" stroke="#FFFFFF" strokeWidth={RING_BACK} strokeDasharray={dash} />
      <circle className="owl-ring-line" cx={at.x} cy={at.y} r={r} fill="none" stroke={ringColor(kind)} strokeWidth={RING_STROKE} strokeDasharray={dash} />
    </g>
  );
}

/** The upright marks of a loop: + and − on the card's posts, beside its clamps and on the holder, and AA on each cell. */
export function LoopMarks({ at, card = true }: { at: Placement; card?: boolean }) {
  const glyphs = loopGlyphs(at).filter((g) => card || g.id.startsWith("battery"));
  return (
    <g className="owl-marks" aria-hidden="true">
      {glyphs.map((g) => (
        <Label key={g.id} data-glyph={g.id} x={g.at.x} y={g.at.y} dy="0.36em" textAnchor="middle" size={g.id.startsWith("clamp") ? 12 : 14} fontWeight={800} fill={g.sign === "plus" ? "#7A3D0C" : "#22262C"}>
          {g.sign === "plus" ? L3["l3.canvas.symbolPlus"] : L3["l3.canvas.symbolMinus"]}
        </Label>
      ))}
      {HOLDER.cells.map((cell) => {
        const p = place(cell.glyph, at);
        return (
          <Label key={cell.x} data-glyph="cell" x={p.x} y={p.y} dy="0.36em" textAnchor="middle" size={10.5} fontWeight={700} fill="#FFFFFF">
            {L3["l3.canvas.cellGlyph"]}
          </Label>
        );
      })}
    </g>
  );
}

/** The switch's rocker, upright on its housing whichever way the loop is turned. */
export function LoopRocker({ at, on }: { at: Placement; on: boolean }) {
  const p = place({ x: SWITCH.x, y: SWITCH.y }, at);
  return <Rocker x={p.x} y={p.y} scale={at.k} on={on} />;
}

/**
 * The protected LED tester as one loop, turned as a whole: holder, wires with their two clips, switch housing and
 * the card. `over` is drawn inside the same turned frame, above the parts (rings, Professor's sweep).
 * `ledControl`: the LED is a control here (Screens 4 and 5); its cradle is the control's outline in forced colours,
 * solid when it takes input and dashed when locked, and its keyboard focus mark in every palette. `ledRing`: the
 * ring that marks the LED.
 */
export function TesterArt({ at, tester, lit, over, ledControl, ledRing }: { at: Placement; tester: Tester; lit: boolean; over?: ReactNode; ledControl?: "live" | "locked"; ledRing?: RingKind }) {
  return (
    <g className="owl-loop" data-plus={at.plus} data-lit={lit ? "true" : "false"}>
      <g transform={frameTransform(at)}>
        <HolderArt />
        <SwitchHousing />
        <Wire points={LOOP.plus} side="plus" clips={[{ point: LOOP_CLIPS.plus, open: !tester.clips.plus }]} />
        <Wire points={LOOP.minusA} side="minus" clips={[{ point: LOOP_CLIPS.minus, open: !tester.clips.minus }]} />
        <Wire points={LOOP.minusB} side="minus" />
        <g transform={`translate(${CARD_ORIGIN.x} ${CARD_ORIGIN.y}) scale(${CARD_K})`}>
          <CardArt way={tester.led} lit={lit} control={ledControl} ring={ledRing} />
        </g>
        {CLIP_IDS.map((id) => (
          <ClipArt key={id} id={id} point={LOOP_CLIPS[id]} side={id} open={!tester.clips[id]} pose={LOOP_JAW_POSE[id]} dim={false} />
        ))}
        {over}
      </g>
      <LoopMarks at={at} />
      <LoopRocker at={at} on={tester.on} />
    </g>
  );
}

/** Professor's step 2: battery plus, along the plus wire, through the protection capsule to the plus clamp. */
export function PlusSweep() {
  const d = polylineD(PLUS_PATH);
  return (
    <g className="owl-sweep" aria-hidden="true">
      <path d={d} fill="none" stroke="#FFFFFF" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="il5-sweep owl-sweep-back" />
      <path d={d} fill="none" stroke={COLORS.trace} strokeWidth={3.2} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="il5-sweep owl-sweep-line" />
    </g>
  );
}

export function LoopLabel({ spec, title }: { spec: CalloutBox; title: string }) {
  return <Callout x={spec.x} y={spec.y} w={spec.w} anchor={spec.anchor} to={spec.to} title={title} />;
}

const OHMIE_SCENE = "/lesson/instant-loop/student-ohmie-rest-scene.png";

/** Student Ohmie's blanket fort doorway with the red marker over the entrance: dark, or lit and warm. */
export function Doorway({ x, y, w, h, lit }: { x: number; y: number; w: number; h: number; lit: boolean }) {
  // The marker LED over the entrance. On Screen 4's small doorway it is drawn larger so it still reads.
  const small = w < 200;
  const marker = { cx: 130, cy: small ? 47 : 44, r: small ? 13 : 9 };
  return (
    <g className="owl-doorway" data-lit={lit ? "true" : "false"} aria-hidden="true">
      <svg x={x} y={y} width={w} height={h} viewBox="0 0 260 170" preserveAspectRatio="xMidYMid slice">
        <rect x={0} y={0} width={260} height={170} fill={lit ? "#2B3560" : "#1A2140"} />
        <rect x={0} y={138} width={260} height={32} fill={lit ? "#5B4A3A" : "#2A2A3C"} />
        {/* The entrance between two hanging blankets. */}
        <path d="M 130 30 L 196 150 L 64 150 Z" fill={lit ? "#F7D9A0" : "#0D1124"} />
        {lit ? <ellipse cx={130} cy={96} rx={70} ry={66} fill="#FFD9C4" opacity={0.28} /> : null}
        <image href={OHMIE_SCENE} x={98} y={78} width={64} height={72} opacity={lit ? 1 : 0.18} />
        <path d="M 0 20 L 130 30 L 64 150 L 0 150 Z" fill={lit ? "#5568A8" : "#2F3B66"} stroke="#141A33" strokeWidth={2} strokeLinejoin="round" />
        <path d="M 260 20 L 130 30 L 196 150 L 260 150 Z" fill={lit ? "#6A7BB8" : "#394677"} stroke="#141A33" strokeWidth={2} strokeLinejoin="round" />
        <path d="M 0 20 L 130 30 L 260 20" fill="none" stroke="#C9B48A" strokeWidth={2.5} />
        {/* Forced colours only: a plain plate behind the marker and its rays, so both read against one known surface. */}
        <circle className="owl-marker-plate" cx={marker.cx} cy={marker.cy} r={marker.r + 4 + 11 * (small ? 1.4 : 1) + 5} fill="none" />
        {lit
          ? RAY_ANGLES.map((deg, i) => {
              const a = (deg * Math.PI) / 180;
              const from = marker.r + 4;
              const to = from + (i % 2 === 0 ? 7 : 11) * (small ? 1.4 : 1);
              return <line key={deg} className="owl-ray" x1={marker.cx + Math.cos(a) * from} y1={marker.cy + Math.sin(a) * from} x2={marker.cx + Math.cos(a) * to} y2={marker.cy + Math.sin(a) * to} stroke="#FFD9C4" strokeWidth={small ? 3 : 2.2} strokeLinecap="round" />;
            })
          : null}
        <circle className="owl-dome" data-marker="true" data-lit={lit ? "true" : "false"} cx={marker.cx} cy={marker.cy} r={marker.r} fill={lit ? LED_COLORS.lit.fill : LED_COLORS.dark.fill} stroke={lit ? "#FFE9DF" : "#F1DAD6"} strokeWidth={small ? 2.4 : 1.8} />
        {lit ? <circle className="owl-core" cx={marker.cx} cy={marker.cy} r={marker.r * 0.42} fill={LED_COLORS.core} /> : null}
      </svg>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="none" stroke="#141A33" strokeWidth={3} />
    </g>
  );
}

/** Next mystery: a loose clip tilting off a stiff LED leg (the protection capsule still on its lead), beside the
 * corner of a breadboard. It stays still and never blocks anything. */
export function Teaser({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const holes: Pt[] = [];
  for (let row = 0; row < 5; row += 1) for (let col = 0; col < 6; col += 1) holes.push({ x: 142 + col * 13, y: 78 + row * 13 });
  return (
    <g className="owl-teaser" aria-hidden="true">
      <svg x={x} y={y} width={w} height={h} viewBox="0 0 220 150">
        <defs>
          <clipPath id="owl-teaser-clip">
            <rect x={1} y={1} width={218} height={148} rx={8} />
          </clipPath>
        </defs>
        <rect className="owl-teaser-bg" x={1} y={1} width={218} height={148} rx={8} fill="#FFFFFF" />
        <g clipPath="url(#owl-teaser-clip)">
        {/* The amber lead with built-in protection, ending in a clip that has slipped off the leg. */}
        <path d="M 8 112 L 30 112" fill="none" stroke={COLORS.plusEdge} strokeWidth={11} />
        <path d="M 8 112 L 30 112" fill="none" stroke={COLORS.plusJacket} strokeWidth={8} />
        {copperStrip(30, 36, 112)}
        <Capsule left={36} top={105} right={70} bottom={119} />
        {copperStrip(70, 78, 112)}
        <g transform="translate(92 108) rotate(-14)">
          <rect className="owl-teaser-clip" x={-16} y={-8} width={26} height={16} rx={4} fill={COLORS.plusJacket} stroke={COLORS.plusEdge} strokeWidth={1.4} />
          <path className="owl-teaser-jaw" d="M 10 -8 L 22 -12 M 10 8 L 22 12" fill="none" stroke="#3C4450" strokeWidth={2.4} strokeLinecap="round" />
        </g>
        {/* A small LED, legs apart and straight, the clip's jaw open just beside one of them. */}
        <g transform="translate(34 -4)">
          <LedArt spec={{ axis: 84, dome: { cx: 84, cy: 34, r: 10 }, bodyBottom: 48, rim: { top: 48, bottom: 53, step: 2 }, pitch: 11, legTop: 53, longTip: 132, shortTip: 120, legWidth: 2.2 }} way="forward" lit={false} />
        </g>
        {/* The corner of a breadboard: rows of holes, nothing plugged in yet. */}
        <rect className="owl-teaser-board" x={132} y={66} width={96} height={92} rx={6} fill="#FBFAF6" stroke="#8C8577" strokeWidth={1.6} />
        {holes.map((p, i) => (
          <rect key={i} className="owl-teaser-hole" x={p.x - 2.2} y={p.y - 2.2} width={4.4} height={4.4} rx={1} fill="#5E646D" />
        ))}
        </g>
        {/* The card's own border, drawn last: the breadboard corner never paints over it. */}
        <rect className="owl-teaser-border" x={1} y={1} width={218} height={148} rx={8} fill="none" stroke={COLORS.labelEdge} strokeWidth={1.6} />
      </svg>
    </g>
  );
}
