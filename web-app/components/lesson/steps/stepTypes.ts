import type { LessonStep } from "@/lib/curriculum/types";

export interface StepResult {
  correct: boolean;
  attempts: number;
}

export interface StepComponentProps<T extends LessonStep = LessonStep> {
  step: T;
  onAttempt?: (correct: boolean, detail?: Record<string, string | number | boolean>) => void;
  onAdvance: (result: StepResult) => void;
  keyboardDisabled?: boolean;
}

export function isTypingInField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}
