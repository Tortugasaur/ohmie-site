"use client";

import { useEffect, useState } from "react";
import { InstantLoop5Lesson } from "@/components/lesson/instantLoop5/InstantLoop5Lesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

/**
 * Private QA route for the five-screen Instant Loop desktop lesson (item 564, Luigi approval Dec 21), rendered by
 * components/lesson/instantLoop5 from Leo's one canonical copy JSON. /qa/switch-it-on and /learn keep the older
 * switchItOn runner. Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a production build
 * shows Coming soon. Unlinked, not indexed, and it saves no progress. Add ?review=1 for Next page.
 */
export default function InstantLoopQaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    setAllowed(isPreviewBuild());
  }, []);

  if (allowed === null) return <div className="min-h-[60vh]" aria-busy="true" />;
  if (!allowed) {
    return (
      <DesktopShell>
        <ComingSoonPanel title="Instant Loop" backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  return <InstantLoop5Lesson />;
}
