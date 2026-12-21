"use client";

import { useEffect, useState } from "react";
import { InsideWire5Lesson } from "@/components/lesson/insideWire5/InsideWire5Lesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { L2 } from "@/lib/lesson/insideWire5/contract";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

/**
 * Private QA route for the five-screen Inside the Wire desktop lesson (Section 1 lesson 2, item 641), rendered by
 * components/lesson/insideWire5 from Leo's one canonical copy JSON. The older eight-card lesson keeps its own route.
 * Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a production build shows Coming soon.
 * Unlinked, not indexed, not in any lesson registry, and it saves no progress. Add ?review=1 for Next page.
 */
export default function Section1Lesson2QaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    setAllowed(isPreviewBuild());
  }, []);

  if (allowed === null) return <div className="min-h-[60vh]" aria-busy="true" />;
  if (!allowed) {
    return (
      <DesktopShell>
        <ComingSoonPanel title={L2["l2.meta.title"]} backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  return <InsideWire5Lesson />;
}
