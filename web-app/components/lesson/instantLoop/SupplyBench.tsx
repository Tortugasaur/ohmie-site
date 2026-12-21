"use client";

// Cards 3-8 (Sheets B v4.4 and C v4.3): the same series loop on the bench, + to bulb to switch to −, with the AA cells
// swapped for an adjustable 0 to 3 V supply (Card 4: fixed 3.00 V and a marked 3 m switch-to-bulb wire). Six clips
// from Card 5 on, each a real HTML switch over its spot on the wire. An open clip leaves one clean gap in the copper
// with no electrons inside it.

import { IL } from "@/lib/lesson/instantLoop/contract";
import {
  CLIP_IDS,
  CLIP_NAMES,
  isPlusSide,
  readoutAria,
  readoutVisual,
  type Bench,
  type BenchAction,
  type ClipId,
} from "@/lib/lesson/instantLoop/bench";
import { BENCH, BENCH_TRACKS, CLIP_GAP, CLIP_POINTS } from "@/lib/lesson/instantLoop/geometry";
import { arcOf, type Pt } from "@/lib/lesson/instantLoop/path";
import {
  Bulb,
  COLORS,
  Callout,
  Copper,
  DriftChevron,
  EBadge,
  Electrons,
  GlowDefs,
  Label,
  Scaled,
  Stage,
  at,
  useCircuit,
  useStageScale,
} from "./parts";

export const BENCH_W = 640;
export const BENCH_H = 450;

const PIVOT: Pt = BENCH.pivot;
const BLADE = BENCH.bladeLength;
const SWITCH_CENTER: Pt = BENCH.switchCenter;

export { CLIP_POINTS };

const CLIP_CALLOUT: Record<ClipId, { x: number; y: number; anchor: "start" | "end" }> = {
  supplyPlus: { x: 20, y: 156, anchor: "start" },
  lampIn: { x: 20, y: 56, anchor: "start" },
  lampOut: { x: 620, y: 56, anchor: "end" },
  switchBulb: { x: 492, y: 146, anchor: "end" },
  switchSupply: { x: 492, y: 300, anchor: "end" },
  supplyMinus: { x: 20, y: 362, anchor: "start" },
};

/**
 * Card 5 completed (Sheet C v4.3 C6): every clip numbered 1-6 from supply +, with its place and side. Boxes, badges and
 * leaders are placed clear of each other, the supply plate, the + and − marks and the copper (badge 3 no longer sits
 * under box 4; the drift chevrons and e⁻ tags near badges are hidden while the legend shows).
 */
const CLIP_LEGEND: Record<ClipId, { box: { x: number; y: number; anchor: "start" | "end" }; badge: Pt; lead: Pt }> = {
  supplyPlus: { box: { x: 40, y: 150, anchor: "start" }, badge: { x: 230, y: 224 }, lead: { x: 224, y: 243 } },
  lampIn: { box: { x: 20, y: 56, anchor: "start" }, badge: { x: 274, y: 143 }, lead: { x: 272, y: 110 } },
  lampOut: { box: { x: 620, y: 56, anchor: "end" }, badge: { x: 368, y: 143 }, lead: { x: 370, y: 110 } },
  switchBulb: { box: { x: 492, y: 162, anchor: "end" }, badge: { x: 564, y: 150 }, lead: { x: 532, y: 152 } },
  switchSupply: { box: { x: 492, y: 296, anchor: "end" }, badge: { x: 564, y: 330 }, lead: { x: 532, y: 331 } },
  supplyMinus: { box: { x: 40, y: 364, anchor: "start" }, badge: { x: 230, y: 348 }, lead: { x: 224, y: 327 } },
};

const GAP = CLIP_GAP;

/** Supply plate title baseline and the readout button centre: the button (44 CSS px minimum, 2 px forced-colours
 * border, focus ring) stays below the title's descenders at short heights while still covering the readout window. */
export const SUPPLY_TITLE_Y = 229;
export const READOUT_HIT: Pt = { x: 116, y: 269 };

/** Card 4: the marker callout's leader leaves the box right of the copper corner and follows the ringed carrier. */
export const MARKER_LEADER_FROM = { x: 596, top: 16, h: 40 };
/** Card 4: the A badge sits just outside the switch housing (x 498 to 582), level with the switch end. */
export const A_BADGE: Pt = { x: 598, y: 178 };
/** The right-hand drift chevron sits inside the loop, clear of the marker leader, the A badge and Card 5 badge 4. */
export const RIGHT_CHEVRON: Pt = { x: 518, y: 146 };

/**
 * Where each lifted (open) clip sits, in the clip's own frame before the vertical turn. The supply clips stand straight
 * up (plus) or down (minus) so the jaws clear the + and − marks and the supply plate; lampOut is mirrored so its jaws
 * clear the bulb socket.
 */
const OPEN_JAW_POSE: Record<ClipId, { tx: number; ty: number; rot: number; mirror?: boolean }> = {
  supplyPlus: { tx: 0, ty: -30, rot: -90 },
  lampIn: { tx: -4, ty: -24, rot: -28 },
  lampOut: { tx: 4, ty: -24, rot: -28, mirror: true },
  switchBulb: { tx: -4, ty: -24, rot: -28 },
  switchSupply: { tx: -4, ty: -24, rot: -28 },
  supplyMinus: { tx: 0, ty: 30, rot: 90 },
};
const OPEN_JAW: Record<ClipId, string> = Object.fromEntries(
  CLIP_IDS.map((id) => {
    const pose = OPEN_JAW_POSE[id];
    return [id, `translate(${pose.tx} ${pose.ty})${pose.mirror ? " scale(-1 1)" : ""} rotate(${pose.rot})`];
  }),
) as Record<ClipId, string>;

/** The open jaw as drawn (its own frame): the grip block and the two prong tips. */
export const JAW_SHAPE = { grip: { x: -19, y: 0 }, prongTop: { x: 16, y: -11 }, prongBottom: { x: 16, y: 11 }, outline: [
  { x: -27, y: -7 }, { x: -11, y: -7 }, { x: -11, y: 7 }, { x: -27, y: 7 }, { x: 17, y: -12 }, { x: 17, y: 12 }, { x: 8, y: -6 }, { x: 8, y: 6 },
] } as const;

/** A point of the open jaw's own frame placed in art coordinates (jaw pose, then the clip's turn and position). */
export function jawPoint(id: ClipId, p: Pt): Pt {
  const pose = OPEN_JAW_POSE[id];
  const r = (pose.rot * Math.PI) / 180;
  let x = p.x * Math.cos(r) - p.y * Math.sin(r);
  const y0 = p.x * Math.sin(r) + p.y * Math.cos(r);
  if (pose.mirror) x = -x;
  x += pose.tx;
  const y = y0 + pose.ty;
  const clip = CLIP_POINTS[id];
  return clip.vertical ? { x: clip.x - y, y: clip.y + x } : { x: clip.x + x, y: clip.y + y };
}

/** The art-space box around the drawn open jaw (both prongs and the grip), padded: an open clip's button also takes
 * clicks here, so the raised metal works as well as the gap (Astra blocker 3). */
export function openJawBox(id: ClipId, pad = 3): { left: number; top: number; right: number; bottom: number } {
  const pts = JAW_SHAPE.outline.map((p) => jawPoint(id, p));
  return {
    left: Math.min(...pts.map((p) => p.x)) - pad,
    top: Math.min(...pts.map((p) => p.y)) - pad,
    right: Math.max(...pts.map((p) => p.x)) + pad,
    bottom: Math.max(...pts.map((p) => p.y)) + pad,
  };
}

/** The open-jaw extension trimmed so it never reaches into the switch box (the switch keeps every click in its box). */
export function jawHitBox(id: ClipId, scale: number): { left: number; top: number; right: number; bottom: number } {
  const box = openJawBox(id);
  const sw = switchHitBox(scale, true);
  const swHalfW = Math.max(76, SWITCH_MIN_PX / scale) / 2;
  const swBox = { left: SWITCH_CENTER.x - swHalfW, right: SWITCH_CENTER.x + swHalfW, top: sw.cy - sw.h / 2, bottom: sw.cy + sw.h / 2 };
  const crossesX = box.left < swBox.right && box.right > swBox.left;
  if (crossesX && box.top < swBox.bottom && box.bottom > swBox.top) {
    if (CLIP_POINTS[id].y < sw.cy) box.bottom = Math.min(box.bottom, swBox.top - 1);
    else box.top = Math.max(box.top, swBox.bottom + 1);
  }
  return box;
}

/** Card 5 open-clip callouts point at the lifted jaws; closed ones at the clip on the wire. */
function calloutTarget(id: ClipId, open: boolean): Pt {
  const p = CLIP_POINTS[id];
  if (!open) return { x: p.x, y: p.y - (p.vertical ? 0 : 12) };
  if (id === "supplyPlus") return { x: 213, y: 212 };
  if (id === "supplyMinus") return { x: 213, y: 360 };
  if (id === "lampIn") return { x: 279, y: 84 };
  if (id === "lampOut") return { x: 364, y: 86 };
  return { x: p.x, y: p.y };
}

/** "Plus-side clip at bulb supply end" → title "Plus-side clip", place "Bulb supply end" (verified names, split). */
function clipParts(id: ClipId): { title: string; place: string } {
  const [title, place = ""] = CLIP_NAMES[id].split(" at ");
  return { title, place: place.charAt(0).toUpperCase() + place.slice(1) };
}

/** Plus-side clips amber, minus-side dark slate; an open clip keeps its body colour with a red outline. */
const CLIP_STYLE = {
  plus: { body: "#E8902E", edge: "#8A4B1F", boot: "#B4561B" },
  minus: { body: "#4A4F57", edge: "#22262C", boot: "#2F3440" },
} as const;

/** The copper gap at an open clip, drawn under the electrons (which skip it). */
function ClipGap({ point }: { point: Pt & { vertical: boolean } }) {
  return (
    <g transform={`translate(${point.x} ${point.y}) rotate(${point.vertical ? 90 : 0})`} aria-hidden="true" className="il-clip-gap">
      <rect x={-GAP} y={-14} width={GAP * 2} height={28} fill="#F3EFE6" />
      <line x1={-GAP} y1={-9} x2={-GAP} y2={9} stroke={COLORS.copperEdge} strokeWidth={3} />
      <line x1={GAP} y1={-9} x2={GAP} y2={9} stroke={COLORS.copperEdge} strokeWidth={3} />
    </g>
  );
}

/** The clip itself, drawn above the electrons so no dot crosses it. `hint` adds Card 5's red dashed ring (only there). */
function Clip({ id, open, dim, hint }: { id: ClipId; open: boolean; dim: boolean; hint: boolean }) {
  const point = CLIP_POINTS[id];
  const style = isPlusSide(id) ? CLIP_STYLE.plus : CLIP_STYLE.minus;
  return (
    <g transform={`translate(${point.x} ${point.y}) rotate(${point.vertical ? 90 : 0})`} opacity={dim ? 0.6 : 1} aria-hidden="true" className="il-clip" data-side={isPlusSide(id) ? "plus" : "minus"} data-open={open || undefined}>
      {open ? (
        <>
          {hint ? <circle className="il-clip-hint" r={19} fill="none" stroke={COLORS.red} strokeWidth={2} strokeDasharray="4 3" /> : null}
          <g transform={OPEN_JAW[id]}>
            <path d="M -16 -5 L 8 -5 L 16 -11 M 8 5 L 16 11 M -16 5 L 8 5" fill="none" stroke={COLORS.red} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
            <rect x={-26} y={-6} width={14} height={12} rx={3} fill={style.body} stroke={COLORS.red} strokeWidth={1.6} />
          </g>
        </>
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

/** Hit boxes never shrink under this many CSS px (globals.css .il-hit min size). */
const CLIP_MIN_PX = 44;
const SWITCH_MIN_PX = 48;

/**
 * The bench switch's hit box, kept disjoint from the clip boxes above and below it at every stage scale (Astra P1: at
 * 1280x640 the switch and clip 4 shared 44x12 px). Clip boxes are 44 art units or 44 CSS px, whichever is larger, so
 * the switch box spans the room left between them (with a 2-unit margin), centred on the blade, capped at 112 units.
 */
export function switchHitBox(scale: number, clips: boolean): { cy: number; h: number } {
  if (!clips) return { cy: SWITCH_CENTER.y, h: 112 };
  const half = Math.max(22, CLIP_MIN_PX / 2 / scale);
  const top = CLIP_POINTS.switchBulb.y + half + 2;
  const bottom = CLIP_POINTS.switchSupply.y - half - 2;
  const h = Math.max(SWITCH_MIN_PX / scale, Math.min(112, bottom - top));
  return { cy: (top + bottom) / 2, h };
}

/** One clip control: the button sits on the clip's spot (the gap target); when open, a child area over the raised jaw
 * takes clicks for the same button (one Tab stop, one name). */
function ClipHit({ id, on, locked, onToggle }: { id: ClipId; on: boolean; locked: boolean; onToggle: () => void }) {
  const scale = useStageScale();
  const p = CLIP_POINTS[id];
  const jaw = on ? null : jawHitBox(id, scale);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={CLIP_NAMES[id]}
      aria-disabled={locked || undefined}
      className="il-hit il-hit-clip"
      data-open={!on || undefined}
      data-clip={id}
      style={at(p.x, p.y, BENCH_W, BENCH_H, 44, 44)}
      onClick={onToggle}
    >
      {jaw ? (
        <span
          className="il-hit-jaw"
          aria-hidden="true"
          style={{
            left: `calc(50% + ${((jaw.left - p.x) * scale).toFixed(2)}px)`,
            top: `calc(50% + ${((jaw.top - p.y) * scale).toFixed(2)}px)`,
            width: `${((jaw.right - jaw.left) * scale).toFixed(2)}px`,
            height: `${((jaw.bottom - jaw.top) * scale).toFixed(2)}px`,
          }}
        />
      ) : null}
    </button>
  );
}

function SwitchHit({ checked, label, locked, clips, onToggle }: { checked: boolean; label: string; locked: boolean; clips: boolean; onToggle: () => void }) {
  const scale = useStageScale();
  const box = switchHitBox(scale, clips);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={locked || undefined}
      className="il-hit il-hit-switch"
      style={at(SWITCH_CENTER.x, box.cy, BENCH_W, BENCH_H, 76, box.h)}
      onClick={onToggle}
    />
  );
}

export interface SupplyBenchProps {
  bench: Bench;
  kind: "adjustable" | "fixed";
  /** 0..1 lamp brightness as drawn. */
  glow: number;
  /** Card 4 step 3: the filament is heating before visible glow. */
  heating?: boolean;
  /** 0..1 drift as drawn (Card 4 starts drift before glow). */
  drift: number;
  clips: boolean;
  /** Switch and clips ignore input (predict, or a solved check). */
  locked: boolean;
  /** The supply readout is a pressable check (Cards 5-8). */
  readoutButton: boolean;
  paused: boolean;
  reduced: boolean;
  /** Card 8 recap: the stage and its hit layer leave the Tab order (the legend row's Pause stays operable). */
  inert?: boolean;
  label: string;
  switchLabel: string;
  onAction: (action: BenchAction) => void;
  /** Card 3 predict: the AA cells shown removed, and the socket callout. */
  swapGhost?: boolean;
  socketCallout?: boolean;
  /** Card 4: the marked A-to-B wire, its marker and callouts. */
  /** glowing: the bulb is lit, so the bulb callout reads l1.c4.bulbCalloutGlow (W5 after-glow). */
  card4?: { drifting: boolean; glowing: boolean; markerKey: string } | null;
  /** Card 5: clip callouts (teaching only; never during fault finding). */
  clipCallouts?: boolean;
  /** Card 5 completed with every clip closed: all six clips numbered and named. */
  clipLegend?: boolean;
}

export function SupplyBench(props: SupplyBenchProps) {
  const { bench, kind, glow, heating = false, drift, clips, locked, readoutButton, paused, reduced, label, switchLabel, onAction } = props;
  const circuit = useCircuit(BENCH_TRACKS);
  const angle = bench.switchClosed ? 0 : -24;
  const tip = {
    x: PIVOT.x + Math.sin((angle * Math.PI) / 180) * BLADE,
    y: PIVOT.y - Math.cos((angle * Math.PI) / 180) * BLADE,
  };
  const gaps: Array<[number, number]> = clips
    ? CLIP_IDS.filter((id) => !bench.clips[id]).map((id) => {
        const s = arcOf(circuit, CLIP_POINTS[id]);
        return [s - GAP, s + GAP];
      })
    : [];
  const knob = (-135 + (bench.pct / 100) * 270) * (Math.PI / 180);
  const open = CLIP_IDS.filter((id) => !bench.clips[id]);
  const card4 = props.card4 ?? null;
  const legendShown = Boolean(props.clipLegend && clips);
  /** Chevron count tracks the supply setting: single at mid settings (50%), double at 90% and up (Sheet B v4.4 C4). */
  const doubleHead = drift >= 0.9;
  const markerS = card4 ? arcOf(circuit, { x: 540, y: 168 }) : arcOf(circuit, { x: 395, y: 400 });

  const overlay = (
    <>
      <SwitchHit
        checked={bench.switchClosed}
        label={switchLabel}
        locked={locked}
        clips={Boolean(clips)}
        onToggle={() => {
          if (!locked) onAction({ type: "toggleSwitch" });
        }}
      />
      {clips
        ? CLIP_IDS.map((id) => (
            <ClipHit
              key={id}
              id={id}
              on={bench.clips[id]}
              locked={locked}
              onToggle={() => {
                if (!locked) onAction({ type: "toggleClip", id });
              }}
            />
          ))
        : null}
      {readoutButton && kind === "adjustable" ? (
        <button
          type="button"
          className="il-hit il-hit-readout"
          aria-label={readoutAria(bench)}
          aria-disabled={locked || undefined}
          style={at(READOUT_HIT.x, READOUT_HIT.y, BENCH_W, BENCH_H, 128, 38)}
          onClick={() => {
            if (!locked) onAction({ type: "checkSupply" });
          }}
        />
      ) : null}
    </>
  );

  return (
    <Stage width={BENCH_W} height={BENCH_H} label={label} overlay={overlay} className="il-bench-stage" inert={props.inert}>
      <GlowDefs />

      {/* Supply plate */}
      <rect x={36} y={212} width={160} height={136} rx={14} fill="#222C44" stroke="#111827" strokeWidth={2} />
      {kind === "adjustable" ? (
        <>
          <Label x={116} y={SUPPLY_TITLE_Y} textAnchor="middle" size={11.5} fontWeight={700} fill="#E6ECF5">
            {IL["l1.bench.supplyPlateTitle"]}
          </Label>
          <rect x={54} y={246} width={124} height={36} rx={8} fill="#16203A" stroke="#3BA3E0" strokeWidth={2} />
          <text x={116} y={270} textAnchor="middle" fontSize={15} fontWeight={800} fill="#A8DCFF">
            {readoutVisual(bench)}
          </text>
          <circle cx={80} cy={316} r={17} fill="#2E3A58" stroke="#8FA3C4" strokeWidth={2} />
          <line x1={80} y1={316} x2={80 + Math.sin(knob) * 13} y2={316 - Math.cos(knob) * 13} stroke="#E6ECF5" strokeWidth={3} strokeLinecap="round" />
        </>
      ) : (
        <Label x={116} y={286} textAnchor="middle" size={13} fontWeight={800} fill="#E6ECF5">
          {IL["l1.c4.fixedSupplyPlate"]}
        </Label>
      )}
      <text x={204} y={240} fontSize={15} fontWeight={800} fill="#B4561B">
        {IL["l1.canvas.symbolPlus"]}
      </text>
      <text x={204} y={340} fontSize={15} fontWeight={800} fill="#2F3440">
        {IL["l1.canvas.symbolMinus"]}
      </text>

      {props.swapGhost ? (
        <g aria-hidden="true">
          <rect x={22} y={110} width={182} height={62} rx={8} fill="#EFEBE2" stroke="#8C8577" strokeWidth={1.4} strokeDasharray="5 4" />
          <rect x={70} y={122} width={70} height={11} rx={3} fill="#9AA0AA" />
          <rect x={140} y={122} width={16} height={11} rx={2} fill="#E8B27A" />
          <rect x={70} y={138} width={70} height={11} rx={3} fill="#9AA0AA" />
          <rect x={140} y={138} width={16} height={11} rx={2} fill="#E8B27A" />
          <Label x={113} y={164} textAnchor="middle" size={11} fontWeight={600} fill={COLORS.inkSoft}>
            {IL["l1.bench.aaOutLabel"]}
          </Label>
          <path d="M 113 176 L 113 204 M 106 197 L 113 205 L 120 197" fill="none" stroke="#1677A8" strokeWidth={2} />
        </g>
      ) : null}

      {/* Switch housing, contacts and blade */}
      <rect x={498} y={164} width={84} height={112} rx={12} fill="#ECE8DE" stroke="#9B958A" strokeWidth={1.6} />
      {BENCH_TRACKS.map((points, i) => (
        <Copper key={i} points={points} />
      ))}
      <circle cx={540} cy={178} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
      <line x1={PIVOT.x} y1={PIVOT.y} x2={tip.x} y2={tip.y} stroke="#2F3440" strokeWidth={7} strokeLinecap="round" className="il-blade" />
      <circle cx={PIVOT.x} cy={PIVOT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />

      <Bulb cx={320} cy={52} r={28} glow={glow} heating={heating} socket={{ left: 292.5, right: 347.5, top: 78, bottom: 106 }} />

      {clips ? CLIP_IDS.filter((id) => !bench.clips[id]).map((id) => <ClipGap key={id} point={CLIP_POINTS[id]} />) : null}

      <Electrons
        circuit={circuit}
        spacing={17}
        drift={drift}
        speed={card4 ? 9 : 30}
        paused={paused}
        reduced={reduced}
        gaps={gaps}
        ticks={paused || reduced}
        marker={card4 ? { s: markerS, ghost: card4.drifting, resetKey: card4.markerKey, leaderFrom: MARKER_LEADER_FROM } : null}
      />

      {clips ? CLIP_IDS.map((id) => <Clip key={id} id={id} open={!bench.clips[id]} dim={locked} hint={Boolean(props.clipCallouts)} />) : null}

      {drift > 0 ? (
        <g aria-hidden="true">
          {legendShown ? null : (
            <>
              <DriftChevron x={272} y={96} angle={180} length={26} double={doubleHead} />
              <EBadge x={281} y={146} />
              <DriftChevron x={404} y={98} angle={180} length={30} double={doubleHead} />
              <EBadge x={440} y={98} />
              <DriftChevron x={RIGHT_CHEVRON.x} y={RIGHT_CHEVRON.y} angle={-90} length={28} double={doubleHead} />
            </>
          )}
          <DriftChevron x={226} y={190} angle={90} length={30} double={doubleHead} />
          <DriftChevron x={440} y={428} angle={0} length={60} tag double={doubleHead} />
        </g>
      ) : null}

      <Callout
        x={488}
        y={232}
        w={92}
        anchor="end"
        title={bench.switchClosed ? IL["l1.bench.switchOn"] : IL["l1.bench.switchOff"]}
      />

      {props.socketCallout ? (
        <Callout x={372} y={22} w={176} title={IL["l1.canvas.socketTitle"]} sub={IL["l1.canvas.socketSub"]} to={{ x: 348, y: 92 }} />
      ) : null}

      {card4 ? (
        <g aria-hidden="true">
          <Scaled x={A_BADGE.x} y={A_BADGE.y} base={12}>
            <circle r={11} fill="#FFF4DC" stroke="#C26A12" strokeWidth={1.8} />
            <text y={4.5} textAnchor="middle" fontSize={12} fontWeight={800} fill="#8A4400">
              A
            </text>
          </Scaled>
          <Scaled x={362} y={96} base={12}>
            <circle r={11} fill="#FFF4DC" stroke="#C26A12" strokeWidth={1.8} />
            <text y={4.5} textAnchor="middle" fontSize={12} fontWeight={800} fill="#8A4400">
              B
            </text>
          </Scaled>
          <Scaled x={445} y={146} base={12}>
            <rect x={-59} y={-12} width={118} height={24} rx={6} fill="#FFF4DC" stroke="#C26A12" strokeWidth={1.4} />
            <text y={4.5} textAnchor="middle" fontSize={12} fontWeight={800} fill="#8A4400">
              {IL["l1.c4.segmentBadge"]}
            </text>
          </Scaled>
          <Callout
            x={20}
            y={16}
            w={190}
            tone="info"
            title={IL["l1.c4.bulbCalloutTitle"]}
            sub={card4.glowing ? IL["l1.c4.bulbCalloutFirstGlow"] : card4.drifting ? IL["l1.c4.bulbCalloutDrift"] : IL["l1.c4.bulbCalloutOff"]}
            to={{ x: 300, y: 100 }}
          />
          <Callout
            x={620}
            y={16}
            w={170}
            anchor="end"
            title={IL["l1.c4.markerCalloutTitle"]}
            sub={card4.glowing ? IL["l1.c4.markerCalloutFirstGlow"] : card4.drifting ? IL["l1.c4.markerCalloutDrift"] : IL["l1.c4.markerCalloutOff"]}
          />
        </g>
      ) : null}

      {legendShown
        ? CLIP_IDS.map((id, i) => {
            const place = CLIP_LEGEND[id];
            const parts = clipParts(id);
            return (
              <g key={id} aria-hidden="true">
                {/* Plus-side entries keep the sheet's amber coding (Sheet C C6; Fable V10). */}
                <Callout x={place.box.x} y={place.box.y} w={150} anchor={place.box.anchor} tone={isPlusSide(id) ? "plus" : "plain"} title={`${i + 1}. ${parts.place}`} sub={parts.title} to={place.lead} />
                <Scaled x={place.badge.x} y={place.badge.y} base={11.5}>
                  <circle r={9} fill={isPlusSide(id) ? "#FBC66E" : "#FFFFFF"} stroke={isPlusSide(id) ? "#8A4B1F" : COLORS.ink} strokeWidth={1.6} />
                  <text y={4} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={COLORS.ink}>
                    {i + 1}
                  </text>
                </Scaled>
              </g>
            );
          })
        : null}

      {props.clipCallouts && !props.clipLegend && clips
        ? (open.length === 1 ? [open[0], open[0] === "lampIn" ? "lampOut" : open[0] === "lampOut" ? "lampIn" : isPlusSide(open[0]) ? "lampOut" : "lampIn"] : open.length === 0 ? ["lampIn", "lampOut"] : [])
            .map((id) => id as ClipId)
            .map((id) => {
              const isOpen = !bench.clips[id];
              const place = CLIP_CALLOUT[id];
              const parts = clipParts(id);
              return (
                <Callout
                  key={id}
                  x={place.x}
                  y={place.y}
                  w={164}
                  anchor={place.anchor}
                  tone={isOpen ? "danger" : "plain"}
                  title={isOpen ? (isPlusSide(id) ? IL["l1.c5.clipOpenPlus"] : IL["l1.c5.clipOpenMinus"]) : parts.title}
                  sub={isOpen ? (open.length === 1 && bench.switchClosed && bench.pct > 0 ? IL["l1.c5.clipOpenSub"] : IL["l1.c5.clipOpenNeutral"]) : open.length === 1 ? IL["l1.c5.clipClosedZero"] : parts.place}
                  to={calloutTarget(id, isOpen)}
                />
              );
            })
        : null}
    </Stage>
  );
}
