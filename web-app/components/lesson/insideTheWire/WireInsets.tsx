"use client";

// The zoom windows drawn in the free middle of the fort-lamp bench for "Inside the wire" (CircuitBench `center`).
// SVG only, in the bench's viewBox units. Motion runs on refs (no per-frame React renders) and stops under reduced
// motion, where state is carried by static arrows and text tags instead.

import { useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { CenterBox } from "@/components/lesson/switchItOn/CircuitBench";

const C = {
  card: "#FFFFFF",
  stroke: "#D9D4C8",
  ink: "#3C3C3C",
  ink2: "#5E646D",
  copper: "#C8763E",
  copperDark: "#9C5A2C",
  electron: "#2EA8E6",
  supply: "#D94A38",
  ret: "#3D434C",
  cta: "#1677A8",
  steel: "#8A9099",
  steelDark: "#5E646D",
};

function activate(event: ReactKeyboardEvent, run: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    run();
  }
}

export function InsetFrame({ box, title, children }: { box: CenterBox; title: string; children: ReactNode }) {
  return (
    <g>
      <rect
        x={box.left}
        y={box.top}
        width={box.right - box.left}
        height={box.bottom - box.top}
        rx={16}
        fill={C.card}
        fillOpacity={0.96}
        stroke={C.stroke}
        strokeWidth={2}
      />
      <text x={box.left + 16} y={box.top + 26} fontSize={16} fontWeight={700} fill={C.ink2} aria-hidden="true">
        {title}
      </text>
      {children}
    </g>
  );
}

function ElectronDot({ x, y, r = 8 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.electron} stroke="#FFFFFF" strokeWidth={1.4} />
      <line x1={-r * 0.45} x2={r * 0.45} y1={0} y2={0} stroke="#0B2A3A" strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

function Tag({ x, y, text }: { x: number; y: number; text: string }) {
  const w = text.length * 8.6 + 20;
  return (
    <g aria-hidden="true">
      <rect x={x - w / 2} y={y - 14} width={w} height={28} rx={14} fill="#FFFFFF" stroke={C.stroke} strokeWidth={2} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill={C.ink}>
        {text}
      </text>
    </g>
  );
}

// ── Card 1: the detached virtual sample on the tray ──────────────────────────────────

export function TraySample({
  box,
  stripped,
  interactive,
  onStrip,
}: {
  box: CenterBox;
  stripped: boolean;
  interactive: boolean;
  onStrip: () => void;
}) {
  const cx = (box.left + box.right) / 2;
  const y = box.top + 170;
  const x0 = box.left + 60;
  const x1 = box.right - 60;
  const bareTo = x0 + 130;
  return (
    <InsetFrame box={box} title="Bench tray · virtual sample, disconnected">
      <rect x={box.left + 30} y={y - 60} width={box.right - box.left - 60} height={120} rx={14} fill="#ECE7DB" stroke={C.stroke} />
      <g
        role="button"
        tabIndex={interactive && !stripped ? 0 : -1}
        aria-disabled={interactive && !stripped ? undefined : true}
        aria-label={stripped ? "Virtual wire sample, stripped to bare copper" : "Strip the virtual wire sample"}
        className="sio-bench-target"
        style={{ cursor: interactive && !stripped ? "pointer" : "default" }}
        onClick={() => interactive && !stripped && onStrip()}
        onKeyDown={(event) => interactive && !stripped && activate(event, onStrip)}
      >
        <rect x={x0 - 20} y={y - 44} width={x1 - x0 + 40} height={88} fill="transparent" />
        {/* copper core runs the full length; the jacket covers it unless stripped */}
        <line x1={x0} x2={x1} y1={y} y2={y} stroke={C.copper} strokeWidth={14} strokeLinecap="round" />
        {[-4, 0, 4].map((dy) => (
          <line key={dy} x1={x0} x2={stripped ? bareTo : x0} y1={y + dy} y2={y + dy} stroke={C.copperDark} strokeWidth={1.2} />
        ))}
        <rect
          x={stripped ? bareTo : x0 - 6}
          y={y - 16}
          width={(stripped ? x1 - bareTo : x1 - x0 + 12) + 6}
          height={32}
          rx={16}
          fill={C.supply}
          stroke="#1F2329"
          strokeOpacity={0.35}
          strokeWidth={2}
          className="itw-jacket"
        />
        <line x1={(stripped ? bareTo : x0) + 14} x2={x1 - 10} y1={y - 8} y2={y - 8} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={3} strokeLinecap="round" />
        <rect x={x0 - 26} y={y - 50} width={x1 - x0 + 52} height={100} rx={18} fill="none" className="sio-focus-ring" />
      </g>
      {stripped ? (
        <>
          <Tag x={x0 + 65} y={y + 70} text="Bare copper" />
          <Tag x={(bareTo + x1) / 2} y={y + 70} text="Plastic jacket" />
        </>
      ) : (
        <Tag x={cx} y={y + 82} text="Press the sample to strip it" />
      )}
    </InsetFrame>
  );
}

// ── Card 2: one copper atom ─────────────────────────────────────────────────────────

const SHELLS = [
  { r: 30, n: 2 },
  { r: 56, n: 8 },
  { r: 88, n: 18 },
  { r: 124, n: 1 },
];

export function AtomZoom({
  box,
  innerPulled,
  outerPulled,
  pulse,
  interactive,
  reducedMotion,
  onPull,
}: {
  box: CenterBox;
  innerPulled: boolean;
  outerPulled: boolean;
  /** Changes on every pull so the snap-back animation replays. */
  pulse: number;
  interactive: boolean;
  reducedMotion: boolean;
  onPull: (shell: "inner" | "outer") => void;
}) {
  const cx = (box.left + box.right) / 2;
  const cy = box.top + 30 + (box.bottom - box.top - 30) / 2;
  const innerAngle = 0; // the shell-2 electron at 3 o'clock is the one to pull
  const outerHome = { x: cx + SHELLS[3].r * Math.cos(-Math.PI / 4), y: cy + SHELLS[3].r * Math.sin(-Math.PI / 4) };
  const wanderTo = { x: box.right - 34, y: box.top + 58 };
  const outerAt = outerPulled ? wanderTo : outerHome;
  return (
    <InsetFrame box={box} title="Zoom · one copper atom">
      {/* neighbours at the edges: the atom sits in a grid; clipped above the footer line and inside the frame */}
      <clipPath id="itw-atom-neighbours">
        <rect x={box.left + 2} y={box.top + 2} width={box.right - box.left - 4} height={box.bottom - box.top - 40} />
      </clipPath>
      <g clipPath="url(#itw-atom-neighbours)" aria-hidden="true">
        {[
          [box.left + 20, cy],
          [box.right - 20, cy],
          [cx, box.bottom - 30],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={26} fill={C.copper} fillOpacity={0.25} />
        ))}
      </g>
      {SHELLS.map((shell) => (
        <circle key={shell.r} cx={cx} cy={cy} r={shell.r} fill="none" stroke={C.stroke} strokeWidth={2} aria-hidden="true" />
      ))}
      <circle cx={cx} cy={cy} r={18} fill={C.copper} stroke={C.copperDark} strokeWidth={2} aria-hidden="true" />
      <text x={cx} y={cy + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#FFFFFF" aria-hidden="true">
        Cu
      </text>
      <g aria-hidden="true">
        {SHELLS.slice(0, 3).flatMap((shell, s) =>
          Array.from({ length: shell.n }, (_, i) => {
            const a = (i / shell.n) * Math.PI * 2;
            if (s === 1 && i === innerAngle) return null; // drawn as the pull target below
            return <ElectronDot key={`${s}-${i}`} x={cx + shell.r * Math.cos(a)} y={cy + shell.r * Math.sin(a)} r={s === 2 ? 6 : 7} />;
          }),
        )}
      </g>
      <g
        role="button"
        tabIndex={interactive ? 0 : -1}
        aria-disabled={interactive ? undefined : true}
        aria-label="Pull an inner electron"
        className="sio-bench-target"
        style={{ cursor: interactive ? "pointer" : "default" }}
        onClick={() => interactive && onPull("inner")}
        onKeyDown={(event) => interactive && activate(event, () => onPull("inner"))}
      >
        <circle cx={cx + SHELLS[1].r} cy={cy} r={20} fill="transparent" />
        <g key={pulse} className={reducedMotion || !innerPulled ? undefined : "itw-snapback"} style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <ElectronDot x={cx + SHELLS[1].r} y={cy} r={8} />
        </g>
        <circle cx={cx + SHELLS[1].r} cy={cy} r={20} fill="none" className="sio-focus-ring" />
      </g>
      <g
        role="button"
        tabIndex={interactive ? 0 : -1}
        aria-disabled={interactive ? undefined : true}
        aria-label={outerPulled ? "Outer electron, wandering between atoms" : "Pull the outer electron"}
        className="sio-bench-target"
        style={{ cursor: interactive ? "pointer" : "default" }}
        onClick={() => interactive && onPull("outer")}
        onKeyDown={(event) => interactive && activate(event, () => onPull("outer"))}
      >
        <circle cx={outerAt.x} cy={outerAt.y} r={22} fill="transparent" />
        <g className={reducedMotion || !outerPulled ? undefined : "itw-wander"} style={{ transformOrigin: `${outerAt.x}px ${outerAt.y}px` }}>
          <ElectronDot x={outerAt.x} y={outerAt.y} r={9} />
        </g>
        <circle cx={outerAt.x} cy={outerAt.y} r={22} fill="none" className="sio-focus-ring" />
      </g>
      {innerPulled ? <Tag x={cx + SHELLS[1].r + 10} y={cy + 40} text="Inner: snaps back" /> : null}
      {outerPulled ? <Tag x={wanderTo.x - 70} y={wanderTo.y + 40} text="Outer: wanders" /> : null}
      <text x={box.left + 16} y={box.bottom - 14} fontSize={14} fontWeight={600} fill={C.ink2} aria-hidden="true">
        29 electrons in shells: 2, 8, 18, 1
      </text>
    </InsetFrame>
  );
}

// ── Card 3: the copper grid ─────────────────────────────────────────────────────────

const COLS = 5;
const ROWS = 3;
const LOOSE = 10;
/** Path units per second at full drift, matching the bench cutaway's slow crawl. */
const LATTICE_DRIFT = 40;

export function Lattice({
  box,
  drift,
  towardLeft,
  reducedMotion,
}: {
  box: CenterBox;
  /** 0..1 shared drift; 0 = no push or a break. */
  drift: number;
  /** Electrons drift toward battery + ; true when + is on the inset's left. */
  towardLeft: boolean;
  reducedMotion: boolean;
}) {
  // The bottom 88 units hold two rows: the drift arrow (bottom - 58), then the legend (bottom - 30), so they never overlap.
  const inner = { left: box.left + 24, right: box.right - 24, top: box.top + 46, bottom: box.bottom - 88 };
  const w = inner.right - inner.left;
  const h = inner.bottom - inner.top;
  const atoms = useMemo(
    () =>
      Array.from({ length: COLS * ROWS }, (_, i) => ({
        x: inner.left + ((i % COLS) + 0.5) * (w / COLS),
        y: inner.top + (Math.floor(i / COLS) + 0.5) * (h / ROWS),
      })),
    [h, inner.left, inner.top, w],
  );
  const lanes = useMemo(
    () => Array.from({ length: LOOSE }, (_, i) => ({ y: inner.top + ((i % (ROWS + 1)) / ROWS) * h, phase: (i / LOOSE) * w + (i % 3) * 17 })),
    [h, inner.top, w],
  );
  const atomRefs = useRef<Array<SVGGElement | null>>([]);
  const eRefs = useRef<Array<SVGGElement | null>>([]);
  const offset = useRef(0);
  const driftRef = useRef(drift);
  driftRef.current = drift;

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reducedMotion) offset.current += driftRef.current * LATTICE_DRIFT * dt;
      const t = now / 1000;
      atoms.forEach((a, i) => {
        const node = atomRefs.current[i];
        if (!node) return;
        const jx = reducedMotion ? 0 : Math.sin(t * 7 + i * 1.3) * 2.2;
        const jy = reducedMotion ? 0 : Math.cos(t * 6 + i * 2.1) * 2.2;
        node.setAttribute("transform", `translate(${(a.x + jx).toFixed(1)} ${(a.y + jy).toFixed(1)})`);
      });
      lanes.forEach((lane, i) => {
        const node = eRefs.current[i];
        if (!node) return;
        const dir = towardLeft ? -1 : 1;
        let x = (lane.phase + dir * offset.current) % w;
        if (x < 0) x += w;
        const jx = reducedMotion ? 0 : Math.sin(t * (4 + (i % 5)) + i) * 7;
        const jy = reducedMotion ? 0 : Math.cos(t * (3.5 + (i % 4)) + i * 1.9) * 7;
        node.setAttribute("transform", `translate(${(inner.left + x + jx).toFixed(1)} ${(lane.y + jy).toFixed(1)})`);
      });
      if (!reducedMotion) frame = requestAnimationFrame(step);
    };
    step(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [atoms, drift, inner.left, lanes, reducedMotion, towardLeft, w]);

  const arrowX = towardLeft ? inner.left + 40 : inner.right - 40;
  return (
    <InsetFrame box={box} title="Zoom · copper grid inside the wire">
      <g aria-hidden="true">
        {atoms.map((a, i) => (
          <g
            key={i}
            ref={(node) => {
              atomRefs.current[i] = node;
            }}
            transform={`translate(${a.x} ${a.y})`}
          >
            <circle r={22} fill={C.copper} stroke={C.copperDark} strokeWidth={2} />
          </g>
        ))}
        {lanes.map((lane, i) => (
          <g
            key={`e${i}`}
            ref={(node) => {
              eRefs.current[i] = node;
            }}
            transform={`translate(${inner.left + lane.phase} ${lane.y})`}
          >
            <ElectronDot x={0} y={0} r={8} />
          </g>
        ))}
        {drift > 0 ? (
          <g transform={`translate(${arrowX} ${box.bottom - 58})`}>
            <path
              d={towardLeft ? "M 30 0 L -24 0 M -12 -10 L -24 0 L -12 10" : "M -30 0 L 24 0 M 12 -10 L 24 0 L 12 10"}
              stroke={C.cta}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}
      </g>
      <g aria-hidden="true" fontSize={14} fontWeight={600} fill={C.ink2}>
        <circle cx={box.left + 26} cy={box.bottom - 30} r={9} fill={C.copper} />
        <text x={box.left + 42} y={box.bottom - 25}>Copper atom (stays in place)</text>
        <ElectronDot x={box.left + 262} y={box.bottom - 30} r={8} />
        <text x={box.left + 276} y={box.bottom - 25}>{drift > 0 ? "Loose electron, drifting" : "Loose electron"}</text>
      </g>
    </InsetFrame>
  );
}

// ── Card 4: IN/OUT counter ──────────────────────────────────────────────────────────

export function InOutCounter({
  box,
  count,
  running,
  labels,
}: {
  box: CenterBox;
  count: number | null;
  running: boolean;
  labels: { in: string; out: string };
}) {
  const cx = (box.left + box.right) / 2;
  const cy = box.top + 170;
  const value = count === null ? "—" : String(count);
  return (
    <InsetFrame box={box} title="Electron counter at the lamp">
      <circle cx={cx} cy={cy} r={40} fill={running ? "#FFF4C2" : "#FFFDF6"} stroke={C.ink2} strokeWidth={3} aria-hidden="true" />
      {[
        { x: box.left + 90, label: labels.in, arrow: "M -40 0 L 40 0 M 28 -10 L 40 0 L 28 10", ax: cx - 110 },
        { x: box.right - 90, label: labels.out, arrow: "M -40 0 L 40 0 M 28 -10 L 40 0 L 28 10", ax: cx + 110 },
      ].map((side) => (
        <g key={side.label} aria-hidden="true">
          <path d={side.arrow} transform={`translate(${side.ax} ${cy})`} stroke={C.cta} strokeWidth={4} fill="none" strokeLinecap="round" />
          <text x={side.x} y={cy + 92} textAnchor="middle" fontSize={15} fontWeight={700} fill={C.ink2}>
            {side.label}
          </text>
          <text x={side.x} y={cy + 136} textAnchor="middle" fontSize={40} fontWeight={800} fill={C.ink} className="sio-num">
            {value}
          </text>
        </g>
      ))}
      <text x={cx} y={box.bottom - 18} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.ink2} aria-hidden="true">
        {count === null ? "Answer first, then watch the count." : running ? "Counting while the lamp glows." : "Lamp off: nothing to count."}
      </text>
    </InsetFrame>
  );
}

// ── Cards 5-6: clip close-up ────────────────────────────────────────────────────────

export function ClipCloseUp({
  box,
  title,
  caption,
  on,
  stripped,
  insulation,
}: {
  box: CenterBox;
  title: string;
  caption: string;
  on: boolean;
  stripped: boolean;
  insulation: "supply" | "return";
}) {
  const cx = (box.left + box.right) / 2;
  const cy = box.top + 160;
  const jacketColor = insulation === "supply" ? C.supply : C.ret;
  const endX = on ? cx : cx - 70;
  return (
    <InsetFrame box={box} title={title}>
      <g aria-hidden="true">
        {/* post */}
        <rect x={cx - 16} y={cy + 34} width={32} height={60} rx={6} fill="#D8D2C4" stroke={C.steelDark} strokeWidth={2} />
        {/* the jumper: jacket from the left, end at the clip */}
        <rect x={box.left + 20} y={cy - 22} width={endX - (box.left + 20) - (stripped ? 70 : 0)} height={44} rx={22} fill={jacketColor} />
        {stripped ? (
          <g>
            <rect x={endX - 82} y={cy - 12} width={92} height={24} rx={12} fill={C.copper} stroke={C.copperDark} strokeWidth={2} />
            {[-6, 0, 6].map((dy) => (
              <line key={dy} x1={endX - 76} x2={endX + 4} y1={cy + dy} y2={cy + dy} stroke={C.copperDark} strokeWidth={1.4} />
            ))}
          </g>
        ) : (
          <rect x={endX - 60} y={cy - 22} width={72} height={44} rx={22} fill={jacketColor} stroke="#1F2329" strokeOpacity={0.4} strokeWidth={2} />
        )}
        {/* jaws: closed on the end when on the post, open and empty above it when off */}
        {on ? (
          <g>
            <path d={`M ${cx - 34} ${cy - 46} L ${cx + 34} ${cy - 46} L ${cx + 26} ${cy - 14} L ${cx - 26} ${cy - 14} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={3} />
            <path d={`M ${cx - 34} ${cy + 46} L ${cx + 34} ${cy + 46} L ${cx + 26} ${cy + 14} L ${cx - 26} ${cy + 14} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={3} />
          </g>
        ) : (
          <g>
            <path d={`M ${cx - 30} ${cy + 4} L ${cx + 30} ${cy - 20} L ${cx + 30} ${cy - 6} L ${cx - 24} ${cy + 16} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={3} />
            <path d={`M ${cx - 30} ${cy + 30} L ${cx + 30} ${cy + 30} L ${cx + 24} ${cy + 18} L ${cx - 24} ${cy + 18} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={3} />
          </g>
        )}
      </g>
      <text x={cx} y={box.bottom - 70} textAnchor="middle" fontSize={17} fontWeight={700} fill={C.ink}>
        {caption}
      </text>
      <text x={cx} y={box.bottom - 42} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.ink2} aria-hidden="true">
        {stripped ? "Copper strands at the end" : "Plastic over the end"}
      </text>
    </InsetFrame>
  );
}
