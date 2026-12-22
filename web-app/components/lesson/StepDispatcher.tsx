"use client";

import { BlankStep } from "@/components/lesson/steps/BlankStep";
import { CodePuzzleStep } from "@/components/lesson/steps/CodePuzzleStep";
import { DragStep } from "@/components/lesson/steps/DragStep";
import { BandsStep, MatchStep } from "@/components/lesson/steps/ExtraSteps";
import { OrderStep } from "@/components/lesson/steps/OrderStep";
import { QuizStep } from "@/components/lesson/steps/QuizStep";
import { SliderSimStep } from "@/components/lesson/steps/SliderSimStep";
import { SortStep } from "@/components/lesson/steps/SortStep";
import { SpotStep } from "@/components/lesson/steps/SpotStep";
import {
  HeroStep,
  InfoStep,
  PictureStep,
  RevealStep,
  SpecCardStep,
} from "@/components/lesson/steps/TeachingSteps";
import type { StepResult } from "@/components/lesson/steps/stepTypes";
import { Wave2EngineRouter } from "@/components/lesson/Wave2EngineRouter";
import type {
  BandsLessonStep,
  BlankLessonStep,
  CodeLessonStep,
  DragLessonStep,
  HeroLessonStep,
  InfoLessonStep,
  LessonStep,
  MatchLessonStep,
  OrderLessonStep,
  PictureLessonStep,
  QuizLessonStep,
  RevealLessonStep,
  SliderLessonStep,
  SortLessonStep,
  SpecCardLessonStep,
  SpotLessonStep,
} from "@/lib/curriculum/types";

export interface StepDispatcherProps {
  step: LessonStep;
  onAttempt?: (correct: boolean, detail?: Record<string, string | number | boolean>) => void;
  onAdvance: (result: StepResult) => void;
  keyboardDisabled?: boolean;
}

function hasObjectProp(step: LessonStep, key: string): boolean {
  const value = (step as unknown as Record<string, unknown>)[key];
  return typeof value === "object" && value !== null;
}

function isQuizStep(step: LessonStep): step is QuizLessonStep {
  return step.stepType === "quiz" && hasObjectProp(step, "quiz");
}

function isBlankStep(step: LessonStep): step is BlankLessonStep {
  return step.stepType === "blank" && hasObjectProp(step, "blank");
}

function isOrderStep(step: LessonStep): step is OrderLessonStep {
  return step.stepType === "order" && hasObjectProp(step, "order");
}

function isSortStep(step: LessonStep): step is SortLessonStep {
  return step.stepType === "sort" && hasObjectProp(step, "sort");
}

function isInfoStep(step: LessonStep): step is InfoLessonStep {
  return step.stepType === "info";
}

function isPictureStep(step: LessonStep): step is PictureLessonStep {
  return step.stepType === "picture" && typeof (step as PictureLessonStep).image === "string";
}

function isSpecCardStep(step: LessonStep): step is SpecCardLessonStep {
  return step.stepType === "specCard";
}

function isRevealStep(step: LessonStep): step is RevealLessonStep {
  return step.stepType === "reveal";
}

function isHeroStep(step: LessonStep): step is HeroLessonStep {
  return step.stepType === "hero";
}

function isSpotStep(step: LessonStep): step is SpotLessonStep {
  return step.stepType === "spot" && hasObjectProp(step, "spot");
}

function isDragStep(step: LessonStep): step is DragLessonStep {
  return step.stepType === "drag" && hasObjectProp(step, "drag");
}

function isCodeStep(step: LessonStep): step is CodeLessonStep {
  return step.stepType === "code" && hasObjectProp(step, "code");
}

function isSliderStep(step: LessonStep): step is SliderLessonStep {
  return step.stepType === "slider" && hasObjectProp(step, "slider");
}

function isBandsStep(step: LessonStep): step is BandsLessonStep {
  return step.stepType === "bands";
}

function isMatchStep(step: LessonStep): step is MatchLessonStep {
  return step.stepType === "match";
}

function canRenderMediaTeachingStepOnWave1(step: LessonStep): boolean {
  return Boolean(
    step.wave1Supported || step.lottieClip || step.schematic || step.graphStill,
  );
}

export function StepDispatcher({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepDispatcherProps) {
  if (isQuizStep(step)) {
    return (
      <QuizStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isBlankStep(step)) {
    return (
      <BlankStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isOrderStep(step)) {
    return (
      <OrderStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isSortStep(step)) {
    return (
      <SortStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isInfoStep(step)) {
    return (
      <InfoStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isPictureStep(step)) {
    return (
      <PictureStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isSpecCardStep(step)) {
    return (
      <SpecCardStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isRevealStep(step) && canRenderMediaTeachingStepOnWave1(step)) {
    return (
      <RevealStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isHeroStep(step) && canRenderMediaTeachingStepOnWave1(step)) {
    return (
      <HeroStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isSpotStep(step)) {
    return (
      <SpotStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isDragStep(step)) {
    return (
      <DragStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isCodeStep(step)) {
    return (
      <CodePuzzleStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isSliderStep(step)) {
    return (
      <SliderSimStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isBandsStep(step)) {
    return (
      <BandsStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  if (isMatchStep(step)) {
    return (
      <MatchStep
        step={step}
        onAttempt={onAttempt}
        onAdvance={onAdvance}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-[920px] py-4">
      <Wave2EngineRouter
        step={step}
        disabled={keyboardDisabled}
        onComplete={(correct) => onAdvance({ correct, attempts: 1 })}
      />
    </div>
  );
}

export default StepDispatcher;
