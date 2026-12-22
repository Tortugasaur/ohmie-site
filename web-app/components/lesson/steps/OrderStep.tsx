"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { playSfx } from "@/lib/curriculum/sfx";
import type { OrderLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function deterministicShuffle(length: number, seed: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  if (length <= 1) return arr;

  let state = seed >>> 0;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  // Guarantee it never starts in exact solved order when length > 1
  const alreadySolved = arr.every((val, idx) => val === idx);
  if (alreadySolved) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }

  return arr;
}

export function OrderStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<OrderLessonStep>) {
  const targetSteps = step.order.steps ?? [];

  const initialOrder = useMemo(() => {
    const seed = hashSeed(`${step.index}:${targetSteps.join("|")}`);
    return deterministicShuffle(targetSteps.length, seed);
  }, [step.index, targetSteps]);

  const [order, setOrder] = useState<number[]>(initialOrder);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setOrder(initialOrder);
    setDragIndex(null);
    setDragOverIndex(null);
    setStatus("idle");
    setAttempts(0);
  }, [initialOrder]);

  const moveItem = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (status === "correct") return;
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= order.length ||
        toIdx >= order.length
      ) {
        return;
      }
      playSfx("tap");
      setOrder((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
      });
      if (status === "wrong") setStatus("idle");
    },
    [order.length, status],
  );

  const handleReset = useCallback(() => {
    if (status === "correct") return;
    playSfx("tap");
    setOrder(initialOrder);
    setStatus("idle");
  }, [initialOrder, status]);

  const handleCheck = useCallback(() => {
    if (status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = order.every((origIdx, pos) => origIdx === pos);
    onAttempt?.(isRight, { itemCount: targetSteps.length });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, onAttempt, order, status, targetSteps.length]);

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
    <div className="w-full max-w-[540px] flex flex-col gap-2.5 pt-6">
      {order.map((origIdx, pos) => {
        const text = targetSteps[origIdx] ?? "";
        const isDragging = dragIndex === pos;
        const isDragTarget = dragOverIndex === pos && dragIndex !== null && dragIndex !== pos;
        const isCorrectPos = status === "correct";
        const isWrongPos = status === "wrong" && origIdx !== pos;

        const tone = isCorrectPos
          ? "border-[var(--leaf)] bg-[var(--leaf-tint)]"
          : isWrongPos
            ? "border-[var(--heart)] bg-[var(--heart-tint)]"
            : isDragTarget
              ? "border-[var(--electric)] bg-[var(--electric-tint)]"
              : "border-[var(--stroke)] bg-[var(--card)] hover:border-[var(--electric)]";

        return (
          <div
            key={origIdx}
            draggable={status !== "correct"}
            onDragStart={(e) => {
              if (status === "correct") return;
              setDragIndex(pos);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(pos));
            }}
            onDragOver={(e) => {
              if (status === "correct") return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dragOverIndex !== pos) setDragOverIndex(pos);
            }}
            onDragLeave={() => {
              if (dragOverIndex === pos) setDragOverIndex(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== pos) {
                moveItem(dragIndex, pos);
              }
              setDragIndex(null);
              setDragOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setDragOverIndex(null);
            }}
            className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 shadow-[0_3px_0_var(--stroke)] transition ${tone} ${
              isDragging ? "opacity-50 scale-[0.99]" : ""
            } ${status !== "correct" ? "cursor-grab active:cursor-grabbing" : ""}`}
          >
            {/* Position badge */}
            <span
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                isCorrectPos
                  ? "bg-[var(--leaf)] text-white"
                  : isWrongPos
                    ? "bg-[var(--heart)] text-white"
                    : "bg-[var(--electric-tint)] text-[var(--electric-dk)] border border-[var(--electric)]/30"
              }`}
            >
              {pos + 1}
            </span>

            {/* Drag handle grip */}
            {status !== "correct" && (
              <svg
                aria-hidden="true"
                viewBox="0 0 12 18"
                className="h-4 w-3 shrink-0 text-[var(--ink-soft)]"
                fill="currentColor"
              >
                <circle cx="3" cy="3.5" r="1.4" />
                <circle cx="9" cy="3.5" r="1.4" />
                <circle cx="3" cy="9" r="1.4" />
                <circle cx="9" cy="9" r="1.4" />
                <circle cx="3" cy="14.5" r="1.4" />
                <circle cx="9" cy="14.5" r="1.4" />
              </svg>
            )}

            {/* Step text */}
            <span className="flex-1 text-[15px] font-bold leading-snug text-[var(--navy)]">
              {text}
            </span>

            {/* Move Up / Down buttons */}
            {status !== "correct" && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => moveItem(pos, pos - 1)}
                  disabled={pos === 0}
                  aria-label={`Move "${text}" up`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--cream)] text-[var(--navy)] font-black transition hover:border-[var(--electric)] hover:bg-[var(--electric-tint)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 10.5 8 6l4.5 4.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(pos, pos + 1)}
                  disabled={pos === order.length - 1}
                  aria-label={`Move "${text}" down`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--cream)] text-[var(--navy)] font-black transition hover:border-[var(--electric)] hover:bg-[var(--electric-tint)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 5.5 8 10l4.5-4.5" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const controls = (
    <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 space-y-3">
      <p className="text-sm font-bold text-[var(--ink-mid)] leading-relaxed">
        Drag cards into the right sequence from first (1) to last ({targetSteps.length}), or use the up/down arrows on each card.
      </p>
      {status !== "correct" && (
        <button
          type="button"
          onClick={handleReset}
          className="ohmie-btn-outline px-3.5 py-2 text-xs"
        >
          Reset Order
        </button>
      )}
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Perfect sequence!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite in order yet",
            body: "Cards highlighted in red are out of place — adjust them and check again.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Put in Order"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Put these steps in the right order."}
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
              label: status === "wrong" ? "Check Again" : "Check Order",
              onClick: handleCheck,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default OrderStep;
