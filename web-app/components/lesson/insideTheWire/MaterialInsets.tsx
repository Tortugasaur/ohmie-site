"use client";

// Zoom windows for the cards "Inside Copper & Insulation" adds to the wire bench (CircuitBench `center`): Card 3's
// like/opposite charge pairs, Card 5's five-sample test bay with its atom window, and Card 7's simulated two-layer
// sample with its two neutral instrument readouts. SVG in the bench's viewBox units. Motion runs on refs or short CSS
// transitions and stops under reduced motion, where the end state is drawn directly.

import { useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { CenterBox } from "@/components/lesson/switchItOn/CircuitBench";
import { InsetFrame } from "@/components/lesson/insideTheWire/WireInsets";
import { MATERIALS, conducts, type MaterialId } from "@/lib/lesson/insideTheWire/materials";

const C = {
  stroke: "#D9D4C8",
  ink: "#3C3C3C",
  ink2: "#5E646D",
  copper: "#C8763E",
  copperDark: "#9C5A2C",
  electron: "#2EA8E6",
  cta: "#1677A8",
  steel: "#8A9099",
  steelDark: "#5E646D",
  paper: "#F7F4EC",
  lit: "#FFD54A",
};

function activate(event: ReactKeyboardEvent, run: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    run();
  }
}

function Charge({ x, y, sign, r = 18 }: { x: number; y: number; sign: "-" | "+"; r?: number }) {
  const minus = sign === "-";
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={minus ? C.electron : C.copper} stroke={minus ? "#FFFFFF" : C.copperDark} strokeWidth={2} />
      <line x1={-r * 0.45} x2={r * 0.45} y1={0} y2={0} stroke={minus ? "#0B2A3A" : "#FFFFFF"} strokeWidth={3} strokeLinecap="round" />
      {minus ? null : <line x1={0} x2={0} y1={-r * 0.45} y2={r * 0.45} stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />}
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

// ── Card 3: like and opposite charges ─────────────────────────────────────────────

export function ChargePairs({
  box,
  minusMinus,
  minusPlus,
  reducedMotion,
  labels,
  onTest,
}: {
  box: CenterBox;
  minusMinus: boolean;
  minusPlus: boolean;
  reducedMotion: boolean;
  labels: { minusMinus: string; minusPlus: string };
  onTest: (test: "minusMinus" | "minusPlus") => void;
}) {
  const cx = (box.left + box.right) / 2;
  const rows = [
    { test: "minusMinus" as const, y: box.top + 112, done: minusMinus, label: labels.minusMinus, signs: ["-", "-"] as const },
    { test: "minusPlus" as const, y: box.top + 250, done: minusPlus, label: labels.minusPlus, signs: ["-", "+"] as const },
  ];
  const transition = reducedMotion ? undefined : "transform 160ms cubic-bezier(.3,1.5,.5,1)";
  return (
    <InsetFrame box={box} title="Zoom · like and opposite charges">
      {rows.map((row) => {
        // Start 120 apart; like charges end 250 apart, opposite charges end touching.
        const half = row.done ? (row.test === "minusMinus" ? 125 : 21) : 60;
        return (
          <g
            key={row.test}
            role="button"
            tabIndex={0}
            aria-pressed={row.done}
            aria-label={row.done ? `${row.label}: ${row.test === "minusMinus" ? "they push apart" : "they pull together"}` : row.label}
            className="sio-bench-target"
            style={{ cursor: "pointer" }}
            onClick={() => onTest(row.test)}
            onKeyDown={(event) => activate(event, () => onTest(row.test))}
          >
            <rect x={box.left + 24} y={row.y - 52} width={box.right - box.left - 48} height={104} rx={16} fill={C.paper} />
            <text x={box.left + 40} y={row.y - 30} fontSize={14} fontWeight={700} fill={C.ink2} aria-hidden="true">
              {row.label}
            </text>
            {row.done && row.test === "minusMinus" ? (
              <g aria-hidden="true" stroke={C.electron} strokeWidth={2.5} fill="none" strokeOpacity={0.6}>
                <path d={`M ${cx - 24} ${row.y - 22} Q ${cx - 36} ${row.y} ${cx - 24} ${row.y + 22}`} />
                <path d={`M ${cx + 24} ${row.y - 22} Q ${cx + 36} ${row.y} ${cx + 24} ${row.y + 22}`} />
                <path d={`M ${cx - 44} ${row.y - 30} Q ${cx - 60} ${row.y} ${cx - 44} ${row.y + 30}`} />
                <path d={`M ${cx + 44} ${row.y - 30} Q ${cx + 60} ${row.y} ${cx + 44} ${row.y + 30}`} />
              </g>
            ) : null}
            <g style={{ transform: `translateX(${-half}px)`, transition }} aria-hidden="true">
              <Charge x={cx} y={row.y + 6} sign={row.signs[0]} />
            </g>
            <g style={{ transform: `translateX(${half}px)`, transition }} aria-hidden="true">
              <Charge x={cx} y={row.y + 6} sign={row.signs[1]} />
            </g>
            {row.done ? (
              <Tag x={box.right - 100} y={row.y - 30} text={row.test === "minusMinus" ? "Push apart" : "Pull together"} />
            ) : (
              <Tag x={box.right - 92} y={row.y - 30} text="Press to test" />
            )}
            <rect x={box.left + 20} y={row.y - 56} width={box.right - box.left - 40} height={112} rx={18} fill="none" className="sio-focus-ring" />
          </g>
        );
      })}
      <text x={box.left + 16} y={box.bottom - 14} fontSize={14} fontWeight={600} fill={C.ink2} aria-hidden="true">
        Blue: negative (−) · Copper: positive (+)
      </text>
    </InsetFrame>
  );
}

// ── Material looks (shape and texture, never color alone) ───────────────────────────────

const LOOK: Record<MaterialId, { fill: string; stroke: string; atom: string }> = {
  copperStrip: { fill: "#C8763E", stroke: "#9C5A2C", atom: "#C8763E" },
  aluminumFoil: { fill: "#CDD2D9", stroke: "#8A9099", atom: "#AEB5BF" },
  rubber: { fill: "#34373C", stroke: "#1F2226", atom: "#55595F" },
  glass: { fill: "#DDF0F6", stroke: "#7FAFC2", atom: "#A9D3E2" },
  dryWood: { fill: "#C99A5E", stroke: "#8E6634", atom: "#B88A52" },
};

/** One material drawn in a rectangle with its own texture: strip sheen, foil crinkle, rubber, glass shine, wood grain. */
export function MaterialBlock({ id, x, y, w, h, rx = 8 }: { id: MaterialId; x: number; y: number; w: number; h: number; rx?: number }) {
  const look = LOOK[id];
  const lines: ReactNode[] = [];
  if (id === "copperStrip") {
    lines.push(<line key="s1" x1={x + 8} x2={x + w - 8} y1={y + h * 0.3} y2={y + h * 0.3} stroke="#E9A77A" strokeWidth={2} />);
  } else if (id === "aluminumFoil") {
    const pts: string[] = [];
    for (let i = 0; i <= 12; i += 1) pts.push(`${x + (w * i) / 12},${y + h * (i % 2 === 0 ? 0.35 : 0.65)}`);
    lines.push(<polyline key="f1" points={pts.join(" ")} fill="none" stroke="#8A9099" strokeWidth={1.5} />);
  } else if (id === "glass") {
    lines.push(<line key="g1" x1={x + 10} x2={x + w * 0.45} y1={y + h * 0.28} y2={y + h * 0.28} stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />);
  } else if (id === "dryWood") {
    for (const f of [0.3, 0.55, 0.78]) {
      lines.push(
        <path
          key={`w${f}`}
          d={`M ${x + 4} ${y + h * f} q ${w / 4} ${-h * 0.12} ${w / 2} 0 t ${w / 2 - 8} 0`}
          fill="none"
          stroke="#8E6634"
          strokeWidth={1.4}
        />,
      );
    }
  } else if (id === "rubber") {
    lines.push(<line key="r1" x1={x + 12} x2={x + w - 12} y1={y + h * 0.25} y2={y + h * 0.25} stroke="#5C6066" strokeWidth={2} strokeLinecap="round" />);
  }
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={look.fill} fillOpacity={id === "glass" ? 0.85 : 1} stroke={look.stroke} strokeWidth={2} />
      {lines}
    </g>
  );
}

/** A small HTML-side swatch for tray buttons. */
export function MaterialSwatch({ id }: { id: MaterialId }) {
  return (
    <svg width={30} height={18} viewBox="0 0 30 18" aria-hidden="true" focusable="false">
      <MaterialBlock id={id} x={1} y={2} w={28} h={14} rx={4} />
    </svg>
  );
}

// ── Atom window: loose electrons drift in metals, bound electrons stay home in insulators ─────

const W_COLS = 6;
const W_ROWS = 2;
const LOOSE = 9;
const WINDOW_DRIFT = 40;

function AtomWindow({
  x,
  y,
  w,
  h,
  material,
  drift,
  towardLeft,
  reducedMotion,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  material: MaterialId;
  drift: number;
  towardLeft: boolean;
  reducedMotion: boolean;
}) {
  const free = conducts(material);
  const atoms = useMemo(
    () =>
      Array.from({ length: W_COLS * W_ROWS }, (_, i) => ({
        x: x + ((i % W_COLS) + 0.5) * (w / W_COLS),
        y: y + (Math.floor(i / W_COLS) + 0.5) * (h / W_ROWS),
      })),
    [h, w, x, y],
  );
  // Metals: loose electrons in lanes between rows. Insulators: one bound electron beside each atom.
  const electrons = useMemo(
    () =>
      free
        ? Array.from({ length: LOOSE }, (_, i) => ({ lane: y + (i % (W_ROWS + 1)) * (h / W_ROWS), phase: (i / LOOSE) * w + (i % 3) * 13 }))
        : atoms.map((a, i) => ({ lane: a.y, phase: a.x - x + (i % 2 === 0 ? 20 : -20) })),
    [atoms, free, h, w, x, y],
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
      if (!reducedMotion && free) offset.current += driftRef.current * WINDOW_DRIFT * dt;
      const t = now / 1000;
      atoms.forEach((a, i) => {
        const node = atomRefs.current[i];
        if (!node) return;
        const jx = reducedMotion ? 0 : Math.sin(t * 7 + i * 1.3) * 1.8;
        const jy = reducedMotion ? 0 : Math.cos(t * 6 + i * 2.1) * 1.8;
        node.setAttribute("transform", `translate(${(a.x + jx).toFixed(1)} ${(a.y + jy).toFixed(1)})`);
      });
      electrons.forEach((e, i) => {
        const node = eRefs.current[i];
        if (!node) return;
        let ex = e.phase;
        if (free) {
          ex = (e.phase + (towardLeft ? -1 : 1) * offset.current) % w;
          if (ex < 0) ex += w;
        }
        const amp = free ? 6 : 3;
        const jx = reducedMotion ? 0 : Math.sin(t * (4 + (i % 5)) + i) * amp;
        const jy = reducedMotion ? 0 : Math.cos(t * (3.5 + (i % 4)) + i * 1.9) * amp;
        node.setAttribute("transform", `translate(${(x + ex + jx).toFixed(1)} ${(e.lane + jy).toFixed(1)})`);
      });
      if (!reducedMotion) frame = requestAnimationFrame(step);
    };
    step(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [atoms, electrons, free, reducedMotion, towardLeft, w, x]);

  const look = LOOK[material];
  return (
    <g aria-hidden="true">
      <rect x={x - 12} y={y - 8} width={w + 24} height={h + 16} rx={12} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
      {atoms.map((a, i) => (
        <g
          key={`a${i}`}
          ref={(node) => {
            atomRefs.current[i] = node;
          }}
          transform={`translate(${a.x} ${a.y})`}
        >
          <circle r={14} fill={look.atom} stroke={look.stroke} strokeWidth={1.5} />
        </g>
      ))}
      {electrons.map((e, i) => (
        <g
          key={`e${i}`}
          ref={(node) => {
            eRefs.current[i] = node;
          }}
          transform={`translate(${x + e.phase} ${e.lane})`}
        >
          <circle r={6} fill={C.electron} stroke="#FFFFFF" strokeWidth={1.2} />
          <line x1={-2.7} x2={2.7} y1={0} y2={0} stroke="#0B2A3A" strokeWidth={1.6} strokeLinecap="round" />
        </g>
      ))}
      {free && drift > 0 ? (
        <path
          transform={`translate(${towardLeft ? x + 30 : x + w - 30} ${y + h + 20})`}
          d={towardLeft ? "M 26 0 L -20 0 M -10 -8 L -20 0 L -10 8" : "M -26 0 L 20 0 M 10 -8 L 20 0 L 10 8"}
          stroke={C.cta}
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </g>
  );
}

// ── Card 5: the test bay ───────────────────────────────────────────────────────────

function BayJaw({ x, y }: { x: number; y: number }) {
  return (
    <g aria-hidden="true">
      <path d={`M ${x - 18} ${y - 34} L ${x + 18} ${y - 34} L ${x + 14} ${y - 12} L ${x - 14} ${y - 12} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={2.5} />
      <path d={`M ${x - 18} ${y + 34} L ${x + 18} ${y + 34} L ${x + 14} ${y + 12} L ${x - 14} ${y + 12} Z`} fill={C.steel} stroke={C.steelDark} strokeWidth={2.5} />
    </g>
  );
}

export function MaterialBay({
  box,
  sample,
  lampBright,
  drift,
  towardLeft,
  reducedMotion,
  tested,
}: {
  box: CenterBox;
  sample: MaterialId | null;
  lampBright: boolean;
  drift: number;
  towardLeft: boolean;
  reducedMotion: boolean;
  tested: number;
}) {
  const jawL = box.left + 70;
  const jawR = box.right - 70;
  const y = box.top + 96;
  return (
    <InsetFrame box={box} title="Test bay · in the lamp's supply lead">
      <text x={box.right - 16} y={box.top + 26} textAnchor="end" fontSize={14} fontWeight={700} fill={C.ink2} aria-hidden="true">
        Tested {tested} of 5
      </text>
      {/* leads into the bay */}
      <line x1={box.left + 16} x2={jawL} y1={y} y2={y} stroke="#D94A38" strokeWidth={10} strokeLinecap="round" aria-hidden="true" />
      <line x1={jawR} x2={box.right - 16} y1={y} y2={y} stroke="#D94A38" strokeWidth={10} strokeLinecap="round" aria-hidden="true" />
      {sample ? (
        <MaterialBlock id={sample} x={jawL - 10} y={y - 15} w={jawR - jawL + 20} h={30} />
      ) : (
        <rect x={jawL} y={y - 15} width={jawR - jawL} height={30} rx={8} fill="none" stroke={C.steel} strokeWidth={2} strokeDasharray="6 5" aria-hidden="true" />
      )}
      <BayJaw x={jawL} y={y} />
      <BayJaw x={jawR} y={y} />
      <text x={(jawL + jawR) / 2} y={y + 62} textAnchor="middle" fontSize={17} fontWeight={700} fill={C.ink}>
        {sample ? MATERIALS[sample].name : "Empty bay"}
      </text>
      {sample ? (
        <g aria-hidden="true">
          <circle cx={(jawL + jawR) / 2 - 64} cy={y + 90} r={9} fill={lampBright ? C.lit : "#B7BCC4"} stroke={lampBright ? "#E8A400" : C.steel} strokeWidth={2} />
          <text x={(jawL + jawR) / 2 - 48} y={y + 95} fontSize={15} fontWeight={700} fill={C.ink2}>
            {lampBright ? "Lamp bright" : "Lamp off"}
          </text>
        </g>
      ) : null}
      {sample ? (
        <>
          <AtomWindow
            key={sample}
            x={box.left + 40}
            y={box.top + 222}
            w={box.right - box.left - 80}
            h={86}
            material={sample}
            drift={drift}
            towardLeft={towardLeft}
            reducedMotion={reducedMotion}
          />
          <text x={box.left + 16} y={box.bottom - 10} fontSize={13} fontWeight={600} fill={C.ink2} aria-hidden="true">
            {conducts(sample)
              ? drift > 0
                ? "Zoom: loose outer electrons drift between atoms"
                : "Zoom: loose outer electrons, no push"
              : "Zoom: every electron stays bound to its atom"}
          </text>
        </>
      ) : null}
    </InsetFrame>
  );
}

// ── Card 7: the simulated two-layer sample ──────────────────────────────────────────

export function TwoLayerSample({
  box,
  core,
  jacket,
  slot,
  lampBright,
  probeConducting,
}: {
  box: CenterBox;
  core: MaterialId;
  jacket: MaterialId;
  slot: "core" | "jacket";
  lampBright: boolean;
  probeConducting: boolean;
}) {
  const cx = (box.left + box.right) / 2;
  const jy = box.top + 104;
  const jh = 66;
  const jx0 = box.left + 96;
  const jx1 = box.right - 96;
  const coreH = 24;
  const coreY = jy + jh / 2 - coreH / 2;
  const cx0 = box.left + 40;
  const cx1 = box.right - 40;
  return (
    <InsetFrame box={box} title="Simulated two-layer sample">
      {/* outer test probe: a continuity head with two pins resting on the jacket surface */}
      <g aria-hidden="true">
        <rect x={cx - 92} y={box.top + 38} width={184} height={28} rx={8} fill="#FFFFFF" stroke={C.steelDark} strokeWidth={2} />
        <text x={cx} y={box.top + 57} textAnchor="middle" fontSize={13} fontWeight={700} fill={C.ink2}>
          Outer test probe
        </text>
        {[-50, 50].map((dx) => (
          <line key={dx} x1={cx + dx} x2={cx + dx} y1={box.top + 66} y2={jy + 2} stroke={C.steelDark} strokeWidth={4} strokeLinecap="round" />
        ))}
      </g>
      {/* core runs past both jacket ends so the bay jaws grip it; the jacket sleeves the middle */}
      <MaterialBlock id={core} x={cx0} y={coreY} w={cx1 - cx0} h={coreH} rx={10} />
      <MaterialBlock id={jacket} x={jx0} y={jy} w={jx1 - jx0} h={jh} rx={jh / 2} />
      <g aria-hidden="true">
        {/* the core shows through the jacket's cut ends */}
        <rect x={jx0 - 2} y={coreY} width={16} height={coreH} rx={6} fill="none" stroke={LOOK[core].stroke} strokeWidth={2} />
        <rect x={jx1 - 14} y={coreY} width={16} height={coreH} rx={6} fill="none" stroke={LOOK[core].stroke} strokeWidth={2} />
        <BayJaw x={cx0 + 14} y={jy + jh / 2} />
        <BayJaw x={cx1 - 14} y={jy + jh / 2} />
        {slot === "core" ? (
          <rect x={cx0 - 6} y={coreY - 6} width={cx1 - cx0 + 12} height={coreH + 12} rx={14} fill="none" stroke={C.cta} strokeWidth={3} strokeDasharray="7 5" />
        ) : (
          <rect x={jx0 - 6} y={jy - 6} width={jx1 - jx0 + 12} height={jh + 12} rx={(jh + 12) / 2} fill="none" stroke={C.cta} strokeWidth={3} strokeDasharray="7 5" />
        )}
      </g>
      <g fontSize={14} fontWeight={700} fill={C.ink}>
        <text x={box.left + 40} y={jy + jh + 32}>
          Inner core: {MATERIALS[core].name}
        </text>
        <text x={box.right - 40} y={jy + jh + 32} textAnchor="end">
          Outer jacket: {MATERIALS[jacket].name}
        </text>
      </g>
      {/* the two neutral readouts */}
      <g aria-hidden="true">
        {[
          { x: box.left + 24, label: "Fort lamp", value: lampBright ? "Bright" : "Dark", on: lampBright },
          { x: cx + 8, label: "Outer test probe", value: probeConducting ? "Conducting" : "Insulated", on: probeConducting },
        ].map((r) => (
          <g key={r.label}>
            <rect x={r.x} y={box.bottom - 92} width={(box.right - box.left) / 2 - 32} height={72} rx={12} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
            <text x={r.x + 14} y={box.bottom - 66} fontSize={13} fontWeight={700} fill={C.ink2}>
              {r.label}
            </text>
            <circle cx={r.x + 22} cy={box.bottom - 40} r={8} fill={r.on ? (r.label === "Fort lamp" ? C.lit : C.cta) : "#B7BCC4"} stroke={C.steelDark} strokeWidth={1.5} />
            <text x={r.x + 38} y={box.bottom - 34} fontSize={20} fontWeight={800} fill={C.ink}>
              {r.value}
            </text>
          </g>
        ))}
      </g>
    </InsetFrame>
  );
}
