"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ContinueCard } from "@/components/home/ContinueCard";
import { CourseCatalogGrid } from "@/components/home/CourseCatalogGrid";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { fetchCurriculumManifest } from "@/lib/curriculum/loader";
import type { CurriculumManifest } from "@/lib/curriculum/types";

const LAB_HIGHLIGHTS = [
  { name: "PCB Explorer", detail: "Inspect live 3D board traces" },
  { name: "Robot Arm", detail: "Pose joints & kinematics" },
  { name: "Logic Lab", detail: "Wire gates in real time" },
];

function HomeLoadingSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading courses">
      {/* Continue card skeleton */}
      <div className="ohmie-card p-6 sm:p-7 space-y-4">
        <div className="h-5 w-44 rounded-lg bg-[var(--cream-deep)] animate-pulse" />
        <div className="h-8 w-80 max-w-full rounded-xl bg-[var(--cream-deep)] animate-pulse" />
        <div className="h-3 w-64 rounded-full bg-[var(--cream)] animate-pulse" />
        <div className="flex gap-3 pt-2">
          <div className="h-11 w-40 rounded-xl bg-[var(--cream-deep)] animate-pulse" />
          <div className="h-11 w-36 rounded-xl bg-[var(--cream)] animate-pulse" />
        </div>
      </div>

      {/* Labs banner skeleton */}
      <div className="ohmie-card p-5 h-28 bg-[var(--cream)] animate-pulse" />

      {/* Grid skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="ohmie-card p-5 space-y-4">
            <div className="h-11 w-11 rounded-2xl bg-[var(--cream-deep)] animate-pulse" />
            <div className="h-5 w-36 rounded-lg bg-[var(--cream-deep)] animate-pulse" />
            <div className="h-10 w-full rounded-lg bg-[var(--cream)] animate-pulse" />
            <div className="h-6 w-40 rounded-full bg-[var(--cream)] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const [manifest, setManifest] = useState<CurriculumManifest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadManifest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCurriculumManifest();
      setManifest(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the Ohmie curriculum right now.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadManifest();
  }, [loadManifest]);

  return (
    <DesktopShell>
      <div className="space-y-8">
        {loading && <HomeLoadingSkeleton />}

        {!loading && error && (
          <div className="ohmie-card p-8 text-center space-y-4 max-w-lg mx-auto">
            <h1 className="text-xl font-black text-[var(--navy)]">
              Couldn&apos;t load your courses
            </h1>
            <p className="text-sm text-[var(--ink-mid)]">{error}</p>
            <div>
              <button
                type="button"
                onClick={() => void loadManifest()}
                className="ohmie-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {!loading && !error && manifest && (
          <>
            <ContinueCard manifest={manifest} />

            {/* Interactive 3D Labs quick-access banner */}
            <section
              aria-label="Interactive 3D Labs"
              className="ohmie-card overflow-hidden bg-[var(--cream)]"
            >
              <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[var(--electric-tint)] border border-[var(--stroke)] px-3 py-1 text-xs font-extrabold text-[var(--electric-dk)]">
                    <span>Interactive 3D Labs</span>
                    <span aria-hidden="true">·</span>
                    <span>Free to explore</span>
                  </div>
                  <h2 className="text-xl font-black tracking-tight text-[var(--navy)]">
                    Hands-on hardware sandboxes in your browser
                  </h2>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {LAB_HIGHLIGHTS.map((lab) => (
                      <span
                        key={lab.name}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--card)] border border-[var(--stroke)] px-3 py-1.5 text-xs font-extrabold text-[var(--navy)]"
                      >
                        <span
                          className="h-2 w-2 rounded-full bg-[var(--electric)]"
                          aria-hidden="true"
                        />
                        <span>{lab.name}</span>
                        <span className="font-semibold text-[var(--ink-soft)] hidden sm:inline">
                          — {lab.detail}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="shrink-0">
                  <Link
                    href="/labs"
                    onClick={() => trackInteraction("home", "labs_banner_open")}
                    className="ohmie-btn-outline px-5 py-3 text-sm no-underline"
                  >
                    <span>Open 3D Labs</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </Link>
                </div>
              </div>
            </section>

            <Suspense
              fallback={
                <div className="ohmie-card p-6 text-sm font-bold text-[var(--ink-mid)]">
                  Loading course catalog…
                </div>
              }
            >
              <CourseCatalogGrid manifest={manifest} />
            </Suspense>
          </>
        )}
      </div>
    </DesktopShell>
  );
}
