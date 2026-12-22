"use client";

import { useCallback, useEffect, useState } from "react";
import FormulaView from "@/components/lesson/primitives/FormulaView";
import GraphStillSvg from "@/components/lesson/primitives/GraphStillSvg";
import SchematicRenderer from "@/components/lesson/primitives/SchematicRenderer";
import { playSfx } from "@/lib/curriculum/sfx";
import type { QuizLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

export function QuizStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<QuizLessonStep>) {
  const { quiz } = step;
  const options = quiz.options ?? [];
  const optionFormulas = quiz.optionFormulas;
  const optionSchematics = quiz.optionSchematics;
  const graphOptions = quiz.graphOptions;
  const verbatimOptions = quiz.verbatimOptions;
  const pairs = quiz.pairs;
  const stageGraph = quiz.graph ?? step.graphStill;
  const stageFormula = quiz.formula ?? step.formula;

  const hasGraphOptions = Array.isArray(graphOptions) && graphOptions.length > 0;
  const hasSchematicOptions =
    Array.isArray(optionSchematics) && optionSchematics.length > 0;
  const hasVisualStageOptions = hasGraphOptions || hasSchematicOptions;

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
      if (status === "wrong") {
        setStatus("idle");
      }
    },
    [options.length, status],
  );

  const handleCheck = useCallback(() => {
    if (selected === null || status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = selected === quiz.correctIndex;
    onAttempt?.(isRight, {
      selectedIndex: selected,
      correctIndex: quiz.correctIndex,
      quizKind: quiz.kind,
    });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, onAttempt, quiz.correctIndex, quiz.kind, selected, status]);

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

  const optionFeedbackText =
    selected !== null ? quiz.optionFeedback?.[String(selected)] : undefined;

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Nice work!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite — give another option a try",
            body: optionFeedbackText || "Think about what the prompt is asking and pick again.",
          }
        : null;

  const ohmieMood =
    status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle";

  const optionCardStyle = (idx: number) => {
    const isSelected = selected === idx;
    if (status === "correct" && idx === quiz.correctIndex) {
      return "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--leaf)]";
    }
    if (status === "wrong" && isSelected) {
      return "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--heart)]";
    }
    if (isSelected) {
      return "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)]";
    }
    return "border-[var(--stroke)] bg-[var(--card)] text-[var(--ink)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)] hover:bg-[var(--cream)]";
  };

  // Left 60% Stage Content
  const stage = (() => {
    if (hasVisualStageOptions) {
      return (
        <div className="w-full space-y-4 pt-5">
          {stageGraph && (
            <div className="mx-auto max-w-[360px]">
              <GraphStillSvg graph={stageGraph} compact />
            </div>
          )}
          {stageFormula && (
            <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--cream)] px-5 py-3 text-center text-lg text-[var(--navy)]">
              <FormulaView formula={stageFormula} displayMode />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 w-full">
            {options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelect(idx)}
                disabled={status === "correct"}
                aria-pressed={selected === idx}
                className={`group relative flex flex-col items-center gap-2 rounded-2xl border-2 p-3 text-left transition cursor-pointer disabled:cursor-default ${optionCardStyle(idx)}`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <kbd className="ohmie-kbd">{idx + 1}</kbd>
                  <span className="text-xs font-extrabold text-[var(--navy)] truncate">
                    {opt}
                  </span>
                </div>
                <div className="w-full">
                  {hasGraphOptions && graphOptions?.[idx] ? (
                    <GraphStillSvg graph={graphOptions[idx]} compact />
                  ) : hasSchematicOptions && optionSchematics?.[idx] ? (
                    <SchematicRenderer name={optionSchematics[idx]} />
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    const hasPrimaryVisual = Boolean(stageGraph || step.schematic || stageFormula);

    if (hasPrimaryVisual) {
      return (
        <div className="w-full max-w-[540px] flex flex-col items-center justify-center gap-5 pt-4">
          {stageGraph && <GraphStillSvg graph={stageGraph} />}
          {step.schematic && <SchematicRenderer name={step.schematic} />}
          {stageFormula && (
            <div className="w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-6 py-5 text-center text-xl text-[var(--navy)]">
              <FormulaView formula={stageFormula} displayMode />
            </div>
          )}
          {pairs && pairs.length > 0 && (
            <div className="w-full overflow-hidden rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)]">
              <table className="w-full text-sm">
                <tbody>
                  {pairs.map((pair, idx) => (
                    <tr
                      key={idx}
                      className={idx > 0 ? "border-t border-[var(--stroke)]" : ""}
                    >
                      <td className="px-4 py-2.5 font-extrabold text-[var(--navy)] bg-[var(--cream)] w-1/2">
                        {pair.left}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-[var(--ink)]">
                        {pair.right}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    // Text-focused question card when no graphic visual is present
    return (
      <div className="w-full max-w-[500px] flex flex-col items-center justify-center gap-5 py-6 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--electric-dk)] text-xl font-black">
          ?
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-[var(--navy)] whitespace-pre-line">
          {step.prompt ?? "Choose the best answer"}
        </h2>
        {pairs && pairs.length > 0 && (
          <div className="w-full overflow-hidden rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)] text-left">
            <table className="w-full text-sm">
              <tbody>
                {pairs.map((pair, idx) => (
                  <tr
                    key={idx}
                    className={idx > 0 ? "border-t border-[var(--stroke)]" : ""}
                  >
                    <td className="px-4 py-2.5 font-extrabold text-[var(--navy)] bg-[var(--cream)] w-1/2">
                      {pair.left}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[var(--ink)]">
                      {pair.right}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
          Press <kbd className="ohmie-kbd mx-0.5">1</kbd>–
          <kbd className="ohmie-kbd mx-0.5">{Math.max(1, options.length)}</kbd> to pick ·{" "}
          <kbd className="ohmie-kbd mx-0.5">Enter</kbd> to check
        </p>
      </div>
    );
  })();

  const useTwoCols =
    !hasVisualStageOptions &&
    (Boolean(quiz.cardGrid) || quiz.kind === "trueFalse") &&
    options.length <= 4;

  const controls = (
    <div
      className={
        useTwoCols ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-2.5"
      }
      role="radiogroup"
      aria-label="Answer choices"
    >
      {options.map((opt, idx) => {
        const optFormula = optionFormulas?.[idx];
        const verbatim = verbatimOptions?.[idx];
        const isVerbatim = Boolean(verbatim && verbatim.length > 0);

        return (
          <button
            key={idx}
            type="button"
            role="radio"
            aria-checked={selected === idx}
            disabled={status === "correct"}
            onClick={() => handleSelect(idx)}
            className={`w-full flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition cursor-pointer disabled:cursor-default ${optionCardStyle(idx)}`}
          >
            <kbd className="ohmie-kbd shrink-0">{idx + 1}</kbd>
            <span className="flex-1 min-w-0 text-[15px] leading-snug font-bold">
              {optFormula ? (
                <FormulaView formula={optFormula} />
              ) : isVerbatim ? (
                <code className="font-mono text-[13.5px] font-bold break-words">
                  {verbatim}
                </code>
              ) : (
                opt
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  const stageLabel =
    quiz.kind === "trueFalse"
      ? "True or False"
      : quiz.kind === "calculate"
        ? "Calculate"
        : "Quick Check";

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel={stageLabel}
      ohmieMood={ohmieMood}
      prompt={step.prompt ?? "Pick the right answer."}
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

export default QuizStep;
