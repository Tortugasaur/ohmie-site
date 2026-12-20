"use client";

import { LessonRunner, type LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { SwitchItOnLesson } from "@/components/lesson/switchItOn/SwitchItOnLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { getBespokeWebLessonKey } from "@/lib/lesson/bespokeLessons";

/**
 * The one place a lesson is mounted. Last line of the readiness gate (lib/readiness/webReadiness.ts): whatever route,
 * resume or stale progress led here, a lesson that is not open shows Coming soon and never reaches a runner.
 * Bespoke desktop benches replace the step-by-step LessonRunner for their lesson.
 */
export function LessonExperience(props: LessonRunnerProps) {
  const { lesson, course } = props;

  if (!isLessonPlayableOnWeb(lesson)) {
    return (
      <DesktopShell>
        <ComingSoonPanel
          title={lesson.title}
          body="This lesson is not on Ohmie Desktop yet. Switch it on, the first Electronics lesson, is open now."
          backHref={`/course/${encodeURIComponent(course.subjectID)}`}
          backLabel={`Back to ${course.subjectName}`}
        />
      </DesktopShell>
    );
  }

  if (getBespokeWebLessonKey(course.subjectID, lesson.id) === "switchItOn") {
    return <SwitchItOnLesson {...props} />;
  }

  return <LessonRunner {...props} />;
}

export default LessonExperience;
