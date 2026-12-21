"use client";

import { useEffect, useState } from "react";
import { OneWayLightLesson } from "@/components/lesson/oneWayLight/OneWayLightLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { L3 } from "@/lib/lesson/oneWayLight/contract";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

/**
 * Private QA route for Section 1 lesson 3, The One-Way Light (item 642), rendered by components/lesson/oneWayLight
 * from Leo's one canonical copy JSON. Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a
 * production build shows Coming soon. Unlinked, not indexed, in no registry, and it saves no progress and unlocks
 * nothing. Add ?review=1 for Next page.
 */
export default function OneWayLightQaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    setAllowed(isPreviewBuild());
  }, []);

  if (allowed === null) return <div className="min-h-[60vh]" aria-busy="true" />;
  if (!allowed) {
    return (
      <DesktopShell>
        <ComingSoonPanel title={L3["l3.meta.title"]} backHref="/" backLabel={L3["l3.runner.exitAria"]} />
      </DesktopShell>
    );
  }
  return <OneWayLightLesson />;
}
