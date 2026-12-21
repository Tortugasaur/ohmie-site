"use client";

// Screen 2 (Sheet A v4.2 Rows 2-4): the same fort lamp magnified 1.95x and cut away. Two AA cells in series in the
// base, the plus-side wire up the left of the stem to the bulb's left pad, the minus-side wire from the right pad down
// through the base switch to battery minus. Each wire has one quick-disconnect clip; both and the rocker are real HTML
// switches over the art. Nothing is hidden and nothing moves along the wires.

import { IL5 } from "@/lib/lesson/instantLoop5/contract";
import { CUT_H, CUT_W, CUTAWAY, CUTAWAY_CALLOUTS, WIRE_CLIPS, WIRE_JAW_POSE, openJawBox } from "@/lib/lesson/instantLoop5/geometry";
import { WIRE_IDS, WIRE_NAMES, lampLit, type Lamp, type WireId } from "@/lib/lesson/instantLoop5/lesson";
import { AAHolder, Bulb, Callout, ClipArt, ClipHit, GlowDefs, Rocker, Stage, Wire, at } from "./art";

const { ox: OX, pivot: PIVOT, contact: CONTACT, rocker: ROCKER } = CUTAWAY;

export function LampCutaway({
  lamp,
  locked,
  onSwitch,
  onWire,
}: {
  lamp: Lamp;
  /** Predict and Why?: the rocker and both clips are shown but take no input. */
  locked: boolean;
  onSwitch: () => void;
  onWire: (wire: WireId) => void;
}) {
  const on = lamp.switchClosed;
  const lit = lampLit(lamp);
  const bladeAngle = on ? 0 : -24;
  const reach = CONTACT.x - PIVOT.x;
  const bladeTip = { x: PIVOT.x + Math.cos((bladeAngle * Math.PI) / 180) * reach, y: PIVOT.y + Math.sin((bladeAngle * Math.PI) / 180) * reach };
  const plungerTopY = PIVOT.y + Math.tan((bladeAngle * Math.PI) / 180) * (ROCKER.x - PIVOT.x);
  const { bulb } = CUTAWAY;

  return (
    <Stage
      width={CUT_W}
      height={CUT_H}
      label={lit ? IL5["il5.s2.sceneAriaLit"] : IL5["il5.s2.sceneAriaDark"]}
      className="il-cutaway"
      overlay={
        <>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={IL5["il5.s1.switchAria"]}
            aria-disabled={locked || undefined}
            className="il-hit il-hit-rocker"
            data-control="switch"
            style={at(ROCKER.x, ROCKER.y, CUT_W, CUT_H, CUTAWAY.rockerHit.w, CUTAWAY.rockerHit.h)}
            onClick={() => {
              if (!locked) onSwitch();
            }}
          />
          {WIRE_IDS.map((id) => (
            <ClipHit
              key={id}
              id={id}
              point={WIRE_CLIPS[id]}
              label={WIRE_NAMES[id]}
              on={lamp.wires[id]}
              locked={locked}
              jaw={lamp.wires[id] ? null : openJawBox(WIRE_CLIPS[id], WIRE_JAW_POSE[id])}
              stageW={CUT_W}
              stageH={CUT_H}
              onToggle={() => onWire(id)}
            />
          ))}
        </>
      }
    >
      <GlowDefs />
      {/* Shade (translucent, tapered), warm when lit */}
      <path
        d={`M ${236 + OX} 34 L ${364 + OX} 34 L ${494 + OX} 196 Q ${300 + OX} 226 ${106 + OX} 196 Z`}
        fill={lit ? "#FBE3A0" : "#D8D3C8"}
        fillOpacity={lit ? 0.55 : 0.4}
        stroke={lit ? "#D9A13B" : "#8A847A"}
        strokeWidth={2}
        strokeLinejoin="round"
        className="il-fade-fill"
      />
      <Bulb cx={bulb.cx} cy={bulb.cy} r={bulb.r} lit={lit} socket={bulb.socket} />

      {/* Stem sleeve and base housing (cutaway) */}
      <rect x={258 + OX} y={230} width={84} height={156} rx={8} fill="#EFEBE2" fillOpacity={0.75} stroke="#9B958A" strokeWidth={1.5} />
      <path
        transform={`translate(${OX} 0)`}
        d="M 120 386 L 480 386 Q 496 386 500 400 L 520 566 Q 522 580 506 580 L 94 580 Q 78 580 80 566 L 100 400 Q 104 386 120 386 Z"
        fill="#E7E2D7"
        stroke="#6E685F"
        strokeWidth={2.4}
      />

      <AAHolder tx={254 + OX} topY={460} gap={42} lip={20} />

      <Wire points={[...CUTAWAY.plus]} side="plus" clips={[{ point: WIRE_CLIPS.plus, open: !lamp.wires.plus }]} />
      <Wire points={[...CUTAWAY.minusA]} side="minus" clips={[{ point: WIRE_CLIPS.minus, open: !lamp.wires.minus }]} />
      <Wire points={[...CUTAWAY.minusB]} side="minus" />

      {/* Base switch: knife blade (a gap when off), nylon plunger down to the rocker */}
      <g aria-hidden="true">
        <line x1={ROCKER.x} y1={ROCKER.y - 26} x2={ROCKER.x} y2={plungerTopY + 4} stroke="#F7F5EF" strokeWidth={8} />
        <line x1={ROCKER.x} y1={ROCKER.y - 26} x2={ROCKER.x} y2={plungerTopY + 4} stroke="#B9B3A6" strokeWidth={1} />
        <circle cx={CONTACT.x} cy={CONTACT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
        <line x1={PIVOT.x} y1={PIVOT.y} x2={bladeTip.x} y2={bladeTip.y} stroke="#2F3440" strokeWidth={7} strokeLinecap="round" className="il-blade" />
        <circle cx={PIVOT.x} cy={PIVOT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
      </g>
      <Rocker x={ROCKER.x} y={ROCKER.y} scale={1.95} on={on} dim={locked} />

      {WIRE_IDS.map((id) => (
        <ClipArt key={id} id={id} point={WIRE_CLIPS[id]} side={id} open={!lamp.wires[id]} pose={WIRE_JAW_POSE[id]} dim={false} />
      ))}

      <Callout {...CUTAWAY_CALLOUTS.insulator} title={IL5["il5.canvas.insulator"]} />
      <Callout {...CUTAWAY_CALLOUTS.socket} title={IL5["il5.canvas.socketTitle"]} sub={IL5["il5.canvas.socketSub"]} />
      <Callout {...CUTAWAY_CALLOUTS.plusWire} title={IL5["il5.canvas.plusWire"]} />
      <Callout {...CUTAWAY_CALLOUTS.minusWire} title={IL5["il5.canvas.minusWire"]} />
      <Callout {...CUTAWAY_CALLOUTS.holder} title={IL5["il5.canvas.holderTitle"]} sub={IL5["il5.canvas.holderRating"]} />
      <Callout {...CUTAWAY_CALLOUTS.bridge} title={IL5["il5.canvas.bridgeLabel"]} />
      <Callout {...CUTAWAY_CALLOUTS.baseSwitch} title={on ? IL5["il5.canvas.baseSwitchOn"] : IL5["il5.canvas.baseSwitchOff"]} />
    </Stage>
  );
}
