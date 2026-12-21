"use client";

import { LessonRunner, type LessonRunnerProps } from "@/components/lesson/LessonRunner";
import { InsideCopperLesson } from "@/components/lesson/insideTheWire/InsideCopperLesson";
import { SwitchItOnLesson } from "@/components/lesson/switchItOn/SwitchItOnLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { getBespokeWebLessonKey } from "@/lib/lesson/bespokeLessons";
import { isHiddenOnDesktopRoadmap } from "@/lib/readiness/desktopChapter1";
import { usesDesktopChapter1 } from "@/lib/readiness/useDesktopChapter1";

/**
 * The one place a lesson is mounted. Last line of the readiness gate (lib/readiness/webReadiness.ts): whatever route,
 * resume or stale progress led here, a lesson that is not open shows Coming soon and never reaches a runner.
 * Bespoke desktop benches replace the step-by-step LessonRunner for their lesson.
 */
export function LessonExperience(props: LessonRunnerProps) {
  const { lesson, course } = props;

  if (!isLessonPlayableOnWeb(lesson)) {
    // Stale links to lessons folded out of the desktop Chapter 1 path (3, 10, 25, 26, 28, ...) land here too.
    const folded = usesDesktopChapter1(course.subjectID) && isHiddenOnDesktopRoadmap(course.subjectID, lesson.id);
    return (
      <DesktopShell>
        <ComingSoonPanel
          title={lesson.title}
          body={
            folded
              ? "This lesson is not on the desktop Chapter 1 path. Pick a lesson from the Chapter 1 roadmap."
              : "This lesson is still being finished for Ohmie Desktop. It opens here once it is checked."
          }
          backHref={`/course/${encodeURIComponent(course.subjectID)}`}
          backLabel={`Back to ${course.subjectName}`}
        />
      </DesktopShell>
    );
  }

  const bespoke = getBespokeWebLessonKey(course.subjectID, lesson.id);
  if (bespoke === "switchItOn") return <SwitchItOnLesson {...props} />;
  if (bespoke === "insideCopperInsulation") return <InsideCopperLesson {...props} />;

  return <LessonRunner {...props} />;
}

export default LessonExperience;
