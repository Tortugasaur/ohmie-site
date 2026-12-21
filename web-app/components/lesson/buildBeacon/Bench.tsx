"use client";

// Build a Beacon: the breadboard bench, one stage for all five screens. SVG art with real HTML controls laid over it
// in the same aspect-locked box (instantLoop5's Stage). Every hole is a 44 px cell of one keyboard grid; the dock
// carries the continuity tester (Screens 1-2) or the battery pack, switch and parts tray (Screens 4-5). All positions
// come from lib/lesson/buildBeacon/geometry.ts, which Lesson 5 shares. Engineering scaffold art, pending Darren's
// review; every word comes from the copy contract.

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { COLORS, Label, Stage } from "@/components/lesson/instantLoop5/art";
import { COLS, JUMPER_IDS, RAILS, ROWS, STRIPS, hole, legAt, railMark, rowOf, stripOf, type HoleId, type PartId, type RailId, type Seated, type StripId } from "@/lib/lesson/buildBeacon/board";
import { L4 } from "@/lib/lesson/buildBeacon/contract";
import {
  BOARD_H,
  BOARD_W,
  HOLE_RECESS,
  MAX_SCALE,
  PITCH,
  TOP_BAND,
  TRENCH,
  colX,
  coverBox,
  crossedTrench,
  gridMove,
  holePoint,
  isGridKey,
  jumperD,
  leadPath,
  polylineD,
  rowY,
  span,
  stageCell,
  stripBox,
  type Box,
  type Layout,
} from "@/lib/lesson/buildBeacon/geometry";
import {
  DEMO_STEPS,
  PROBE_NAMES,
  S2_TRENCH,
  controlsLive,
  fill,
  holeAria,
  holeLabel,
  legLabel,
  partLabel,
  placePrompt,
  probeReading,
  reading,
  s3Caption,
  screenParts,
  trayParts,
  type Action,
  type Lesson,
  type Zone,
} from "@/lib/lesson/buildBeacon/lesson";

const INK = COLORS.ink;
const BOARD_COLORS = { body: "#FBFAF6", edge: "#D9D4C8", base: "#E4DED0", hole: "#57524B", pin: "#B9BEC6", pinEdge: "#5E646D", led: "#D8362B", ledEdge: "#8E1F18", resistor: "#E3D3B4", resistorEdge: "#8A7A5C", night: "#1E2742" } as const;
const JUMPER_COLOR: Record<string, string> = { jumper1: COLORS.plusJacket, jumper2: COLORS.minusJacket, jumper3: "#5F8F78" };
const RAIL_COL = { LP: "w", LM: "x", RP: "y", RM: "z" } as const;
/** Each rail's stripe runs along its outer or inner edge, clear of the holes. */
const RAIL_STRIPE_DX: Record<RailId, number> = { LP: -17, LM: 17, RP: -17, RM: 17 };
const ZONE_STRIPS: Record<Zone, readonly StripId[]> = { row: ["L4", "R4"], trench: [], rail: RAILS };

const place = (layout: Layout, box: Box): CSSProperties => ({ left: `${(box.x / layout.w) * 100}%`, top: `${(box.y / layout.h) * 100}%`, width: `${(box.w / layout.w) * 100}%`, height: `${(box.h / layout.h) * 100}%` });
const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

export function Bench({ state, peek, layout, label, act, announce }: { state: Lesson; /** The latest state, ahead of this render: a second press in one tick sees the first. */ peek: () => Lesson; layout: Layout; label: string; act: (action: Action) => void; announce: (text: string) => void }) {
  const { screen, bench } = state;
  const live = controlsLive(state);
  const [cursor, setCursor] = useState<HoleId>("a1");
  const [menu, setMenu] = useState<PartId | null>(null);
  const cells = useRef(new Map<HoleId, HTMLButtonElement>());
  const menuRef = useRef<HTMLDivElement | null>(null);
  /** Where focus goes after the pressed control leaves the dock. */
  const wantFocus = useRef<"grid" | "menu" | null>(null);

  const building = (screen === "s4" || screen === "s5") && !!bench.power;
  const solved = screen === "s5" && !!state.attempt?.solved;
  const menuPart = menu && live && !bench.hand && bench.placed[menu] ? menu : null;
  const dock = !building ? (screen === "s3" ? "none" : "tester") : solved ? "vignette" : !live ? "idle" : bench.hand ? "placing" : menuPart ? "menu" : "tray";
  const r = reading(bench);
  const lit = r?.state === "lit";
  const cutoff = r?.state === "cutoff";
  const probe = probeReading(bench.probes);
  const cutaway = screen === "s3" && state.s3.cutaway;
  const demoStep = screen === "s4" && !state.s4.demoDone ? state.s4.demoStep : 0;

  useLayoutEffect(() => {
    const want = wantFocus.current;
    wantFocus.current = null;
    if (want === "grid") cells.current.get(cursor)?.focus();
    else if (want === "menu") menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  });

  /** A dock action whose button goes away: run it and send focus to the hole grid. */
  const dockAct = (action: Action) => {
    wantFocus.current = "grid";
    setMenu(null);
    act(action);
  };

  const pressHole = (id: HoleId) => {
    setCursor(id);
    const now = peek();
    if (!controlsLive(now)) return;
    if (now.screen === "s1" || now.screen === "s2") return act({ type: "tapHole", hole: id });
    if (now.bench.hand) return act({ type: "tapHole", hole: id });
    const seated = legAt(id, now.bench.placed);
    if (seated && menuPart !== seated.part) {
      wantFocus.current = "menu";
      setMenu(seated.part);
    } else setMenu(null);
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (menuPart) setMenu(null);
      else if (bench.hand) act({ type: "dropHand" });
      return;
    }
    if (!isGridKey(event.key)) return;
    event.preventDefault();
    const next = gridMove(cursor, event.key);
    if (next === cursor) return;
    setCursor(next);
    cells.current.get(next)?.focus();
    if (crossedTrench(cursor, next)) announce(fill(L4["l4.canvas.trenchCrossedLive"], { hole: holeLabel(next) }));
  };

  // ── Art ────────────────────────────────────────────────────────────────────────
  const cover = coverBox(bench.blocked);
  const flash: StripId[] = demoStep >= 1 && demoStep <= 3 ? [stripOf(DEMO_STEPS[demoStep - 1].seat.a), stripOf(DEMO_STEPS[demoStep - 1].seat.b)] : [];
  // Screen 4 guided cues: the whole strip the next leg belongs in, never one hole. Screen 5 never draws any.
  const cues: StripId[] = [];
  if (screen === "s4" && live && bench.hand) {
    const { hand, placed } = bench;
    if (hand.part === "led" && hand.next === "a" && placed.resistor) cues.push(stripOf(placed.resistor.b));
    if (hand.part === "jumper1" && placed.led) cues.push(hand.a === null && hand.b === null ? stripOf(placed.led.b) : bench.power!.minus);
  }
  const zone = screen === "s3" ? state.s3.zone : null;
  const parts = Object.entries(bench.placed) as Array<[PartId, Seated]>;

  const art = (
    <>
      {dock === "tester" ? <Tester box={layout.tester} probes={bench.probes} connected={probe?.connected ?? null} /> : null}
      {building ? (
        <g aria-hidden="true">
          <path d={polylineD(leadPath(layout, bench.power!.plus, "plus"))} fill="none" stroke={COLORS.plusJacket} strokeWidth={2.6} strokeLinejoin="round" />
          <path d={polylineD(leadPath(layout, bench.power!.minus, "minus"))} fill="none" stroke={COLORS.minusJacket} strokeWidth={2.6} strokeLinejoin="round" />
          <Holder layout={layout} />
          {cutoff ? (
            <g className="l4-cutoff" data-cutoff="true" transform={`translate(${layout.switch.x + layout.switch.w + 4} ${layout.switch.y + 6})`}>
              <path d="M 10 0 L 20 18 L 0 18 Z" fill="#FFF4D6" stroke="#9A5A00" strokeWidth={2} strokeLinejoin="round" />
              <path d="M 10 6 L 10 12 M 10 14.6 L 10 15.4" stroke="#9A5A00" strokeWidth={2} strokeLinecap="round" />
            </g>
          ) : null}
        </g>
      ) : null}
      {dock === "vignette" ? <Vignette box={layout.vignette} bumped={state.bump} /> : null}

      <g transform={`translate(${layout.board.x} ${layout.board.y})`} data-board="true" data-cutaway={cutaway ? "true" : "false"}>
        <rect x={0} y={0} width={BOARD_W} height={BOARD_H} rx={12} fill={BOARD_COLORS.base} stroke={BOARD_COLORS.edge} strokeWidth={1.5} />
        {cutaway ? (
          <g className="l4-copper-layer" data-layer="cutaway">
            <rect className="l4-trench-wall" x={TRENCH.x + 3} y={TRENCH.y} width={TRENCH.w - 6} height={TRENCH.h} fill="url(#l4-hatch)" stroke={INK} strokeWidth={1.2} strokeDasharray="5 3" />
            {STRIPS.map((strip) => (
              <Copper key={strip} strip={strip} />
            ))}
          </g>
        ) : null}
        <g className="l4-face" data-open={cutaway ? "true" : "false"}>
          <rect x={0} y={0} width={BOARD_W} height={BOARD_H} rx={12} fill={BOARD_COLORS.body} stroke={BOARD_COLORS.edge} strokeWidth={1.5} />
          <rect x={TRENCH.x + 5} y={TRENCH.y + 2} width={TRENCH.w - 10} height={TRENCH.h - 4} rx={5} fill="#EFEBE1" stroke={BOARD_COLORS.edge} strokeWidth={1} />
          <path d={`M ${colX("x") + PITCH / 2} ${TOP_BAND} V ${TOP_BAND + ROWS.length * PITCH} M ${colX("j") + PITCH / 2} ${TOP_BAND} V ${TOP_BAND + ROWS.length * PITCH}`} stroke={BOARD_COLORS.edge} strokeWidth={1} />
        </g>
        {flash.map((strip) => (
          <Copper key={strip} strip={strip} flash />
        ))}
        <g aria-hidden="true">
          {RAILS.map((rail) => {
            const x = colX(RAIL_COL[rail]);
            const plus = railMark(rail) === "plus";
            return (
              <g key={rail} data-rail={rail}>
                <path className="l4-rail-stripe" d={`M ${x + RAIL_STRIPE_DX[rail]} ${TOP_BAND + 4} V ${TOP_BAND + ROWS.length * PITCH - 4}`} stroke={plus ? COLORS.plusJacket : COLORS.minusJacket} strokeWidth={3} strokeLinecap="round" />
                <Label x={x} y={18} size={14} textAnchor="middle" fontWeight={800} fill={plus ? COLORS.plusEdge : COLORS.minusEdge}>
                  {plus ? L4["l4.canvas.symbolPlus"] : L4["l4.canvas.symbolMinus"]}
                </Label>
              </g>
            );
          })}
          {COLS.slice(2, 12).map((col) => (
            <Label key={col} x={colX(col)} y={17} size={11} textAnchor="middle" fontWeight={700} fill={COLORS.inkSoft}>
              {col}
            </Label>
          ))}
          {ROWS.map((row) => (
            <Label key={row} x={TRENCH.x + TRENCH.w / 2} y={rowY(row) + 4} size={11} textAnchor="middle" fontWeight={700} fill={COLORS.inkSoft} className="l4-rownum">
              {row}
            </Label>
          ))}
          {ROWS.flatMap((row) =>
            COLS.map((col) => {
              const p = holePoint(hole(col, row));
              return <rect key={`${col}${row}`} className="l4-recess" x={p.x - HOLE_RECESS / 2} y={p.y - HOLE_RECESS / 2} width={HOLE_RECESS} height={HOLE_RECESS} rx={2.5} fill={BOARD_COLORS.hole} />;
            }),
          )}
        </g>
        {screen === "s2"
          ? S2_TRENCH.map((id) => {
              const p = holePoint(id);
              return <rect key={id} className="l4-tag" data-tag={id} x={p.x - 16} y={p.y - 16} width={32} height={32} rx={8} fill="none" stroke={INK} strokeWidth={1.6} strokeDasharray="4 3" />;
            })
          : null}
        {zone === "trench" ? <rect className="l4-zone" data-zone="trench" x={TRENCH.x} y={TRENCH.y - 3} width={TRENCH.w} height={TRENCH.h + 6} rx={6} fill="none" stroke={COLORS.trace} strokeWidth={3} /> : null}
        {zone
          ? ZONE_STRIPS[zone].map((strip) => {
              const b = stripBox(strip);
              return <rect key={strip} className="l4-zone" data-zone={zone} x={b.x - 6} y={b.y - 6} width={b.w + 12} height={b.h + 12} rx={12} fill="none" stroke={COLORS.trace} strokeWidth={3} />;
            })
          : null}
        {cues.map((strip) => {
          const b = stripBox(strip);
          return <rect key={strip} className="l4-cue" data-cue={strip} x={b.x - 7} y={b.y - 7} width={b.w + 14} height={b.h + 14} rx={13} fill="rgba(46, 168, 230, 0.12)" stroke={COLORS.target} strokeWidth={2.5} />;
        })}
        {cover ? (
          <g className="l4-clip" data-clip="true" aria-hidden="true">
            <rect x={cover.x + 2} y={cover.y} width={cover.w - 4} height={cover.h} rx={10} fill="#7C8794" stroke="#4A4F57" strokeWidth={2} />
            <rect x={cover.x + 2} y={cover.y} width={cover.w - 4} height={cover.h} rx={10} fill="url(#l4-hatch)" opacity={0.35} />
            <rect x={cover.x + 40} y={cover.y + cover.h - 16} width={70} height={22} rx={6} fill="#4A4F57" />
            <rect x={cover.x + cover.w - 110} y={cover.y + cover.h - 16} width={70} height={22} rx={6} fill="#4A4F57" />
          </g>
        ) : null}
        <g aria-hidden="true" data-parts="true">
          {parts.map(([part, seat]) => (
            <PartArt key={part} part={part} seat={seat} lit={lit} selected={menuPart === part} />
          ))}
          {bench.hand
            ? ([bench.hand.a, bench.hand.b].filter(Boolean) as HoleId[]).map((id) => {
                const p = holePoint(id);
                return (
                  <g key={id} className="l4-inhand">
                    <circle cx={p.x} cy={p.y} r={11} fill="none" stroke={COLORS.trace} strokeWidth={2.5} strokeDasharray="4 3" />
                    <circle cx={p.x} cy={p.y} r={4.5} fill={BOARD_COLORS.pin} stroke={BOARD_COLORS.pinEdge} strokeWidth={1.2} />
                  </g>
                );
              })
            : null}
          {(["a", "b"] as const).map((which) => {
            const at = bench.probes[which];
            if (!at) return null;
            const p = holePoint(at);
            const ring = probe?.connected ? COLORS.trace : INK;
            return (
              <g key={which} className="l4-probe" data-probe={which} data-connected={probe?.connected ? "true" : "false"}>
                {which === "a" ? <circle cx={p.x} cy={p.y} r={15} fill="#FFFFFF" stroke={ring} strokeWidth={probe?.connected ? 4 : 2.5} /> : <rect x={p.x - 14} y={p.y - 14} width={28} height={28} rx={4} fill="#FFFFFF" stroke={ring} strokeWidth={probe?.connected ? 4 : 2.5} />}
                <Label x={p.x} y={p.y + 4.5} size={13} textAnchor="middle" fontWeight={800} fill={INK}>
                  {PROBE_NAMES[which].slice(-1)}
                </Label>
              </g>
            );
          })}
        </g>
      </g>
      <defs>
        <pattern id="l4-hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={8} height={8} fill="#F1EDE3" />
          <path d="M 0 0 V 8" stroke={INK} strokeWidth={2.2} />
        </pattern>
      </defs>
    </>
  );

  // ── Controls ───────────────────────────────────────────────────────────────────
  const kit = screenParts(screen);
  const tray = trayParts(state);
  const slotOf = (i: number) => layout.slots[(["tray0", "tray1", "tray2", "tray3", "tray4"] as const)[i]];
  let dockControls: ReactNode = null;
  if (dock === "tray") {
    dockControls = (
      <>
        {kit.map((part, i) =>
          tray.includes(part) ? (
            <button key={part} type="button" className="l4-ctl l4-tray" data-part={part} style={place(layout, slotOf(i))} onClick={() => dockAct({ type: "pickPart", part })}>
              <PartGlyph part={part} />
              <span>{partLabel(part)}</span>
            </button>
          ) : null,
        )}
        {screen === "s5" ? (
          <button type="button" className="l4-ctl l4-reset" data-action="reset-board" style={place(layout, layout.slots.reset)} aria-disabled={parts.length === 0 || undefined} onClick={() => act({ type: "clearBoard" })}>
            {L4["l4.s5.clearBoardBtn"]}
          </button>
        ) : null}
      </>
    );
  } else if (dock === "placing" && bench.hand) {
    dockControls = (
      <>
        <p className="l4-placing" data-placing={bench.hand.part} style={place(layout, union(slotOf(0), slotOf(1)))}>
          {placePrompt(bench.hand.part, bench.hand.next)}
        </p>
        <button type="button" className="l4-ctl l4-cancel" data-action="cancel-place" style={place(layout, slotOf(2))} onClick={() => dockAct({ type: "dropHand" })}>
          {L4["l4.action.cancelPlace"]}
        </button>
      </>
    );
  } else if (dock === "menu" && menuPart) {
    const part = menuPart;
    const items: Array<{ id: string; text: string; about?: string; action: Action }> = [
      { id: "move-a", text: L4["l4.action.moveEnd1"], about: legLabel(part, "a"), action: { type: "moveEnd", part, end: "a" } },
      { id: "move-b", text: L4["l4.action.moveEnd2"], about: legLabel(part, "b"), action: { type: "moveEnd", part, end: "b" } },
      ...(part === "led" ? [{ id: "flip", text: L4["l4.action.flipLed"], action: { type: "flipLed" } as Action }] : []),
      { id: "remove", text: L4["l4.action.removePart"], action: { type: "removePart", part } },
    ];
    dockControls = (
      <div role="group" aria-label={partLabel(part)} data-menu={part} ref={menuRef} className="l4-menu" onKeyDown={(event) => event.key === "Escape" && dockAct({ type: "dropHand" })}>
        {items.map((item, i) => (
          <button key={item.id} type="button" className="l4-ctl l4-menu-item" data-action={item.id} aria-description={item.about} style={place(layout, slotOf(i))} onClick={() => dockAct(item.action)}>
            {item.text}
          </button>
        ))}
      </div>
    );
  }

  const stripButton =
    screen === "s3" ? (
      <button type="button" className="l4-ctl l4-strip-btn" data-action="cutaway" aria-pressed={cutaway} style={place(layout, layout.stripButton)} onClick={() => act({ type: "toggleCutaway" })}>
        {L4["l4.s3.cutawayToggleBtn"]}
      </button>
    ) : solved ? (
      <button type="button" className="l4-ctl l4-strip-btn" data-action="bump" style={place(layout, layout.stripButton)} onClick={() => act({ type: "toggleBump" })}>
        {state.bump ? L4["l4.s5.bumpResetBtn"] : L4["l4.s5.bumpPreviewBtn"]}
      </button>
    ) : null;
  const caption = screen === "s3" ? s3Caption(state.s3) : null;

  const overlay = (
    <>
      <div role="grid" aria-label={L4["l4.canvas.gridAria"]} className="l4-grid" data-live={live ? "true" : "false"} onKeyDown={onGridKey}>
        {ROWS.map((row) => (
          <div key={row} role="row" className="l4-row">
            {COLS.map((col) => {
              const id = hole(col, row);
              const blocked = bench.blocked.includes(rowOf(id));
              return (
                <button
                  key={id}
                  type="button"
                  role="gridcell"
                  className="l4-hole"
                  data-hole={id}
                  data-blocked={blocked ? "true" : undefined}
                  tabIndex={id === cursor ? 0 : -1}
                  aria-label={holeAria(bench, id)}
                  aria-disabled={!live || blocked || undefined}
                  style={place(layout, stageCell(layout, id))}
                  ref={(el) => {
                    if (el) cells.current.set(id, el);
                    else cells.current.delete(id);
                  }}
                  onFocus={() => setCursor(id)}
                  onClick={() => pressHole(id)}
                />
              );
            })}
          </div>
        ))}
      </div>
      {building ? (
        <button
          type="button"
          role="switch"
          className="l4-ctl l4-switch"
          data-action="switch"
          data-on={bench.switchOn ? "true" : "false"}
          aria-checked={bench.switchOn}
          aria-label={L4["l4.canvas.switchAria"]}
          aria-disabled={!live || undefined}
          style={place(layout, layout.switch)}
          onClick={() => act({ type: "toggleSwitch" })}>
          <span className="l4-switch-knob" aria-hidden="true" />
          <span>{bench.switchOn ? L4["l4.canvas.switchOn"] : L4["l4.canvas.switchOff"]}</span>
        </button>
      ) : null}
      {dockControls}
      {dock === "vignette" ? <div role="img" className="l4-vignette-label" data-vignette={state.bump ? "bumped" : "lit"} aria-label={state.bump ? L4["l4.s5.vignetteBumpedAria"] : L4["l4.s5.vignetteLitAria"]} style={place(layout, layout.vignette)} /> : null}
      {stripButton}
      {caption ? (
        <p className="l4-caption" data-zone-caption={state.s3.zone ?? undefined} style={place(layout, layout.caption)}>
          {caption}
        </p>
      ) : null}
    </>
  );

  return (
    <Stage width={layout.w} height={layout.h} label={label} overlay={overlay} className="l4-stage" style={{ ["--l4-max" as string]: `${layout.w * MAX_SCALE}px` }}>
      {art}
    </Stage>
  );
}

// ── Art pieces ──────────────────────────────────────────────────────────────────

/** One strip's copper: a bar under exactly its holes, with a spring-jaw notch under each one. */
function Copper({ strip, flash = false }: { strip: StripId; flash?: boolean }) {
  const b = stripBox(strip);
  const vertical = b.h > b.w;
  const count = vertical ? 10 : 5;
  return (
    <g className={flash ? "l4-copper l4-flash" : "l4-copper"} data-copper={strip} aria-hidden="true">
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} fill={COLORS.copper} stroke={COLORS.copperEdge} strokeWidth={1.5} />
      {Array.from({ length: count }, (_, i) => {
        const cx = vertical ? b.x + b.w / 2 : b.x + 9 + i * PITCH;
        const cy = vertical ? b.y + 9 + i * PITCH : b.y + b.h / 2;
        return <rect key={i} className="l4-jaw" x={cx - 4.5} y={cy - 4.5} width={9} height={9} rx={1.5} fill="#F3D9C4" stroke={COLORS.copperEdge} strokeWidth={1} />;
      })}
    </g>
  );
}

function Pin({ at }: { at: HoleId }) {
  const p = holePoint(at);
  return <circle cx={p.x} cy={p.y} r={4.5} fill={BOARD_COLORS.pin} stroke={BOARD_COLORS.pinEdge} strokeWidth={1.2} />;
}

function PartArt({ part, seat, lit, selected }: { part: PartId; seat: Seated; lit: boolean; selected: boolean }) {
  const a = holePoint(seat.a);
  const b = holePoint(seat.b);
  const { mid, length, angle } = span(seat.a, seat.b);
  const ux = (b.x - a.x) / (length || 1);
  const uy = (b.y - a.y) / (length || 1);
  const halo = selected ? <path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={COLORS.trace} strokeWidth={16} strokeLinecap="round" opacity={0.28} className="l4-selected" /> : null;
  if ((JUMPER_IDS as readonly string[]).includes(part)) {
    const d = jumperD(seat.a, seat.b);
    return (
      <g className="l4-part" data-seated={part}>
        {halo}
        <path d={d} fill="none" stroke="#FAF9F5" strokeWidth={11.5} strokeLinecap="round" />
        <path d={d} fill="none" stroke={JUMPER_COLOR[part]} strokeWidth={7.5} strokeLinecap="round" />
        <Pin at={seat.a} />
        <Pin at={seat.b} />
      </g>
    );
  }
  if (part === "resistor") {
    const body = Math.max(18, Math.min(46, length - 20));
    return (
      <g className="l4-part" data-seated={part}>
        {halo}
        <path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={BOARD_COLORS.pinEdge} strokeWidth={2.6} strokeLinecap="round" />
        <rect x={mid.x - body / 2} y={mid.y - 8} width={body} height={16} rx={7} fill={BOARD_COLORS.resistor} stroke={BOARD_COLORS.resistorEdge} strokeWidth={1.6} transform={`rotate(${angle} ${mid.x} ${mid.y})`} />
        <Pin at={seat.a} />
        <Pin at={seat.b} />
      </g>
    );
  }
  // The red LED: leg a is the longer leg (plus side); the flat rim edge faces leg b.
  const flat = { x: mid.x + ux * 13.5, y: mid.y + uy * 13.5 };
  const side = { x: -uy, y: ux };
  return (
    <g className="l4-part l4-led" data-seated="led" data-lit={lit ? "true" : "false"}>
      {halo}
      <path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={BOARD_COLORS.pinEdge} strokeWidth={2.6} strokeLinecap="round" />
      {lit ? (
        <g className="l4-rays">
          <circle cx={mid.x} cy={mid.y} r={25} fill={BOARD_COLORS.led} opacity={0.22} />
          {Array.from({ length: 8 }, (_, i) => {
            const t = (i * Math.PI) / 4 + Math.PI / 8;
            return <path key={i} d={`M ${mid.x + Math.cos(t) * 21} ${mid.y + Math.sin(t) * 21} L ${mid.x + Math.cos(t) * 29} ${mid.y + Math.sin(t) * 29}`} stroke={BOARD_COLORS.ledEdge} strokeWidth={2.4} strokeLinecap="round" />;
          })}
        </g>
      ) : null}
      <circle cx={mid.x} cy={mid.y} r={15} fill={lit ? "#FF5A4D" : BOARD_COLORS.led} stroke={BOARD_COLORS.ledEdge} strokeWidth={1.8} />
      {lit ? <circle className="l4-led-core" cx={mid.x} cy={mid.y} r={6} fill="#FFE9E3" /> : null}
      <path d={`M ${flat.x - side.x * 8} ${flat.y - side.y * 8} L ${flat.x + side.x * 8} ${flat.y + side.y * 8}`} stroke={BOARD_COLORS.ledEdge} strokeWidth={3.4} strokeLinecap="round" />
      <Pin at={seat.a} />
      <Pin at={seat.b} />
      <Label x={a.x + side.x * 13 - ux * 2} y={a.y + side.y * 13 - uy * 2 + 4} size={12} textAnchor="middle" fontWeight={800} fill={COLORS.plusEdge}>
        {L4["l4.canvas.symbolPlus"]}
      </Label>
      <Label x={b.x + side.x * 13 + ux * 2} y={b.y + side.y * 13 + uy * 2 + 4} size={12} textAnchor="middle" fontWeight={800} fill={COLORS.minusEdge}>
        {L4["l4.canvas.symbolMinus"]}
      </Label>
    </g>
  );
}

/** A tray button's small picture of its part. */
function PartGlyph({ part }: { part: PartId }) {
  return (
    <svg className="l4-glyph" viewBox="0 0 34 20" width={34} height={20} aria-hidden="true">
      {part === "resistor" ? (
        <>
          <path d="M 1 10 H 33" stroke={BOARD_COLORS.pinEdge} strokeWidth={2} />
          <rect x={8} y={4} width={18} height={12} rx={5} fill={BOARD_COLORS.resistor} stroke={BOARD_COLORS.resistorEdge} strokeWidth={1.4} />
        </>
      ) : part === "led" ? (
        <>
          <path d="M 1 10 H 33" stroke={BOARD_COLORS.pinEdge} strokeWidth={2} />
          <circle cx={17} cy={10} r={7.5} fill={BOARD_COLORS.led} stroke={BOARD_COLORS.ledEdge} strokeWidth={1.4} />
          <path d="M 23.6 5 V 15" stroke={BOARD_COLORS.ledEdge} strokeWidth={2.4} strokeLinecap="round" />
        </>
      ) : (
        <path d="M 3 15 Q 17 -3 31 15" fill="none" stroke={JUMPER_COLOR[part]} strokeWidth={5} strokeLinecap="round" />
      )}
    </svg>
  );
}

/** The two AA cells: AA, plus and minus only. */
function Holder({ layout }: { layout: Layout }) {
  const box = layout.holder;
  const top = layout.leadFrom.plus.y <= box.y;
  const cellW = (box.w - 28) / 2;
  const cellY = box.y + (top ? 24 : 10);
  return (
    <g className="l4-holder" data-holder="true">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={10} fill="#2F3440" stroke="#1B1F27" strokeWidth={1.5} />
      {[0, 1].map((i) => (
        <g key={i}>
          <rect x={box.x + 10 + i * (cellW + 8)} y={cellY} width={cellW} height={26} rx={6} fill="#F3EFE6" stroke="#8A9099" strokeWidth={1.2} />
          <Label x={box.x + 10 + i * (cellW + 8) + cellW / 2} y={cellY + 17.5} size={12} textAnchor="middle" fontWeight={800} fill={INK}>
            {L4["l4.canvas.cellGlyph"]}
          </Label>
        </g>
      ))}
      <Label x={box.x + 12} y={top ? box.y + box.h - 9 : box.y + box.h - 22} size={11.5} fontWeight={700} fill="#FFFFFF">
        {L4["l4.canvas.batteryPack"]}
      </Label>
      {(["plus", "minus"] as const).map((side) => {
        const from = layout.leadFrom[side];
        return (
          <Label key={side} x={from.x} y={top ? box.y + 16 : box.y + box.h - 6} size={14} textAnchor="middle" fontWeight={800} fill={side === "plus" ? "#FFC58A" : "#DCE1E8"}>
            {side === "plus" ? L4["l4.canvas.symbolPlus"] : L4["l4.canvas.symbolMinus"]}
          </Label>
        );
      })}
    </g>
  );
}

/** The continuity tester: an enclosed lamp that is lit or dark, and the two probes' shapes. No dial, no digits. */
function Tester({ box, probes, connected }: { box: Box; probes: Lesson["bench"]["probes"]; connected: boolean | null }) {
  const cx = box.x + box.w / 2;
  const cy = box.y + Math.min(62, box.h * 0.38);
  const lit = connected === true;
  const by = box.y + box.h - 34;
  return (
    <g className="l4-tester" data-tester={connected === null ? "idle" : lit ? "lit" : "dark"} aria-hidden="true">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.5} />
      {lit
        ? Array.from({ length: 8 }, (_, i) => {
            const t = (i * Math.PI) / 4;
            return <path key={i} className="l4-tester-ray" d={`M ${cx + Math.cos(t) * 30} ${cy + Math.sin(t) * 30} L ${cx + Math.cos(t) * 40} ${cy + Math.sin(t) * 40}`} stroke="#B97A00" strokeWidth={3} strokeLinecap="round" />;
          })
        : null}
      <circle className="l4-tester-lamp" cx={cx} cy={cy} r={23} fill={lit ? "#FFD54A" : "#E9E5DC"} stroke={lit ? "#B97A00" : "#8A9099"} strokeWidth={2.5} />
      {lit ? <circle cx={cx} cy={cy} r={9} fill="#FFF6D0" /> : null}
      {(["a", "b"] as const).map((which, i) => {
        const x = cx + (i === 0 ? -34 : 34);
        const inHole = probes[which] !== null;
        return (
          <g key={which} opacity={inHole ? 1 : 0.55}>
            {which === "a" ? <circle cx={x} cy={by + 14} r={13} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} /> : <rect x={x - 12.5} y={by + 1.5} width={25} height={25} rx={4} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} />}
            <Label x={x} y={by + 18.5} size={13} textAnchor="middle" fontWeight={800} fill={INK}>
              {PROBE_NAMES[which].slice(-1)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/** The fort entrance with the learner's beacon above the doorway: lit, or dark after the wall bump. */
function Vignette({ box, bumped }: { box: Box; bumped: boolean }) {
  const cx = box.x + box.w / 2;
  const u = Math.min(box.w / 198, box.h / 110);
  const base = box.y + box.h;
  const lampY = box.y + 26 * u;
  return (
    <g className="l4-vignette" data-bumped={bumped ? "true" : "false"} aria-hidden="true">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill={BOARD_COLORS.night} stroke="#2C3860" strokeWidth={1.5} />
      <path d={`M ${cx - 78 * u} ${base - 4} Q ${cx - 70 * u} ${base - 78 * u} ${cx} ${base - 84 * u} Q ${cx + 70 * u} ${base - 78 * u} ${cx + 78 * u} ${base - 4} Z`} fill="#6E7FB0" stroke="#3B4A7A" strokeWidth={2} />
      <path d={`M ${cx - 22 * u} ${base - 4} Q ${cx - 22 * u} ${base - 48 * u} ${cx} ${base - 50 * u} Q ${cx + 22 * u} ${base - 48 * u} ${cx + 22 * u} ${base - 4} Z`} fill="#141A2E" />
      <g className="l4-vignette-lamp" transform={bumped ? `rotate(24 ${cx} ${lampY + 10 * u})` : undefined}>
        {bumped ? null : <circle cx={cx} cy={lampY} r={15 * u} fill={BOARD_COLORS.led} opacity={0.3} />}
        <rect x={cx - 9 * u} y={lampY + 5 * u} width={18 * u} height={7 * u} rx={2} fill="#FBFAF6" stroke="#8A9099" strokeWidth={1} />
        <circle cx={cx} cy={lampY} r={7 * u} fill={bumped ? "#5B6170" : "#FF5A4D"} stroke={bumped ? "#C9CED8" : BOARD_COLORS.ledEdge} strokeWidth={1.6} />
        {bumped ? <path d={`M ${cx + 6 * u} ${lampY + 9 * u} q ${7 * u} ${4 * u} ${4 * u} ${12 * u}`} fill="none" stroke="#C9CED8" strokeWidth={1.8} strokeLinecap="round" /> : null}
      </g>
    </g>
  );
}

