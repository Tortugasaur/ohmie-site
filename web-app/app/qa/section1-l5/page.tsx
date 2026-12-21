"use client";

import { useEffect, useState } from "react";
import { OpeningNight5Lesson } from "@/components/lesson/openingNight5/OpeningNight5Lesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { L5 } from "@/lib/lesson/openingNight5/contract";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

/**
 * Private QA route for the five-screen Opening Night desktop lesson (Section 1 lesson 5, item 644), rendered by
 * components/lesson/openingNight5 from Leo's one canonical copy JSON. Opens only in preview builds (dev, or
 * NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a production build shows Coming soon. Unlinked, not indexed, not in any
 * registry or unlock, and it saves no progress. Add ?review=1 for Next page.
 */
export default function OpeningNightQaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    setAllowed(isPreviewBuild());
  }, []);

  if (allowed === null) return <div className="min-h-[60vh]" aria-busy="true" />;
  if (!allowed) {
    return (
      <DesktopShell>
        <ComingSoonPanel title={L5["l5.meta.title"]} backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  return <OpeningNight5Lesson />;
}
