"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { SubjectIcon } from "@/components/home/SubjectIcon";
import { partitionCatalogSubjects } from "@/components/home/catalogHelpers";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { fetchCurriculumManifest } from "@/lib/curriculum/loader";
import type { CurriculumManifest } from "@/lib/curriculum/types";

interface QuickJumpChip {
  id: string;
  label: string;
  href: string;
  icon: string;
  tintHex: string;
}

const QUICK_JUMP_CHIPS: QuickJumpChip[] = [
  {
    id: "programming",
    label: "Programming",
    href: "/course/programming",
    icon: "chevron.left.forwardslash.chevron.right",
    tintHex: "#3776AB",
  },
  {
    id: "arduino-coding",
    label: "C++",
    href: "/course/arduino-coding",
    icon: "cable.connector",
    tintHex: "#5E6AD2",
  },
  {
    id: "robotics",
    label: "Robotics",
    href: "/course/robotics",
    icon: "gearshape.2.fill",
    tintHex: "#FF9600",
  },
  {
    id: "embedded",
    label: "Embedded Systems",
    href: "/course/embedded",
    icon: "cpu",
    tintHex: "#37B36B",
  },
  {
    id: "labs",
    label: "3D Labs",
    href: "/labs",
    icon: "cube",
    tintHex: "#2EA8E6",
  },
];

export default function EntryPage() {
  const router = useRouter();
  const { isSignedIn, loading } = useAuth();
  const { openAuthModal } = useAuthModal();
  const [manifest, setManifest] = useState<CurriculumManifest | null>(null);

  useEffect(() => {
    if (!loading && isSignedIn) {
      router.replace("/home");
    }
  }, [isSignedIn, loading, router]);

  useEffect(() => {
    let active = true;
    fetchCurriculumManifest()
      .then((data) => {
        if (active) setManifest(data);
      })
      .catch(() => {
        // Non-blocking: hero stats fall back cleanly if manifest is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    if (!manifest) return null;
    const { playable, totalVisible } = partitionCatalogSubjects(manifest.subjects, false);
    const webLessons = playable.reduce(
      (sum, subject) => sum + subject.coverage.wave1ReadyLessons,
      0,
    );
    return {
      webLessons,
      playableCourses: playable.length,
      totalCourses: totalVisible,
      totalLessons: manifest.totals.lessons,
    };
  }, [manifest]);

  if (!loading && isSignedIn) {
    return (
      <DesktopShell>
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center">
          <OhmieAvatar mood="loading" size={96} alt="Opening your Ohmie workspace" />
          <p className="text-base font-extrabold text-[var(--navy)]">
            Opening your learning dashboard…
          </p>
        </div>
      </DesktopShell>
    );
  }

  return (
    <DesktopShell>
      <section className="py-6 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left column: Hero pitch & tactile CTAs */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--stroke)] bg-[var(--electric-tint)] px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-[var(--electric-dk)]">
              <span
                className="h-2 w-2 rounded-full bg-[var(--electric)]"
                aria-hidden="true"
              />
              <span>Ohmie Desktop · Synced with iOS</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-[var(--navy)] leading-[1.08]">
              Learn electronics, robotics &amp; engineering — interactively
            </h1>

            <p className="text-lg text-[var(--ink-mid)] leading-relaxed max-w-xl">
              Bite-size hands-on lessons, live code benches, and 3D hardware labs synced
              with Ohmie on iOS.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/try/programming"
                onClick={() => trackInteraction("entry", "try_first_lesson_free")}
                className="ohmie-btn-primary px-6 py-3.5 text-base no-underline"
              >
                <span>Try your first lesson free</span>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>

              <Link
                href="/home"
                onClick={() => trackInteraction("entry", "explore_courses")}
                className="ohmie-btn-outline px-5 py-3.5 text-base no-underline"
              >
                Explore Courses
              </Link>

              <button
                type="button"
                onClick={() => {
                  trackInteraction("entry", "sign_in_open");
                  openAuthModal({ mode: "signin", nextPath: "/home" });
                }}
                className="px-4 py-3 text-sm font-extrabold text-[var(--electric-dk)] hover:text-[var(--navy)] transition-colors cursor-pointer bg-transparent border-0"
              >
                Sign in
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-sm text-[var(--ink-mid)]">
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--leaf-tint)] text-[var(--leaf-text)]"
                  aria-hidden="true"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
                No account required to try
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--electric-tint)] text-[var(--electric-dk)]"
                  aria-hidden="true"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
                One account across web &amp; iOS
              </span>
            </div>
          </div>

          {/* Right column: Rich visual preview card */}
          <div className="lg:col-span-5">
            <div className="ohmie-card overflow-hidden">
              <div className="bg-[var(--cream)] border-b-2 border-[var(--stroke)] px-6 py-6 flex flex-col items-center text-center">
                <div className="rounded-3xl bg-[var(--card)] border-2 border-[var(--stroke)] p-3 shadow-xs">
                  <OhmieAvatar
                    mood="idle"
                    size={140}
                    alt="Ohmie mascot ready to learn"
                  />
                </div>
                <p className="mt-4 text-sm font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
                  Hands-on desktop curriculum
                </p>
                <p className="mt-1 text-base font-extrabold text-[var(--navy)]">
                  Start coding &amp; building in under 60 seconds
                </p>
              </div>

              <div className="p-6 space-y-5">
                {/* Live curriculum stats from manifest.json */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-2xl bg-[var(--cream)] border border-[var(--stroke)] px-3 py-3">
                    <div className="text-2xl font-black text-[var(--navy)] tabular-nums">
                      {stats ? stats.webLessons : "159"}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-[var(--ink-mid)]">
                      Web lessons
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[var(--cream)] border border-[var(--stroke)] px-3 py-3">
                    <div className="text-2xl font-black text-[var(--navy)] tabular-nums">
                      {stats ? stats.totalCourses : "18"}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-[var(--ink-mid)]">
                      Courses
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[var(--cream)] border border-[var(--stroke)] px-3 py-3">
                    <div className="text-2xl font-black text-[var(--electric-dk)] tabular-nums">
                      3
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-[var(--ink-mid)]">
                      3D Labs
                    </div>
                  </div>
                </div>

                {/* Quick jump chips */}
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)] mb-2.5">
                    Jump into a track
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_JUMP_CHIPS.map((chip) => (
                      <Link
                        key={chip.id}
                        href={chip.href}
                        onClick={() =>
                          trackInteraction("entry", "quick_jump_chip", {
                            target: chip.id,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] hover:bg-[var(--cream)] hover:border-[var(--electric)] px-3 py-2 text-xs font-extrabold text-[var(--navy)] transition-colors no-underline"
                      >
                        <span
                          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-white shrink-0"
                          style={{ backgroundColor: chip.tintHex }}
                        >
                          <SubjectIcon icon={chip.icon} size={14} />
                        </span>
                        <span>{chip.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </DesktopShell>
  );
}
