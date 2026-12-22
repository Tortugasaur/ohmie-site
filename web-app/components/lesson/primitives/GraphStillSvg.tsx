import { useId } from "react";
import type { GraphMark, GraphPoint, GraphStillPayload } from "../../../lib/curriculum/types";

export interface GraphStillSvgProps {
  graph: GraphStillPayload;
  className?: string;
  compact?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function generateAutoTicks(min: number, max: number, targetCount: number): number[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return [];
  const rawStep = span / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = norm < 1.5 ? mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;
  const first = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let t = first; t <= max + step * 1e-6; t += step) {
    ticks.push(Math.abs(t) < 1e-9 ? 0 : Number(t.toPrecision(6)));
  }
  return ticks;
}

function formatTickValue(v: number): string {
  if (Math.abs(v) < 1e-9) return "0";
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return String(Number(v.toFixed(2)));
}

/**
 * Clips the infinite line through `pt` with `slope` to the rectangle `[xMin, xMax] × [yMin, yMax]`.
 */
function clipInfiniteLine(
  pt: GraphPoint,
  slope: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): [GraphPoint, GraphPoint] | null {
  if (!Number.isFinite(slope)) {
    if (pt.x < xMin || pt.x > xMax) return null;
    return [
      { x: pt.x, y: yMin },
      { x: pt.x, y: yMax },
    ];
  }

  const candidates: GraphPoint[] = [];
  const eps = 1e-6;

  // Intersections with x = xMin and x = xMax
  for (const xEdge of [xMin, xMax]) {
    const y = pt.y + slope * (xEdge - pt.x);
    if (y >= yMin - eps && y <= yMax + eps) {
      candidates.push({ x: xEdge, y: clamp(y, yMin, yMax) });
    }
  }

  // Intersections with y = yMin and y = yMax
  if (Math.abs(slope) > 1e-9) {
    for (const yEdge of [yMin, yMax]) {
      const x = pt.x + (yEdge - pt.y) / slope;
      if (x >= xMin - eps && x <= xMax + eps) {
        candidates.push({ x: clamp(x, xMin, xMax), y: yEdge });
      }
    }
  }

  // Deduplicate near-identical corner points
  const unique: GraphPoint[] = [];
  for (const c of candidates) {
    if (!unique.some((u) => Math.hypot(u.x - c.x, u.y - c.y) < 1e-4)) {
      unique.push(c);
    }
  }

  if (unique.length < 2) return null;
  return [unique[0], unique[1]];
}

function buildCurlyBracketPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  depth: number,
): { path: string; tipX: number; tipY: number; nx: number; ny: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  // Unit normal pointing outward (downward for left-to-right horizontal brackets)
  const nx = -dy / len;
  const ny = dx / len;

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const q1x = x1 + dx * 0.25;
  const q1y = y1 + dy * 0.25;
  const q3x = x1 + dx * 0.75;
  const q3y = y1 + dy * 0.75;

  const half = depth * 0.55;
  const tipX = mx + nx * depth;
  const tipY = my + ny * depth;

  const path = [
    `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    `Q ${(x1 + nx * half).toFixed(1)} ${(y1 + ny * half).toFixed(1)} ${(q1x + nx * half).toFixed(1)} ${(q1y + ny * half).toFixed(1)}`,
    `T ${tipX.toFixed(1)} ${tipY.toFixed(1)}`,
    `Q ${(q3x + nx * half).toFixed(1)} ${(q3y + ny * half).toFixed(1)} ${(x2 + nx * half).toFixed(1)} ${(y2 + ny * half).toFixed(1)}`,
    `L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
  ].join(" ");

  return { path, tipX, tipY, nx, ny };
}

export default function GraphStillSvg({
  graph,
  className = "",
  compact = false,
}: GraphStillSvgProps) {
  const uid = useId().replace(/:/g, "");
  const clipId = `graph-clip-${uid}`;
  const axisArrowId = `axis-arrow-${uid}`;

  const width = compact ? 220 : 420;
  let height = compact ? 160 : 280;
  if (graph.screenAspect && graph.screenAspect > 0.35 && Number.isFinite(graph.screenAspect)) {
    const derived = Math.round(width / graph.screenAspect);
    if (compact) {
      height = clamp(derived, 110, 185);
    } else {
      const cap = graph.maxHeight ? clamp(Math.round(graph.maxHeight), 180, 340) : 320;
      height = clamp(derived, 170, cap);
    }
  } else if (!compact && graph.maxHeight && Number.isFinite(graph.maxHeight)) {
    height = clamp(Math.round(graph.maxHeight), 180, 320);
  }

  const showsGrid = graph.showsGrid ?? true;
  const showsX = graph.showsX ?? true;
  const showsY = graph.showsY ?? true;
  const showsNumbers = graph.showsNumbers ?? true;

  const padLeft = compact ? 18 : 28;
  const padRight = compact ? 18 : 26;
  const padTop = compact ? 16 : 22;
  const padBottom = compact ? 18 : 26;

  const plotW = Math.max(40, width - padLeft - padRight);
  const plotH = Math.max(40, height - padTop - padBottom);

  const xSpan = graph.xMax - graph.xMin || 1;
  const ySpan = graph.yMax - graph.yMin || 1;

  const toX = (x: number): number => padLeft + ((x - graph.xMin) / xSpan) * plotW;
  const toY = (y: number): number => padTop + (1 - (y - graph.yMin) / ySpan) * plotH;

  const xTicks =
    graph.xTicks && graph.xTicks.length > 0
      ? graph.xTicks
      : generateAutoTicks(graph.xMin, graph.xMax, compact ? 4 : 6);
  const yTicks =
    graph.yTicks && graph.yTicks.length > 0
      ? graph.yTicks
      : generateAutoTicks(graph.yMin, graph.yMax, compact ? 4 : 5);

  const xAxisVisible = showsX;
  const yAxisVisible = showsY;
  const xAxisY =
    graph.yMin <= 0 && graph.yMax >= 0
      ? toY(0)
      : graph.yMin > 0
        ? padTop + plotH
        : padTop;
  const yAxisX =
    graph.xMin <= 0 && graph.xMax >= 0
      ? toX(0)
      : graph.xMin > 0
        ? padLeft
        : padLeft + plotW;

  const bothAxesCrossAtOrigin =
    xAxisVisible &&
    yAxisVisible &&
    graph.xMin <= 0 &&
    graph.xMax >= 0 &&
    graph.yMin <= 0 &&
    graph.yMax >= 0;

  const scale = compact ? 0.72 : 1;

  // Collect unique arrow colors for triangular SVG markers
  const arrowColors = Array.from(
    new Set(
      graph.marks
        .filter((m): m is Extract<GraphMark, { kind: "arrow" }> => m.kind === "arrow")
        .map((m) => m.colorHex),
    ),
  );
  const arrowMarkerId = (hex: string): string =>
    `arrow-${uid}-${hex.replace(/[^a-zA-Z0-9]/g, "")}`;

  // Layer ordering: areas/regions first, then curves/lines/segments/arrows, then points/labels on top
  const clippedMarks: GraphMark[] = [];
  const overlayMarks: GraphMark[] = [];
  for (const mark of graph.marks) {
    if (
      mark.kind === "area" ||
      mark.kind === "region" ||
      mark.kind === "curve" ||
      mark.kind === "path" ||
      mark.kind === "line" ||
      mark.kind === "segment"
    ) {
      clippedMarks.push(mark);
    } else {
      overlayMarks.push(mark);
    }
  }

  const renderClippedMark = (mark: GraphMark, idx: number) => {
    switch (mark.kind) {
      case "area":
        return (
          <g key={`c-${idx}`}>
            {mark.polylines.map((poly, pi) => {
              if (poly.length < 3) return null;
              const pts = poly
                .map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
                .join(" ");
              return (
                <polygon
                  key={pi}
                  points={pts}
                  fill={mark.colorHex}
                  fillOpacity={0.22}
                  stroke="none"
                />
              );
            })}
          </g>
        );

      case "region": {
        if (mark.points.length < 3) return null;
        const pts = mark.points
          .map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
          .join(" ");
        return (
          <polygon
            key={`c-${idx}`}
            points={pts}
            fill={mark.colorHex}
            fillOpacity={0.22}
            stroke={mark.strokeHex ?? "none"}
            strokeWidth={mark.strokeHex ? 1.8 * scale : 0}
            strokeLinejoin="round"
          />
        );
      }

      case "curve":
      case "path":
        return (
          <g key={`c-${idx}`}>
            {mark.polylines.map((poly, pi) => {
              if (poly.length < 2) return null;
              const pts = poly
                .map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
                .join(" ");
              return (
                <polyline
                  key={pi}
                  points={pts}
                  fill="none"
                  stroke={mark.colorHex}
                  strokeWidth={(mark.width ?? 2.6) * scale}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </g>
        );

      case "line": {
        const clipped = clipInfiniteLine(
          mark.point,
          mark.slope,
          graph.xMin,
          graph.xMax,
          graph.yMin,
          graph.yMax,
        );
        if (!clipped) return null;
        return (
          <line
            key={`c-${idx}`}
            x1={toX(clipped[0].x)}
            y1={toY(clipped[0].y)}
            x2={toX(clipped[1].x)}
            y2={toY(clipped[1].y)}
            stroke={mark.colorHex}
            strokeWidth={(mark.width ?? 2.4) * scale}
            strokeLinecap="round"
          />
        );
      }

      case "segment":
        return (
          <line
            key={`c-${idx}`}
            x1={toX(mark.point.x)}
            y1={toY(mark.point.y)}
            x2={toX(mark.point2.x)}
            y2={toY(mark.point2.y)}
            stroke={mark.colorHex}
            strokeWidth={(mark.width ?? 2) * scale}
            strokeDasharray={mark.dash ? mark.dash.map((d) => d * scale).join(" ") : undefined}
            strokeLinecap="round"
          />
        );

      default:
        return null;
    }
  };

  const renderOverlayMark = (mark: GraphMark, idx: number) => {
    switch (mark.kind) {
      case "arrow": {
        const x1 = toX(mark.point.x);
        const y1 = toY(mark.point.y);
        const x2 = toX(mark.point2.x);
        const y2 = toY(mark.point2.y);
        return (
          <line
            key={`o-${idx}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={mark.colorHex}
            strokeWidth={(mark.width ?? 2.6) * scale}
            strokeLinecap="round"
            markerEnd={`url(#${arrowMarkerId(mark.colorHex)})`}
          />
        );
      }

      case "bracket": {
        const x1 = toX(mark.point.x);
        const y1 = toY(mark.point.y);
        const x2 = toX(mark.point2.x);
        const y2 = toY(mark.point2.y);
        const depth = compact ? 9 : 13;
        const { path, tipX, tipY, nx, ny } = buildCurlyBracketPath(x1, y1, x2, y2, depth);
        const textOffset = compact ? 10 : 14;
        return (
          <g key={`o-${idx}`}>
            <path
              d={path}
              fill="none"
              stroke={mark.colorHex}
              strokeWidth={1.6 * scale}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {mark.text && (
              <text
                x={tipX + nx * textOffset}
                y={tipY + ny * textOffset}
                fill={mark.colorHex}
                fontSize={compact ? 10 : 12.5}
                fontWeight={800}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {mark.text}
              </text>
            )}
          </g>
        );
      }

      case "dot":
      case "point": {
        const r = (mark.radius ?? (mark.kind === "dot" ? 3.5 : 5)) * scale;
        return (
          <circle
            key={`o-${idx}`}
            cx={toX(mark.point.x)}
            cy={toY(mark.point.y)}
            r={r}
            fill={mark.colorHex}
            stroke="#FFFFFF"
            strokeWidth={mark.kind === "point" ? 1.4 * scale : 0}
          />
        );
      }

      case "hole": {
        const r = (mark.radius ?? 5) * scale;
        return (
          <circle
            key={`o-${idx}`}
            cx={toX(mark.point.x)}
            cy={toY(mark.point.y)}
            r={r}
            fill="#FFFFFF"
            stroke={mark.colorHex}
            strokeWidth={2.2 * scale}
          />
        );
      }

      case "ring": {
        const r = (mark.radius ?? 10) * scale;
        return (
          <circle
            key={`o-${idx}`}
            cx={toX(mark.point.x)}
            cy={toY(mark.point.y)}
            r={r}
            fill="none"
            stroke={mark.colorHex}
            strokeWidth={(mark.width ?? 2.5) * scale}
          />
        );
      }

      case "label": {
        const cx = toX(mark.point.x) + (mark.offsetX ?? 0) * scale;
        const cy = toY(mark.point.y) + (mark.offsetY ?? 0) * scale;
        return (
          <text
            key={`o-${idx}`}
            x={cx}
            y={cy}
            fill={mark.colorHex}
            fontSize={compact ? 10.5 : 13}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            stroke="#FBF9F1"
            strokeWidth={3.5 * scale}
            paintOrder="stroke"
          >
            {mark.text}
          </text>
        );
      }

      case "pillLabel": {
        const cx = toX(mark.point.x) + (mark.offsetX ?? 0) * scale;
        const cy = toY(mark.point.y) + (mark.offsetY ?? 0) * scale;
        const fontSize = compact ? 9.5 : 12;
        const pillW = Math.max(compact ? 18 : 24, mark.text.length * fontSize * 0.65 + (compact ? 10 : 14));
        const pillH = compact ? 16 : 21;
        return (
          <g key={`o-${idx}`} transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
            <rect
              x={-pillW / 2}
              y={-pillH / 2}
              width={pillW}
              height={pillH}
              rx={pillH / 2}
              fill="#FBF9F1"
              stroke={mark.colorHex}
              strokeOpacity={0.35}
              strokeWidth={1.3}
            />
            <text
              x={0}
              y={0.5}
              fill={mark.colorHex}
              fontSize={fontSize}
              fontWeight={800}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {mark.text}
            </text>
          </g>
        );
      }

      default:
        return null;
    }
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={graph.accessibilityLabel ?? "Mathematical graph"}
      className={`h-auto w-full select-none ${className}`.trim()}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={padLeft} y={padTop} width={plotW} height={plotH} rx={4} />
        </clipPath>
        <marker
          id={axisArrowId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#6B6257" />
        </marker>
        {arrowColors.map((hex) => (
          <marker
            key={hex}
            id={arrowMarkerId(hex)}
            viewBox="0 0 10 10"
            refX="7.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill={hex} />
          </marker>
        ))}
      </defs>

      {/* Warm card surface */}
      <rect
        x={0.5}
        y={0.5}
        width={width - 1}
        height={height - 1}
        rx={compact ? 10 : 14}
        fill="#FBF9F1"
        stroke="#E8E2D2"
        strokeWidth={1}
      />

      {/* Grid lines */}
      {showsGrid && (
        <g stroke="#E8E2D2" strokeWidth={1} strokeOpacity={0.85}>
          {xTicks.map((t, i) => {
            const x = toX(t);
            if (x < padLeft - 1 || x > padLeft + plotW + 1) return null;
            return <line key={`gx-${i}`} x1={x} y1={padTop} x2={x} y2={padTop + plotH} />;
          })}
          {yTicks.map((t, i) => {
            const y = toY(t);
            if (y < padTop - 1 || y > padTop + plotH + 1) return null;
            return <line key={`gy-${i}`} x1={padLeft} y1={y} x2={padLeft + plotW} y2={y} />;
          })}
        </g>
      )}

      {/* Axes */}
      {xAxisVisible && (
        <line
          x1={padLeft}
          y1={xAxisY}
          x2={padLeft + plotW + (compact ? 4 : 6)}
          y2={xAxisY}
          stroke="#6B6257"
          strokeWidth={compact ? 1.2 : 1.5}
          markerEnd={`url(#${axisArrowId})`}
        />
      )}
      {yAxisVisible && (
        <line
          x1={yAxisX}
          y1={padTop + plotH}
          x2={yAxisX}
          y2={padTop - (compact ? 4 : 6)}
          stroke="#6B6257"
          strokeWidth={compact ? 1.2 : 1.5}
          markerEnd={`url(#${axisArrowId})`}
        />
      )}

      {/* Tick marks & numbers */}
      {xAxisVisible &&
        xTicks.map((t, i) => {
          const x = toX(t);
          if (x < padLeft - 1 || x > padLeft + plotW + 1) return null;
          const isOrigin = bothAxesCrossAtOrigin && Math.abs(t) < 1e-6;
          const label = graph.xTickLabels?.[i] ?? formatTickValue(t);
          return (
            <g key={`xt-${i}`}>
              <line
                x1={x}
                y1={xAxisY - 3 * scale}
                x2={x}
                y2={xAxisY + 3 * scale}
                stroke="#6B6257"
                strokeWidth={1.1}
              />
              {showsNumbers && !isOrigin && label !== "" && (
                <text
                  x={x}
                  y={xAxisY + (compact ? 11 : 14)}
                  fill="#6B6257"
                  fontSize={compact ? 8.5 : 10.5}
                  fontWeight={700}
                  textAnchor="middle"
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}

      {yAxisVisible &&
        yTicks.map((t, i) => {
          const y = toY(t);
          if (y < padTop - 1 || y > padTop + plotH + 1) return null;
          const isOrigin = bothAxesCrossAtOrigin && Math.abs(t) < 1e-6;
          const label = graph.yTickLabels?.[i] ?? formatTickValue(t);
          return (
            <g key={`yt-${i}`}>
              <line
                x1={yAxisX - 3 * scale}
                y1={y}
                x2={yAxisX + 3 * scale}
                y2={y}
                stroke="#6B6257"
                strokeWidth={1.1}
              />
              {showsNumbers && !isOrigin && label !== "" && (
                <text
                  x={yAxisX - (compact ? 6 : 8)}
                  y={y}
                  fill="#6B6257"
                  fontSize={compact ? 8.5 : 10.5}
                  fontWeight={700}
                  textAnchor="end"
                  dominantBaseline="central"
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}

      {/* Clipped geometric marks */}
      <g clipPath={`url(#${clipId})`}>
        {clippedMarks.map((mark, idx) => renderClippedMark(mark, idx))}
      </g>

      {/* Overlay marks (arrows, brackets, points, holes, rings, labels, pills) */}
      <g>{overlayMarks.map((mark, idx) => renderOverlayMark(mark, idx))}</g>
    </svg>
  );
}
