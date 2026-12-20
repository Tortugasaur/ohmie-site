"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/curriculum/sfx";
import type {
  BandsLessonStep,
  MatchLessonStep,
  QuizPair,
} from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

// ---------- Resistor Color Band Palette ----------

const RESISTOR_COLORS: Record<string, { hex: string; text: string; digit?: number }> = {
  black: { hex: "#1F2937", text: "#FFFFFF", digit: 0 },
  brown: { hex: "#7C3F1D", text: "#FFFFFF", digit: 1 },
  red: { hex: "#DC2626", text: "#FFFFFF", digit: 2 },
  orange: { hex: "#F97316", text: "#FFFFFF", digit: 3 },
  yellow: { hex: "#FACC15", text: "#14213D", digit: 4 },
  green: { hex: "#16A34A", text: "#FFFFFF", digit: 5 },
  blue: { hex: "#2563EB", text: "#FFFFFF", digit: 6 },
  violet: { hex: "#7C3AED", text: "#FFFFFF", digit: 7 },
  purple: { hex: "#7C3AED", text: "#FFFFFF", digit: 7 },
  grey: { hex: "#6B7280", text: "#FFFFFF", digit: 8 },
  gray: { hex: "#6B7280", text: "#FFFFFF", digit: 8 },
  white: { hex: "#F8FAFC", text: "#14213D", digit: 9 },
  gold: { hex: "#D4AF37", text: "#14213D" },
  silver: { hex: "#CBD5E1", text: "#14213D" },
};

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function readBandConfig(step: BandsLessonStep): {
  bands: string[];
  options: string[];
  correctIndex: number;
} {
  const nested =
    typeof step.bands === "object" && step.bands !== null && !Array.isArray(step.bands)
      ? (step.bands as Record<string, unknown>)
      : null;

  const bands =
    readStringArray(nested?.colors ?? nested?.bands ?? step.bands) || [];
  const options = readStringArray(nested?.options ?? step.options);
  const rawCorrect = nested?.correctIndex ?? step.correctIndex;
  const correctIndex =
    typeof rawCorrect === "number" && Number.isInteger(rawCorrect) ? rawCorrect : 0;

  return {
    bands: bands.length > 0 ? bands : ["brown", "black", "red", "gold"],
    options,
    correctIndex,
  };
}

export function BandsStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<BandsLessonStep>) {
  const { bands, options, correctIndex } = useMemo(() => readBandConfig(step), [step]);

  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setSelected(null);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, step.prompt]);

  const hasOptions = options.length > 0;

  const handleSelect = useCallback(
    (idx: number) => {
      if (status === "correct") return;
      if (idx < 0 || idx >= options.length) return;
      playSfx("tap");
      setSelected(idx);
      if (status === "wrong") setStatus("idle");
    },
    [options.length, status],
  );

  const handleCheck = useCallback(() => {
    if (!hasOptions) {
      playSfx("tap");
      onAdvance({ correct: true, attempts: 1 });
      return;
    }
    if (selected === null || status === "correct") return;

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    const isRight = selected === correctIndex;
    onAttempt?.(isRight, { selectedIndex: selected, correctIndex });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, correctIndex, hasOptions, onAdvance, onAttempt, selected, status]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      if (hasOptions && status !== "correct" && event.key >= "1" && event.key <= "9") {
        const idx = Number(event.key) - 1;
        if (idx < options.length) {
          event.preventDefault();
          handleSelect(idx);
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct" || !hasOptions) {
          handleContinue();
        } else if (selected !== null) {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleCheck,
    handleContinue,
    handleSelect,
    hasOptions,
    keyboardDisabled,
    options.length,
    selected,
    status,
  ]);

  const stage = (
    <div className="w-full max-w-[520px] flex flex-col items-center gap-5 pt-4">
      <svg
        viewBox="0 0 360 150"
        role="img"
        aria-label={`Resistor with color bands: ${bands.join(", ")}`}
        className="h-auto w-full select-none"
      >
        <rect x={1} y={1} width={358} height={148} rx={16} fill="#FBF9F1" stroke="#E8E2D2" strokeWidth={1.5} />
        {/* Leads */}
        <line x1={26} y1={75} x2={84} y2={75} stroke="#94A3B8" strokeWidth={6} strokeLinecap="round" />
        <line x1={276} y1={75} x2={334} y2={75} stroke="#94A3B8" strokeWidth={6} strokeLinecap="round" />
        {/* Ceramic resistor body */}
        <rect x={82} y={40} width={196} height={70} rx={22} fill="#EED9B7" stroke="#C7A97C" strokeWidth={2.5} />
        {/* Color bands */}
        {bands.map((bandName, idx) => {
          const info = RESISTOR_COLORS[bandName.trim().toLowerCase()] ?? {
            hex: "#2EA8E6",
            text: "#FFFFFF",
          };
          const isToleranceBand = idx === bands.length - 1 && bands.length >= 4;
          const x = isToleranceBand ? 242 : 108 + idx * 36;
          return (
            <rect
              key={`${bandName}-${idx}`}
              x={x}
              y={41.5}
              width={18}
              height={67}
              rx={2}
              fill={info.hex}
              stroke="#14213D"
              strokeOpacity={0.18}
              strokeWidth={1}
            />
          );
        })}
      </svg>

      {/* Band Legend Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {bands.map((bandName, idx) => {
          const info = RESISTOR_COLORS[bandName.trim().toLowerCase()] ?? {
            hex: "#2EA8E6",
            text: "#FFFFFF",
          };
          return (
            <span
              key={`${bandName}-${idx}`}
              style={{ backgroundColor: info.hex, color: info.text }}
              className="rounded-full px-3 py-1 text-xs font-extrabold capitalize border border-black/10 shadow-xs"
            >
              {bandName}
            </span>
          );
        })}
      </div>
    </div>
  );

  const controls = hasOptions ? (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Resistor values">
      {options.map((opt, idx) => {
        const isSelected = selected === idx;
        const style =
          status === "correct" && idx === correctIndex
            ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--leaf)]"
            : status === "wrong" && isSelected
              ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--heart)]"
              : isSelected
                ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)]"
                : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)]";

        return (
          <button
            key={idx}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={status === "correct"}
            onClick={() => handleSelect(idx)}
            className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-[15px] font-extrabold transition cursor-pointer disabled:cursor-default ${style}`}
          >
            <kbd className="ohmie-kbd shrink-0">{idx + 1}</kbd>
            <span>{opt}</span>
          </button>
        );
      })}
    </div>
  ) : undefined;

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Bands decoded!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite that value",
            body: "Read the first two digits, then apply the multiplier band.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Resistor Color Code"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Read the color bands on this resistor."}
      controls={controls}
      feedback={feedback}
      primaryAction={
        status === "correct" || !hasOptions
          ? {
              label: "Continue",
              onClick: handleContinue,
              variant: status === "correct" ? "leaf" : "primary",
              shortcut: "Enter",
            }
          : {
              label: status === "wrong" ? "Try Again" : "Check Value",
              onClick: handleCheck,
              disabled: selected === null,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

// ---------- MatchStep (Left-to-Right Pair Matcher) ----------

function deterministicRightOrder(pairs: QuizPair[], seedOffset: number): number[] {
  const n = pairs.length;
  const order = Array.from({ length: n }, (_, i) => i);
  if (n <= 1) return order;

  let state = ((seedOffset + 1) * 2654435761) >>> 0;
  for (let i = n - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((v, idx) => v === idx)) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  return order;
}

export function MatchStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<MatchLessonStep>) {
  const pairs = useMemo<QuizPair[]>(() => {
    if (Array.isArray(step.pairs)) return step.pairs;
    const matchObj =
      typeof step.match === "object" && step.match !== null
        ? (step.match as { pairs?: QuizPair[] })
        : null;
    return Array.isArray(matchObj?.pairs) ? matchObj.pairs : [];
  }, [step]);

  const rightOrder = useMemo(
    () => deterministicRightOrder(pairs, step.index),
    [pairs, step.index],
  );

  // Maps leftIndex -> rightOrigIndex
  const [matches, setMatches] = useState<Record<number, number>>({});
  const [activeLeft, setActiveLeft] = useState<number | null>(0);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setMatches({});
    setActiveLeft(pairs.length > 0 ? 0 : null);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, pairs.length]);

  const allMatched =
    pairs.length > 0 && pairs.every((_, idx) => matches[idx] !== undefined);

  const handlePickLeft = useCallback(
    (leftIdx: number) => {
      if (status === "correct") return;
      playSfx("tap");
      setActiveLeft(leftIdx);
    },
    [status],
  );

  const handlePickRight = useCallback(
    (rightOrigIdx: number) => {
      if (status === "correct" || activeLeft === null) return;
      playSfx("tap");
      setMatches((prev) => {
        const next: Record<number, number> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v !== rightOrigIdx) next[Number(k)] = v;
        }
        next[activeLeft] = rightOrigIdx;

        // Auto-advance activeLeft to next unmatched left item
        const nextUnmatched = pairs.findIndex((_, i) => next[i] === undefined);
        setActiveLeft(nextUnmatched !== -1 ? nextUnmatched : activeLeft);
        return next;
      });
      if (status === "wrong") setStatus("idle");
    },
    [activeLeft, pairs, status],
  );

  const handleCheck = useCallback(() => {
    if (!allMatched || status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = pairs.every((_, idx) => matches[idx] === idx);
    onAttempt?.(isRight, { pairCount: pairs.length });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [allMatched, attempts, matches, onAttempt, pairs, status]);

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
        const displayIdx = Number(event.key) - 1;
        if (displayIdx < rightOrder.length) {
          event.preventDefault();
          handlePickRight(rightOrder[displayIdx]);
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct" || pairs.length === 0) {
          handleContinue();
        } else if (allMatched) {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    allMatched,
    handleCheck,
    handleContinue,
    handlePickRight,
    keyboardDisabled,
    pairs.length,
    rightOrder,
    status,
  ]);

  const stage = (
    <div className="w-full max-w-[560px] grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
      {/* Left Column */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)] px-1">
          Items
        </div>
        {pairs.map((pair, leftIdx) => {
          const matchedRightOrig = matches[leftIdx];
          const isActive = activeLeft === leftIdx && status !== "correct";
          const isCorrectPair = status === "correct";
          const isWrongPair =
            status === "wrong" &&
            matchedRightOrig !== undefined &&
            matchedRightOrig !== leftIdx;

          const tone = isCorrectPair
            ? "border-[var(--leaf)] bg-[var(--leaf-tint)]"
            : isWrongPair
              ? "border-[var(--heart)] bg-[var(--heart-tint)]"
              : isActive
                ? "border-[var(--electric)] bg-[var(--electric-tint)] shadow-[0_3px_0_var(--electric)]"
                : "border-[var(--stroke)] bg-[var(--card)] hover:border-[var(--electric)]";

          const matchedDisplayNum =
            matchedRightOrig !== undefined
              ? rightOrder.indexOf(matchedRightOrig) + 1
              : null;

          return (
            <button
              key={leftIdx}
              type="button"
              disabled={status === "correct"}
              onClick={() => handlePickLeft(leftIdx)}
              className={`w-full flex items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-3 text-left text-sm font-extrabold text-[var(--navy)] transition cursor-pointer disabled:cursor-default ${tone}`}
            >
              <span>{pair.left}</span>
              {matchedDisplayNum !== null && (
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--electric)] px-1.5 text-xs font-black text-white shrink-0">
                  → {matchedDisplayNum}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right Column */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)] px-1">
          Matches
        </div>
        {rightOrder.map((origIdx, displayIdx) => {
          const pair = pairs[origIdx];
          const pairedLeftEntry = Object.entries(matches).find(
            ([, r]) => r === origIdx,
          );
          const isPaired = pairedLeftEntry !== undefined;
          const isWrong =
            status === "wrong" &&
            pairedLeftEntry !== undefined &&
            Number(pairedLeftEntry[0]) !== origIdx;

          const tone =
            status === "correct"
              ? "border-[var(--leaf)] bg-[var(--leaf-tint)]"
              : isWrong
                ? "border-[var(--heart)] bg-[var(--heart-tint)]"
                : isPaired
                  ? "border-[var(--electric)] bg-[var(--electric-tint)]"
                  : "border-[var(--stroke)] bg-[var(--card)] hover:border-[var(--electric)]";

          return (
            <button
              key={origIdx}
              type="button"
              disabled={status === "correct"}
              onClick={() => handlePickRight(origIdx)}
              className={`w-full flex items-center gap-2.5 rounded-2xl border-2 px-3.5 py-3 text-left text-sm font-bold text-[var(--navy)] transition cursor-pointer disabled:cursor-default ${tone}`}
            >
              <kbd className="ohmie-kbd shrink-0">{displayIdx + 1}</kbd>
              <span className="flex-1">{pair.right}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const controls = (
    <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 space-y-3">
      <p className="text-sm font-bold text-[var(--ink-mid)] leading-relaxed">
        Click an item on the left, then click its matching partner on the right (or press{" "}
        <kbd className="ohmie-kbd">1</kbd>–<kbd className="ohmie-kbd">{Math.max(1, pairs.length)}</kbd>).
      </p>
      {status !== "correct" && Object.keys(matches).length > 0 && (
        <button
          type="button"
          onClick={() => {
            playSfx("tap");
            setMatches({});
            setActiveLeft(0);
            setStatus("idle");
          }}
          className="ohmie-btn-outline px-3.5 py-2 text-xs"
        >
          Clear Matches
        </button>
      )}
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "All pairs matched!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Some pairs don't match yet",
            body: "Re-pair the red items and check again.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Match Pairs"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Match each item with its partner."}
      controls={controls}
      feedback={feedback}
      primaryAction={
        status === "correct" || pairs.length === 0
          ? {
              label: "Continue",
              onClick: handleContinue,
              variant: "leaf",
              shortcut: "Enter",
            }
          : {
              label: status === "wrong" ? "Check Again" : "Check Matches",
              onClick: handleCheck,
              disabled: !allMatched,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}
