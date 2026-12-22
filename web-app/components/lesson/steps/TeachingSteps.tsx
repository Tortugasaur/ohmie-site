"use client";

import { useCallback, useEffect, useState } from "react";
import FormulaView from "@/components/lesson/primitives/FormulaView";
import GraphStillSvg from "@/components/lesson/primitives/GraphStillSvg";
import LottieStage from "@/components/lesson/primitives/LottieStage";
import SchematicRenderer from "@/components/lesson/primitives/SchematicRenderer";
import { trackInteraction } from "@/lib/analytics/posthog";
import { getImageUrl } from "@/lib/curriculum/loader";
import { playSfx } from "@/lib/curriculum/sfx";
import type {
  HeroLessonStep,
  InfoLessonStep,
  PictureLessonStep,
  RevealLessonStep,
  SpecCardLessonStep,
} from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

function useAdvanceShortcut(
  onTrigger: () => void,
  keyboardDisabled: boolean,
): void {
  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onTrigger();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [keyboardDisabled, onTrigger]);
}

function SpecIconBadge({ icon }: { icon?: string }) {
  const key = (icon ?? "").toLowerCase();
  let glyph = "◆";
  if (key.includes("bolt") || key.includes("power") || key.includes("flash")) glyph = "⚡";
  else if (key.includes("speed") || key.includes("gauge") || key.includes("clock")) glyph = "⏱";
  else if (key.includes("memory") || key.includes("cpu") || key.includes("chip")) glyph = "▣";
  else if (key.includes("drive") || key.includes("disk") || key.includes("storage")) glyph = "⛁";
  else if (key.includes("cable") || key.includes("pin") || key.includes("plug")) glyph = "⫶";
  else if (key.includes("wifi") || key.includes("antenna") || key.includes("wave")) glyph = "◎";
  else if (key.includes("therm") || key.includes("temp")) glyph = "☼";

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--electric-tint)] text-sm font-black text-[var(--electric-dk)] border border-[var(--electric)]/30"
    >
      {glyph}
    </span>
  );
}

// ---------- InfoStep ----------

export function InfoStep({
  step,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<InfoLessonStep>) {
  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: 1 });
  }, [onAdvance]);

  useAdvanceShortcut(handleContinue, keyboardDisabled);

  const hasVisual = Boolean(step.schematic || step.formula || step.graphStill);

  const stage = hasVisual ? (
    <div className="w-full max-w-[540px] flex flex-col items-center justify-center gap-5 pt-4">
      {step.schematic && <SchematicRenderer name={step.schematic} />}
      {step.graphStill && <GraphStillSvg graph={step.graphStill} />}
      {step.formula && (
        <div className="w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-6 py-5 text-center text-xl text-[var(--navy)]">
          <FormulaView formula={step.formula} displayMode />
        </div>
      )}
    </div>
  ) : (
    <div className="w-full max-w-[480px] rounded-2xl border-2 border-[var(--electric)]/40 bg-[var(--electric-tint)] px-7 py-8 text-center space-y-3">
      <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--card)] border-2 border-[var(--electric)] text-[var(--electric-dk)] text-xl font-black">
        i
      </div>
      {step.title && (
        <h2 className="text-xl sm:text-2xl font-black text-[var(--navy)] leading-snug">
          {step.title}
        </h2>
      )}
      <p className="text-base sm:text-lg font-bold leading-relaxed text-[var(--ink)] whitespace-pre-line">
        {step.text}
      </p>
    </div>
  );

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Key Idea"
      ohmieMood="thumbsup"
      title={step.title}
      prompt={step.text}
      primaryAction={{
        label: "Continue",
        onClick: handleContinue,
        variant: "primary",
        shortcut: "Enter",
      }}
    />
  );
}

// ---------- PictureStep ----------

export function PictureStep({
  step,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<PictureLessonStep>) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [step.image, step.index]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: 1 });
  }, [onAdvance]);

  useAdvanceShortcut(handleContinue, keyboardDisabled);

  const imageUrl = getImageUrl(step.image);

  const stage = imgError ? (
    <div className="w-full max-w-[480px] rounded-2xl border-2 border-dashed border-[var(--stroke)] bg-[var(--cream)] px-6 py-12 text-center space-y-2">
      <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--amber-text)]">
        Reference Photo
      </div>
      <div className="text-base font-extrabold text-[var(--navy)]">
        {step.title ?? step.image.replace(/[_-]+/g, " ")}
      </div>
      {step.artDescription && (
        <p className="text-sm font-semibold text-[var(--ink-mid)]">
          {step.artDescription}
        </p>
      )}
    </div>
  ) : (
    <div className="w-full max-w-[560px] flex flex-col items-center gap-3 pt-4">
      <div className="w-full overflow-hidden rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] shadow-[0_3px_0_var(--stroke)]">
        <img
          src={imageUrl}
          alt={step.title ?? step.artDescription ?? step.image}
          onError={() => setImgError(true)}
          className="w-full max-h-[420px] object-contain bg-[var(--base)]"
        />
      </div>
      {step.artDescription && (
        <p className="text-xs font-bold text-[var(--ink-mid)] text-center">
          {step.artDescription}
        </p>
      )}
    </div>
  );

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Closer Look"
      ohmieMood="idle"
      title={step.title}
      prompt={step.text ?? step.prompt ?? "Take a close look at the hardware."}
      primaryAction={{
        label: "Continue",
        onClick: handleContinue,
        variant: "primary",
        shortcut: "Enter",
      }}
    />
  );
}

// ---------- SpecCardStep ----------

export function SpecCardStep({
  step,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<SpecCardLessonStep>) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [step.image, step.index]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: 1 });
  }, [onAdvance]);

  useAdvanceShortcut(handleContinue, keyboardDisabled);

  const stage = (
    <div className="w-full max-w-[560px] flex flex-col items-center gap-4 pt-5">
      {step.image && !imgError && (
        <div className="w-full overflow-hidden rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)]">
          <img
            src={getImageUrl(step.image)}
            alt={step.title ?? step.image}
            onError={() => setImgError(true)}
            className="w-full max-h-[210px] object-contain p-2"
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
        {(step.specs ?? []).map((spec, idx) => (
          <div
            key={`${spec.label}-${idx}`}
            className="flex items-center gap-3 rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-3.5 py-3 shadow-[0_2px_0_var(--stroke)]"
          >
            <SpecIconBadge icon={spec.icon} />
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
                {spec.label}
              </div>
              <div className="text-[15px] font-black text-[var(--navy)] truncate">
                {spec.value}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Hardware Specs"
      ohmieMood="thumbsup"
      title={step.title}
      prompt={step.text ?? step.prompt ?? "Review the key specifications."}
      primaryAction={{
        label: "Continue",
        onClick: handleContinue,
        variant: "primary",
        shortcut: "Enter",
      }}
    />
  );
}

// ---------- RevealStep ----------

export function RevealStep({
  step,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<RevealLessonStep>) {
  const stages = step.stages && step.stages.length > 0 ? step.stages : [step.prompt ?? ""];
  const [stageIndex, setStageIndex] = useState<number>(0);

  useEffect(() => {
    setStageIndex(0);
  }, [step.index, step.lottieClip, step.schematic]);

  const isLastBeat = stageIndex >= stages.length - 1;

  const handleNext = useCallback(() => {
    playSfx("tap");
    if (!isLastBeat) {
      const nextIndex = Math.min(stages.length - 1, stageIndex + 1);
      trackInteraction("lesson_runner", "reveal_stage_advance", {
        stepIndex: step.index,
        fromStage: stageIndex,
        toStage: nextIndex,
        totalStages: stages.length,
      });
      setStageIndex(nextIndex);
    } else {
      onAdvance({ correct: true, attempts: 1 });
    }
  }, [isLastBeat, onAdvance, stageIndex, stages.length, step.index]);

  const handlePrev = useCallback(() => {
    if (stageIndex <= 0) return;
    playSfx("tap");
    const nextIndex = Math.max(0, stageIndex - 1);
    trackInteraction("lesson_runner", "reveal_stage_advance", {
      stepIndex: step.index,
      fromStage: stageIndex,
      toStage: nextIndex,
      totalStages: stages.length,
    });
    setStageIndex(nextIndex);
  }, [stageIndex, stages.length, step.index]);

  useAdvanceShortcut(handleNext, keyboardDisabled);

  const stage = (
    <div className="w-full max-w-[540px] flex flex-col items-center justify-center gap-4 pt-4">
      {step.lottieClip ? (
        <LottieStage
          clipName={step.lottieClip}
          stageIndex={stageIndex}
          totalStages={stages.length}
          loop={false}
          className="w-full"
          ariaLabel={step.title ?? step.artDescription}
        />
      ) : step.schematic ? (
        <SchematicRenderer name={step.schematic} />
      ) : step.graphStill ? (
        <GraphStillSvg graph={step.graphStill} />
      ) : (
        <div className="w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-7 py-10 text-center space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--electric-dk)]">
            Step {stageIndex + 1} of {stages.length}
          </div>
          <p className="text-lg font-extrabold text-[var(--navy)] leading-relaxed">
            {stages[stageIndex]}
          </p>
        </div>
      )}
    </div>
  );

  const controls = (
    <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-4 py-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
          Beat {stageIndex + 1} / {stages.length}
        </span>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Story beats">
          {stages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === stageIndex}
              aria-label={`Beat ${idx + 1}`}
              onClick={() => {
                if (idx === stageIndex) return;
                playSfx("tap");
                trackInteraction("lesson_runner", "reveal_stage_advance", {
                  stepIndex: step.index,
                  fromStage: stageIndex,
                  toStage: idx,
                  totalStages: stages.length,
                });
                setStageIndex(idx);
              }}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                idx === stageIndex
                  ? "w-7 bg-[var(--electric)]"
                  : idx < stageIndex
                    ? "w-2.5 bg-[var(--leaf)]"
                    : "w-2.5 bg-[var(--stroke)] hover:bg-[var(--ink-soft)]"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Show previous beats dimmed for continuity when >1 */}
      {stages.length > 1 && stageIndex > 0 && (
        <p className="text-xs font-semibold text-[var(--ink-soft)] line-clamp-2">
          Previously: {stages[stageIndex - 1]}
        </p>
      )}
    </div>
  );

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Step-by-Step"
      ohmieMood={isLastBeat ? "thumbsup" : "idle"}
      title={step.title}
      prompt={stages[stageIndex] ?? ""}
      controls={controls}
      secondaryAction={
        stageIndex > 0
          ? {
              label: "Back",
              onClick: handlePrev,
            }
          : undefined
      }
      primaryAction={{
        label: isLastBeat ? "Continue" : "Next Beat",
        onClick: handleNext,
        variant: isLastBeat ? "leaf" : "primary",
        shortcut: "Enter",
      }}
    />
  );
}

// ---------- HeroStep ----------

export function HeroStep({
  step,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<HeroLessonStep>) {
  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: 1 });
  }, [onAdvance]);

  useAdvanceShortcut(handleContinue, keyboardDisabled);

  const stage = (
    <div className="w-full max-w-[540px] flex flex-col items-center justify-center gap-4 pt-4">
      {step.lottieClip ? (
        <LottieStage
          clipName={step.lottieClip}
          loop
          autoplay
          className="w-full"
          ariaLabel={step.artDescription ?? "Lesson intro animation"}
        />
      ) : step.schematic ? (
        <SchematicRenderer name={step.schematic} />
      ) : step.graphStill ? (
        <GraphStillSvg graph={step.graphStill} />
      ) : (
        <div className="w-full rounded-2xl border-2 border-[var(--electric)]/35 bg-[var(--electric-tint)] px-8 py-12 text-center space-y-3">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--electric)] text-white text-2xl font-black shadow-[0_4px_0_var(--electric-dk)]">
            ⚡
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-[var(--navy)] leading-snug">
            {step.artDescription ?? "Let's dive in!"}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Overview"
      ohmieMood="celebrate"
      prompt={step.text}
      primaryAction={{
        label: "Continue",
        onClick: handleContinue,
        variant: "primary",
        shortcut: "Enter",
      }}
    />
  );
}
