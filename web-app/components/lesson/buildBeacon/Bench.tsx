"use client";

// Build a Beacon: the breadboard bench, one stage for all five screens. SVG art with real HTML controls laid over it
// in the same aspect-locked box (instantLoop5's Stage). Every hole is a 44 px cell of one keyboard grid; the dock
// carries the continuity tester (Screens 1-2) or the battery pack, switch and parts tray (Screens 4-5). All positions
// come from lib/lesson/buildBeacon/geometry.ts, which Lesson 5 shares. Engineering scaffold art, pending Darren's
// review; every word comes from the copy contract.

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { COLORS, Label, Stage } from "@/components/lesson/instantLoop5/art";
import { COLS, JUMPER_IDS, RAILS, ROWS, STRIPS, colOf, hole, isHole, isRail, legAt, railMark, rowOf, stripOf, type HoleId, type PartId, type RailId, type Seated, type StripId } from "@/lib/lesson/buildBeacon/board";
import { L4 } from "@/lib/lesson/buildBeacon/contract";
import {
  BOARD_H,
  BOARD_W,
  HOLE_RECESS,
  MAX_SCALE,
  PITCH,
  TOP_BAND,
  TRENCH,
  actionSlot,
  colX,
  coverBox,
  crossedTrench,
  gridMove,
  holePoint,
  isGridKey,
  jumperD,
  leadFerrule,
  FERRULE_STROKE,
  RAIL_CUE,
  RAIL_STRIPE_DX,
  RAIL_STRIPE_W,
  railCueBox,
  leadPath,
  partNear,
  polylineD,
  railNameLength,
  railNameSpot,
  railPairLabel,
  rowY,
  span,
  stageCell,
  stripBox,
  type Box,
  type Layout,
  type Pt,
} from "@/lib/lesson/buildBeacon/geometry";
import {
  DEMO_STEPS,
  PROBE_NAMES,
  S2_TRENCH,
  controlsLive,
  extensionNote,
  fill,
  holeAria,
  holeLabel,
  legLabel,
  needsExtension,
  partLabel,
  placePrompt,
  bridgedRails,
  otherRails,
  otherRailsLabel,
  railShort,
  powerLabel,
  railFeeds,
  probeReading,
  reading,
  s3Caption,
  s4Cues,
  s5Hint,
  screenParts,
  seatedChip,
  seatedLine,
  trayParts,
  type Action,
  type Lesson,
  type Zone,
} from "@/lib/lesson/buildBeacon/lesson";

const INK = COLORS.ink;
// Every mark that carries state has at least 3:1 against what it sits on (WCAG 1.4.11): the plus colour and the cue
// colour are this lesson's own, darker than the shared jacket and target colours.
const BOARD_COLORS = { body: "#FBFAF6", edge: "#D9D4C8", base: "#E4DED0", hole: "#57524B", pin: "#B9BEC6", pinEdge: "#5E646D", led: "#D8362B", ledEdge: "#8E1F18", resistor: "#E3D3B4", resistorEdge: "#8A7A5C", night: "#1E2742", idleRail: "#7F7A6E", lead: "#6F7F9E", ledLit: "#EE4436", ledFlat: "#4A0B07", plus: "#C2660A", cue: "#1A7FBF" } as const;
const JUMPER_COLOR: Record<string, string> = { jumper1: BOARD_COLORS.plus, jumper2: COLORS.minusJacket, jumper3: "#5F8F78" };
const RAIL_COL = { LP: "w", LM: "x", RP: "y", RM: "z" } as const;
/** Each rail's stripe runs along its outer or inner edge, clear of the holes. */
/** The sign disc at the head of a jumper-fed rail's stripe. With its ring it is painted at least 2 px clear of the
 * board's rounded corner and top edge, the stage's edge, the fort clip's top border and the rail's printed sign. */
const CARRY_DX = 16;
const CARRY = { cy: 12, disc: 6.5, ring: 8, ringStroke: 1.3 } as const;
/** A Hint 2 part ring: its usual radius, and the smaller one it takes in the row right under the fort clip. */
const CUE_RING = { r: 24, tight: 19.5, stroke: 2.5, clear: 3 } as const;
/** Where a part's Hint 2 ring goes: on the part's middle (a jumper's is on its arc), kept clear of the fort clip and
 * of the band above row 1. */
function cueRing(part: PartId, seat: Seated, cover: Box | null): { x: number; y: number; r: number } {
  const a = holePoint(seat.a);
  const b = holePoint(seat.b);
  const { mid, length } = span(seat.a, seat.b);
  const ux = (b.x - a.x) / (length || 1);
  const uy = (b.y - a.y) / (length || 1);
  const bulge = (JUMPER_IDS as readonly string[]).includes(part) ? Math.min(26, length * 0.22) / 2 : 0;
  const at = { x: mid.x - uy * bulge, y: mid.y + ux * bulge };
  const floor = cover ? cover.y + cover.h + 1 + CUE_RING.clear : TOP_BAND - 2;
  const half = CUE_RING.stroke / 2;
  if (at.y - CUE_RING.r - half >= floor) return { ...at, r: CUE_RING.r };
  const r = cover ? CUE_RING.tight : CUE_RING.r;
  return { x: at.x, y: Math.max(at.y, floor + r + half), r };
}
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
  const [cursorAt, setCursor] = useState<HoleId>("a1");
  // The grid's one tab stop never rests under the fort clip: on a covered row it moves down its column to the first
  // open row, so a part taken from the tray lands on a hole that can take it.
  const cursor: HoleId = bench.blocked.includes(rowOf(cursorAt)) ? hole(colOf(cursorAt), ROWS.find((row) => !bench.blocked.includes(row)) ?? rowOf(cursorAt)) : cursorAt;
  const [menu, setMenu] = useState<PartId | null>(null);
  const cells = useRef(new Map<HoleId, HTMLButtonElement>());
  const menuRef = useRef<HTMLDivElement | null>(null);
  /** Where focus goes after the pressed control leaves the dock. */
  const wantFocus = useRef<"grid" | "menu" | "slot" | null>(null);
  /** What opened the part actions: a hole or part on the board, or the part's dock slot. Escape goes back there. */
  const menuFrom = useRef<{ from: "grid" | "slot"; part: PartId | null }>({ from: "grid", part: null });

  const building = (screen === "s4" || screen === "s5") && !!bench.power;
  const solved = screen === "s5" && !!state.attempt?.solved;
  const menuPart = menu && live && !bench.hand && bench.placed[menu] ? menu : null;
  // The dock: the tester (Screens 1-2), the fort entrance once Screen 5 is solved, otherwise the parts tray. The tray
  // never leaves: a seated part keeps its slot, and its actions and the placing line open in the row under the board.
  const dock = !building ? (screen === "s3" ? "none" : "tester") : solved ? "vignette" : "tray";
  const hint = s5Hint(state);
  const feeds = railFeeds(bench);
  const shorted = railShort(bench);
  const powerSide = bench.power ? (bench.power.plus === "LP" ? "left" : "right") : null;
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
    else if (want === "slot") cells.current.get(cursor)?.closest(".il-stage")?.querySelector<HTMLButtonElement>(`.l4-slot[data-part="${menuFrom.current.part}"]`)?.focus();
  });

  /** A dock action whose button goes away: run it and send focus to the hole grid. */
  const dockAct = (action: Action) => {
    wantFocus.current = "grid";
    setMenu(null);
    act(action);
  };

  /** Open a seated part's actions (or close them when they are already open). */
  const toggleMenu = (part: PartId | null, from: "grid" | "slot" = "grid") => {
    if (part && menuPart !== part) {
      wantFocus.current = "menu";
      menuFrom.current = { from, part };
      setMenu(part);
    } else setMenu(null);
  };
  /** Escape inside the part actions: close them and go back to what opened them. */
  const closeMenu = () => {
    wantFocus.current = menuFrom.current.from;
    setMenu(null);
  };
  /** Escape on the tray: close a seated part's open actions, or put back the part in hand. Focus stays put. */
  const onTrayKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape") return;
    if (menuPart) setMenu(null);
    else if (bench.hand) act({ type: "dropHand" });
  };

  /** Where a pointer press landed on the board (board units); null for a key press. */
  const boardPoint = (event: MouseEvent<HTMLElement>): Pt | null => {
    if (event.detail === 0) return null;
    const box = event.currentTarget.closest(".il-stage")?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return null;
    return { x: ((event.clientX - box.left) / box.width) * layout.w - layout.board.x, y: ((event.clientY - box.top) / box.height) * layout.h - layout.board.y };
  };

  const pressHole = (id: HoleId, at: Pt | null) => {
    setCursor(id);
    const now = peek();
    if (!controlsLive(now)) return;
    if (now.screen === "s1" || now.screen === "s2") return act({ type: "tapHole", hole: id });
    if (now.bench.hand) return act({ type: "tapHole", hole: id });
    // Nothing in hand: a press on a seated leg, or anywhere on a seated part's body, opens that part's actions.
    toggleMenu(legAt(id, now.bench.placed)?.part ?? partNear(now.bench.placed, at ?? holePoint(id)));
  };
  /** A press on the trench, where there is no hole: only a part's body can be there. */
  const pressTrench = (event: MouseEvent<HTMLElement>) => {
    const now = peek();
    const at = boardPoint(event);
    if (!at || !controlsLive(now) || now.bench.hand || (now.screen !== "s4" && now.screen !== "s5")) return;
    toggleMenu(partNear(now.bench.placed, at));
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (menuPart) setMenu(null);
      else if (bench.hand) act({ type: "dropHand" });
      return;
    }
    if (!isGridKey(event.key)) return;
    event.preventDefault();
    // Arrows step from the hole that has focus. Under the fort clip that is not the tab stop (which rests on the
    // first open row), so every covered hole can be reached and left one step at a time.
    const focused = (event.target as HTMLElement).dataset?.hole;
    const from: HoleId = isHole(focused) ? focused : cursorAt;
    const next = gridMove(from, event.key);
    if (next === from) return;
    setCursor(next);
    cells.current.get(next)?.focus();
    if (crossedTrench(from, next)) announce(fill(L4["l4.canvas.trenchCrossedLive"], { hole: holeLabel(next) }));
  };

  // ── Art ────────────────────────────────────────────────────────────────────────
  const cover = coverBox(bench.blocked);
  const flash: StripId[] = demoStep >= 1 && demoStep <= 3 ? [stripOf(DEMO_STEPS[demoStep - 1].seat.a), stripOf(DEMO_STEPS[demoStep - 1].seat.b)] : [];
  // Screen 4 guided cues: the whole strip the next leg belongs in, read from the board's connectivity, never one
  // hole. Screen 5 never draws any.
  const cues = s4Cues(state);
  // More help (Screen 5, hint 2) points at what its line is about and prescribes nothing: the switch, the powered
  // rails, or the part the line names (for a one-jumper bypass, that jumper).
  const about = hint?.level === 2 ? hint.about : null;
  const hintParts: PartId[] = hint?.level === 2 ? hint.parts : [];
  const hintRails: RailId[] = (about === "short" || about === "unpoweredRails") && bench.power ? [bench.power.plus, bench.power.minus] : [];
  const hintRings = hintParts.flatMap((part) => (bench.placed[part] ? [cueRing(part, bench.placed[part]!, cover)] : []));
  const note = building && !bench.hand && !menuPart ? extensionNote(bench) : null;
  const zone = screen === "s3" ? state.s3.zone : null;
  const parts = Object.entries(bench.placed) as Array<[PartId, Seated]>;

  const art = (
    <>
      {dock === "tester" ? <Tester box={layout.tester} probes={bench.probes} connected={probe?.connected ?? null} /> : null}
      {building ? (
        <g aria-hidden="true">
          <Holder layout={layout} side={powerSide ?? "left"} />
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
        <rect className="l4-fc-surface" x={0} y={0} width={BOARD_W} height={BOARD_H} rx={12} fill={BOARD_COLORS.base} stroke={BOARD_COLORS.edge} strokeWidth={1.5} />
        {cutaway ? (
          <g className="l4-copper-layer" data-layer="cutaway">
            <rect className="l4-trench-wall" x={TRENCH.x + 3} y={TRENCH.y} width={TRENCH.w - 6} height={TRENCH.h} fill="url(#l4-hatch)" stroke={INK} strokeWidth={1.2} strokeDasharray="5 3" />
            {STRIPS.map((strip) => (
              <Copper key={strip} strip={strip} />
            ))}
          </g>
        ) : null}
        <g className="l4-face" data-open={cutaway ? "true" : "false"}>
          <rect className="l4-fc-surface" data-surface="board" x={0} y={0} width={BOARD_W} height={BOARD_H} rx={12} fill={BOARD_COLORS.body} stroke={BOARD_COLORS.edge} strokeWidth={1.5} />
          <rect className="l4-fc-surface" x={TRENCH.x + 5} y={TRENCH.y + 2} width={TRENCH.w - 10} height={TRENCH.h - 4} rx={5} fill="#EFEBE1" stroke={BOARD_COLORS.edge} strokeWidth={1} />
          <path className="l4-fc-line" d={`M ${colX("x") + PITCH / 2} ${TOP_BAND} V ${TOP_BAND + ROWS.length * PITCH} M ${colX("j") + PITCH / 2} ${TOP_BAND} V ${TOP_BAND + ROWS.length * PITCH}`} stroke={BOARD_COLORS.edge} strokeWidth={1} />
        </g>
        {flash.map((strip) => (
          <Copper key={strip} strip={strip} flash />
        ))}
        <g aria-hidden="true">
          {RAILS.map((rail) => {
            const x = colX(RAIL_COL[rail]);
            const plus = railMark(rail) === "plus";
            // Each rail is drawn from what feeds it: the battery pack's own pair is solid and heavy; a rail that jumpers
            // join to a battery rail is solid, lighter, and in the colour of the side it now carries; a rail nothing
            // feeds is grey and dashed.
            const fed = bench.power ? feeds[rail] : null;
            const powered = fed === null ? null : fed.feed !== "none";
            const carriesPlus = fed?.carries ? fed.carries === "plus" : plus;
            // During a rail short a jumper-fed rail touches both battery sides: its stripe takes neither side's colour.
            // A rail fed through the resistor carries neither side outright: a solid stripe in no side's colour, no disc.
            const neutral = (shorted && fed?.feed === "jumper") || fed?.feed === "resistor";
            const carryX = x + CARRY_DX * Math.sign(RAIL_STRIPE_DX[rail]);
            return (
              <g key={rail} data-rail={rail} data-powered={powered === null ? undefined : powered ? "true" : "false"} data-feed={fed?.feed} data-carries={neutral ? undefined : (fed?.carries ?? undefined)} data-neutral={neutral ? "true" : undefined}>
                <path
                  className="l4-rail-stripe"
                  d={`M ${x + RAIL_STRIPE_DX[rail]} ${TOP_BAND + 4} V ${TOP_BAND + ROWS.length * PITCH - 4}`}
                  stroke={powered === false ? BOARD_COLORS.idleRail : neutral ? BOARD_COLORS.hole : carriesPlus ? BOARD_COLORS.plus : COLORS.minusJacket}
                  strokeWidth={fed?.feed === "battery" ? RAIL_STRIPE_W.battery : RAIL_STRIPE_W.other}
                  strokeDasharray={powered === false ? "3 6" : undefined}
                  strokeLinecap="round"
                />
                <Label x={x} y={18} size={14} textAnchor="middle" fontWeight={800} fill={powered === false ? COLORS.inkSoft : plus ? COLORS.plusEdge : COLORS.minusEdge}>
                  {plus ? L4["l4.canvas.symbolPlus"] : L4["l4.canvas.symbolMinus"]}
                </Label>
                {fed?.feed === "jumper" && fed.carries && !shorted ? (
                  // What a jumper-fed rail really carries, as a sign on a dark disc at the head of its stripe: a shape,
                  // not a colour. A rail that carries the side opposite its printed mark gets a second ring.
                  <g className="l4-carry" data-carry={fed.carries} data-carry-crossed={fed.carries === railMark(rail) ? "false" : "true"}>
                    <path className="l4-fc-line" d={`M ${x + RAIL_STRIPE_DX[rail]} ${CARRY.cy + CARRY.disc - 1} V ${TOP_BAND + 4}`} stroke={INK} strokeWidth={3} />
                    {fed.carries === railMark(rail) ? null : <circle className="l4-carry-ring" cx={carryX} cy={CARRY.cy} r={CARRY.ring} fill="none" stroke={INK} strokeWidth={CARRY.ringStroke} />}
                    <circle className="l4-carry-disc" cx={carryX} cy={CARRY.cy} r={CARRY.disc} fill={INK} />
                    <Label className="l4-carry-mark" x={carryX} y={CARRY.cy + 4} size={11.5} textAnchor="middle" fontWeight={800} fill="#FFFFFF">
                      {fed.carries === "plus" ? L4["l4.canvas.symbolPlus"] : L4["l4.canvas.symbolMinus"]}
                    </Label>
                  </g>
                ) : null}
              </g>
            );
          })}
          {COLS.slice(2, 12).map((col) => (
            <Label key={col} x={colX(col)} y={17} size={11} textAnchor="middle" fontWeight={700} fill={COLORS.inkSoft}>
              {col}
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
          // A rail's outline keeps inside its stripe and above its lead ferrule.
          if (isRail(strip)) {
            const c = railCueBox(strip);
            return <rect key={strip} className="l4-cue" data-cue={strip} x={c.x} y={c.y} width={c.w} height={c.h} rx={RAIL_CUE.radius} fill="rgba(26, 127, 191, 0.12)" stroke={BOARD_COLORS.cue} strokeWidth={RAIL_CUE.stroke} />;
          }
          const b = stripBox(strip);
          return <rect key={strip} className="l4-cue" data-cue={strip} x={b.x - 7} y={b.y - 7} width={b.w + 14} height={b.h + 14} rx={13} fill="rgba(26, 127, 191, 0.12)" stroke={BOARD_COLORS.cue} strokeWidth={2.5} />;
        })}
        {hintRails.map((rail) => {
          // The cue outlines the rail's open holes: under a fort clip it starts below the clip. Where a part's ring
          // sits on one of the outline's rounded ends, the outline stops short of the ring instead of tangling with it.
          const whole = railCueBox(rail);
          let top = cover ? cover.y + cover.h + 10 : whole.y;
          let bottom = whole.y + whole.h;
          const left = whole.x;
          const right = whole.x + whole.w;
          for (const ring of hintRings) {
            const reach = ring.r + CUE_RING.stroke / 2;
            if (ring.x + reach < left - 2 || ring.x - reach > right + 2) continue;
            if (ring.y - reach < top + 16 && ring.y + reach > top - 2) top = ring.y + reach + 4;
            else if (ring.y + reach > bottom - 16 && ring.y - reach < bottom + 2) bottom = ring.y - reach - 4;
          }
          return <rect key={rail} className="l4-hintcue" data-hint-cue="rail" x={left} y={top} width={right - left} height={Math.max(0, bottom - top)} rx={RAIL_CUE.radius} fill="none" stroke={BOARD_COLORS.cue} strokeWidth={RAIL_CUE.stroke} strokeDasharray="6 5" />;
        })}
        {cover ? (
          <g className="l4-clip" data-clip="true" aria-hidden="true">
            <rect className="l4-fc-surface" x={cover.x + 2} y={cover.y} width={cover.w - 4} height={cover.h} rx={10} fill="#7C8794" stroke="#4A4F57" strokeWidth={2} />
            <rect className="l4-fc-hide" x={cover.x + 2} y={cover.y} width={cover.w - 4} height={cover.h} rx={10} fill="url(#l4-hatch)" opacity={0.35} />
            <rect className="l4-fc-fill" x={cover.x + 40} y={cover.y + cover.h - 22} width={70} height={22} rx={6} fill="#4A4F57" />
            <rect className="l4-fc-fill" x={cover.x + cover.w - 110} y={cover.y + cover.h - 22} width={70} height={22} rx={6} fill="#4A4F57" />
            <rect className="l4-clip-plate l4-fc-surface" x={cover.x + cover.w / 2 - 112} y={cover.y + cover.h / 2 - 17} width={224} height={34} rx={9} fill="#FFFFFF" stroke="#2F3440" strokeWidth={1.5} />
            <Label className="l4-clip-label" x={cover.x + cover.w / 2} y={cover.y + cover.h / 2 + 5.5} size={15} textAnchor="middle" fontWeight={800} fill={INK}>
              {L4["l4.canvas.mountClipLabel"]}
            </Label>
          </g>
        ) : null}
        <g aria-hidden="true" data-parts="true">
          {/* Paint order: wires and leads first, then the trench row numbers on their halo, then component bodies,
              then the marks. A wire never hides a number; a number never hides a lit LED. */}
          {parts.map(([part, seat]) => (
            <PartArt key={part} layer="wires" part={part} seat={seat} lit={lit} selected={menuPart === part} hinted={false} />
          ))}
          <g data-row-numbers="true">
            {ROWS.filter((row) => !bench.blocked.includes(row)).map((row) => (
              <Label key={row} x={TRENCH.x + TRENCH.w / 2} y={rowY(row) + 4} size={11} textAnchor="middle" fontWeight={700} fill={cutaway ? INK : COLORS.inkSoft} className="l4-rownum" data-rownum={row} stroke={cutaway ? "#FBFAF6" : "#EFEBE1"} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
                {row}
              </Label>
            ))}
          </g>
          {parts.map(([part, seat]) => (
            <PartArt key={part} layer="bodies" part={part} seat={seat} lit={lit} selected={false} hinted={false} />
          ))}
          {parts.map(([part, seat]) => (hintParts.includes(part) ? <PartArt key={part} layer="cues" part={part} seat={seat} lit={lit} selected={false} hinted cover={cover} /> : null))}
          {bench.hand
            ? ([bench.hand.a, bench.hand.b].filter(Boolean) as HoleId[]).map((id) => {
                const p = holePoint(id);
                return (
                  <g key={id} className="l4-inhand">
                    <circle className="l4-fc-mark" cx={p.x} cy={p.y} r={11} fill="none" stroke={COLORS.trace} strokeWidth={2.5} strokeDasharray="4 3" />
                    <circle className="l4-fc-surface" cx={p.x} cy={p.y} r={4.5} fill={BOARD_COLORS.pin} stroke={BOARD_COLORS.pinEdge} strokeWidth={1.2} />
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
                {which === "a" ? <circle className="l4-fc-surface" cx={p.x} cy={p.y} r={15} fill="#FFFFFF" stroke={ring} strokeWidth={probe?.connected ? 4 : 2.5} /> : <rect className="l4-fc-surface" x={p.x - 14} y={p.y - 14} width={28} height={28} rx={4} fill="#FFFFFF" stroke={ring} strokeWidth={probe?.connected ? 4 : 2.5} />}
                <Label x={p.x} y={p.y + 4.5} size={13} textAnchor="middle" fontWeight={800} fill={INK}>
                  {PROBE_NAMES[which].slice(-1)}
                </Label>
              </g>
            );
          })}
        </g>
        {powerSide ? (
          // Each rail pair's name moves to a clear stretch of its pair, away from any part or wire that crosses the
          // rails. With no clear stretch it stays put, painted over the parts on a halo of board colour.
          <g aria-hidden="true" data-rail-names="true">
            {(["left", "right"] as const).map((side) => {
              const powered = side === powerSide;
              const text = powered ? (powerLabel(bench) ?? "") : otherRailsLabel(bench);
              const clear = railNameSpot(side, bench.blocked, parts.map(([, seat]) => seat), railNameLength(text));
              // No clear stretch: the name is left out rather than laid over parts. The chip above the board, the
              // stripes, the lead ferrules and the hole names still say which pair has the battery.
              // While More help outlines the battery rails, their name steps aside: the outline's inner edges run
              // through its corridor.
              // A Screen 4 cue on one of this pair's rails takes the same corridor: the name steps aside for it too.
              const cued = cues.some((strip) => (side === "left" ? strip === "LP" || strip === "LM" : strip === "RP" || strip === "RM"));
              if (!clear || cued || (powered && hintRails.length > 0)) return null;
              const at = clear;
              return (
                <Label key={side} className="l4-rail-name" data-rail-name={side} data-clear="true" data-powered={powered ? "true" : "false"} data-bridged={powered ? undefined : String(bridgedRails(bench))} data-rails-kind={powered ? undefined : otherRails(bench)} x={at.x} y={at.y + 4} size={11} textAnchor="middle" fontWeight={800} fill={powered ? INK : COLORS.inkSoft} stroke={BOARD_COLORS.body} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" transform={`rotate(-90 ${at.x} ${at.y})`}>
                  {text}
                </Label>
              );
            })}
          </g>
        ) : null}
      </g>
      {building && bench.power ? (
        // The battery leads are painted over the board: each runs in the band below row 10 and ends in a metal ferrule
        // seated under its own rail's last hole, so the powered pair is plain to see in both layouts.
        <g className="l4-leads" data-leads={powerSide ?? undefined} aria-hidden="true">
          {(["plus", "minus"] as const).map((side) => {
            const rail = bench.power![side];
            const d = polylineD(leadPath(layout, rail, side));
            const f = leadFerrule(rail);
            const fx = layout.board.x + f.x;
            const fy = layout.board.y + f.y;
            return (
              <g key={side} data-lead={side} data-lead-rail={rail}>
                <path className="l4-fc-halo" d={d} fill="none" stroke="#FBFAF6" strokeWidth={4.6} strokeLinejoin="round" />
                <path className="l4-lead-wire" d={d} fill="none" stroke={side === "plus" ? BOARD_COLORS.plus : COLORS.minusJacket} strokeWidth={2.6} strokeLinejoin="round" />
                <rect className="l4-ferrule" data-ferrule={rail} x={fx} y={fy} width={f.w} height={f.h} rx={2} fill={BOARD_COLORS.pin} stroke={BOARD_COLORS.pinEdge} strokeWidth={FERRULE_STROKE} />
                <rect className="l4-fc-ink" x={fx - 1.5} y={fy + f.h - 5} width={f.w + 3} height={5} rx={1.5} fill={side === "plus" ? BOARD_COLORS.plus : COLORS.minusJacket} stroke={side === "plus" ? COLORS.plusEdge : COLORS.minusEdge} strokeWidth={1} />
              </g>
            );
          })}
        </g>
      ) : null}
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
  let actionRow: ReactNode = null;
  if (dock === "tray") {
    // Every part of the kit keeps its slot. On the tray it is picked up; in hand it is put back; seated it shows
    // where it sits and opens its actions. While the bench is locked the slots rest.
    dockControls = (
      <div role="group" aria-label={L4["l4.canvas.partsTrayAria"]} className="l4-traygroup" data-tray="true" onKeyDown={onTrayKey}>
        {kit.map((part, i) => {
          const seat = bench.placed[part];
          const inHand = bench.hand?.part === part;
          const onTray = tray.includes(part);
          const resting = !live || undefined;
          const cued = live && hintParts.includes(part) && !seat ? "true" : undefined;
          if (seat) {
            return (
              <button key={part} type="button" className="l4-ctl l4-slot l4-seated-slot" data-part={part} data-slot="seated" aria-label={seatedLine(part, seat)} aria-expanded={live ? menuPart === part : undefined} aria-disabled={resting} style={place(layout, slotOf(i))} onClick={() => live && toggleMenu(part, "slot")}>
                <span aria-hidden="true" className="l4-slot-mark">
                  ✓
                </span>
                <span>{seatedChip(part, seat)}</span>
              </button>
            );
          }
          return (
            <button
              key={part}
              type="button"
              className={onTray ? "l4-ctl l4-slot l4-tray" : "l4-ctl l4-slot"}
              data-part={part}
              data-slot={inHand ? "hand" : live ? "tray" : "idle"}
              data-hint-cue={cued}
              aria-pressed={inHand || undefined}
              aria-disabled={resting}
              style={place(layout, slotOf(i))}
              onClick={() => live && dockAct(inHand && !onTray ? { type: "dropHand" } : { type: "pickPart", part })}>
              <PartGlyph part={part} />
              <span>{partLabel(part)}</span>
            </button>
          );
        })}
        {screen === "s5" ? (
          <button type="button" className="l4-ctl l4-reset" data-action="reset-board" style={place(layout, layout.slots.reset)} aria-disabled={!live || parts.length === 0 || undefined} onClick={() => (live && parts.length > 0 ? act({ type: "clearBoard" }) : undefined)}>
            {L4["l4.s5.clearBoardBtn"]}
          </button>
        ) : null}
      </div>
    );
    if (live && bench.hand) {
      actionRow = (
        <>
          <button type="button" className="l4-ctl l4-cancel l4-action" data-action="cancel-place" style={place(layout, actionSlot(layout, 0, 4))} onClick={() => dockAct({ type: "dropHand" })} onKeyDown={(event) => event.key === "Escape" && dockAct({ type: "dropHand" })}>
            {L4["l4.action.cancelPlace"]}
          </button>
          <p className="l4-placing" data-placing={bench.hand.part} style={place(layout, actionSlot(layout, 1, 4, 3))}>
            {placePrompt(bench.hand.part, bench.hand.next)}
          </p>
        </>
      );
    } else if (menuPart) {
      const part = menuPart;
      const led = part === "led";
      const items: Array<{ id: string; text: string; about?: string; action: Action }> = [
        { id: "move-a", text: led ? L4["l4.action.moveLedLong"] : L4["l4.action.moveEnd1"], about: led ? undefined : legLabel(part, "a"), action: { type: "moveEnd", part, end: "a" } },
        { id: "move-b", text: led ? L4["l4.action.moveLedShort"] : L4["l4.action.moveEnd2"], about: led ? undefined : legLabel(part, "b"), action: { type: "moveEnd", part, end: "b" } },
        ...(led ? [{ id: "flip", text: L4["l4.action.flipLed"], action: { type: "flipLed" } as Action }] : []),
        { id: "remove", text: L4["l4.action.removePart"], action: { type: "removePart", part } },
      ];
      actionRow = (
        <div role="group" aria-label={seatedLine(part, bench.placed[part]!)} data-menu={part} ref={menuRef} className="l4-menu" onKeyDown={(event) => event.key === "Escape" && closeMenu()}>
          {items.map((item, i) => (
            <button key={item.id} type="button" className="l4-ctl l4-menu-item l4-action" data-action={item.id} aria-description={item.about} style={place(layout, actionSlot(layout, i, items.length))} onClick={() => dockAct(item.action)}>
              {item.text}
            </button>
          ))}
        </div>
      );
    }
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
                  onClick={(event) => pressHole(id, boardPoint(event))}
                />
              );
            })}
          </div>
        ))}
      </div>
      {building && live && parts.length > 0 ? <div className="l4-trench-hit" data-trench-hit="true" style={place(layout, { x: layout.board.x + TRENCH.x, y: layout.board.y + TRENCH.y, w: TRENCH.w, h: TRENCH.h })} onClick={pressTrench} /> : null}
      {building ? (
        <button
          type="button"
          role="switch"
          className="l4-ctl l4-switch"
          data-action="switch"
          data-hint-cue={live && about === "switch" ? "true" : undefined}
          data-on={bench.switchOn ? "true" : "false"}
          aria-checked={bench.switchOn}
          aria-label={L4["l4.canvas.switchAria"]}
          aria-disabled={!live || undefined}
          style={place(layout, layout.switch)}
          onKeyDown={onTrayKey}
          onClick={() => act({ type: "toggleSwitch" })}>
          <span className="l4-switch-knob" aria-hidden="true" />
          <span>{bench.switchOn ? L4["l4.canvas.switchOn"] : L4["l4.canvas.switchOff"]}</span>
        </button>
      ) : null}
      {dockControls}
      {actionRow}
      {note ? (
        <p className="l4-caption l4-note" data-extension-note="true" style={place(layout, layout.caption)}>
          {note}
        </p>
      ) : null}
      {dock === "vignette" ? <div role="img" className="l4-vignette-label" data-vignette={state.bump ? "bumped" : "lit"} aria-label={state.bump ? L4["l4.s5.vignetteBumpedAria"] : L4["l4.s5.vignetteLitAria"]} style={place(layout, layout.vignette)} /> : null}
      {stripButton}
      {caption ? (
        <p className="l4-caption" data-zone-caption={state.s3.zone ?? undefined} style={place(layout, layout.zoneCaption)}>
          {caption}
        </p>
      ) : null}
    </>
  );

  return (
    <Stage width={layout.w} height={layout.h} label={label} overlay={overlay} className="l4-stage" style={{ ["--l4-max" as string]: `${layout.w * MAX_SCALE}px`, ["--l4-w" as string]: String(layout.w) }}>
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
  return <circle className="l4-pin l4-fc-surface" cx={p.x} cy={p.y} r={4.5} fill={BOARD_COLORS.pin} stroke={BOARD_COLORS.pinEdge} strokeWidth={1.2} />;
}

/** A resistor or LED leg. Across more than four pitches the leg is an insulated extension lead: a jacketed run with
 * bare metal at the hole and at the body, so the body keeps its real size on any electrically valid layout. */
function Leg({ from, to, jacket, extended }: { from: Pt; to: Pt; jacket: string; extended: boolean }) {
  const d = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
  if (!extended) return <path className="l4-fc-line" d={d} stroke={BOARD_COLORS.pinEdge} strokeWidth={2.6} strokeLinecap="round" />;
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const along = (t: number): Pt => ({ x: from.x + ((to.x - from.x) * t) / length, y: from.y + ((to.y - from.y) * t) / length });
  const j0 = along(12);
  const j1 = along(length - 7);
  const jd = `M ${j0.x} ${j0.y} L ${j1.x} ${j1.y}`;
  return (
    <g className="l4-ext-lead" data-ext-lead="true">
      <path className="l4-fc-line" d={d} stroke={BOARD_COLORS.pinEdge} strokeWidth={2.6} strokeLinecap="round" />
      <path className="l4-fc-halo" d={jd} stroke="#FBFAF6" strokeWidth={8} strokeLinecap="round" />
      <path className="l4-fc-line" d={jd} stroke={jacket} strokeWidth={5} strokeLinecap="round" />
    </g>
  );
}

/** One seated part, drawn in three passes so the board can put the trench numbers between them: "wires" is a
 * jumper whole and a component's legs and leads; "bodies" is a component's body, pins and polarity marks; "cues" is
 * the hint ring. The group that carries data-seated is the jumper's wire or the component's body: one per part. */
function PartArt({ part, seat, lit, selected, hinted, layer, cover = null }: { part: PartId; seat: Seated; lit: boolean; selected: boolean; hinted: boolean; layer: "wires" | "bodies" | "cues"; cover?: Box | null }) {
  const a = holePoint(seat.a);
  const b = holePoint(seat.b);
  const { mid, length, angle } = span(seat.a, seat.b);
  const ux = (b.x - a.x) / (length || 1);
  const uy = (b.y - a.y) / (length || 1);
  const extended = needsExtension(part, seat);
  const isJumper = (JUMPER_IDS as readonly string[]).includes(part);
  if (layer === "cues") {
    // A jumper's mark sits on its arc (the arc's middle is half the bulge off the straight line between its ends).
    const cueAt = cueRing(part, seat, cover);
    return hinted ? <circle className="l4-hintcue" data-hint-cue="part" data-hint-part={part} cx={cueAt.x} cy={cueAt.y} r={cueAt.r} fill="none" stroke={BOARD_COLORS.cue} strokeWidth={CUE_RING.stroke} strokeDasharray="6 5" /> : null;
  }
  const chosen = selected ? <path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={COLORS.trace} strokeWidth={16} strokeLinecap="round" opacity={0.28} className="l4-selected" /> : null;
  if (isJumper) {
    if (layer !== "wires") return null;
    const d = jumperD(seat.a, seat.b);
    return (
      <g className="l4-part" data-seated={part}>
        {chosen}
        <path className="l4-fc-halo" d={d} fill="none" stroke="#FAF9F5" strokeWidth={11.5} strokeLinecap="round" />
        <path className="l4-jacket l4-fc-line" d={d} fill="none" stroke={JUMPER_COLOR[part]} strokeWidth={7.5} strokeLinecap="round" />
        <Pin at={seat.a} />
        <Pin at={seat.b} />
      </g>
    );
  }
  if (part === "resistor") {
    const body = Math.max(18, Math.min(46, length - 20));
    const end = (sign: number): Pt => ({ x: mid.x + (sign * ux * body) / 2, y: mid.y + (sign * uy * body) / 2 });
    if (layer === "wires")
      return (
        <g className="l4-part" data-part-leads={part}>
          {chosen}
          <Leg from={a} to={end(-1)} jacket={BOARD_COLORS.lead} extended={extended} />
          <Leg from={b} to={end(1)} jacket={BOARD_COLORS.lead} extended={extended} />
        </g>
      );
    return (
      <g className="l4-part" data-seated={part} data-extended={extended ? "true" : undefined}>
        <rect className="l4-body l4-fc-surface" x={mid.x - body / 2} y={mid.y - 8} width={body} height={16} rx={7} fill={BOARD_COLORS.resistor} stroke={BOARD_COLORS.resistorEdge} strokeWidth={1.6} transform={`rotate(${angle} ${mid.x} ${mid.y})`} />
        <Pin at={seat.a} />
        <Pin at={seat.b} />
      </g>
    );
  }
  // The red LED: leg a is the longer leg (plus side); the flat rim edge faces leg b. Extension leads carry the same
  // two colours as the battery leads: the longer leg's is the plus colour.
  const flat = { x: mid.x + ux * 13.5, y: mid.y + uy * 13.5 };
  const side = { x: -uy, y: ux };
  const rim = (sign: number): Pt => ({ x: mid.x + sign * ux * 15, y: mid.y + sign * uy * 15 });
  if (layer === "wires")
    return (
      <g className="l4-part" data-part-leads="led">
        {chosen}
        <Leg from={a} to={rim(-1)} jacket={BOARD_COLORS.plus} extended={extended} />
        <Leg from={b} to={rim(1)} jacket={COLORS.minusJacket} extended={extended} />
      </g>
    );
  return (
    <g className="l4-part l4-led" data-seated="led" data-lit={lit ? "true" : "false"} data-extended={extended ? "true" : undefined}>
      {lit ? (
        <g className="l4-rays">
          <circle className="l4-fc-hide" cx={mid.x} cy={mid.y} r={25} fill={BOARD_COLORS.led} opacity={0.22} />
          {Array.from({ length: 8 }, (_, i) => {
            const t = (i * Math.PI) / 4 + Math.PI / 8;
            return <path key={i} d={`M ${mid.x + Math.cos(t) * 21} ${mid.y + Math.sin(t) * 21} L ${mid.x + Math.cos(t) * 29} ${mid.y + Math.sin(t) * 29}`} stroke={BOARD_COLORS.ledEdge} strokeWidth={2.4} strokeLinecap="round" />;
          })}
        </g>
      ) : null}
      {/* An opaque backing: in forced colours the body's Highlight is see-through, and nothing under it may show. */}
      <circle className="l4-led-back" cx={mid.x} cy={mid.y} r={15} fill={BOARD_COLORS.body} />
      <circle className="l4-body l4-fc-surface" cx={mid.x} cy={mid.y} r={15} fill={lit ? BOARD_COLORS.ledLit : BOARD_COLORS.led} stroke={BOARD_COLORS.ledEdge} strokeWidth={1.8} />
      {lit ? <circle className="l4-led-core" cx={mid.x} cy={mid.y} r={6} fill="#FFFFFF" /> : null}
      <path className="l4-fc-line l4-led-flat" d={`M ${flat.x - side.x * 8} ${flat.y - side.y * 8} L ${flat.x + side.x * 8} ${flat.y + side.y * 8}`} stroke={BOARD_COLORS.ledFlat} strokeWidth={3.4} strokeLinecap="round" />
      <Pin at={seat.a} />
      <Pin at={seat.b} />
      <Label x={a.x + side.x * 13 - ux * 2} y={a.y + side.y * 13 - uy * 2 + 4} size={12} textAnchor="middle" fontWeight={800} fill={COLORS.plusEdge} className="l4-led-mark" stroke={BOARD_COLORS.body} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
        {L4["l4.canvas.symbolPlus"]}
      </Label>
      <Label x={b.x + side.x * 13 + ux * 2} y={b.y + side.y * 13 + uy * 2 + 4} size={12} textAnchor="middle" fontWeight={800} fill={COLORS.minusEdge} className="l4-led-mark" stroke={BOARD_COLORS.body} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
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
          <path className="l4-fc-line" d="M 1 10 H 33" stroke={BOARD_COLORS.pinEdge} strokeWidth={2} />
          <rect className="l4-fc-surface" x={8} y={4} width={18} height={12} rx={5} fill={BOARD_COLORS.resistor} stroke={BOARD_COLORS.resistorEdge} strokeWidth={1.4} />
        </>
      ) : part === "led" ? (
        <>
          <path className="l4-fc-line" d="M 1 10 H 33" stroke={BOARD_COLORS.pinEdge} strokeWidth={2} />
          <circle className="l4-fc-surface" cx={17} cy={10} r={7.5} fill={BOARD_COLORS.led} stroke={BOARD_COLORS.ledEdge} strokeWidth={1.4} />
          <path className="l4-fc-line" d="M 23.6 5 V 15" stroke={BOARD_COLORS.ledFlat} strokeWidth={2.4} strokeLinecap="round" />
        </>
      ) : (
        <path className="l4-fc-line" d="M 3 15 Q 17 -3 31 15" fill="none" stroke={JUMPER_COLOR[part]} strokeWidth={5} strokeLinecap="round" />
      )}
    </svg>
  );
}

/** The two AA cells: AA, plus and minus only. */
function Holder({ layout, side: powerSide }: { layout: Layout; side: "left" | "right" }) {
  const box = layout.holder;
  const exits = layout.leadFrom[powerSide];
  const top = exits.plus.y <= box.y;
  const cellW = (box.w - 28) / 2;
  const cellY = box.y + (top ? 24 : 10);
  return (
    <g className="l4-holder" data-holder="true">
      <rect className="l4-fc-surface" x={box.x} y={box.y} width={box.w} height={box.h} rx={10} fill="#2F3440" stroke="#1B1F27" strokeWidth={1.5} />
      {[0, 1].map((i) => (
        <g key={i}>
          <rect className="l4-fc-surface" x={box.x + 10 + i * (cellW + 8)} y={cellY} width={cellW} height={26} rx={6} fill="#F3EFE6" stroke="#8A9099" strokeWidth={1.2} />
          <Label x={box.x + 10 + i * (cellW + 8) + cellW / 2} y={cellY + 17.5} size={12} textAnchor="middle" fontWeight={800} fill={INK}>
            {L4["l4.canvas.cellGlyph"]}
          </Label>
        </g>
      ))}
      <Label x={box.x + 12} y={top ? box.y + box.h - 9 : box.y + box.h - 22} size={11.5} fontWeight={700} fill="#FFFFFF">
        {L4["l4.canvas.batteryPack"]}
      </Label>
      {(["plus", "minus"] as const).map((side) => {
        const from = exits[side];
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
      <rect className="l4-fc-surface" data-surface="tester" x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill="#FFFFFF" stroke={COLORS.labelEdge} strokeWidth={1.5} />
      {lit
        ? Array.from({ length: 8 }, (_, i) => {
            const t = (i * Math.PI) / 4;
            return <path key={i} className="l4-tester-ray" d={`M ${cx + Math.cos(t) * 30} ${cy + Math.sin(t) * 30} L ${cx + Math.cos(t) * 40} ${cy + Math.sin(t) * 40}`} stroke="#B97A00" strokeWidth={3} strokeLinecap="round" />;
          })
        : null}
      <circle className="l4-tester-lamp" cx={cx} cy={cy} r={23} fill={lit ? "#FFD54A" : "#E9E5DC"} stroke={lit ? "#B97A00" : "#8A9099"} strokeWidth={2.5} />
      {lit ? <circle className="l4-fc-hide" cx={cx} cy={cy} r={9} fill="#FFF6D0" /> : null}
      {(["a", "b"] as const).map((which, i) => {
        const x = cx + (i === 0 ? -34 : 34);
        const inHole = probes[which] !== null;
        return (
          <g key={which} opacity={inHole ? 1 : 0.78}>
            {which === "a" ? <circle className="l4-fc-surface" cx={x} cy={by + 14} r={13} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} /> : <rect className="l4-fc-surface" x={x - 12.5} y={by + 1.5} width={25} height={25} rx={4} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} />}
            <Label x={x} y={by + 18.5} size={13} textAnchor="middle" fontWeight={800} fill={INK}>
              {PROBE_NAMES[which].slice(-1)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/** The fort entrance with the learner's beacon mounted on the top of the doorway arch: lit, or dark after the wall
 * bump. The fort stands on a strip of ground in the lower part of the box, so a tall box is not left as empty sky. */
function Vignette({ box, bumped }: { box: Box; bumped: boolean }) {
  const cx = box.x + box.w / 2;
  const u = Math.min(box.w / 198, box.h / 118);
  const ground = Math.max(4, (box.h - 112 * u) * 0.42);
  const base = box.y + box.h - ground;
  const apex = base - 84 * u;
  // The beacon's mounting plate rests on the arch's apex: its lamp sits 12 units above the plate's foot.
  const lampY = apex - 10 * u;
  return (
    <g className="l4-vignette" data-bumped={bumped ? "true" : "false"} aria-hidden="true">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill={BOARD_COLORS.night} stroke="#2C3860" strokeWidth={1.5} />
      {[[-70, 30], [-34, 12], [22, 22], [66, 10], [80, 44], [-82, 58]].map(([dx, dy]) => (dy * u < apex - box.y - 30 * u ? <circle key={`${dx}-${dy}`} cx={cx + dx * u} cy={box.y + dy * u + 6} r={1.4} fill="#C9D3F2" /> : null))}
      <path d={`M ${box.x + 1} ${base - 2} H ${box.x + box.w - 1} V ${box.y + box.h - 12} Q ${box.x + box.w - 1} ${box.y + box.h - 1} ${box.x + box.w - 12} ${box.y + box.h - 1} H ${box.x + 12} Q ${box.x + 1} ${box.y + box.h - 1} ${box.x + 1} ${box.y + box.h - 12} Z`} fill="#2A3558" />
      <path className="l4-vignette-arch" d={`M ${cx - 78 * u} ${base} Q ${cx - 70 * u} ${base - 78 * u} ${cx} ${apex} Q ${cx + 70 * u} ${base - 78 * u} ${cx + 78 * u} ${base} Z`} fill="#6E7FB0" stroke="#3B4A7A" strokeWidth={2} />
      <path d={`M ${cx - 22 * u} ${base} Q ${cx - 22 * u} ${base - 48 * u} ${cx} ${base - 50 * u} Q ${cx + 22 * u} ${base - 48 * u} ${cx + 22 * u} ${base} Z`} fill="#141A2E" />
      <g className="l4-vignette-lamp" transform={bumped ? `rotate(24 ${cx} ${lampY + 10 * u})` : undefined}>
        {bumped ? null : <circle className="l4-vignette-glow" cx={cx} cy={lampY} r={15 * u} fill={BOARD_COLORS.led} opacity={0.3} />}
        <rect className="l4-vignette-mount" x={cx - 9 * u} y={lampY + 5 * u} width={18 * u} height={7 * u} rx={2} fill="#FBFAF6" stroke="#8A9099" strokeWidth={1} />
        <circle cx={cx} cy={lampY} r={7 * u} fill={bumped ? "#5B6170" : "#FF5A4D"} stroke={bumped ? "#C9CED8" : BOARD_COLORS.ledEdge} strokeWidth={1.6} />
        {bumped ? <path d={`M ${cx + 6 * u} ${lampY + 9 * u} q ${7 * u} ${4 * u} ${4 * u} ${12 * u}`} fill="none" stroke="#C9CED8" strokeWidth={1.8} strokeLinecap="round" /> : null}
      </g>
    </g>
  );
}
