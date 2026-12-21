"use client";

import { useEffect, useState } from "react";
import { BuildBeaconLesson } from "@/components/lesson/buildBeacon/BuildBeaconLesson";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { L4 } from "@/lib/lesson/buildBeacon/contract";
import { isPreviewBuild } from "@/lib/readiness/webReadiness";

/**
 * Private QA route for Section 1 lesson 4, Build a Beacon (item 643), rendered by components/lesson/buildBeacon from
 * Leo's one canonical copy JSON. Opens only in preview builds (dev, or NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true); a
 * production build shows Coming soon. Unlinked, not indexed, in no registry and behind no unlock; it saves no
 * progress. Add ?review=1 for Next page.
 */
export default function BuildBeaconQaPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    setAllowed(isPreviewBuild());
  }, []);

  if (allowed === null) return <div className="min-h-[60vh]" aria-busy="true" />;
  if (!allowed) {
    return (
      <DesktopShell>
        <ComingSoonPanel title={L4["l4.meta.title"]} backHref="/" backLabel="Home" />
      </DesktopShell>
    );
  }
  return <BuildBeaconLesson />;
}
