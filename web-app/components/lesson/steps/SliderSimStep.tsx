"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/curriculum/sfx";
import type { SliderLessonStep } from "@/lib/curriculum/types";
import {
  computeSliderMetrics,
  formatSliderValue,
  isSliderValueInGoal,
  parseSliderKind,
  type SliderMetrics,
} from "@/lib/lesson/sliderEval";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function SliderVisualizerSvg({
  kind,
  value,
  min,
  max,
  metrics,
  inGoalHighlight,
}: {
  kind: string;
  value: number;
  min: number;
  max: number;
  metrics: SliderMetrics;
  inGoalHighlight: boolean;
}) {
  const { base, params } = parseSliderKind(kind);
  const accent = inGoalHighlight ? "#58CC02" : "#2EA8E6";
  const accentSoft = inGoalHighlight ? "#EEFBE2" : "#EAF6FD";
  const meter = clamp(metrics.normalizedMeter, 0, 1);

  // 1. Waveform visualizer (PWM, buck, tone, frequency, debounce)
  if (
    base === "pwmDuty" ||
    base === "indBuck" ||
    base === "toneFreq" ||
    base === "indFreq"
  ) {
    const isSquare = base === "pwmDuty" || base === "indBuck";
    const x0 = 24;
    const x1 = 336;
    const yHigh = 38;
    const yLow = 114;
    const w = x1 - x0;

    let pathD = "";
    if (isSquare) {
      const duty = clamp(meter, 0.04, 0.96);
      const cycles = 3;
      const period = w / cycles;
      const onW = period * duty;
      const pts: string[] = [];
      for (let c = 0; c < cycles; c++) {
        const cx = x0 + c * period;
        pts.push(c === 0 ? `M ${cx} ${yLow}` : `L ${cx} ${yLow}`);
        pts.push(`L ${cx} ${yHigh}`, `L ${cx + onW} ${yHigh}`, `L ${cx + onW} ${yLow}`, `L ${cx + period} ${yLow}`);
      }
      pathD = pts.join(" ");
    } else {
      const freqCycles = 1 + meter * 5.5;
      const midY = (yHigh + yLow) / 2;
      const amp = (yLow - yHigh) * 0.44;
      const pts: string[] = [];
      const samples = 96;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = x0 + t * w;
        const y = midY - Math.sin(t * Math.PI * 2 * freqCycles) * amp;
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      pathD = pts.join(" ");
    }

    const avgY = yLow - (yLow - yHigh) * meter;

    return (
      <svg viewBox="0 0 360 150" role="img" aria-label="Live waveform visualizer" className="h-auto w-full select-none">
        <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
        {[46, 76, 106].map((gy) => (
          <line key={gy} x1={x0} y1={gy} x2={x1} y2={gy} stroke="#E8E2D2" strokeWidth={1} strokeDasharray="3 3" />
        ))}
        <line x1={x0} y1={yLow} x2={x1} y2={yLow} stroke="#91887C" strokeWidth={1.4} />
        <path d={pathD} fill="none" stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        {isSquare && (
          <line
            x1={x0}
            y1={avgY}
            x2={x1}
            y2={avgY}
            stroke="#D68F0A"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
      </svg>
    );
  }

  // 2. RC / RL Exponential Curve
  if (base === "rcCharging" || base === "indRL") {
    const x0 = 32;
    const x1 = 330;
    const yBot = 120;
    const yTop = 28;
    const w = x1 - x0;
    const h = yBot - yTop;
    const tau = base === "rcCharging" ? Math.max(0.1, params.tau ?? 1) : Math.max(0.1, value / Math.max(0.1, params.r ?? 5));
    const maxT = base === "rcCharging" ? Math.max(max, 5 * tau) : Math.max(1, 5 * tau);

    const pts: string[] = [];
    const samples = 60;
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const t = f * maxT;
      const charge = 1 - Math.exp(-t / tau);
      const x = x0 + f * w;
      const y = yBot - charge * h;
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }

    const curFrac = base === "rcCharging" ? clamp(value / maxT, 0, 1) : clamp(1 / 5, 0, 1);
    const curCharge = base === "rcCharging" ? 1 - Math.exp(-Math.max(0, value) / tau) : 1 - Math.exp(-1);
    const dotX = x0 + curFrac * w;
    const dotY = yBot - curCharge * h;

    return (
      <svg viewBox="0 0 360 150" role="img" aria-label="Exponential response curve" className="h-auto w-full select-none">
        <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
        <line x1={x0} y1={yTop} x2={x1} y2={yTop} stroke="#E8E2D2" strokeWidth={1.2} strokeDasharray="4 4" />
        <line x1={x0} y1={yBot} x2={x1} y2={yBot} stroke="#6B6257" strokeWidth={1.5} />
        <line x1={x0} y1={yBot} x2={x0} y2={yTop - 6} stroke="#6B6257" strokeWidth={1.5} />
        <path d={pts.join(" ")} fill="none" stroke={accent} strokeWidth={3} strokeLinecap="round" />
        <line x1={dotX} y1={yBot} x2={dotX} y2={dotY} stroke="#FFB020" strokeWidth={1.8} strokeDasharray="3 3" />
        <circle cx={dotX} cy={dotY} r={6.5} fill={accent} stroke="#FFFFFF" strokeWidth={2} />
      </svg>
    );
  }

  // 3. Kinematics / Servo / Stepper Link Diagram
  if (
    base === "fkOneLink" ||
    base === "fkTwoLinkElbow" ||
    base === "fkTwoLinkShoulder" ||
    base === "servoPulse" ||
    base === "stepperAngle"
  ) {
    const cx = 180;
    const cy = 112;
    const r = 74;

    if (base === "fkTwoLinkElbow" || base === "fkTwoLinkShoulder") {
      const l1 = params.l1 ?? 4;
      const l2 = params.l2 ?? 3;
      const scale = 68 / Math.max(1, l1 + l2);
      const t1Deg = base === "fkTwoLinkShoulder" ? value : (params.theta1 ?? 30);
      const t2Deg = base === "fkTwoLinkElbow" ? value : (params.theta2 ?? 45);
      const t1 = (t1Deg * Math.PI) / 180;
      const t2 = (t2Deg * Math.PI) / 180;
      const j1x = cx + l1 * scale * Math.cos(t1);
      const j1y = cy - l1 * scale * Math.sin(t1);
      const tipX = j1x + l2 * scale * Math.cos(t1 + t2);
      const tipY = j1y - l2 * scale * Math.sin(t1 + t2);

      return (
        <svg viewBox="0 0 360 150" role="img" aria-label="Two-link robot arm diagram" className="h-auto w-full select-none">
          <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
          <circle cx={cx} cy={cy} r={68} fill="none" stroke="#E8E2D2" strokeWidth={1.2} strokeDasharray="4 4" />
          <line x1={cx - 86} y1={cy} x2={cx + 86} y2={cy} stroke="#E8E2D2" strokeWidth={1.2} />
          <line x1={cx} y1={cy} x2={j1x} y2={j1y} stroke="#14213D" strokeWidth={6} strokeLinecap="round" />
          <line x1={j1x} y1={j1y} x2={tipX} y2={tipY} stroke={accent} strokeWidth={5.5} strokeLinecap="round" />
          <circle cx={cx} cy={cy} r={6} fill="#14213D" />
          <circle cx={j1x} cy={j1y} r={5} fill="#FFB020" stroke="#FFFFFF" strokeWidth={1.5} />
          <circle cx={tipX} cy={tipY} r={6} fill={accent} stroke="#FFFFFF" strokeWidth={1.8} />
        </svg>
      );
    }

    const angleDeg =
      base === "servoPulse"
        ? clamp((value - 1) * 180, 0, 180)
        : base === "stepperAngle"
          ? value * (params.stepDeg ?? 1.8)
          : value;
    const rad = (angleDeg * Math.PI) / 180;
    const tipX = cx + r * Math.cos(rad);
    const tipY = cy - r * Math.sin(rad);

    return (
      <svg viewBox="0 0 360 150" role="img" aria-label="Rotary link diagram" className="h-auto w-full select-none">
        <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill={accentSoft} stroke="#E8E2D2" strokeWidth={2} />
        <line x1={cx} y1={cy} x2={tipX} y2={tipY} stroke={accent} strokeWidth={6} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={8} fill="#14213D" />
        <circle cx={tipX} cy={tipY} r={6} fill="#FFB020" stroke="#FFFFFF" strokeWidth={2} />
      </svg>
    );
  }

  // 4. 4-Bit Binary LED Blocks
  if (base === "binaryBuild") {
    const intVal = Math.round(clamp(value, 0, 15));
    const bits = intVal.toString(2).padStart(4, "0").split("");
    const weights = [8, 4, 2, 1];
    return (
      <svg viewBox="0 0 360 150" role="img" aria-label="4-bit binary display" className="h-auto w-full select-none">
        <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
        {bits.map((bit, i) => {
          const on = bit === "1";
          const x = 42 + i * 74;
          return (
            <g key={i} transform={`translate(${x}, 30)`}>
              <rect
                width={56}
                height={68}
                rx={12}
                fill={on ? accent : "#FFFFFF"}
                stroke={on ? accent : "#E8E2D2"}
                strokeWidth={2}
              />
              <text
                x={28}
                y={44}
                textAnchor="middle"
                fontSize={28}
                fontWeight={900}
                fill={on ? "#FFFFFF" : "#91887C"}
              >
                {bit}
              </text>
              <text
                x={28}
                y={88}
                textAnchor="middle"
                fontSize={11}
                fontWeight={800}
                fill="#6B6257"
              >
                ×{weights[i]}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 5. Default: Crisp Analog Semicircular Engineering Gauge
  const cx = 180;
  const cy = 118;
  const radius = 82;
  const startAngle = Math.PI;
  const needleAngle = startAngle - meter * Math.PI;
  const needleX = cx + (radius - 14) * Math.cos(needleAngle);
  const needleY = cy - (radius - 14) * Math.sin(needleAngle);
  const arcEndX = cx + radius * Math.cos(needleAngle);
  const arcEndY = cy - radius * Math.sin(needleAngle);

  return (
    <svg viewBox="0 0 360 150" role="img" aria-label="Live engineering meter" className="h-auto w-full select-none">
      <rect x={1} y={1} width={358} height={148} rx={14} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
      {/* Track arc */}
      <path
        d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
        fill="none"
        stroke="#E8E2D2"
        strokeWidth={14}
        strokeLinecap="round"
      />
      {/* Active value arc */}
      {meter > 0.005 && (
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
          fill="none"
          stroke={accent}
          strokeWidth={14}
          strokeLinecap="round"
        />
      )}
      {/* Needle */}
      <line
        x1={cx}
        y1={cy}
        x2={needleX}
        y2={needleY}
        stroke="#14213D"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <circle cx={cx} cy={cy} r={8} fill="#14213D" />
      <circle cx={cx} cy={cy} r={3.5} fill="#FFFFFF" />
      <text x={cx - radius} y={cy + 20} textAnchor="middle" fontSize={10} fontWeight={800} fill="#91887C">
        {formatSliderValue(min)}
      </text>
      <text x={cx + radius} y={cy + 20} textAnchor="middle" fontSize={10} fontWeight={800} fill="#91887C">
        {formatSliderValue(max)}
      </text>
    </svg>
  );
}

export function SliderSimStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<SliderLessonStep>) {
  const { slider } = step;
  const span = Math.max(1e-6, slider.max - slider.min);
  const fineStep = span / 200;
  const nudgeDelta =
    Number.isInteger(slider.min) && Number.isInteger(slider.max) && span <= 40
      ? 1
      : span / 40;

  const [value, setValue] = useState<number>(slider.startValue);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setValue(slider.startValue);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, slider.startValue, slider.kind]);

  const metrics = useMemo(
    () => computeSliderMetrics(slider.kind, value),
    [slider.kind, value],
  );

  const formattedInput = useMemo(
    () => formatSliderValue(value, slider.inputFormat),
    [slider.inputFormat, value],
  );

  const handleChange = useCallback(
    (nextVal: number) => {
      if (status === "correct") return;
      const clamped = clamp(nextVal, slider.min, slider.max);
      setValue(clamped);
      if (status === "wrong") setStatus("idle");
    },
    [slider.max, slider.min, status],
  );

  const handleNudge = useCallback(
    (direction: -1 | 1) => {
      if (status === "correct") return;
      playSfx("tap");
      handleChange(value + direction * nudgeDelta);
    },
    [handleChange, nudgeDelta, status, value],
  );

  const handleCheck = useCallback(() => {
    if (status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    // Small tolerance accounts for 1/200 slider step quantization near interval edges
    const tol = Math.max(1e-6, fineStep * 0.6);
    const isRight = isSliderValueInGoal(value, slider.goalIntervals, tol);

    onAttempt?.(isRight, {
      sliderKind: slider.kind,
      value: Number(value.toFixed(4)),
    });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, fineStep, onAttempt, slider.goalIntervals, slider.kind, status, value]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
          handleContinue();
        } else {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCheck, handleContinue, keyboardDisabled, status]);

  const stage = (
    <div className="w-full max-w-[540px] flex flex-col items-center gap-4 pt-5">
      {/* Goal Banner */}
      {slider.goalText && (
        <div
          className={`w-full rounded-2xl border-2 px-4 py-3 text-center transition ${
            status === "correct"
              ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--leaf-text)]"
              : "border-[var(--amber)]/60 bg-[var(--amber-tint)] text-[var(--amber-text)]"
          }`}
        >
          <span className="text-[11px] font-extrabold uppercase tracking-wider block opacity-80">
            Target
          </span>
          <span className="text-[15px] font-black">{slider.goalText}</span>
        </div>
      )}

      {/* Live Engineering Visualizer */}
      <div className="w-full">
        <SliderVisualizerSvg
          kind={slider.kind}
          value={value}
          min={slider.min}
          max={slider.max}
          metrics={metrics}
          inGoalHighlight={status === "correct"}
        />
      </div>

      {/* Live Primary & Secondary Readouts */}
      <div
        className={`grid w-full gap-3 ${
          metrics.secondaryLabel ? "grid-cols-2" : "grid-cols-1"
        }`}
      >
        <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-4 py-3 text-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
            {metrics.primaryLabel}
          </div>
          <div className="mt-0.5 text-xl font-black text-[var(--navy)] tabular-nums">
            {metrics.primaryValue}
          </div>
        </div>
        {metrics.secondaryLabel && metrics.secondaryValue && (
          <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-4 py-3 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
              {metrics.secondaryLabel}
            </div>
            <div className="mt-0.5 text-xl font-black text-[var(--electric-dk)] tabular-nums">
              {metrics.secondaryValue}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const controls = (
    <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
          Current Setting
        </span>
        <span className="rounded-xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] px-3.5 py-1 text-lg font-black text-[var(--electric-dk)] tabular-nums">
          {formattedInput}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => handleNudge(-1)}
          disabled={status === "correct" || value <= slider.min}
          aria-label="Decrease value"
          className="ohmie-btn-outline h-10 w-10 text-lg shrink-0"
        >
          −
        </button>

        <input
          type="range"
          min={slider.min}
          max={slider.max}
          step={fineStep}
          value={value}
          disabled={status === "correct"}
          onChange={(e) => handleChange(Number(e.target.value))}
          aria-label={step.prompt ?? "Adjust simulation value"}
          className="h-3 flex-1 cursor-pointer accent-[var(--electric)] disabled:cursor-default"
        />

        <button
          type="button"
          onClick={() => handleNudge(1)}
          disabled={status === "correct" || value >= slider.max}
          aria-label="Increase value"
          className="ohmie-btn-outline h-10 w-10 text-lg shrink-0"
        >
          +
        </button>
      </div>

      <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-soft)] tabular-nums">
        <span>{formatSliderValue(slider.min, slider.inputFormat)}</span>
        <span>{formatSliderValue(slider.max, slider.inputFormat)}</span>
      </div>
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Dialed right into the sweet spot!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite in target range yet",
            body: "Watch the live readout as you slide and try again.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Interactive Sim"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Adjust the slider to hit the target."}
      controls={controls}
      feedback={feedback}
      primaryAction={
        status === "correct"
          ? {
              label: "Continue",
              onClick: handleContinue,
              variant: "leaf",
              shortcut: "Enter",
            }
          : {
              label: status === "wrong" ? "Check Again" : "Check Value",
              onClick: handleCheck,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default SliderSimStep;
