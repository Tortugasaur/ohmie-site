import type { ReactNode } from "react";

export interface SchematicRendererProps {
  name: string;
  className?: string;
  children?: ReactNode;
}

const C = {
  base: "#FBF9F1",
  cream: "#F8F3E6",
  creamDeep: "#F1E9D5",
  card: "#FFFFFF",
  stroke: "#E8E2D2",
  ink: "#3C3C3C",
  inkMid: "#6B6257",
  navy: "#14213D",
  electric: "#2EA8E6",
  electricDk: "#136A97",
  electricTint: "#EAF6FD",
  amber: "#FFB020",
  amberDk: "#D68F0A",
  amberTint: "#FFF4DC",
  leaf: "#58CC02",
  leafDk: "#2F7A00",
  leafTint: "#EEF9E4",
  heart: "#FF4B4B",
  heartTint: "#FFE8E8",
  pcb: "#1E5E3E",
  pcbLight: "#2D7A52",
  copper: "#E5A54B",
} as const;

// ---------- Reusable SVG electrical primitives (centered coords) ----------

function ResistorH({
  x,
  y,
  w = 48,
  label,
  color = C.ink,
}: {
  x: number;
  y: number;
  w?: number;
  label?: string;
  color?: string;
}) {
  const half = w / 2;
  const step = w / 6;
  const amp = 7;
  const pts = [
    `${x - half},${y}`,
    `${x - half + step * 0.5},${y - amp}`,
    `${x - half + step * 1.5},${y + amp}`,
    `${x - half + step * 2.5},${y - amp}`,
    `${x - half + step * 3.5},${y + amp}`,
    `${x - half + step * 4.5},${y - amp}`,
    `${x - half + step * 5.5},${y + amp}`,
    `${x + half},${y}`,
  ].join(" ");
  return (
    <g>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {label && (
        <text x={x} y={y - 13} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={color}>
          {label}
        </text>
      )}
    </g>
  );
}

function ResistorV({
  x,
  y,
  h = 44,
  label,
  labelDx = 15,
  color = C.ink,
}: {
  x: number;
  y: number;
  h?: number;
  label?: string;
  labelDx?: number;
  color?: string;
}) {
  const half = h / 2;
  const step = h / 6;
  const amp = 6.5;
  const pts = [
    `${x},${y - half}`,
    `${x - amp},${y - half + step * 0.5}`,
    `${x + amp},${y - half + step * 1.5}`,
    `${x - amp},${y - half + step * 2.5}`,
    `${x + amp},${y - half + step * 3.5}`,
    `${x - amp},${y - half + step * 4.5}`,
    `${x + amp},${y - half + step * 5.5}`,
    `${x},${y + half}`,
  ].join(" ");
  return (
    <g>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {label && (
        <text
          x={x + labelDx}
          y={y + 3}
          textAnchor={labelDx >= 0 ? "start" : "end"}
          fontSize={10.5}
          fontWeight={800}
          fill={color}
        >
          {label}
        </text>
      )}
    </g>
  );
}

function BatteryV({
  x,
  y,
  label = "5 V",
  labelDx = -22,
}: {
  x: number;
  y: number;
  label?: string;
  labelDx?: number;
}) {
  return (
    <g>
      <line x1={x} y1={y - 22} x2={x} y2={y - 6} stroke={C.ink} strokeWidth={2.4} />
      <line x1={x - 14} y1={y - 6} x2={x + 14} y2={y - 6} stroke={C.heart} strokeWidth={3} strokeLinecap="round" />
      <line x1={x - 8} y1={y + 5} x2={x + 8} y2={y + 5} stroke={C.navy} strokeWidth={3.2} strokeLinecap="round" />
      <line x1={x} y1={y + 5} x2={x} y2={y + 22} stroke={C.ink} strokeWidth={2.4} />
      <text x={x + 12} y={y - 11} fontSize={9.5} fontWeight={900} fill={C.heart}>
        +
      </text>
      <text
        x={x + labelDx}
        y={y + 4}
        textAnchor={labelDx < 0 ? "end" : "start"}
        fontSize={11}
        fontWeight={800}
        fill={C.ink}
      >
        {label}
      </text>
    </g>
  );
}

function CapacitorV({
  x,
  y,
  label = "C",
  labelDx = 18,
  color = C.electricDk,
}: {
  x: number;
  y: number;
  label?: string;
  labelDx?: number;
  color?: string;
}) {
  return (
    <g>
      <line x1={x} y1={y - 22} x2={x} y2={y - 5} stroke={C.ink} strokeWidth={2.4} />
      <line x1={x - 14} y1={y - 5} x2={x + 14} y2={y - 5} stroke={color} strokeWidth={3.2} strokeLinecap="round" />
      <line x1={x - 14} y1={y + 5} x2={x + 14} y2={y + 5} stroke={color} strokeWidth={3.2} strokeLinecap="round" />
      <line x1={x} y1={y + 5} x2={x} y2={y + 22} stroke={C.ink} strokeWidth={2.4} />
      {label && (
        <text
          x={x + labelDx}
          y={y + 4}
          textAnchor={labelDx >= 0 ? "start" : "end"}
          fontSize={11}
          fontWeight={800}
          fill={color}
        >
          {label}
        </text>
      )}
    </g>
  );
}

function Ground({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={C.ink} strokeWidth={2.2} strokeLinecap="round">
      <line x1={x} y1={y} x2={x} y2={y + 8} />
      <line x1={x - 11} y1={y + 8} x2={x + 11} y2={y + 8} />
      <line x1={x - 7} y1={y + 13} x2={x + 7} y2={y + 13} />
      <line x1={x - 3} y1={y + 18} x2={x + 3} y2={y + 18} />
    </g>
  );
}

function LedV({ x, y, color = C.heart, lit = true }: { x: number; y: number; color?: string; lit?: boolean }) {
  return (
    <g>
      {lit && <circle cx={x} cy={y} r={16} fill={color} fillOpacity={0.16} />}
      <polygon
        points={`${x - 10},${y - 9} ${x + 10},${y - 9} ${x},${y + 8}`}
        fill={lit ? color : C.cream}
        stroke={color}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <line x1={x - 10} y1={y + 9} x2={x + 10} y2={y + 9} stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      {lit && (
        <g stroke={C.amberDk} strokeWidth={1.7} strokeLinecap="round">
          <line x1={x + 12} y1={y - 4} x2={x + 20} y2={y - 10} />
          <line x1={x + 14} y1={y + 3} x2={x + 22} y2={y - 3} />
        </g>
      )}
    </g>
  );
}

function MotorCircle({ x, y, r = 20, label = "M" }: { x: number; y: number; r?: number; label?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={C.amberTint} stroke={C.amberDk} strokeWidth={2.4} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={900} fill={C.navy}>
        {label}
      </text>
    </g>
  );
}

function Pill({
  x,
  y,
  text,
  bg = C.card,
  fg = C.ink,
  border = C.stroke,
}: {
  x: number;
  y: number;
  text: string;
  bg?: string;
  fg?: string;
  border?: string;
}) {
  const w = Math.max(38, text.length * 6.4 + 14);
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={-w / 2} y={-10} width={w} height={20} rx={10} fill={bg} stroke={border} strokeWidth={1.2} />
      <text x={0} y={3.5} textAnchor="middle" fontSize={10} fontWeight={800} fill={fg}>
        {text}
      </text>
    </g>
  );
}

// ---------- Parameterized Schematic Renderers (11 variants) ----------

function renderAdcSteps(bits: number) {
  const levels = Math.min(32, Math.max(2, Math.pow(2, bits)));
  const x0 = -132;
  const x1 = 132;
  const yBot = 62;
  const yTop = -62;
  const w = x1 - x0;
  const h = yBot - yTop;

  const sinePts: string[] = [];
  const stairPts: string[] = [];
  const samples = 64;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = x0 + t * w;
    const norm = 0.5 + 0.45 * Math.sin(t * Math.PI * 2 - Math.PI / 2);
    const y = yBot - norm * h;
    sinePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);

    const q = Math.min(levels - 1, Math.floor(norm * levels));
    const qy = yBot - ((q + 0.5) / levels) * h;
    if (i > 0) {
      const prevX = x0 + ((i - 1) / samples) * w;
      stairPts.push(`${prevX.toFixed(1)},${qy.toFixed(1)}`);
    }
    stairPts.push(`${x.toFixed(1)},${qy.toFixed(1)}`);
  }

  return (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>
        {bits}-bit ADC ({levels} discrete steps)
      </text>
      {/* Quantization bands */}
      {Array.from({ length: levels }, (_, i) => {
        const y = yBot - ((i + 1) / levels) * h;
        return (
          <g key={i}>
            <line x1={x0} y1={y} x2={x1} y2={y} stroke={C.stroke} strokeWidth={1} strokeDasharray="3 3" />
            {levels <= 8 && (
              <text x={x0 - 8} y={y + h / (levels * 2) + 3} textAnchor="end" fontSize={9} fontWeight={700} fill={C.inkMid}>
                {i}
              </text>
            )}
          </g>
        );
      })}
      {/* Axes */}
      <line x1={x0} y1={yBot} x2={x1 + 8} y2={yBot} stroke={C.inkMid} strokeWidth={1.6} />
      <line x1={x0} y1={yBot} x2={x0} y2={yTop - 8} stroke={C.inkMid} strokeWidth={1.6} />
      {/* Smooth analog wave */}
      <polyline points={sinePts.join(" ")} fill="none" stroke={C.amber} strokeWidth={2.2} strokeDasharray="4 3" />
      {/* Quantized staircase */}
      <polyline points={stairPts.join(" ")} fill="none" stroke={C.electric} strokeWidth={2.8} strokeLinejoin="miter" />
      <Pill x={-62} y={84} text="Analog input" bg={C.amberTint} fg={C.amberDk} border={C.amber} />
      <Pill x={62} y={84} text={`${bits}-bit staircase`} bg={C.electricTint} fg={C.electricDk} border={C.electric} />
    </g>
  );
}

function renderPwmWaveDuty(duty: number, showAvg: boolean) {
  const d = Math.max(0, Math.min(100, duty));
  const x0 = -135;
  const yLow = 42;
  const yHigh = -42;
  const period = 90;
  const onW = (period * d) / 100;
  const cycles = 3;

  const pts: string[] = [];
  for (let c = 0; c < cycles; c++) {
    const cx = x0 + c * period;
    pts.push(`${cx},${yLow}`);
    if (d > 0) {
      pts.push(`${cx},${yHigh}`, `${cx + onW},${yHigh}`);
    }
    pts.push(`${cx + onW},${yLow}`, `${cx + period},${yLow}`);
  }

  const avgY = yLow - ((yLow - yHigh) * d) / 100;
  const vAvg = ((5 * d) / 100).toFixed(2);

  return (
    <g>
      <text x={0} y={-82} textAnchor="middle" fontSize={12.5} fontWeight={900} fill={C.navy}>
        PWM Signal — {d}% Duty Cycle
      </text>
      <line x1={x0 - 8} y1={yLow} x2={x0 + period * cycles + 8} y2={yLow} stroke={C.inkMid} strokeWidth={1.5} />
      <line x1={x0} y1={yLow + 10} x2={x0} y2={yHigh - 16} stroke={C.inkMid} strokeWidth={1.5} />
      <text x={x0 - 10} y={yHigh + 4} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.inkMid}>
        5V
      </text>
      <text x={x0 - 10} y={yLow + 4} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.inkMid}>
        0V
      </text>
      {/* Shaded ON intervals */}
      {Array.from({ length: cycles }, (_, c) => (
        <rect
          key={c}
          x={x0 + c * period}
          y={yHigh}
          width={onW}
          height={yLow - yHigh}
          fill={C.electric}
          fillOpacity={0.14}
        />
      ))}
      <polyline points={pts.join(" ")} fill="none" stroke={C.electric} strokeWidth={3} strokeLinejoin="round" />
      {showAvg && (
        <g>
          <line
            x1={x0}
            y1={avgY}
            x2={x0 + period * cycles}
            y2={avgY}
            stroke={C.amberDk}
            strokeWidth={2.2}
            strokeDasharray="6 4"
          />
          <Pill x={86} y={avgY - 14} text={`Avg ≈ ${vAvg} V`} bg={C.amberTint} fg={C.amberDk} border={C.amber} />
        </g>
      )}
      <text x={0} y={76} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.inkMid}>
        ON {d}% · OFF {100 - d}% each cycle
      </text>
    </g>
  );
}

function renderFirstCircuitBoard(lit: string | null) {
  const isLit = (zone: string) => lit === zone;
  return (
    <g>
      {/* Breadboard plastic body */}
      <rect x={-146} y={-84} width={292} height={168} rx={12} fill="#FFFFFF" stroke={C.stroke} strokeWidth={2} />

      {/* Top + power rail */}
      <rect
        x={-136}
        y={-76}
        width={272}
        height={22}
        rx={5}
        fill={isLit("plusRail") ? C.heartTint : "transparent"}
        stroke={isLit("plusRail") ? C.heart : "transparent"}
        strokeWidth={2}
      />
      <line x1={-124} y1={-69} x2={124} y2={-69} stroke={C.heart} strokeWidth={2.4} />
      <text x={-132} y={-61} fontSize={12} fontWeight={900} fill={C.heart}>+</text>

      {/* Bottom - power rail */}
      <rect
        x={-136}
        y={54}
        width={272}
        height={22}
        rx={5}
        fill={isLit("minusRail") ? C.electricTint : "transparent"}
        stroke={isLit("minusRail") ? C.electric : "transparent"}
        strokeWidth={2}
      />
      <line x1={-124} y1={69} x2={124} y2={69} stroke={C.electricDk} strokeWidth={2.4} />
      <text x={-132} y={71} fontSize={13} fontWeight={900} fill={C.electricDk}>−</text>

      {/* Center trench */}
      <rect
        x={-136}
        y={-8}
        width={272}
        height={16}
        rx={4}
        fill={isLit("trench") ? C.amberTint : C.creamDeep}
        stroke={isLit("trench") ? C.amberDk : "none"}
        strokeWidth={2}
      />

      {/* Highlighted LED row (column of 5 holes) */}
      <rect
        x={-18}
        y={-48}
        width={24}
        height={38}
        rx={6}
        fill={isLit("ledRow") ? C.leafTint : "transparent"}
        stroke={isLit("ledRow") ? C.leaf : "transparent"}
        strokeWidth={2}
      />

      {/* Pin hole grid */}
      {Array.from({ length: 13 }, (_, col) => {
        const cx = -114 + col * 19;
        return (
          <g key={col}>
            <circle cx={cx} cy={-60} r={2.4} fill={C.inkMid} />
            <circle cx={cx} cy={60} r={2.4} fill={C.inkMid} />
            {[-42, -32, -22, 18, 28, 38].map((cy) => (
              <circle
                key={cy}
                cx={cx}
                cy={cy}
                r={2.4}
                fill={col === 6 && cy < 0 && isLit("ledRow") ? C.leafDk : C.ink}
              />
            ))}
          </g>
        );
      })}

      {/* Small LED & resistor mounted on the board */}
      <circle cx={-6} cy={-38} r={7} fill={C.heart} stroke={C.ink} strokeWidth={1.6} />
      <rect x={20} y={-36} width={28} height={9} rx={3} fill={C.amber} stroke={C.amberDk} strokeWidth={1.5} />

      {lit && (
        <Pill
          x={0}
          y={96}
          text={
            lit === "plusRail"
              ? "+ Power Rail (all connected across)"
              : lit === "minusRail"
                ? "− Ground Rail (all connected across)"
                : lit === "trench"
                  ? "Center Trench (breaks left & right halves)"
                  : "5-Hole Column (shared node for LED)"
          }
          bg={C.card}
          fg={C.navy}
          border={C.electric}
        />
      )}
    </g>
  );
}

function renderReviewPicture(variant: string) {
  if (variant === "cutFarFromLamp") {
    return (
      <g>
        <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>
          Broken Wire in a Series Loop
        </text>
        {/* Loop wire with gap on bottom right */}
        <path
          d="M -105 22 L -105 -48 L 105 -48 L 105 46 L 42 46 M -12 46 L -105 46 L -105 22"
          fill="none"
          stroke={C.ink}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
        <BatteryV x={-105} y={0} label="9 V" />
        {/* Unlit lamp on top */}
        <circle cx={0} cy={-48} r={18} fill={C.creamDeep} stroke={C.ink} strokeWidth={2.2} />
        <path d="M -7 -48 Q 0 -58 7 -48" fill="none" stroke={C.inkMid} strokeWidth={2} />
        <text x={0} y={-19} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.inkMid}>
          Lamp OFF
        </text>
        {/* Cut gap indicator */}
        <line x1={-12} y1={46} x2={4} y2={34} stroke={C.heart} strokeWidth={2.6} strokeLinecap="round" />
        <line x1={42} y1={46} x2={26} y2={34} stroke={C.heart} strokeWidth={2.6} strokeLinecap="round" />
        <Pill x={15} y={72} text="Cut far from lamp → 0 A everywhere" bg={C.heartTint} fg={C.heart} border={C.heart} />
      </g>
    );
  }
  if (variant === "rubbedComb") {
    return (
      <g>
        <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>
          Static Charge on a Rubbed Comb
        </text>
        {/* Comb */}
        <rect x={-110} y={-44} width={220} height={22} rx={7} fill={C.electric} />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={-98 + i * 17} y={-22} width={7} height={26} rx={2.5} fill={C.electric} />
        ))}
        {/* Negative charges on comb */}
        {[-80, -40, 0, 40, 80].map((cx) => (
          <text key={cx} x={cx} y={-29} textAnchor="middle" fontSize={13} fontWeight={900} fill="#FFFFFF">
            −
          </text>
        ))}
        {/* Attracted paper bits */}
        {[-55, -5, 48].map((px, i) => (
          <g key={px} transform={`translate(${px}, ${46 - (i % 2) * 14}) rotate(${(i - 1) * 12})`}>
            <rect x={-16} y={-10} width={32} height={20} rx={3} fill={C.card} stroke={C.amberDk} strokeWidth={1.6} />
            <text x={-6} y={4} fontSize={10} fontWeight={900} fill={C.heart}>+</text>
            <text x={6} y={4} fontSize={10} fontWeight={900} fill={C.electricDk}>−</text>
          </g>
        ))}
        <text x={0} y={84} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.inkMid}>
          Opposite charges pull neutral paper bits upward
        </text>
      </g>
    );
  }
  // saltGlass
  return (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>
        Ions Carrying Current in Saltwater
      </text>
      {/* Glass beaker */}
      <path d="M -86 -44 L -74 68 L 74 68 L 86 -44" fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.5} />
      <ellipse cx={0} cy={-26} rx={82} ry={9} fill={C.electric} fillOpacity={0.22} />
      {/* Electrodes */}
      <rect x={-52} y={-56} width={14} height={96} rx={3} fill={C.heart} />
      <text x={-45} y={-62} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.heart}>+</text>
      <rect x={38} y={-56} width={14} height={96} rx={3} fill={C.navy} />
      <text x={45} y={-62} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>−</text>
      {/* Ions drifting */}
      {[
        { x: -12, y: -4, sign: "Na⁺", color: C.amberDk, dir: 1 },
        { x: 10, y: 26, sign: "Cl⁻", color: C.electricDk, dir: -1 },
        { x: -16, y: 46, sign: "Na⁺", color: C.amberDk, dir: 1 },
      ].map((ion, idx) => (
        <g key={idx} transform={`translate(${ion.x}, ${ion.y})`}>
          <circle r={12} fill="#FFFFFF" stroke={ion.color} strokeWidth={1.8} />
          <text y={3.5} textAnchor="middle" fontSize={8.5} fontWeight={900} fill={ion.color}>
            {ion.sign}
          </text>
          <text x={ion.dir * 20} y={4} textAnchor="middle" fontSize={12} fontWeight={900} fill={ion.color}>
            {ion.dir > 0 ? "→" : "←"}
          </text>
        </g>
      ))}
    </g>
  );
}

// ---------- Static Schematic Renderers (all 41 static names) ----------

const STATIC_SCHEMATICS: Record<string, () => ReactNode> = {
  // === Circuits & Power ===
  ledWithResistor: () => (
    <g>
      <path d="M -105 22 L -105 -52 L -30 -52 M 30 -52 L 105 -52 L 105 -12 M 105 14 L 105 52 L -105 52 L -105 22" fill="none" stroke={C.ink} strokeWidth={2.5} />
      <BatteryV x={-105} y={0} label="5 V" />
      <ResistorH x={0} y={-52} w={60} label="220 Ω" color={C.amberDk} />
      <LedV x={105} y={0} color={C.heart} lit />
      <text x={132} y={4} fontSize={10.5} fontWeight={800} fill={C.heart}>LED</text>
      <Pill x={0} y={78} text="Resistor limits safe LED current" bg={C.leafTint} fg={C.leafDk} border={C.leaf} />
    </g>
  ),

  blinkCircuit: () => (
    <g>
      <rect x={-136} y={-56} width={96} height={112} rx={10} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.2} />
      <text x={-88} y={-24} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.navy}>MCU</text>
      <text x={-88} y={-6} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.electricDk}>Pin 13</text>
      <text x={-88} y={38} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.inkMid}>GND</text>
      {/* Wire from pin 13 -> R -> LED -> GND */}
      <line x1={-40} y1={-20} x2={6} y2={-20} stroke={C.electric} strokeWidth={2.6} />
      <ResistorH x={36} y={-20} w={56} label="220 Ω" color={C.amberDk} />
      <path d="M 64 -20 L 116 -20 L 116 -2 M 116 24 L 116 42 L -40 42" fill="none" stroke={C.ink} strokeWidth={2.4} />
      <LedV x={116} y={11} color={C.leaf} lit />
      <text x={0} y={78} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.inkMid}>
        HIGH → 5 V lights LED · LOW → 0 V turns it off
      </text>
    </g>
  ),

  buttonPullup: () => (
    <g>
      <text x={-20} y={-80} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.heart}>+5 V</text>
      <line x1={-20} y1={-72} x2={-20} y2={-54} stroke={C.heart} strokeWidth={2.5} />
      <ResistorV x={-20} y={-32} h={44} label="10 kΩ pull-up" labelDx={-14} color={C.amberDk} />
      <line x1={-20} y1={-10} x2={-20} y2={14} stroke={C.ink} strokeWidth={2.5} />
      {/* Tap to MCU input */}
      <circle cx={-20} cy={4} r={4} fill={C.electric} />
      <line x1={-20} y1={4} x2={52} y2={4} stroke={C.electric} strokeWidth={2.5} />
      <rect x={52} y={-20} width={86} height={48} rx={8} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2} />
      <text x={95} y={1} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.navy}>MCU Pin</text>
      <text x={95} y={16} textAnchor="middle" fontSize={9} fontWeight={700} fill={C.electricDk}>HIGH at rest</text>
      {/* Pushbutton to GND */}
      <circle cx={-20} cy={16} r={3.5} fill={C.ink} />
      <circle cx={-20} cy={46} r={3.5} fill={C.ink} />
      <line x1={-20} y1={16} x2={-38} y2={42} stroke={C.navy} strokeWidth={2.8} strokeLinecap="round" />
      <text x={-46} y={34} textAnchor="end" fontSize={10} fontWeight={800} fill={C.navy}>Button</text>
      <line x1={-20} y1={46} x2={-20} y2={62} stroke={C.ink} strokeWidth={2.5} />
      <Ground x={-20} y={62} />
    </g>
  ),

  // SPOT aligned: (-120, 0) battery, (0, -51) resistor, (120, 0) capacitor (isError: true)
  rcCircuit: () => (
    <g>
      <path d="M -120 -22 L -120 -51 L -30 -51 M 30 -51 L 120 -51 L 120 -22 M 120 22 L 120 56 L -120 56 L -120 22" fill="none" stroke={C.ink} strokeWidth={2.6} />
      <BatteryV x={-120} y={0} label="V" labelDx={-18} />
      <ResistorH x={0} y={-51} w={60} label="R" color={C.amberDk} />
      <CapacitorV x={120} y={0} label="C" labelDx={18} color={C.electricDk} />
      <text x={0} y={82} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.inkMid}>
        RC Series Circuit (τ = R × C)
      </text>
    </g>
  ),

  voltageDivider: () => (
    <g>
      <text x={-18} y={-82} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.heart}>Vin</text>
      <line x1={-18} y1={-72} x2={-18} y2={-54} stroke={C.heart} strokeWidth={2.5} />
      <ResistorV x={-18} y={-32} h={44} label="R₁" labelDx={-16} color={C.amberDk} />
      <line x1={-18} y1={-10} x2={-18} y2={14} stroke={C.ink} strokeWidth={2.5} />
      <circle cx={-18} cy={2} r={4.5} fill={C.electric} />
      <line x1={-18} y1={2} x2={68} y2={2} stroke={C.electric} strokeWidth={2.6} />
      <Pill x={100} y={2} text="Vout" bg={C.electricTint} fg={C.electricDk} border={C.electric} />
      <ResistorV x={-18} y={36} h={44} label="R₂" labelDx={-16} color={C.electricDk} />
      <line x1={-18} y1={58} x2={-18} y2={70} stroke={C.ink} strokeWidth={2.5} />
      <Ground x={-18} y={70} />
    </g>
  ),

  linearRegCircuit: () => (
    <g>
      <line x1={-140} y1={-14} x2={-46} y2={-14} stroke={C.heart} strokeWidth={2.8} />
      <text x={-142} y={-24} fontSize={10.5} fontWeight={900} fill={C.heart}>9 V IN</text>
      <rect x={-46} y={-40} width={92} height={54} rx={8} fill={C.amberTint} stroke={C.amberDk} strokeWidth={2.2} />
      <text x={0} y={-16} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.navy}>7805</text>
      <text x={0} y={0} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.amberDk}>Linear Reg</text>
      <line x1={46} y1={-14} x2={140} y2={-14} stroke={C.leafDk} strokeWidth={2.8} />
      <text x={140} y={-24} textAnchor="end" fontSize={10.5} fontWeight={900} fill={C.leafDk}>5 V OUT</text>
      <line x1={0} y1={14} x2={0} y2={58} stroke={C.ink} strokeWidth={2.4} />
      <CapacitorV x={-96} y={22} label="Cin" labelDx={-16} />
      <line x1={-96} y1={-14} x2={-96} y2={0} stroke={C.ink} strokeWidth={2.2} />
      <CapacitorV x={96} y={22} label="Cout" labelDx={16} />
      <line x1={96} y1={-14} x2={96} y2={0} stroke={C.ink} strokeWidth={2.2} />
      <line x1={-96} y1={58} x2={96} y2={58} stroke={C.ink} strokeWidth={2.4} />
      <Ground x={0} y={58} />
      <text x={0} y={-62} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.heart}>
        Extra 4 V burns off as heat
      </text>
    </g>
  ),

  parallelResistors: () => (
    <g>
      <path d="M -112 -22 L -112 -52 L 96 -52 M 96 52 L -112 52 L -112 22" fill="none" stroke={C.ink} strokeWidth={2.5} />
      <BatteryV x={-112} y={0} label="V" />
      <line x1={8} y1={-52} x2={8} y2={-22} stroke={C.ink} strokeWidth={2.4} />
      <ResistorV x={8} y={0} h={44} label="R₁" labelDx={-14} color={C.amberDk} />
      <line x1={8} y1={22} x2={8} y2={52} stroke={C.ink} strokeWidth={2.4} />
      <line x1={96} y1={-52} x2={96} y2={-22} stroke={C.ink} strokeWidth={2.4} />
      <ResistorV x={96} y={0} h={44} label="R₂" labelDx={14} color={C.electricDk} />
      <line x1={96} y1={22} x2={96} y2={52} stroke={C.ink} strokeWidth={2.4} />
      <circle cx={8} cy={-52} r={3.5} fill={C.ink} />
      <circle cx={8} cy={52} r={3.5} fill={C.ink} />
      <Pill x={0} y={82} text="Two paths → lower total R" bg={C.electricTint} fg={C.electricDk} border={C.electric} />
    </g>
  ),

  seriesResistors: () => (
    <g>
      <path d="M -112 -22 L -112 -46 L -74 -46 M -18 -46 L 20 -46 M 76 -46 L 112 -46 L 112 46 L -112 46 L -112 22" fill="none" stroke={C.ink} strokeWidth={2.5} />
      <BatteryV x={-112} y={0} label="V" />
      <ResistorH x={-46} y={-46} w={56} label="R₁" color={C.amberDk} />
      <ResistorH x={48} y={-46} w={56} label="R₂" color={C.electricDk} />
      <Pill x={0} y={78} text="One chain → Rtotal = R₁ + R₂" bg={C.amberTint} fg={C.amberDk} border={C.amber} />
    </g>
  ),

  loadLineEnds: () => (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>
        Load Line: Open-Circuit V & Short-Circuit I
      </text>
      <line x1={-120} y1={58} x2={132} y2={58} stroke={C.inkMid} strokeWidth={1.8} />
      <line x1={-120} y1={58} x2={-120} y2={-62} stroke={C.inkMid} strokeWidth={1.8} />
      <text x={136} y={62} fontSize={11} fontWeight={800} fill={C.ink}>V</text>
      <text x={-120} y={-68} textAnchor="middle" fontSize={11} fontWeight={800} fill={C.ink}>I</text>
      {/* Load line */}
      <line x1={-120} y1={-40} x2={100} y2={58} stroke={C.electric} strokeWidth={3} />
      {/* Diode curve */}
      <path d="M -120 58 Q -20 56 26 -54" fill="none" stroke={C.amberDk} strokeWidth={2.6} />
      <circle cx={-120} cy={-40} r={5.5} fill={C.heart} />
      <text x={-106} y={-40} fontSize={10} fontWeight={800} fill={C.heart}>I_max = V/R</text>
      <circle cx={100} cy={58} r={5.5} fill={C.electricDk} />
      <text x={100} y={76} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.electricDk}>V_supply</text>
      <circle cx={-2} cy={12} r={5.5} fill={C.leaf} stroke="#FFFFFF" strokeWidth={1.5} />
      <text x={12} y={8} fontSize={10} fontWeight={900} fill={C.leafDk}>Operating Q</text>
    </g>
  ),

  // DRAG aligned: slots at (75, -52) LDR, (75, -17) 10k resistor, (75, 33) LED
  nightWire: () => (
    <g>
      <rect x={-148} y={-76} width={118} height={152} rx={10} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.2} />
      <text x={-89} y={-48} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.navy}>Arduino</text>
      <text x={-40} y={-48} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.heart}>5V</text>
      <text x={-40} y={-14} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.electricDk}>A0</text>
      <text x={-40} y={36} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.leafDk}>D9</text>
      <text x={-40} y={64} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.inkMid}>GND</text>
      {/* Wires leading to the three target slots */}
      <path d="M -30 -52 L 22 -52" stroke={C.heart} strokeWidth={2.4} />
      <path d="M -30 -17 L 22 -17" stroke={C.electric} strokeWidth={2.4} />
      <path d="M -30 33 L 22 33" stroke={C.leaf} strokeWidth={2.4} />
      <path d="M -30 62 L 138 62 L 138 -52 L 128 -52" fill="none" stroke={C.inkMid} strokeWidth={2} strokeDasharray="4 3" />
      {/* Target slot guides */}
      {[
        { y: -52, color: C.amber },
        { y: -17, color: C.electric },
        { y: 33, color: C.leaf },
      ].map((slot, i) => (
        <rect
          key={i}
          x={22}
          y={slot.y - 14}
          width={106}
          height={28}
          rx={8}
          fill={C.cream}
          stroke={slot.color}
          strokeWidth={1.8}
          strokeDasharray="4 3"
        />
      ))}
    </g>
  ),

  // === Motors & Actuators ===
  hBridge: () => (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.heart}>+VCC</text>
      <line x1={-68} y1={-72} x2={68} y2={-72} stroke={C.heart} strokeWidth={2.8} />
      <line x1={-68} y1={72} x2={68} y2={72} stroke={C.navy} strokeWidth={2.8} />
      <text x={0} y={90} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={C.navy}>GND</text>
      {/* Left & right vertical rails */}
      <line x1={-68} y1={-72} x2={-68} y2={72} stroke={C.ink} strokeWidth={2.4} />
      <line x1={68} y1={-72} x2={68} y2={72} stroke={C.ink} strokeWidth={2.4} />
      {/* 4 switches */}
      {[
        { x: -68, y: -36, label: "S1", closed: true },
        { x: 68, y: -36, label: "S2", closed: false },
        { x: -68, y: 36, label: "S3", closed: false },
        { x: 68, y: 36, label: "S4", closed: true },
      ].map((sw) => (
        <g key={sw.label}>
          <rect
            x={sw.x - 16}
            y={sw.y - 12}
            width={32}
            height={24}
            rx={6}
            fill={sw.closed ? C.leafTint : C.card}
            stroke={sw.closed ? C.leafDk : C.inkMid}
            strokeWidth={2}
          />
          <text x={sw.x} y={sw.y + 4} textAnchor="middle" fontSize={10} fontWeight={900} fill={sw.closed ? C.leafDk : C.inkMid}>
            {sw.label}
          </text>
        </g>
      ))}
      {/* Center bridge with motor */}
      <line x1={-68} y1={0} x2={-22} y2={0} stroke={C.electric} strokeWidth={2.8} />
      <line x1={22} y1={0} x2={68} y2={0} stroke={C.electric} strokeWidth={2.8} />
      <MotorCircle x={0} y={0} r={22} />
      <text x={-44} y={-8} fontSize={11} fontWeight={900} fill={C.electricDk}>→</text>
      <text x={40} y={-8} fontSize={11} fontWeight={900} fill={C.electricDk}>→</text>
    </g>
  ),

  // SPOT aligned: (-60, 0) shoot-through short (isError: true), (0, 0) motor, (60, -19) open right switch
  hBridgeShoot: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.heart}>+12 V</text>
      <line x1={-60} y1={-72} x2={60} y2={-72} stroke={C.heart} strokeWidth={2.8} />
      <line x1={-60} y1={72} x2={60} y2={72} stroke={C.navy} strokeWidth={2.8} />
      <text x={0} y={90} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={C.navy}>GND</text>
      {/* Blazing shoot-through on left leg x=-60 */}
      <rect x={-82} y={-68} width={44} height={136} rx={12} fill={C.heartTint} stroke={C.heart} strokeWidth={2} strokeDasharray="4 3" />
      <line x1={-60} y1={-72} x2={-60} y2={72} stroke={C.heart} strokeWidth={4.5} />
      <rect x={-76} y={-48} width={32} height={22} rx={6} fill={C.heart} />
      <text x={-60} y={-33} textAnchor="middle" fontSize={9.5} fontWeight={900} fill="#FFFFFF">ON</text>
      <rect x={-76} y={26} width={32} height={22} rx={6} fill={C.heart} />
      <text x={-60} y={41} textAnchor="middle" fontSize={9.5} fontWeight={900} fill="#FFFFFF">ON</text>
      {/* Right leg normal (open) */}
      <line x1={60} y1={-72} x2={60} y2={72} stroke={C.inkMid} strokeWidth={2.2} />
      <rect x={44} y={-32} width={32} height={22} rx={6} fill={C.card} stroke={C.inkMid} strokeWidth={1.8} />
      <text x={60} y={-17} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.inkMid}>OFF</text>
      <rect x={44} y={26} width={32} height={22} rx={6} fill={C.card} stroke={C.inkMid} strokeWidth={1.8} />
      <text x={60} y={41} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.inkMid}>OFF</text>
      {/* Motor */}
      <line x1={-60} y1={0} x2={-22} y2={0} stroke={C.ink} strokeWidth={2.4} />
      <line x1={22} y1={0} x2={60} y2={0} stroke={C.ink} strokeWidth={2.4} />
      <MotorCircle x={0} y={0} r={22} />
    </g>
  ),

  motorDriver: () => (
    <g>
      <rect x={-146} y={-32} width={78} height={64} rx={8} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2} />
      <text x={-107} y={-4} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.navy}>MCU</text>
      <text x={-107} y={13} textAnchor="middle" fontSize={9} fontWeight={700} fill={C.electricDk}>5V / 20mA</text>
      <line x1={-68} y1={0} x2={-26} y2={0} stroke={C.electric} strokeWidth={2.6} />
      {/* Transistor / MOSFET driver */}
      <circle cx={6} cy={0} r={26} fill={C.amberTint} stroke={C.amberDk} strokeWidth={2.2} />
      <text x={6} y={4} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={C.navy}>MOSFET</text>
      <line x1={6} y1={26} x2={6} y2={62} stroke={C.ink} strokeWidth={2.4} />
      <Ground x={6} y={62} />
      {/* Motor + flyback diode */}
      <path d="M 6 -26 L 6 -66 L 106 -66 L 106 -22 M 106 22 L 106 58 L 6 58" fill="none" stroke={C.ink} strokeWidth={2.4} />
      <text x={56} y={-74} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={C.heart}>+12 V Motor Supply</text>
      <MotorCircle x={106} y={0} r={22} />
      {/* Flyback diode */}
      <path d="M 64 -44 L 64 32 M 64 -44 L 106 -44 M 64 32 L 106 32" fill="none" stroke={C.leafDk} strokeWidth={2} />
      <polygon points="56,4 72,4 64,-12" fill={C.leaf} stroke={C.leafDk} strokeWidth={1.6} />
      <line x1={56} y1={-12} x2={72} y2={-12} stroke={C.leafDk} strokeWidth={2.2} />
      <text x={44} y={-2} textAnchor="end" fontSize={9} fontWeight={800} fill={C.leafDk}>Diode</text>
    </g>
  ),

  // SPOT aligned: (96, -32) missing flyback diode (isError: true), (40, 14) transistor, (-108, 14) MCU
  motorNoDiode: () => (
    <g>
      <rect x={-146} y={-16} width={76} height={60} rx={8} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2} />
      <text x={-108} y={12} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.navy}>MCU</text>
      <text x={-108} y={27} textAnchor="middle" fontSize={9} fontWeight={700} fill={C.electricDk}>PWM pin</text>
      <line x1={-70} y1={14} x2={14} y2={14} stroke={C.electric} strokeWidth={2.5} />
      {/* Transistor at (40, 14) */}
      <circle cx={40} cy={14} r={22} fill={C.amberTint} stroke={C.amberDk} strokeWidth={2.2} />
      <text x={40} y={18} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.navy}>FET</text>
      <line x1={40} y1={36} x2={40} y2={66} stroke={C.ink} strokeWidth={2.4} />
      <Ground x={40} y={66} />
      {/* Motor coil at top right with missing diode danger zone at (96, -32) */}
      <line x1={40} y1={-8} x2={40} y2={-54} stroke={C.ink} strokeWidth={2.4} />
      <line x1={40} y1={-54} x2={132} y2={-54} stroke={C.heart} strokeWidth={2.6} />
      <text x={86} y={-64} textAnchor="middle" fontSize={10.5} fontWeight={900} fill={C.heart}>+12 V</text>
      <MotorCircle x={40} y={-32} r={18} />
      {/* Empty dashed diode socket at (96, -32) */}
      <rect x={70} y={-50} width={52} height={36} rx={8} fill={C.heartTint} stroke={C.heart} strokeWidth={2} strokeDasharray="4 3" />
      <text x={96} y={-28} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.heart}>No Diode!</text>
      <line x1={96} y1={-54} x2={96} y2={-50} stroke={C.heart} strokeWidth={2} />
      <line x1={96} y1={-14} x2={96} y2={-8} stroke={C.heart} strokeWidth={2} />
      <line x1={40} y1={-8} x2={96} y2={-8} stroke={C.heart} strokeWidth={2} strokeDasharray="3 3" />
    </g>
  ),

  servoInside: () => (
    <g>
      <rect x={-136} y={-68} width={272} height={136} rx={12} fill={C.cream} stroke={C.ink} strokeWidth={2.2} />
      <text x={0} y={-78} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.navy}>Inside a Hobby Servo</text>
      {/* Motor */}
      <MotorCircle x={-86} y={-12} r={22} label="DC" />
      {/* Gearbox */}
      <circle cx={-26} cy={-16} r={14} fill={C.card} stroke={C.inkMid} strokeWidth={2} strokeDasharray="4 2" />
      <circle cx={2} cy={-4} r={19} fill={C.card} stroke={C.ink} strokeWidth={2.2} strokeDasharray="5 2" />
      <text x={-12} y={32} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.inkMid}>Gearbox</text>
      {/* Potentiometer + Horn */}
      <rect x={54} y={-44} width={60} height={44} rx={8} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2} />
      <text x={84} y={-26} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.navy}>Pot</text>
      <text x={84} y={-12} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={C.electricDk}>Angle sense</text>
      {/* Control board feedback loop */}
      <rect x={-52} y={34} width={116} height={24} rx={6} fill={C.leafTint} stroke={C.leafDk} strokeWidth={1.8} />
      <text x={6} y={50} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.leafDk}>Feedback Controller</text>
      <path d="M 84 0 L 84 46 L 64 46" fill="none" stroke={C.electricDk} strokeWidth={2} />
      <path d="M -52 46 L -86 46 L -86 10" fill="none" stroke={C.amberDk} strokeWidth={2} />
    </g>
  ),

  stepperCoils: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Stepper Motor Stator Coils</text>
      <circle cx={0} cy={4} r={66} fill={C.cream} stroke={C.inkMid} strokeWidth={2} />
      {/* 4 stator coils N, E, S, W */}
      {[
        { x: 0, y: -56, label: "A+", active: true },
        { x: 60, y: 4, label: "B+", active: false },
        { x: 0, y: 64, label: "A−", active: true },
        { x: -60, y: 4, label: "B−", active: false },
      ].map((coil) => (
        <g key={coil.label} transform={`translate(${coil.x}, ${coil.y})`}>
          <rect
            x={-18}
            y={-12}
            width={36}
            height={24}
            rx={6}
            fill={coil.active ? C.electric : C.card}
            stroke={coil.active ? C.electricDk : C.inkMid}
            strokeWidth={2}
          />
          <text y={4} textAnchor="middle" fontSize={10} fontWeight={900} fill={coil.active ? "#FFFFFF" : C.ink}>
            {coil.label}
          </text>
        </g>
      ))}
      {/* Rotor magnet */}
      <rect x={-12} y={-28} width={24} height={64} rx={8} fill={C.card} stroke={C.ink} strokeWidth={2} />
      <rect x={-12} y={-28} width={24} height={32} rx={6} fill={C.heart} />
      <rect x={-12} y={4} width={24} height={32} rx={6} fill={C.electricDk} />
      <text x={0} y={-8} textAnchor="middle" fontSize={11} fontWeight={900} fill="#FFFFFF">N</text>
      <text x={0} y={24} textAnchor="middle" fontSize={11} fontWeight={900} fill="#FFFFFF">S</text>
    </g>
  ),

  // === Robotics & Sensors ===
  diffDriveTop: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Differential-Drive Robot (Top View)</text>
      {/* Chassis */}
      <rect x={-52} y={-56} width={104} height={116} rx={22} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.4} />
      {/* Forward nose arrow */}
      <polygon points="0,-46 -12,-28 12,-28" fill={C.electric} />
      {/* Left & right wheels */}
      <rect x={-74} y={-26} width={18} height={56} rx={5} fill={C.navy} />
      <rect x={56} y={-26} width={18} height={56} rx={5} fill={C.navy} />
      {/* Velocity vectors */}
      <line x1={-96} y1={24} x2={-96} y2={-28} stroke={C.amberDk} strokeWidth={3} strokeLinecap="round" />
      <polygon points="-96,-36 -102,-24 -90,-24" fill={C.amberDk} />
      <text x={-114} y={6} textAnchor="end" fontSize={11} fontWeight={900} fill={C.amberDk}>vL</text>
      <line x1={96} y1={24} x2={96} y2={-48} stroke={C.leafDk} strokeWidth={3} strokeLinecap="round" />
      <polygon points="96,-56 90,-44 102,-44" fill={C.leafDk} />
      <text x={114} y={-4} fontSize={11} fontWeight={900} fill={C.leafDk}>vR</text>
      {/* Caster */}
      <circle cx={0} cy={38} r={8} fill={C.card} stroke={C.inkMid} strokeWidth={2} />
      <text x={0} y={84} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.inkMid}>
        vR &gt; vL curves the robot left
      </text>
    </g>
  ),

  encoderDisc: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Optical Wheel Encoder Disc</text>
      <circle cx={-28} cy={6} r={58} fill={C.navy} />
      {/* Slots around perimeter */}
      {Array.from({ length: 12 }, (_, i) => {
        const angle = (i * 360) / 12;
        return (
          <rect
            key={i}
            x={-4}
            y={-52}
            width={8}
            height={16}
            rx={2}
            fill={C.base}
            transform={`translate(-28, 6) rotate(${angle})`}
          />
        );
      })}
      <circle cx={-28} cy={6} r={14} fill={C.cream} stroke={C.inkMid} strokeWidth={2} />
      {/* Optical sensor gate */}
      <rect x={20} y={-12} width={38} height={36} rx={6} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.2} />
      <line x1={26} y1={6} x2={52} y2={6} stroke={C.heart} strokeWidth={2.2} strokeDasharray="3 2" />
      <text x={82} y={0} fontSize={10.5} fontWeight={900} fill={C.navy}>IR Beam</text>
      <text x={82} y={15} fontSize={9.5} fontWeight={700} fill={C.electricDk}>Counts slots</text>
    </g>
  ),

  lineSensors: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>IR Line-Following Eyes</text>
      {/* Floor + black tape */}
      <rect x={-136} y={24} width={272} height={46} rx={8} fill="#FFFFFF" stroke={C.stroke} strokeWidth={1.8} />
      <rect x={-26} y={24} width={52} height={46} fill={C.navy} />
      <text x={0} y={51} textAnchor="middle" fontSize={10} fontWeight={800} fill="#FFFFFF">Black Tape</text>
      {/* Two IR sensors above */}
      {[-52, 52].map((sx, idx) => (
        <g key={sx}>
          <rect x={sx - 24} y={-50} width={48} height={28} rx={7} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2} />
          <text x={sx} y={-32} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.navy}>
            {idx === 0 ? "Left IR" : "Right IR"}
          </text>
          <line x1={sx} y1={-22} x2={sx} y2={22} stroke={C.heart} strokeWidth={2} strokeDasharray="4 3" />
          <text x={sx} y={88} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.leafDk}>Reflects</text>
        </g>
      ))}
    </g>
  ),

  sonarPing: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Ultrasonic Time-of-Flight Echo</text>
      {/* HC-SR04 module */}
      <rect x={-144} y={-32} width={56} height={64} rx={8} fill={C.electric} stroke={C.electricDk} strokeWidth={2} />
      <circle cx={-116} cy={-12} r={11} fill="#FFFFFF" stroke={C.navy} strokeWidth={2} />
      <circle cx={-116} cy={14} r={11} fill="#FFFFFF" stroke={C.navy} strokeWidth={2} />
      {/* Outgoing sound arcs */}
      {[-56, -26, 6, 38].map((wx) => (
        <path
          key={wx}
          d={`M ${wx} -32 Q ${wx + 16} 0 ${wx} 32`}
          fill="none"
          stroke={C.electric}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      ))}
      {/* Returning echo arrow */}
      <line x1={96} y1={42} x2={-78} y2={42} stroke={C.amberDk} strokeWidth={2.4} strokeDasharray="5 3" />
      <polygon points="-86,42 -74,36 -74,48" fill={C.amberDk} />
      <text x={10} y={60} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.amberDk}>
        d = (speed × echo time) / 2
      </text>
      {/* Wall */}
      <rect x={108} y={-56} width={22} height={112} rx={4} fill={C.inkMid} />
      <text x={119} y={74} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.ink}>Wall</text>
    </g>
  ),

  // DRAG aligned: 3 lessons use slots at (-90, 26), (0, 26), (90, 26) or (-70, 26), (70, 26)
  sensorTrio: () => (
    <g>
      {[
        { x: -90, title: "Wave / Range", color: C.electric, bg: C.electricTint },
        { x: 0, title: "Bounce / Hit", color: C.amberDk, bg: C.amberTint },
        { x: 90, title: "Tick / Count", color: C.leafDk, bg: C.leafTint },
      ].map((card, i) => (
        <g key={card.x} transform={`translate(${card.x}, -32)`}>
          <rect x={-38} y={-36} width={76} height={66} rx={12} fill={card.bg} stroke={card.color} strokeWidth={2} />
          {i === 0 && (
            <g stroke={card.color} strokeWidth={2.2} fill="none">
              <path d="M -14 -14 Q -4 -4 -14 6" />
              <path d="M -4 -20 Q 10 -4 -4 12" />
              <path d="M 6 -24 Q 22 -4 6 16" />
            </g>
          )}
          {i === 1 && (
            <g>
              <line x1={-16} y1={-16} x2={0} y2={6} stroke={C.heart} strokeWidth={2.2} />
              <line x1={0} y1={6} x2={16} y2={-16} stroke={card.color} strokeWidth={2.2} />
              <line x1={-22} y1={10} x2={22} y2={10} stroke={C.navy} strokeWidth={3} />
            </g>
          )}
          {i === 2 && (
            <g>
              <circle cx={0} cy={-4} r={16} fill="none" stroke={card.color} strokeWidth={3} strokeDasharray="5 4" />
              <circle cx={0} cy={-4} r={4} fill={card.color} />
            </g>
          )}
          <rect x={-38} y={40} width={76} height={32} rx={8} fill={C.cream} stroke={C.stroke} strokeWidth={1.6} strokeDasharray="4 3" />
        </g>
      ))}
    </g>
  ),

  // === Embedded & MCUs ===
  mcuChip: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Microcontroller (DIP Package)</text>
      {/* Pins left & right */}
      {[-42, -22, -2, 18, 38].map((py, idx) => (
        <g key={py}>
          <rect x={-78} y={py - 4} width={22} height={8} rx={2} fill={C.copper} stroke={C.inkMid} strokeWidth={1} />
          <rect x={56} y={py - 4} width={22} height={8} rx={2} fill={C.copper} stroke={C.inkMid} strokeWidth={1} />
          <text x={-86} y={py + 3} textAnchor="end" fontSize={9} fontWeight={800} fill={C.inkMid}>P{idx + 1}</text>
          <text x={86} y={py + 3} textAnchor="start" fontSize={9} fontWeight={800} fill={C.inkMid}>P{10 - idx}</text>
        </g>
      ))}
      <rect x={-56} y={-60} width={112} height={116} rx={10} fill={C.navy} />
      <path d="M -12 -60 A 12 12 0 0 0 12 -60" fill={C.inkMid} />
      <text x={0} y={-6} textAnchor="middle" fontSize={13} fontWeight={900} fill="#FFFFFF">ATmega</text>
      <text x={0} y={14} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.electric}>CPU · Flash · RAM</text>
    </g>
  ),

  // DRAG aligned: slots at (-90, 26) CPU, (0, 26) Flash, (90, 26) RAM
  mcuTrio: () => (
    <g>
      <rect x={-148} y={-84} width={296} height={164} rx={14} fill={C.cream} stroke={C.navy} strokeWidth={2.2} />
      <text x={0} y={-64} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.navy}>Inside the Microcontroller</text>
      {[
        { x: -90, subtitle: "Runs math & logic", color: C.electricDk, bg: C.electricTint },
        { x: 0, subtitle: "Keeps code off", color: C.amberDk, bg: C.amberTint },
        { x: 90, subtitle: "Fast scratchpad", color: C.leafDk, bg: C.leafTint },
      ].map((blk) => (
        <g key={blk.x} transform={`translate(${blk.x}, 0)`}>
          <rect x={-40} y={-48} width={80} height={46} rx={10} fill={blk.bg} stroke={blk.color} strokeWidth={2} />
          <text x={0} y={-21} textAnchor="middle" fontSize={9} fontWeight={800} fill={blk.color}>
            {blk.subtitle}
          </text>
          <rect x={-38} y={10} width={76} height={32} rx={8} fill={C.card} stroke={blk.color} strokeWidth={1.6} strokeDasharray="4 3" />
        </g>
      ))}
    </g>
  ),

  adcCompare: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Same Voltage, Different ADC Rulers</text>
      {/* 5V ruler */}
      <text x={-136} y={-32} fontSize={10.5} fontWeight={900} fill={C.amberDk}>5.0 V Uno</text>
      <rect x={-56} y={-46} width={186} height={22} rx={6} fill={C.amberTint} stroke={C.amberDk} strokeWidth={1.8} />
      <rect x={-56} y={-46} width={74} height={22} rx={6} fill={C.amber} />
      <text x={28} y={-31} fontSize={10} fontWeight={900} fill={C.navy}>2.0 V → 409</text>
      {/* 3.3V ruler */}
      <text x={-136} y={24} fontSize={10.5} fontWeight={900} fill={C.electricDk}>3.3 V Board</text>
      <rect x={-56} y={10} width={186} height={22} rx={6} fill={C.electricTint} stroke={C.electricDk} strokeWidth={1.8} />
      <rect x={-56} y={10} width={113} height={22} rx={6} fill={C.electric} />
      <text x={66} y={25} fontSize={10} fontWeight={900} fill={C.navy}>2.0 V → 620</text>
      <text x={0} y={70} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.inkMid}>
        Count = (Vin / Vref) × 1023
      </text>
    </g>
  ),

  isrButtonEdge: () => (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Falling-Edge Interrupt Trigger</text>
      <polyline
        points="-140,-34 -34,-34 -34,34 62,34 62,-34 140,-34"
        fill="none"
        stroke={C.electric}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <circle cx={-34} cy={0} r={10} fill={C.heartTint} stroke={C.heart} strokeWidth={2.2} />
      <text x={-34} y={4} textAnchor="middle" fontSize={11} fontWeight={900} fill={C.heart}>↓</text>
      <Pill x={-34} y={64} text="ISR fires on falling edge!" bg={C.heartTint} fg={C.heart} border={C.heart} />
      <text x={-110} y={-44} fontSize={9.5} fontWeight={800} fill={C.inkMid}>HIGH (idle)</text>
      <text x={14} y={22} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.inkMid}>LOW (pressed)</text>
    </g>
  ),

  pwmWave: () => renderPwmWaveDuty(50, true),

  // SPOT aligned: (-9, 34) wrong non-PWM pin wire (isError: true), (24, 58) GND, (-47, -28) LED/MCU
  pwmPinsBoard: () => (
    <g>
      {/* Arduino Uno board */}
      <rect x={-136} y={-68} width={220} height={140} rx={12} fill={C.electricTint} stroke={C.electricDk} strokeWidth={2.4} />
      <text x={-52} y={-24} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Arduino Uno</text>
      <text x={-52} y={-8} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.electricDk}>~ = PWM pins</text>
      {/* Pin header strip along bottom edge around y=34..58 */}
      {[
        { x: -92, label: "~5", pwm: true },
        { x: -64, label: "~6", pwm: true },
        { x: -36, label: "7", pwm: false },
        { x: -9, label: "8", pwm: false, bad: true },
        { x: 24, label: "GND", pwm: false },
        { x: 54, label: "~9", pwm: true },
      ].map((pin) => (
        <g key={pin.label}>
          <rect
            x={pin.x - 11}
            y={30}
            width={22}
            height={28}
            rx={4}
            fill={pin.bad ? C.heartTint : pin.pwm ? C.leafTint : C.navy}
            stroke={pin.bad ? C.heart : pin.pwm ? C.leafDk : C.navy}
            strokeWidth={1.8}
          />
          <text
            x={pin.x}
            y={47}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={900}
            fill={pin.bad ? C.heart : pin.pwm ? C.leafDk : "#FFFFFF"}
          >
            {pin.label}
          </text>
        </g>
      ))}
      {/* Wire mistakenly plugged into non-PWM pin 8 at (-9, 34) going to LED */}
      <path d="M -9 34 L -9 86 L 128 86 L 128 12" fill="none" stroke={C.heart} strokeWidth={2.8} />
      <path d="M 24 58 L 24 74 L 128 74 L 128 36" fill="none" stroke={C.ink} strokeWidth={2.2} />
      <LedV x={128} y={-4} color={C.heart} lit />
      <text x={128} y={-32} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.ink}>LED</text>
    </g>
  ),

  serialMonitor: () => (
    <g>
      <rect x={-144} y={-78} width={288} height={156} rx={12} fill={C.navy} stroke={C.electricDk} strokeWidth={2} />
      <rect x={-144} y={-78} width={288} height={26} rx={10} fill="#1F2E4D" />
      <circle cx={-126} cy={-65} r={4} fill={C.heart} />
      <circle cx={-112} cy={-65} r={4} fill={C.amber} />
      <circle cx={-98} cy={-65} r={4} fill={C.leaf} />
      <text x={0} y={-61} textAnchor="middle" fontSize={10} fontWeight={800} fill="#DCE8F8">
        Serial Monitor · 9600 baud
      </text>
      <text x={-126} y={-28} fontSize={11} fontWeight={700} fill={C.leaf} fontFamily="monospace">
        &gt; sensor = 512 (2.50 V)
      </text>
      <text x={-126} y={-6} fontSize={11} fontWeight={700} fill={C.electric} fontFamily="monospace">
        &gt; temp   = 25.0 °C
      </text>
      <text x={-126} y={16} fontSize={11} fontWeight={700} fill="#FFFFFF" fontFamily="monospace">
        &gt; LED on
      </text>
      <text x={-126} y={38} fontSize={11} fontWeight={700} fill="#AEB8C9" fontFamily="monospace">
        &gt; LED off
      </text>
    </g>
  ),

  serialTrio: () => (
    <g>
      <text x={0} y={-86} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>Three Embedded Serial Buses</text>
      {[
        { y: -44, name: "UART", wires: "TX · RX (2 wires)", color: C.electricDk, bg: C.electricTint },
        { y: 6, name: "I²C", wires: "SDA · SCL (shared bus)", color: C.amberDk, bg: C.amberTint },
        { y: 56, name: "SPI", wires: "MOSI · MISO · SCK · CS (fast)", color: C.leafDk, bg: C.leafTint },
      ].map((bus) => (
        <g key={bus.name} transform={`translate(0, ${bus.y})`}>
          <rect x={-142} y={-18} width={284} height={36} rx={10} fill={bus.bg} stroke={bus.color} strokeWidth={1.8} />
          <text x={-124} y={4} fontSize={12} fontWeight={900} fill={bus.color}>{bus.name}</text>
          <text x={-52} y={4} fontSize={10.5} fontWeight={700} fill={C.ink}>{bus.wires}</text>
        </g>
      ))}
    </g>
  ),

  timerOdometer: () => (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={12} fontWeight={900} fill={C.navy}>millis() Hardware Timer Odometer</text>
      <rect x={-126} y={-40} width={252} height={68} rx={12} fill={C.navy} stroke={C.electric} strokeWidth={2.4} />
      {["0", "0", "4", "2", "1", "8"].map((digit, i) => (
        <g key={i} transform={`translate(${-95 + i * 38}, -6)`}>
          <rect x={-14} y={-20} width={28} height={40} rx={5} fill="#1E2D4C" stroke={C.electricDk} strokeWidth={1.4} />
          <text y={6} textAnchor="middle" fontSize={18} fontWeight={900} fill={i === 5 ? C.amber : "#FFFFFF"} fontFamily="monospace">
            {digit}
          </text>
        </g>
      ))}
      <text x={0} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.electricDk}>
        Ticks every 1 ms without freezing loop()
      </text>
    </g>
  ),

  // === PCB & Hardware Layout ===
  // DRAG aligned: slots at (-90, 26) Sensor, (0, 26) MCU, (90, 26) Display
  deviceBlocks: () => (
    <g>
      {[
        { x: -90, icon: "Sense", color: C.amberDk, bg: C.amberTint },
        { x: 0, icon: "Think", color: C.electricDk, bg: C.electricTint },
        { x: 90, icon: "Show", color: C.leafDk, bg: C.leafTint },
      ].map((blk) => (
        <g key={blk.x} transform={`translate(${blk.x}, 0)`}>
          <rect x={-38} y={-62} width={76} height={54} rx={12} fill={blk.bg} stroke={blk.color} strokeWidth={2.2} />
          <text x={0} y={-31} textAnchor="middle" fontSize={12} fontWeight={900} fill={blk.color}>
            {blk.icon}
          </text>
          <rect x={-38} y={10} width={76} height={32} rx={8} fill={C.cream} stroke={blk.color} strokeWidth={1.6} strokeDasharray="4 3" />
        </g>
      ))}
      <text x={-45} y={-31} textAnchor="middle" fontSize={16} fontWeight={900} fill={C.inkMid}>→</text>
      <text x={45} y={-31} textAnchor="middle" fontSize={16} fontWeight={900} fill={C.inkMid}>→</text>
    </g>
  ),

  // DRAG aligned: (-72, -18) ae, (0, -18) ef, (0, 34) rails
  // SPOT aligned: (18, -4) chip seated wrong (isError: true), (-72, -18), (0, 34)
  devBoardHoles: () => (
    <g>
      <rect x={-144} y={-76} width={288} height={148} rx={12} fill="#FFFFFF" stroke={C.stroke} strokeWidth={2} />
      {/* Center vertical trench at x = 0 */}
      <rect x={-8} y={-66} width={16} height={86} rx={3} fill={C.creamDeep} />
      {/* Holes left & right */}
      {[-96, -72, -48, -24, 24, 48, 72, 96].map((hx) =>
        [-48, -28, -8, 12].map((hy) => (
          <circle key={`${hx}-${hy}`} cx={hx} cy={hy} r={3} fill={C.inkMid} />
        )),
      )}
      {/* Left same-node highlight around (-72, -18) */}
      <rect x={-104} y={-34} width={64} height={32} rx={6} fill={C.leafTint} fillOpacity={0.7} stroke={C.leaf} strokeWidth={1.6} />
      {/* Mis-seated DIP chip sitting on right of trench around (18, -4) so pins short on same row */}
      <rect x={8} y={-24} width={38} height={38} rx={5} fill={C.navy} stroke={C.heart} strokeWidth={2} />
      <text x={27} y={-2} textAnchor="middle" fontSize={9} fontWeight={900} fill="#FFFFFF">IC</text>
      {/* Bottom power rails at y=34 */}
      <line x1={-124} y1={34} x2={124} y2={34} stroke={C.heart} strokeWidth={2.5} />
      <line x1={-124} y1={52} x2={124} y2={52} stroke={C.electricDk} strokeWidth={2.5} />
    </g>
  ),

  // DRAG aligned: slots at (-34, 8) +Vs, (0, 8) Vout, (34, 8) GND
  devSensorSeat: () => (
    <g>
      <text x={0} y={-84} textAnchor="middle" fontSize={11.5} fontWeight={900} fill={C.navy}>
        TMP36 — Flat Face Toward You
      </text>
      {/* TO-92 flat body */}
      <rect x={-48} y={-68} width={96} height={46} rx={8} fill={C.navy} />
      <text x={0} y={-40} textAnchor="middle" fontSize={12} fontWeight={900} fill="#FFFFFF">TMP36</text>
      {/* 3 legs down to slots at (-34, 8), (0, 8), (34, 8) */}
      {[-34, 0, 34].map((lx) => (
        <g key={lx}>
          <line x1={lx} y1={-22} x2={lx} y2={48} stroke={C.inkMid} strokeWidth={4} strokeLinecap="round" />
          <rect x={lx - 15} y={-6} width={30} height={28} rx={6} fill={C.cream} stroke={C.electric} strokeWidth={1.6} strokeDasharray="3 2" />
        </g>
      ))}
    </g>
  ),

  // SPOT aligned: (-6, -6) hot reversed TMP36 (isError: true), (54, 12), (-58, 20)
  devSensorHot: () => (
    <g>
      <rect x={-136} y={-66} width={272} height={132} rx={12} fill={C.cream} stroke={C.stroke} strokeWidth={2} />
      {/* Normal wire left (-58, 20) */}
      <path d="M -112 20 L -36 20" stroke={C.electric} strokeWidth={2.6} />
      <text x={-94} y={10} fontSize={9.5} fontWeight={800} fill={C.electricDk}>A0 wire</text>
      {/* Normal cap/rail right (54, 12) */}
      <path d="M 24 12 L 106 12" stroke={C.ink} strokeWidth={2.6} />
      <text x={80} y={2} fontSize={9.5} fontWeight={800} fill={C.inkMid}>GND rail</text>
      {/* Reversed hot TMP36 at (-6, -6) */}
      <circle cx={-6} cy={-6} r={30} fill={C.heart} fillOpacity={0.18} />
      <path d="M -30 8 A 24 24 0 0 1 18 8 Z" fill={C.navy} stroke={C.heart} strokeWidth={2.4} />
      <text x={-6} y={-2} textAnchor="middle" fontSize={9} fontWeight={900} fill={C.amber}>BACKWARDS</text>
      <text x={-6} y={-40} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.heart}>🔥 HOT!</text>
    </g>
  ),

  // SPOT aligned: (-122, -22) floating button rail error (isError: true), (92, -22), (92, 28)
  devButtonRail: () => (
    <g>
      {/* Floating wire / missing pull-up on left at (-122, -22) */}
      <rect x={-152} y={-46} width={60} height={48} rx={8} fill={C.heartTint} stroke={C.heart} strokeWidth={2} strokeDasharray="4 3" />
      <text x={-122} y={-26} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.heart}>Floating</text>
      <text x={-122} y={-12} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={C.heart}>No pull-up</text>
      <line x1={-92} y1={-22} x2={-14} y2={-22} stroke={C.ink} strokeWidth={2.4} />
      {/* Tactile button in middle */}
      <rect x={-14} y={-44} width={44} height={44} rx={8} fill={C.card} stroke={C.ink} strokeWidth={2.2} />
      <circle cx={8} cy={-22} r={11} fill={C.navy} />
      {/* Clean MCU & GND connections on right */}
      <line x1={30} y1={-22} x2={92} y2={-22} stroke={C.electric} strokeWidth={2.6} />
      <Pill x={92} y={-22} text="D2 Pin" bg={C.electricTint} fg={C.electricDk} border={C.electric} />
      <path d="M 8 0 L 8 28 L 92 28" fill="none" stroke={C.ink} strokeWidth={2.4} />
      <Pill x={92} y={28} text="GND" bg={C.cream} fg={C.ink} border={C.inkMid} />
    </g>
  ),

  // SPOT aligned: (46, 18) far decoupling cap (isError: true), (-60, -16) IC, (-6, 30) GND trace
  devCapFar: () => (
    <g>
      <rect x={-146} y={-74} width={292} height={148} rx={12} fill={C.pcb} stroke={C.pcbLight} strokeWidth={2} />
      {/* MCU chip at (-60, -16) */}
      <rect x={-96} y={-44} width={72} height={56} rx={6} fill={C.navy} stroke={C.copper} strokeWidth={2} />
      <text x={-60} y={-12} textAnchor="middle" fontSize={11} fontWeight={900} fill="#FFFFFF">MCU</text>
      {/* Long meandering power trace to far cap */}
      <path d="M -24 -16 L 106 -16 L 106 18 L 62 18" fill="none" stroke={C.copper} strokeWidth={2.8} />
      <path d="M -60 12 L -60 30 L 30 30" fill="none" stroke="#8BD3A8" strokeWidth={2.4} />
      {/* Far decoupling capacitor at (46, 18) */}
      <rect x={24} y={0} width={44} height={36} rx={6} fill={C.amberTint} stroke={C.heart} strokeWidth={2.2} />
      <text x={46} y={16} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.heart}>0.1 µF</text>
      <text x={46} y={29} textAnchor="middle" fontSize={8} fontWeight={800} fill={C.heart}>Too far!</text>
    </g>
  ),

  // SPOT aligned: (52, 6) sensor right next to hot regulator (isError: true), (-58, -8) cool vent, (-4, -34) display
  devCaseHeat: () => (
    <g>
      {/* Case enclosure */}
      <rect x={-136} y={-68} width={272} height={136} rx={16} fill={C.cream} stroke={C.navy} strokeWidth={2.6} />
      {/* Cool air vents left (-58, -8) */}
      {[-28, -14, 0, 14].map((vy) => (
        <line key={vy} x1={-120} y1={vy} x2={-86} y2={vy} stroke={C.electric} strokeWidth={3} strokeLinecap="round" />
      ))}
      <text x={-58} y={-8} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.electricDk}>Cool Side</text>
      {/* Display top center (-4, -34) */}
      <rect x={-44} y={-50} width={80} height={30} rx={6} fill={C.navy} />
      <text x={-4} y={-31} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.leaf}>29.0 °C</text>
      {/* Hot regulator + sensor hugging it at (52, 6) */}
      <circle cx={72} cy={6} r={38} fill={C.heart} fillOpacity={0.18} />
      <rect x={70} y={-14} width={44} height={40} rx={6} fill={C.heart} />
      <text x={92} y={4} textAnchor="middle" fontSize={8.5} fontWeight={900} fill="#FFFFFF">7805</text>
      <text x={92} y={16} textAnchor="middle" fontSize={8} fontWeight={800} fill="#FFE8E8">HOT</text>
      <rect x={36} y={-8} width={30} height={28} rx={5} fill={C.amber} stroke={C.navy} strokeWidth={1.8} />
      <text x={51} y={9} textAnchor="middle" fontSize={8.5} fontWeight={900} fill={C.navy}>TMP</text>
    </g>
  ),

  // SPOT aligned: (-10, -18) clearance violation (isError: true), (78, -38), (-30, 22)
  pcbSpotSpacing: () => (
    <g>
      <rect x={-150} y={-78} width={300} height={156} rx={12} fill={C.pcb} stroke={C.pcbLight} strokeWidth={2} />
      {/* Clean traces */}
      <path d="M -126 -38 L 122 -38" fill="none" stroke={C.copper} strokeWidth={5} strokeLinecap="round" />
      <path d="M -126 22 L 122 22" fill="none" stroke={C.copper} strokeWidth={5} strokeLinecap="round" />
      {/* Two traces pinching dangerously close at (-10, -18) */}
      <path d="M -126 -14 L -34 -14 L -10 -22 L 16 -14 L 122 -14" fill="none" stroke={C.copper} strokeWidth={5} strokeLinecap="round" />
      <path d="M -126 -24 L -34 -24 L -10 -16 L 16 -24 L 122 -24" fill="none" stroke={C.heart} strokeWidth={4.5} strokeLinecap="round" />
      <circle cx={-10} cy={-18} r={14} fill="none" stroke={C.amber} strokeWidth={2} strokeDasharray="3 2" />
    </g>
  ),

  // SPOT aligned: (-20, -47) hair-thin motor power trace (isError: true), (0, 37) thick GND pour, (73, -35)
  pcbSpotWidth: () => (
    <g>
      <rect x={-150} y={-78} width={300} height={156} rx={12} fill={C.pcb} stroke={C.pcbLight} strokeWidth={2} />
      {/* Thick supply pad left & motor pad right connected by tiny hair-thin trace at (-20, -47) */}
      <rect x={-128} y={-62} width={44} height={30} rx={5} fill={C.copper} />
      <text x={-106} y={-44} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.navy}>12V IN</text>
      <line x1={-84} y1={-47} x2={48} y2={-47} stroke={C.heart} strokeWidth={1.6} />
      <rect x={48} y={-62} width={52} height={36} rx={5} fill={C.copper} />
      <text x={74} y={-40} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.navy}>MOTOR</text>
      {/* Healthy wide GND trace at y=37 */}
      <line x1={-120} y1={37} x2={120} y2={37} stroke={C.copper} strokeWidth={14} strokeLinecap="round" />
      <text x={0} y={41} textAnchor="middle" fontSize={9.5} fontWeight={900} fill={C.navy}>Wide GND Return</text>
    </g>
  ),

  // SPOT aligned: (-14, -38) lone tiny via (isError: true), (14, 35) stitched vias, (100, -10) pad
  pcbSpotVia: () => (
    <g>
      <rect x={-150} y={-78} width={300} height={156} rx={12} fill={C.pcb} stroke={C.pcbLight} strokeWidth={2} />
      {/* 5V top rail pinching into a single tiny via at (-14, -38) */}
      <line x1={-124} y1={-38} x2={-14} y2={-38} stroke={C.copper} strokeWidth={10} strokeLinecap="round" />
      <circle cx={-14} cy={-38} r={4.5} fill={C.heart} stroke={C.amber} strokeWidth={2} />
      <line x1={-14} y1={-38} x2={100} y2={-38} stroke="#63B88C" strokeWidth={8} strokeDasharray="6 3" />
      {/* Healthy stitched via cluster at (14, 35) */}
      <line x1={-124} y1={35} x2={100} y2={35} stroke={C.copper} strokeWidth={10} strokeLinecap="round" />
      {[-2, 14, 30].map((vx) => (
        <circle key={vx} cx={vx} cy={35} r={5} fill={C.navy} stroke={C.copper} strokeWidth={2.2} />
      ))}
      <rect x={82} y={-28} width={36} height={36} rx={5} fill={C.navy} stroke={C.copper} strokeWidth={2} />
      <text x={100} y={-6} textAnchor="middle" fontSize={9} fontWeight={900} fill="#FFFFFF">IC</text>
    </g>
  ),

  // SPOT aligned: (10, -32) slot canyon in ground plane (isError: true), (-60, 25) solid plane, (103, -32) trace
  pcbSpotPlane: () => (
    <g>
      <rect x={-150} y={-78} width={300} height={156} rx={12} fill={C.navy} stroke={C.electricDk} strokeWidth={2} />
      {/* X-ray copper ground plane with vertical slot cut around x=10, y=-60..4 */}
      <rect x={-134} y={-62} width={132} height={124} rx={6} fill={C.electric} fillOpacity={0.28} stroke={C.electric} strokeWidth={1.5} />
      <rect x={22} y={-62} width={112} height={124} rx={6} fill={C.electric} fillOpacity={0.28} stroke={C.electric} strokeWidth={1.5} />
      {/* Canyon slot highlight at (10, -32) */}
      <rect x={-2} y={-62} width={24} height={82} fill={C.heartTint} fillOpacity={0.25} stroke={C.heart} strokeWidth={1.8} strokeDasharray="4 3" />
      {/* Signal trace crossing right over the canyon */}
      <line x1={-122} y1={-32} x2={122} y2={-32} stroke={C.amber} strokeWidth={4} strokeLinecap="round" />
      <text x={-60} y={28} textAnchor="middle" fontSize={10} fontWeight={800} fill="#DCE8F8">Solid GND Plane</text>
      <text x={103} y={-44} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.amber}>Signal</text>
    </g>
  ),
};

export function hasSchematicRenderer(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed in STATIC_SCHEMATICS) return true;
  if (/^adcSteps\(/i.test(trimmed)) return true;
  if (/^pwmWaveDuty\(/i.test(trimmed)) return true;
  if (/^firstCircuitBoard\(/i.test(trimmed)) return true;
  if (/^reviewPicture\(/i.test(trimmed)) return true;
  return false;
}

function renderSchematicContent(name: string): ReactNode {
  const trimmed = name.trim();

  if (trimmed in STATIC_SCHEMATICS) {
    return STATIC_SCHEMATICS[trimmed]();
  }

  // adcSteps(bits: N)
  const adcMatch = trimmed.match(/^adcSteps\(\s*bits:\s*(\d+)/i);
  if (adcMatch) {
    return renderAdcSteps(Number(adcMatch[1]));
  }

  // pwmWaveDuty(D, show)
  const pwmMatch = trimmed.match(/^pwmWaveDuty\(\s*([0-9.]+)\s*,\s*(true|false)\s*\)/i);
  if (pwmMatch) {
    return renderPwmWaveDuty(Number(pwmMatch[1]), pwmMatch[2].toLowerCase() === "true");
  }

  // firstCircuitBoard(lit: ...)
  if (/^firstCircuitBoard\(/i.test(trimmed)) {
    let lit: string | null = null;
    if (/ledRow/i.test(trimmed)) lit = "ledRow";
    else if (/minusRail/i.test(trimmed)) lit = "minusRail";
    else if (/plusRail/i.test(trimmed)) lit = "plusRail";
    else if (/trench/i.test(trimmed)) lit = "trench";
    return renderFirstCircuitBoard(lit);
  }

  // reviewPicture(...)
  if (/^reviewPicture\(/i.test(trimmed)) {
    if (/cutFarFromLamp/i.test(trimmed)) return renderReviewPicture("cutFarFromLamp");
    if (/rubbedComb/i.test(trimmed)) return renderReviewPicture("rubbedComb");
    if (/saltGlass/i.test(trimmed)) return renderReviewPicture("saltGlass");
    return renderReviewPicture("cutFarFromLamp");
  }

  // Graceful fallback card for any unknown schematic name
  const readable = trimmed.replace(/([a-z])([A-Z])/g, "$1 $2");
  return (
    <g>
      <rect x={-140} y={-72} width={280} height={144} rx={14} fill={C.cream} stroke={C.stroke} strokeWidth={2} strokeDasharray="6 4" />
      <text x={0} y={-10} textAnchor="middle" fontSize={11} fontWeight={800} fill={C.amberDk}>
        SCHEMATIC DIAGRAM
      </text>
      <text x={0} y={14} textAnchor="middle" fontSize={13} fontWeight={900} fill={C.navy}>
        {readable}
      </text>
    </g>
  );
}

export default function SchematicRenderer({
  name,
  className = "",
  children,
}: SchematicRendererProps) {
  const readableLabel = name
    .replace(/\(.*\)$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();

  return (
    <svg
      viewBox="-180 -115 360 230"
      role="img"
      aria-label={`Circuit schematic: ${readableLabel}`}
      className={`h-auto w-full select-none ${className}`.trim()}
    >
      {/* Warm cream canvas matching Ohmie brand palette */}
      <rect
        x={-179}
        y={-114}
        width={358}
        height={228}
        rx={16}
        fill={C.base}
        stroke={C.stroke}
        strokeWidth={1.5}
      />
      {renderSchematicContent(name)}
      {children}
    </svg>
  );
}
