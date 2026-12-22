"use client";

import { useCallback, useEffect, useState } from "react";
import SchematicRenderer from "@/components/lesson/primitives/SchematicRenderer";
import { playSfx } from "@/lib/curriculum/sfx";
import type { SpotLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

export function SpotStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<SpotLessonStep>) {
  const hotspots = step.spot.hotspots ?? [];

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [wrongIndices, setWrongIndices] = useState<number[]>([]);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setSelectedIdx(null);
    setWrongIndices([]);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, step.prompt, step.schematic]);

  const handleSelectSpot = useCallback(
    (idx: number) => {
      if (status === "correct") return;
      if (idx < 0 || idx >= hotspots.length) return;
      playSfx("tap");
      setSelectedIdx(idx);
      if (status === "wrong") setStatus("idle");
    },
    [hotspots.length, status],
  );

  const handleCheck = useCallback(() => {
    if (selectedIdx === null || status === "correct") return;
    const spot = hotspots[selectedIdx];
    if (!spot) return;

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = spot.isError === true;
    onAttempt?.(isRight, {
      spotIndex: selectedIdx,
      x: spot.x,
      y: spot.y,
    });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
      setWrongIndices((prev) =>
        prev.includes(selectedIdx) ? prev : [...prev, selectedIdx],
      );
    }
  }, [attempts, hotspots, onAttempt, selectedIdx, status]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      if (status !== "correct" && event.key >= "1" && event.key <= "9") {
        const idx = Number(event.key) - 1;
        if (idx < hotspots.length) {
          event.preventDefault();
          handleSelectSpot(idx);
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
          handleContinue();
        } else if (selectedIdx !== null) {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleCheck,
    handleContinue,
    handleSelectSpot,
    hotspots.length,
    keyboardDisabled,
    selectedIdx,
    status,
  ]);

  const stage = (
    <div className="w-full max-w-[580px] pt-4">
      <SchematicRenderer name={step.schematic ?? ""}>
        {hotspots.map((spot, idx) => {
          const isSelected = selectedIdx === idx;
          const isSolvedSpot = status === "correct" && spot.isError;
          const isWrongSpot =
            (status === "wrong" && isSelected) || wrongIndices.includes(idx);

          const strokeColor = isSolvedSpot
            ? "#58CC02"
            : isWrongSpot
              ? "#FF4B4B"
              : isSelected
                ? "#2EA8E6"
                : "#FFB020";

          const fillColor = isSolvedSpot
            ? "#EEFBE2"
            : isWrongSpot
              ? "#FFECEC"
              : isSelected
                ? "#EAF6FD"
                : "#FFF4DC";

          return (
            <g
              key={idx}
              transform={`translate(${spot.x}, ${spot.y})`}
              role="button"
              tabIndex={status === "correct" ? -1 : 0}
              aria-label={`Spot ${idx + 1}`}
              aria-pressed={isSelected}
              onClick={() => handleSelectSpot(idx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSelectSpot(idx);
                }
              }}
              className={status === "correct" ? "cursor-default" : "cursor-pointer"}
            >
              {/* Outer pulse ring */}
              {(isSelected || isSolvedSpot) && (
                <circle
                  r={22}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2.2}
                  strokeOpacity={0.5}
                  className={isSolvedSpot ? "motion-safe:animate-ping" : ""}
                />
              )}
              {/* Generous hit target */}
              <circle
                r={18}
                fill={fillColor}
                fillOpacity={isSelected || isSolvedSpot || isWrongSpot ? 0.5 : 0.28}
                stroke={strokeColor}
                strokeWidth={isSelected || isSolvedSpot ? 2.8 : 2}
                strokeDasharray={isSelected || isSolvedSpot ? undefined : "4 3"}
              />
              {/* Numbered marker pill */}
              <circle
                cx={12}
                cy={-12}
                r={8.5}
                fill={isSolvedSpot ? "#58CC02" : isWrongSpot ? "#FF4B4B" : isSelected ? "#2EA8E6" : "#14213D"}
                stroke="#FFFFFF"
                strokeWidth={1.6}
              />
              <text
                x={12}
                y={-9}
                textAnchor="middle"
                fontSize={9}
                fontWeight={900}
                fill="#FFFFFF"
              >
                {isSolvedSpot ? "✓" : idx + 1}
              </text>
            </g>
          );
        })}
      </SchematicRenderer>
    </div>
  );

  const controls = (
    <div className="space-y-2.5">
      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
        Tap a marker on the schematic or pick below
      </p>
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Schematic spots">
        {hotspots.map((_, idx) => {
          const isSelected = selectedIdx === idx;
          const isSolvedSpot = status === "correct" && hotspots[idx]?.isError;
          const isTriedWrong = wrongIndices.includes(idx);

          const style = isSolvedSpot
            ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--leaf)]"
            : isSelected && status === "wrong"
              ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--heart)]"
              : isSelected
                ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)]"
                : isTriedWrong
                  ? "border-[var(--stroke)] bg-[var(--cream)] text-[var(--ink-soft)] opacity-75"
                  : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)]";

          return (
            <button
              key={idx}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={status === "correct"}
              onClick={() => handleSelectSpot(idx)}
              className={`flex items-center gap-2.5 rounded-2xl border-2 px-3.5 py-2.5 text-left font-extrabold text-sm transition cursor-pointer disabled:cursor-default ${style}`}
            >
              <kbd className="ohmie-kbd shrink-0">{idx + 1}</kbd>
              <span>Spot {idx + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Good eye!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not that spot",
            body: "Inspect the schematic carefully and pick another marker.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Spot on Schematic"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Tap the right spot on the schematic."}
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
              label: status === "wrong" ? "Try Another Spot" : "Check Spot",
              onClick: handleCheck,
              disabled: selectedIdx === null,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default SpotStep;
