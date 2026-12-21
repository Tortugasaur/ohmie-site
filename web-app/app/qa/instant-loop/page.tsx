"use client";

import { useEffect, useState } from "react";
import { SwitchItOnLesson } from "@/components/lesson/switchItOn/SwitchItOnLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { SlowLoadNotice } from "@/components/shell/SlowLoadNotice";
import { fetchCourse } from "@/lib/curriculum/loader";
import type { CourseFile, Lesson } from "@/lib/curriculum/types";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

const SUBJECT_ID = "electronics";
const LESSON_ID = 0;

/**
 * Private candidate route for Instant Loop with the battery lamp opening (variant "lamp": Card 1 blanket fort, Neon Deck D
 * and the supplement), for Luigi's review (Collin msg_6f516b5e9bce). /qa/switch-it-on keeps the existing fort-lamp
 * preview. Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a production build shows Coming
 * soon. Unlinked, not indexed, and it saves no progress. Add ?review=1 for Next page.
 */
export default function InstantLoopQaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [data, setData] = useState<{ course: CourseFile; lesson: Lesson } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ok = isPreviewBuild();
    setAllowed(ok);
    if (!ok) return;
    fetchCourse(SUBJECT_ID)
      .then((course) => {
        const lesson = course.lessons.find((item) => item.id === LESSON_ID);
        if (!lesson) throw new Error("Instant Loop is missing from the Electronics course file.");
        setData({ course, lesson });
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the lesson."));
  }, []);

  if (allowed === false) {
    return (
      <DesktopShell>
        <ComingSoonPanel title="Instant Loop" backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  if (error) {
    return (
      <DesktopShell>
        <ComingSoonPanel title="Instant Loop" body={error} backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  if (!data) {
    return (
      <DesktopShell>
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center" aria-busy="true">
          <p className="text-base font-extrabold text-[var(--navy)]">Loading the bench…</p>
          <SlowLoadNotice reloadHref="/qa/instant-loop" />
        </div>
      </DesktopShell>
    );
  }
  return <SwitchItOnLesson lesson={data.lesson} course={data.course} mode="preview" qa variant="lamp" />;
}
