"use client";

import { useCallback, useEffect, useState } from "react";
import SchematicRenderer from "@/components/lesson/primitives/SchematicRenderer";
import { playSfx } from "@/lib/curriculum/sfx";
import type { BlankLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

export function BlankStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<BlankLessonStep>) {
  const options = step.blank.options ?? [];
  const sentence = step.prompt ?? "Complete the sentence: ___";

  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setSelected(null);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, step.prompt]);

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
    if (selected === null || status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = selected === step.blank.correctIndex;
    onAttempt?.(isRight, {
      selectedIndex: selected,
      correctIndex: step.blank.correctIndex,
    });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, onAttempt, selected, status, step.blank.correctIndex]);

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
        if (idx < options.length) {
          event.preventDefault();
          handleSelect(idx);
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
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
    keyboardDisabled,
    options.length,
    selected,
    status,
  ]);

  const parts = sentence.split(/_{3,}/);
  const chosenText = selected !== null ? options[selected] : null;

  const slotTone =
    status === "correct"
      ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--leaf-text)]"
      : status === "wrong"
        ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--heart-dk)]"
        : chosenText
          ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--electric-dk)]"
          : "border-dashed border-[var(--electric)] bg-[var(--cream)] text-[var(--ink-soft)]";

  const stage = (
    <div className="w-full max-w-[540px] flex flex-col items-center justify-center gap-6 pt-4">
      {step.schematic && (
        <div className="w-full max-w-[440px]">
          <SchematicRenderer name={step.schematic} />
        </div>
      )}
      <div className="w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-6 py-7 text-center shadow-[0_2px_0_var(--stroke)]">
        <p className="text-xl sm:text-2xl font-extrabold leading-relaxed text-[var(--navy)]">
          {parts.length > 1 ? (
            parts.map((part, idx) => (
              <span key={idx}>
                {part}
                {idx < parts.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (status !== "correct" && selected !== null) {
                        playSfx("tap");
                        setSelected(null);
                        setStatus("idle");
                      }
                    }}
                    className={`mx-1.5 inline-flex min-w-[84px] items-center justify-center rounded-xl border-2 px-3.5 py-0.5 align-baseline font-black transition ${slotTone}`}
                  >
                    {chosenText ?? "___"}
                  </button>
                )}
              </span>
            ))
          ) : (
            <>
              <span>{sentence} </span>
              <span
                className={`ml-1 inline-flex min-w-[84px] items-center justify-center rounded-xl border-2 px-3.5 py-0.5 font-black ${slotTone}`}
              >
                {chosenText ?? "___"}
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );

  const controls = (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Word choices">
      {options.map((opt, idx) => {
        const isSelected = selected === idx;
        const cardStyle =
          status === "correct" && idx === step.blank.correctIndex
            ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--leaf)]"
            : status === "wrong" && isSelected
              ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--heart)]"
              : isSelected
                ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)]"
                : "border-[var(--stroke)] bg-[var(--card)] text-[var(--ink)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)] hover:bg-[var(--cream)]";

        return (
          <button
            key={idx}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={status === "correct"}
            onClick={() => handleSelect(idx)}
            className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-extrabold text-[15px] transition cursor-pointer disabled:cursor-default ${cardStyle}`}
          >
            <kbd className="ohmie-kbd shrink-0">{idx + 1}</kbd>
            <span>{opt}</span>
          </button>
        );
      })}
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Spot on!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite that word",
            body: "Read the sentence with another chip plugged in.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Fill in the Blank"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt="Pick the word that completes the sentence."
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
              label: status === "wrong" ? "Try Again" : "Check Answer",
              onClick: handleCheck,
              disabled: selected === null,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default BlankStep;
