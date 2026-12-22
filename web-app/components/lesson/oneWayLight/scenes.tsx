"use client";

// The One-Way Light: the three stage scenes. Each is SVG art with real HTML controls laid over it in the same
// aspect-locked box (the Instant Loop Stage).
//   BenchScene  Screen 1: the fort bulb station beside the protected LED tester
//   LoopScene   Screens 2, 4 and 5: the tester as one loop, turned as a whole on Screen 5
//   ClueScene   Screen 3: a magnified untrimmed LED with three clue buttons, beside the tester

import type { ReactNode } from "react";
import { L3 } from "@/lib/lesson/oneWayLight/contract";
import {
  CLIP_MIN_PX,
  CLUE_MIN_PX,
  FLIP_MIN_PX,
  S1,
  S3,
  SMALL_PROTECTION,
  STAGE_H,
  STAGE_W,
  SWITCH_HIT,
  clipCenter,
  frameTransform,
  jawBox,
  ledHitCenter,
  loopLabels,
  s1BulbWires,
  switchCenter,
  type Box,
  type PartId,
  type Placement,
  type Pt,
} from "@/lib/lesson/oneWayLight/geometry";
import { CLUE_BUTTONS, CLUE_IDS, CLUE_LABELS, type ClipId, type ClueId, type Lamp, type LedWay, type Tester } from "@/lib/lesson/oneWayLight/lesson";
import { Bulb, COLORS, Callout, GlowDefs, Label, Stage, Wire, at as over, useStageScale } from "../instantLoop5/art";
import { Doorway, HolderArt, INK, LedArt, LoopLabel, LoopMarks, LoopRocker, PlusSweep, Ring, SwitchHousing, Teaser, TesterArt, useTurned, type RingKind } from "./art";

// ── Controls ─────────────────────────────────────────────────────────────────────

function SwitchButton({ at, on, locked, label, id, onToggle }: { at: Placement; on: boolean; locked: boolean; label: string; id: string; onToggle: () => void }) {
  const center = switchCenter(at);
  // The button is SWITCH_HIT of the loop's units and never under SWITCH_MIN_PX (the shared min-width), so on a large
  // stage its border clears the rocker's paddles.
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-disabled={locked || undefined}
      className="il-hit il-hit-switch"
      data-control={id}
      style={over(center.x, center.y, STAGE_W, STAGE_H, SWITCH_HIT * at.k, SWITCH_HIT * at.k)}
      onClick={() => {
        if (!locked) onToggle();
      }}
    />
  );
}

/** A worded stage button (Flip fort bulb, Flip LED around, Flip LED orientation). */
function WordedButton({ center, text, locked, id, onPress }: { center: Pt; text: string; locked: boolean; id: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="owl-stage-btn"
      data-control={id}
      aria-disabled={locked || undefined}
      style={{ left: `${(center.x / STAGE_W) * 100}%`, top: `${(center.y / STAGE_H) * 100}%` }}
      onClick={() => {
        if (!locked) onPress();
      }}
    >
      {text}
    </button>
  );
}

/** One wire clip: a real button on the clip's spot. An open clip's raised jaw takes clicks for the same button. */
function ClipButton({ id, center, jaw, name, on, locked, asSwitch, onToggle }: { id: ClipId; center: Pt; jaw: Box; name: string; on: boolean; locked: boolean; asSwitch: boolean; onToggle: () => void }) {
  const scale = useStageScale();
  return (
    <button
      type="button"
      role={asSwitch ? "switch" : undefined}
      aria-checked={asSwitch ? on : undefined}
      aria-label={name}
      aria-disabled={locked || undefined}
      className="il-hit il-hit-clip"
      data-open={!on || undefined}
      data-clip={id}
      style={over(center.x, center.y, STAGE_W, STAGE_H, CLIP_MIN_PX, CLIP_MIN_PX)}
      onClick={() => {
        if (!locked) onToggle();
      }}
    >
      {!on ? (
        <span
          className="il-hit-jaw"
          aria-hidden="true"
          style={{
            left: `calc(50% + ${((jaw.left - center.x) * scale).toFixed(2)}px)`,
            top: `calc(50% + ${((jaw.top - center.y) * scale).toFixed(2)}px)`,
            width: `${((jaw.right - jaw.left) * scale).toFixed(2)}px`,
            height: `${((jaw.bottom - jaw.top) * scale).toFixed(2)}px`,
          }}
        />
      ) : null}
    </button>
  );
}

// ── Screen 1 ─────────────────────────────────────────────────────────────────────

export interface BenchSceneProps {
  label: string;
  lamp: Lamp;
  tester: Tester;
  ledLit: boolean;
  onFlipBulb: () => void;
  onLamp: () => void;
  onSwitch: () => void;
}

export function BenchScene({ label, lamp, tester, ledLit, onFlipBulb, onLamp, onSwitch }: BenchSceneProps) {
  const { bulbArt, socket } = S1;
  const bulbTurned = useTurned(lamp.flipped);
  const overlay = (
    <>
      <WordedButton id="flip-bulb" center={S1.flip} text={L3["l3.s1.flipBulbBtn"]} locked={false} onPress={onFlipBulb} />
      <SwitchButton id="bulb-switch" at={S1.bulb} on={lamp.on} locked={false} label={L3["l3.s1.bulbSwitchAria"]} onToggle={onLamp} />
      <SwitchButton id="led-switch" at={S1.tester} on={tester.on} locked={false} label={L3["l3.s1.ledSwitchAria"]} onToggle={onSwitch} />
    </>
  );
  return (
    <Stage width={STAGE_W} height={STAGE_H} label={label} overlay={overlay} className="owl-scene">
      <GlowDefs />
      {/* The fort lamp bulb station: the same loop with the two-pin bulb where the card sits on the tester. */}
      <g className="owl-bulb-station" data-lit={lamp.on ? "true" : "false"} data-flipped={lamp.flipped ? "true" : "false"}>
        <g transform={frameTransform(S1.bulb)}>
          <HolderArt />
          <SwitchHousing />
          <Wire points={s1BulbWires.plus} side="plus" />
          <Wire points={s1BulbWires.minusA} side="minus" />
          <Wire points={s1BulbWires.minusB} side="minus" />
          <g key={lamp.flipped ? "b" : "a"} className={bulbTurned ? "owl-reseat" : undefined}>
            <Bulb cx={bulbArt.cx} cy={bulbArt.cy} r={bulbArt.r} lit={lamp.on} socket={socket} />
            {/* The witness dot on the bulb's base: it changes sides when the bulb is turned round. */}
            <circle className="owl-bulb-mark" data-asset="bulb-mark" cx={bulbArt.cx + (lamp.flipped ? 17 : -17)} cy={socket.top - 9} r={3.75} fill={INK} aria-hidden="true" />
          </g>
        </g>
        <LoopMarks at={S1.bulb} card={false} />
        <LoopRocker at={S1.bulb} on={lamp.on} />
      </g>
      <TesterArt at={S1.tester} tester={tester} lit={ledLit} />
      <Callout {...S1.titles.bulb} title={L3["l3.canvas.fortBulb"]} />
      <Callout {...S1.titles.tester} title={L3["l3.canvas.ledTester"]} />
      <LoopLabel spec={SMALL_PROTECTION} title={L3["l3.canvas.builtInProtection"]} />
    </Stage>
  );
}

// ── Screens 2, 4 and 5 ───────────────────────────────────────────────────────────

export interface LoopSceneProps {
  screen: "s2" | "s4" | "s5";
  label: string;
  at: Placement;
  tester: Tester;
  lit: boolean;
  /** Switch, clips and the LED take no input. */
  locked: boolean;
  switchLabel: string;
  /** Screen 2: a worded flip button beside the LED. */
  flipButton?: { center: Pt; text: string };
  /** Screens 4 and 5: the LED itself is the flip control. */
  flipLabel?: string;
  /** Id of the hidden line that says where the LED's legs sit (Screen 5). */
  flipDescribedBy?: string;
  /** Screens 4 and 5: the two wire clips, with their accessible names. `clipSwitch`: the name is the clip alone and
   * the state rides on the switch role (Screen 4); otherwise the name carries the state (Screen 5). */
  clips?: Record<ClipId, string>;
  clipSwitch?: boolean;
  /** Screen 4: Professor's worked check. */
  profStep?: 0 | 1 | 2;
  /** Rings to draw, and why. Screen 5 passes none until the learner asks for a hint. */
  rings?: { kind: "guide" | "hint"; parts: PartId[] } | null;
  doorway?: { x: number; y: number; w: number; h: number } | null;
  teaser?: { x: number; y: number; w: number; h: number } | null;
  onSwitch: () => void;
  onFlip: () => void;
  onClip?: (clip: ClipId) => void;
}

export function LoopScene({ screen, label, at, tester, lit, locked, switchLabel, flipButton, flipLabel, flipDescribedBy, clips, clipSwitch = false, profStep = 0, rings = null, doorway = null, teaser = null, onSwitch, onFlip, onClip }: LoopSceneProps) {
  const labels = loopLabels(at);
  const led = ledHitCenter(at);
  const overlay = (
    <>
      {flipButton ? <WordedButton id="flip-led" center={flipButton.center} text={flipButton.text} locked={locked} onPress={onFlip} /> : null}
      {flipLabel ? (
        <button
          type="button"
          className="il-hit owl-hit-led"
          data-control="flip-led"
          aria-label={flipLabel}
          aria-describedby={flipDescribedBy}
          aria-disabled={locked || undefined}
          style={over(led.x, led.y, STAGE_W, STAGE_H, FLIP_MIN_PX, FLIP_MIN_PX)}
          onClick={() => {
            if (!locked) onFlip();
          }}
        />
      ) : null}
      {clips ? <ClipButton id="plus" center={clipCenter("plus", at)} jaw={jawBox("plus", at)} name={clips.plus} on={tester.clips.plus} locked={locked} asSwitch={clipSwitch} onToggle={() => onClip?.("plus")} /> : null}
      {clips ? <ClipButton id="minus" center={clipCenter("minus", at)} jaw={jawBox("minus", at)} name={clips.minus} on={tester.clips.minus} locked={locked} asSwitch={clipSwitch} onToggle={() => onClip?.("minus")} /> : null}
      <SwitchButton id="switch" at={at} on={tester.on} locked={locked} label={switchLabel} onToggle={onSwitch} />
    </>
  );
  // The LED's ring is a frame round its cradle, drawn with the card under the LED; the others are round, on top.
  type RoundPart = Exclude<PartId, "led">;
  const round = (parts: readonly PartId[], kind: RingKind) => parts.filter((part): part is RoundPart => part !== "led").map((part) => <Ring key={part} part={part} kind={kind} />);
  let inFrame: ReactNode = null;
  let ledRing: RingKind | undefined;
  if (screen === "s4" && profStep === 1) {
    // Step 1: the closed switch and both clips gripping bare copper.
    inFrame = round(["switch", "plusClip", "minusClip"], "prof");
  } else if (screen === "s4" && profStep === 2 && !rings) {
    // Step 2: battery plus, through built-in protection, to the plus clamp, and the LED's clues beside it.
    inFrame = <PlusSweep />;
    ledRing = "prof";
  } else if (rings) {
    inFrame = round(rings.parts, rings.kind);
    if (rings.parts.includes("led")) ledRing = rings.kind;
  }
  return (
    <Stage width={STAGE_W} height={STAGE_H} label={label} overlay={overlay} className="owl-scene">
      {doorway ? <Doorway {...doorway} lit={lit} /> : null}
      {teaser ? <Teaser {...teaser} /> : null}
      <TesterArt at={at} tester={tester} lit={lit} over={inFrame} ledControl={flipLabel && !lit ? (locked ? "locked" : "live") : undefined} ledRing={ledRing} />
      <LoopLabel spec={labels.holder} title={L3["l3.canvas.batteryPack"]} />
      <LoopLabel spec={labels.protection} title={L3["l3.canvas.builtInProtection"]} />
      <LoopLabel spec={labels.switch} title={tester.on ? L3["l3.canvas.switchOn"] : L3["l3.canvas.switchOff"]} />
    </Stage>
  );
}

// ── Screen 3 ─────────────────────────────────────────────────────────────────────

export interface ClueSceneProps {
  label: string;
  inspected: readonly ClueId[];
  last: ClueId | null;
  led: LedWay;
  lit: boolean;
  onInspect: (clue: ClueId) => void;
  onFlip: () => void;
}

/** The LED's base seen from underneath: a round collar with one straight edge on the shorter leg's side. */
function UndersideInset({ active }: { active: boolean }) {
  const { x, y, size } = S3.inset;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = 32;
  const cut = 25;
  const dy = Math.sqrt(r * r - cut * cut);
  return (
    <g className="owl-underside" data-asset="led-underneath-inset" data-active={active ? "true" : "false"} aria-hidden="true">
      <rect className="owl-inset-bg" x={x} y={y} width={size} height={size} rx={10} fill="#FFFFFF" stroke={active ? COLORS.trace : COLORS.labelEdge} strokeWidth={active ? 2.4 : 1.4} />
      <path className="owl-collar" d={`M ${cx + cut} ${cy - dy} A ${r} ${r} 0 1 0 ${cx + cut} ${cy + dy} Z`} fill="#D9A7A0" stroke="#8C5A54" strokeWidth={2} strokeLinejoin="round" />
      <line className="owl-flat" x1={cx + cut} y1={cy - dy} x2={cx + cut} y2={cy + dy} stroke={active ? COLORS.trace : "#8C5A54"} strokeWidth={active ? 4.5 : 2.6} strokeLinecap="round" />
      <circle className="owl-leg-end" cx={cx - 12} cy={cy} r={4.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1.4} />
      <circle className="owl-leg-end" cx={cx + 12} cy={cy} r={4.5} fill="#B8BEC6" stroke="#5E646D" strokeWidth={1.4} />
    </g>
  );
}

export function ClueScene({ label, inspected, last, led, lit, onInspect, onFlip }: ClueSceneProps) {
  const { loupe, clues, clueTargets, clueLabels } = S3;
  const m = S3.led;
  const tester: Tester = { on: true, clips: { plus: true, minus: true }, led };
  const overlay = (
    <>
      {CLUE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className="il-hit owl-clue"
          data-clue={id}
          aria-label={CLUE_BUTTONS[id]}
          aria-pressed={inspected.includes(id)}
          style={over(clues[id].x, clues[id].y, STAGE_W, STAGE_H, CLUE_MIN_PX, CLUE_MIN_PX)}
          onClick={() => onInspect(id)}
        />
      ))}
      <WordedButton id="flip-led" center={S3.flip} text={L3["l3.s3.flipAlignBtn"]} locked={false} onPress={onFlip} />
    </>
  );
  return (
    <Stage width={STAGE_W} height={STAGE_H} label={label} overlay={overlay} className="owl-scene">
      {/* The loupe: one untrimmed LED, magnified, longer leg on the left as on the tester beside it. */}
      <g className="owl-loupe" aria-hidden="true">
        <rect className="owl-loupe-bg" x={loupe.left} y={loupe.top} width={loupe.right - loupe.left} height={loupe.bottom - loupe.top} rx={20} fill="#FFFFFF" fillOpacity={0.72} stroke={INK} strokeWidth={1.6} />
        {/* A faint line at the shorter leg's tip: the longer leg runs past it. */}
        <line className="owl-baseline" x1={m.axis - 46} y1={m.shortTip} x2={m.axis + 46} y2={m.shortTip} stroke="#8C8577" strokeWidth={1.2} strokeDasharray="4 4" />
        <LedArt spec={m} way="forward" lit={false} unit={2} />
      </g>
      <UndersideInset active={last === "flat"} />
      <g className="owl-clue-marks" aria-hidden="true">
        {CLUE_IDS.map((id) => {
          const done = inspected.includes(id);
          const p = clues[id];
          const t = clueTargets[id];
          return (
            <g key={id} className="owl-clue-mark" data-clue={id} data-state={done ? "done" : "todo"} data-active={last === id ? "true" : "false"}>
              <line className="owl-clue-lead" x1={p.x} y1={p.y} x2={t.x} y2={t.y} stroke={COLORS.trace} strokeWidth={1.6} strokeDasharray={done ? undefined : "3 3"} />
              <circle className="owl-clue-dot" cx={t.x} cy={t.y} r={4} fill={COLORS.trace} />
              <circle className="owl-clue-ring" cx={p.x} cy={p.y} r={last === id ? 16 : 14} fill={done ? COLORS.trace : "#FFFFFF"} stroke={COLORS.trace} strokeWidth={last === id ? 3 : 1.8} strokeDasharray={done ? undefined : "3 3"} />
              <Label className="owl-clue-glyph" x={p.x} y={p.y} dy="0.36em" textAnchor="middle" size={13} fontWeight={800} fill={done ? "#FFFFFF" : COLORS.trace}>
                {done ? "✓" : "?"}
              </Label>
            </g>
          );
        })}
      </g>
      {CLUE_IDS.filter((id) => inspected.includes(id)).map((id) => (
        <Callout key={id} {...clueLabels[id]} title={CLUE_LABELS[id]} />
      ))}
      <TesterArt at={S3.tester} tester={tester} lit={lit} />
      <LoopLabel spec={SMALL_PROTECTION} title={L3["l3.canvas.builtInProtection"]} />
    </Stage>
  );
}
