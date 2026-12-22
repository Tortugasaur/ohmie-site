"use client";

// The Opening Night bench: the power dock (two AA cells, rocker switch, two clips, LED flip) and the shared 654 x 472
// breadboard, drawn from lib/lesson/openingNight5/geometry. Every screen shows the same controls in the same places
// with the same styling, so nothing on the bench says which part is at fault. The hole grid is one roving-focus
// control: Enter or Space lifts the end in a hole, arrows travel, Enter or Space sets it down, Escape puts it back.

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { L5 } from "@/lib/lesson/openingNight5/contract";
import { ALL_HOLES, CHECK_IDS, CHECK_LABELS, COLS, END_IDS, LEAD_IDS, ROW_COUNT, clipStateLabel, endAt, fillLine, holeLabel, holeTileLabel, ledOrientationLabel, legLabel, legPlaceLabel, longLegEnd, parseHole, powerFeedAt, powerHole, shortLegEnd, type Board, type CheckId, type EndId, type Hole, type LeadId } from "@/lib/lesson/openingNight5/lesson";
import { CELL, COL_LABEL_Y, DOCK, STAGE, boardBox, center, checkHotspot, holeBox, holeCenter, nextHole, powerPath, type Box, type Point, type StageMode } from "@/lib/lesson/openingNight5/geometry";

// Every name for assistive technology comes from the copy (lesson.ts: holeLabel, legLabel, clipStateLabel and the
// rest). They state what is where and never whether it is right.

/** Where the LED's dome sits along the line from its longer leg to its short one. */
const LED_AT = 0.62;
/** The battery lead meets its clip this far to the side of the jumper's copper, so a jaw on plastic shows a gap. */
const ARM_DX = 15;
const pts = (p: Point[]) => p.map((q) => `${q.x},${q.y}`).join(" ");
export interface BoardStageProps {
  mode: StageMode;
  board: Board;
  lit: boolean;
  /** Which controls take input: none, the switch only, the switch and the LED flip, or everything. */
  live: "none" | "switch" | "led" | "all";
  label: string;
  /** The switch's name on this screen. */
  switchLabel: string;
  /** Bench words that change no state: a lifted leg, a full hole, a step across the trench. `show` asks for the
   * words on screen as well (a full hole's refusal). */
  onAnnounce?: (text: string, show?: boolean) => void;
  onSwitch?: () => void;
  onClip?: (lead: LeadId) => void;
  onFlip?: () => void;
  onMove?: (end: EndId, hole: Hole) => void;
  /** A framed region: Screen 3 and Professor's check ("model"), a guided round or a Screen 5 hint ("soft"). */
  zone?: { box: Box; tone: "model" | "soft" } | null;
  /** Screen 3: the numbered checkpoint hotspots. */
  checks?: { visited: number; board: Board; onCheck: (index: number) => void } | null;
  /** A picture only (the Screen 5 inset): nothing is focusable or announced. */
  inert?: boolean;
}

export function BoardStage({ mode, board, lit, live, label, switchLabel, onAnnounce, onSwitch, onClip, onFlip, onMove, zone, checks, inert }: BoardStageProps) {
  const stage = STAGE[mode];
  const dock = DOCK[mode];
  const bb = boardBox(mode);
  const [lifted, setLifted] = useState<EndId | null>(null);
  const [focusHole, setFocusHole] = useState<Hole>(board.ends.ledA);
  const gridRef = useRef<SVGGElement | null>(null);
  const gridLive = live === "all" && !inert;
  const held = gridLive ? lifted : null;
  const tabHole = parseHole(focusHole) ? focusHole : board.ends.ledA;

  const press = (h: Hole) => {
    if (!gridLive) return;
    setFocusHole(h);
    const here = endAt(board, h);
    if (held === null) {
      const feed = powerFeedAt(board, h);
      if (here) {
        setLifted(here);
        onAnnounce?.(fillLine(L5["l5.part.actionLiftPrompt"], { leg: legLabel(board, here) }));
      }
      // A power feed wire looks like a leg but stays where it is: every press says so, on screen as well.
      else if (feed) onAnnounce?.(fillLine(L5["l5.part.powerFeedFixedLive"], { part: L5[feed === "plus" ? "l5.part.powerFeedPlus" : "l5.part.powerFeedMinus"] }), true);
      return;
    }
    if (here === held) putBack(held);
    // A hole that holds a leg, or a power feed wire, takes no second one: the lifted leg stays lifted, and the
    // refusal is shown as well as said. One line names the hole and what is in it, once.
    else if (here || powerFeedAt(board, h)) {
      const part = here ? legLabel(board, here) : L5[powerFeedAt(board, h) === "plus" ? "l5.part.powerFeedPlus" : "l5.part.powerFeedMinus"];
      onAnnounce?.(fillLine(L5["l5.part.occupiedLive"], { hole: holeLabel(h), part }), true);
    }
    else {
      onMove?.(held, h);
      setLifted(null);
    }
  };
  const putBack = (end: EndId) => {
    setLifted(null);
    onAnnounce?.(legPlaceLabel(board, end));
  };
  const onGridKey = (e: KeyboardEvent<SVGGElement>, h: Hole) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = nextHole(h, e.key);
      setFocusHole(next);
      const from = parseHole(h)?.col;
      const to = parseHole(next)?.col;
      if ((from === "e" && to === "f") || (from === "f" && to === "e")) onAnnounce?.(fillLine(L5["l5.canvas.trenchCrossedLive"], { hole: holeLabel(next) }));
      gridRef.current?.querySelector<SVGGElement>(`[data-hole="${next}"]`)?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      press(h);
    } else if (e.key === "Escape" && held) {
      e.preventDefault();
      putBack(held);
    }
  };
  const keyPress = (fn?: () => void) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn?.();
    }
  };

  const at = (id: EndId) => holeCenter(mode, board.ends[id]);
  const longEnd = longLegEnd(board);
  const shortEnd = shortLegEnd(board);

  // ── Parts ─────────────────────────────────────────────────────────────────────
  const rA = at("resA");
  const rB = at("resB");
  const rMid = { x: (rA.x + rB.x) / 2, y: (rA.y + rB.y) / 2 };
  const rAngle = (Math.atan2(rB.y - rA.y, rB.x - rA.x) * 180) / Math.PI;
  const jA = at("jmpA");
  const jB = at("jmpB");
  const jBow = { x: (jA.x + jB.x) / 2, y: (jA.y + jB.y) / 2 - 20 };
  const jPath = `M${jA.x} ${jA.y} Q${jBow.x} ${jBow.y} ${jB.x} ${jB.y}`;
  const lLong = at(longEnd);
  const lShort = at(shortEnd);
  // The dome sits nearer the short leg, so the longer leg is drawn longer.
  const lMid = { x: lLong.x + (lShort.x - lLong.x) * LED_AT, y: lLong.y + (lShort.y - lLong.y) * LED_AT };
  const lAngle = (Math.atan2(lShort.y - lLong.y, lShort.x - lLong.x) * 180) / Math.PI;
  const tip = (id: EndId) => {
    const p = at(id);
    const up = held === id;
    return (
      <g key={id} data-tip={id} data-lifted={up ? "true" : undefined} transform={`translate(${p.x} ${p.y - (up ? 9 : 0)})`}>
        <circle r={7} className="on5-tip" />
        {up ? <circle r={12} className="on5-tip-ring" /> : null}
      </g>
    );
  };

  const control = (box: Box, name: string, props: Record<string, unknown>, enabled: boolean, fn: (() => void) | undefined, body: ReactNode) =>
    inert ? (
      // The picture only: the same plate and hardware, nothing to focus, press or announce.
      <g className="on5-static" data-static={name}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={10} className="on5-plate" />
        {body}
      </g>
    ) : (
    <g
      className="on5-hit"
      data-control={name}
      tabIndex={inert ? undefined : 0}
      aria-disabled={enabled ? undefined : true}
      onClick={() => enabled && fn?.()}
      onKeyDown={keyPress(enabled ? fn : undefined)}
      {...props}
    >
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={10} className="on5-hit-box" />
      {body}
      <rect x={box.x - 3} y={box.y - 3} width={box.w + 6} height={box.h + 6} rx={12} className="on5-ring" />
    </g>
    );

  const sw = center(dock.switch);
  const flip = center(dock.flip);
  const hTop = { x: dock.holder.x + dock.holder.w / 2, y: dock.holder.y + dock.holder.h };
  const clipDir = mode === "wide" ? 1 : -1;
  const plus = center(dock.clip.plus);
  const minus = center(dock.clip.minus);
  const batteryLeads =
    mode === "wide"
      ? { plus: [{ x: hTop.x - 40, y: hTop.y }, { x: hTop.x - 40, y: sw.y }, { x: sw.x - 28, y: sw.y }], plus2: [{ x: sw.x, y: sw.y + 28 }, { x: sw.x, y: plus.y - 40 }, { x: plus.x - ARM_DX, y: plus.y - 40 }, { x: plus.x - ARM_DX, y: plus.y - 24 }], minus: [{ x: hTop.x + 60, y: hTop.y }, { x: minus.x - ARM_DX, y: hTop.y + 20 }, { x: minus.x - ARM_DX, y: minus.y - 24 }] }
      : {
          // Stacked: the plus lead runs square from the switch to the underside of its clip; the minus lead leaves the
          // holder's foot and runs in its own lane below.
          plus: [{ x: dock.holder.x + dock.holder.w, y: sw.y }, { x: sw.x - 28, y: sw.y }],
          plus2: [{ x: sw.x + 28, y: sw.y }, { x: sw.x + 50, y: sw.y }, { x: sw.x + 50, y: plus.y + 32 }, { x: plus.x - ARM_DX, y: plus.y + 32 }, { x: plus.x - ARM_DX, y: plus.y + 24 }],
          minus: [{ x: dock.holder.x + dock.holder.w - 30, y: dock.holder.y + dock.holder.h }, { x: dock.holder.x + dock.holder.w - 30, y: minus.y + 46 }, { x: minus.x - ARM_DX, y: minus.y + 46 }, { x: minus.x - ARM_DX, y: minus.y + 24 }],
        };

  const clipArt = (lead: LeadId) => {
    const c = center(dock.clip[lead]);
    const grip = board.clips[lead];
    // The jumper's end runs through the clip box: plastic jacket toward the board, fanned bare copper at the tip.
    const jacketFrom = c.y + clipDir * 24;
    const jacketTo = c.y + clipDir * 2;
    const tipTo = c.y - clipDir * 18;
    const jawY = grip === "copper" ? c.y - clipDir * 9 : c.y + clipDir * 14;
    return (
      <g data-grip={grip}>
        {/* The battery lead ends at the jaw. It runs beside the copper, never through it: with the jaw on the jacket
            there is a clear gap between the lead and the bare strands. */}
        <line x1={c.x - ARM_DX} y1={c.y - clipDir * 24} x2={c.x - ARM_DX} y2={jawY} className="on5-wire on5-arm" data-lead={lead} data-arm="true" />
        <line x1={c.x} y1={jacketFrom} x2={c.x} y2={jacketTo} className="on5-jacket" data-lead={lead}>
          <title>{L5["l5.canvas.plasticJacket"]}</title>
        </line>
        <g data-copper="true">
          <title>{L5["l5.canvas.bareCopper"]}</title>
          {[-3, 0, 3].map((dx) => (
            <line key={dx} x1={c.x} y1={jacketTo} x2={c.x + dx} y2={tipTo} className="on5-copper" />
          ))}
        </g>
        <g transform={`translate(${c.x} ${jawY})`} className="on5-jaw" data-jaw="true">
          <rect x={-16} y={-7} width={32} height={14} rx={3} />
          <path d="M-16 0h32M-10 -7v14M0 -7v14M10 -7v14" />
        </g>
      </g>
    );
  };

  return (
    <svg className="on5-svg" viewBox={`0 0 ${stage.w} ${stage.h}`} role={inert ? undefined : "group"} aria-label={inert ? undefined : label} aria-hidden={inert ? true : undefined} data-stage="board" data-mode={mode} data-lit={lit ? "true" : "false"} data-side={board.side}>
      {/* Dock */}
      <g className="on5-holder" aria-hidden="true">
        <rect x={dock.holder.x} y={dock.holder.y} width={dock.holder.w} height={dock.holder.h} rx={10} />
        {[0, 1].map((i) => (
          <g key={i} transform={`translate(${dock.holder.x + 12} ${dock.holder.y + 10 + i * 40})`}>
            <rect width={dock.holder.w - 24} height={34} rx={8} className="on5-cell" />
            <text x={(dock.holder.w - 24) / 2} y={22} textAnchor="middle" className="on5-label">
              {L5["l5.canvas.cellGlyph"]}
            </text>
            <text x={i === 0 ? dock.holder.w - 38 : 14} y={22} textAnchor="middle" className="on5-label">
              {L5["l5.canvas.symbolPlus"]}
            </text>
            <text x={i === 0 ? 14 : dock.holder.w - 38} y={22} textAnchor="middle" className="on5-label">
              {L5["l5.canvas.symbolMinus"]}
            </text>
          </g>
        ))}
        <title>{L5["l5.canvas.batteryPack"]}</title>
      </g>
      <g aria-hidden="true">
        <polyline points={pts(batteryLeads.plus)} className="on5-wire" data-lead="plus" />
        <polyline points={pts(batteryLeads.plus2)} className="on5-wire" data-lead="plus" />
        <polyline points={pts(batteryLeads.minus)} className="on5-wire" data-lead="minus" />
        {LEAD_IDS.map((lead) => (
          <polyline key={lead} points={pts(powerPath(mode, board.side, lead))} className="on5-wire on5-jumper" data-lead={lead} />
        ))}
        {LEAD_IDS.map((lead) => (
          <polyline key={lead} points={pts(powerPath(mode, board.side, lead))} className="on5-wire-core" data-lead={lead} />
        ))}
      </g>

      {/* Board */}
      <g aria-hidden="true">
        <rect x={bb.x} y={bb.y} width={bb.w} height={bb.h} rx={12} className="on5-board" />
        {COLS.map((col) => {
          const b = holeBox(mode, `${col}1`);
          const rail = col.length === 2;
          return (
            <g key={col}>
              {rail ? <line x1={b.x + 5} y1={b.y + 8} x2={b.x + 5} y2={b.y + ROW_COUNT * CELL - 8} className="on5-rail-line" data-lead={col[1] === "+" ? "plus" : "minus"} /> : null}
              <text x={b.x + CELL / 2} y={bb.y + COL_LABEL_Y} textAnchor="middle" className="on5-label" data-col-label={col}>
                {rail ? (col[1] === "+" ? L5["l5.canvas.symbolPlus"] : L5["l5.canvas.symbolMinus"]) : col}
              </text>
            </g>
          );
        })}
        {Array.from({ length: ROW_COUNT }, (_, r) => {
          const e = holeBox(mode, `e${r + 1}`);
          const a = holeCenter(mode, `a${r + 1}`);
          const f = holeCenter(mode, `f${r + 1}`);
          return (
            <g key={r}>
              <line x1={a.x} y1={a.y} x2={a.x + 4 * CELL} y2={a.y} className="on5-strip" />
              <line x1={f.x} y1={f.y} x2={f.x + 4 * CELL} y2={f.y} className="on5-strip" />
              <text x={e.x + CELL + 13} y={a.y + 4} textAnchor="middle" className="on5-label">
                {r + 1}
              </text>
            </g>
          );
        })}
        {ALL_HOLES.map((h) => {
          const c = holeCenter(mode, h);
          return <rect key={h} x={c.x - 5} y={c.y - 5} width={10} height={10} rx={2.5} className="on5-hole" />;
        })}
      </g>

      {/* Parts */}
      <g aria-hidden="true" data-parts="true">
        <line x1={rA.x} y1={rA.y} x2={rB.x} y2={rB.y} className="on5-leg" />
        <g transform={`translate(${rMid.x} ${rMid.y}) rotate(${rAngle})`} className="on5-resistor">
          <rect x={-24} y={-9} width={48} height={18} rx={8} />
          <path d="M-12 -9v18M-4 -9v18M4 -9v18M13 -9v18" />
          <title>{L5["l5.canvas.seriesResistor"]}</title>
        </g>
        <path d={jPath} className="on5-wire on5-jumper" data-lead="minus" />
        <path d={jPath} className="on5-wire-core" data-lead="minus" />
        <line x1={lLong.x} y1={lLong.y} x2={lMid.x} y2={lMid.y} className="on5-leg on5-leg-long" />
        <line x1={lShort.x} y1={lShort.y} x2={lMid.x} y2={lMid.y} className="on5-leg" />
        <g transform={`translate(${lMid.x} ${lMid.y})`} className="on5-led" data-led={lit ? "lit" : "dark"} data-flipped={board.ledFlipped ? "true" : "false"}>
          {lit
            ? Array.from({ length: 8 }, (_, i) => <line key={i} x1={0} y1={-22} x2={0} y2={-33} transform={`rotate(${i * 45 + 22.5})`} className="on5-ray" />)
            : null}
          {/* The rim is cut flat on the short leg's side. */}
          <g transform={`rotate(${lAngle})`}>
            <path d="M12.5 -11.6A17 17 0 1 0 12.5 11.6Z" className="on5-led-rim" />
            <circle r={10} className="on5-led-dome" />
            {lit ? <circle r={5} className="on5-led-core" /> : null}
          </g>
          <title>{L5["l5.canvas.redLed"]}</title>
        </g>
        {END_IDS.map(tip)}
        {/* The two power feed wires come up over the board's edge into their rail holes, on top of the board face. */}
        {LEAD_IDS.map((lead) => {
          const to = holeCenter(mode, powerHole(board.side, lead));
          const edge = bb.y + bb.h;
          return (
            <g key={lead} data-feed={lead}>
              <line x1={to.x} y1={edge} x2={to.x} y2={to.y} className="on5-wire on5-jumper" data-lead={lead} />
              <line x1={to.x} y1={edge} x2={to.x} y2={to.y} className="on5-wire-core" data-lead={lead} />
              <circle cx={to.x} cy={to.y} r={7} className="on5-tip" data-feed-tip={lead} />
            </g>
          );
        })}
      </g>

      {zone ? <rect x={zone.box.x} y={zone.box.y} width={zone.box.w} height={zone.box.h} rx={10} className="on5-zone" data-tone={zone.tone} aria-hidden="true" /> : null}

      {/* Controls: the same set, in the same places, on every screen. */}
      {control(dock.switch, "switch", { role: "switch", "aria-checked": board.switchOn, "aria-label": switchLabel }, live !== "none", onSwitch, (
            <g transform={`translate(${sw.x} ${sw.y})`} className="on5-rocker" data-on={board.switchOn ? "true" : "false"}>
              <rect x={-22} y={-15} width={44} height={30} rx={7} />
              <rect x={board.switchOn ? 0 : -20} y={-13} width={20} height={26} rx={5} className="on5-rocker-key" />
              <text x={-10} y={4} textAnchor="middle" className="on5-label">
                O
              </text>
              <text x={10} y={4} textAnchor="middle" className="on5-label">
                I
              </text>
              <title>{board.switchOn ? L5["l5.canvas.switchOn"] : L5["l5.canvas.switchOff"]}</title>
            </g>
          ))}
          {LEAD_IDS.map((lead) => (
            <g key={lead}>
              {control(
                dock.clip[lead],
                `clip-${lead}`,
                { role: "button", "aria-label": clipStateLabel(board, lead) },
                live === "all",
                () => onClip?.(lead),
                clipArt(lead),
              )}
            </g>
          ))}
      {inert ? null : (
        <>
          {control(dock.flip, "flip", { role: "button", "aria-label": `${L5["l5.led.flipAria"]}. ${ledOrientationLabel(board)}` }, live === "all" || live === "led", onFlip, (
            <g transform={`translate(${flip.x} ${flip.y})`} className="on5-flip-art" aria-hidden="true">
              <path d="M7 -6.5A9.5 9.5 0 1 0 7 6.5Z" className="on5-led-rim" />
              <path d="M-16 -13a20 20 0 0 1 30 -2M14 -15l1 -7M14 -15l-7 -1M16 13a20 20 0 0 1 -30 2M-14 15l-1 7M-14 15l7 1" className="on5-turn" />
              {/* The control's visible name, under its tile, and the same words on hover. */}
              <text y={40} textAnchor="middle" className="on5-label on5-flip-label" data-flip-label="true">
                {L5["l5.led.flipLabel"]}
              </text>
              <title>{L5["l5.led.flipLabel"]}</title>
            </g>
          ))}
          <g ref={gridRef} role="group" aria-label={L5["l5.canvas.gridAria"]} data-grid="true" data-grid-live={gridLive ? "true" : "false"}>
            {ALL_HOLES.map((h) => {
              const b = holeBox(mode, h);
              const here = endAt(board, h);
              // The lifted leg's own hole puts it back.
              const name = here && held === here ? `${holeTileLabel(board, h)}. ${L5["l5.part.actionCancel"]}.` : holeTileLabel(board, h);
              return (
                <g
                  key={h}
                  className="on5-hit on5-cell-hit"
                  role="button"
                  data-hole={h}
                  data-end={here ?? undefined}
                  aria-label={name}
                  aria-pressed={here ? held === here : undefined}
                  aria-disabled={gridLive ? undefined : true}
                  tabIndex={gridLive && h === tabHole ? 0 : -1}
                  onClick={() => press(h)}
                  onKeyDown={(e) => onGridKey(e, h)}
                  onFocus={() => setFocusHole(h)}
                >
                  <rect x={b.x} y={b.y} width={b.w} height={b.h} className="on5-hit-box" />
                  <rect x={b.x + 2} y={b.y + 2} width={b.w - 4} height={b.h - 4} rx={8} className="on5-ring" />
                </g>
              );
            })}
          </g>
          {checks
            ? CHECK_IDS.map((id: CheckId, i) => {
                const b = checkHotspot(mode, checks.board, id);
                const c = center(b);
                const state = i < checks.visited ? "done" : i === checks.visited ? "current" : "todo";
                return (
                  <g key={id} className="on5-hit on5-spot" role="button" data-check={i} data-state={state} tabIndex={0} aria-label={CHECK_LABELS[i]} aria-disabled={state === "current" ? undefined : true} onClick={() => checks.onCheck(i)} onKeyDown={keyPress(() => checks.onCheck(i))}>
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={22} className="on5-hit-box" />
                    <circle cx={c.x} cy={c.y} r={15} className="on5-spot-disc" />
                    <text x={c.x} y={c.y + 5} textAnchor="middle" className="on5-spot-num">
                      {state === "done" ? "✓" : i + 1}
                    </text>
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={22} className="on5-ring" />
                  </g>
                );
              })
            : null}
        </>
      )}
    </svg>
  );
}
