"use client";

// Card 2 (Sheet A v4.2 Rows 2-4, Sheet C C1-C2, C7): the fort lamp magnified into a cutaway. Two horizontal AA cells
// in series with opposite orientations and a visible bridge (top cell − to bottom cell +), + to bulb (left contact) to
// base switch (right contact side) to −, the switch blade the only gap. Before the learner commits, a hatched cover
// sleeve hides the wire interior: no electrons exist in the DOM or the accessibility tree until then.

import { IL } from "@/lib/lesson/instantLoop/contract";
import type { Pt } from "@/lib/lesson/instantLoop/path";
import { polylineD } from "@/lib/lesson/instantLoop/path";
import { LAMP, LAMP_TRACKS } from "@/lib/lesson/instantLoop/geometry";
import {
  Bulb,
  Callout,
  Copper,
  DriftChevron,
  EBadge,
  Electrons,
  GlowDefs,
  Label,
  Rocker,
  Scaled,
  Stage,
  at,
  useCircuit,
} from "./parts";


/** "Two AA cells in series": its leader runs to the top cell's right end from the box side, so it never passes behind
 * the "Series connection" box below it at any stage scale (Design.md P2 #8; test in callouts.test.ts). */
export const HOLDER_CALLOUT = { x: 14, y: 288, w: 186, to: { x: 244, y: 446 }, exit: "side" } as const;
export const BRIDGE_CALLOUT = { x: 14, y: 346, w: 192, to: { x: 112, y: 476 } } as const;
/** Card 2 left-stem drift chevron (length 40, vertical) and its e⁻ badge, kept above HOLDER_CALLOUT at every scale. */
export const LEFT_STEM_CHEVRON = { x: 252, y: 262 } as const;
export const LEFT_STEM_BADGE = { x: 240, y: 228 } as const;
export const LAMP_W = 600;
export const LAMP_H = 612;

const PIVOT: Pt = LAMP.pivot;
const CONTACT: Pt = LAMP.contact;
const ROCKER: Pt = LAMP.rocker;

function Cell({ x, y, plusLeft }: { x: number; y: number; plusLeft: boolean }) {
  const w = 112;
  const h = 28;
  const capW = 26;
  const capX = plusLeft ? x : x + w - capW;
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx={5} fill="#1F2A44" stroke="#0F1626" strokeWidth={1.5} />
      <rect x={capX} y={y} width={capW} height={h} rx={4} fill="#E8902E" stroke="#8A4B1F" strokeWidth={1.2} />
      <rect x={plusLeft ? x - 6 : x + w} y={y + 9} width={6} height={10} rx={2} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <text x={capX + capW / 2} y={y + 19} textAnchor="middle" fontSize={15} fontWeight={800} fill="#2A1A08">
        {IL["l1.canvas.symbolPlus"]}
      </text>
      <text x={plusLeft ? x + w - 10 : x + 10} y={y + 19} textAnchor="middle" fontSize={15} fontWeight={800} fill="#FFFFFF">
        {IL["l1.canvas.symbolMinus"]}
      </text>
      <Label x={plusLeft ? x + capW + (w - capW - 18) / 2 : x + 18 + (w - capW - 18) / 2} y={y + 18} textAnchor="middle" size={10.5} fontWeight={700} fill="#FFFFFF">
        {IL["l1.canvas.cellLabel"]}
      </Label>
    </g>
  );
}

/** A coil spring from x to x + amp (amp may be negative), touching the cell's − end at its far side. */
function Spring({ x, y, amp = 8 }: { x: number; y: number; amp?: number }) {
  const d = `M ${x} ${y - 8} ${Array.from({ length: 6 }, (_, i) => `L ${x + (i % 2 === 0 ? amp : 0)} ${y - 8 + (i + 1) * 2.7}`).join(" ")}`;
  return <path d={d} fill="none" stroke="#8C939C" strokeWidth={2} aria-hidden="true" />;
}

export function LampCutaway({
  on,
  veiled,
  locked,
  paused,
  reduced,
  onToggle,
  switchLabel,
}: {
  on: boolean;
  veiled: boolean;
  /** The switch is inert (veiled predict). */
  locked: boolean;
  paused: boolean;
  reduced: boolean;
  onToggle: () => void;
  switchLabel: string;
}) {
  const circuit = useCircuit(LAMP_TRACKS);
  const drift = on ? 1 : 0;
  const bladeAngle = on ? 0 : -24;
  const bladeTip = {
    x: PIVOT.x + Math.cos((bladeAngle * Math.PI) / 180) * (CONTACT.x - PIVOT.x),
    y: PIVOT.y + Math.sin((bladeAngle * Math.PI) / 180) * (CONTACT.x - PIVOT.x),
  };
  const plungerTopY = PIVOT.y + Math.tan((bladeAngle * Math.PI) / 180) * (ROCKER.x - PIVOT.x);
  const label = veiled ? IL["l1.c2.sceneAriaVeiled"] : on ? IL["l1.c2.sceneAriaLit"] : IL["l1.c2.sceneAriaOff"];

  return (
    <Stage
      width={LAMP_W}
      height={LAMP_H}
      label={label}
      className="il-cutaway"
      overlay={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={switchLabel}
          aria-disabled={locked || undefined}
          className="il-hit il-hit-rocker"
          style={at(ROCKER.x, ROCKER.y, LAMP_W, LAMP_H, 124, 70)}
          onClick={() => {
            if (!locked) onToggle();
          }}
        />
      }
    >
      <GlowDefs />
      {/* Shade (translucent, tapered), warm when lit */}
      <path
        d="M 236 34 L 364 34 L 494 196 Q 300 226 106 196 Z"
        fill={on ? "#FBE3A0" : "#D8D3C8"}
        fillOpacity={on ? 0.55 : 0.4}
        stroke={on ? "#D9A13B" : "#8A847A"}
        strokeWidth={2}
        strokeLinejoin="round"
        className="il-fade-fill"
      />
      <Bulb cx={300} cy={150} r={34} glow={on ? 1 : 0} socket={{ left: 272.5, right: 327.5, top: 186, bottom: 230 }} />

      {/* Stem sleeve and base housing (cutaway) */}
      <rect x={258} y={230} width={84} height={156} rx={8} fill="#EFEBE2" fillOpacity={0.75} stroke="#9B958A" strokeWidth={1.5} />
      <path d="M 120 386 L 480 386 Q 496 386 500 400 L 520 566 Q 522 580 506 580 L 94 580 Q 78 580 80 566 L 100 400 Q 104 386 120 386 Z" fill="#E7E2D7" stroke="#6E685F" strokeWidth={2.4} />

      {/* Battery holder: two AA cells, opposite orientations, bridge on the left */}
      <rect x={104} y={428} width={170} height={104} rx={10} fill="#F6F3EC" stroke="#8C8577" strokeWidth={1.6} />
      <Cell x={136} y={446} plusLeft={false} />
      <Cell x={136} y={488} plusLeft />
      {/* Top cell − (left end, x 136): the spring spans x 126 to 136 so the bridge reaches the cell through it. */}
      <Spring x={126} y={460} amp={10} />
      {/* Bottom cell − (right end, x 248): the spring starts at the cell and runs into the copper start (x 258). */}
      <Spring x={248} y={502} amp={10} />
      <rect x={248} y={450} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <rect x={124} y={492} width={6} height={20} rx={1.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1} />
      <path d="M 128 452 L 112 452 L 112 502 L 126 502" fill="none" stroke="#C99A1E" strokeWidth={5} strokeLinejoin="round" />

      {/* Copper paths: + to bulb, bulb to switch, switch to − */}
      {LAMP_TRACKS.map((points, i) => (
        <Copper key={i} points={points} />
      ))}

      {/* Base switch: knife blade (the only gap when off), nylon plunger to the rocker */}
      <line x1={ROCKER.x} y1={ROCKER.y - 26} x2={ROCKER.x} y2={plungerTopY + 4} stroke="#F7F5EF" strokeWidth={8} />
      <line x1={ROCKER.x} y1={ROCKER.y - 26} x2={ROCKER.x} y2={plungerTopY + 4} stroke="#B9B3A6" strokeWidth={1} strokeDasharray="0" />
      <circle cx={CONTACT.x} cy={CONTACT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
      <line x1={PIVOT.x} y1={PIVOT.y} x2={bladeTip.x} y2={bladeTip.y} stroke="#2F3440" strokeWidth={7} strokeLinecap="round" className="il-blade" />
      <circle cx={PIVOT.x} cy={PIVOT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
      <Rocker x={ROCKER.x} y={ROCKER.y} scale={1.95} on={on} dim={locked} />

      {veiled ? (
        <g aria-hidden="true">
          {LAMP_TRACKS.map((points, i) => (
            <g key={i}>
              <path d={polylineD(points)} fill="none" stroke="#4E5868" strokeWidth={28} strokeLinejoin="round" strokeLinecap="round" />
              <path d={polylineD(points)} fill="none" stroke="url(#il-hatch)" strokeWidth={24} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}
          {[
            { x: 280, y: 330 },
            { x: 320, y: 330 },
            { x: 392, y: 554 },
          ].map((p) => (
            <Scaled key={`${p.x}-${p.y}`} x={p.x} y={p.y} base={12}>
              <circle r={9} fill="#FFFFFF" stroke="#4E5868" strokeWidth={1.6} />
              <text y={4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#2F3440">
                ?
              </text>
            </Scaled>
          ))}
        </g>
      ) : (
        <>
          <Electrons circuit={circuit} spacing={17} drift={drift} speed={26} paused={paused} reduced={reduced} ticks={paused || reduced} marker={null} />
          {on ? (
            <g aria-hidden="true">
              {/* Left stem: chevron and e⁻ sit above the holder callout, which grows at short heights (Astra, Darren P2-1). */}
              <DriftChevron x={LEFT_STEM_CHEVRON.x} y={LEFT_STEM_CHEVRON.y} angle={90} length={40} />
              <EBadge x={LEFT_STEM_BADGE.x} y={LEFT_STEM_BADGE.y} />
              <DriftChevron x={348} y={330} angle={-90} length={40} />
              <EBadge x={360} y={364} />
              <DriftChevron x={410} y={596} angle={0} length={60} tag />
            </g>
          ) : null}
        </>
      )}

      <Callout x={372} y={92} w={178} title={IL["l1.canvas.socketTitle"]} sub={IL["l1.canvas.socketSub"]} to={{ x: 328, y: 200 }} />
      <Callout {...HOLDER_CALLOUT} title={IL["l1.canvas.holderTitle"]} sub={IL["l1.canvas.holderRating"]} />
      <Callout {...BRIDGE_CALLOUT} title={IL["l1.canvas.bridgeLabel"]} />
      <Callout x={586} y={346} w={138} anchor="end" title={on ? IL["l1.canvas.switchOn"] : IL["l1.canvas.switchOff"]} to={{ x: 420, y: 440 }} />
    </Stage>
  );
}
