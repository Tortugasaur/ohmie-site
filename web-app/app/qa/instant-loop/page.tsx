"use client";

import { useEffect, useState } from "react";
import { InstantLoopLesson } from "@/components/lesson/instantLoop/InstantLoopLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { SlowLoadNotice } from "@/components/shell/SlowLoadNotice";
import { fetchCourse } from "@/lib/curriculum/loader";
import type { CourseFile, Lesson } from "@/lib/curriculum/types";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

const SUBJECT_ID = "electronics";
const LESSON_ID = 0;

/**
 * Private QA route for the Instant Loop v4 desktop lesson (item 564, Luigi approval Dec 21: Sheets A v4.2, B v4.4,
 * C v4.3 with Leo's v4.1 copy), rendered by components/lesson/instantLoop. /qa/switch-it-on and /learn keep the older
 * switchItOn runner. Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a production build
 * shows Coming soon. Unlinked, not indexed, and it saves no progress. Add ?review=1 for Next page.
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
  return <InstantLoopLesson course={data.course} />;
}
