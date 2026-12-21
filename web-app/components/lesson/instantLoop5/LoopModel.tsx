"use client";

// Screens 3-5: the fort lamp's own parts unfolded into one flat rectangular loop. The same paired AA holder, two-pin
// bulb, switch and two wires as the cutaway, in the same order: battery + → plus-side wire → bulb → minus-side wire →
// switch → battery −. Six clips sit on the wires. Screen 3 traces four segments and flips the switch; Screen 4 shows
// Professor Ohmie's worked trace, which always stops at the loop's real gaps; Screen 5 shows one loose clip with no cue
// at all (every clip is drawn the same; only raised jaws and the bare gap differ), an opt-in side band for More help,
// and the restored fort book with the plastic or copper teaser once solved. On Screen 3 the path is traced by
// dragging a pressed pointer along the loop, by pressing the numbered buttons, or with the rail's step button.

import { useRef } from "react";
import { IL5 } from "@/lib/lesson/instantLoop5/contract";
import {
  HINT_REGION,
  LOOP,
  LOOP_CALLOUTS,
  LOOP_CLIPS,
  LOOP_CLIP_WIRE,
  LOOP_H,
  LOOP_JAW_POSE,
  LOOP_W,
  SOLVED_INSETS,
  TRACE_HITS,
  TRACE_PATHS,
  hintCenterline,
  loopJawHit,
  loopSwitchHit,
  polylineD,
  profTrace,
  traceDragHit,
  type Pt,
} from "@/lib/lesson/instantLoop5/geometry";
import { CLIP_IDS, CLIP_NAMES, GUIDED_CLIP, SEGMENT_NAMES, TRACE_SEGMENTS, isPlusSide, loopLit, type ClipId, type Loop } from "@/lib/lesson/instantLoop5/lesson";
import { AAHolder, Bulb, COLORS, Callout, ClipArt, ClipHit, GlowDefs, Label, Stage, Wire, at, useStageScale } from "./art";
import { FortArt } from "./FortScene";

const PIVOT = LOOP.pivot;
const CONTACT = LOOP.switchContact;
const sideOf = (id: ClipId): "plus" | "minus" => (isPlusSide(id) ? "plus" : "minus");
const clipsOn = (loop: Loop, wire: "plus" | "minusA" | "minusB") => CLIP_IDS.filter((id) => LOOP_CLIP_WIRE[id] === wire).map((id) => ({ point: LOOP_CLIPS[id], open: !loop.clips[id] }));

function SwitchHit({ checked, locked, inert, clips, onToggle }: { checked: boolean; locked: boolean; inert: boolean; clips: boolean; onToggle: () => void }) {
  const scale = useStageScale();
  const box = loopSwitchHit(scale, clips);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={IL5["il5.s3.switchAria"]}
      aria-disabled={locked || undefined}
      tabIndex={inert ? -1 : undefined}
      className="il-hit il-hit-switch"
      data-control="switch"
      style={at(LOOP.switchCenter.x, box.cy, LOOP_W, LOOP_H, box.w, box.h)}
      onClick={() => {
        if (!locked) onToggle();
      }}
    />
  );
}

/** A highlighted run of the loop: a thin trace line in a white casing down the middle of the wire, so the amber or
 * slate jacket stays in view on both sides of it. */
function TracePath({ d, sweep = false, index }: { d: string; sweep?: boolean; index?: number }) {
  return (
    <g className="il5-trace" data-trace={index}>
      <path d={d} fill="none" stroke="#FFFFFF" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className={sweep ? "il5-sweep" : undefined} />
      <path d={d} fill="none" stroke={COLORS.trace} strokeWidth={3.2} strokeLinejoin="round" strokeLinecap="round" pathLength={1} className={sweep ? "il5-sweep" : undefined} />
    </g>
  );
}

/** Screen 5 solved: the fort book lit again, and a clip on bare copper (lit) beside a clip on the plastic jacket (dark). */
function SolvedInsets() {
  const { fort, teaser } = SOLVED_INSETS;
  const mid = teaser.x + teaser.w / 2;
  const y = teaser.y + 42;
  const clip = (x: number) => (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-13} y={-8} width={26} height={16} rx={4} fill={COLORS.minusJacket} stroke={COLORS.minusEdge} strokeWidth={1.4} />
      <path d="M 13 -8 L 19 -3 L 13 -1 M 13 8 L 19 3 L 13 1" fill="#B8BEC6" stroke="#22262C" strokeWidth={1} />
    </g>
  );
  const miniBulb = (x: number, lit: boolean) => (
    <g data-teaser-bulb={lit ? "lit" : "dark"}>
      {lit ? [-150, -90, -30].map((deg) => <line key={deg} x1={x + Math.cos((deg * Math.PI) / 180) * 12} y1={teaser.y + 20 + Math.sin((deg * Math.PI) / 180) * 12} x2={x + Math.cos((deg * Math.PI) / 180) * 17} y2={teaser.y + 20 + Math.sin((deg * Math.PI) / 180) * 17} stroke="#B86E00" strokeWidth={2} strokeLinecap="round" />) : null}
      <circle cx={x} cy={teaser.y + 20} r={8.5} fill={lit ? "#FFE48A" : "#EEF2F5"} stroke={lit ? "#B86E00" : "#6E757D"} strokeWidth={1.8} />
      <rect x={x - 5} y={teaser.y + 28} width={10} height={6} rx={1.5} fill="#DCE7E1" stroke="#5F7A6C" strokeWidth={1} />
    </g>
  );
  const wire = (x0: number, bareFrom: number, x1: number) => (
    <>
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={COLORS.copperEdge} strokeWidth={9} />
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={COLORS.copper} strokeWidth={6} />
      <line x1={x0} y1={y} x2={bareFrom} y2={y} stroke={COLORS.plusEdge} strokeWidth={13} />
      <line x1={x0} y1={y} x2={bareFrom} y2={y} stroke={COLORS.plusJacket} strokeWidth={10} />
    </>
  );
  return (
    <g aria-hidden="true" className="il5-insets">
      <svg x={fort.x} y={fort.y} width={fort.w} height={fort.h} viewBox="110 236 590 320" preserveAspectRatio="xMidYMid slice" className="il5-inset-fort">
        <FortArt lit />
      </svg>
      <rect x={fort.x} y={fort.y} width={fort.w} height={fort.h} rx={4} fill="none" stroke="#1A2240" strokeWidth={3} />
      <rect x={teaser.x} y={teaser.y} width={teaser.w} height={teaser.h} rx={8} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.4} className="il5-inset-teaser" />
      <line x1={mid} y1={teaser.y + 8} x2={mid} y2={teaser.y + teaser.h - 8} stroke={COLORS.labelEdge} strokeWidth={1.4} strokeDasharray="3 3" />
      {/* Clip biting bare copper: lit */}
      {wire(teaser.x + 10, teaser.x + 30, teaser.x + 83)}
      {clip(teaser.x + 60)}
      {miniBulb(teaser.x + 92, true)}
      {/* Clip biting the plastic jacket: dark */}
      {wire(mid + 10, mid + 60, mid + 82)}
      {clip(mid + 30)}
      {miniBulb(mid + 92, false)}
    </g>
  );
}

export interface LoopModelProps {
  loop: Loop;
  screen: "s3" | "s4" | "s5";
  label: string;
  /** Switch and clips take no input. */
  locked: boolean;
  /** Screen 3: segments traced so far. */
  traced?: number;
  onSegment?: (index: number) => void;
  /** Screen 4: Professor's worked trace step, and whether its step 2 sweep has reached the gap. */
  profStep?: 0 | 1 | 2;
  profDone?: boolean;
  /** Screen 4: the worked trace is shown as static highlights (it began under reduced motion, or motion is reduced now). */
  profStatic?: boolean;
  /** Screen 5 More help: the wire run to band. Never a single clip. */
  hintRegion?: "plus" | "minus" | null;
  /** Screen 5 solved: show the fort book and the teaser. */
  solved?: boolean;
  onSwitch: () => void;
  onClip: (clip: ClipId) => void;
}

export function LoopModel({ loop, screen, label, locked, traced = 0, onSegment, profStep = 0, profDone = false, profStatic = false, hintRegion = null, solved = false, onSwitch, onClip }: LoopModelProps) {
  const lit = loopLit(loop);
  // The blade hangs from the pivot (where the bulb's wire arrives) and swings in off the contact when the switch opens.
  const angle = loop.switchClosed ? 0 : -24;
  const tip = { x: PIVOT.x + Math.sin((angle * Math.PI) / 180) * LOOP.bladeLength, y: PIVOT.y + Math.cos((angle * Math.PI) / 180) * LOOP.bladeLength };
  const clipsLive = screen !== "s3";
  const scale = useRef(1);

  // Screen 3 drag trace: while a pointer is pressed, each segment is traced as the pointer passes over it, in loop
  // order only. The move is walked in small steps so a fast drag cannot jump a segment.
  const drag = useRef<{ last: Pt; next: number } | null>(null);
  const onPress =
    screen === "s3" && onSegment
      ? (point: Pt, phase: "down" | "move" | "up") => {
          if (phase === "up") {
            drag.current = null;
            return;
          }
          // A move counts only inside a press that began on the stage (the Stage passes one pointer's pressed moves).
          if (phase === "down") drag.current = { last: point, next: traced };
          const state = drag.current;
          if (!state) return;
          state.next = Math.max(state.next, traced);
          const steps = Math.max(1, Math.ceil(Math.hypot(point.x - state.last.x, point.y - state.last.y) / 6));
          for (let i = 1; i <= steps && state.next < TRACE_SEGMENTS; i += 1) {
            const p = { x: state.last.x + ((point.x - state.last.x) * i) / steps, y: state.last.y + ((point.y - state.last.y) * i) / steps };
            if (traceDragHit(state.next, p, scale.current)) {
              onSegment(state.next);
              state.next += 1;
            }
          }
          state.last = point;
        }
      : undefined;

  const overlay = (
    <>
      <ScaleProbe target={scale} />
      {/* A locked bench (before and during the worked trace, a finished Screen 4, a solved or skipped Screen 5) takes
          no input, so its switch and clips leave the Tab order. */}
      <SwitchHit checked={loop.switchClosed} locked={locked} inert={locked} clips={clipsLive} onToggle={onSwitch} />
      {clipsLive ? <ClipHits loop={loop} locked={locked} inert={locked} onClip={onClip} /> : null}
      {screen === "s3"
        ? TRACE_HITS.map((p, i) => (
            <button
              key={i}
              type="button"
              className="il-hit il-hit-seg"
              data-seg={i}
              aria-label={SEGMENT_NAMES[i]}
              aria-pressed={i < traced}
              aria-disabled={i !== traced || undefined}
              style={at(p.x, p.y, LOOP_W, LOOP_H, 44, 44)}
              onClick={() => {
                if (i === traced) onSegment?.(i);
              }}
            />
          ))
        : null}
    </>
  );

  return (
    <Stage width={LOOP_W} height={LOOP_H} label={label} overlay={overlay} className="il5-loop" onPress={onPress}>
      <GlowDefs />
      <AAHolder tx={LOOP.batteryPlus.x} topY={LOOP.batteryPlus.y} gap={LOOP.batteryMinus.y - LOOP.batteryPlus.y} lip={6} />

      {/* Switch housing, wires, contacts and blade */}
      <rect x={LOOP.housing.x} y={LOOP.housing.y} width={LOOP.housing.w} height={LOOP.housing.h} rx={12} fill="#ECE8DE" stroke="#9B958A" strokeWidth={1.6} aria-hidden="true" />
      <Wire points={LOOP.plus} side="plus" clips={clipsOn(loop, "plus")} />
      <Wire points={LOOP.minusA} side="minus" clips={clipsOn(loop, "minusA")} />
      <Wire points={LOOP.minusB} side="minus" clips={clipsOn(loop, "minusB")} />
      <g aria-hidden="true">
        <circle cx={CONTACT.x} cy={CONTACT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
        <line x1={PIVOT.x} y1={PIVOT.y} x2={tip.x} y2={tip.y} stroke="#2F3440" strokeWidth={7} strokeLinecap="round" className="il-blade" />
        <circle cx={PIVOT.x} cy={PIVOT.y} r={7} fill="#C9A227" stroke="#6E5A12" strokeWidth={1.5} />
      </g>
      <Bulb cx={LOOP.bulb.cx} cy={LOOP.bulb.cy} r={LOOP.bulb.r} lit={lit} socket={LOOP.bulb.socket} />

      {/* Screen 5 More help: the whole run on one side of the bulb */}
      {screen === "s5" && hintRegion ? (
        <g aria-hidden="true" className="il5-hint-region" data-hint-region={hintRegion}>
          {/* The band and its centre line are both cut at every open clip on the run: neither bridges a gap. */}
          {hintCenterline(hintRegion, loop).map((run, i) => (
            <path key={`band-${i}`} className="il5-hint-band" d={polylineD(run)} fill="none" stroke={COLORS.target} strokeOpacity={0.3} strokeWidth={34} strokeLinejoin="round" strokeLinecap="butt" />
          ))}
          {hintCenterline(hintRegion, loop).map((run, i) => (
            <path key={i} className="il5-hint-line" d={polylineD(run)} fill="none" stroke={COLORS.trace} strokeWidth={1.6} strokeDasharray="6 5" strokeLinejoin="round" opacity={0.9} />
          ))}
        </g>
      ) : null}

      {CLIP_IDS.map((id) => (
        <ClipArt key={id} id={id} point={LOOP_CLIPS[id]} side={sideOf(id)} open={!loop.clips[id]} pose={LOOP_JAW_POSE[id]} dim={false} />
      ))}

      {/* Screen 3: the traced path, one segment at a time; the blade belongs to segment 4 */}
      {screen === "s3" ? (
        <g aria-hidden="true">
          {TRACE_PATHS.map((points, i) => (i < traced ? <TracePath key={i} index={i} d={i === 3 ? `M ${PIVOT.x} ${PIVOT.y} L ${tip.x} ${tip.y} ${polylineD(points)}` : polylineD(points)} /> : null))}
          {TRACE_HITS.map((p, i) => {
            const done = i < traced;
            const next = i === traced;
            return (
              <g key={i} className="il5-seg-badge" data-state={done ? "done" : next ? "next" : "todo"}>
                <circle cx={p.x} cy={p.y} r={next ? 13 : 11} fill={done ? COLORS.trace : "#FFFFFF"} stroke={COLORS.trace} strokeWidth={next ? 3 : 1.6} strokeDasharray={done || next ? undefined : "3 3"} />
                <Label x={p.x} y={p.y + 4.5} textAnchor="middle" size={12.5} fontWeight={800} fill={done ? "#FFFFFF" : COLORS.trace}>
                  {i + 1}
                </Label>
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Screen 4: Professor's worked trace. Step 1 rings the switch; step 2 runs from each battery end up to the first
          real gap it meets, for the loop as it stands. The ring marks the loose return clip only while it is open. */}
      {screen === "s4" && profStep === 1 ? (
        <rect aria-hidden="true" className="il5-prof-switch" x={LOOP.housing.x - 7} y={LOOP.housing.y - 7} width={LOOP.housing.w + 14} height={LOOP.housing.h + 14} rx={17} fill="none" stroke={COLORS.trace} strokeWidth={3.5} />
      ) : null}
      {screen === "s4" && profStep === 2 ? (
        <g aria-hidden="true" className="il5-prof-trace">
          {profTrace(loop).map((points, i) => (
            <TracePath key={i} d={polylineD(points)} sweep={!profDone && !profStatic} />
          ))}
          {profDone && !loop.clips[GUIDED_CLIP] ? (
            <g className="il5-target">
              <circle cx={LOOP_CLIPS[GUIDED_CLIP].x} cy={LOOP_CLIPS[GUIDED_CLIP].y - 6} r={31} fill="none" stroke="#FFFFFF" strokeWidth={6} />
              <circle cx={LOOP_CLIPS[GUIDED_CLIP].x} cy={LOOP_CLIPS[GUIDED_CLIP].y - 6} r={31} fill="none" stroke={COLORS.target} strokeWidth={3} />
            </g>
          ) : null}
        </g>
      ) : null}

      {screen === "s5" && solved ? <SolvedInsets /> : null}

      <Callout {...LOOP_CALLOUTS.holder} title={IL5["il5.canvas.holderTitle"]} sub={IL5["il5.canvas.holderRating"]} />
      <Callout {...LOOP_CALLOUTS.switch} title={loop.switchClosed ? IL5["il5.canvas.modelSwitchOn"] : IL5["il5.canvas.modelSwitchOff"]} />
    </Stage>
  );
}

/** Reads the stage scale (the overlay sits inside the Stage) for the drag trace. */
function ScaleProbe({ target }: { target: { current: number } }) {
  target.current = useStageScale();
  return null;
}

function ClipHits({ loop, locked, inert, onClip }: { loop: Loop; locked: boolean; inert: boolean; onClip: (clip: ClipId) => void }) {
  const scale = useStageScale();
  return (
    <>
      {CLIP_IDS.map((id) => (
        <ClipHit
          key={id}
          id={id}
          point={LOOP_CLIPS[id]}
          label={CLIP_NAMES[id]}
          on={loop.clips[id]}
          locked={locked}
          inert={inert}
          jaw={loop.clips[id] ? null : loopJawHit(id, scale)}
          stageW={LOOP_W}
          stageH={LOOP_H}
          onToggle={() => onClip(id)}
        />
      ))}
    </>
  );
}
