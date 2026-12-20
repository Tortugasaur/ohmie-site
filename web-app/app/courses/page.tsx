"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { CourseCatalogGrid } from "@/components/home/CourseCatalogGrid";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { SlowLoadNotice } from "@/components/shell/SlowLoadNotice";
import { fetchCurriculumManifest } from "@/lib/curriculum/loader";
import type { CurriculumManifest } from "@/lib/curriculum/types";

/** Courses: the full catalog, apart from Home. Open courses link to their roadmap; the rest read Coming soon. */
export default function CoursesPage() {
  const [manifest, setManifest] = useState<CurriculumManifest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setManifest(await fetchCurriculumManifest());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the course catalog right now.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <DesktopShell>
      {error ? (
        <div className="ohmie-card p-8 text-center space-y-4 max-w-lg mx-auto">
          <h1 className="text-xl font-black text-[var(--navy)]">Couldn&apos;t load courses</h1>
          <p className="text-sm text-[var(--ink-mid)]">{error}</p>
          <button type="button" onClick={() => void load()} className="ohmie-btn-primary px-5 py-2.5 text-sm">
            Try Again
          </button>
        </div>
      ) : manifest ? (
        <Suspense fallback={<div className="ohmie-card p-6 text-sm font-bold text-[var(--ink-mid)]">Loading courses…</div>}>
          <CourseCatalogGrid manifest={manifest} />
        </Suspense>
      ) : (
        <div className="ohmie-card p-6 space-y-2" aria-busy="true">
          <p className="text-sm font-bold text-[var(--ink-mid)]">Loading courses…</p>
          <SlowLoadNotice reloadHref="/courses" />
        </div>
      )}
    </DesktopShell>
  );
}
