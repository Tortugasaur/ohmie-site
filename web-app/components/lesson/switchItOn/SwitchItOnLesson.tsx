"use client";

import type { LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";

/**
 * Placeholder for the "Switch it on" desktop bench view (hand-off: web-app/docs/HANDOFF-switch-it-on-desktop.md).
 * The model, geometry, cards and goals it will render are done and tested in lib/lesson/switchItOn/. Unreachable while
 * the readiness source keeps electronics:0 closed; it exists so LessonExperience compiles.
 */
export function SwitchItOnLesson({ lesson, course }: LessonRunnerProps) {
  return (
    <DesktopShell>
      <ComingSoonPanel
        title={lesson.title}
        body="The desktop bench for this lesson is still being built."
        backHref={`/course/${encodeURIComponent(course.subjectID)}`}
        backLabel={`Back to ${course.subjectName}`}
      />
    </DesktopShell>
  );
}

export default SwitchItOnLesson;
